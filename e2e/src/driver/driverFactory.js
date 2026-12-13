import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { remote } from 'webdriverio';
import { buildAndroidCapabilities } from '../config/capabilities.js';
import { env } from '../config/env.js';

const execFileAsync = promisify(execFile);

let apkInstalledThisRun = false;

export function resolveAdbPath() {
  const isWin = process.platform === 'win32';
  const binName = isWin ? 'adb.exe' : 'adb';
  const candidates = [
    process.env.ANDROID_HOME && path.join(process.env.ANDROID_HOME, 'platform-tools', binName),
    process.env.ANDROID_SDK_ROOT && path.join(process.env.ANDROID_SDK_ROOT, 'platform-tools', binName),
    isWin && process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', binName),
    !isWin && path.join(os.homedir(), 'Android', 'Sdk', 'platform-tools', binName),
    !isWin && path.join(os.homedir(), 'Library', 'Android', 'sdk', 'platform-tools', binName),
  ].filter(Boolean);

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return binName;
}

export async function runAdb(args, udid) {
  const adb = resolveAdbPath();
  const fullArgs = udid ? ['-s', udid, ...args] : args;
  const { stdout, stderr } = await execFileAsync(adb, fullArgs, { timeout: 60000 });
  return { stdout: stdout.trim(), stderr: stderr.trim() };
}

export async function detectDeviceUdid() {
  if (env.deviceName) {
    const { stdout } = await runAdb(['devices']);
    const lines = stdout.split(/\r?\n/).slice(1);
    for (const line of lines) {
      const [id, state] = line.trim().split(/\s+/);
      if (id && state === 'device' && id === env.deviceName) {
        return id;
      }
    }
  }

  const { stdout } = await runAdb(['devices']);
  const devices = stdout
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.trim().split(/\s+/))
    .filter(([id, state]) => Boolean(id) && state === 'device')
    .map(([id]) => id);

  if (devices.length === 0) {
    throw new Error('No online Android device or emulator found via adb devices.');
  }
  return devices[0];
}

export async function waitForDeviceBoot(udid, timeoutMs = 120000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const { stdout } = await runAdb(['shell', 'getprop', 'sys.boot_completed'], udid);
      if (stdout.trim() === '1') return;
    } catch {
      // Device may still be booting.
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`Android device ${udid} did not finish booting within ${timeoutMs}ms`);
}

export async function ensureAdbReverse(udid) {
  try {
    const u = new URL(env.backendUrl);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') {
      const port = u.port || '8000';
      await runAdb(['reverse', `tcp:${port}`, `tcp:${port}`], udid);
    }
  } catch {
    // Non-fatal if BACKEND_URL is a remote/emulator host like 10.0.2.2.
  }
}

export async function ensureApkInstalled(udid) {
  if (env.skipApkInstall || apkInstalledThisRun) return;
  if (!fs.existsSync(env.apkPath)) {
    throw new Error(`APK not found at APK_PATH: ${env.apkPath}`);
  }
  await runAdb(['install', '-r', '-d', env.apkPath], udid);
  apkInstalledThisRun = true;
}

export async function getDeviceInfo(udid) {
  try {
    const [{ stdout: model }, { stdout: release }] = await Promise.all([
      runAdb(['shell', 'getprop', 'ro.product.model'], udid),
      runAdb(['shell', 'getprop', 'ro.build.version.release'], udid),
    ]);
    return {
      udid,
      deviceModel: model || env.deviceName || udid,
      androidVersion: release || 'Unknown',
    };
  } catch {
    return {
      udid,
      deviceModel: env.deviceName || udid,
      androidVersion: 'Unknown',
    };
  }
}

export async function clearAppData(udid) {
  await runAdb(['shell', 'pm', 'clear', env.appPackage], udid);
}

export async function forceStopApp(udid) {
  await runAdb(['shell', 'am', 'force-stop', env.appPackage], udid);
}

export async function launchApp(udid) {
  await runAdb(
    ['shell', 'monkey', '-p', env.appPackage, '-c', 'android.intent.category.LAUNCHER', '1'],
    udid,
  );
}

export async function pushFileToDownloads(udid, localFilePath, remoteFilename) {
  const target = `/sdcard/Download/${remoteFilename || path.basename(localFilePath)}`;
  await runAdb(['push', localFilePath, target], udid);
  // Trigger media scanner so the Android file picker immediately indexes the pushed file.
  await runAdb(
    [
      'shell',
      'am',
      'broadcast',
      '-a',
      'android.intent.action.MEDIA_SCANNER_SCAN_FILE',
      '-d',
      `file://${target}`,
    ],
    udid,
  ).catch(() => {});
  return target;
}

export async function captureLogcat(udid, lines = 350) {
  try {
    const { stdout } = await runAdb(['logcat', '-d', '-t', String(lines)], udid);
    return stdout;
  } catch (err) {
    return `Failed to capture logcat: ${err.message}`;
  }
}

export async function ensureScreenAwake(udid) {
  await runAdb(['shell', 'svc', 'power', 'stayon', 'usb'], udid).catch(() => {});
  await runAdb(['shell', 'input', 'keyevent', 'KEYCODE_WAKEUP'], udid).catch(() => {});
  await runAdb(['shell', 'wm', 'dismiss-keyguard'], udid).catch(() => {});
}

export async function clearLogcat(udid) {
  await runAdb(['logcat', '-c'], udid).catch(() => {});
}

export async function createAndroidDriver({ clearState = false } = {}) {
  const udid = await detectDeviceUdid();
  await waitForDeviceBoot(udid);
  await ensureScreenAwake(udid);
  await ensureAdbReverse(udid);
  await ensureApkInstalled(udid);

  if (clearState) {
    await clearAppData(udid);
  }
  await clearLogcat(udid);

  const capabilities = buildAndroidCapabilities({
    udid,
    noReset: !clearState,
    fullReset: false,
  });

  const driver = await remote({
    hostname: env.appiumHost,
    port: env.appiumPort,
    path: '/',
    logLevel: 'warn',
    capabilities,
  });

  // Explicitly disable implicit wait so only explicit waits are used.
  await driver.setTimeouts(0);

  return { driver, udid };
}
