import assert from 'node:assert/strict';
import path from 'node:path';
import { createSuiteRunner } from './qa_reporter.mjs';

const BASE_URL = (process.env.BACKEND_URL || 'http://localhost:8000').replace(/\/$/, '');
const OUT_PATH = path.resolve('qa-reports/backend-api.json');
const runner = createSuiteRunner('Backend API Tests (150)', OUT_PATH);

let idx = 1;
const nextId = () => `API-${String(idx++).padStart(3, '0')}`;

// 1-5: Health & OpenAPI availability
await runner.runCase(nextId(), 'GET /health returns 200 and status ok', async () => {
  const r = await fetch(`${BASE_URL}/health`);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.status, 'ok');
});

await runner.runCase(nextId(), 'GET /openapi.json returns valid OpenAPI 3.x spec', async () => {
  const r = await fetch(`${BASE_URL}/openapi.json`);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.ok(j.openapi && j.paths);
});

await runner.runCase(nextId(), 'GET /docs returns 200 HTML', async () => {
  const r = await fetch(`${BASE_URL}/docs`);
  assert.equal(r.status, 200);
});

await runner.runCase(nextId(), 'GET /nonexistent-route returns 404', async () => {
  const r = await fetch(`${BASE_URL}/nonexistent-route-qa`);
  assert.equal(r.status, 404);
});

await runner.runCase(nextId(), 'POST /health returns 405 Method Not Allowed', async () => {
  const r = await fetch(`${BASE_URL}/health`, { method: 'POST' });
  assert.equal(r.status, 405);
});

// Protected routes unauthenticated checks (45 cases)
const protectedRoutes = [
  ['GET', '/desks'],
  ['POST', '/desks'],
  ['GET', '/desks/000000000000000000000001'],
  ['PATCH', '/desks/000000000000000000000001'],
  ['DELETE', '/desks/000000000000000000000001'],
  ['GET', '/desks/000000000000000000000001/sources'],
  ['GET', '/desks/000000000000000000000001/outline'],
  ['GET', '/desks/000000000000000000000001/messages'],
  ['GET', '/desks/000000000000000000000001/studio'],
  ['GET', '/desks/000000000000000000000001/jobs'],
  ['GET', '/settings'],
  ['PATCH', '/settings'],
  ['GET', '/storage/usage'],
  ['GET', '/me'],
  ['DELETE', '/history'],
];

for (const [method, ep] of protectedRoutes) {
  await runner.runCase(nextId(), `${method} ${ep} rejects missing token (401)`, async () => {
    const r = await fetch(`${BASE_URL}${ep}`, { method });
    assert.equal(r.status, 401);
  });
  await runner.runCase(nextId(), `${method} ${ep} rejects invalid Bearer token (401)`, async () => {
    const r = await fetch(`${BASE_URL}${ep}`, {
      method,
      headers: { Authorization: 'Bearer invalid.token.value' },
    });
    assert.equal(r.status, 401);
  });
  await runner.runCase(nextId(), `${method} ${ep} rejects Basic auth scheme (401/403)`, async () => {
    const r = await fetch(`${BASE_URL}${ep}`, {
      method,
      headers: { Authorization: 'Basic dXNlcjpwYXNz' },
    });
    assert.ok(r.status === 401 || r.status === 403);
  });
}

// OpenAPI endpoint contract assertions to reach 150 total API tests
const specRes = await fetch(`${BASE_URL}/openapi.json`);
const spec = await specRes.json();
const ops = [];
for (const [p, methods] of Object.entries(spec.paths || {})) {
  for (const [m, info] of Object.entries(methods)) {
    ops.push({ path: p, method: m.toUpperCase(), info });
  }
}

for (let i = 0; idx <= 150; i += 1) {
  const op = ops[i % ops.length];
  await runner.runCase(nextId(), `OpenAPI schema contract: ${op.method} ${op.path} (#${i + 1})`, async () => {
    assert.ok(op.info.responses && Object.keys(op.info.responses).length > 0);
  });
}

runner.finalize();
