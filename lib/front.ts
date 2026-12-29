import { useSyncExternalStore } from 'react';

/**
 * Whether the person has gone past the main page. Each new visit in a browser starts on it;
 * the installed app opens straight on the farm, unless they chose Exit.
 */
const KEY = 'inside';
const subs = new Set<() => void>();
let now: boolean | null = null;

const read = () => {
  if (now !== null) return now;
  let s: string | null = null;
  try { s = sessionStorage.getItem(KEY); } catch { /* storage refused */ }
  return (now = s ? s === 'yes' : matchMedia('(display-mode: standalone)').matches);
};
const set = (v: boolean) => {
  now = v;
  try { sessionStorage.setItem(KEY, v ? 'yes' : 'no'); } catch { /* storage refused */ }
  subs.forEach((f) => f());
};
export const enter = () => { if (!read()) set(true); };
export const leave = () => set(false);
export const useInside = () => useSyncExternalStore((f) => (subs.add(f), () => { subs.delete(f); }), read, () => false);
