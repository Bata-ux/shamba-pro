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
