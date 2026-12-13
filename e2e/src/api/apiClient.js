import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';

export class ApiClient {
  constructor(baseUrl = env.backendUrl) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async request(endpoint, { method = 'GET', token, body, headers = {}, isJson = true } = {}) {
    const reqHeaders = { ...headers };
    if (token) {
      reqHeaders.Authorization = `Bearer ${token}`;
    }
    let finalBody = body;
    if (body !== undefined && isJson && !(body instanceof FormData)) {
      reqHeaders['Content-Type'] = 'application/json';
      finalBody = JSON.stringify(body);
    }

    const res = await fetch(`${this.baseUrl}${endpoint}`, {
      method,
      headers: reqHeaders,
      body: finalBody,
    });

    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }

    return {
      status: res.status,
      ok: res.ok,
      headers: res.headers,
      text,
      json,
    };
  }

  health() {
    return this.request('/health');
  }

  verifyAuth(token) {
    return this.request('/auth/verify', { method: 'POST', token });
  }

  getMe(token) {
    return this.request('/me', { token });
  }

  getSettings(token) {
    return this.request('/settings', { token });
  }

  updateSettings(token, payload) {
    return this.request('/settings', { method: 'PATCH', token, body: payload });
  }

  listDesks(token, { q = '', category = '', archived = false } = {}) {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category) params.set('category', category);
    params.set('archived', String(archived));
    return this.request(`/desks?${params.toString()}`, { token });
  }

  createDesk(token, { title, description = '', emoji = '📘', category = '' }) {
    return this.request('/desks', {
      method: 'POST',
      token,
      body: { title, description, emoji, category },
    });
  }

  getDesk(token, deskId) {
    return this.request(`/desks/${deskId}`, { token });
  }

  updateDesk(token, deskId, payload) {
    return this.request(`/desks/${deskId}`, { method: 'PATCH', token, body: payload });
  }

  deleteDesk(token, deskId) {
    return this.request(`/desks/${deskId}`, { method: 'DELETE', token });
  }

  listSources(token, deskId) {
    return this.request(`/desks/${deskId}/sources`, { token });
  }

  async uploadSourceFile(token, deskId, filePath, overrideName) {
    const bytes = await fs.readFile(filePath);
    const filename = overrideName || path.basename(filePath);
    const form = new FormData();
    const mime = filename.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream';
    form.append('file', new Blob([bytes], { type: mime }), filename);
    return this.request(`/desks/${deskId}/sources/file`, {
      method: 'POST',
      token,
      body: form,
      isJson: false,
    });
  }

  addSourceLink(token, deskId, url, name = '') {
    return this.request(`/desks/${deskId}/sources/link`, {
      method: 'POST',
      token,
      body: { url, name },
    });
  }

  getSourcePage(token, sourceId, pageNum = 1) {
    return this.request(`/sources/${sourceId}/page/${pageNum}`, { token });
  }

  getJob(token, jobId) {
    return this.request(`/jobs/${jobId}`, { token });
  }

  listDeskJobs(token, deskId) {
    return this.request(`/desks/${deskId}/jobs`, { token });
  }

  chatSync(token, deskId, message, mode = 'normal') {
    return this.request(`/desks/${deskId}/chat`, {
      method: 'POST',
      token,
      body: { message, mode, stream: false },
    });
  }

  listMessages(token, deskId) {
    return this.request(`/desks/${deskId}/messages`, { token });
  }

  listStudioItems(token, deskId) {
    return this.request(`/desks/${deskId}/studio`, { token });
  }

  createStudioItem(token, deskId, tool, payload = {}) {
    return this.request(`/desks/${deskId}/studio/${tool}`, {
      method: 'POST',
      token,
      body: payload,
    });
  }

  getStudioItem(token, itemId) {
    return this.request(`/studio/${itemId}`, { token });
  }

  getStorageUsage(token) {
    return this.request('/storage/usage', { token });
  }

  /**
   * Poll a job until it reaches 'completed' or 'failed' (explicit condition polling).
   */
  async waitForJobComplete(token, jobId, { timeoutMs = 150000, pollIntervalMs = 1500 } = {}) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const res = await this.getJob(token, jobId);
      if (res.ok && res.json) {
        if (res.json.status === 'completed') return res.json;
        if (res.json.status === 'failed') {
          throw new Error(`Job ${jobId} failed: ${res.json.last_error || 'unknown error'}`);
        }
      }
      await new Promise((r) => setTimeout(r, pollIntervalMs));
    }
    throw new Error(`Timed out waiting for job ${jobId} to complete within ${timeoutMs}ms`);
  }
}

export const apiClient = new ApiClient();
