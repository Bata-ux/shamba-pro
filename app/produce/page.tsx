'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Target } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { saveProduce } from '@/lib/actions';
import { heldUntil, producePerDay, round, sum, totalOf } from '@/lib/calc';
import { addDays, lastDays } from '@/lib/dates';
import { covers, daysIn, givers, insights, paidEach, pct, period } from '@/lib/insight';
import { SPECIES } from '@/lib/options';
import { Columns } from '@/components/charts';
import { useForms } from '@/components/forms';
import { AnimalPic } from '@/components/pics';
import { Change, Meter, Says, Stat, Stats } from '@/components/stat';
import { Button, Choice, Empty, Page, Pill, Section } from '@/components/ui';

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
  const { d, today, money, farm } = useFarm();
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
  const each = givers(d, what, today);
  const last14 = producePerDay(d.animals, d.produce, what, lastDays(14, addDays(today, -1)));
  const week = sum(last14.slice(7)) / 7, weekBefore = last14.slice(0, 7).every((n) => n > 0) ? sum(last14.slice(0, 7)) / 7 : 0;
  const p = period('month', today), made = (from: string, to: string) => sum(producePerDay(d.animals, d.produce, what, daysIn(from, to)));
  const mine = d.produce.filter((x) => SPECIES[d.animals.find((a) => a.id === x.animal_id)?.species ?? 'other'].gives === what);
  const month = made(p.from, p.to), monthBefore = covers(mine, p.before.from) ? made(p.before.from, p.before.to) : 0;
  const paid = paidEach(d, what, period('3', today).from, today);
  const goal = what === 'milk' ? farm?.milk_goal : undefined;
  const heads = sum(each.map((x) => x.animal.count));
  const n1 = (n: number) => `${round(n).toLocaleString('en-GB')}${unit}`;
  const says = insights(d, farm, today).filter((x) => x.about === 'milk');
  return (
    <Page title={t('Milk and eggs')} actions={(has('milk') && has('eggs')) && <Choice label={t('Milk and eggs')} value={what} onChange={setPick} options={[{ id: 'milk', label: t('Milk') }, { id: 'eggs', label: t('Eggs') }]} />}>
      {!has('milk') && !has('eggs') ? (
        <Empty title={t('No animals giving milk or eggs yet')} text={t('Add an animal, or edit one, and tick that it is giving milk or laying.')}><Button onClick={() => forms.animal()}>{t('Add an animal')}</Button></Empty>
      ) : (
        <div className="space-y-10">
          <div className="lift overflow-hidden rounded-3xl border border-line bg-panel">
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
                    <div className="flex min-w-0 items-center gap-3"><span className="hidden min-[420px]:block"><AnimalPic animal={a} size={52} /></span><span className="min-w-0"><span className="block font-semibold break-words">{a.name}</span>{held.includes(a) || (day === today && heldUntil(a.id, d.health, day, 'milk')) ? <Pill tone="bad">{t('Do not sell')}</Pill> : null}</span></div>
                    <Amount key={`${a.id}${day}am`} whole={what === 'eggs'} label={`${a.name}, ${t('Morning')}`} value={p?.am} onSave={(n) => saveProduce(a.id, day, n, p?.pm)} />
                    <Amount key={`${a.id}${day}pm`} whole={what === 'eggs'} label={`${a.name}, ${t('Evening')}`} value={p?.pm} onSave={(n) => saveProduce(a.id, day, p?.am, n)} />
                  </li>
                );
              })}
            </ul>
          </div>
          {sum(series) > 0 && <>
            <Stats>
              <Stat look={what === 'milk' ? 'leaf' : 'sun'} label={t('A day, this past week')} value={n1(week)} spark={last14}><Change value={pct(week, weekBefore)} than={t('against the week before')} /></Stat>
              <Stat label={t('This month')} value={`${Math.round(month).toLocaleString('en-GB')}${unit}`}><Change value={pct(month, monthBefore)} than={t('against the same day last month')} /></Stat>
              {heads > 0 && <Stat label={what === 'milk' ? t('For each animal, a day') : t('Birds laying each day')} value={what === 'milk' ? n1(week / heads) : `${Math.min(100, Math.round((week / heads) * 100))}%`}><span className="opacity-80">{what === 'milk' ? t('{n} giving milk', { n: heads }) : t('{n} birds', { n: heads })}</span></Stat>}
              {paid && <Stat look="deep" label={what === 'milk' ? t('Paid for each litre') : t('For a tray of 30 eggs')} value={money(Math.round(paid * (what === 'milk' ? 1 : 30)))}><span className="opacity-85">{t('Last 3 months')}</span></Stat>}
            </Stats>
            {what === 'milk' && says.length > 0 && <Says list={says} />}
            <Section title={what === 'milk' ? t('Milk, last 30 days') : t('Eggs, last 30 days')} action={what === 'milk' && <Button look="quiet" small onClick={forms.goals}><Target size={17} />{goal ? t('Change goal') : t('Set a goal')}</Button>}>
              <div className="lift rounded-3xl border border-line bg-panel p-4 sm:p-6"><Columns title={t('Last 30 days')} labels={days.map((x) => date(x))} series={[{ name: what === 'milk' ? t('Milk') : t('Eggs'), values: series }]} format={(n) => `${n}${unit}`} goal={goal ? { value: goal, label: t('Goal: {n} L', { n: goal }) } : undefined} height={230} /></div>
            </Section>
            {each.length > 1 && <Section title={t('Animal by animal')}>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{each.map((x) => (
                <li key={x.animal.id}><Link href={`/animals/view?id=${x.animal.id}`} className="lift flex h-full items-center gap-4 rounded-3xl border border-line bg-panel p-4 transition hover:-translate-y-0.5">
                  <AnimalPic animal={x.animal} size={76} />
                  <span className="min-w-0 flex-1 space-y-2">
                    <span className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-display text-[18px] font-bold break-words">{x.animal.name}</span><b className="num">{n1(x.avg)}</b></span>
                    <Meter value={x.avg / each[0].avg} tone={x.change !== null && x.change <= -12 ? 'warn' : 'good'} label={t('{n} a day', { n: n1(x.avg) })} />
                    <span className="flex flex-wrap items-center gap-2">{x.held && <Pill tone="bad">{t('Do not sell')}</Pill>}<Change value={x.change} than={t('against the week before')} /></span>
                  </span></Link></li>))}</ul>
            </Section>}
          </>}
        </div>
      )}
    </Page>
  );
}
