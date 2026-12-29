import { useSyncExternalStore } from 'react';

export type Look = 'system' | 'light' | 'dark';
const subs = new Set<() => void>();
const phoneIsDark = () => matchMedia('(prefers-color-scheme:dark)').matches;
const read = (): Look => { try { const x = localStorage.getItem('theme'); return x === 'light' || x === 'dark' ? x : 'system'; } catch { return 'system'; } };
export const setLook = (x: Look) => {
  try { localStorage.setItem('theme', x); } catch { /* storage refused */ }
  document.documentElement.dataset.theme = x === 'system' ? (phoneIsDark() ? 'dark' : 'light') : x;
  subs.forEach((f) => f());
};
const watch = (f: () => void) => {
  // On "same as phone", the app follows when the phone turns dark in the evening.
  const m = matchMedia('(prefers-color-scheme:dark)'), turn = () => { if (read() === 'system') setLook('system'); };
  subs.add(f); m.addEventListener('change', turn);
  return () => { subs.delete(f); m.removeEventListener('change', turn); };
};
export const useLook = () => useSyncExternalStore(watch, read, () => 'system' as Look);
export const useDark = () => useSyncExternalStore(watch, () => document.documentElement.dataset.theme === 'dark', () => false);
