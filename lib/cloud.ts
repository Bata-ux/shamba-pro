import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { sum } from './calc';
import { db, getKV, MORE, newId, setKV, store, TABLES, wipe } from './db';
import { clearDemo, drop, go, listFarms } from './farms';
import type { Base, TableName } from './types';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const cloudReady = Boolean(url && key);
export const cloud: SupabaseClient | null = cloudReady && typeof window !== 'undefined' ? createClient(url!, key!) : null;

const PAGE = 500;
/** Rows committed out of order could slip behind the cursor, so each pull looks back a little. */
const OVERLAP_MS = 30_000;

type Remote = { id: string; kind: TableName; data: object; updated_at: number; deleted: boolean; server_at: string };

export async function push(client: SupabaseClient, farmId: string, at = db) {
  for (const t of TABLES) {
    for (;;) {
      const rows: Base[] = await at.table(t).where('dirty').equals(1).limit(PAGE).toArray();
      if (!rows.length) break;
      const { error } = await client.rpc('push_records', {
        p_farm: farmId,
        p_rows: rows.map(({ id, updated_at, deleted, dirty: _, ...data }) => ({ id, kind: t, data, updated_at, deleted: deleted === 1 })),
      });
      if (error) throw error;
      await at.transaction('rw', at.table(t), async () => {
        for (const r of rows) {
          const nowRow = await at.table(t).get(r.id);
          // Leave it marked if it was edited again while the request was in flight.
          if (nowRow?.updated_at === r.updated_at) await at.table(t).update(r.id, { dirty: 0 });
        }
      });
    }
  }
}

export async function pull(client: SupabaseClient, farmId: string, at = db) {
  const cursor = await getKV<string>('cursor', at);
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
    await at.transaction('rw', TABLES.map((t) => at.table(t)), async () => {
      for (const r of rows) {
        const mine: Base | undefined = await at.table(r.kind).get(r.id);
        if (mine && mine.updated_at >= r.updated_at) continue;
        await at.table(r.kind).put({ ...r.data, id: r.id, updated_at: r.updated_at, deleted: r.deleted ? 1 : 0, dirty: 0 });
      }
    });
    for (const r of data as Remote[]) if (Date.parse(r.server_at) > Date.parse(newest)) newest = r.server_at;
    if (data.length < PAGE) break;
  }
  await setKV('cursor', newest, at);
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
      // The owner's other farms on this device follow. One that fails keeps its records marked and is tried again next time.
      for (const f of await listFarms()) {
        if (f.here || !f.linked) continue;
        try { await push(cloud, f.linked, store(f.store)); await pull(cloud, f.linked, store(f.store)); } catch (e) { console.error('Sync failed for another farm', e); }
      }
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

/** Opens an online farm on this device beside any others. keep: put this farm's records into it instead. */
export async function openOnlineFarm(farmId: string, keep: boolean) {
  const mine = (await listFarms()).filter((f) => !f.demo);
  const already = mine.find((f) => f.linked === farmId);
  if (already) return go(already.store);
  if (keep || !mine.length) {
    if (!mine.length) await clearDemo();
    // The online farm's own name and settings win over this device's.
    else await db.of('farm').clear();
    for (const t of TABLES) await db.table(t).toCollection().modify({ dirty: 1 });
    await setKV('farmId', farmId);
    await setKV('cursor', undefined);
    if (!(await sync())) throw new Error('sync');
    return;
  }
  const at = store(MORE + newId());
  try { await setKV('farmId', farmId, at); await pull(cloud!, farmId, at); if (!(await at.of('farm').count())) throw new Error('sync'); }
  catch (e) { await drop(at.name); throw e; }
  go(at.name);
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

/** Records on this device that their online farm does not have yet. */
export const unsentCount = async () => sum((await listFarms()).map((f) => f.unsent));

/** Takes every online farm off this device. They stay online. */
export async function dropOnline() {
  const farms = await listFarms(), stay = farms.find((f) => !f.linked);
  for (const f of farms.filter((x) => x.linked && !x.here)) await drop(f.store);
  if (!farms.some((f) => f.here && f.linked)) return;
  await wipe();
  if (stay) go(stay.store);
}
