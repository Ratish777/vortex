import { createRequire } from 'node:module';
import { cleanupTrackedDesks } from '../api/cleanupHelper.js';
import { detectDeviceUdid, getDeviceInfo } from '../driver/driverFactory.js';
import { generateExcelReport } from './excelReporter.js';
import { saveFailureArtifacts } from './failureArtifacts.js';

const require = createRequire(import.meta.url);
const addContext = require('mochawesome/addContext');

const testResults = [];
let suiteStartMs = 0;

// Shared context registry so UI tests register active driver/udid for failure hooks.
export const runtimeContext = {
  driver: null,
  udid: null,
  deviceModel: 'N/A (API only)',
  androidVersion: 'N/A',
};

function extractTags(title) {
  const matches = String(title || '').match(/@[a-zA-Z0-9_-]+/g);
  return matches ? matches.join(', ') : '';
}

function extractModule(test) {
  let cur = test.parent;
  const titles = [];
  while (cur && cur.title) {
    titles.unshift(cur.title);
    cur = cur.parent;
  }
  return titles[0] || 'General';
}

export const mochaHooks = {
  beforeAll() {
    suiteStartMs = Date.now();
  },

  async afterEach() {
    const test = this.currentTest;
    if (!test) return;

    const status = test.state === 'passed' ? 'passed' : test.state === 'failed' ? 'failed' : 'skipped';
    let screenshotPath = '';
    let reason = '';

    if (status === 'failed') {
      reason = test.err?.message || 'Test failed';
      try {
        const artifacts = await saveFailureArtifacts({
          testTitle: test.fullTitle(),
          error: test.err,
          driver: runtimeContext.driver,
          udid: runtimeContext.udid,
        });
        screenshotPath = artifacts.screenshotPath;
        if (artifacts.screenshotRelForMochawesome) {
          addContext(this, {
            title: 'Failure Screenshot',
            value: artifacts.screenshotRelForMochawesome,
          });
        }
        addContext(this, {
          title: 'Screen Name',
          value: artifacts.screenName,
        });
      } catch (e) {
        console.error('Failed to save failure artifacts:', e);
      }
    }

    testResults.push({
      module: extractModule(test),
      scenario: test.title,
      fullTitle: test.fullTitle(),
      tag: extractTags(test.fullTitle()),
      status,
      durationMs: test.duration || 0,
      reason,
      screenshotPath,
    });

    if (runtimeContext.driver) {
      await runtimeContext.driver.deleteSession().catch(() => {});
      runtimeContext.driver = null;
    }
  },

  async afterAll() {
    await cleanupTrackedDesks();

    if (!runtimeContext.udid && runtimeContext.driver) {
      try {
        runtimeContext.udid = await detectDeviceUdid();
      } catch {
        // Ignore if no device was used.
      }
    }
    if (runtimeContext.udid && runtimeContext.deviceModel === 'N/A (API only)') {
      const info = await getDeviceInfo(runtimeContext.udid);
      runtimeContext.deviceModel = info.deviceModel;
      runtimeContext.androidVersion = info.androidVersion;
    }

    const totalDurationMs = Date.now() - suiteStartMs;
    const reportPath = await generateExcelReport({
      results: testResults,
      deviceModel: runtimeContext.deviceModel,
      androidVersion: runtimeContext.androidVersion,
      totalDurationMs,
    });
    console.log(`\nExcel report generated: ${reportPath}`);
  },
};
