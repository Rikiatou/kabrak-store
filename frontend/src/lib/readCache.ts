import { useSyncExternalStore } from 'react';

// Offline viewing: every successful GET is kept in IndexedDB for the logged-in account,
// and replayed when the network is down, so pages show the last data loaded online.

declare module 'axios' {
  interface AxiosRequestConfig {
    /** false: never answer this request from the offline copy (the page handles offline itself). */
    offlineCache?: boolean;
  }
}

const DB_NAME = 'kabrak-read-cache';
const STORE = 'responses';
const MAX_AGE_MS = 30 * 24 * 3600 * 1000;
const SKIP = ['/auth/', '/billing', '/offline', '/ai', '/admin', '/barcodes/new'];

interface Entry { at: number; data: unknown }

let dbPromise: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const store = (await db()).transaction(STORE, mode).objectStore(STORE);
    return await new Promise<T>((resolve, reject) => {
      const req = fn(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
}

// Same account check as the saved profile: data of one account never shows in another.
function owner(): string | null {
  try {
    const token = localStorage.getItem('kabrak_token');
    const p = JSON.parse(localStorage.getItem('kabrak_profile') || 'null');
    return token && p?.token === token && p.data?.user?.id && p.data?.tenant?.id ? `${p.data.tenant.id}:${p.data.user.id}` : null;
  } catch {
    return null;
  }
}

export function cacheable(url: string): boolean {
  return !SKIP.some((s) => url.includes(s));
}

export async function saveResponse(url: string, data: unknown): Promise<void> {
  const who = owner();
  if (who) await run('readwrite', (s) => s.put({ at: Date.now(), data } satisfies Entry, `${who}|${url}`));
}

export async function readResponse(url: string): Promise<Entry | null> {
  const who = owner();
  if (!who) return null;
  const e = await run<Entry | undefined>('readonly', (s) => s.get(`${who}|${url}`));
  return e && Date.now() - e.at < MAX_AGE_MS ? e : null;
}

// Oldest date among the offline copies shown on screen; null when everything is live.
let shownAt: number | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function markShown(at: number | null) {
  const next = at === null ? null : Math.min(shownAt ?? at, at);
  if (next !== shownAt) { shownAt = next; emit(); }
}

export function useOfflineDataDate(): number | null {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => shownAt);
}
