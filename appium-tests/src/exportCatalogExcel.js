import { writeAppiumExcelReport } from './excelSummaryReporter.js';
import { APPIUM_TEST_CATALOG } from './testCatalog.js';

const records = APPIUM_TEST_CATALOG.map((c) => ({
  id: c.id,
  module: c.module,
  area: c.area,
  scenario: c.scenario,
  expected: c.expected,
  priority: c.priority,
  status: 'NOT RUN',
  durationMs: 0,
  error: '',
}));

const out = await writeAppiumExcelReport(records);
console.log(`Exported ${records.length} Appium test cases to ${out}`);
