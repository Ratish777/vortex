import { Platform } from 'react-native';
import { API_URL, sendChatSync, type ChatMode, type Citation } from './api';
import { getIdToken } from './auth';

export interface StreamCallbacks {
  onToken: (text: string) => void;
  onCitations: (citations: Citation[]) => void;
  onDone: () => void;
}

class StreamServerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StreamServerError';
  }
}

function parseSseFrames(
  chunkBuffer: string,
  onEvent: (event: string, data: string) => void,
): string {
  const parts = chunkBuffer.split(/\r?\n\r?\n/);
  const remainder = parts.pop() ?? '';
  for (const frame of parts) {
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of frame.split(/\r?\n/)) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length > 0) {
      onEvent(eventName, dataLines.join('\n'));
    }
  }
  return remainder;
}

export class StreamAbortedError extends Error {
  constructor() {
    super('Generation stopped.');
    this.name = 'StreamAbortedError';
  }
}

async function streamViaFetch(
  url: string,
  token: string | null,
  body: string,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
): Promise<boolean> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(url, { method: 'POST', headers, body, signal });
  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new StreamServerError(errText || `Chat request failed (${response.status})`);
  }
  if (!response.body || typeof response.body.getReader !== 'function') {
    return false;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let receivedToken = false;
  let serverError = '';

  const dispatch = (event: string, data: string) => {
    try {
      const parsed = JSON.parse(data);
      if (event === 'token' && typeof parsed.text === 'string') {
        receivedToken = true;
        callbacks.onToken(parsed.text);
      } else if (event === 'citations' && Array.isArray(parsed)) {
        callbacks.onCitations(parsed as Citation[]);
      } else if (event === 'error') {
        serverError = String(parsed.message || 'Chat generation failed.');
      }
    } catch {
      // Ignore malformed JSON frame.
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    buffer = parseSseFrames(buffer, dispatch);
    if (serverError) {
      throw new StreamServerError(serverError);
    }
  }
  if (buffer.trim()) {
    parseSseFrames(`${buffer}\n\n`, dispatch);
    if (serverError) {
      throw new StreamServerError(serverError);
    }
  }
  if (receivedToken) {
    callbacks.onDone();
  }
  return receivedToken;
}

function streamViaXhr(
  url: string,
  token: string | null,
  body: string,
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Content-Type', 'application/json');
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    const onAbort = () => {
      xhr.abort();
      reject(new StreamAbortedError());
    };
    if (signal) {
      if (signal.aborted) {
        reject(new StreamAbortedError());
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    let cursor = 0;
    let buffer = '';
    let receivedToken = false;
    let serverError = '';

    const dispatch = (event: string, data: string) => {
      try {
        const parsed = JSON.parse(data);
        if (event === 'token' && typeof parsed.text === 'string') {
          receivedToken = true;
          callbacks.onToken(parsed.text);
        } else if (event === 'citations' && Array.isArray(parsed)) {
          callbacks.onCitations(parsed as Citation[]);
        } else if (event === 'error') {
          serverError = String(parsed.message || 'Chat generation failed.');
        }
      } catch {
        // Ignore malformed frame.
      }
    };

    xhr.onprogress = () => {
      const text = xhr.responseText || '';
      const delta = text.slice(cursor);
      cursor = text.length;
      if (delta) {
        buffer += delta;
        buffer = parseSseFrames(buffer, dispatch);
      }
    };

    xhr.onload = () => {
      if (buffer.trim()) parseSseFrames(`${buffer}\n\n`, dispatch);
      if (serverError) {
        reject(new StreamServerError(serverError));
        return;
      }
      if (xhr.status >= 400) {
        reject(new StreamServerError(xhr.responseText || `Chat request failed (${xhr.status})`));
        return;
      }
      if (xhr.status >= 200 && xhr.status < 300 && receivedToken) {
        callbacks.onDone();
        resolve(true);
      } else {
        resolve(false);
      }
    };

    xhr.onerror = () => resolve(false);
    xhr.ontimeout = () => resolve(false);
    xhr.send(body);
  });
}

/**
 * Stream chat over SSE (fetch on web, XMLHttpRequest on Android)
 * with automatic fallback ONLY when SSE transport isn't supported (F9).
 * Explicit server errors fail once without duplicating the user message.
 */
export async function streamDeskChat(
  deskId: string,
  payload: { message: string; chapter_id?: string; topic_id?: string; mode?: ChatMode },
  callbacks: StreamCallbacks,
  signal?: AbortSignal,
): Promise<void> {
  const token = await getIdToken();
  const url = `${API_URL}/desks/${deskId}/chat`;
  const body = JSON.stringify({ ...payload, stream: true });

  let streamed = false;
  try {
    if (Platform.OS === 'web') {
      streamed = await streamViaFetch(url, token, body, callbacks, signal);
    } else {
      streamed = await streamViaXhr(url, token, body, callbacks, signal);
    }
  } catch (err) {
    if (err instanceof StreamAbortedError || (err as Error)?.name === 'AbortError' || signal?.aborted) {
      throw new StreamAbortedError();
    }
    if (err instanceof StreamServerError) {
      throw err;
    }
    streamed = false;
  }

  if (signal?.aborted) {
    throw new StreamAbortedError();
  }

  if (!streamed) {
    const syncRes = await sendChatSync(deskId, payload);
    callbacks.onToken(syncRes.assistant_message.content);
    callbacks.onCitations(syncRes.assistant_message.citations || []);
    callbacks.onDone();
  }
}
