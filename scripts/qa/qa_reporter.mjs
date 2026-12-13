import fs from 'node:fs';
import path from 'node:path';

export function createSuiteRunner(suiteName, outPath) {
  const cases = [];
  const tStart = Date.now();

  async function runCase(id, name, fn) {
    const t0 = performance.now();
    try {
      await fn();
      cases.push({
        id,
        suite: suiteName,
        name,
        status: 'PASSED',
        durationMs: Math.round(performance.now() - t0),
        error: '',
      });
    } catch (err) {
      cases.push({
        id,
        suite: suiteName,
        name,
        status: 'FAILED',
        durationMs: Math.round(performance.now() - t0),
        error: String(err?.message || err),
      });
    }
  }

  function finalize() {
    const total = cases.length;
    const passed = cases.filter((c) => c.status === 'PASSED').length;
    const failed = cases.filter((c) => c.status === 'FAILED').length;
    const summary = {
      suite: suiteName,
      total,
      passed,
      failed,
      durationMs: Date.now() - tStart,
      cases,
    };
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(summary, null, 2), 'utf8');
    console.log(`[${suiteName}] Total=${total}, Passed=${passed}, Failed=${failed} (${summary.durationMs}ms)`);
    if (failed > 0) {
      for (const f of cases.filter((c) => c.status === 'FAILED').slice(0, 10)) {
        console.error(`  FAIL ${f.id}: ${f.name} -> ${f.error}`);
      }
      process.exitCode = 1;
    }
  }

  return { runCase, finalize };
}
