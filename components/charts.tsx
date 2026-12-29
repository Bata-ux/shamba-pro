'use client';
import { useEffect, useRef, useState } from 'react';
import { useT } from '@/lib/i18n';

const nice = (max: number) => {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 1.5, 2, 3, 4, 5, 8, 10].map((m) => m * p).find((x) => x >= max)!;
};
const short = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${+(n / 1e3).toFixed(1)}K` : n.toLocaleString('en-GB'));
const bar = (x: number, y: number, w: number, h: number) => {
  const r = Math.min(4, w / 2, h);
  return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`;
};

export type Series = { name: string; values: number[] };
/** Columns for one or two series, with a tooltip, arrow keys and a table of the same numbers. */
export function Columns({ labels, series, format, title, height = 200, goal }: { labels: string[]; series: Series[]; format: (n: number) => string; title: string; height?: number; goal?: { value: number; label: string } }) {
  const { t } = useT();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  const max = nice(Math.max(...series.flatMap((s) => s.values), (goal?.value ?? 0) * 1.08));
  const left = 46, top = 10, bottom = 26;
  const H = height - top - bottom;
  const band = Math.max(0, (w - left) / labels.length);
  const k = series.length;
  const bw = Math.min(24, Math.max(2, (band * 0.72 - (k - 1) * 2) / k));
  const y = (v: number) => top + H - (v / max) * H;
  const every = Math.ceil(labels.length / Math.max(1, Math.floor((w - left) / (Math.max(...labels.map((l) => l.length)) * 7.5 + 12))));
  return (
    <div>
      {k > 1 && (
        <ul className="mb-2 flex flex-wrap gap-4 text-[15px]">
          {series.map((s, i) => <li key={s.name} className="flex items-center gap-2"><span className="size-3 rounded-[3px]" style={{ background: `var(--series-${i + 1})` }} />{s.name}</li>)}
        </ul>
      )}
      <div ref={box} className="relative" style={{ height }}>
        <svg width={w} height={height} viewBox={`0 0 ${w || 1} ${height}`} role="img" aria-label={title} tabIndex={0} className="block max-w-full rounded-lg"
          onPointerMove={(e) => { const i = Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - left) / band); setAt(i >= 0 && i < labels.length ? i : null); }}
          onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(e) => {
            const s = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (s) { e.preventDefault(); setAt((a) => Math.min(labels.length - 1, Math.max(0, (a ?? (s > 0 ? -1 : labels.length)) + s))); }
          }}>
          {[0, 0.5, 1].map((f) => (
            <g key={f}><line x1={left} x2={w} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" /><text x={left - 8} y={y(max * f) + 4} textAnchor="end" fontSize="13" fill="var(--mute)">{short(max * f)}</text></g>
          ))}
          {at !== null && <rect x={left + at * band} y={top} width={band} height={H} fill="var(--soft)" />}
          {w > 0 && labels.map((l, i) => (
            <g key={i}>
              {series.map((s, j) => s.values[i] > 0 && <path key={j} d={bar(left + i * band + (band - (bw * k + 2 * (k - 1))) / 2 + j * (bw + 2), y(s.values[i]), bw, y(0) - y(s.values[i]))} fill={`var(--series-${j + 1})`} />)}
              {(labels.length - 1 - i) % every === 0 && <text x={left + (i + 0.5) * band} y={height - 6} textAnchor={i === labels.length - 1 && band < 40 ? 'end' : 'middle'} dx={i === labels.length - 1 && band < 40 ? band / 2 : 0} fontSize="13" fill="var(--mute)">{l}</text>}
            </g>
          ))}
          {goal && w > 0 && <g><line x1={left} x2={w} y1={y(goal.value)} y2={y(goal.value)} stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="5 4" />
            <text x={left + 4} y={y(goal.value) + (goal.value / max > 0.9 ? 16 : -6)} fontSize="13" fontWeight="600" fill="var(--ink)" stroke="var(--panel)" strokeWidth="4" paintOrder="stroke">{goal.label}</text></g>}
        </svg>
        {at !== null && (
          <div className="pointer-events-none absolute top-0 z-10 rounded-xl bg-deep px-3 py-2 text-[14px] whitespace-nowrap text-ondeep ring-1 ring-white/15"
            style={{ left: Math.min(Math.max(left + (at + 0.5) * band, 80), w - 80), transform: 'translateX(-50%)' }}>
            <div className="opacity-80">{labels[at]}</div>
            {series.map((s) => <div key={s.name} className="num font-semibold">{k > 1 && `${s.name}: `}{format(s.values[at])}</div>)}
          </div>
        )}
      </div>
      <details className="noprint mt-2">
        <summary className="w-fit text-[15px] text-mute underline underline-offset-4">{t('Show the numbers')}</summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-xl border border-line">
          <table className="num w-full text-left text-[15px]">
            <thead className="bg-soft"><tr><th className="px-3 py-2">{t('Date')}</th>{series.map((s) => <th key={s.name} className="px-3 py-2 text-right">{s.name}</th>)}</tr></thead>
            <tbody>{labels.map((l, i) => <tr key={i} className="border-t border-line"><td className="px-3 py-1.5">{l}</td>{series.map((s) => <td key={s.name} className="px-3 py-1.5 text-right">{format(s.values[i])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export function Shares({ rows, format }: { rows: { label: string; value: number }[]; format: (n: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex justify-between gap-4"><span>{r.label}</span><span className="num font-semibold">{format(r.value)}</span></div>
          <div className="mt-1 h-2 rounded-r-[4px] bg-soft"><div className="h-2 rounded-r-[4px]" style={{ width: `${(r.value / max) * 100}%`, background: 'var(--series-1)' }} /></div>
        </li>
      ))}
    </ul>
  );
}
