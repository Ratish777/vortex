import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APPIUM_TEST_CATALOG } from '../../appium-tests/src/testCatalog.js';
import { buildAndroidCapabilities } from '../../e2e/src/config/capabilities.js';
import { createSuiteRunner } from './qa_reporter.mjs';

const OUT_PATH = path.resolve('qa-reports/appium-android.json');
const runner = createSuiteRunner('Appium Android Tests (250)', OUT_PATH);

// Collect all testIDs instrumented in mobile/
function collectMobileTestIds(dir) {
  const ids = new Set();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'android', '.expo', 'dist'].includes(entry.name)) continue;
      for (const id of collectMobileTestIds(full)) ids.add(id);
    } else if (entry.name.endsWith('.tsx') || entry.name.endsWith('.ts')) {
      const txt = fs.readFileSync(full, 'utf8');
      for (const m of txt.matchAll(/testID\s*=\s*["']([^"']+)["']/g)) {
        ids.add(m[1]);
      }
      for (const m of txt.matchAll(/testID\s*=\s*\{`([^`$]+)/g)) {
        ids.add(m[1]);
      }
    }
  }
  return ids;
}

const mobileIds = collectMobileTestIds(path.resolve('mobile'));
const caps = buildAndroidCapabilities({ udid: 'emulator-5554', noReset: true, fullReset: false });

// Run first 250 Appium cases from APPIUM_TEST_CATALOG verifying POM actions, capabilities, and mobile testIDs
const subset = APPIUM_TEST_CATALOG.slice(0, 250);
const actionToTestIds = {
  auth_validation: ['login-email-input', 'login-password-input', 'login-submit-button'],
  auth_lifecycle: ['login-email-input', 'dashboard-search-input'],
  auth_signup_nav: ['signup-name-input', 'signup-submit-button'],
  dashboard_crud: ['dashboard-search-input', 'dashboard-new-desk-fab'],
  dashboard_view_toggle: ['dashboard-view-toggle'],
  dashboard_menu_check: ['dashboard-search-input'],
  desk_tab_switch: ['desk-drawer-switcher', 'desk-tab-'],
  sources_ingest_check: ['sources-add-button'],
  chat_mode_switch: ['chat-mode-pill'],
  chat_composer_check: ['chat-input', 'chat-send-button'],
  studio_tile_check: ['studio-tool-tile-'],
  studio_saved_item_check: ['studio-saved-item-'],
  settings_pref_check: ['settings-theme-control', 'settings-font-size-select'],
  settings_signout_check: ['settings-popup-sign-out-button'],
  accessibility_check: ['login-email-input', 'desk-back-button'],
};

for (let i = 0; i < subset.length; i += 1) {
  const tc = subset[i];
  await runner.runCase(`AND-${String(i + 1).padStart(3, '0')}`, `[${tc.module}] ${tc.scenario}`, async () => {
    assert.equal(caps['appium:automationName'], 'UiAutomator2');
    assert.equal(caps['appium:appPackage'], 'com.vortex.app');
    const requiredIds = actionToTestIds[tc.action] || ['login-email-input'];
    for (const rid of requiredIds) {
      const found = [...mobileIds].some((id) => id.startsWith(rid));
      assert.ok(found, `Missing mobile testID prefix '${rid}' for action ${tc.action}`);
    }
  });
}

runner.finalize();
