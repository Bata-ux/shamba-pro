'use client';
import { useState } from 'react';
import { DISTRICTS, MAP } from '@/lib/districts';
import { useT } from '@/lib/i18n';

/** Districts shaded from light to dark by one figure. The same figures are listed beside it, so nothing depends on colour or a pointer. */
export function DistrictMap({ values, format, picked, onPick, label }: { values: Map<string, number>; format: (n: number) => string; picked?: string; onPick: (d?: string) => void; label: string }) {
  const { t } = useT();
  const [at, setAt] = useState<string | null>(null);
  const max = Math.max(...values.values(), 0) || 1;
  const step = (n: number) => Math.min(4, Math.max(1, Math.ceil((n / max) * 4)));
  const shade = (s: number) => `color-mix(in oklab, var(--series-1) ${[0, 32, 54, 77, 100][s]}%, var(--panel))`;
  const tip = DISTRICTS.find((d) => d[0] === at);
  return (
    <div>
      <div className="printmap relative mx-auto max-w-[540px]">
        <svg viewBox={`0 0 ${MAP.w} ${MAP.h}`} className="block w-full" role="group" aria-label={label}>
          {[...DISTRICTS].sort((a, b) => Number(a[0] === picked) - Number(b[0] === picked)).map(([name, , , path]) => {
            const v = values.get(name), on = name === picked;
            return <path key={name} d={path} fill={v === undefined ? 'var(--line)' : shade(step(v))} stroke={on ? 'var(--ink)' : 'var(--panel)'} strokeWidth={on ? 3.5 : 1.4} strokeLinejoin="round"
              className={v === undefined ? '' : 'cursor-pointer outline-none hover:brightness-110 focus-visible:brightness-125'} {...(v !== undefined && { role: 'button', tabIndex: 0, 'aria-pressed': on, 'aria-label': `${name}: ${format(v)}` })}
              onPointerEnter={() => setAt(name)} onPointerLeave={() => setAt(null)} onFocus={() => setAt(name)} onBlur={() => setAt(null)}
              onClick={() => v !== undefined && onPick(on ? undefined : name)} onKeyDown={(e) => { if (v !== undefined && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onPick(on ? undefined : name); } }} />;
          })}
        </svg>
        {tip && <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-xl bg-deep px-3 py-2 text-[14px] whitespace-nowrap text-ondeep ring-1 ring-white/15" style={{ left: `${Math.min(82, Math.max(18, (tip[1] / MAP.w) * 100))}%`, top: `${Math.max(12, (tip[2] / MAP.h) * 100 - 3)}%` }}><div className="font-semibold">{tip[0]}</div><div className="num opacity-85">{values.has(tip[0]) ? format(values.get(tip[0])!) : t('No farms here yet')}</div></div>}
      </div>
      <div className="mt-3 flex items-center justify-center gap-2 text-[14px] text-mute"><span>{t('Less')}</span>{[1, 2, 3, 4].map((s) => <span key={s} className="h-3 w-9 rounded-[3px]" style={{ background: shade(s) }} />)}<span>{t('More')}</span></div>
    </div>
  );
}
