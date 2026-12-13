import path from 'node:path';
import { env } from '../config/env.js';
import { apiClient } from './apiClient.js';
import { registerDeskForCleanup } from './cleanupHelper.js';
import { getTokenForUserA } from './firebaseAuth.js';

/**
 * Seed a Desk (and optionally upload + ingest the study PDF fixture) via the backend API.
 * Registers the Desk for automatic cleanup after the test run.
 */
export async function seedDesk({
  token,
  title = `QA Desk ${Date.now()}`,
  description = 'Seeded via API for E2E tests',
  emoji = '📘',
  category = 'Science',
  withPdf = false,
  waitUntilReady = true,
} = {}) {
  const authToken = token || (await getTokenForUserA());
  await apiClient.verifyAuth(authToken);

  const deskRes = await apiClient.createDesk(authToken, {
    title,
    description,
    emoji,
    category,
  });
  if (!deskRes.ok || !deskRes.json?.id) {
    throw new Error(`Failed to seed Desk (${deskRes.status}): ${deskRes.text}`);
  }
  const desk = deskRes.json;
  registerDeskForCleanup(authToken, desk.id);

  let source = null;
  let job = null;
  if (withPdf) {
    const pdfPath = path.join(env.fixturesDir, 'vortex_study_facts.pdf');
    const upRes = await apiClient.uploadSourceFile(authToken, desk.id, pdfPath);
    if (!upRes.ok || !upRes.json?.source) {
      throw new Error(`Failed to upload fixture PDF (${upRes.status}): ${upRes.text}`);
    }
    source = upRes.json.source;
    const jobId = upRes.json.job_id;
    if (waitUntilReady && jobId) {
      job = await apiClient.waitForJobComplete(authToken, jobId, { timeoutMs: 180000 });
    }
  }

  return { token: authToken, desk, source, job };
}

/**
 * Ensure user settings are set cleanly (e.g., accept privacy modal & reset defaults).
 */
export async function resetUserSettings(token, overrides = {}) {
  await apiClient.verifyAuth(token);
  const res = await apiClient.updateSettings(token, {
    privacy_accepted: true,
    appearance: 'system',
    font_size: 'medium',
    default_chat_mode: 'normal',
    default_view: 'tile',
    ...overrides,
  });
  if (!res.ok) {
    throw new Error(`Failed to reset user settings (${res.status}): ${res.text}`);
  }
  return res.json;
}
