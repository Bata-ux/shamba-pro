'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, CircleCheck, Lightbulb, Minus, TriangleAlert } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import type { Insight } from '@/lib/insight';
import { Spark } from './ui';

/** How a figure moved. The arrow says which way; the colour says whether that is good. */
export function Change({ value, good = 'up', than, onDark }: { value: number | null; good?: 'up' | 'down' | 'none'; than: string; onDark?: boolean }) {
  if (value === null) return null;
  const up = value > 0, Icon = value === 0 ? Minus : up ? ArrowUp : ArrowDown;
  const fine = value === 0 || good === 'none' ? null : up === (good === 'up');
  const look = onDark ? 'bg-white/15 text-white' : fine === null ? 'bg-soft text-ink' : fine ? 'bg-[color-mix(in_oklab,var(--series-1)_24%,var(--panel))] text-ink' : 'bg-claysoft text-clay';
  return <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px]"><span className={`num inline-flex items-center gap-0.5 rounded-full py-0.5 pr-2 pl-1.5 font-bold ${look}`}><Icon size={15} strokeWidth={2.6} />{Math.abs(value) > 999 ? '999+' : Math.abs(value)}%</span><span className="opacity-80">{than}</span></span>;
}

const LOOK = {
  plain: 'border border-line bg-panel', leaf: 'bg-leafsoft', sun: 'bg-sun !text-onsun', amber: 'bg-ambersoft',
  deep: 'bg-linear-to-br from-[#176043] to-[#0b3425] !text-[#f3f8ef]',
};
export function Stat({ label, value, children, look = 'plain', spark, className = '' }: { label: string; value: ReactNode; children?: ReactNode; look?: keyof typeof LOOK; spark?: number[]; className?: string }) {
  return (
    <div className={`lift relative flex min-h-36 min-w-0 flex-col overflow-hidden rounded-3xl p-4 sm:p-5 ${spark ? '!pb-14' : ''} ${LOOK[look]} ${className}`}>
      {spark && <Spark values={spark} />}
      <span className="text-[15px] font-semibold opacity-85">{label}</span>
      <span className="num font-display text-[22px] leading-tight font-bold sm:text-[29px]">{value}</span>
      {children && <span className="mt-auto block pt-2 text-[14px]">{children}</span>}
    </div>
  );
}
export const Stats = ({ children, className = 'lg:grid-cols-4' }: { children: ReactNode; className?: string }) => <div className={`grid grid-cols-2 gap-3 lg:gap-4 ${className}`}>{children}</div>;

/** A bar from nothing to full, with an optional mark such as the warning level. */
export function Meter({ value, mark, tone = 'good', label }: { value: number; mark?: number; tone?: 'good' | 'warn' | 'bad'; label: string }) {
  const c = { good: 'var(--series-1)', warn: 'var(--series-2)', bad: 'var(--clay)' }[tone];
  return (
    <span className="relative block h-2.5 rounded-full bg-soft" role="img" aria-label={label}>
      <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(1, Math.max(value > 0 ? 0.03 : 0, value)) * 100}%`, background: c }} />
      {mark !== undefined && mark < 1 && <span className="absolute -inset-y-1 w-0.5 rounded-full bg-ink" style={{ left: `${mark * 100}%` }} />}
    </span>
  );
}

/** Parts of a whole as one bar. The names and numbers are written underneath, so colour is never needed to read it. */
export function Parts({ parts, label }: { parts: { label: string; value: number }[]; label: string }) {
  const all = parts.reduce((a, p) => a + p.value, 0), some = parts.filter((p) => p.value > 0);
  if (!all) return null;
  const shade = ['var(--series-1)', 'color-mix(in oklab, var(--series-1) 62%, var(--panel))', 'color-mix(in oklab, var(--series-1) 34%, var(--panel))', 'var(--line)'];
  return (
    <div role="group" aria-label={label}>
      <div className="flex h-4 gap-0.5 overflow-hidden rounded-full">{some.map((p, i) => <span key={p.label} style={{ width: `${(p.value / all) * 100}%`, background: shade[i] }} />)}</div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[15px]">{some.map((p, i) => <li key={p.label} className="flex items-center gap-2"><span className="size-3 rounded-[3px]" style={{ background: shade[i] }} />{p.label} <b className="num">{p.value.toLocaleString('en-GB')}</b></li>)}</ul>
    </div>
  );
}

/** What the records say, in sentences a person can act on. */
export function Says({ list }: { list: Insight[] }) {
  const { t } = useT();
  const { money } = useFarm();
  if (!list.length) return null;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((x) => {
        const [Icon, c] = x.tone === 'warn' ? [TriangleAlert, 'bg-claysoft text-clay'] as const : x.tone === 'good' ? [CircleCheck, 'bg-leafsoft text-leaf'] as const : [Lightbulb, 'bg-ambersoft text-amber'] as const;
        const vars = Object.fromEntries(Object.entries(x.vars).map(([k, v]) => [k, k === 'category' ? t(String(v)) : k === 'money' ? money(Math.round(Number(v)), true) : typeof v === 'number' ? v.toLocaleString('en-GB') : v]));
        return (
          <li key={x.key}>
            <Link href={x.href} className="lift flex h-full items-start gap-3.5 rounded-3xl border border-line bg-panel p-4 transition hover:-translate-y-0.5">
              <span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${c}`}><Icon size={22} /></span>
              <span className="min-w-0 flex-1 self-center font-semibold break-words">{t(x.text, vars)}</span>
              <ChevronRight size={18} className="mt-3 shrink-0 text-mute" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
