import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { db, getKV, setKV, TABLES, wipe } from './db';
import type { Base, TableName } from './types';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const cloudReady = Boolean(url && key);
export const cloud: SupabaseClient | null = cloudReady && typeof window !== 'undefined' ? createClient(url!, key!) : null;

const PAGE = 500;
/** Rows committed out of order could slip behind the cursor, so each pull looks back a little. */
const OVERLAP_MS = 30_000;

type Remote = { id: string; kind: TableName; data: object; updated_at: number; deleted: boolean; server_at: string };

export async function push(client: SupabaseClient, farmId: string) {
  for (const t of TABLES) {
    for (;;) {
      const rows: Base[] = await db.table(t).where('dirty').equals(1).limit(PAGE).toArray();
      if (!rows.length) break;
      const { error } = await client.rpc('push_records', {
        p_farm: farmId,
        p_rows: rows.map(({ id, updated_at, deleted, dirty: _, ...data }) => ({ id, kind: t, data, updated_at, deleted: deleted === 1 })),
      });
      if (error) throw error;
      await db.transaction('rw', db.table(t), async () => {
        for (const r of rows) {
          const nowRow = await db.table(t).get(r.id);
          // Leave it marked if it was edited again while the request was in flight.
          if (nowRow?.updated_at === r.updated_at) await db.table(t).update(r.id, { dirty: 0 });
        }
      });
    }
  }
}

export async function pull(client: SupabaseClient, farmId: string) {
  const cursor = await getKV<string>('cursor');
  const from = cursor ? new Date(Date.parse(cursor) - OVERLAP_MS).toISOString() : '1970-01-01T00:00:00Z';
  let newest = cursor ?? from;
  for (let page = 0; ; page++) {
    const { data, error } = await client
      .from('records').select('id,kind,data,updated_at,deleted,server_at')
      .eq('farm_id', farmId).gte('server_at', from)
      .order('server_at').order('kind').order('id')
      .range(page * PAGE, (page + 1) * PAGE - 1);
    if (error) throw error;
    const rows = (data as Remote[]).filter((r) => TABLES.includes(r.kind));
    await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
      for (const r of rows) {
        const mine: Base | undefined = await db.table(r.kind).get(r.id);
        if (mine && mine.updated_at >= r.updated_at) continue;
        await db.table(r.kind).put({ ...r.data, id: r.id, updated_at: r.updated_at, deleted: r.deleted ? 1 : 0, dirty: 0 });
      }
    });
    for (const r of data as Remote[]) if (Date.parse(r.server_at) > Date.parse(newest)) newest = r.server_at;
    if (data.length < PAGE) break;
  }
  await setKV('cursor', newest);
}

export type SyncState = { status: 'off' | 'idle' | 'busy' | 'offline' | 'error'; at?: number };
let state: SyncState = { status: 'off' };
const listeners = new Set<() => void>();
const set = (s: SyncState) => { state = s; listeners.forEach((l) => l()); };
export const syncStore = {
  get: () => state,
  subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; },
};

let running: Promise<boolean> | null = null;
/** Sends local changes, then fetches everyone else's. Resolves true when both worked. */
export function sync(): Promise<boolean> {
  running ??= (async () => {
    try {
      const farmId = await getKV<string>('farmId');
      if (!cloud || !farmId) { set({ status: 'off' }); return false; }
      if (!navigator.onLine) { set({ ...state, status: 'offline' }); return false; }
      set({ ...state, status: 'busy' });
      await push(cloud, farmId);
      await pull(cloud, farmId);
      set({ status: 'idle', at: Date.now() });
      return true;
    } catch (e) {
      console.error('Sync failed', e);
      set({ ...state, status: navigator.onLine ? 'error' : 'offline' });
      return false;
    }
  })().finally(() => { running = null; });
  return running;
}

export function startSync() {
  if (!cloud) return () => {};
  let timer: ReturnType<typeof setTimeout>;
  const soon = () => { clearTimeout(timer); timer = setTimeout(sync, 1500); };
  const visible = () => document.visibilityState === 'visible' && soon();
  const each = setInterval(visible, 60_000);
  addEventListener('online', soon);
  addEventListener('offline', soon);
  addEventListener('shamba:changed', soon);
  document.addEventListener('visibilitychange', visible);
  sync();
  return () => {
    clearTimeout(timer); clearInterval(each);
    removeEventListener('online', soon); removeEventListener('offline', soon);
    removeEventListener('shamba:changed', soon); document.removeEventListener('visibilitychange', visible);
  };
}

export type FarmRow = { id: string; name: string };
export async function myFarms(): Promise<FarmRow[]> {
  const { data, error } = await cloud!.from('farms').select('id,name').order('created_at');
  if (error) throw error;
  return data;
}

/** Ties this device to an online farm. keep: also upload what is already here. */
export async function openOnlineFarm(farmId: string, keep: boolean) {
  const demo = await getKV<boolean>('demo');
  if (!keep || demo) await wipe();
  else {
    // The online farm's own name and settings win over this device's.
    await db.of('farm').clear();
    for (const t of TABLES) await db.table(t).toCollection().modify({ dirty: 1 });
  }
  await setKV('farmId', farmId);
  await setKV('cursor', undefined);
  if (!(await sync())) throw new Error('sync');
}

export async function putFarmOnline(name: string) {
  const { data, error } = await cloud!.rpc('create_farm', { p_name: name });
  if (error) throw error;
  for (const t of TABLES) await db.table(t).toCollection().modify({ dirty: 1 });
  await setKV('farmId', data as string);
  await sync();
}

export async function joinFarm(code: string, keep: boolean) {
  const { data, error } = await cloud!.rpc('join_farm', { p_code: code });
  if (error) throw error;
  await openOnlineFarm(data as string, keep);
}

export async function unsentCount() {
  let n = 0;
  for (const t of TABLES) n += await db.table(t).where('dirty').equals(1).count();
  return n;
}
