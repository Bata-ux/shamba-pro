'use client';
import { Boxes, FlaskConical, Milk, Pill, SprayCan, Sprout, Wheat, Wrench, type LucideIcon } from 'lucide-react';
import { CROPS } from '@/lib/options';
import { growth } from '@/lib/calc';
import { asset } from '@/lib/scene/asset';
import { modelOf } from '@/lib/scene/layout';
import type { Animal, Crop } from '@/lib/types';
import type { Day } from '@/lib/dates';
import { EarTag } from './ui';

const box = 'grid shrink-0 place-items-center overflow-hidden rounded-2xl';

export const portrait = (a: Pick<Animal, 'species' | 'breed'>) => asset(`animals/${modelOf({ species: a.species, breed: a.breed ?? undefined })}.webp`);
/** How tall each photograph stands beside the others, in percent. */
const TALL: Record<string, number> = { ankole: 100, cattle: 80, goat: 74, boer: 88, sheep: 76, chicken: 66, turkey: 74, rabbit: 44 };
/** The farm's animals side by side, one of each kind, standing on the same ground. */
export function Livestock({ kinds }: { kinds: { animal: Animal; label: string; count: number }[] }) {
  return (
    <span className="mt-auto flex items-end gap-2 sm:gap-3">
      {kinds.map(({ animal, label, count }) => (
        <span key={animal.species} className="min-w-0 text-center" style={{ flex: animal.species === 'cattle' ? 1.75 : 1 }}>
          <span className="relative flex h-32 items-end justify-center sm:h-36">
            <span className="absolute inset-x-[8%] -bottom-1 h-3 rounded-[50%] bg-[#0b3425]/45 blur-[5px]" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={portrait(animal)} alt="" className="relative max-w-full object-contain object-bottom" style={{ height: `${TALL[modelOf({ species: animal.species, breed: animal.breed ?? undefined })]}%` }} />
          </span>
          <span className="mt-2.5 block text-[15px] leading-tight"><b className="num block font-display text-[21px] leading-tight">{count.toLocaleString('en-GB')}</b><span className="opacity-85">{label}</span></span>
        </span>
      ))}
    </span>
  );
}
export const cropTile = (crop: Crop, today: Day) =>
  asset(`tiles/${(CROPS[crop.crop] ? crop.crop : 'Other').toLowerCase().replaceAll(' ', '-')}${(growth(crop, today) ?? 1) < 0.45 ? '-young' : ''}.webp`);

export function AnimalPic({ animal, size = 56, className = 'bg-leafsoft' }: { animal: Animal; size?: number; className?: string }) {
  return (
    <span className={`${box} ${className}`} style={{ width: size, height: size }}>
      {animal.species === 'other' ? <EarTag animal={animal} size={size * 0.62} />
        // eslint-disable-next-line @next/next/no-img-element
        : <img src={portrait(animal)} alt="" width={size} height={size} loading="lazy" className="size-[88%] object-contain" />}
    </span>
  );
}
export function CropPic({ crop, today, size = 56 }: { crop: Crop; today: Day; size?: number }) {
  return <span className={box} style={{ width: size, height: size, background: `url(${cropTile(crop, today)}) center / 150px` }} />;
}
const ICONS: Record<string, LucideIcon> = { Feed: Wheat, Medicine: Pill, Seed: Sprout, Fertiliser: FlaskConical, Chemical: SprayCan, Equipment: Wrench, Produce: Milk };
export function ItemPic({ category, size = 56 }: { category: string; size?: number }) {
  const Icon = ICONS[category] ?? Boxes;
  return <span className={`${box} bg-ambersoft text-amber`} style={{ width: size, height: size }}><Icon size={size * 0.46} strokeWidth={1.9} /></span>;
}
/** How far along, as a ring. */
export function Ring({ value, size = 64, width = 7, children }: { value: number; size?: number; width?: number; children?: React.ReactNode }) {
  const r = (size - width) / 2, full = 2 * Math.PI * r;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity=".2" strokeWidth={width} />
        {value > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={value >= 1 ? '#ffc928' : '#8fe06a'} strokeWidth={width} strokeLinecap="round" strokeDasharray={`${full * Math.min(1, value)} ${full}`} />}
      </svg>
      {children}
    </span>
  );
}
