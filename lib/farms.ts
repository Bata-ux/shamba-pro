import Dexie from 'dexie';
import { alerts, moneyIn, producePerDay, stockLevels, sum } from './calc';
import { choose, db, home, HOME, MORE, newId, store, TABLES, wipe } from './db';
import { addDays, lastDays, type Day } from './dates';
import { enter } from './front';
import { reload } from './go';
import { SPECIES } from './options';
import { covers, daysIn, herd, pct, period, type Span } from './insight';
import type { Animal, Base, Data, Farm, Item, New, TableName, Tables } from './types';

/** One farm on this device. unsent: records its online copy does not have yet. */
export type FarmRef = { store: string; farm: Farm; demo: boolean; linked: string | null; here: boolean; unsent: number };

export const storeNames = async () => (await Dexie.getDatabaseNames()).filter((n) => n === HOME || n.startsWith(MORE));

/** Tells the app that farms were added to this device or taken off it. */
export const farmsChanged = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('shamba:farms')); };

export async function refOf(name: string): Promise<FarmRef | null> {
  const at = store(name);
  const farm = (await at.of('farm').toArray()).find((f) => !f.deleted);
  if (!farm) return null;
  const kv = new Map((await at.kv.bulkGet(['demo', 'farmId'])).flatMap((x) => (x ? [[x.k, x.v] as const] : [])));
  const linked = (kv.get('farmId') as string) ?? null;
  const dirty = linked ? await Promise.all(TABLES.map((t) => at.table(t).where('dirty').equals(1).count())) : [];
  return { store: name, farm, demo: Boolean(kv.get('demo')), linked, here: name === db.name, unsent: sum(dirty) };
}
export const inOrder = (xs: (FarmRef | null)[]) => xs.filter((x) => x !== null).sort((a, b) => a.farm.name.localeCompare(b.farm.name));
export const listFarms = async () => inOrder(await Promise.all((await storeNames()).map(refOf)));

/** Shows another farm. The page loads afresh, so nothing of the last one is left in memory. */
export function go(name: string, path = '/') {
  if (!choose(name)) return false;
  enter();
  reload(path);
  return true;
}

/** Takes a farm off this device. The first store stays, empty, because the programme's summaries live there. */
export async function drop(name: string) {
  if (name === HOME) return wipe(false, home);
  if (name === db.name) return wipe();
  await store(name).delete();
  farmsChanged();
}

/** Clears the sample farms away. The farm on screen is left empty, ready for real records. */
export async function clearDemo() {
  const farms = await listFarms();
  for (const f of farms) if (f.demo && !f.here) await drop(f.store);
  if (farms.some((f) => f.here && f.demo)) await wipe();
}

export async function removeFarm(name: string) {
  const next = (await listFarms()).find((f) => f.store !== name);
  await drop(name);
  if (name === db.name && next) go(next.store);
}

export async function eraseAll() {
  for (const n of await storeNames()) if (n !== db.name) await drop(n);
  await home.shared.clear();
  await wipe();
}

/** Starts another farm beside the ones here, with nothing in it. */
export async function addFarm(v: Omit<New<Farm>, 'id'>) {
  const at = store(MORE + newId());
  await at.of('farm').put({ ...v, id: 'farm', updated_at: Date.now(), deleted: 0, dirty: 1 });
  return at.name;
}

export async function readFarm(name: string): Promise<Data> {
  const at = store(name);
  const d = Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await at.table(t).filter((r) => !r.deleted).toArray()]))) as unknown as Data;
  return { ...d, animals: d.animals.map((a) => (SPECIES[a.species] ? a : { ...a, species: 'other' as const })) };
}

/** One farm's figures, set beside the others. */
export function figures(d: Data, farm: Farm, today: Day, span: Span) {
  const { from, before } = period(span, today);
  const money = moneyIn(d.money, from, today), old = moneyIn(d.money, before.from, before.to);
  const days = daysIn(from, today), week = lastDays(7, addDays(today, -1));
  const warn = alerts(d, today);
  // From next to nothing, a percentage says little: beyond four times it is left out.
  const change = covers(d.money, before.from) && money.profit > 0 ? pct(money.profit, old.profit) : null;
  return {
    ...money, change: change !== null && change <= 300 ? change : null,
    milk: sum(producePerDay(d.animals, d.produce, 'milk', days)), eggs: sum(producePerDay(d.animals, d.produce, 'eggs', days)),
    milkDay: sum(producePerDay(d.animals, d.produce, 'milk', week)) / 7, eggsDay: sum(producePerDay(d.animals, d.produce, 'eggs', week)) / 7,
    animals: herd(d, today).total, acres: sum(d.plots.map((p) => p.acres)), currency: farm.currency,
    warn, urgent: warn.filter((a) => a.level === 'urgent').length, due: d.tasks.filter((x) => !x.done_on && x.due <= today).length,
  };
}

/** Writes to a farm that may not be the one on screen. An older version of the same record always gives way. */
async function put<K extends TableName>(name: string, table: K, row: New<Tables[K]> & { id: string }) {
  const at = store(name), old = await at.of(table).get(row.id);
  await at.of(table).put({ ...row, updated_at: Math.max(Date.now(), (old?.updated_at ?? 0) + 1), deleted: 0, dirty: 1 } as unknown as Tables[K]);
}
const bare = <T extends Base>({ updated_at: _u, deleted: _d, dirty: _y, ...r }: T) => r;
const inside = (name: string, fn: () => Promise<void>) => { const at = store(name); return at.transaction('rw', at.tables, async () => await fn()); };
const told = () => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('shamba:changed')); };

/**
 * Moves an animal, or part of a flock, to another of the owner's farms. Its health, weights and breeding go along,
 * so medicine warnings and reminders are not lost. Milk already recorded stays where it was produced.
 * The other farm is written first and `key` names the move: if anything stops halfway, doing it again completes it.
 */
export async function moveAnimals(a: Animal, from: Farm, to: FarmRef, on: Day, count: number, key: string) {
  const whole = count >= a.count;
  const as = (id: string) => (whole ? id : `${id}~${key}`);
  const of = <T extends { animal_id: string; deleted: 0 | 1 }>(xs: T[]) => xs.filter((x) => x.animal_id === a.id && !x.deleted);
  const [health, weights, breeding, tasks] = await Promise.all([
    db.of('health').toArray().then(of), db.of('weights').toArray().then(of), db.of('breeding').toArray().then(of), db.of('tasks').toArray(),
  ]);
  const reminders = tasks.filter((x) => !x.deleted && !x.done_on && health.some((h) => x.id === `${h.id}:tasks`));
  await inside(to.store, async () => {
    const { place: _p, mother_id, left_on: _l, moved_to: _m, given_to: _g, ...rest } = bare(a);
    const mother = mother_id && whole ? await store(to.store).of('animals').get(mother_id) : undefined;
    await put(to.store, 'animals', { ...rest, id: as(a.id), count, status: 'active', moved_from: from.name, ...(mother && !mother.deleted && { mother_id }) });
    // What the treatment cost, and the medicine it used, belong to the farm that paid.
    for (const h of health) { const { item_id: _i, qty: _q, cost: _c, ...r } = bare(h); await put(to.store, 'health', { ...r, id: as(h.id), animal_id: as(a.id) }); }
    if (whole) for (const w of weights) await put(to.store, 'weights', { ...bare(w), id: w.id });
    if (whole) for (const b of breeding) await put(to.store, 'breeding', { ...bare(b), id: b.id });
    for (const x of reminders) await put(to.store, 'tasks', { ...bare(x), id: `${as(x.ref!)}:tasks`, ref: as(x.ref!) });
  });
  await inside(db.name, async () => {
    const now = await db.of('animals').get(a.id);
    if (!now) return;
    if (!whole) return put(db.name, 'animals', { ...bare(now), count: now.count - count });
    await put(db.name, 'animals', { ...bare(now), status: 'moved', left_on: on, moved_to: to.farm.name, producing: false });
    for (const x of reminders) await db.of('tasks').put({ ...x, deleted: 1, dirty: 1, updated_at: Math.max(Date.now(), x.updated_at + 1) });
  });
  told();
}

/** Is this animal, moved away earlier, still kept on one of the other farms here? */
export async function whereNow(id: string): Promise<FarmRef | null> {
  for (const f of await listFarms()) {
    if (f.here) continue;
    const a = await store(f.store).of('animals').get(id);
    if (a && !a.deleted && a.status === 'active') return f;
  }
  return null;
}

/** Moves stock to another of the owner's farms, into the same item there or a new one. No money changes hands. */
export async function moveStock(item: Item, from: Farm, to: FarmRef, on: Day, qty: number, key: string, notes?: string) {
  const paid = (await db.of('moves').toArray()).filter((m) => !m.deleted && m.item_id === item.id && (m.reason === 'bought' || m.reason === 'moved') && m.cost && m.qty > 0);
  const each = sum(paid.map((m) => m.cost!)) / (sum(paid.map((m) => m.qty)) || 1);
  const same = (x: Item) => !x.deleted && x.unit === item.unit && x.category === item.category && x.name.trim().toLowerCase() === item.name.trim().toLowerCase();
  await inside(to.store, async () => {
    const at = store(to.store), there = await at.of('items').toArray();
    const match = there.find(same);
    const id = match?.id ?? (there.some((x) => x.id === item.id) ? `${item.id}~${key}` : item.id);
    if (!match) await put(to.store, 'items', { ...bare(item), id });
    else if (item.expires_on && (!match.expires_on || item.expires_on < match.expires_on || (stockLevels((await at.of('moves').toArray()).filter((m) => !m.deleted)).get(id) ?? 0) <= 0))
      await put(to.store, 'items', { ...bare(match), id, expires_on: item.expires_on });
    await put(to.store, 'moves', { id: `${key}:in`, item_id: id, date: on, qty, reason: 'moved', farm: from.name, notes, ...(each > 0 && from.currency === to.farm.currency && { cost: Math.round(each * qty * 100) / 100 }) });
  });
  await inside(db.name, () => put(db.name, 'moves', { id: `${key}:out`, item_id: item.id, date: on, qty: -qty, reason: 'moved', farm: to.farm.name, notes }));
  told();
}
