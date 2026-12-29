import { describe, expect, it } from 'vitest';
import { addDays, addMonths, daysBetween, lastMonths } from '@/lib/dates';
import { alerts, daysLeft, growth, heldUntil, moneyIn, stockLevels, stockValue, trend, usePerDay } from '@/lib/calc';
import { demoRows } from '@/lib/demo';
import { nextDue } from '@/lib/actions';
import { toCSV } from '@/lib/files';
import type { Crop, Health, Item, Move } from '@/lib/types';

const T = '2026-03-15';
const mv = (date: string, qty: number, reason: Move['reason'], cost?: number) => ({ item_id: 'i', date, qty, reason, cost }) as Move;
const item = { id: 'i', name: 'Meal', unit: 'kg', reorder_at: 50 } as Item;

describe('dates', () => {
  it('handles month ends and leap years', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
    expect(lastMonths(3, '2026-01-31')).toEqual(['2025-11', '2025-12', '2026-01']);
  });
});
describe('stock', () => {
  const moves = [mv(addDays(T, -9), 100, 'bought', 200000), ...Array.from({ length: 10 }, (_, i) => mv(addDays(T, -i), -7.5, 'used'))];
  it('adds up movements, including decimals', () => expect(stockLevels(moves).get('i')).toBe(25));
  it('works out how long it will last', () => {
    expect(usePerDay('i', moves, T)).toBe(7.5);
    expect(daysLeft(item, moves, T)).toBe(3);
  });
  it('says nothing without a week of history', () => expect(daysLeft(item, moves.slice(1, 3), T)).toBeNull());
  it('values stock at the average price paid', () => expect(stockValue([item], moves)).toBe(50000));
});
describe('withdrawal', () => {
  const h = [{ animal_id: 'a', date: addDays(T, -3), hold_milk_days: 3 }, { animal_id: 'a', date: addDays(T, -9), hold_milk_days: 2 }] as Health[];
  it('holds milk through the last day and no longer', () => {
    expect(heldUntil('a', h, T, 'milk')).toBe(T);
    expect(heldUntil('a', h, addDays(T, 1), 'milk')).toBeNull();
    expect(heldUntil('b', h, T, 'milk')).toBeNull();
  });
});
describe('the rest', () => {
  it('repeats tasks past today', () => {
    expect(nextDue({ due: '2026-03-01', repeat: 'weekly' }, T)).toBe('2026-03-22');
    expect(nextDue({ due: '2026-01-31', repeat: 'monthly' }, '2026-02-10')).toBe('2026-02-28');
    expect(nextDue({ due: '2026-04-01', repeat: 'daily' }, T)).toBe('2026-04-02');
  });
  it('compares weeks only when both have records', () => {
    expect(trend([...Array(7).fill(10), ...Array(7).fill(11)])).toBe(10);
    expect(trend(Array(7).fill(10))).toBeNull();
    expect(trend([...Array(7).fill(0), ...Array(7).fill(11)])).toBeNull();
  });
  it('keeps growth between 0 and 1', () => {
    expect(growth({ planted_on: addDays(T, -50), harvest_on: addDays(T, 50) } as Crop, T)).toBe(0.5);
    expect(growth({ planted_on: addDays(T, 5), harvest_on: addDays(T, 50) } as Crop, T)).toBe(0);
  });
  it('disarms spreadsheet formulas but keeps negative numbers', () => {
    expect(toCSV([['=1+1', -5, 'a,b', 'say "hi"']])).toBe('\ufeff\'=1+1,-5,"a,b","say ""hi"""');
  });
  it('raises the right alerts for the sample farm', () => {
    const d = demoRows(T);
    const keys = alerts(d, T).map((a) => a.text);
    expect(keys[0]).toBe('Do not sell milk from {name} until after {date}');
    expect(keys).toContain('{name} expires in {n} days');
    expect(keys).toContain('{name} is due to give birth in {n} days');
    expect(keys).toContain('{crop} in {plot} is ready in {n} days');
    for (const n of stockLevels(d.moves).values()) expect(n).toBeGreaterThanOrEqual(0);
    expect(moneyIn(d.money, addDays(T, -180), T).profit).toBeGreaterThan(0);
  });
});
