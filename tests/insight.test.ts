import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { covers, givers, herd, insights, paidEach, pct, period, toBuy } from '@/lib/insight';
import { districtOf, look, overall, readShared, sampleFarms, shareFile, summarise } from '@/lib/programme';
import { DISTRICTS } from '@/lib/districts';
import { demoRows } from '@/lib/demo';
import { db, save, wipe } from '@/lib/db';
import { removeAnimals, saveHerdHealth } from '@/lib/actions';
import { sum } from '@/lib/calc';
import { addDays, lastMonths, today } from '@/lib/dates';

const T = '2026-03-15';
const d = demoRows(T), farm = d.farm[0];

describe('comparisons', () => {
  it('sets each stretch against the one just before it', () => {
    expect(period('3', T)).toEqual({ from: '2025-12-16', to: T, before: { from: '2025-09-16', to: '2025-12-15' } });
    expect(period('month', T)).toEqual({ from: '2026-03-01', to: T, before: { from: '2026-02-01', to: '2026-02-15' } });
    expect(period('month', '2026-03-31').before.to).toBe('2026-02-28');
    expect(period('year', T).before).toEqual({ from: '2025-01-01', to: '2025-03-15' });
  });
  it('gives no change when there is nothing to compare with', () => {
    expect(pct(5, 0)).toBeNull();
    expect(covers([{ date: '2026-03-01' }], '2026-02-01')).toBe(false);
    expect(covers([{ date: '2026-02-05' }], '2026-02-01')).toBe(true);
  });
});
describe('the herd', () => {
  it('counts heads, cover and animals passed on', () => {
    const h = herd(d, T);
    expect(h.total).toBe(127);
    expect(h.covered).toBe(124);
    expect(h.given).toBe(1);
    expect(h.female + h.male + h.young + h.unsure).toBe(7);
  });
  it('ranks milkers and finds a drop', () => {
    expect(givers(d, 'milk', T).map((x) => x.animal.name)).toEqual(['Nakato', 'Babirye', 'Kirabo']);
    const cow = d.animals[0].id;
    const ill = { ...d, produce: d.produce.map((p) => (p.animal_id === cow && p.date >= addDays(T, -7) ? { ...p, am: p.am! / 2, pm: (p.pm ?? 0) / 2 } : p)) };
    expect(insights(ill, farm, T)[0]).toMatchObject({ tone: 'warn', about: 'milk', vars: { name: 'Nakato' } });
  });
  it('says what was paid for a litre', () => {
    const one = { ...d, animals: d.animals.slice(0, 1), produce: [{ ...d.produce[0], date: addDays(T, -40), am: 5, pm: 5 }, { ...d.produce[0], date: T, am: 5, pm: 5 }], money: [T, addDays(T, -80)].map((date) => ({ ...d.money[0], date, kind: 'income' as const, category: 'Milk sales', amount: 26000 })) };
    expect(paidEach(one, 'milk', addDays(T, -89), T)).toBe(1300);
    expect(paidEach(one, 'milk', T, T)).toBeNull();
  });
  it('works out what to buy from how fast it goes', () => {
    const [first] = toBuy(d, T);
    expect(first.item.name).toBe('Layers mash');
    expect(first.level + first.qty).toBeGreaterThanOrEqual(14 * 30);
    expect(first.cost).toBeCloseTo(first.qty * 1800);
  });
});
describe('a shared summary', () => {
  const all = { animals: true, milk: true, money: true, district: 'Lira' };
  it('holds only what was ticked, and never a name, buyer or note', () => {
    const s = shareFile(summarise('x', farm, d, T, { animals: true, milk: false, money: false }));
    expect(JSON.parse(s).summary).not.toHaveProperty('milk');
    expect(JSON.parse(s).summary).not.toHaveProperty('money');
    for (const secret of ['Nakato', 'Dairy co-operative', 'neighbour', 'Sample vet', 'quarter']) expect(shareFile(summarise('x', farm, d, T, all))).not.toContain(secret);
  });
  it('survives the trip, and adds up to the farm', () => {
    const s = summarise('x', farm, d, T, all), back = readShared(shareFile(s));
    expect(back).toMatchObject({ farm: 'Kasozi Hill Farm', district: 'Lira', animals: { total: 127, given: 1 } });
    expect(sum(back.money!.income)).toBe(sum(d.money.filter((m) => m.kind === 'income' && m.date <= T).map((m) => m.amount)));
  });
  it('turns away anything else and drops what it does not expect', () => {
    for (const bad of ['', 'x', '[]', '{}', JSON.stringify({ app: 'shamba-pro', version: 1, data: {} })]) expect(() => readShared(bad)).toThrow();
    const s = summarise('x', farm, d, T, all);
    expect(() => readShared(shareFile({ ...s, currency: '<b>' }))).toThrow();
    expect(readShared(shareFile({ ...s, milk: [1, -5] } as typeof s)).milk).toBeUndefined();
    expect(readShared(shareFile({ ...s, extra: 'x' } as typeof s))).not.toHaveProperty('extra');
  });
  it('knows the district in a place', () => {
    expect(districtOf('Kyabazaala, Kayunga')).toBe('Kayunga');
    expect(districtOf('kabale district')).toBe('Kabale');
    expect(districtOf('Nairobi')).toBeUndefined();
  });
});
describe('a programme', () => {
  const farms = sampleFarms(T).map((s) => look(s, T)), o = overall(farms, T);
  it('has sample farms on the map, the same every time', () => {
    expect(farms).toHaveLength(60);
    expect(sampleFarms(T)).toEqual(sampleFarms(T));
    for (const x of farms) expect(DISTRICTS.some((k) => k[0] === x.s.district)).toBe(true);
  });
  it('adds up whole months only', () => {
    expect(o.months).toEqual(lastMonths(12, T).slice(0, 11));
    expect(o.milk[10]).toBe(sum(farms.map((x) => x.milk)));
    expect(o.flagged).toBeGreaterThan(5);
    expect(o.flagged).toBeLessThan(40);
  });
  it('does not read a late summary as lost milk', () => {
    const late = sampleFarms('2026-02-10').map((s) => look(s, T));
    expect(overall(late, T).milkChange).toBeNull();
    expect(overall([...farms, ...late], T).milkChange).toBe(o.milkChange);
    expect(late.filter((x) => x.flags.includes('milk')).length).toBeLessThan(15);
  });
  it('never mixes currencies', () => {
    const other = { ...farms[0].s, id: 'k', currency: 'KES', money: { income: Array(12).fill(9e12), expense: Array(12).fill(0) } };
    expect(overall([...farms, look(other, T)], T).kept).toBe(o.kept);
  });
});
describe('new records', () => {
  beforeEach(() => wipe(true));
  it('keeps a count of animals passed on, whole or part of a group', async () => {
    const id = await save('animals', { name: 'Does', species: 'goat', count: 5, status: 'active' });
    await removeAnimals((await db.of('animals').get(id))!, 'given', today(), 2, undefined, 'Next family');
    const rows = (await db.of('animals').toArray()).sort((a, b) => b.count - a.count);
    expect(rows).toMatchObject([{ count: 3, status: 'active' }, { count: 2, status: 'given', given_to: 'Next family' }]);
    expect(await db.of('money').count()).toBe(0);
  });
  it('treats many animals with one cost and one reminder', async () => {
    for (const name of ['A', 'B', 'C']) await save('animals', { name, species: 'cattle', count: 1, status: 'active' });
    await saveHerdHealth(await db.of('animals').toArray(), { type: 'Vaccination', title: 'FMD', date: today(), cost: 30000, next_due: addDays(today(), 180) }, 'Cattle');
    expect([await db.of('health').count(), await db.of('money').count(), await db.of('tasks').count()]).toEqual([3, 1, 1]);
  });
  it("keeps a programme's farms when this farm is cleared, but not when everything is erased", async () => {
    await db.shared.put(sampleFarms(T)[0]);
    await wipe(); expect(await db.shared.count()).toBe(1);
    await wipe(true); expect(await db.shared.count()).toBe(0);
  });
});
