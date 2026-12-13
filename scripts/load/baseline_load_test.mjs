import fs from 'node:fs';
import path from 'node:path';

function loadDotEnv(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const idx = line.indexOf('=');
    out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

async function getFirebaseToken(envVars) {
  const key = process.env.FIREBASE_API_KEY || envVars.FIREBASE_API_KEY;
  const email = process.env.TEST_USER_A_EMAIL || envVars.TEST_USER_A_EMAIL;
  const password = process.env.TEST_USER_A_PASSWORD || envVars.TEST_USER_A_PASSWORD;
  if (!key || !email || !password) return null;

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${key}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  if (!res.ok) return null;
  const data = await res.json();
  return data.idToken || null;
}

const e2eEnv = loadDotEnv(path.resolve('e2e/.env'));
const BASE_URL = (process.env.BACKEND_URL || e2eEnv.BACKEND_URL || 'http://localhost:8000').replace(/\/$/, '');
const VUS = Number(process.env.LOAD_VUS || 100);
const DURATION_MS = Number(process.env.LOAD_DURATION_MS || 60000);

const token = await getFirebaseToken(e2eEnv);
const endpoints = token
  ? [
      { path: '/health', headers: {} },
      { path: '/desks', headers: { Authorization: `Bearer ${token}` } },
      { path: '/settings', headers: { Authorization: `Bearer ${token}` } },
    ]
  : [{ path: '/health', headers: {} }];

console.log(`Starting Baseline Load Test: ${VUS} VUs for ${DURATION_MS / 1000}s against ${BASE_URL}`);
console.log(`Endpoints in mix: ${endpoints.map((e) => e.path).join(', ')}`);

const latencies = [];
let totalRequests = 0;
let successCount = 0;
let errorCount = 0;
const statusCounts = {};

const startTime = Date.now();
const endTime = startTime + DURATION_MS;

async function virtualUser(vuId) {
  let idx = vuId;
  while (Date.now() < endTime) {
    const target = endpoints[idx % endpoints.length];
    idx += 1;
    const t0 = performance.now();
    try {
      const res = await fetch(`${BASE_URL}${target.path}`, {
        headers: target.headers,
        signal: AbortSignal.timeout(10000),
      });
      await res.arrayBuffer();
      const dt = performance.now() - t0;
      latencies.push(dt);
      totalRequests += 1;
      statusCounts[res.status] = (statusCounts[res.status] || 0) + 1;
      if (res.ok) successCount += 1;
      else errorCount += 1;
    } catch {
      const dt = performance.now() - t0;
      latencies.push(dt);
      totalRequests += 1;
      errorCount += 1;
      statusCounts.ERR = (statusCounts.ERR || 0) + 1;
    }
  }
}

await Promise.all(Array.from({ length: VUS }, (_, i) => virtualUser(i)));

const elapsedSec = (Date.now() - startTime) / 1000;
latencies.sort((a, b) => a - b);

const minMs = latencies[0] ?? 0;
const maxMs = latencies[latencies.length - 1] ?? 0;
const avgMs = latencies.length ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;
const p50Ms = latencies[Math.floor(latencies.length * 0.5)] ?? 0;
const p95Ms = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
const rps = totalRequests / elapsedSec;
const errorRate = totalRequests ? (errorCount / totalRequests) * 100 : 0;

const summary = {
  target: BASE_URL,
  virtual_users: VUS,
  duration_sec: Number(elapsedSec.toFixed(2)),
  total_requests: totalRequests,
  rps: Number(rps.toFixed(2)),
  success_count: successCount,
  error_count: errorCount,
  error_rate_pct: Number(errorRate.toFixed(2)),
  latency_ms: {
    min: Number(minMs.toFixed(1)),
    avg: Number(avgMs.toFixed(1)),
    p50: Number(p50Ms.toFixed(1)),
    p95: Number(p95Ms.toFixed(1)),
    max: Number(maxMs.toFixed(1)),
  },
  status_counts: statusCounts,
};

console.log('\n=== Baseline Load Test Results ===');
console.log(JSON.stringify(summary, null, 2));

const outDir = path.resolve('Vulnerability Test Results');
fs.mkdirSync(outDir, { recursive: true });
const md = `# Baseline Load Test Report

- **Target:** \`${BASE_URL}\`
- **Virtual Users:** ${VUS}
- **Duration:** ${summary.duration_sec}s
- **Endpoints Tested:** ${endpoints.map((e) => `\`${e.path}\``).join(', ')}

## Throughput & Reliability

| Metric | Value |
|---|---|
| Total Requests | ${summary.total_requests} |
| Requests per Second (RPS) | **${summary.rps} req/sec** |
| Successful (2xx) | ${summary.success_count} |
| Failed / Errors | ${summary.error_count} (${summary.error_rate_pct}%) |
| Status Breakdown | \`${JSON.stringify(summary.status_counts)}\` |

## Response Time (ms)

| Metric | Latency |
|---|---|
| Min | ${summary.latency_ms.min} ms |
| Average | **${summary.latency_ms.avg} ms** |
| Median (p50) | ${summary.latency_ms.p50} ms |
| p95 | ${summary.latency_ms.p95} ms |
| Max | ${summary.latency_ms.max} ms |
`;
fs.writeFileSync(path.join(outDir, 'load-test-report.md'), md, 'utf8');
console.log('Saved report: Vulnerability Test Results/load-test-report.md');
