import fs from 'node:fs/promises';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { env } from '../config/env.js';

/**
 * Generate Vortex_E2E_Report.xlsx with 3 sheets:
 * 1) Summary (date, device, Android version, total, passed, failed, skipped, pass %, duration)
 * 2) Test Cases (ID, module, scenario, tag, status, duration)
 * 3) Failed Tests (name, reason, screenshot path)
 */
export async function generateExcelReport({
  results,
  deviceModel = 'N/A (API only)',
  androidVersion = 'N/A',
  totalDurationMs = 0,
}) {
  await fs.mkdir(env.reportsDir, { recursive: true });
  const outPath = path.join(env.reportsDir, 'Vortex_E2E_Report.xlsx');

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Vortex E2E Suite';
  workbook.created = new Date();

  const total = results.length;
  const passed = results.filter((r) => r.status === 'passed').length;
  const failed = results.filter((r) => r.status === 'failed').length;
  const skipped = results.filter((r) => r.status === 'skipped').length;
  const executed = passed + failed;
  const passPct = executed > 0 ? ((passed / executed) * 100).toFixed(2) + '%' : '0.00%';
  const durationSec = (totalDurationMs / 1000).toFixed(2) + 's';

  // Sheet 1: Summary
  const summarySheet = workbook.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 26 },
    { header: 'Value', key: 'value', width: 42 },
  ];
  summarySheet.getRow(1).font = { bold: true };
  summarySheet.addRows([
    { metric: 'Date', value: new Date().toISOString() },
    { metric: 'Device', value: deviceModel },
    { metric: 'Android Version', value: androidVersion },
    { metric: 'Total', value: total },
    { metric: 'Passed', value: passed },
    { metric: 'Failed', value: failed },
    { metric: 'Skipped', value: skipped },
    { metric: 'Pass %', value: passPct },
    { metric: 'Duration', value: durationSec },
  ]);

  // Sheet 2: Test Cases
  const casesSheet = workbook.addWorksheet('Test Cases');
  casesSheet.columns = [
    { header: 'ID', key: 'id', width: 12 },
    { header: 'Module', key: 'module', width: 22 },
    { header: 'Scenario', key: 'scenario', width: 58 },
    { header: 'Tag', key: 'tag', width: 14 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Duration', key: 'duration', width: 14 },
  ];
  casesSheet.getRow(1).font = { bold: true };
  results.forEach((r, idx) => {
    casesSheet.addRow({
      id: `TC-${String(idx + 1).padStart(3, '0')}`,
      module: r.module,
      scenario: r.scenario,
      tag: r.tag,
      status: r.status.toUpperCase(),
      duration: `${(r.durationMs / 1000).toFixed(2)}s`,
    });
  });

  // Sheet 3: Failed Tests
  const failedSheet = workbook.addWorksheet('Failed Tests');
  failedSheet.columns = [
    { header: 'Name', key: 'name', width: 46 },
    { header: 'Reason', key: 'reason', width: 64 },
    { header: 'Screenshot Path', key: 'screenshotPath', width: 64 },
  ];
  failedSheet.getRow(1).font = { bold: true };
  results
    .filter((r) => r.status === 'failed')
    .forEach((r) => {
      failedSheet.addRow({
        name: r.fullTitle,
        reason: r.reason || 'Assertion failed',
        screenshotPath: r.screenshotPath || '(no screenshot)',
      });
    });

  await workbook.xlsx.writeFile(outPath);
  return outPath;
}
