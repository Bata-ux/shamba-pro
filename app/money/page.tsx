'use client';
import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Search, Target } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { byCategory, moneyByMonth, moneyIn, sum } from '@/lib/calc';
import { lastMonths, monthOf, parseDay } from '@/lib/dates';
import { covers, insights, paidEach, pct, period, type Span } from '@/lib/insight';
import type { Money } from '@/lib/types';
import { Columns, Shares } from '@/components/charts';
import { useForms } from '@/components/forms';
import { Change, Meter, Says, Stat, Stats } from '@/components/stat';
import { Button, Choice, Empty, List, Page, Row, Section, useToast } from '@/components/ui';

export default function MoneyPage() {
  const { d, today, money, farm } = useFarm();
  const { t, date, month, lang } = useT();
  const forms = useForms();
  const toast = useToast();
  const [span, setSpan] = useState<Span>('3');
  const [show, setShow] = useState<'all' | 'income' | 'expense'>('all');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(30);
  const months = lastMonths(12, today);
  const by = useMemo(() => moneyByMonth(d.money, lastMonths(12, today)), [d.money, today]);
  const p = period(span, today), now = moneyIn(d.money, p.from, p.to), was = moneyIn(d.money, p.before.from, p.before.to), fair = covers(d.money, p.before.from);
  const than = span === 'month' ? t('against the same day last month') : span === '3' ? t('against the 3 months before') : t('against the 12 months before');
  const change = (a: number, b: number) => (fair ? pct(a, b) : null);
  const list = d.money.filter((m) => (show === 'all' || m.kind === show) && `${t(m.category)} ${m.party ?? ''} ${m.notes ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => b.date.localeCompare(a.date) || b.updated_at - a.updated_at);
  const groups = [...list.slice(0, limit).reduce((g, m) => g.set(monthOf(m.date), [...(g.get(monthOf(m.date)) ?? []), m]), new Map<string, Money[]>())];
  const edit = (m: Money) => (m.ref?.length && m.id === `${m.ref}:money` ? toast(t('This came from another record. Change it there.')) : forms.money(m.kind, m));
  const income = byCategory(now.rows, 'income'), expense = byCategory(now.rows, 'expense');
  const milk = paidEach(d, 'milk', p.from, p.to), eggs = paidEach(d, 'eggs', p.from, p.to);
  const says = insights(d, farm, today).filter((x) => x.about === 'money');
  const first = by.findIndex((m) => m.income || m.expense), from = Math.min(6, Math.max(0, first));
  const goal = farm?.profit_goal, thisMonth = by[11].income - by[11].expense;
  const none = <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('No records in this time.')}</p>;
  return (
    <Page title={t('Money')} actions={<><Button onClick={() => forms.money('income')}>{t('Money in')}</Button><Button look="plain" onClick={() => forms.money('expense')}>{t('Money out')}</Button></>}>
      {!d.money.length ? <Empty title={t('No money records yet')} text={t('Write down what you sell and what you spend. Purchases, vet costs and animal sales are added for you.')}><Button onClick={() => forms.money('income')}>{t('Money in')}</Button><Button look="plain" onClick={() => forms.money('expense')}>{t('Money out')}</Button></Empty> : (
        <div className="space-y-10">
          <div>
            <div className="mb-4 flex"><Choice label={t('Time')} value={span} onChange={setSpan} options={[{ id: 'month', label: t('This month') }, { id: '3', label: t('3 months') }, { id: '12', label: t('12 months') }]} /></div>
            <Stats>
              <Stat look="deep" className="col-span-2" label={now.profit < 0 ? t('Loss') : t('Profit')} value={<span className="text-[34px] sm:text-[46px]">{money(now.profit, true)}</span>}>
                <Change onDark value={was.profit > 0 ? change(now.profit, was.profit) : null} than={than} />
                {now.income > 0 && now.profit >= 0 && <span className="mt-2 block opacity-85">{t('You keep {n} of every 100 that comes in.', { n: Math.round((now.profit / now.income) * 100) })}</span>}
              </Stat>
              <Stat label={t('Money in')} value={money(now.income, true)} look="leaf"><Change value={change(now.income, was.income)} than={than} /></Stat>
              <Stat label={t('Money out')} value={money(now.expense, true)}><Change good="down" value={change(now.expense, was.expense)} than={than} /></Stat>
            </Stats>
          </div>
          {says.length > 0 && <Says list={says} />}
          <Section title={t('Month by month')} action={<Button look="quiet" small onClick={forms.goals}><Target size={17} />{goal ? t('Change goal') : t('Set a goal')}</Button>}>
            <div className="lift rounded-3xl border border-line bg-panel p-4 sm:p-6">
              {goal && <div className="mb-6 max-w-md"><div className="mb-2 flex flex-wrap justify-between gap-x-4"><span className="font-semibold">{t('Profit goal this month')}</span><span className="num">{t('{n} of {goal}', { n: money(Math.max(0, thisMonth), true), goal: money(goal, true) })}</span></div><Meter value={thisMonth / goal} tone={thisMonth >= goal ? 'good' : 'warn'} label={t('Profit goal this month')} /></div>}
              <Columns title={t('Month by month')} labels={months.slice(from).map(month)} series={[{ name: t('Money in'), values: by.slice(from).map((m) => m.income) }, { name: t('Money out'), values: by.slice(from).map((m) => m.expense) }]} format={(n) => money(n)} height={250} />
            </div>
          </Section>
          <div className="grid gap-10 lg:grid-cols-2">
            <Section title={t('Where money came from')}>{income.length ? <Shares rows={income.map((x) => ({ label: t(x.category), value: x.amount }))} format={(n) => money(n)} /> : none}</Section>
            <Section title={t('Where money went')}>{expense.length ? <Shares rows={expense.map((x) => ({ label: t(x.category), value: x.amount }))} format={(n) => money(n)} /> : none}</Section>
          </div>
          {(milk || eggs) && <Section title={t('What you were paid')}><Stats className="lg:grid-cols-4">
            {milk && <Stat label={t('For each litre of milk')} value={money(Math.round(milk))} look="leaf"><span className="opacity-80">{t('Sales over all the milk recorded')}</span></Stat>}
            {eggs && <Stat label={t('For a tray of 30 eggs')} value={money(Math.round(eggs * 30))} look="sun"><span className="opacity-80">{t('Sales over all the eggs recorded')}</span></Stat>}
          </Stats></Section>}
          <Section title={t('Records')} action={<Choice label={t('Records')} value={show} onChange={setShow} options={[{ id: 'all', label: t('All') }, { id: 'income', label: t('In') }, { id: 'expense', label: t('Out') }]} />}>
            <label className="relative mb-5 block"><span className="sr-only">{t('Search')}</span><Search size={18} className="absolute top-1/2 left-4 -translate-y-1/2 text-mute" /><input className="field !rounded-full !pl-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('What for, who, or a note')} /></label>
            {list.length ? <div className="space-y-6">{groups.map(([m, rows]) => {
              const net = sum(list.filter((x) => monthOf(x.date) === m).map((x) => (x.kind === 'income' ? x.amount : -x.amount)));
              return <div key={m}><div className="mb-2 flex items-baseline justify-between gap-3 px-1"><h3 className="font-bold">{lang === 'lg' ? `${month(m)} ${m.slice(0, 4)}` : parseDay(`${m}-01`).toLocaleDateString(lang === 'sw' ? 'sw-KE' : 'en-GB', { month: 'long', year: 'numeric' })}</h3><span className={`num text-[15px] font-semibold ${net < 0 ? 'text-clay' : 'text-mute'}`}>{net > 0 && '+'}{money(net)}</span></div>
                <List>{rows.map((x) => <Row key={x.id} onClick={() => edit(x)}
                  lead={<span className={`grid size-11 shrink-0 place-items-center rounded-2xl ${x.kind === 'income' ? 'bg-leafsoft text-leaf' : 'bg-soft text-mute'}`}>{x.kind === 'income' ? <ArrowDownLeft size={21} aria-label={t('In')} /> : <ArrowUpRight size={21} aria-label={t('Out')} />}</span>}
                  title={t(x.category)} sub={[x.party, x.notes].filter(Boolean).join(' · ')} end={`${x.kind === 'income' ? '+' : '−'}${money(x.amount)}`} endSub={date(x.date)} />)}</List></div>;
            })}</div> : <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('Nothing matches.')}</p>}
            {list.length > limit && <Button look="plain" className="mt-4 w-full" onClick={() => setLimit(limit + 60)}>{t('Show more')}</Button>}
          </Section>
        </div>
      )}
    </Page>
  );
}
