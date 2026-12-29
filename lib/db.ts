import Dexie, { type Table } from 'dexie';
import type { Shared } from './programme';
import type { Base, New, TableName, Tables } from './types';

export const TABLES: TableName[] = [
  'farm', 'animals', 'produce', 'weights', 'health', 'breeding', 'plots', 'crops',
  'fieldlog', 'items', 'moves', 'money', 'tasks', 'contacts',
];

type KV = { k: string; v: unknown };

class ShambaDB extends Dexie {
  kv!: Table<KV, string>;
  /** Summaries other farms gave to a programme run from this device. Never part of this farm's records, backup or sync. */
  shared!: Table<Shared, string>;
  constructor() {
    super('shamba-pro');
    this.version(1).stores({
      ...Object.fromEntries(TABLES.map((t) => [t, 'id, dirty'])),
      moves: 'id, dirty, ref', money: 'id, dirty, ref', tasks: 'id, dirty, ref',
      kv: 'k',
    });
    this.version(2).stores({ shared: 'id' });
  }
  of<K extends TableName>(name: K) {
    return this.table(name) as Table<Tables[K], string>;
  }
}
export const db = new ShambaDB();

export const getKV = async <T>(k: string) => (await db.kv.get(k))?.v as T | undefined;
export const setKV = (k: string, v: unknown) => db.kv.put({ k, v });

export const newId = () => crypto.randomUUID();

const changed = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('shamba:changed')); };

/** Every write goes through here: it stamps the row and marks it for sync. */
export async function save<K extends TableName>(name: K, row: New<Tables[K]>): Promise<string> {
  const id = row.id ?? newId();
  const old = await db.of(name).get(id);
  // An edit always beats the version it was made from, even if this phone's clock is slow.
  const updated_at = Math.max(Date.now(), (old?.updated_at ?? 0) + 1);
  await db.of(name).put({ ...row, id, updated_at, deleted: 0, dirty: 1 } as unknown as Tables[K]);
  changed();
  return id;
}

export async function patch<K extends TableName>(name: K, id: string, change: Partial<Tables[K]>) {
  const old = await db.of(name).get(id);
  if (old) await save(name, { ...old, ...change } as unknown as New<Tables[K]>);
}

/** Deleting leaves a marker behind so that other devices learn about it. */
export async function setDeleted(name: TableName, id: string, deleted: 0 | 1) {
  const old = (await db.of(name).get(id)) as Base | undefined;
  if (!old || old.deleted === deleted) return;
  await db.table(name).put({ ...old, deleted, dirty: 1, updated_at: Math.max(Date.now(), old.updated_at + 1) });
  changed();
}

/** Clears this farm. Farms gathered for a programme stay unless everything is to go. */
export async function wipe(everything = false) {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) if (everything || t.name !== 'shared') await t.clear();
  });
}
