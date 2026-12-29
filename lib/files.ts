import { db, getKV, MORE, newId, setKV, store, TABLES, wipe } from './db';
import type { Base } from './types';
import { today } from './dates';

/** Cells that start with = + - @ would run as formulas in a spreadsheet, so text ones are quoted. */
export function toCSV(rows: (string | number | undefined | null)[][]): string {
  const cell = (v: string | number | undefined | null) => {
    if (typeof v === 'number') return String(v);
    let s = v ?? '';
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export function download(name: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function makeBackup(): Promise<string> {
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) data[t] = await db.table(t).toArray();
  return JSON.stringify({ app: 'shamba-pro', version: 1, made_on: today(), data });
}

/** Checks the whole file before anything is touched, and gives the farm's name. */
export function readBackup(text: string): { farm: string; data: Record<string, (Base & Record<string, unknown>)[]> } {
  const file = JSON.parse(text);
  if (file?.app !== 'shamba-pro' || file.version !== 1 || typeof file.data !== 'object') throw new Error('not a backup');
  for (const t of TABLES) {
    const rows = file.data[t] ?? [];
    if (!Array.isArray(rows) || rows.some((r) => typeof r?.id !== 'string' || typeof r.updated_at !== 'number')) throw new Error('not a backup');
  }
  const farm = file.data.farm?.find((f: Base) => !f.deleted);
  if (!farm) throw new Error('not a backup');
  return { farm: String(farm.name), data: file.data };
}

/** Replaces the farm on screen, or with asAnother adds the backup beside it. Gives the store it went into. */
export async function restoreBackup(text: string, asAnother = false): Promise<string> {
  const { data } = readBackup(text);
  const at = asAnother ? store(MORE + newId()) : db;
  const farmId = await getKV('farmId', at);
  const now = Date.now();
  // On a shared farm the backup is laid over the online records; anything newer that it lacks stays.
  if (!farmId) await wipe(false, at);
  await at.transaction('rw', at.tables, async () => {
    for (const t of TABLES) for (const r of data[t] ?? []) await at.table(t).put({ ...r, dirty: 1, updated_at: farmId ? now : r.updated_at });
    await setKV('demo', false, at);
  });
  return at.name;
}
