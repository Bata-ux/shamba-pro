import { db, newId, save, setDeleted, patch } from './db';
import { addDays, addMonths, today, type Day } from './dates';
import type { Animal, Breeding, FieldLog, Health, Item, Move, New, TableName, Tables, Task } from './types';
import { SPECIES } from './options';
import { sum } from './calc';

/**
 * Some records cause others: buying feed is also an expense, a treatment uses medicine.
 * Those get an id derived from their parent, so saving twice never doubles them.
 */
async function link<K extends 'moves' | 'money' | 'tasks'>(name: K, ref: string, row: New<Tables[K]> | null) {
  const id = `${ref}:${name}`;
  if (row) await save(name, { ...row, id, ref } as New<Tables[K]>);
  else await setDeleted(name, id, 1);
}

const all = <T>(fn: () => Promise<T>) => db.transaction('rw', db.tables, async () => await fn());

const EXPENSE_FOR: Record<string, string> = {
  Feed: 'Feed', Medicine: 'Medicine', Seed: 'Seed', Fertiliser: 'Fertiliser', Chemical: 'Chemical', Equipment: 'Equipment',
};

export const saveMove = (m: New<Move>) =>
  all(async () => {
    const id = await save('moves', { ...m, id: m.id ?? newId() });
    const item = await db.of('items').get(m.item_id);
    const paid = (m.reason === 'bought' || m.reason === 'sold') && m.cost ? m.cost : 0;
    await link('money', id, paid
      ? {
          date: m.date, amount: paid, notes: item?.name,
          kind: m.reason === 'bought' ? 'expense' : 'income',
          category: m.reason === 'bought' ? EXPENSE_FOR[item?.category ?? ''] ?? 'Other costs'
            : item?.category === 'Produce' ? 'Crop sales' : 'Other income',
        }
      : null);
    return id;
  });

export const saveItem = (i: New<Item>, opening?: number) =>
  all(async () => {
    const id = await save('items', i);
    if (opening) await save('moves', { item_id: id, date: today(), qty: opening, reason: 'opening' });
    return id;
  });

export const saveHealth = (h: New<Health>) =>
  all(async () => {
    const id = await save('health', { ...h, id: h.id ?? newId() });
    const animal = await db.of('animals').get(h.animal_id);
    await link('moves', id, h.item_id && h.qty
      ? { item_id: h.item_id, date: h.date, qty: -h.qty, reason: 'used', notes: `${h.title}: ${animal?.name ?? ''}` } : null);
    await link('money', id, h.cost
      ? { date: h.date, kind: 'expense', category: 'Vet', amount: h.cost, notes: `${h.title}: ${animal?.name ?? ''}` } : null);
    const oldTask = await db.of('tasks').get(`${id}:tasks`);
    await link('tasks', id, h.next_due
      ? {
          title: `${h.title}: ${animal?.name ?? ''}`, due: h.next_due, priority: 'high', repeat: 'none',
          done_on: oldTask?.due === h.next_due ? oldTask.done_on : undefined,
        } : null);
    return id;
  });

/** One job done on many animals: a record for each, but one cost and one reminder. */
export const saveHerdHealth = (animals: Animal[], h: Omit<New<Health>, 'animal_id' | 'item_id' | 'qty' | 'id'>, who: string) =>
  all(async () => {
    const { cost, next_due, ...each } = h;
    for (const a of animals) await save('health', { ...each, animal_id: a.id });
    if (cost) await save('money', { date: h.date, kind: 'expense', category: 'Vet', amount: cost, notes: `${h.title}: ${who}` });
    if (next_due) await save('tasks', { title: `${h.title}: ${who}`, due: next_due, priority: 'high', repeat: 'none' });
  });

export const saveFieldLog = (f: New<FieldLog>) =>
  all(async () => {
    const id = await save('fieldlog', { ...f, id: f.id ?? newId() });
    const crop = await db.of('crops').get(f.crop_id);
    if (f.type === 'Harvest') {
      let itemId: string | undefined;
      if (f.stock && f.qty && crop) {
        const unit = f.unit ?? 'kg';
        // One produce item per crop and unit, whichever device records it first.
        itemId = `produce:${crop.crop}:${unit}`.toLowerCase().replace(/\s+/g, '-');
        const item = await db.of('items').get(itemId);
        if (!item || item.deleted) await save('items', { id: itemId, name: crop.crop, category: 'Produce', unit });
      }
      await link('moves', id, itemId && f.qty ? { item_id: itemId, date: f.date, qty: f.qty, reason: 'harvested' } : null);
    } else {
      await link('moves', id, f.item_id && f.qty
        ? { item_id: f.item_id, date: f.date, qty: -f.qty, reason: 'used', notes: `${f.type}: ${crop?.crop ?? ''}` } : null);
    }
    await link('money', id, f.cost
      ? { date: f.date, kind: 'expense', category: 'Labour', amount: f.cost, notes: `${f.type}: ${crop?.crop ?? ''}` } : null);
    return id;
  });

export const saveBreeding = (b: New<Breeding>) =>
  all(async () => {
    const animal = await db.of('animals').get(b.animal_id);
    const carries = animal && SPECIES[animal.species].carries;
    return save('breeding', { ...b, due_on: b.due_on ?? (carries ? addDays(b.served_on, carries) : undefined) });
  });

export const recordBirth = (b: Breeding, on: Day, young: { name: string; sex?: 'female' | 'male'; count?: number }[]) =>
  all(async () => {
    const mother = await db.of('animals').get(b.animal_id);
    await patch('breeding', b.id, { outcome: 'born', ended_on: on, young: sum(young.map((y) => y.count ?? 1)) });
    if (!mother) return;
    await patch('animals', mother.id, { producing: SPECIES[mother.species].gives === 'milk' });
    for (const y of young) {
      await save('animals', {
        name: y.name, sex: y.sex, species: mother.species, breed: mother.breed, born: on, count: y.count ?? 1,
        place: mother.place, mother_id: mother.id, status: 'active',
      });
    }
  });

/** Sell or lose animals. Part of a flock can go while the rest stays. */
export const removeAnimals = (a: Animal, how: 'sold' | 'dead' | 'given', on: Day, count: number, price?: number, party?: string) =>
  all(async () => {
    const gift = how === 'given' ? { given_to: party } : {};
    if (count >= a.count) await patch('animals', a.id, { status: how, left_on: on, producing: false, ...gift });
    else {
      await patch('animals', a.id, { count: a.count - count });
      // Animals passed on keep a record of their own, so the promise to pass on can be counted.
      if (how === 'given') { const { id: _, updated_at: _u, deleted: _d, dirty: _y, ...rest } = a; await save('animals', { ...rest, count, status: 'given', left_on: on, producing: false, ...gift }); }
    }
    if (how === 'sold' && price) {
      await save('money', {
        date: on, kind: 'income', category: 'Animal sales', amount: price, party, ref: a.id,
        notes: count > 1 || a.count > 1 ? `${a.name} × ${count}` : a.name,
      });
    }
  });

export const saveProduce = (animal_id: string, date: Day, am?: number, pm?: number) =>
  am === undefined && pm === undefined
    ? setDeleted('produce', `${animal_id}_${date}`, 1)
    : save('produce', { id: `${animal_id}_${date}`, animal_id, date, am, pm });

export const nextDue = (t: Pick<Task, 'due' | 'repeat'>, from: Day): Day => {
  let d = t.due;
  let n = 0;
  do {
    n++;
    d = t.repeat === 'daily' ? addDays(t.due, n) : t.repeat === 'weekly' ? addDays(t.due, 7 * n) : addMonths(t.due, n);
  } while (d <= from);
  return d;
};

export const toggleTask = (t: Task) =>
  all(async () => {
    const done = !t.done_on;
    await patch('tasks', t.id, { done_on: done ? today() : undefined });
    if (t.repeat === 'none') return;
    const nextId = `${t.id.split('@')[0]}@${nextDue(t, today())}`;
    if (done) {
      const { title, priority, repeat, notes } = t;
      await save('tasks', { id: nextId, title, priority, repeat, notes, due: nextDue(t, today()) });
    } else await setDeleted('tasks', nextId, 1);
  });

const CHILDREN: Partial<Record<TableName, [TableName, string][]>> = {
  animals: [['produce', 'animal_id'], ['weights', 'animal_id'], ['health', 'animal_id'], ['breeding', 'animal_id']],
  plots: [['crops', 'plot_id']],
  crops: [['fieldlog', 'crop_id']],
  items: [['moves', 'item_id']],
};

/** Deletes a record and what belongs to it. Returns an undo. Money already recorded for an animal's sale stays. */
export async function remove(name: TableName, id: string): Promise<() => Promise<void>> {
  const gone: [TableName, string][] = [];
  const drop = async (t: TableName, key: string) => {
    const row = await db.table(t).get(key);
    if (!row || row.deleted) return;
    await setDeleted(t, key, 1);
    gone.push([t, key]);
    for (const l of ['moves', 'money', 'tasks'] as const) await drop(l, `${key}:${l}`);
    for (const [child, field] of CHILDREN[t] ?? []) {
      for (const c of await db.table(child).filter((r) => r[field] === key && !r.deleted).toArray()) await drop(child, c.id);
    }
  };
  await all(async () => await drop(name, id));
  return () => all(async () => { for (const [t, key] of gone) await setDeleted(t, key, 0); });
}
