'use client';
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { saveProduce } from '@/lib/actions';
import { heldUntil, producePerDay, round, sum, totalOf } from '@/lib/calc';
import { addDays, lastDays } from '@/lib/dates';
import { SPECIES } from '@/lib/options';
import { Columns } from '@/components/charts';
import { useForms } from '@/components/forms';
import { Button, Choice, EarTag, Empty, Page, Pill, Section } from '@/components/ui';

/** Keeps what is being typed and saves on leaving the box, so a half-typed number is never stored. */
function Amount({ value, label, whole, onSave }: { value?: number; label: string; whole: boolean; onSave: (n?: number) => void }) {
  const [text, setText] = useState(value?.toString() ?? '');
  useEffect(() => setText(value?.toString() ?? ''), [value]);
  const n = Number(text.replace(',', '.'));
  const bad = text.trim() !== '' && (!Number.isFinite(n) || n < 0 || n > 100000 || (whole && !Number.isInteger(n)));
  const commit = () => { if (!bad && text.trim() !== (value?.toString() ?? '')) onSave(text.trim() === '' ? undefined : n); };
  return <input aria-label={label} aria-invalid={bad} inputMode="decimal" placeholder="–" value={text} onChange={(e) => setText(e.target.value)} onBlur={commit}
    onFocus={(e) => e.target.select()} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} className={`field num text-center text-lg font-semibold ${bad ? '!border-clay !text-clay' : ''}`} />;
}

export default function ProducePage() {
  const { d, today } = useFarm();
  const { t, date } = useT();
  const forms = useForms();
  const [day, setDay] = useState(today);
  const [pick, setPick] = useState<'milk' | 'eggs' | null>(null);
  const has = (g: 'milk' | 'eggs') => d.animals.some((a) => a.producing && a.status === 'active' && SPECIES[a.species].gives === g) || d.produce.some((p) => SPECIES[d.animals.find((a) => a.id === p.animal_id)?.species ?? 'other'].gives === g);
  const what = pick ?? (has('milk') || !has('eggs') ? 'milk' : 'eggs');
  const log = new Map(d.produce.filter((p) => p.date === day).map((p) => [p.animal_id, p]));
  const list = d.animals.filter((a) => SPECIES[a.species].gives === what && ((a.status === 'active' && a.producing) || log.has(a.id)));
  const total = round(sum(list.map((a) => (log.has(a.id) ? totalOf(log.get(a.id)!) : 0))), 2);
  const held = list.filter((a) => heldUntil(a.id, d.health, day, 'milk') && log.has(a.id) && d.health.some((h) => h.animal_id === a.id && h.date <= day));
  const heldAmount = round(sum(held.map((a) => totalOf(log.get(a.id)!))), 2);
  const unit = what === 'milk' ? ' L' : '';
  const days = lastDays(30, today);
  const series = producePerDay(d.animals, d.produce, what, days);
  return (
    <Page title={t('Milk and eggs')} actions={(has('milk') && has('eggs')) && <Choice label={t('Milk and eggs')} value={what} onChange={setPick} options={[{ id: 'milk', label: t('Milk') }, { id: 'eggs', label: t('Eggs') }]} />}>
      {!has('milk') && !has('eggs') ? (
        <Empty title={t('No animals giving milk or eggs yet')} text={t('Add an animal, or edit one, and tick that it is giving milk or laying.')}><Button onClick={() => forms.animal()}>{t('Add an animal')}</Button></Empty>
      ) : (
        <div className="space-y-10">
          <div className="overflow-hidden rounded-2xl border border-line">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-deep px-4 py-4 text-ondeep sm:px-6">
              <div className="flex items-center gap-1">
                <button type="button" aria-label={t('Day before')} onClick={() => setDay(addDays(day, -1))} className="grid size-11 place-items-center rounded-full hover:bg-deep2"><ChevronLeft /></button>
                <span className="min-w-32 text-center font-display text-xl font-bold">{day === today ? t('Today') : day === addDays(today, -1) ? t('Yesterday') : date(day)}</span>
                <button type="button" aria-label={t('Day after')} disabled={day >= today} onClick={() => setDay(addDays(day, 1))} className="grid size-11 place-items-center rounded-full enabled:hover:bg-deep2 disabled:opacity-30"><ChevronRight /></button>
              </div>
              <div className="num text-right"><span className="font-display text-3xl font-bold text-sun">{total.toLocaleString('en-GB')}{unit}</span>
                {held.length > 0 && <span className="block text-[15px]">{t('Only {n} can be sold', { n: `${round(total - heldAmount, 2)}${unit}` })}</span>}</div>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_5rem_5rem] gap-2 px-4 pt-3 text-[15px] text-mute sm:grid-cols-[minmax(0,1fr)_8rem_8rem] sm:px-6"><span /><span className="text-center">{t('Morning')}</span><span className="text-center">{t('Evening')}</span></div>
            <ul className="divide-y divide-line">
              {list.map((a) => {
                const p = log.get(a.id);
                return (
                  <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_5rem_5rem] items-center gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_8rem_8rem] sm:px-6">
                    <div className="flex min-w-0 items-center gap-3"><span className="hidden min-[420px]:block"><EarTag animal={a} size={40} /></span><span className="min-w-0"><span className="block font-semibold break-words">{a.name}</span>{held.includes(a) || (day === today && heldUntil(a.id, d.health, day, 'milk')) ? <Pill tone="bad">{t('Do not sell')}</Pill> : null}</span></div>
                    <Amount key={`${a.id}${day}am`} whole={what === 'eggs'} label={`${a.name}, ${t('Morning')}`} value={p?.am} onSave={(n) => saveProduce(a.id, day, n, p?.pm)} />
                    <Amount key={`${a.id}${day}pm`} whole={what === 'eggs'} label={`${a.name}, ${t('Evening')}`} value={p?.pm} onSave={(n) => saveProduce(a.id, day, p?.am, n)} />
                  </li>
                );
              })}
            </ul>
          </div>
          {sum(series) > 0 && <Section title={what === 'milk' ? t('Milk, last 30 days') : t('Eggs, last 30 days')}><Columns title={t('Last 30 days')} labels={days.map((x) => date(x))} series={[{ name: what === 'milk' ? t('Milk') : t('Eggs'), values: series }]} format={(n) => `${n}${unit}`} /></Section>}
        </div>
      )}
    </Page>
  );
}
