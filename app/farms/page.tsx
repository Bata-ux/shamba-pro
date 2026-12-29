'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, CloudUpload, Plus } from 'lucide-react';
import { formatMoney, useFarm } from '@/lib/farm';
import { figures, go, readFarm, type FarmRef } from '@/lib/farms';
import { useT } from '@/lib/i18n';
import type { Span } from '@/lib/insight';
import { moneyByMonth, sum } from '@/lib/calc';
import { lastMonths } from '@/lib/dates';
import { SPECIES } from '@/lib/options';
import type { Data } from '@/lib/types';
import { Attention } from '@/components/attention';
import { Columns } from '@/components/charts';
import { useForms } from '@/components/forms';
import { Livestock } from '@/components/pics';
import { Change, Meter, Stat, Stats } from '@/components/stat';
import { Button, ButtonLink, Choice, Page, Pill, Section } from '@/components/ui';

type By = 'profit' | 'milkDay' | 'eggsDay' | 'animals';
const num = (n: number, d = 0) => n.toLocaleString('en-GB', { maximumFractionDigits: d });

export default function Farms() {
  const { farms, demo, today } = useFarm();
  const { t, month } = useT();
  const forms = useForms();
  const [span, setSpan] = useState<Span>('month');
  const [by, setBy] = useState<By>('profit');
  // A sample never sits beside a real farm's figures.
  const read = useLiveQuery(() => Promise.all(farms.filter((f) => f.demo === demo).map(async (ref) => ({ ref, d: await readFarm(ref.store) }))), [farms, demo]);
  const all = useMemo(() => (read ?? []).map((x) => ({ ...x, f: figures(x.d, x.ref.farm, today, span) })), [read, today, span]);
  const months = useMemo(() => lastMonths(6, today), [today]);
  if (!read) return <Page title={t('All my farms')}><div className="min-h-dvh" /></Page>;

  // Different currencies are never added together.
  const currencies = [...new Set(all.map((x) => x.f.currency))];
  const profits = currencies.map((c) => [c, sum(all.filter((x) => x.f.currency === c).map((x) => x.f.profit))] as const);
  const total = (k: Exclude<By, 'profit'>) => sum(all.map((x) => x.f[k]));
  const urgent = sum(all.map((x) => x.f.urgent)), soon = sum(all.map((x) => x.f.warn.length)) - urgent, due = sum(all.map((x) => x.f.due));
  const than = span === 'month' ? t('against this day last month') : span === '3' ? t('against the 3 months before') : t('against the 12 months before');
  const byMonth = all.map((x) => moneyByMonth(x.d.money, months));
  const say = (x: (typeof all)[number]) => (by === 'profit' ? formatMoney(x.f.currency, Math.round(x.f.profit), true) : by === 'milkDay' ? `${num(x.f.milkDay, 1)} L` : num(x.f[by]));
  const ranked = [...all].sort((a, b) => b.f[by] - a.f[by]);
  const most = (x: (typeof all)[number]) => Math.max(1e-9, ...all.filter((y) => by !== 'profit' || y.f.currency === x.f.currency).map((y) => Math.abs(y.f[by])));
  const options = ([['profit', 'Profit'], ['milkDay', 'Milk'], ['eggsDay', 'Eggs'], ['animals', 'Animals']] as const).filter(([k]) => k === 'profit' || total(k) > 0).map(([id, label]) => ({ id, label: t(label) }));
  const troubled = all.filter((x) => x.f.warn.length);

  return (
    <Page title={t('All my farms')} sub={t('{n} farms, side by side', { n: all.length })}
      actions={demo ? <ButtonLink href="/settings#start">{t('Set up my farm')}</ButtonLink> : <Button onClick={forms.another}><Plus size={18} />{t('Add another farm')}</Button>}>
      <div className="space-y-10">
        <div>
          <div className="mb-4 flex"><Choice label={t('Time')} value={span} onChange={setSpan} options={[{ id: 'month', label: t('This month') }, { id: '3', label: t('3 months') }, { id: '12', label: t('12 months') }]} /></div>
          <Stats>
            <Stat look="deep" label={t('Profit, all farms')} value={profits.map(([c, n]) => <span key={c} className="block">{formatMoney(c, Math.round(n), true)}</span>)}><span className="opacity-85">{t('{n} of {all} farms made money', { n: all.filter((x) => x.f.profit > 0).length, all: all.length })}</span></Stat>
            <Stat look="leaf" label={t('Milk a day')} value={`${num(total('milkDay'), 1)} L`}><span className="opacity-80">{t('This past week')}</span></Stat>
            <Stat look="sun" label={t('Eggs a day')} value={num(total('eggsDay'))}><span className="opacity-80">{t('This past week')}</span></Stat>
            <Stat label={t('Animals')} value={num(total('animals'))}><span className="opacity-80">{t('On {n} acres', { n: num(sum(all.map((x) => x.f.acres)), 1) })}</span></Stat>
          </Stats>
        </div>

        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {all.map((x) => <li key={x.ref.store}><Card at={x.ref} d={x.d} f={x.f} than={than} /></li>)}
        </ul>

        {all.length > 1 && <Section title={t('Which farm does best')} action={<Choice label={t('Compare by')} value={by} onChange={setBy} options={options} />}>
          <ul className="lift space-y-4 rounded-3xl border border-line bg-panel p-5 sm:p-6">
            {ranked.map((x) => (
              <li key={x.ref.store}>
                <span className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-4"><span className="font-semibold">{x.ref.farm.name}</span><span className={`num font-display text-[20px] font-bold ${x.f[by] < 0 ? 'text-clay' : ''}`}>{say(x)}</span></span>
                <Meter value={Math.abs(x.f[by]) / most(x)} tone={x.f[by] < 0 ? 'bad' : 'good'} label={`${x.ref.farm.name}: ${say(x)}`} />
              </li>
            ))}
          </ul>
        </Section>}

        <Section title={t('Needs attention')} action={<span className="text-mute">{[urgent && t('{n} urgent', { n: urgent }), soon && t('{n} soon', { n: soon }), due && t('{n} to do today', { n: due })].filter(Boolean).join(' · ')}</span>}>
          {troubled.length ? <div className="space-y-7">{troubled.sort((a, b) => b.f.urgent - a.f.urgent).map((x) => (
            <div key={x.ref.store}>
              <h3 className="mb-2.5 text-[17px] font-bold">{x.ref.farm.name}</h3>
              <Attention alerts={x.f.warn.slice(0, 4)} from={x.d} onOpen={x.ref.here ? undefined : (href) => go(x.ref.store, href)} />
              {x.f.warn.length > 4 && <p className="mt-2.5 px-1 text-[15px] text-mute">{t('{n} more on this farm', { n: x.f.warn.length - 4 })}</p>}
            </div>
          ))}</div> : <p className="rounded-3xl bg-soft px-5 py-6 text-mute">{t('Nothing urgent on any farm.')}</p>}
        </Section>

        {currencies.length === 1 && all.some((x) => x.d.money.length) && <Section title={t('Money from all farms, month by month')}>
          <div className="lift rounded-3xl border border-line bg-panel p-4 sm:p-6"><Columns title={t('Money from all farms, month by month')} labels={months.map(month)} format={(n) => formatMoney(currencies[0], n, true)}
            series={[{ name: t('Money in'), values: months.map((_, i) => sum(byMonth.map((m) => m[i].income))) }, { name: t('Money out'), values: months.map((_, i) => sum(byMonth.map((m) => m[i].expense))) }]} /></div>
        </Section>}
      </div>
    </Page>
  );
}

function Card({ at, d, f, than }: { at: FarmRef; d: Data; f: ReturnType<typeof figures>; than: string }) {
  const { t } = useT();
  const active = d.animals.filter((a) => a.status === 'active' && a.species !== 'other');
  const kinds = Object.entries(SPECIES).flatMap(([k, s]) => { const of = active.filter((a) => a.species === k); return of.length ? [{ animal: of[0], label: t(s.label), count: sum(of.map((a) => a.count)) }] : []; }).slice(0, 3);
  const inner = 'flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 font-semibold transition active:scale-[.97]';
  return (
    <article className="lift flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-panel">
      <div className="flex min-h-56 flex-col bg-linear-to-b from-[#dceff5] via-[#dff0d8] via-55% to-[#9fcf83] p-4 text-[#10261c]">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0"><h2 className="text-[22px] leading-tight font-bold break-words">{at.farm.name}</h2>{at.farm.place && <p className="text-[15px] opacity-85">{at.demo ? t('Sample farm') : at.farm.place}</p>}</div>
          {at.here && <span className="shrink-0 rounded-full bg-[#0e3b2b] px-2.5 py-0.5 text-[14px] font-semibold text-white">{t('Open now')}</span>}</div>
        {kinds.length ? <Livestock kinds={kinds} /> : <p className="my-auto text-center">{t('No animals yet')}</p>}
      </div>
      <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
        <div><p className="text-[15px] font-semibold opacity-85">{t('Profit')}</p><p className={`num font-display text-[28px] leading-tight font-bold ${f.profit < 0 ? 'text-clay' : ''}`}>{formatMoney(f.currency, Math.round(f.profit), true)}</p>
          {f.change !== null && <div className="mt-1.5"><Change value={f.change} than={than} /></div>}</div>
        <dl className="grid grid-cols-3 gap-2 border-t border-line pt-4 text-[15px]">
          {[[t('Money in'), formatMoney('', f.income, true).trim()], [t('Milk a day'), f.milkDay ? `${num(f.milkDay, 1)} L` : '–'], [t('Eggs a day'), f.eggsDay ? num(f.eggsDay) : '–']].map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-[14px] text-mute">{k}</dt><dd className="num font-display text-[18px] font-bold">{v}</dd></div>)}
        </dl>
        <div className="flex flex-wrap gap-1.5">
          {f.urgent > 0 && <Pill tone="bad">{t('{n} urgent', { n: f.urgent })}</Pill>}
          {f.warn.length - f.urgent > 0 && <Pill tone="warn">{t('{n} soon', { n: f.warn.length - f.urgent })}</Pill>}
          {f.due > 0 && <Pill>{t('{n} to do today', { n: f.due })}</Pill>}
          {!f.warn.length && !f.due && <Pill tone="good">{t('All is well')}</Pill>}
          {at.unsent > 0 && <Pill><CloudUpload size={15} />{t('{n} not sent yet', { n: at.unsent })}</Pill>}
        </div>
        {at.here ? <Link href="/" className={`${inner} mt-auto border-[1.5px] border-line hover:bg-soft`}>{t('Go to Today')}</Link>
          : <button type="button" onClick={() => go(at.store)} className={`${inner} mt-auto bg-deep text-ondeep hover:bg-deep2 dark:bg-leaf dark:text-bg`}>{t('Open this farm')}<ArrowRight size={18} /></button>}
      </div>
    </article>
  );
}
