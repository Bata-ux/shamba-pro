'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CROPS } from '@/lib/options';
import { growth } from '@/lib/calc';
import { useT } from '@/lib/i18n';
import type { Data } from '@/lib/types';
import type { Day } from '@/lib/dates';
import { layout, modelOf } from '@/lib/scene/layout';

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const randoms = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

/** A repeating aerial picture of the crop, made from the same plants as the 3D farm (scripts/tiles.ts). */
function Ground({ id, tile, back, angle }: { id: string; tile: string; back: string; angle: number }) {
  return <pattern id={id} patternUnits="userSpaceOnUse" width="190" height="190" patternTransform={`rotate(${angle})`}><rect width="191" height="191" fill={back} /><image href={`/farm/tiles/${tile}.webp`} width="191" height="191" preserveAspectRatio="none" /></pattern>;
}

export function FarmMap({ d, today, still, className = '' }: { d: Pick<Data, 'plots' | 'crops' | 'animals'>; today: Day; still?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const router = useRouter();
  const { t } = useT();
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, []);

  const tiles = useMemo(() => {
    if (!size.w || !d.plots.length) return [];
    const plots = [...d.plots].sort((a, b) => b.acres - a.acres || a.id.localeCompare(b.id));
    // Very small plots are drawn a little larger than life so they can still be tapped.
    const total = plots.reduce((a, p) => a + p.acres, 0) || 1;
    const boxes = layout(plots.map((p) => Math.max(p.acres, total * 0.04, 0.01)), size.w + 12, size.h + 12);
    return plots.map((p, i) => {
      const b = boxes[i];
      const r = randoms(hash(p.id));
      const j = () => (r() - 0.5) * 5;
      const [x0, y0, x1, y1] = [b.x + 1, b.y + 1, b.x + b.w - 13, b.y + b.h - 13];
      const pts = [[x0 + j(), y0 + j()], [x1 + j(), y0 + j()], [x1 + j(), y1 + j()], [x0 + j(), y1 + j()]];
      const crops = d.crops.filter((c) => c.plot_id === p.id && c.status === 'growing');
      const crop = crops[0];
      const style = p.use === 'grazing' ? { tile: 'grass', back: '#8aa846' } : crop ? { tile: `${(CROPS[crop.crop] ? crop.crop : 'Other').toLowerCase().replaceAll(' ', '-')}${(growth(crop, today) ?? 1) < 0.45 ? '-young' : ''}`, back: (CROPS[crop.crop] ?? CROPS.Other).ground } : { tile: 'bare', back: '#a45f3c' };
      const g = crop ? growth(crop, today) : null;
      const herd = p.use === 'grazing' ? d.animals.filter((a) => a.status === 'active' && a.place?.toLowerCase() === p.name.toLowerCase()) : [];
      const dots = herd.filter((a) => a.species !== 'other').flatMap((a) => Array.from({ length: Math.min(a.count, 12) }, () => ({ kind: modelOf({ species: a.species, breed: a.breed ?? undefined }), size: a.species === 'cattle' ? 36 : a.species === 'chicken' || a.species === 'rabbit' ? 15 : 24 }))).slice(0, 30)
        .map((k) => ({ ...k, x: x0 + 22 + r() * Math.max(0, x1 - x0 - 44), y: y0 + (y1 - y0) * (0.34 + r() * 0.3), a: r() * 180 }));
      return { p, crop, g, style, pts, dots, w: x1 - x0, x0, y1, herd, angle: Math.round(r() * 8 - 4) };
    });
  }, [d.plots, d.crops, d.animals, size, today]);

  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`} style={{ background: '#b9643f url(/farm/tiles/road.webp) 0 0 / 190px' }}>
      <svg width={size.w} height={size.h} className="absolute inset-0 block" role={still ? 'img' : 'group'} aria-label={t('Map of the farm')}>
        <defs>{tiles.map((x) => <Ground key={x.p.id} id={`${uid}${x.p.id}`} angle={x.angle} {...x.style} />)}</defs>
        {tiles.map((x) => {
          const pts = x.pts.map((q) => q.join()).join(' ');
          const title = x.p.use === 'grazing' ? t('Grazing') : x.crop ? t(x.crop.crop) : t('Bare ground');
          const go = () => router.push(x.crop ? `/crops/view?id=${x.crop.id}` : '/crops');
          const small = x.w < 118;
          // On a small plot the longest word sets the text size, so no name is cut off.
          const fit = Math.min(13, (x.w - 16) / (Math.max(...x.p.name.split(' ').map((q) => q.length)) * 0.57));
          const sub = x.g !== null ? (x.g >= 1 ? t('Ready') : `${Math.round(x.g * 100)}%`) : x.dots.length ? String(x.herd.reduce((n, a) => n + a.count, 0)) : '';
          const label = sub && !small ? `${title} · ${sub}` : title;
          const lw = Math.min(x.w - 16, Math.max(label.length, x.p.name.length) * 7.6 + 22);
          return (
            <g key={x.p.id} {...(!still && {
              role: 'link', tabIndex: 0, 'aria-label': `${x.p.name}: ${title} ${sub}`, onClick: go, className: 'cursor-pointer hover:brightness-110 focus-visible:brightness-110',
              onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') go(); },
            })}>
              <polygon points={pts} transform="translate(2 3)" fill="#000" opacity=".25" strokeLinejoin="round" stroke="#000" strokeWidth="7" />
              <polygon points={pts} fill={`url(#${uid}${x.p.id})`} stroke={`url(#${uid}${x.p.id})`} strokeWidth="7" strokeLinejoin="round" />
              {x.dots.map((q, i) => (
                <g key={i} transform={`translate(${q.x} ${q.y}) rotate(${q.a})`}>
                  <ellipse cx={2} cy={3} rx={q.size * 0.42} ry={q.size * 0.15} fill="#000" opacity=".3" /><image href={`/farm/tiles/a-${q.kind}.webp`} x={-q.size / 2} y={-q.size / 2} width={q.size} height={q.size} />
                </g>
              ))}
              {!still && x.w > 64 && (
                <foreignObject x={x.x0 + (small ? 2 : 8)} y={x.y1 - 54} width={Math.max(0, small ? x.w - 4 : lw)} height="50">
                  <div className="flex h-full items-end"><div className={`max-w-full rounded-lg bg-[#0e3b2b]/90 py-1 ${small ? 'px-1.5' : 'px-2'} leading-tight text-[#f3f8ef]`}>
                    <div className={small ? 'line-clamp-2 font-semibold' : 'truncate text-[14px] font-semibold'} style={small ? { fontSize: fit } : undefined}>{x.p.name}</div>{!small && <div className="truncate text-[13px] opacity-90">{label}</div>}</div>
                  </div>
                </foreignObject>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
