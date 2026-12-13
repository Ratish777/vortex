import { apiClient } from './apiClient.js';

const trackedDesks = new Map(); // deskId -> token

export function registerDeskForCleanup(token, deskId) {
  if (token && deskId) {
    trackedDesks.set(deskId, token);
  }
}

export async function cleanupTrackedDesks() {
  const entries = Array.from(trackedDesks.entries());
  for (const [deskId, token] of entries) {
    try {
      await apiClient.deleteDesk(token, deskId);
    } catch {
      // Best-effort cleanup; desk may already be deleted by the test.
    } finally {
      trackedDesks.delete(deskId);
    }
  }
}

/**
 * Delete all Desks (active and archived) for a given test user token.
 */
export async function cleanupAllDesksForUser(token) {
  for (const archived of [false, true]) {
    const res = await apiClient.listDesks(token, { archived });
    if (!res.ok || !Array.isArray(res.json)) continue;
    for (const desk of res.json) {
      try {
        await apiClient.deleteDesk(token, desk.id);
      } catch {
        // Ignore individual failures during cleanup.
      }
    }
  }
}
