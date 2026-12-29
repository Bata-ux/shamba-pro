import { moneyByMonth, producePerDay, sum } from './calc';
import { addDays, daysBetween, lastMonths, monthOf, type Day } from './dates';
import { DISTRICTS } from './districts';
import { daysIn, herd, pct } from './insight';
import { SPECIES } from './options';
import type { Data, Farm, Species } from './types';

/**
 * What one farm shares with a programme: totals only. No buyers, contacts, notes or single records,
 * and each part marked optional is left out unless the farmer ticks it.
 */
export type Shared = {
  id: string; farm: string; made_on: Day; currency: string;
  district?: string; group?: string; lead?: 'woman' | 'man'; youth?: boolean; household?: number;
  last_record?: Day; acres: number;
  animals?: { by: Partial<Record<Species, number>>; total: number; vaccinated: number; given: number };
  /** Litres a month and money a month, oldest first, for the twelve months ending with `months.at(-1)`. */
  months: string[]; milk?: number[]; milking?: number;
  money?: { income: number[]; expense: number[] };
};
export type ShareChoice = Pick<Shared, 'district' | 'group' | 'lead' | 'youth' | 'household'> & { animals: boolean; milk: boolean; money: boolean };

export function summarise(id: string, farm: Farm, d: Data, today: Day, c: ShareChoice): Shared {
  const months = lastMonths(12, today);
  const h = herd(d, today);
  const by: Partial<Record<Species, number>> = {};
  for (const a of h.active) by[a.species] = (by[a.species] ?? 0) + a.count;
  const money = moneyByMonth(d.money, months);
  const dates = [...d.produce, ...d.money, ...d.health, ...d.moves, ...d.fieldlog].map((r) => r.date).filter((x) => x <= today);
  return {
    id, farm: farm.name, made_on: today, currency: farm.currency, months, acres: Math.round(sum(d.plots.map((p) => p.acres)) * 100) / 100,
    ...(c.district && { district: c.district }), ...(c.group && { group: c.group }), ...(c.lead && { lead: c.lead }), ...(c.youth && { youth: true }), ...(c.household && { household: c.household }),
    ...(dates.length && { last_record: dates.reduce((a, b) => (a > b ? a : b)) }),
    ...(c.animals && { animals: { by, total: h.total, vaccinated: h.covered, given: h.given } }),
    ...(c.milk && { milking: h.milking, milk: byMonth(d, months, today) }),
    ...(c.money && { money: { income: money.map((m) => m.income), expense: money.map((m) => m.expense) } }),
  };
}
function byMonth(d: Data, months: string[], today: Day) {
  const days = daysIn(`${months[0]}-01`, today), per = producePerDay(d.animals, d.produce, 'milk', days);
  const m = new Map<string, number>();
  days.forEach((x, i) => m.set(monthOf(x), (m.get(monthOf(x)) ?? 0) + per[i]));
  return months.map((x) => Math.round(m.get(x) ?? 0));
}

export const shareFile = (s: Shared) => JSON.stringify({ app: 'shamba-pro', kind: 'summary', version: 1, summary: s });

const isDay = (x: unknown) => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x);
const isNum = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const text = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 80) : undefined);
/** Files come from other people, so only what is expected is taken from them, and only if it makes sense. */
export function readShared(raw: string): Shared {
  const no = () => new Error('not a summary');
  let f; try { f = JSON.parse(raw); } catch { throw no(); }
  const s = f?.app === 'shamba-pro' && f.kind === 'summary' && f.version === 1 ? f.summary : null;
  const nums = (x: unknown, n: number) => Array.isArray(x) && x.length === n && x.every(isNum);
  if (!s || !text(s.id) || !text(s.farm) || !isDay(s.made_on) || !Array.isArray(s.months) || s.months.length !== 12 || !s.months.every((m: unknown) => typeof m === 'string' && /^\d{4}-\d\d$/.test(m)) || !/^[A-Z]{3}$/.test(s.currency)) throw no();
  const out: Shared = { id: text(s.id)!, farm: text(s.farm)!, made_on: s.made_on, currency: s.currency, months: s.months, acres: isNum(s.acres) ? s.acres : 0 };
  out.district = text(s.district); out.group = text(s.group);
  if (s.lead === 'woman' || s.lead === 'man') out.lead = s.lead;
  if (s.youth === true) out.youth = true;
  if (isNum(s.household)) out.household = Math.round(s.household);
  if (isDay(s.last_record)) out.last_record = s.last_record;
  if (s.animals && isNum(s.animals.total) && isNum(s.animals.vaccinated) && isNum(s.animals.given)) {
    const by: Shared['animals'] = { by: {}, total: s.animals.total, vaccinated: Math.min(s.animals.total, s.animals.vaccinated), given: s.animals.given };
    for (const k of Object.keys(SPECIES) as Species[]) if (isNum(s.animals.by?.[k])) by.by[k] = s.animals.by[k];
    out.animals = by;
  }
  if (nums(s.milk, 12)) { out.milk = s.milk; out.milking = isNum(s.milking) ? s.milking : 0; }
  if (nums(s.money?.income, 12) && nums(s.money?.expense, 12)) out.money = { income: s.money.income, expense: s.money.expense };
  return out;
}

export type Flag = 'quiet' | 'milk' | 'vaccine' | 'loss';
export const FLAGS: Record<Flag, string> = { quiet: 'Nothing new for 3 weeks', milk: 'Milk is falling', vaccine: 'Under half vaccinated', loss: 'Spending more than it earns' };

/** Figures for one farm, on whole months only: the month a summary was made in is cut short, so it is left out. */
export function look(s: Shared, today: Day) {
  const milk = s.milk?.[10] ?? 0, milkBefore = s.milk?.[9] ?? 0;
  const income = sum(s.money?.income.slice(8, 11) ?? []) / 3, expense = sum(s.money?.expense.slice(8, 11) ?? []) / 3;
  const cover = s.animals?.total ? s.animals.vaccinated / s.animals.total : null;
  const change = pct(milk, milkBefore);
  const flags: Flag[] = [];
  if (!s.last_record || daysBetween(s.last_record, today) > 21) flags.push('quiet');
  if (change !== null && change <= -20) flags.push('milk');
  if (cover !== null && cover < 0.5) flags.push('vaccine');
  if (s.money && income + expense > 0 && expense > income) flags.push('loss');
  return { s, milk, milkBefore, change, income, expense, kept: income - expense, cover, flags };
}
export type Look = ReturnType<typeof look>;

/** Money in different currencies is never added together: the one most farms use is reported. */
export function mainCurrency(all: Look[]) {
  const n = new Map<string, number>();
  for (const x of all) if (x.s.money) n.set(x.s.currency, (n.get(x.s.currency) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'UGX';
}

/** Everything a programme reports on, from whatever each farm chose to share. */
export function overall(all: Look[], today: Day) {
  // A summary covers twelve months, the last one unfinished: eleven whole ones.
  const months = lastMonths(12, today).slice(0, 11);
  const at = (s: Shared, xs: number[] | undefined, m: string) => { const i = s.months.indexOf(m); return xs && i >= 0 && i < 11 ? xs[i] : 0; };
  const series = (get: (s: Shared) => number[] | undefined) => months.map((m) => sum(all.map((x) => at(x.s, get(x.s), m))));
  const withAnimals = all.filter((x) => x.s.animals), currency = mainCurrency(all), withMoney = all.filter((x) => x.s.money && x.s.currency === currency), told = all.filter((x) => x.s.lead);
  const milk = series((s) => s.milk);
  // Only farms that have sent both months, so a late summary does not look like lost milk.
  const both = all.filter((x) => x.s.milk && x.s.months[10] === months[10]);
  return {
    months, milk, currency, farms: all.length, upToDate: both.length, milkFarms: all.filter((x) => x.s.milk).length, people: sum(all.map((x) => x.s.household ?? 0)),
    animals: sum(withAnimals.map((x) => x.s.animals!.total)), given: sum(withAnimals.map((x) => x.s.animals!.given)),
    cover: withAnimals.length ? sum(withAnimals.map((x) => x.s.animals!.vaccinated)) / Math.max(1, sum(withAnimals.map((x) => x.s.animals!.total))) : null,
    milkChange: pct(sum(both.map((x) => x.milk)), sum(both.map((x) => x.milkBefore))),
    income: withMoney.length ? sum(withMoney.map((x) => x.income)) / withMoney.length : null, kept: withMoney.length ? sum(withMoney.map((x) => x.kept)) / withMoney.length : null, sharesMoney: withMoney.length,
    women: told.length ? told.filter((x) => x.s.lead === 'woman').length / told.length : null, youth: all.filter((x) => x.s.youth).length,
    flagged: all.filter((x) => x.flags.length).length,
  };
}

const KNOWN = new Map(DISTRICTS.map((d) => [d[0].toLowerCase(), d[0]]));
/** The district on the map that a place names, if any. */
export const districtOf = (place?: string) => {
  const p = (place ?? '').toLowerCase().trim();
  return KNOWN.get(p) ?? KNOWN.get(p.replace(/ district$/, '')) ?? p.split(/[,/]| - /).map((x) => KNOWN.get(x.trim())).find(Boolean);
};

/** Invented farms, to show what a programme sees. No name, figure or group here is real. */
export function sampleFarms(today: Day): Shared[] {
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
  const between = (a: number, b: number) => a + rnd() * (b - a);
  const places: [string, number][] = [['Mbarara', 8], ['Masaka', 6], ['Mukono', 5], ['Luweero', 7], ['Mityana', 4], ['Lira', 5], ['Gulu', 4], ['Soroti', 4], ['Mbale', 5], ['Kabarole', 4], ['Hoima', 3], ['Kabale', 3], ['Isingiro', 2]];
  const first = ['Hilltop', 'Riverside', 'Mango Tree', 'Two Springs', 'Morning Star', 'Green Valley', 'Red Soil', 'Papyrus', 'Fig Tree', 'Long Grass', 'Sunrise', 'Stone Bridge', 'Quiet Hill', 'Crane', 'Lakeside'];
  const last = ['Farm', 'Dairy', 'Homestead', 'Gardens'];
  const months = lastMonths(12, today);
  const used = new Set<string>();
  const farms: Shared[] = [];
  for (const [district, n] of places) for (let i = 0; i < n; i++) {
    let farm; do farm = `${pick(first)} ${pick(last)}`; while (used.has(farm)); used.add(farm);
    const cows = Math.round(between(1, 6)), goats = rnd() < 0.6 ? Math.round(between(2, 14)) : 0, hens = rnd() < 0.5 ? Math.round(between(10, 90)) : 0, turkeys = rnd() < 0.2 ? Math.round(between(3, 12)) : 0;
    const total = cows + goats + hens + turkeys, milking = Math.max(1, Math.round(cows * 0.6));
    const each = between(130, 330), climb = between(-0.005, 0.045), falls = rnd() < 0.12, keeps = rnd() < 0.11 ? between(1.05, 1.3) : between(0.4, 0.8);
    const milk = months.map((_, k) => Math.round(milking * each * (1 + climb * k) * between(0.94, 1.06) * (falls && k >= 10 ? 0.68 : 1)));
    const income = milk.map((l) => Math.round((l * 1300 * 0.85 + goats * between(3000, 9000) + hens * between(4000, 7500)) / 1000) * 1000);
    farms.push({
      id: `sample-${farms.length + 1}`, farm, district, group: `${district} group ${1 + Math.floor(i / 4)}`, made_on: today, currency: 'UGX', months,
      lead: rnd() < 0.62 ? 'woman' : 'man', youth: rnd() < 0.3 || undefined, household: Math.round(between(3, 9)), acres: Math.round(between(1, 9) * 4) / 4,
      last_record: addDays(today, -(rnd() < 0.1 ? Math.round(between(24, 60)) : Math.round(between(0, 9)))),
      animals: { by: { cattle: cows, ...(goats && { goat: goats }), ...(hens && { chicken: hens }), ...(turkeys && { turkey: turkeys }) }, total, vaccinated: Math.round(total * (rnd() < 0.18 ? between(0.1, 0.45) : between(0.7, 1))), given: rnd() < 0.45 ? Math.round(between(1, 4)) : 0 },
      milk, milking, money: { income, expense: income.map((x) => Math.round((x * keeps * between(0.9, 1.1)) / 1000) * 1000) },
    });
  }
  return farms;
}
