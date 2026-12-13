import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const E2E_ROOT = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(E2E_ROOT, '.env') });

function resolveFromRoot(targetPath, fallbackRelative) {
  const raw = (targetPath || fallbackRelative || '').trim();
  if (!raw) return '';
  return path.isAbsolute(raw) ? raw : path.resolve(E2E_ROOT, raw);
}

export const env = {
  apkPath: resolveFromRoot(
    process.env.APK_PATH,
    '../mobile/android/app/build/outputs/apk/release/app-release.apk',
  ),
  appPackage: (process.env.APP_PACKAGE || 'com.vortex.app').trim(),
  backendUrl: (process.env.BACKEND_URL || 'http://localhost:8000').trim().replace(/\/$/, ''),
  firebaseApiKey: (process.env.FIREBASE_API_KEY || '').trim(),
  userA: {
    email: (process.env.TEST_USER_A_EMAIL || '').trim(),
    password: (process.env.TEST_USER_A_PASSWORD || '').trim(),
  },
  userB: {
    email: (process.env.TEST_USER_B_EMAIL || '').trim(),
    password: (process.env.TEST_USER_B_PASSWORD || '').trim(),
  },
  deviceName: (process.env.DEVICE_NAME || '').trim(),
  appiumHost: (process.env.APPIUM_HOST || '127.0.0.1').trim(),
  appiumPort: Number(process.env.APPIUM_PORT || 4723),
  skipApkInstall: process.env.SKIP_APK_INSTALL === '1',
  fixturesDir: path.join(E2E_ROOT, 'fixtures'),
  reportsDir: path.join(E2E_ROOT, 'reports'),
};

export function assertApiEnv() {
  const missing = [];
  if (!env.backendUrl) missing.push('BACKEND_URL');
  if (!env.firebaseApiKey) missing.push('FIREBASE_API_KEY');
  if (!env.userA.email || !env.userA.password) missing.push('TEST_USER_A_EMAIL / TEST_USER_A_PASSWORD');
  if (!env.userB.email || !env.userB.password) missing.push('TEST_USER_B_EMAIL / TEST_USER_B_PASSWORD');
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables in e2e/.env: ${missing.join(', ')}`);
  }
}

export function assertUiEnv() {
  assertApiEnv();
  if (!env.apkPath) {
    throw new Error('Missing APK_PATH in e2e/.env');
  }
}
