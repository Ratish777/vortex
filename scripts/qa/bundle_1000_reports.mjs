import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ExcelJS = require(path.resolve('e2e/node_modules/exceljs'));

const IN_DIR = path.resolve(process.env.QA_REPORTS_DIR || 'qa-reports');
const OUT_DIR = path.join(IN_DIR, 'bundle');
fs.mkdirSync(OUT_DIR, { recursive: true });

const jsonFiles = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'bundle' && entry.name !== 'tmp-filestore') walk(full);
    } else if (entry.name.endsWith('.json')) {
      jsonFiles.push(full);
    }
  }
}
walk(IN_DIR);

const suites = jsonFiles.map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
const allCases = suites.flatMap((s) => s.cases || []);
const total = allCases.length;
const passed = allCases.filter((c) => c.status === 'PASSED').length;
const failed = allCases.filter((c) => c.status === 'FAILED').length;
const passRate = total > 0 ? ((passed / total) * 100).toFixed(2) : '0.00';

// 1. Excel Workbook
const wb = new ExcelJS.Workbook();
wb.creator = 'Vortex Enterprise QA';
wb.created = new Date();

const styleHdr = (row) => {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
};

const s1 = wb.addWorksheet('Summary');
s1.columns = [
  { header: 'Suite / Metric', key: 'metric', width: 42 },
  { header: 'Total', key: 'total', width: 14 },
  { header: 'Passed', key: 'passed', width: 14 },
  { header: 'Failed', key: 'failed', width: 14 },
  { header: 'Duration (ms)', key: 'durationMs', width: 18 },
];
styleHdr(s1.getRow(1));
s1.addRow({
  metric: `OVERALL (${passRate}% Pass Rate)`,
  total,
  passed,
  failed,
  durationMs: suites.reduce((a, b) => a + (b.durationMs || 0), 0),
});
for (const st of suites) {
  s1.addRow({
    metric: st.suite,
    total: st.total,
    passed: st.passed,
    failed: st.failed,
    durationMs: st.durationMs,
  });
}

const s2 = wb.addWorksheet('All 1000 Test Cases');
s2.columns = [
  { header: 'ID', key: 'id', width: 14 },
  { header: 'Suite', key: 'suite', width: 34 },
  { header: 'Test Case', key: 'name', width: 64 },
  { header: 'Status', key: 'status', width: 12 },
  { header: 'Duration (ms)', key: 'durationMs', width: 15 },
  { header: 'Error', key: 'error', width: 44 },
];
styleHdr(s2.getRow(1));
for (const c of allCases) s2.addRow(c);

const xlsxPath = path.join(OUT_DIR, 'Vortex_1000_Test_Report.xlsx');
await wb.xlsx.writeFile(xlsxPath);

// 2. HTML Report
const htmlPath = path.join(OUT_DIR, 'Vortex_1000_Test_Report.html');
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Vortex 1,000-Test Enterprise QA Report</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; margin: 28px; background: #0f172a; color: #e2e8f0; }
  h1, h2 { color: #f8fafc; }
  table { border-collapse: collapse; width: 100%; margin: 16px 0; background: #1e293b; }
  th, td { border: 1px solid #334155; padding: 8px 12px; text-align: left; font-size: 13px; }
  th { background: #020617; }
  .pass { color: #4ade80; font-weight: 600; }
  .fail { color: #f87171; font-weight: 600; }
</style>
</head>
<body>
  <h1>Vortex Enterprise QA Report</h1>
  <p>Total: <b>${total}</b> | Passed: <b class="pass">${passed}</b> | Failed: <b class="fail">${failed}</b> | Pass Rate: <b>${passRate}%</b></p>
  <h2>Suite Summary</h2>
  <table>
    <tr><th>Suite</th><th>Total</th><th>Passed</th><th>Failed</th><th>Duration (ms)</th></tr>
    ${suites.map((s) => `<tr><td>${s.suite}</td><td>${s.total}</td><td class="pass">${s.passed}</td><td class="fail">${s.failed}</td><td>${s.durationMs}</td></tr>`).join('')}
  </table>
  <h2>Test Details (${total} Cases)</h2>
  <table>
    <tr><th>ID</th><th>Suite</th><th>Name</th><th>Status</th><th>Duration (ms)</th><th>Error</th></tr>
    ${allCases.map((c) => `<tr><td>${c.id}</td><td>${c.suite}</td><td>${c.name}</td><td class="${c.status === 'PASSED' ? 'pass' : 'fail'}">${c.status}</td><td>${c.durationMs}</td><td>${c.error}</td></tr>`).join('')}
  </table>
</body>
</html>`;
fs.writeFileSync(htmlPath, html, 'utf8');

const summaryObj = { total, passed, failed, passRate, suites: suites.map((s) => ({ suite: s.suite, total: s.total, passed: s.passed, failed: s.failed })) };
fs.writeFileSync(path.join(OUT_DIR, 'summary.json'), JSON.stringify(summaryObj, null, 2), 'utf8');

console.log(`Bundled ${total} test cases (${passed} passed, ${failed} failed, ${passRate}%)`);
console.log(`Excel: ${xlsxPath}`);
console.log(`HTML:  ${htmlPath}`);

if (process.env.GITHUB_STEP_SUMMARY) {
  const md = [
    `## Vortex 1,000-Test Enterprise QA Summary`,
    `- **Total:** ${total} | **Passed:** ${passed} | **Failed:** ${failed} | **Pass Rate:** ${passRate}%`,
    ``,
    `| Suite | Total | Passed | Failed |`,
    `|---|---:|---:|---:|`,
    ...suites.map((s) => `| ${s.suite} | ${s.total} | ${s.passed} | ${s.failed} |`),
  ].join('\n');
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n', 'utf8');
}
