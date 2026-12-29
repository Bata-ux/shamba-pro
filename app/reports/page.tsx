'use client';
import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { byCategory, moneyIn, producePerDay, round, stockLevels, sum, totalOf } from '@/lib/calc';
import { addDays, addMonths, daysBetween } from '@/lib/dates';
import { SPECIES } from '@/lib/options';
import { download, toCSV } from '@/lib/files';
import { Shares } from '@/components/charts';
import { Button, Choice, Figure, List, Page, Row, Section } from '@/components/ui';

type Span = 'month' | '3' | '12' | 'year';
export default function Reports() {
  const { d, today, money, farm } = useFarm();
  const { t, date, unit } = useT();
  const [span, setSpan] = useState<Span>('3');
  const from = span === 'month' ? today.slice(0, 8) + '01' : span === 'year' ? today.slice(0, 5) + '01-01' : addDays(addMonths(today, -Number(span)), 1);
  const r = useMemo(() => {
    const m = moneyIn(d.money, from, today);
    const days = Array.from({ length: daysBetween(from, today) + 1 }, (_, i) => addDays(from, i));
    const produce = d.produce.filter((p) => p.date >= from && p.date <= today);
    const milkers = d.animals.filter((a) => SPECIES[a.species].gives === 'milk').map((a) => {
      const rows = produce.filter((p) => p.animal_id === a.id);
      return { a, litres: sum(rows.map(totalOf)), days: rows.length };
    }).filter((x) => x.litres).sort((x, y) => y.litres / y.days - x.litres / x.days);
    const harvest = new Map<string, { crop: string; unit: string; n: number }>();
    for (const f of d.fieldlog) if (f.type === 'Harvest' && f.qty && f.date >= from && f.date <= today) {
      const crop = d.crops.find((c) => c.id === f.crop_id)?.crop ?? 'Other', unit = f.unit ?? 'kg';
      const k = crop + unit;
      harvest.set(k, { crop, unit, n: (harvest.get(k)?.n ?? 0) + f.qty });
    }
    return { m, milk: sum(producePerDay(d.animals, d.produce, 'milk', days)), eggs: sum(producePerDay(d.animals, d.produce, 'eggs', days)), milkers, harvest: [...harvest.values()] };
  }, [d, from, today]);
  const name = (id: string) => d.animals.find((a) => a.id === id)?.name ?? '';
  const csv = (what: string, rows: (string | number | undefined)[][]) => download(`shamba-pro-${what}-${today}.csv`, toCSV(rows));
  const files: [string, () => void][] = [
    [t('Money'), () => csv('money', [['Date', 'In or out', 'Category', 'Amount', 'Currency', 'Who', 'Notes'], ...r.m.rows.sort((a, b) => a.date.localeCompare(b.date)).map((m) => [m.date, m.kind, m.category, m.amount, farm!.currency, m.party, m.notes])])],
    [t('Milk and eggs'), () => csv('milk-and-eggs', [['Date', 'Animal', 'Morning', 'Evening'], ...d.produce.filter((p) => p.date >= from && p.date <= today).sort((a, b) => a.date.localeCompare(b.date)).map((p) => [p.date, name(p.animal_id), p.am, p.pm])])],
    [t('Animals'), () => csv('animals', [['Name', 'Tag', 'Kind', 'Breed', 'Sex', 'Born', 'Number', 'Place', 'Status'], ...d.animals.map((a) => [a.name, a.tag, a.species, a.breed, a.sex, a.born, a.count, a.place, a.status])])],
    [t('Stock'), () => { const l = stockLevels(d.moves); csv('stock', [['Item', 'Category', 'In stock', 'Unit', 'Expires'], ...d.items.map((i) => [i.name, i.category, l.get(i.id) ?? 0, i.unit, i.expires_on])]); }],
    [t('Health'), () => csv('health', [['Date', 'Animal', 'Type', 'For', 'Cost', 'Notes'], ...d.health.filter((h) => h.date >= from).sort((a, b) => a.date.localeCompare(b.date)).map((h) => [h.date, name(h.animal_id), h.type, h.title, h.cost, h.notes])])],
  ];
  const income = byCategory(r.m.rows, 'income'), expense = byCategory(r.m.rows, 'expense');
  const none = <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('No records in this time.')}</p>;
  return (
    <Page title={t('Reports')} sub={`${farm!.name}: ${date(from, 'long')} – ${date(today, 'long')}`} actions={<Button look="plain" onClick={() => print()}><Printer size={18} />{t('Print')}</Button>}>
      <div className="noprint mb-8 flex"><Choice label={t('Time')} value={span} onChange={setSpan} options={[{ id: 'month', label: t('This month') }, { id: '3', label: t('3 months') }, { id: '12', label: t('12 months') }, { id: 'year', label: t('This year') }]} /></div>
      <div className="space-y-10">
        <dl className="grid grid-cols-2 gap-6 lg:grid-cols-4">
          <Figure label={r.m.profit < 0 ? t('Loss') : t('Profit')} value={money(r.m.profit, true)} tone={r.m.profit < 0 ? 'bad' : undefined} /><Figure label={t('Money in')} value={money(r.m.income, true)} />
          <Figure label={t('Milk')} value={`${Math.round(r.milk).toLocaleString('en-GB')} L`} /><Figure label={t('Eggs')} value={r.eggs.toLocaleString('en-GB')} />
        </dl>
        <div className="grid gap-10 lg:grid-cols-2">
          <Section title={t('Where money came from')}>{income.length ? <Shares rows={income.map((x) => ({ label: t(x.category), value: x.amount }))} format={(n) => money(n)} /> : none}</Section>
          <Section title={t('Where money went')}>{expense.length ? <Shares rows={expense.map((x) => ({ label: t(x.category), value: x.amount }))} format={(n) => money(n)} /> : none}</Section>
          <Section title={t('Best milkers')}>{r.milkers.length ? <List>{r.milkers.map((x) => <Row key={x.a.id} href={`/animals/view?id=${x.a.id}`} title={x.a.name} sub={t('{n} L in all', { n: Math.round(x.litres).toLocaleString('en-GB') })} end={t('{n} L a day', { n: round(x.litres / x.days) })} />)}</List> : none}</Section>
          <Section title={t('Harvests')}>{r.harvest.length ? <List>{r.harvest.map((h) => <Row key={h.crop + h.unit} title={t(h.crop)} end={`${round(h.n, 2).toLocaleString('en-GB')} ${unit(h.unit, h.n)}`} />)}</List> : none}</Section>
        </div>
        <Section title={t('Download for Excel')} className="noprint"><div className="flex flex-wrap gap-2">{files.map(([label, go]) => <Button key={label} look="plain" small onClick={go}><Download size={17} />{label}</Button>)}</div></Section>
      </div>
    </Page>
  );
}
