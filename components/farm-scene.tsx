'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Box, Map as MapIcon, Minus, Plus } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { growth } from '@/lib/calc';
import { one, toScene } from '@/lib/scene/from-farm';
import type { World, ScenePlot, View } from '@/lib/scene/world';
import type { Animal, Crop, Data } from '@/lib/types';
import type { Day } from '@/lib/dates';
import { asset } from '@/lib/scene/asset';
import { FarmMap } from './farm-map';

type Farm = Pick<Data, 'plots' | 'crops' | 'animals'>;
type Scope = 'farm' | 'plot' | 'animal';

export const wants3d = () => {
  try { const s = localStorage.getItem('scene'); if (s) return s === 'on'; } catch { /* storage refused */ }
  return !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
};

/** Draws `plots` in 3D over `behind`, which stays in place wherever 3D is switched off or cannot run. */
function Scene({ plots, scope, headroom = 0, still, behind, label, children, places }: {
  plots: ScenePlot[]; scope: Scope; headroom?: number; still?: boolean; behind: ReactNode; label: string;
  children?: (w: World) => ReactNode; places?: { id: string; name: string; sub: string; g: number | null; href: string }[];
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef(new Map<string, HTMLAnchorElement>());
  const [world, setWorld] = useState<World | null>(null);
  const [off, setOff] = useState(false);
  const key = JSON.stringify(plots);

  useEffect(() => {
    if (!wants3d()) { setOff(true); return; }
    let w: World | undefined, gone = false;
    const ro = new ResizeObserver(() => w?.resize());
    const place = (at: Map<string, { x: number; y: number }>) => {
      if (!canvas.current) return;
      const taken: [number, number, number, number][] = [], box = canvas.current.getBoundingClientRect(), keep = canvas.current.parentElement!.querySelector('[data-keep]')?.getBoundingClientRect();
      if (keep) taken.push([keep.left - box.left, keep.top - box.top, keep.right - box.left, keep.bottom - box.top]);
      // Nearer names win where two would overlap.
      for (const [id, p] of [...at].sort((a, b) => b[1].y - a[1].y)) {
        const el = tags.current.get(id); if (!el) continue;
        const hw = el.offsetWidth / 2 + 3, x = Math.min(box.width - hw - 4, Math.max(hw + 4, p.x));
        // A crowded name rises on a longer stem before it gives up.
        const lift = [0, 26, 52, 78].find((up) => { const foot = p.y - 12 - up; return foot > 40 && p.y < box.height - 4 && taken.every(([a, b, c, e]) => x + hw < a || x - hw > c || foot < b || foot - 38 > e); });
        if (lift !== undefined) taken.push([x - hw, p.y - 12 - lift - 38, x + hw, p.y - 12 - lift]);
        el.style.setProperty('--stem', `${12 + (lift ?? 0)}px`); el.style.transform = `translate(${x}px, ${p.y}px) translate(-50%, -100%)`; el.dataset.hidden = lift === undefined ? 'yes' : '';
      }
    };
    import('@/lib/scene/world').then(({ World }) => {
      if (gone || !canvas.current) return;
      const now = new Date();
      w = new World(canvas.current, { plots: JSON.parse(key), hour: now.getHours() + now.getMinutes() / 60, scope, headroom, still, onLabels: place });
      ro.observe(canvas.current.parentElement!);
      return w.ready.then(() => { if (!gone) setWorld(w!); });
    }).catch(() => { if (!gone) { w?.dispose(); w = undefined; setOff(true); } });
    return () => { gone = true; ro.disconnect(); w?.dispose(); setWorld(null); };
  }, [key, scope, headroom, still]);

  return (
    <>
      <div className={`absolute inset-0 transition-opacity duration-700 ${world ? 'pointer-events-none invisible opacity-0' : ''}`} aria-hidden={!!world}>{behind}</div>
      {!off && <canvas key={key} ref={canvas} role="img" aria-label={label} className={`absolute inset-0 size-full touch-pan-y transition-opacity duration-700 ${still ? '' : 'cursor-grab active:cursor-grabbing'} ${world ? 'opacity-100' : 'pointer-events-none opacity-0'}`} />}
      {world && places?.map((p) => (
        <Link key={p.id} href={p.href} ref={(el) => { if (el) tags.current.set(p.id, el); else tags.current.delete(p.id); }}
          className="group absolute top-0 left-0 flex flex-col items-center transition-opacity duration-200 data-[hidden=yes]:opacity-0 data-[hidden=yes]:focus-visible:z-10 data-[hidden=yes]:focus-visible:opacity-100">
          <span className="glass flex items-center gap-2 rounded-full py-1.5 pr-3 pl-1.5 text-[14px] leading-none font-semibold whitespace-nowrap text-white group-hover:bg-black/60">
            <Ring g={p.g} /><span>{p.name}<span className="ml-1.5 hidden font-normal text-white/80 sm:inline">{p.sub}</span></span>
          </span>
          <span className="h-[var(--stem,12px)] w-px bg-white/70" />
        </Link>
      ))}
      {world && children?.(world)}
    </>
  );
}

function Ring({ g }: { g: number | null }) {
  const full = 2 * Math.PI * 7;
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" className="-rotate-90" aria-hidden>
      <circle cx="10" cy="10" r="7" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="3" />
      {g !== null && <circle cx="10" cy="10" r="7" fill="none" stroke={g >= 1 ? '#ffc928' : '#8fe06a'} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${full * Math.max(0.04, g)} ${full}`} />}
    </svg>
  );
}

export function FarmScene({ d, today, headroom, still, controls = 'bottom-4', foot = 0, className = '' }: { d: Farm; today: Day; headroom?: number; still?: boolean; controls?: string; foot?: number; className?: string }) {
  const { t } = useT();
  const [view, setView] = useState<View>('drone');
  const plots = useMemo(() => toScene(d, today), [d, today]);
  const places = still ? undefined : d.plots.map((p) => {
    const crop = d.crops.find((c) => c.plot_id === p.id && c.status === 'growing'), grazing = p.use === 'grazing', g = !grazing && crop ? growth(crop, today) : null;
    const herd = grazing ? plots.find((x) => x.id === p.id)!.herd.length : 0;
    return { id: p.id, name: p.name, g, href: !grazing && crop ? `/crops/view?id=${crop.id}` : '/crops', sub: grazing ? `${t('Grazing')}${herd ? ` · ${herd}` : ''}` : crop ? `${t(crop.crop)}${g === null ? '' : g >= 1 ? ` · ${t('Ready')}` : ` · ${Math.round(g * 100)}%`}` : t('Bare ground') };
  });
  const round = 'grid size-11 place-items-center rounded-full text-white hover:bg-white/15 disabled:opacity-40';
  return (
    <div className={`relative isolate overflow-hidden bg-deep ${className}`}>
      <Scene plots={plots} scope="farm" headroom={headroom} still={still} label={t('Map of the farm')} places={places} behind={<div className="size-full" style={{ paddingBottom: foot }}><FarmMap d={d} today={today} still={still} className="size-full" /></div>}>
        {still ? undefined : (w) => (
          <div data-keep className={`glass noprint absolute right-3 flex rounded-full p-1 sm:right-6 ${controls}`}>
            <button type="button" className={round} aria-label={t('Farther')} onClick={() => w.zoom(1 / 1.3)}><Minus size={20} /></button>
            <button type="button" className={round} aria-label={t('Closer')} onClick={() => w.zoom(1.3)}><Plus size={20} /></button>
            <button type="button" className="flex min-h-11 items-center gap-2 rounded-full px-3.5 text-[14px] font-semibold text-white hover:bg-white/15"
              onClick={() => { const v = view === 'drone' ? 'above' : 'drone'; setView(v); w.setView(v); }}>
              {view === 'drone' ? <><MapIcon size={18} />{t('From above')}</> : <><Box size={18} />{t('In 3D')}</>}
            </button>
          </div>
        )}
      </Scene>
    </div>
  );
}

/** One field, at the stage it has reached today. */
export function CropScene({ crop, d, today, className = '', children }: { crop: Crop; d: Farm; today: Day; className?: string; children?: ReactNode }) {
  const { t } = useT();
  const plot = d.plots.find((p) => p.id === crop.plot_id);
  const only = useMemo(() => ({ plots: plot ? [plot] : [], crops: [crop], animals: [] }), [plot, crop]);
  const plots = useMemo(() => toScene(only, today), [only, today]);
  if (!plot) return null;
  return (
    <div className={`relative isolate overflow-hidden bg-deep ${className}`}>
      <Scene plots={plots} scope="plot" label={t(crop.crop)} behind={<FarmMap d={only} today={today} still className="size-full" />} />
      {children}
    </div>
  );
}

export function AnimalScene({ animal, className = '', children }: { animal: Animal; className?: string; children?: ReactNode }) {
  const { t } = useT();
  const plots = useMemo<ScenePlot[]>(() => [{ id: 'here', acres: 1, kind: 'grass', grown: 0, herd: [one({ species: animal.species, breed: animal.breed })] }], [animal.species, animal.breed]);
  if (animal.species === 'other') return null;
  return (
    <div className={`relative isolate overflow-hidden bg-deep ${className}`}>
      <Scene plots={plots} scope="animal" label={t(animal.name)} behind={<div className="size-full" style={{ background: `url(${asset('tiles/grass.webp')})` }} />} />
      {children}
    </div>
  );
}
