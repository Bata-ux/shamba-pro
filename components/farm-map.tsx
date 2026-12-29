'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CROPS, SPECIES } from '@/lib/options';
import { growth } from '@/lib/calc';
import { useT } from '@/lib/i18n';
import type { Data } from '@/lib/types';
import type { Day } from '@/lib/dates';

type Box = { x: number; y: number; w: number; h: number };

/** Squarified treemap: every plot gets ground in proportion to its real size. */
export function layout(sizes: number[], w: number, h: number): Box[] {
  const total = sizes.reduce((a, b) => a + b, 0);
  const areas = sizes.map((s) => (s / total) * w * h);
  const out: Box[] = [];
  let box: Box = { x: 0, y: 0, w, h };
  let i = 0;
  const worst = (row: number[], side: number) => {
    const s = row.reduce((a, b) => a + b, 0);
    return Math.max((side ** 2 * Math.max(...row)) / s ** 2, s ** 2 / (side ** 2 * Math.min(...row)));
  };
  while (i < areas.length) {
    const side = Math.min(box.w, box.h);
    const row = [areas[i++]];
    while (i < areas.length && worst([...row, areas[i]], side) <= worst(row, side)) row.push(areas[i++]);
    const depth = row.reduce((a, b) => a + b, 0) / side;
    let at = 0;
    for (const a of row) {
      const len = a / depth;
      out.push(box.w >= box.h ? { x: box.x, y: box.y + at, w: depth, h: len } : { x: box.x + at, y: box.y, w: len, h: depth });
      at += len;
    }
    box = box.w >= box.h ? { x: box.x + depth, y: box.y, w: box.w - depth, h: box.h } : { x: box.x, y: box.y + depth, w: box.w, h: box.h - depth };
  }
  return out;
}

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const randoms = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

function Ground({ id, look, leaf, ground, grown, angle }: { id: string; look: string; leaf: string; ground: string; grown: number; angle: number }) {
  const s = 0.35 + grown * 0.65;
  const g = { id, patternUnits: 'userSpaceOnUse' as const, patternTransform: `rotate(${angle})` };
  if (look === 'trees') return (
    <pattern {...g} width="26" height="26">
      <rect width="26" height="26" fill={ground} />
      {[[7, 7], [20, 20]].map(([x, y]) => (
        <g key={x}><circle cx={x + 2} cy={y + 3} r={6.8 * s} fill="#000" opacity=".22" /><circle cx={x} cy={y} r={6.8 * s} fill={leaf} /><circle cx={x - 1.6 * s} cy={y - 1.8 * s} r={3 * s} fill="#fff" opacity=".2" /></g>
      ))}
    </pattern>
  );
  if (look === 'low') return (
    <pattern {...g} width="12" height="11">
      <rect width="12" height="11" fill={ground} /><rect y="7.5" width="12" height="3.5" fill="#3b2a18" opacity=".32" />
      <circle cx="3" cy="4" r={2.9 * s} fill={leaf} /><circle cx="9" cy="4" r={2.5 * s} fill={leaf} opacity=".85" />
    </pattern>
  );
  if (look === 'bare') return (
    <pattern {...g} width="10" height="9"><rect width="10" height="9" fill="#8a5a3c" /><rect width="10" height="3" fill="#6f452c" /><rect y="3" width="10" height="1.4" fill="#a87351" /></pattern>
  );
  if (look === 'grass') return (
    <pattern {...g} width="38" height="38">
      <rect width="38" height="38" fill="#8fbf5a" /><circle cx="9" cy="10" r="9" fill="#a2cc6a" /><circle cx="29" cy="28" r="8" fill="#80b24f" />
      <path d="M22 9l1.5-4 1.5 4M6 30l1.5-4 1.5 4M32 14l1-3 1 3" stroke="#5e9440" strokeWidth="1.4" fill="none" />
    </pattern>
  );
  return (
    <pattern {...g} width="14" height="11">
      <rect width="14" height="11" fill={ground} /><rect y="8" width="14" height="3" fill="#3b2a18" opacity=".28" />
      <rect y={5 - 4 * s} width="14" height={7.4 * s} fill={leaf} /><path d={`M3 ${5 - 4 * s}v${7 * s}M10 ${5 - 4 * s}v${7 * s}`} stroke={ground} strokeWidth="1.2" opacity=".6" />
    </pattern>
  );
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
      const style = p.use === 'grazing' ? { look: 'grass', leaf: '', ground: '' } : crop ? CROPS[crop.crop] ?? CROPS.Other : { look: 'bare', leaf: '', ground: '' };
      const g = crop ? growth(crop, today) : null;
      const herd = p.use === 'grazing' ? d.animals.filter((a) => a.status === 'active' && a.place?.toLowerCase() === p.name.toLowerCase()) : [];
      const dots = herd.flatMap((a) => Array.from({ length: Math.min(a.count, 12) }, () => SPECIES[a.species].colour)).slice(0, 30)
        .map((colour) => ({ colour, x: x0 + 22 + r() * Math.max(0, x1 - x0 - 44), y: y0 + 18 + r() * Math.max(0, (y1 - y0) * 0.55 - 18), a: r() * 180 }));
      return { p, crop, g, style, pts, dots, w: x1 - x0, x0, y1, herd, angle: Math.round(r() * 50 - 25) };
    });
  }, [d.plots, d.crops, d.animals, size, today]);

  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`} style={{ background: 'var(--murram)' }}>
      <svg width={size.w} height={size.h} className="absolute inset-0 block" role={still ? 'img' : 'group'} aria-label={t('Map of the farm')}>
        <defs>{tiles.map((x) => <Ground key={x.p.id} id={`${uid}${x.p.id}`} grown={x.g ?? 0.9} angle={x.angle} {...x.style} />)}</defs>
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
                  <ellipse cx="2" cy="3" rx="6.5" ry="3.6" fill="#000" opacity=".25" /><ellipse rx="6.5" ry="3.6" fill={q.colour} stroke="#3a2a14" strokeWidth=".8" /><circle cx="7" r="2.3" fill={q.colour} stroke="#3a2a14" strokeWidth=".8" />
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
