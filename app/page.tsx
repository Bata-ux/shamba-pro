'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { ChevronRight, CircleAlert, Clock } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { alerts, moneyIn, producePerDay, sum, trend } from '@/lib/calc';
import { addDays, lastDays } from '@/lib/dates';
import { SPECIES } from '@/lib/options';
import { FarmMap } from '@/components/farm-map';
import { Columns } from '@/components/charts';
import { useForms } from '@/components/forms';
import { TaskRow } from '@/components/task-row';
import { Button, ButtonLink, Empty, Figure, List, Section } from '@/components/ui';

export default function Today() {
  const { d, farm, today, money } = useFarm();
  const { t, date, unit } = useT();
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
  const isNew = !d.animals.length && !d.plots.length && !d.items.length;
  const kinds = Object.entries(SPECIES).map(([k, s]) => [t(s.label), sum(active.filter((a) => a.species === k).map((a) => a.count))] as const).filter(([, n]) => n);

  return (
    <>
      <div className="bg-deep text-ondeep">
        <div className="mx-auto flex max-w-6xl flex-wrap items-end justify-between gap-x-8 gap-y-4 px-4 pt-7 pb-5 sm:px-8 sm:pt-9">
          <div className="min-w-0">
            <p className="text-ondeep/75">{date(today, 'full')}</p>
            <h1 className="mt-1 text-[34px] font-bold tracking-tight sm:text-[46px]">{hello}{farm?.owner ? `, ${farm.owner.split(' ')[0]}` : ''}</h1>
          </div>
          <Button look="plain" small className="!border-ondeep/35 !bg-transparent hover:!bg-deep2" onClick={() => forms.plot()}>{t('Add a plot')}</Button>
        </div>
        {d.plots.length ? <FarmMap d={d} today={today} className="h-[330px] sm:h-[400px]" /> : (
          <div className="border-t border-white/10 px-4 py-12 text-center sm:px-8">
            <h2 className="text-2xl font-bold">{t('Your farm map starts here')}</h2>
            <p className="mx-auto mt-2 max-w-md text-ondeep/80">{t('Add your plots and paddocks with their size, and they appear here as seen from above, growing with your crops.')}</p>
            <Button look="sun" className="mt-5" onClick={() => forms.plot()}>{t('Add a plot')}</Button>
          </div>
        )}
      </div>

      <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-8">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
          <Figure label={t('Animals')} value={sum(active.map((a) => a.count)).toLocaleString('en-GB')} note={kinds.slice(0, 3).map(([k, n]) => `${k} ${n}`).join(' · ')} />
          <Figure label={t('Milk today')} value={`${milk[13].toLocaleString('en-GB')} L`} note={t('Yesterday: {n} L', { n: milk[12] })} />
          <Figure label={t('Eggs today')} value={eggs[13].toLocaleString('en-GB')} note={t('Yesterday: {n}', { n: eggs[12] })} />
          <Figure label={t('Profit this month')} value={money(month.profit, true)} tone={month.profit < 0 ? 'bad' : undefined} note={t('In {a}, out {b}', { a: money(month.income, true), b: money(month.expense, true) })} />
        </dl>

        {isNew && (
          <Empty title={t('Start with what you have')} text={t('Add your animals and what is in the store. Everything else builds on that.')}>
            <Button onClick={() => forms.animal()}>{t('Add an animal')}</Button><Button look="plain" onClick={() => forms.item()}>{t('Add a stock item')}</Button>
          </Empty>
        )}

        <div className="grid gap-10 lg:grid-cols-2">
          <Section title={t('Needs attention')}>
            {warn.length ? (
              <List>
                {warn.slice(0, 7).map((a) => (
                  <li key={a.key}>
                    <Link href={a.href} className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-soft">
                      {a.level === 'urgent' ? <CircleAlert size={21} className="shrink-0 text-clay" aria-label={t('Urgent')} /> : <Clock size={21} className="shrink-0 text-amber" aria-label={t('Soon')} />}
                      <span className="min-w-0 flex-1 font-semibold">{t(a.text, Object.fromEntries(Object.entries(a.vars).map(([k, v]) => [k, k === 'date' ? date(String(v)) : k === 'unit' ? unit(String(v), Number(a.vars.n)) : k === 'crop' ? t(String(v)) : v])))}</span>
                      <ChevronRight size={18} className="shrink-0 text-mute" />
                    </Link>
                  </li>
                ))}
              </List>
            ) : <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('Nothing urgent. Low stock, births, harvests and medicine warnings show up here.')}</p>}
          </Section>
          <Section title={t('To do today')} action={<ButtonLink href="/tasks" look="quiet" small>{t('All tasks')}</ButtonLink>}>
            {due.length ? <List>{due.map((x) => <TaskRow key={x.id} task={x} />)}</List>
              : <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('No tasks for today.')}</p>}
          </Section>
        </div>

        {sum(milk) > 0 && (
          <Section title={change ? (change > 0 ? t('Milk is up {n}% on last week', { n: change }) : t('Milk is down {n}% on last week', { n: -change })) : t('Milk, last 14 days')}
            action={<ButtonLink href="/produce" look="quiet" small>{t('Record milk')}</ButtonLink>}>
            <Columns title={t('Milk, last 14 days')} labels={days.map((x) => date(x))} series={[{ name: t('Milk'), values: milk }]} format={(n) => `${n} L`} />
          </Section>
        )}
      </div>
    </>
  );
}
