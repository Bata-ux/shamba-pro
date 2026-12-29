import 'fake-indexeddb/auto';
import { beforeEach, expect, it } from 'vitest';
import { db, save, wipe } from '@/lib/db';
import { recordBirth, remove, removeAnimals, saveBreeding, saveFieldLog, saveHealth, saveItem, saveMove, toggleTask } from '@/lib/actions';
import { stockLevels } from '@/lib/calc';
import { addDays, today } from '@/lib/dates';

const live = async (t: 'money' | 'moves' | 'tasks' | 'animals' | 'produce') => (await db.table(t).toArray()).filter((r) => !r.deleted);
const cow = () => save('animals', { name: 'Nakato', species: 'cattle', count: 1, status: 'active' });
beforeEach(() => wipe());

it('records a purchase as stock and as an expense, once, even when edited', async () => {
  const item_id = await saveItem({ name: 'Meal', category: 'Feed', unit: 'kg' }, 10);
  const id = await saveMove({ item_id, date: today(), qty: 50, reason: 'bought', cost: 75000 });
  await saveMove({ id, item_id, date: today(), qty: 60, reason: 'bought', cost: 90000 });
  expect(stockLevels(await live('moves')).get(item_id)).toBe(70);
  expect(await live('money')).toMatchObject([{ kind: 'expense', category: 'Feed', amount: 90000 }]);
  await saveMove({ id, item_id, date: today(), qty: 60, reason: 'bought' });
  expect(await live('money')).toHaveLength(0);
});
it('takes medicine from stock, books the vet and sets a reminder', async () => {
  const animal_id = await cow();
  const item_id = await saveItem({ name: 'Oxy', category: 'Medicine', unit: 'ml' }, 100);
  const id = await saveHealth({ animal_id, date: today(), type: 'Treatment', title: 'Mastitis', item_id, qty: 20, cost: 5000, next_due: addDays(today(), 7) });
  expect(stockLevels(await live('moves')).get(item_id)).toBe(80);
  expect(await live('money')).toHaveLength(1);
  expect(await live('tasks')).toMatchObject([{ title: 'Mastitis: Nakato' }]);
  const undo = await remove('health', id);
  expect(stockLevels(await live('moves')).get(item_id)).toBe(100);
  expect((await live('money')).length + (await live('tasks')).length).toBe(0);
  await undo();
  expect(stockLevels(await live('moves')).get(item_id)).toBe(80);
  expect(await live('tasks')).toHaveLength(1);
});
it('puts a harvest into stock, in one item per crop', async () => {
  const plot_id = await save('plots', { name: 'A', acres: 1, use: 'crops' });
  const crop_id = await save('crops', { plot_id, crop: 'Beans', planted_on: today(), status: 'growing' });
  for (const qty of [40, 25]) await saveFieldLog({ crop_id, date: today(), type: 'Harvest', qty, unit: 'kg', stock: true });
  expect([...stockLevels(await live('moves'))]).toEqual([['produce:beans:kg', 65]]);
});
it('sells part of a flock and keeps the rest', async () => {
  const id = await save('animals', { name: 'Layers', species: 'chicken', count: 100, status: 'active' });
  await removeAnimals((await db.of('animals').get(id))!, 'sold', today(), 30, 600000);
  expect(await db.of('animals').get(id)).toMatchObject({ count: 70, status: 'active' });
  await removeAnimals((await db.of('animals').get(id))!, 'dead', today(), 70);
  expect(await db.of('animals').get(id)).toMatchObject({ status: 'dead' });
  expect(await live('money')).toMatchObject([{ amount: 600000, category: 'Animal sales' }]);
});
it('works out a due date and adds the young', async () => {
  const id = await saveBreeding({ animal_id: await cow(), served_on: '2026-01-01', outcome: 'waiting' });
  const b = (await db.of('breeding').get(id))!;
  expect(b.due_on).toBe('2026-10-11');
  await recordBirth(b, '2026-10-09', [{ name: 'Suubi', sex: 'female' }]);
  expect((await live('animals')).find((a) => a.name === 'Suubi')).toMatchObject({ mother_id: b.animal_id, born: '2026-10-09' });
});
it('moves a repeating task on, and back when unticked', async () => {
  const id = await save('tasks', { title: 'Spray', due: today(), priority: 'high', repeat: 'weekly' });
  await toggleTask((await db.of('tasks').get(id))!);
  expect((await live('tasks')).filter((t) => !t.done_on)).toMatchObject([{ due: addDays(today(), 7) }]);
  await toggleTask((await db.of('tasks').get(id))!);
  expect(await live('tasks')).toMatchObject([{ id, due: today() }]);
});
it('deletes an animal with its records and brings all of it back', async () => {
  const id = await cow();
  await save('produce', { id: `${id}_x`, animal_id: id, date: today(), am: 5 });
  const undo = await remove('animals', id);
  expect((await live('animals')).length + (await live('produce')).length).toBe(0);
  await undo();
  expect((await live('animals')).length + (await live('produce')).length).toBe(2);
});
