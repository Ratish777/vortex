import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ExcelJS = require(path.resolve('../e2e/node_modules/exceljs'));

const RESULTS = [];

export function recordCaseResult(entry) {
  RESULTS.push(entry);
}

export async function writeAppiumExcelReport(records, outPath = path.resolve('reports/Vortex_Appium_300_Tests.xlsx')) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Vortex Appium QA';
  wb.created = new Date();

  const total = records.length;
  const passed = records.filter((r) => r.status === 'PASSED').length;
  const failed = records.filter((r) => r.status === 'FAILED').length;
  const skipped = records.filter((r) => r.status === 'NOT RUN' || r.status === 'SKIPPED').length;
  const executed = passed + failed;
  const passRate = executed > 0 ? `${((passed / executed) * 100).toFixed(2)}%` : '0.00% (Catalog)';

  // Sheet 1: Summary
  const summarySheet = wb.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 34 },
    { header: 'Value', key: 'value', width: 28 },
  ];
  const sHdr = summarySheet.getRow(1);
  sHdr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sHdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };

  summarySheet.addRows([
    { metric: 'Generated At', value: new Date().toISOString() },
    { metric: 'Total Test Cases Defined', value: total },
    { metric: 'Executed Cases', value: executed },
    { metric: 'Passed', value: passed },
    { metric: 'Failed', value: failed },
    { metric: 'Not Run / Skipped', value: skipped },
    { metric: 'Executed Pass Rate', value: passRate },
  ]);

  summarySheet.addRow({});
  const modHeader = summarySheet.addRow({ metric: 'Module Breakdown', value: 'Total Cases (Passed / Failed / Not Run)' });
  modHeader.font = { bold: true };

  const byModule = new Map();
  for (const r of records) {
    if (!byModule.has(r.module)) byModule.set(r.module, []);
    byModule.get(r.module).push(r);
  }
  for (const [mod, items] of byModule.entries()) {
    const p = items.filter((x) => x.status === 'PASSED').length;
    const f = items.filter((x) => x.status === 'FAILED').length;
    const nr = items.length - p - f;
    summarySheet.addRow({
      metric: mod,
      value: `${items.length} (${p} passed, ${f} failed, ${nr} not run)`,
    });
  }

  // Sheet 2: Test Details
  const detailsSheet = wb.addWorksheet('Test Details');
  detailsSheet.columns = [
    { header: 'Test ID', key: 'id', width: 12 },
    { header: 'Module', key: 'module', width: 26 },
    { header: 'Feature Area', key: 'area', width: 24 },
    { header: 'Scenario', key: 'scenario', width: 58 },
    { header: 'Expected Result', key: 'expected', width: 48 },
    { header: 'Priority', key: 'priority', width: 12 },
    { header: 'Status', key: 'status', width: 14 },
    { header: 'Duration (ms)', key: 'durationMs', width: 15 },
    { header: 'Error', key: 'error', width: 42 },
  ];
  const dHdr = detailsSheet.getRow(1);
  dHdr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  dHdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };

  for (const rec of records) {
    detailsSheet.addRow(rec);
  }

  await wb.xlsx.writeFile(outPath);
  return outPath;
}

export const mochaHooks = {
  afterEach() {
    const t = this.currentTest;
    if (!t) return;
    const meta = t.ctx?.caseMeta || {};
    recordCaseResult({
      id: meta.id || `AT-${String(RESULTS.length + 1).padStart(3, '0')}`,
      module: meta.module || t.parent?.title || 'Frontend E2E',
      area: meta.area || 'UI',
      scenario: t.title,
      expected: meta.expected || 'UI state matches expected assertion',
      priority: meta.priority || 'P1',
      status: t.state === 'passed' ? 'PASSED' : t.state === 'failed' ? 'FAILED' : 'SKIPPED',
      durationMs: t.duration || 0,
      error: t.err ? String(t.err.message || t.err) : '',
    });
  },
  async afterAll() {
    if (RESULTS.length > 0) {
      const out = await writeAppiumExcelReport(RESULTS);
      console.log(`Appium Excel report written: ${out} (${RESULTS.length} cases)`);
    }
  },
};
