import { addDays, daysBetween, lastDays, monthOf, type Day } from './dates';
import { SPECIES } from './options';
import type { Animal, Crop, Data, Health, Item, Money, Move, Produce } from './types';

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const round = (n: number, places = 1) => Math.round(n * 10 ** places) / 10 ** places;
export const totalOf = (p: Produce) => (p.am ?? 0) + (p.pm ?? 0);

export function stockLevels(moves: Move[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of moves) m.set(x.item_id, (m.get(x.item_id) ?? 0) + x.qty);
  for (const [k, v] of m) m.set(k, round(v, 3));
  return m;
}

/** Average used per day over the last 30 days, or since the item's first movement if that is more recent. */
export function usePerDay(itemId: string, moves: Move[], today: Day): number {
  const mine = moves.filter((m) => m.item_id === itemId && m.date <= today);
  if (!mine.length) return 0;
  const first = mine.reduce((a, m) => (m.date < a ? m.date : a), today);
  const span = Math.min(30, daysBetween(first, today) + 1);
  const from = addDays(today, -span + 1);
  return -sum(mine.filter((m) => m.reason === 'used' && m.date >= from).map((m) => m.qty)) / span;
}

/** Days of stock left at the recent rate. Needs a week of history before it says anything. */
export function daysLeft(item: Item, moves: Move[], today: Day): number | null {
  const mine = moves.filter((m) => m.item_id === item.id);
  if (!mine.some((m) => daysBetween(m.date, today) >= 6)) return null;
  const rate = usePerDay(item.id, mine, today);
  if (rate <= 0) return null;
  return Math.max(0, Math.floor(sum(mine.map((m) => m.qty)) / rate));
}

/** What the stock cost, at the average price paid. Items never bought have no known value. */
export function stockValue(items: Item[], moves: Move[]): number {
  const levels = stockLevels(moves);
  return sum(items.map((i) => {
    const bought = moves.filter((m) => m.item_id === i.id && (m.reason === 'bought' || m.reason === 'moved') && m.cost && m.qty > 0);
    const qty = sum(bought.map((m) => m.qty));
    return qty ? Math.max(0, levels.get(i.id) ?? 0) * (sum(bought.map((m) => m.cost!)) / qty) : 0;
  }));
}

/** The last day milk (or meat) must be kept back after treatment, if that is today or later. */
export function heldUntil(animalId: string, health: Health[], today: Day, what: 'milk' | 'meat'): Day | null {
  const ends = health
    .filter((h) => h.animal_id === animalId)
    .map((h) => { const n = what === 'milk' ? h.hold_milk_days : h.hold_meat_days; return n ? addDays(h.date, n) : ''; })
    .filter((d) => d >= today && d !== '');
  return ends.length ? ends.sort().at(-1)! : null;
}

export function producePerDay(animals: Animal[], produce: Produce[], what: 'milk' | 'eggs', days: Day[]): number[] {
  const ids = new Set(animals.filter((a) => SPECIES[a.species].gives === what).map((a) => a.id));
  const m = new Map<Day, number>();
  for (const p of produce) if (ids.has(p.animal_id)) m.set(p.date, (m.get(p.date) ?? 0) + totalOf(p));
  return days.map((d) => round(m.get(d) ?? 0, 2));
}

export const moneyIn = (money: Money[], from: Day, to: Day) => {
  const rows = money.filter((m) => m.date >= from && m.date <= to);
  const income = sum(rows.filter((m) => m.kind === 'income').map((m) => m.amount));
  const expense = sum(rows.filter((m) => m.kind === 'expense').map((m) => m.amount));
  return { income, expense, profit: income - expense, rows };
};
export const moneyByMonth = (money: Money[], months: string[]) =>
  months.map((month) => {
    const rows = money.filter((m) => monthOf(m.date) === month);
    const of = (k: string) => sum(rows.filter((m) => m.kind === k).map((m) => m.amount));
    return { month, income: of('income'), expense: of('expense') };
  });
export function byCategory(rows: Money[], kind: Money['kind']) {
  const m = new Map<string, number>();
  for (const r of rows) if (r.kind === kind) m.set(r.category, (m.get(r.category) ?? 0) + r.amount);
  return [...m].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
}

export const growth = (c: Crop, today: Day): number | null =>
  c.harvest_on ? Math.min(1, Math.max(0, daysBetween(c.planted_on, today) / Math.max(1, daysBetween(c.planted_on, c.harvest_on)))) : null;

export type Alert = {
  key: string; level: 'urgent' | 'soon'; href: string;
  kind: 'out' | 'low' | 'end' | 'expired' | 'expires' | 'hold' | 'birth' | 'harvest';
  /** The item, animal or crop it is about. */
  of: string;
  /** Translated by the caller: text is a phrase with {placeholders}. */
  text: string; vars: Record<string, string | number>;
};

export function alerts(d: Data, today: Day): Alert[] {
  const out: Alert[] = [];
  const levels = stockLevels(d.moves);
  for (const i of d.items) {
    const level = levels.get(i.id) ?? 0;
    const href = `/stock/view?id=${encodeURIComponent(i.id)}`;
    const left = daysLeft(i, d.moves, today);
    if (level <= 0 && i.reorder_at) out.push({ key: `out${i.id}`, kind: 'out', of: i.id, level: 'urgent', href, text: '{name} has run out', vars: { name: i.name } });
    else if (i.reorder_at && level <= i.reorder_at)
      out.push({ key: `low${i.id}`, kind: 'low', of: i.id, level: 'soon', href, text: '{name} is low: {n} {unit} left', vars: { name: i.name, n: level, unit: i.unit } });
    else if (level > 0 && left !== null && left <= 7)
      out.push({ key: `end${i.id}`, kind: 'end', of: i.id, level: 'soon', href, text: '{name} will last about {n} more days', vars: { name: i.name, n: left } });
    if (level > 0 && i.expires_on) {
      const n = daysBetween(today, i.expires_on);
      if (n < 0) out.push({ key: `exp${i.id}`, kind: 'expired', of: i.id, level: 'urgent', href, text: '{name} has expired', vars: { name: i.name } });
      else if (n <= 30) out.push({ key: `exp${i.id}`, kind: 'expires', of: i.id, level: 'soon', href, text: '{name} expires in {n} days', vars: { name: i.name, n } });
    }
  }
  const active = d.animals.filter((a) => a.status === 'active');
  for (const a of active) {
    const href = `/animals/view?id=${a.id}`;
    const milk = SPECIES[a.species].gives ? heldUntil(a.id, d.health, today, 'milk') : null;
    if (milk) out.push({
      key: `hold${a.id}`, kind: 'hold', of: a.id, level: 'urgent', href, vars: { name: a.name, date: milk },
      text: SPECIES[a.species].gives === 'eggs' ? 'Do not sell eggs from {name} until after {date}' : 'Do not sell milk from {name} until after {date}',
    });
    const b = d.breeding.find((x) => x.animal_id === a.id && x.outcome === 'waiting' && x.due_on);
    if (b) {
      const n = daysBetween(today, b.due_on!);
      if (n < 0) out.push({ key: `due${b.id}`, kind: 'birth', of: a.id, level: 'urgent', href, text: '{name} was due to give birth {n} days ago', vars: { name: a.name, n: -n } });
      else if (n <= 21) out.push({ key: `due${b.id}`, kind: 'birth', of: a.id, level: 'soon', href, text: '{name} is due to give birth in {n} days', vars: { name: a.name, n } });
    }
  }
  for (const c of d.crops) {
    if (c.status !== 'growing' || !c.harvest_on) continue;
    const n = daysBetween(today, c.harvest_on);
    const plot = d.plots.find((p) => p.id === c.plot_id)?.name ?? '';
    if (n <= 10) out.push({
      key: `har${c.id}`, kind: 'harvest', of: c.id, level: 'soon', href: `/crops/view?id=${c.id}`, vars: { crop: c.crop, plot, n },
      text: n <= 0 ? '{crop} in {plot} is ready to harvest' : '{crop} in {plot} is ready in {n} days',
    });
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'urgent' ? -1 : 1));
}

export function ageParts(born: Day, today: Day): { n: number; unit: 'days' | 'months' | 'years' } {
  const d = Math.max(0, daysBetween(born, today));
  if (d < 60) return { n: d, unit: 'days' };
  if (d < 730) return { n: Math.floor(d / 30.44), unit: 'months' };
  return { n: Math.floor(d / 365.25), unit: 'years' };
}

/** This week's average against the week before, in percent. Null unless both weeks have records. */
export function trend(series: number[]): number | null {
  const now = series.slice(-7), before = series.slice(-14, -7);
  if (series.length < 14 || !sum(before) || !sum(now)) return null;
  return Math.round((sum(now) / sum(before) - 1) * 100);
}
export { lastDays };
