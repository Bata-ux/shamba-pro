'use client';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, TABLES } from './db';
import { today as now, type Day } from './dates';
import { SPECIES } from './options';
import type { Data, Farm, TableName } from './types';

type Value = { ready: boolean; farm: Farm | null; demo: boolean; linked: string | null; today: Day; money: (n: number, compact?: boolean) => string } & { d: Data };
const Ctx = createContext<Value | null>(null);

const useTable = (t: TableName) =>
  useLiveQuery(() => db.table(t).filter((r) => !r.deleted).toArray(), [t]) as object[] | undefined;

export const formatMoney = (currency: string, n: number, compact = false) => {
  const whole = ['UGX', 'TZS', 'RWF'].includes(currency);
  const abs = Math.abs(n);
  const s = compact && abs >= 1e6 ? `${(abs / 1e6).toLocaleString('en-GB', { maximumFractionDigits: abs >= 1e8 ? 0 : abs >= 1e7 ? 1 : 2 })}M`
    : compact && abs >= 1e5 ? `${Math.round(abs / 1e3)}K`
    : abs.toLocaleString('en-GB', { maximumFractionDigits: whole ? 0 : 2 });
  return `${n < 0 ? '−' : ''}${currency} ${s}`;
};

export function FarmProvider({ children }: { children: ReactNode }) {
  // TABLES never changes, so the hooks always run in the same order.
  const tables = TABLES.map((t) => useTable(t)); // eslint-disable-line react-hooks/rules-of-hooks
  const kv = useLiveQuery(async () => ({
    demo: Boolean((await db.kv.get('demo'))?.v), linked: ((await db.kv.get('farmId'))?.v as string) ?? null,
  }));
  const [today, setToday] = useState<Day>('2000-01-01');
  useEffect(() => {
    const tick = () => setToday(now());
    tick();
    const i = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', tick); };
  }, []);
  const value = useMemo(() => {
    const d = Object.fromEntries(TABLES.map((t, i) => [t, tables[i] ?? []])) as unknown as Data & { farm: Farm[] };
    // Older records can name a kind this version no longer lists.
    d.animals = d.animals.map((a) => (SPECIES[a.species] ? a : { ...a, species: 'other' }));
    const farm = d.farm[0] ?? null;
    return {
      ready: tables.every(Boolean) && !!kv && today !== '2000-01-01', farm, d, today,
      demo: kv?.demo ?? false, linked: kv?.linked ?? null,
      money: (n: number, compact?: boolean) => formatMoney(farm?.currency ?? 'UGX', n, compact),
    };
  }, [...tables, kv, today]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useFarm = () => useContext(Ctx)!;
