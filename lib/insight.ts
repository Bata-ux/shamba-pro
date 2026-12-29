import { byCategory, daysLeft, heldUntil, moneyIn, producePerDay, stockLevels, sum, totalOf, usePerDay } from './calc';
import { addDays, addMonths, daysBetween, lastDays, type Day } from './dates';
import { SPECIES } from './options';
import type { Animal, Data, Farm, Item } from './types';

export type Span = 'month' | '3' | '12' | 'year';
/** A stretch of time, and the same length just before it to compare with. */
export function period(span: Span, today: Day) {
  if (span === 'year') { const from = `${today.slice(0, 5)}01-01`; return { from, to: today, before: { from: addMonths(from, -12), to: addMonths(today, -12) } }; }
  const from = span === 'month' ? `${today.slice(0, 8)}01` : addDays(addMonths(today, -Number(span)), 1);
  // Part of a month is compared with the same part of the month before.
  const before = span === 'month' ? { from: addMonths(from, -1), to: addMonths(today, -1) } : { from: addMonths(from, -Number(span)), to: addDays(from, -1) };
  return { from, to: today, before };
}
export const daysIn = (from: Day, to: Day) => Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i));

/** Change in percent. Null when there is nothing sound to compare with. */
export const pct = (now: number, before: number): number | null => (before > 0 ? Math.round((now / before - 1) * 100) : null);

/** Did records already exist when the earlier stretch began? If not, comparing would flatter the farm. */
export const covers = (rows: { date: Day }[], from: Day) => rows.some((r) => r.date <= addDays(from, 7));

const heads = (xs: Animal[]) => sum(xs.map((a) => a.count));
export const YOUNG_DAYS = 365;

export function herd(d: Data, today: Day) {
  const active = d.animals.filter((a) => a.status === 'active');
  const vaccinated = new Set(d.health.filter((h) => h.type === 'Vaccination' && h.date <= today && daysBetween(h.date, today) <= 365).map((h) => h.animal_id));
  const pregnant = new Set(d.breeding.filter((b) => b.outcome === 'waiting').map((b) => b.animal_id));
  const isYoung = (a: Animal) => !!a.born && daysBetween(a.born, today) < YOUNG_DAYS;
  const animals = active.filter((a) => !SPECIES[a.species].flock);
  return {
    active, vaccinated, pregnant, total: heads(active), covered: heads(active.filter((a) => vaccinated.has(a.id))),
    milking: heads(active.filter((a) => a.producing && SPECIES[a.species].gives === 'milk')),
    expecting: active.filter((a) => pregnant.has(a.id)).length,
    female: heads(animals.filter((a) => a.sex === 'female' && !isYoung(a))), male: heads(animals.filter((a) => a.sex === 'male' && !isYoung(a))),
    young: heads(animals.filter(isYoung)), unsure: heads(animals.filter((a) => !a.sex && !isYoung(a))),
    given: heads(d.animals.filter((a) => a.status === 'given')),
  };
}

export type Giver = { animal: Animal; avg: number; before: number | null; change: number | null; held: boolean };
/** Each animal's daily average over the last seven full days, best first. */
export function givers(d: Data, what: 'milk' | 'eggs', today: Day): Giver[] {
  const now = new Set(lastDays(7, addDays(today, -1))), old = new Set(lastDays(7, addDays(today, -8)));
  return d.animals.filter((a) => a.status === 'active' && SPECIES[a.species].gives === what).flatMap((animal) => {
    const mine = d.produce.filter((p) => p.animal_id === animal.id);
    const mean = (days: Set<Day>) => { const xs = mine.filter((p) => days.has(p.date)); return xs.length >= 3 ? sum(xs.map(totalOf)) / xs.length : null; };
    const avg = mean(now), before = mean(old);
    if (avg === null) return [];
    return [{ animal, avg, before, change: before ? pct(avg, before) : null, held: !!heldUntil(animal.id, d.health, today, 'milk') }];
  }).sort((a, b) => b.avg - a.avg);
}

/** What was paid for each litre or egg that was not held back: sales over what was produced in the same days. */
export function paidEach(d: Data, what: 'milk' | 'eggs', from: Day, to: Day): number | null {
  // Sales from before the milk was being written down would make the price look too high.
  const ids = new Set(d.animals.filter((a) => SPECIES[a.species].gives === what).map((a) => a.id));
  const first = d.produce.filter((p) => ids.has(p.animal_id)).reduce((a, p) => (p.date < a ? p.date : a), to);
  if (first > from) from = first;
  if (daysBetween(from, to) < 27) return null;
  const made = sum(producePerDay(d.animals, d.produce, what, daysIn(from, to)));
  const sold = sum(d.money.filter((m) => m.kind === 'income' && m.category === (what === 'milk' ? 'Milk sales' : 'Egg sales') && m.date >= from && m.date <= to).map((m) => m.amount));
  return made > 0 && sold > 0 ? sold / made : null;
}

/** Empty first, then the soonest to run out; items whose rate of use is not known come last. */
const urgency = (b: ToBuy) => (b.level <= 0 ? -1 : b.left ?? 9999);
export type ToBuy = { item: Item; level: number; left: number | null; qty: number; cost: number | null };
/** What to buy now: enough for the next 30 days, or back up to twice the warning level if use is not known. */
export function toBuy(d: Data, today: Day): ToBuy[] {
  const levels = stockLevels(d.moves);
  return d.items.filter((i) => i.category !== 'Produce').flatMap((item) => {
    const level = levels.get(item.id) ?? 0, left = daysLeft(item, d.moves, today);
    if (!((item.reorder_at && level <= item.reorder_at) || (left !== null && left <= 14))) return [];
    const need = Math.max(usePerDay(item.id, d.moves, today) * 30, (item.reorder_at ?? 0) * 2) - Math.max(0, level);
    const qty = need > 10 ? Math.ceil(need / 5) * 5 : Math.ceil(need);
    if (qty <= 0) return [];
    const paid = d.moves.filter((m) => m.item_id === item.id && m.reason === 'bought' && m.cost && m.qty > 0).sort((a, b) => b.date.localeCompare(a.date))[0];
    return [{ item, level, left, qty, cost: paid ? (paid.cost! / paid.qty) * qty : null }];
  }).sort((a, b) => urgency(a) - urgency(b));
}

export type Insight = { key: string; about: 'milk' | 'money' | 'animals' | 'stock'; tone: 'good' | 'warn' | 'plain'; href: string; text: string; vars: Record<string, string | number> };
/** What the records say, in sentences. Nothing is said unless there are enough records behind it. The caller translates. */
export function insights(d: Data, farm: Farm | null, today: Day): Insight[] {
  const out: Insight[] = [];
  const cows = givers(d, 'milk', today);
  for (const g of cows) if (g.change !== null && g.change <= -12) out.push({ key: `drop${g.animal.id}`, about: 'milk', tone: 'warn', href: `/animals/view?id=${g.animal.id}`, text: '{name} gives {n}% less milk than last week. Check feed, water and health.', vars: { name: g.animal.name, n: -g.change } });
  if (cows.length > 1 && cows[0].avg > cows.at(-1)!.avg) out.push({ key: 'best', about: 'milk', tone: 'good', href: `/animals/view?id=${cows[0].animal.id}`, text: '{name} is your best milker: {n} L a day, {m} L more than {other}.', vars: { name: cows[0].animal.name, n: Math.round(cows[0].avg * 10) / 10, m: Math.round((cows[0].avg - cows.at(-1)!.avg) * 10) / 10, other: cows.at(-1)!.animal.name } });
  const p = period('3', today), m = moneyIn(d.money, p.from, p.to);
  if (m.rows.length >= 5 && m.income > 0) {
    const kept = Math.round((m.profit / m.income) * 100);
    out.push(kept >= 0
      ? { key: 'kept', about: 'money', tone: kept >= 20 ? 'good' : 'plain', href: '/money', text: 'Out of every 100 you earned in the last 3 months, you kept {n}.', vars: { n: kept } }
      : { key: 'kept', about: 'money', tone: 'warn', href: '/money', text: 'In the last 3 months you spent more than you earned.', vars: {} });
    const top = byCategory(m.rows, 'expense')[0];
    if (top && top.amount / m.expense >= 0.35) out.push({ key: 'cost', about: 'money', tone: 'plain', href: '/money', text: '{category} takes {n}% of what you spend.', vars: { category: top.category, n: Math.round((top.amount / m.expense) * 100) } });
  }
  const h = herd(d, today);
  if (h.total > 0 && h.covered < h.total) out.push({ key: 'vax', about: 'animals', tone: 'warn', href: '/animals', text: '{n} of {all} animals have no vaccination recorded in the last 12 months.', vars: { n: h.total - h.covered, all: h.total } });
  else if (h.total > 0) out.push({ key: 'vax', about: 'animals', tone: 'good', href: '/animals', text: 'Every animal has a vaccination recorded in the last 12 months.', vars: {} });
  const buy = toBuy(d, today);
  if (buy.length) { const cost = sum(buy.map((b) => b.cost ?? 0)); if (cost) out.push({ key: 'buy', about: 'stock', tone: 'plain', href: '/stock', text: 'Filling the store for the next month will cost about {money}.', vars: { money: cost } }); }
  if (farm?.milk_goal) {
    const week = producePerDay(d.animals, d.produce, 'milk', lastDays(7, addDays(today, -1)));
    const avg = sum(week) / 7;
    if (sum(week)) out.push(avg >= farm.milk_goal
      ? { key: 'goal', about: 'milk', tone: 'good', href: '/produce', text: 'You reached your milk goal of {n} L a day this week.', vars: { n: farm.milk_goal } }
      : { key: 'goal', about: 'milk', tone: 'plain', href: '/produce', text: '{n} L more a day reaches your milk goal.', vars: { n: Math.round((farm.milk_goal - avg) * 10) / 10 } });
  }
  const rank = { warn: 0, good: 1, plain: 2 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
}
