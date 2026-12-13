import { env } from './env.js';

/**
 * Build Appium 2 UiAutomator2 capabilities for the standalone Vortex APK.
 * Uses Android's standard resource-id / accessibility id mapping and explicit wait settings.
 */
export function buildAndroidCapabilities({ udid, noReset = false, fullReset = false, appPath } = {}) {
  const caps = {
    platformName: 'Android',
    'appium:automationName': 'UiAutomator2',
    'appium:deviceName': env.deviceName || udid || 'Android Emulator',
    ...(udid ? { 'appium:udid': udid } : {}),
    'appium:appPackage': env.appPackage,
    'appium:appWaitActivity': '*',
    'appium:appWaitDuration': 30000,
    ...(appPath ? { 'appium:app': appPath } : {}),
    'appium:noReset': noReset,
    'appium:fullReset': fullReset,
    'appium:autoGrantPermissions': true,
    'appium:newCommandTimeout': 240,
    'appium:adbExecTimeout': 60000,
    'appium:uiautomator2ServerInstallTimeout': 60000,
    'appium:disableWindowAnimation': true,
  };
  return caps;
}
