import path from 'node:path';
import { expect } from 'chai';
import { apiClient } from '../../src/api/apiClient.js';
import { cleanupTrackedDesks, registerDeskForCleanup } from '../../src/api/cleanupHelper.js';
import { getTokenForUserA, getTokenForUserB } from '../../src/api/firebaseAuth.js';
import { seedDesk } from '../../src/api/seedHelper.js';
import { assertApiEnv, env } from '../../src/config/env.js';

describe('Vortex Backend API', function () {
  let tokenA = '';
  let tokenB = '';

  before(async function () {
    assertApiEnv();
    [tokenA, tokenB] = await Promise.all([getTokenForUserA(), getTokenForUserB()]);
    await Promise.all([apiClient.verifyAuth(tokenA), apiClient.verifyAuth(tokenB)]);
  });

  after(async function () {
    await cleanupTrackedDesks();
  });

  it('@api GET /health returns ok status and mongodb ok', async function () {
    const res = await apiClient.health();
    expect(res.status).to.equal(200);
    expect(res.json).to.be.an('object');
    expect(res.json.status).to.equal('ok');
    expect(res.json.mongodb).to.equal('ok');
  });

  it('@api Protected routes return 401 without a token', async function () {
    const endpoints = ['/me', '/desks', '/settings', '/storage/usage'];
    for (const ep of endpoints) {
      const res = await apiClient.request(ep);
      expect(res.status, `Expected 401 for ${ep}`).to.equal(401);
    }
  });

  it('@api User B gets 404 for User A Desk and search/chat returns none of A chunks', async function () {
    const { desk: deskA, source: sourceA } = await seedDesk({
      token: tokenA,
      title: `Isolation Desk A ${Date.now()}`,
      withPdf: true,
      waitUntilReady: true,
    });
    expect(sourceA?.id).to.be.a('string');

    // User B cannot access User A's Desk or sources or chat
    const getDeskRes = await apiClient.getDesk(tokenB, deskA.id);
    expect(getDeskRes.status).to.equal(404);

    const patchDeskRes = await apiClient.updateDesk(tokenB, deskA.id, { title: 'Tampered' });
    expect(patchDeskRes.status).to.equal(404);

    const deleteDeskRes = await apiClient.deleteDesk(tokenB, deskA.id);
    expect(deleteDeskRes.status).to.equal(404);

    const listSourcesRes = await apiClient.listSources(tokenB, deskA.id);
    expect(listSourcesRes.status).to.equal(404);

    const getPageRes = await apiClient.getSourcePage(tokenB, sourceA.id, 1);
    expect(getPageRes.status).to.equal(404);

    // User B searching Desks sees none of A's Desks
    const searchB = await apiClient.listDesks(tokenB, { q: deskA.title });
    expect(searchB.status).to.equal(200);
    expect(searchB.json.map((d) => d.id)).to.not.include(deskA.id);

    // User B's own Desk chat returns none of A's unique chunk facts
    const { desk: deskB } = await seedDesk({
      token: tokenB,
      title: `Isolation Desk B ${Date.now()}`,
      withPdf: false,
    });
    const chatB = await apiClient.chatSync(
      tokenB,
      deskB.id,
      'What does VORTEX_QA_FACT_MARKER_7492 refer to?',
    );
    expect(chatB.status).to.equal(200);
    const assistantMsg = chatB.json?.assistant_message;
    expect(assistantMsg?.citations || []).to.have.lengthOf(0);
    expect(assistantMsg?.content || '').to.not.include('VORTEX_QA_FACT_MARKER_7492');
  });

  it('@api Rejects wrong file type and PDF with invalid magic bytes', async function () {
    const { desk } = await seedDesk({
      token: tokenA,
      title: `Validation Desk ${Date.now()}`,
    });

    const badExtRes = await apiClient.uploadSourceFile(
      tokenA,
      desk.id,
      path.join(env.fixturesDir, 'unsupported.exe'),
    );
    expect(badExtRes.status).to.equal(400);

    const badMagicRes = await apiClient.uploadSourceFile(
      tokenA,
      desk.id,
      path.join(env.fixturesDir, 'fake_corrupt.pdf'),
    );
    expect(badMagicRes.status).to.equal(400);
  });

  it('@api Rejects links to private or localhost addresses (SSRF guard)', async function () {
    const { desk } = await seedDesk({
      token: tokenA,
      title: `SSRF Guard Desk ${Date.now()}`,
    });

    const blockedUrls = [
      'http://localhost:8000/health',
      'http://127.0.0.1:8080/admin',
      'http://169.254.169.254/latest/meta-data/',
      'http://10.0.0.5/internal',
      'file:///etc/passwd',
    ];

    for (const badUrl of blockedUrls) {
      const res = await apiClient.addSourceLink(tokenA, desk.id, badUrl, 'Blocked');
      expect(res.status, `Expected 400 for ${badUrl}`).to.equal(400);
    }
  });

  it('@api Deleting a Desk removes its sources, chunks, studio items, and files', async function () {
    const { desk, source } = await seedDesk({
      token: tokenA,
      title: `Cascade Delete Desk ${Date.now()}`,
      withPdf: true,
      waitUntilReady: true,
    });

    // Verify source page & preview image exist before deletion
    const pageBefore = await apiClient.getSourcePage(tokenA, source.id, 1);
    expect(pageBefore.status).to.equal(200);
    expect(pageBefore.json.full_text).to.include('Tsirelson');

    const imgBefore = await apiClient.request(`/sources/${source.id}/page/1/image`, {
      token: tokenA,
      isJson: false,
    });
    expect(imgBefore.status).to.equal(200);

    // Create a Studio item and wait for it to finish (or verify it exists)
    const studioRes = await apiClient.createStudioItem(tokenA, desk.id, 'flashcards', {
      count: 3,
      label: 'All Sources',
    });
    expect(studioRes.status).to.equal(202);
    const studioItemId = studioRes.json.item.id;
    const studioJobId = studioRes.json.job_id;
    if (studioJobId) {
      await apiClient.waitForJobComplete(tokenA, studioJobId, { timeoutMs: 120000 }).catch(() => {});
    }

    const studioBefore = await apiClient.getStudioItem(tokenA, studioItemId);
    expect(studioBefore.status).to.equal(200);

    // Delete the Desk
    const delRes = await apiClient.deleteDesk(tokenA, desk.id);
    expect(delRes.status).to.equal(204);

    // Verify cascade deletion of Desk, source, page/chunks, studio item, and file preview
    expect((await apiClient.getDesk(tokenA, desk.id)).status).to.equal(404);
    expect((await apiClient.listSources(tokenA, desk.id)).status).to.equal(404);
    expect((await apiClient.getSourcePage(tokenA, source.id, 1)).status).to.equal(404);
    expect(
      (await apiClient.request(`/sources/${source.id}/page/1/image`, { token: tokenA, isJson: false })).status,
    ).to.equal(404);
    expect((await apiClient.getStudioItem(tokenA, studioItemId)).status).to.equal(404);
  });

  it('@api Uploading the same file twice reuses parse/embedding cache', async function () {
    const deskRes = await apiClient.createDesk(tokenA, {
      title: `Cache Reuse Desk ${Date.now()}`,
    });
    expect(deskRes.status).to.equal(201);
    const deskId = deskRes.json.id;
    registerDeskForCleanup(tokenA, deskId);

    const pdfPath = path.join(env.fixturesDir, 'vortex_study_facts.pdf');

    const t1 = Date.now();
    const up1 = await apiClient.uploadSourceFile(tokenA, deskId, pdfPath, 'facts_copy1.pdf');
    expect(up1.status).to.equal(202);
    const job1 = await apiClient.waitForJobComplete(tokenA, up1.json.job_id, { timeoutMs: 120000 });
    const dur1 = Date.now() - t1;

    const t2 = Date.now();
    const up2 = await apiClient.uploadSourceFile(tokenA, deskId, pdfPath, 'facts_copy2.pdf');
    expect(up2.status).to.equal(202);
    const job2 = await apiClient.waitForJobComplete(tokenA, up2.json.job_id, { timeoutMs: 120000 });
    const dur2 = Date.now() - t2;

    expect(up1.json.source.file_hash).to.equal(up2.json.source.file_hash);
    expect(job1.status).to.equal('completed');
    expect(job2.status).to.equal('completed');

    // Both sources should have identical parsed page counts and be searchable
    const sourcesRes = await apiClient.listSources(tokenA, deskId);
    expect(sourcesRes.status).to.equal(200);
    expect(sourcesRes.json).to.have.lengthOf(2);
    expect(sourcesRes.json[0].pages).to.equal(2);
    expect(sourcesRes.json[1].pages).to.equal(2);
    // Second run shouldn't take significantly longer than first when cache hits
    expect(dur2).to.be.lessThan(Math.max(dur1 * 1.5, 30000));
  });
});
