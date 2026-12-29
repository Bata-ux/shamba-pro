'use client';
import type { MouseEvent } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { stockLevels, type Alert } from '@/lib/calc';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import type { Data } from '@/lib/types';
import { AnimalPic, CropPic, ItemPic } from './pics';

/** Each alert with a picture of what it is about. Urgent ones take the full width in red. */
/** from: another farm's records, whose alerts open on that farm. */
export function Attention({ alerts, from, onOpen }: { alerts: Alert[]; from?: Data; onOpen?: (href: string) => void }) {
  const here = useFarm(), { today } = here, d = from ?? here.d;
  const jump = (href: string) => (onOpen ? (e: MouseEvent) => { e.preventDefault(); onOpen(href); } : undefined);
  const { t, date, unit } = useT();
  const levels = stockLevels(d.moves);
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {alerts.map((a) => {
        const animal = d.animals.find((x) => x.id === a.of), crop = d.crops.find((x) => x.id === a.of), item = d.items.find((x) => x.id === a.of);
        const say = t(a.text, Object.fromEntries(Object.entries(a.vars).map(([k, v]) => [k, k === 'date' ? date(String(v)) : k === 'unit' ? unit(String(v), Number(a.vars.n)) : k === 'crop' ? t(String(v)) : v])));
        const pic = (size: number, on?: string) => (animal ? <AnimalPic animal={animal} size={size} className={on} /> : crop ? <CropPic crop={crop} today={today} size={size} /> : <ItemPic category={item?.category ?? ''} size={size} />);
        if (a.level === 'urgent') return (
          <li key={a.key} className="sm:col-span-2">
            <Link href={a.href} onClick={jump(a.href)} className="flex items-center gap-4 rounded-3xl bg-clay p-3 pr-5 text-bg transition hover:brightness-110">
              {pic(84, 'bg-white/90')}
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold opacity-85">{t('Urgent')}</span><span className="block font-display text-[21px] leading-tight font-bold sm:text-[24px]">{say}</span></span>
              <ChevronRight size={22} className="shrink-0" />
            </Link>
          </li>
        );
        const n = Number(a.vars.n), level = item ? levels.get(item.id) ?? 0 : 0, low = a.kind === 'low' && item?.reorder_at;
        const what = { low: item && t('{n} {unit} left', { n: level.toLocaleString('en-GB'), unit: unit(item.unit, level) }), end: t('Running down'), expires: t('Expires'), birth: t('Birth expected'), harvest: n <= 0 ? t('Ready to harvest') : t('Harvest') }[a.kind as string];
        return (
          <li key={a.key}>
            <Link href={a.href} onClick={jump(a.href)} aria-label={say} className="lift flex h-full items-center gap-3.5 rounded-3xl border border-line bg-panel p-3 pr-4 transition hover:-translate-y-0.5">
              {pic(68)}
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[18px] leading-tight font-bold break-words">{crop ? t(crop.crop) : a.vars.name}</span>
                <span className="mt-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[15px] text-mute"><span>{what}{crop && `, ${a.vars.plot}`}</span>
                  {!low && n > 0 && <span className="num rounded-full bg-ambersoft px-2.5 py-0.5 font-bold text-amber">{t('{n} days', { n })}</span>}</span>
                {low && <span className="mt-2 block h-2 overflow-hidden rounded-full bg-soft"><span className="block h-full rounded-full bg-[#e0a100]" style={{ width: `${Math.max(5, Math.min(100, (level / low) * 100))}%` }} /></span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
