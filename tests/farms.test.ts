import 'fake-indexeddb/auto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { alerts, stockLevels, stockValue } from '@/lib/calc';
import { pull, push } from '@/lib/cloud';
import { addDays, today } from '@/lib/dates';
import { db, home, save, store } from '@/lib/db';
import { saveHealth, saveItem, saveMove } from '@/lib/actions';
import { loadDemo } from '@/lib/demo';
import { addFarm, clearDemo, eraseAll, figures, listFarms, moveAnimals, moveStock, readFarm, removeFarm, whereNow, type FarmRef } from '@/lib/farms';
import { makeBackup, restoreBackup } from '@/lib/files';
import { sampleFarms } from '@/lib/programme';

vi.mock('@/lib/go', () => ({ reload: vi.fn() }));
const T = today();
let other: FarmRef, here: FarmRef;
beforeEach(async () => {
  await eraseAll();
  await save('farm', { id: 'farm', name: 'Home', currency: 'UGX' });
  await addFarm({ name: 'Second', currency: 'UGX' });
  [here, other] = await listFarms();
});
const animal = (x = {}) => save('animals', { name: 'Nakato', species: 'cattle', count: 1, status: 'active', place: 'Shed', ...x });

describe('several farms on one device', () => {
  it('keeps their records apart', async () => {
    await animal();
    expect((await readFarm(here.store)).animals).toHaveLength(1);
    expect((await readFarm(other.store)).animals).toHaveLength(0);
    expect(here).toMatchObject({ here: true, store: 'shamba-pro' });
  });
  it('takes one off and leaves the other and the programme summaries', async () => {
    await home.shared.put(sampleFarms(T)[0]);
    await animal();
    await removeFarm(here.store);
    expect((await listFarms()).map((f) => f.farm.name)).toEqual(['Second']);
    expect(await home.shared.count()).toBe(1);
    await eraseAll();
    expect([await listFarms(), await home.shared.count()]).toEqual([[], 0]);
  });
  it('clears only sample farms when a real one is set up', async () => {
    await eraseAll(); await loadDemo();
    expect((await listFarms()).map((f) => [f.farm.name, f.demo])).toEqual([['Kasozi Hill Farm', true], ['Lakeside Poultry', true], ['Valley View Farm', true]]);
    await addFarm({ name: 'Mine', currency: 'UGX' });
    await clearDemo();
    expect((await listFarms()).map((f) => f.farm.name)).toEqual(['Mine']);
  });
  it('adds a backup beside the farm on screen, or replaces only that one', async () => {
    await animal();
    const file = await makeBackup();
    const at = await restoreBackup(file, true);
    expect((await readFarm(at)).animals).toHaveLength(1);
    expect(await listFarms()).toHaveLength(3);
    await animal({ name: 'Later' });
    await restoreBackup(file);
    expect((await readFarm(here.store)).animals.map((a) => a.name)).toEqual(['Nakato']);
    expect((await readFarm(other.store)).animals).toHaveLength(0);
    await expect(restoreBackup('{"app":"shamba-pro","version":1,"data":{}}', true)).rejects.toThrow();
    expect(await listFarms()).toHaveLength(3);
  });
});

describe('moving between farms', () => {
  it('takes medicine warnings and open reminders along, and leaves milk and costs behind', async () => {
    const id = await animal();
    const a = (await db.of('animals').get(id))!;
    await save('produce', { id: `${id}_${T}`, animal_id: id, date: T, am: 9 });
    await saveHealth({ animal_id: id, date: T, type: 'Treatment', title: 'Mastitis', cost: 40000, hold_milk_days: 5, next_due: addDays(T, 9) });
    await moveAnimals(a, here.farm, other, T, 1, 'k1');
    const [old, now] = [await readFarm(here.store), await readFarm(other.store)];
    expect(now.animals).toMatchObject([{ id, status: 'active', moved_from: 'Home' }]);
    expect(now.animals[0].place).toBeUndefined();
    expect(alerts(now, T).some((x) => x.kind === 'hold')).toBe(true);
    expect([now.tasks.length, now.produce.length, now.money.length, now.health[0].cost]).toEqual([1, 0, 0, undefined]);
    expect([old.tasks.length, old.produce.length, old.money.length]).toEqual([0, 1, 1]);
    expect(old.animals).toMatchObject([{ status: 'moved', moved_to: 'Second', left_on: T }]);
    expect((await whereNow(id))?.farm.name).toBe('Second');
  });
  it('moves part of a flock once, even if the first try stopped halfway', async () => {
    const id = await animal({ name: 'Layers', species: 'chicken', count: 100 });
    const a = (await db.of('animals').get(id))!;
    await saveHealth({ animal_id: id, date: T, type: 'Vaccination', title: 'Newcastle', next_due: addDays(T, 30) });
    // The first try reaches the other farm but not this one.
    const real = db.transaction; const stop = vi.spyOn(db, 'transaction').mockImplementationOnce((() => Promise.reject(new Error('stopped'))) as unknown as typeof real);
    await expect(moveAnimals(a, here.farm, other, T, 30, 'k2')).rejects.toThrow('stopped');
    stop.mockRestore();
    await moveAnimals(a, here.farm, other, T, 30, 'k2');
    expect((await readFarm(here.store)).animals).toMatchObject([{ count: 70, status: 'active' }]);
    const d = await readFarm(other.store);
    expect(d.animals).toMatchObject([{ count: 30 }]);
    expect(d.health[0].animal_id).toBe(d.animals[0].id);
    expect([d.tasks.length, (await readFarm(here.store)).tasks.length]).toEqual([1, 1]);
  });
  it('moves stock into the same item there, keeps its value, and records no sale', async () => {
    const id = await saveItem({ name: 'Dairy meal', category: 'Feed', unit: 'kg' });
    await saveMove({ item_id: id, date: T, qty: 100, reason: 'bought', cost: 150000 });
    const item = (await db.of('items').get(id))!;
    await store(other.store).of('items').put({ ...item, id: 'there', name: 'dairy meal ' });
    await moveStock(item, here.farm, other, T, 40, 'k3');
    await moveStock(item, here.farm, other, T, 40, 'k3');
    const [a, b] = [await readFarm(here.store), await readFarm(other.store)];
    expect([stockLevels(a.moves).get(id), stockLevels(b.moves).get('there'), b.items.length, b.money.length, a.money.length]).toEqual([60, 40, 1, 0, 1]);
    expect(stockValue(a.items, a.moves) + stockValue(b.items, b.moves)).toBe(150000);
  });
});

it('never sends one farm to the other online farm', async () => {
  await animal();
  const sent: [string, string][] = [];
  const page = { select: () => page, eq: () => page, gte: () => page, order: () => page, range: async () => ({ data: [{ id: 'x', kind: 'contacts', data: { name: 'Vet', role: 'Vet' }, updated_at: 5, deleted: false, server_at: '2026-01-01T00:00:00Z' }], error: null }) };
  const client = { rpc: async (_: string, a: { p_farm: string; p_rows: { kind: string; data: { name: string } }[] }) => { for (const r of a.p_rows) sent.push([a.p_farm, r.data.name]); return { error: null }; }, from: () => page } as unknown as SupabaseClient;
  await push(client, 'online-2', store(other.store));
  await pull(client, 'online-2', store(other.store));
  expect(sent).toEqual([['online-2', 'Second']]);
  expect((await readFarm(other.store)).contacts).toHaveLength(1);
  expect((await readFarm(here.store)).contacts).toHaveLength(0);
  expect(await db.of('animals').where('dirty').equals(1).count()).toBe(1);
});

it('sets farms side by side', async () => {
  await eraseAll(); await loadDemo();
  const f = await Promise.all((await listFarms()).map(async (x) => figures(await readFarm(x.store), x.farm, T, '3')));
  for (const x of f) { expect(x.income).toBeGreaterThan(0); expect(x.animals).toBeGreaterThan(20); expect(Number.isFinite(x.milkDay)).toBe(true); }
  expect(f[1].eggsDay).toBeGreaterThan(200);
  console.log(f.map((x) => [x.profit, x.change, Math.round(x.milkDay), x.warn.length, x.due].join(' ')).join(' | '));
});
