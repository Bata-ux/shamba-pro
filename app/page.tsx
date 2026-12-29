'use client';
import Link from 'next/link';
import { useMemo, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { insights } from '@/lib/insight';
import { alerts, growth, moneyIn, producePerDay, sum, trend } from '@/lib/calc';
import { addDays, daysBetween, lastDays } from '@/lib/dates';
import { SPECIES } from '@/lib/options';
import { FarmScene } from '@/components/farm-scene';
import { Attention } from '@/components/attention';
import { cropTile, Livestock, Ring } from '@/components/pics';
import { Columns } from '@/components/charts';
import { Meter, Says } from '@/components/stat';
import { useForms } from '@/components/forms';
import { TaskRow } from '@/components/task-row';
import { Button, ButtonLink, Empty, Section, Spark } from '@/components/ui';

/** A figure that opens its screen. */
function Tile({ href, label, value, note, spark, className, children }: { href: string; label: string; value: string; note?: string; spark?: number[]; className: string; children?: ReactNode }) {
  return (
    <Link href={href} className={`lift relative flex min-h-44 min-w-0 flex-col overflow-hidden rounded-3xl p-4 text-ink transition hover:-translate-y-0.5 sm:p-5 ${spark ? 'pb-14 sm:pb-16' : ''} ${className}`}>
      {spark && <Spark values={spark} />}
      <span className="text-[15px] font-semibold opacity-85">{label}</span>
      <span className="num font-display text-[24px] leading-tight font-bold whitespace-nowrap sm:text-[34px]">{value}</span>
      {note && <span className="mt-0.5 text-[14px] opacity-85">{note}</span>}
      {children}
    </Link>
  );
}

export default function Today() {
  const { d, farm, today, money } = useFarm();
  const { t, date } = useT();
  const forms = useForms();
  const days = useMemo(() => lastDays(14, today), [today]);
  const warn = useMemo(() => alerts(d, today), [d, today]);
  const milk = producePerDay(d.animals, d.produce, 'milk', days);
  const eggs = producePerDay(d.animals, d.produce, 'eggs', days);
  const month = moneyIn(d.money, today.slice(0, 8) + '01', today);
  const active = d.animals.filter((a) => a.status === 'active');
  const due = d.tasks.filter((x) => (!x.done_on && x.due <= today) || x.done_on === today).sort((a, b) => Number(!!a.done_on) - Number(!!b.done_on) || a.due.localeCompare(b.due));
  const change = trend(producePerDay(d.animals, d.produce, 'milk', lastDays(14, addDays(today, -1))));
  const hour = new Date().getHours();
  const hello = hour < 12 ? t('Good morning') : hour < 17 ? t('Good afternoon') : t('Good evening');
  const done = due.filter((x) => x.done_on).length;
  const growing = d.crops.filter((c) => c.status === 'growing').sort((a, b) => (a.harvest_on ?? '9').localeCompare(b.harvest_on ?? '9')).slice(0, 4);
  const says = useMemo(() => insights(d, farm, today).slice(0, 3), [d, farm, today]);
  const isNew = !d.animals.length && !d.plots.length && !d.items.length;
  const kinds = Object.entries(SPECIES).flatMap(([k, s]) => { const of = active.filter((a) => a.species === k); return of.length ? [{ animal: of[0], label: t(s.label), count: sum(of.map((a) => a.count)) }] : []; });
  const shown = kinds.filter((k) => k.animal.species !== 'other').slice(0, 5), rest = kinds.filter((k) => !shown.includes(k));

  return (
    <>
      <div className="relative bg-deep text-ondeep">
        {d.plots.length ? <FarmScene d={d} today={today} headroom={0.3} foot={64} controls="bottom-20 lg:bottom-24" className="h-[max(500px,70dvh)] lg:h-[max(560px,82dvh)]" /> : (
          <div className="px-4 pt-40 pb-32 text-center sm:px-8">
            <h2 className="text-2xl font-bold">{t('Your farm map starts here')}</h2>
            <p className="mx-auto mt-2 max-w-md text-ondeep/80">{t('Add your plots and paddocks with their size, and they appear here as seen from above, growing with your crops.')}</p>
            <Button look="sun" className="mt-5" onClick={() => forms.plot()}>{t('Add a plot')}</Button>
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 bg-linear-to-b from-[#04140d]/70 via-[#04140d]/25 to-transparent pb-12">
          <div className="mx-auto flex max-w-6xl items-start justify-between gap-4 px-4 pt-6 sm:px-8 sm:pt-9">
            <div className="min-w-0">
              <p className="text-white/85">{date(today, 'full')}</p>
              <h1 className="mt-0.5 text-[34px] font-bold tracking-tight text-white sm:text-[52px]">{hello}{farm?.owner ? `, ${farm.owner.split(' ')[0]}` : ''}</h1>
            </div>
            {d.plots.length > 0 && <button type="button" className="glass pointer-events-auto mt-1 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[15px] font-semibold text-white hover:bg-black/60" onClick={() => forms.plot()}><Plus size={18} />{t('Add a plot')}</button>}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl space-y-10 px-4 pb-8 sm:px-8">
        <div className="relative z-10 -mt-16 grid grid-cols-2 gap-3 lg:grid-cols-[2.1fr_1fr_1fr_1.25fr] lg:gap-4">
          <Tile href="/animals" label={t('Animals')} value={sum(active.map((a) => a.count)).toLocaleString('en-GB')} note={rest.map((k) => `${k.label} ${k.count}`).join(' · ')} className="col-span-2 bg-linear-to-b from-[#dceff5] via-[#dff0d8] via-55% to-[#9fcf83] !text-[#10261c] lg:col-span-1">
            {shown.length > 0 && <Livestock kinds={shown} />}
          </Tile>
          <Tile href="/produce" label={t('Milk today')} value={`${milk[13].toLocaleString('en-GB')} L`} note={t('Yesterday: {n} L', { n: milk[12] })} spark={milk.slice(0, 13)} className="bg-leafsoft" />
          <Tile href="/produce" label={t('Eggs today')} value={eggs[13].toLocaleString('en-GB')} note={t('Yesterday: {n}', { n: eggs[12] })} spark={eggs.slice(0, 13)} className="bg-sun !text-onsun" />
          <Tile href="/money" label={t('Profit this month')} value={money(month.profit, true)} className="col-span-2 lg:col-span-1 bg-linear-to-br from-[#176043] to-[#0b3425] !text-[#f3f8ef]">
            <span className="mt-auto block space-y-2 pt-4 text-[14px]">
              {([['Money in', month.income, 'bg-[#8fe06a]'], ['Money out', month.expense, 'bg-[#ffb199]']] as const).map(([k, n, c]) => (
                <span key={k} className="block"><span className="flex flex-wrap justify-between gap-x-2"><span>{t(k)}</span><span className="num font-semibold">{money(n, true)}</span></span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-white/15"><span className={`block h-full rounded-full ${c}`} style={{ width: `${(n / (Math.max(month.income, month.expense) || 1)) * 100}%` }} /></span></span>
              ))}
              {!!farm?.profit_goal && <span className="block pt-1"><span className="mb-1 flex flex-wrap justify-between gap-x-2"><span>{t('Goal')}</span><span className="num font-semibold">{money(farm.profit_goal, true)}</span></span><Meter value={month.profit / farm.profit_goal} tone={month.profit >= farm.profit_goal ? 'good' : 'warn'} label={t('Profit goal this month')} /></span>}
            </span>
          </Tile>
        </div>

        {isNew && (
          <Empty title={t('Start with what you have')} text={t('Add your animals and what is in the store. Everything else builds on that.')}>
            <Button onClick={() => forms.animal()}>{t('Add an animal')}</Button><Button look="plain" onClick={() => forms.item()}>{t('Add a stock item')}</Button>
          </Empty>
        )}

        <div className="grid items-start gap-8 lg:grid-cols-[1.65fr_1fr]">
          <Section title={t('Needs attention')}>
            {warn.length ? <Attention alerts={warn.slice(0, 7)} /> : <p className="rounded-3xl bg-soft px-5 py-6 text-mute">{t('Nothing urgent. Low stock, births, harvests and medicine warnings show up here.')}</p>}
          </Section>
          <section data-theme="dark" className="lift overflow-hidden rounded-3xl bg-linear-to-b from-[#14503a] to-[#0a2a1e] text-ink">
            <div className="flex items-center gap-4 p-5">
              <Ring value={due.length ? done / due.length : 0}><span className="num font-display text-[18px] font-bold">{done}/{due.length}</span></Ring>
              <div className="min-w-0 flex-1"><h2 className="text-[22px] font-bold">{t('To do today')}</h2>
                <p className="text-[15px] text-ink/75">{!due.length ? t('No tasks for today.') : done === due.length ? t('All done. Well worked.') : t('{n} still to do', { n: due.length - done })}</p></div>
            </div>
            {due.length > 0 && <ul className="divide-y divide-white/10 border-t border-white/10">{due.map((x) => <TaskRow key={x.id} task={x} />)}</ul>}
            <div className="flex gap-2 border-t border-white/10 p-3">
              <button type="button" onClick={() => forms.task()} className="min-h-11 flex-1 rounded-full bg-white/10 px-4 font-semibold hover:bg-white/20">{t('Add a task')}</button>
              <Link href="/tasks" className="grid min-h-11 flex-1 place-items-center rounded-full px-4 font-semibold hover:bg-white/10">{t('All tasks')}</Link>
            </div>
          </section>
        </div>

        {says.length > 0 && <Section title={t('What your records say')} action={<ButtonLink href="/reports" look="quiet" small>{t('Reports')}</ButtonLink>}><Says list={says} /></Section>}

        {growing.length > 0 && (
          <Section title={t('In the fields')} action={<ButtonLink href="/crops" look="quiet" small>{t('Crops')}</ButtonLink>}>
            <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4 lg:gap-4">
              {growing.map((c) => {
                const g = growth(c, today), left = c.harvest_on ? daysBetween(today, c.harvest_on) : null;
                return (
                  <li key={c.id} className="w-60 shrink-0 snap-start sm:w-auto">
                    <Link href={`/crops/view?id=${c.id}`} className="group relative flex h-52 flex-col justify-end overflow-hidden rounded-3xl p-4 text-white">
                      <span className="absolute inset-0 transition duration-500 group-hover:scale-105" style={{ background: `url(${cropTile(c, today)}) center / 240px` }} />
                      <span className="absolute inset-0 bg-linear-to-t from-[#04140d]/90 via-[#04140d]/45 to-[#04140d]/5" />
                      {g !== null && <span className="absolute top-3 right-3 grid place-items-center rounded-full bg-[#04140d]/70"><Ring value={g} size={54} width={5}><span className="num text-[13px] font-bold">{Math.round(g * 100)}%</span></Ring></span>}
                      <span className="relative font-display text-[22px] leading-tight font-bold">{t(c.crop)}</span>
                      <span className="relative text-[15px] text-white/90">{d.plots.find((p) => p.id === c.plot_id)?.name}</span>
                      {left !== null && <span className="relative text-[15px] font-semibold">{left > 0 ? `${t('Harvest')} ${t('in {n} days', { n: left })}` : t('Ready to harvest')}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Section>
        )}

        {sum(milk) > 0 && (
          <Section title={change ? (change > 0 ? t('Milk is up {n}% on last week', { n: change }) : t('Milk is down {n}% on last week', { n: -change })) : t('Milk, last 14 days')}
            action={<ButtonLink href="/produce" look="quiet" small>{t('Record milk')}</ButtonLink>}>
            <div className="lift rounded-3xl border border-line bg-panel p-4 sm:p-6"><Columns title={t('Milk, last 14 days')} labels={days.map((x) => date(x))} series={[{ name: t('Milk'), values: milk }]} format={(n) => `${n} L`} goal={farm?.milk_goal ? { value: farm.milk_goal, label: t('Goal: {n} L', { n: farm.milk_goal }) } : undefined} /></div>
          </Section>
        )}
      </div>
    </>
  );
}
