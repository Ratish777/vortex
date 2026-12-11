import { cache } from './cache';

export const RECENT_ACCOUNTS_KEY = 'vortex:recent_accounts';
export const THEME_CACHE_KEY = 'vortex:theme_mode';

export interface RecentAccount {
  uid: string;
  email: string;
  name: string;
  lastUsedAt: string;
}

export async function getRecentAccounts(): Promise<RecentAccount[]> {
  const saved = await cache.get<RecentAccount[]>(RECENT_ACCOUNTS_KEY);
  return Array.isArray(saved) ? saved : [];
}

export async function upsertRecentAccount(account: Omit<RecentAccount, 'lastUsedAt'>): Promise<void> {
  if (!account.uid) return;
  const current = await getRecentAccounts();
  const next: RecentAccount[] = [
    { ...account, lastUsedAt: new Date().toISOString() },
    ...current.filter((item) => item.uid !== account.uid),
  ].slice(0, 6);
  await cache.set(RECENT_ACCOUNTS_KEY, next);
}

export async function removeRecentAccount(uid: string): Promise<RecentAccount[]> {
  const current = await getRecentAccounts();
  const next = current.filter((item) => item.uid !== uid);
  await cache.set(RECENT_ACCOUNTS_KEY, next);
  return next;
}
