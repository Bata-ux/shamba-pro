'use client';
import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronRight, X } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { SPECIES } from '@/lib/options';
import type { Animal } from '@/lib/types';

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

const LOOK = {
  main: 'bg-deep text-ondeep hover:bg-deep2 dark:bg-leaf dark:text-bg dark:hover:brightness-110',
  sun: 'bg-sun text-onsun hover:brightness-105',
  plain: 'border-[1.5px] border-line bg-panel hover:bg-soft',
  quiet: 'hover:bg-soft',
  danger: 'bg-claysoft text-clay hover:brightness-95',
};
type Look = keyof typeof LOOK;
const btn = (look: Look, small?: boolean) =>
  cx('inline-flex items-center justify-center gap-2 rounded-full font-semibold transition active:scale-[.97] disabled:opacity-50', small ? 'min-h-10 px-4 text-[15px]' : 'min-h-12 px-5', LOOK[look]);

export function Button({ look = 'main', small, className, ...p }: ComponentProps<'button'> & { look?: Look; small?: boolean }) {
  return <button type="button" className={cx(btn(look, small), className)} {...p} />;
}
export function ButtonLink({ look = 'main', small, className, ...p }: ComponentProps<typeof Link> & { look?: Look; small?: boolean }) {
  return <Link className={cx(btn(look, small), className)} {...p} />;
}

export function Page({ title, sub, back, actions, stage, children }: { title: ReactNode; sub?: ReactNode; back?: string; actions?: ReactNode; stage?: ReactNode; children: ReactNode }) {
  const { t } = useT();
  return (
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-10 sm:px-8 sm:pt-9">
      {back && (
        <Link href={back} className="noprint -ml-1 mb-3 inline-flex min-h-10 items-center gap-1.5 rounded-full pr-3 font-semibold text-mute hover:text-ink">
          <ArrowLeft size={18} /> {t('Back')}
        </Link>
      )}
      {stage && <div className="noprint mb-7">{stage}</div>}
      <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="text-[34px] font-bold tracking-tight sm:text-[42px]">{title}</h1>
          {sub && <p className="mt-1.5 text-mute">{sub}</p>}
        </div>
        {actions && <div className="noprint flex flex-wrap gap-2">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function Section({ title, action, children, className }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('min-w-0', className)}>
      <div className="mb-3 flex min-h-10 items-center justify-between gap-3">
        <h2 className="text-[22px] font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export const List = ({ children, className }: { children: ReactNode; className?: string }) => (
  <ul className={cx('divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel lift', className)}>{children}</ul>
);
export function Row({ href, onClick, lead, title, sub, end, endSub }: {
  href?: string; onClick?: () => void; lead?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode; endSub?: ReactNode;
}) {
  const inner = (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{title}</span>
        {sub && <span className="block text-[15px] text-mute break-words">{sub}</span>}
      </span>
      {(end || endSub) && (
        <span className="shrink-0 text-right">
          <span className="num block font-semibold">{end}</span>
          {endSub && <span className="block text-[14px] text-mute">{endSub}</span>}
        </span>
      )}
      {href && <ChevronRight size={18} className="shrink-0 text-mute" />}
    </>
  );
  const c = 'flex w-full min-h-16 items-center gap-3.5 px-4 py-3 text-left';
  return (
    <li>
      {href ? <Link href={href} className={cx(c, 'hover:bg-soft')}>{inner}</Link>
        : onClick ? <button type="button" onClick={onClick} className={cx(c, 'hover:bg-soft')}>{inner}</button>
        : <div className={c}>{inner}</div>}
    </li>
  );
}

export function Pill({ tone = 'plain', children }: { tone?: 'plain' | 'good' | 'warn' | 'bad'; children: ReactNode }) {
  const c = { plain: 'bg-soft text-ink', good: 'bg-leafsoft text-ink', warn: 'bg-ambersoft text-amber', bad: 'bg-claysoft text-clay' }[tone];
  return <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[14px] font-semibold', c)}>{children}</span>;
}

export function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-soft px-6 py-10 text-center">
      <h3 className="text-xl font-bold">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-mute">{text}</p>
      {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

/** The recent days as a small line, for the shape only: the numbers are beside it. */
function Spark({ values }: { values: number[] }) {
  const lo = Math.min(...values), hi = Math.max(...values), at = values.map((v, i) => `${((i / (values.length - 1)) * 100).toFixed(1)},${(28 - ((v - lo) / (hi - lo || 1)) * 24).toFixed(1)}`);
  if (hi === lo) return null;
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-9 w-full text-leaf" aria-hidden>
      <polygon points={`0,32 ${at.join(' ')} 100,32`} fill="currentColor" opacity=".1" /><polyline points={at.join(' ')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity=".55" />
    </svg>
  );
}
export function Figure({ label, value, note, tone, spark }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'bad'; spark?: number[] }) {
  return (
    <div className={cx('relative min-w-0', spark && '!pb-11')}>
      {spark && <dd className="contents"><Spark values={spark} /></dd>}
      <dt className="text-[15px] text-mute">{label}</dt>
      <dd className={cx('num font-display text-[26px] leading-tight font-bold sm:text-[30px]', tone === 'bad' && 'text-clay')}>{value}</dd>
      {note && <dd className="mt-0.5 text-[14px] text-mute">{note}</dd>}
    </div>
  );
}

export function Choice<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-soft p-1">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)}
          className={cx('min-h-10 shrink-0 rounded-full px-4 text-[15px] font-semibold', o.id === value ? 'bg-deep text-ondeep dark:bg-leaf dark:text-bg' : 'text-mute hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Animals are shown the way they are known on the farm: by the tag in the ear. */
export function EarTag({ animal, size = 46 }: { animal: Pick<Animal, 'tag' | 'name' | 'species'>; size?: number }) {
  const text = (animal.tag || animal.name.slice(0, 2)).toUpperCase().slice(0, 5);
  return (
    <svg width={size} height={size * 1.12} viewBox="0 0 50 56" className="shrink-0" aria-hidden>
      <path d="M19 2h12a4 4 0 0 1 4 4v6l9 6a6 6 0 0 1 3 5v25a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6V23a6 6 0 0 1 3-5l9-6V6a4 4 0 0 1 4-4Z" fill={SPECIES[animal.species].colour} />
      <path d="M3 44v4a6 6 0 0 0 6 6h32a6 6 0 0 0 6-6v-4a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6Z" fill="#000" opacity=".14" />
      <circle cx="25" cy="10" r="4" fill="var(--panel)" /><circle cx="25" cy="10" r="4" fill="none" stroke="#000" strokeOpacity=".25" />
      <text x="25" y="39" textAnchor="middle" fill="#1d1a10" fontFamily="var(--font-display)" fontWeight="700" fontSize={text.length > 3 ? 13 : 17}>{text}</text>
    </svg>
  );
}

export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const { t } = useT();
  useEffect(() => { const el = ref.current!; if (!el.open) el.showModal(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
        <h2 id={id} className="text-2xl font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label={t('Close')} className="grid size-11 shrink-0 place-items-center rounded-full bg-soft"><X size={20} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
      {footer && <div className="border-t border-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
    </dialog>
  );
}

type Toast = { id: number; text: string; undo?: () => void };
const ToastCtx = createContext<(text: string, undo?: () => void) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const { t } = useT();
  const show = useCallback((text: string, undo?: () => void) => setToast({ id: Date.now(), text, undo }), []);
  useEffect(() => {
    if (!toast) return;
    const x = setTimeout(() => setToast(null), toast.undo ? 8000 : 3500);
    return () => clearTimeout(x);
  }, [toast]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div role="status" aria-live="polite" className="noprint pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center lg:bottom-8">
        {toast && (
          <div key={toast.id} style={{ animation: 'toast .2s' }} className="pointer-events-auto flex items-center gap-4 rounded-full bg-deep px-5 py-3 font-semibold text-ondeep ring-1 ring-white/15">
            {toast.text}
            {toast.undo && <button type="button" className="min-h-8 text-sun underline underline-offset-4" onClick={() => { toast.undo!(); setToast(null); }}>{t('Undo')}</button>}
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}
