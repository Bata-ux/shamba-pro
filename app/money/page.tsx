'use client';
import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { moneyByMonth, moneyIn } from '@/lib/calc';
import { lastMonths, monthOf } from '@/lib/dates';
import type { Money } from '@/lib/types';
import { Columns } from '@/components/charts';
import { useForms } from '@/components/forms';
import { Button, Choice, Empty, Figure, List, Page, Row, Section, useToast } from '@/components/ui';

export default function MoneyPage() {
  const { d, today, money } = useFarm();
  const { t, date, month } = useT();
  const forms = useForms();
  const toast = useToast();
  const [show, setShow] = useState<'all' | 'income' | 'expense'>('all');
  const [limit, setLimit] = useState(40);
  const months = lastMonths(6, today);
  const by = moneyByMonth(d.money, months);
  const now = moneyIn(d.money, `${monthOf(today)}-01`, today);
  const list = d.money.filter((m) => show === 'all' || m.kind === show).sort((a, b) => b.date.localeCompare(a.date) || b.updated_at - a.updated_at);
  const edit = (m: Money) => (m.ref?.length && m.id === `${m.ref}:money` ? toast(t('This came from another record. Change it there.')) : forms.money(m.kind, m));
  return (
    <Page title={t('Money')} actions={<><Button onClick={() => forms.money('income')}>{t('Money in')}</Button><Button look="plain" onClick={() => forms.money('expense')}>{t('Money out')}</Button></>}>
      {!d.money.length ? <Empty title={t('No money records yet')} text={t('Write down what you sell and what you spend. Purchases, vet costs and animal sales are added for you.')}><Button onClick={() => forms.money('income')}>{t('Money in')}</Button><Button look="plain" onClick={() => forms.money('expense')}>{t('Money out')}</Button></Empty> : (
        <div className="space-y-10">
          <dl className="grid grid-cols-2 gap-6 lg:grid-cols-3">
            <div className="col-span-2 lg:col-span-1"><Figure label={t('Profit this month')} value={money(now.profit)} tone={now.profit < 0 ? 'bad' : undefined} note={t('Whole of last month: {n}', { n: money(by[4].income - by[4].expense, true) })} /></div>
            <Figure label={t('Money in')} value={money(now.income, true)} /><Figure label={t('Money out')} value={money(now.expense, true)} />
          </dl>
          <Section title={t('Last 6 months')}><Columns title={t('Last 6 months')} labels={months.map(month)} series={[{ name: t('Money in'), values: by.map((m) => m.income) }, { name: t('Money out'), values: by.map((m) => m.expense) }]} format={(n) => money(n)} height={230} /></Section>
          <Section title={t('Records')} action={<Choice label={t('Records')} value={show} onChange={setShow} options={[{ id: 'all', label: t('All') }, { id: 'income', label: t('In') }, { id: 'expense', label: t('Out') }]} />}>
            <List>{list.slice(0, limit).map((m) => <Row key={m.id} onClick={() => edit(m)}
              lead={<span className={`grid size-10 shrink-0 place-items-center rounded-full ${m.kind === 'income' ? 'bg-leafsoft text-leaf' : 'bg-soft text-mute'}`}>{m.kind === 'income' ? <ArrowDownLeft size={20} aria-label={t('In')} /> : <ArrowUpRight size={20} aria-label={t('Out')} />}</span>}
              title={t(m.category)} sub={[m.party, m.notes].filter(Boolean).join(' · ')} end={`${m.kind === 'income' ? '+' : '−'}${money(m.amount)}`} endSub={date(m.date)} />)}</List>
            {list.length > limit && <Button look="plain" className="mt-4 w-full" onClick={() => setLimit(limit + 60)}>{t('Show more')}</Button>}
          </Section>
        </div>
      )}
    </Page>
  );
}
