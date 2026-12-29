/** Calendar days are kept as local 'YYYY-MM-DD' strings so they never shift with the time zone. */
export type Day = string;

const pad = (n: number) => String(n).padStart(2, '0');
export const toDay = (d: Date): Day => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = (): Day => toDay(new Date());
export const parseDay = (d: Day): Date => {
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(y, m - 1, dd, 12);
};
export const addDays = (d: Day, n: number): Day => {
  const x = parseDay(d);
  x.setDate(x.getDate() + n);
  return toDay(x);
};
/** Adds months, holding to the last day of a shorter month (31 Jan + 1 = 28 Feb). */
export const addMonths = (d: Day, n: number): Day => {
  const x = parseDay(d);
  const day = x.getDate();
  x.setDate(1);
  x.setMonth(x.getMonth() + n);
  x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()));
  return toDay(x);
};
/** Whole days from a to b. */
export const daysBetween = (a: Day, b: Day): number =>
  Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86400000);
export const lastDays = (n: number, end = today()): Day[] =>
  Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));
export const monthOf = (d: Day) => d.slice(0, 7);
export const lastMonths = (n: number, end = today()): string[] =>
  Array.from({ length: n }, (_, i) => monthOf(addMonths(end.slice(0, 8) + '01', i - n + 1)));
