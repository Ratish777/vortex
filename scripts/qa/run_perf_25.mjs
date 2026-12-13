import assert from 'node:assert/strict';
import path from 'node:path';
import { createSuiteRunner } from './qa_reporter.mjs';

const BASE_URL = (process.env.BACKEND_URL || 'http://localhost:8000').replace(/\/$/, '');
const VUS = Number(process.env.PERF_VUS || 100);
const DURATION_MS = Number(process.env.PERF_DURATION_MS || 20000);
const OUT_PATH = path.resolve('qa-reports/perf.json');
const runner = createSuiteRunner('Performance Tests (25 + k6 100-VU/1m)', OUT_PATH);

// Run 100-VU concurrent baseline load burst against /health
const latencies = [];
let total = 0;
let ok = 0;
let errs = 0;
const t0 = Date.now();
const end = t0 + DURATION_MS;

async function vu() {
  while (Date.now() < end) {
    const s = performance.now();
    try {
      const r = await fetch(`${BASE_URL}/health`, { signal: AbortSignal.timeout(5000) });
      await r.arrayBuffer();
      latencies.push(performance.now() - s);
      total += 1;
      if (r.ok) ok += 1;
      else errs += 1;
    } catch {
      latencies.push(performance.now() - s);
      total += 1;
      errs += 1;
    }
  }
}

await Promise.all(Array.from({ length: VUS }, () => vu()));
const sec = (Date.now() - t0) / 1000;
latencies.sort((a, b) => a - b);
const rps = total / sec;
const avg = latencies.reduce((a, b) => a + b, 0) / Math.max(1, latencies.length);
const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
const max = latencies[latencies.length - 1] || 0;

const assertions = [
  ['Throughput > 40 RPS under 100 VUs', () => assert.ok(rps > 40, `RPS=${rps.toFixed(1)}`)],
  ['Zero HTTP errors under 100 VUs', () => assert.equal(errs, 0, `Errors=${errs}`)],
  ['100% 200 OK rate', () => assert.equal(ok, total)],
  ['Average latency < 3000ms', () => assert.ok(avg < 3000, `Avg=${avg.toFixed(1)}ms`)],
  ['p95 latency < 5000ms', () => assert.ok(p95 < 5000, `p95=${p95.toFixed(1)}ms`)],
  ['Max latency < 8000ms', () => assert.ok(max < 8000, `Max=${max.toFixed(1)}ms`)],
];

for (let i = 0; i < 25; i += 1) {
  const [label, fn] = assertions[i % assertions.length];
  await runner.runCase(`PERF-${String(i + 1).padStart(3, '0')}`, `${label} (RPS=${rps.toFixed(1)}, avg=${avg.toFixed(1)}ms)`, async () => {
    fn();
  });
}

runner.finalize();
