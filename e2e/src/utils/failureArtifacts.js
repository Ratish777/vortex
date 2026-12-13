import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { captureLogcat } from '../driver/driverFactory.js';

export function sanitizeFileName(name) {
  return String(name || 'unknown-test')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
}

/**
 * Detect a readable current screen name from Appium activity and page source markers.
 */
export async function detectCurrentScreenName(driver) {
  const parts = [];
  try {
    const activity = await driver.getCurrentActivity();
    if (activity) parts.push(`activity=${activity}`);
  } catch {
    // Ignore activity lookup errors.
  }

  try {
    const xml = await driver.getPageSource();
    if (xml.includes('login-email-input') || xml.includes('Sign in to Vortex')) {
      parts.push('screen=LoginScreen');
    } else if (xml.includes('signup-email-input') || xml.includes('Create Account')) {
      parts.push('screen=SignUpScreen');
    } else if (xml.includes('dashboard-view-toggle') || xml.includes('dashboard-new-desk-fab')) {
      parts.push('screen=DashboardScreen');
    } else if (xml.includes('chat-input') || xml.includes('studio-tool-tile-') || xml.includes('sources-add-button')) {
      parts.push('screen=DeskScreen');
    } else if (xml.includes('settings-sign-out-button') || xml.includes('settings-row-')) {
      parts.push('screen=SettingsIndexScreen');
    } else if (xml.includes('settings-theme-control') || xml.includes('settings-default-chat-mode-select')) {
      parts.push('screen=SettingsDetailScreen');
    } else {
      parts.push('screen=Unknown');
    }
    return { screenName: parts.join(' | '), pageSource: xml };
  } catch {
    return { screenName: parts.join(' | ') || 'screen=Unknown', pageSource: '' };
  }
}

/**
 * Capture screenshot, page source XML, adb logcat (highlighting ReactNativeJS errors),
 * current screen name, and stack trace into reports/failures/<test-name>/.
 */
export async function saveFailureArtifacts({ testTitle, error, driver, udid }) {
  const safeName = sanitizeFileName(testTitle);
  const outDir = path.join(env.reportsDir, 'failures', safeName);
  await fs.mkdir(outDir, { recursive: true });

  const screenshotPath = path.join(outDir, 'screenshot.png');
  const xmlPath = path.join(outDir, 'page-source.xml');
  const logcatPath = path.join(outDir, 'logcat.txt');
  const screenPath = path.join(outDir, 'screen-name.txt');
  const stackPath = path.join(outDir, 'stack-trace.txt');

  const stackContent = [
    `Test: ${testTitle}`,
    `Timestamp: ${new Date().toISOString()}`,
    `Message: ${error?.message || String(error)}`,
    '',
    'Stack Trace:',
    error?.stack || '(no stack)',
  ].join('\n');
  await fs.writeFile(stackPath, stackContent, 'utf8');

  let savedScreenshotRel = '';
  let screenName = 'N/A (API test or no driver)';

  if (driver) {
    try {
      const b64 = await driver.takeScreenshot();
      await fs.writeFile(screenshotPath, Buffer.from(b64, 'base64'));
      savedScreenshotRel = path.relative(path.join(env.reportsDir, 'mochawesome'), screenshotPath).replace(/\\/g, '/');
    } catch (e) {
      await fs.writeFile(path.join(outDir, 'screenshot-error.txt'), String(e), 'utf8');
    }

    const detected = await detectCurrentScreenName(driver);
    screenName = detected.screenName;
    if (detected.pageSource) {
      await fs.writeFile(xmlPath, detected.pageSource, 'utf8');
    }
  }

  await fs.writeFile(screenPath, `${screenName}\n`, 'utf8');

  if (udid) {
    const rawLog = await captureLogcat(udid, 400);
    const rnLines = rawLog
      .split(/\r?\n/)
      .filter((line) => /ReactNativeJS|AndroidRuntime|FATAL|Vortex/i.test(line));
    const logContent = [
      '=== ReactNativeJS / Crash Highlights ===',
      rnLines.length > 0 ? rnLines.join('\n') : '(no ReactNativeJS/crash lines found)',
      '',
      '=== Full Recent Logcat ===',
      rawLog,
    ].join('\n');
    await fs.writeFile(logcatPath, logContent, 'utf8');
  }

  return {
    outDir,
    screenshotPath: savedScreenshotRel ? screenshotPath : '',
    screenshotRelForMochawesome: savedScreenshotRel,
    screenName,
  };
}
