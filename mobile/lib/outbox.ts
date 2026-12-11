import { addSourceLink, sendChatSync } from './api';
import { cache } from './cache';

export type OutboxEntry =
  | { id: string; kind: 'add_link'; deskId: string; url: string; name?: string }
  | { id: string; kind: 'chat'; deskId: string; message: string };

function outboxKey(userId: string): string {
  return `${userId}:outbox`;
}

function isNetworkFailure(err: unknown): boolean {
  const msg = String((err as Error)?.message || '').toLowerCase();
  return (
    err instanceof TypeError ||
    msg.includes('network') ||
    msg.includes('failed to fetch') ||
    msg.includes('load failed')
  );
}

export async function getOutbox(userId: string): Promise<OutboxEntry[]> {
  return (await cache.get<OutboxEntry[]>(outboxKey(userId))) ?? [];
}

export async function enqueueOutbox(userId: string, entry: OutboxEntry): Promise<void> {
  const items = await getOutbox(userId);
  const exists = items.some((item) => {
    if (item.kind !== entry.kind || item.deskId !== entry.deskId) return false;
    if (item.kind === 'chat' && entry.kind === 'chat') {
      return item.message.trim() === entry.message.trim();
    }
    if (item.kind === 'add_link' && entry.kind === 'add_link') {
      return item.url.trim() === entry.url.trim();
    }
    return false;
  });
  if (exists) return;
  items.push(entry);
  await cache.set(outboxKey(userId), items);
}

/** Flush queued offline actions when connectivity returns (F10). */
export async function flushOutbox(userId: string): Promise<number> {
  const items = await getOutbox(userId);
  if (items.length === 0) return 0;

  const remaining: OutboxEntry[] = [];
  let sent = 0;
  for (const item of items) {
    try {
      if (item.kind === 'add_link') {
        await addSourceLink(item.deskId, item.url, item.name);
      } else {
        await sendChatSync(item.deskId, { message: item.message });
      }
      sent += 1;
    } catch (err) {
      // Only keep in outbox if still offline; drop permanent server/4xx/5xx failures.
      if (isNetworkFailure(err)) {
        remaining.push(item);
      }
    }
  }
  await cache.set(outboxKey(userId), remaining);
  return sent;
}
