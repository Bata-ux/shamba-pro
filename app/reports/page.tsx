'use client';
import { useMemo, useState } from 'react';
import { Download, Printer, Share2 } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { byCategory, moneyByMonth, moneyIn, producePerDay, round, stockLevels, sum, totalOf } from '@/lib/calc';
import { lastMonths } from '@/lib/dates';
import { covers, daysIn, herd, insights, pct, period, type Span } from '@/lib/insight';
import { SPECIES } from '@/lib/options';
import { download, toCSV } from '@/lib/files';
import { Columns, Shares } from '@/components/charts';
import { AnimalPic, Livestock, Ring } from '@/components/pics';
import { Logo } from '@/components/shell';
import { Change, Says, Stat, Stats } from '@/components/stat';
import { ShareSummary } from '@/components/share-summary';
import { Button, Choice, List, Page, Row, Section } from '@/components/ui';

export default function Reports() {
  const { d, today, money, farm } = useFarm();
  const { t, date, unit, month } = useT();
  const [span, setSpan] = useState<Span>('3');
  const [share, setShare] = useState(false);
  const p = useMemo(() => period(span, today), [span, today]);
  const from = p.from;
  const r = useMemo(() => {
    const m = moneyIn(d.money, from, today), was = moneyIn(d.money, p.before.from, p.before.to);
    const made = (what: 'milk' | 'eggs', a: string, b: string) => sum(producePerDay(d.animals, d.produce, what, daysIn(a, b)));
    const produce = d.produce.filter((x) => x.date >= from && x.date <= today);
    const milkers = d.animals.filter((a) => SPECIES[a.species].gives === 'milk').map((a) => {
      const rows = produce.filter((x) => x.animal_id === a.id);
      return { a, litres: sum(rows.map(totalOf)), days: rows.length };
    }).filter((x) => x.litres).sort((x, y) => y.litres / y.days - x.litres / x.days);
    const harvest = new Map<string, { crop: string; unit: string; n: number }>();
    for (const f of d.fieldlog) if (f.type === 'Harvest' && f.qty && f.date >= from && f.date <= today) {
      const crop = d.crops.find((c) => c.id === f.crop_id)?.crop ?? 'Other', unit = f.unit ?? 'kg';
      const k = crop + unit;
      harvest.set(k, { crop, unit, n: (harvest.get(k)?.n ?? 0) + f.qty });
    }
    const [paid, wrote] = [covers(d.money, p.before.from), covers(d.produce, p.before.from)];
    return {
      m, milkDays: producePerDay(d.animals, d.produce, 'milk', daysIn(from, today)).filter(Boolean).length, eggDays: producePerDay(d.animals, d.produce, 'eggs', daysIn(from, today)).filter(Boolean).length, milk: made('milk', from, today), eggs: made('eggs', from, today), milkers, harvest: [...harvest.values()],
      up: { profit: paid && was.profit > 0 ? pct(m.profit, was.profit) : null, income: paid ? pct(m.income, was.income) : null, milk: wrote ? pct(made('milk', from, today), made('milk', p.before.from, p.before.to)) : null, eggs: wrote ? pct(made('eggs', from, today), made('eggs', p.before.from, p.before.to)) : null },
    };
  }, [d, from, today, p]);
  const h = useMemo(() => herd(d, today), [d, today]);
  const kinds = Object.entries(SPECIES).filter(([k]) => k !== 'other').flatMap(([k, s]) => { const of = h.active.filter((a) => a.species === k); return of.length ? [{ animal: of[0], label: t(s.label), count: sum(of.map((a) => a.count)) }] : []; }).slice(0, 6);
  const months = lastMonths(12, today), by = moneyByMonth(d.money, months), start = Math.min(6, Math.max(0, by.findIndex((m) => m.income || m.expense)));
  const name = (id: string) => d.animals.find((a) => a.id === id)?.name ?? '';
  const csv = (what: string, rows: (string | number | undefined)[][]) => download(`shamba-pro-${what}-${today}.csv`, toCSV(rows));
  const files: [string, () => void][] = [
    [t('Money'), () => csv('money', [['Date', 'In or out', 'Category', 'Amount', 'Currency', 'Who', 'Notes'], ...r.m.rows.sort((a, b) => a.date.localeCompare(b.date)).map((m) => [m.date, m.kind, m.category, m.amount, farm!.currency, m.party, m.notes])])],
    [t('Milk and eggs'), () => csv('milk-and-eggs', [['Date', 'Animal', 'Morning', 'Evening'], ...d.produce.filter((x) => x.date >= from && x.date <= today).sort((a, b) => a.date.localeCompare(b.date)).map((x) => [x.date, name(x.animal_id), x.am, x.pm])])],
    [t('Animals'), () => csv('animals', [['Name', 'Tag', 'Kind', 'Breed', 'Sex', 'Born', 'Number', 'Place', 'Status', 'Left on', 'Given to'], ...d.animals.map((a) => [a.name, a.tag, a.species, a.breed, a.sex, a.born, a.count, a.place, a.status, a.left_on, a.given_to ?? a.moved_to])])],
    [t('Stock'), () => { const l = stockLevels(d.moves); csv('stock', [['Item', 'Category', 'In stock', 'Unit', 'Expires'], ...d.items.map((i) => [i.name, i.category, l.get(i.id) ?? 0, i.unit, i.expires_on])]); }],
    [t('Health'), () => csv('health', [['Date', 'Animal', 'Type', 'For', 'Cost', 'Notes'], ...d.health.filter((x) => x.date >= from).sort((a, b) => a.date.localeCompare(b.date)).map((x) => [x.date, name(x.animal_id), x.type, x.title, x.cost, x.notes])])],
  ];
  const income = byCategory(r.m.rows, 'income'), expense = byCategory(r.m.rows, 'expense');
  const than = span === 'month' ? t('against the same day last month') : span === '3' ? t('against the 3 months before') : span === 'year' ? t('against the same day last year') : t('against the 12 months before');
  const none = <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('No records in this time.')}</p>;
  const says = insights(d, farm, today);
  return (
    <Page title={t('Reports')} actions={<><Button onClick={() => setShare(true)}><Share2 size={18} />{t('Share with a programme')}</Button><Button look="plain" onClick={() => print()}><Printer size={18} />{t('Print')}</Button></>}>
      <div className="noprint mb-4 flex"><Choice label={t('Time')} value={span} onChange={setSpan} options={[{ id: 'month', label: t('This month') }, { id: '3', label: t('3 months') }, { id: '12', label: t('12 months') }, { id: 'year', label: t('This year') }]} /></div>
      <div className="space-y-10">
        <section className="lift overflow-hidden rounded-3xl border border-line bg-panel">
          <header className="printcolour flex flex-wrap items-center gap-4 bg-linear-to-br from-[#176043] to-[#0b3425] p-5 text-[#f3f8ef] sm:p-7">
            <Logo size={52} /><div className="min-w-0 flex-1"><p className="text-[15px] opacity-85">{t('Farm report')}</p><h2 className="text-[28px] font-bold sm:text-[36px]">{farm!.name}</h2>{farm!.place && <p className="opacity-85">{farm!.place}</p>}</div>
            <p className="num basis-full text-[15px] opacity-85 sm:basis-auto">{date(from, 'long')} – {date(today, 'long')}</p>
          </header>
          <div className="p-4 sm:p-6"><Stats>
            <Stat look="leaf" label={r.m.profit < 0 ? t('Loss') : t('Profit')} value={money(r.m.profit, true)}><Change value={r.up.profit} than={than} /></Stat>
            <Stat label={t('Money in')} value={money(r.m.income, true)}><Change value={r.up.income} than={than} /></Stat>
            <Stat label={t('Milk')} value={`${Math.round(r.milk).toLocaleString('en-GB')} L`}>{r.up.milk === null ? <span className="opacity-80">{t('{n} a day', { n: `${round(r.milk / Math.max(1, r.milkDays))} L` })}</span> : <Change value={r.up.milk} than={than} />}</Stat>
            <Stat label={t('Eggs')} value={r.eggs.toLocaleString('en-GB')}>{r.up.eggs === null ? <span className="opacity-80">{t('{n} a day', { n: Math.round(r.eggs / Math.max(1, r.eggDays)) })}</span> : <Change value={r.up.eggs} than={than} />}</Stat>
          </Stats></div>
        </section>
        {h.total > 0 && <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr] lg:gap-4">
          <div className="printcolour lift flex min-h-60 flex-col rounded-3xl bg-linear-to-b from-[#dceff5] via-[#dff0d8] via-55% to-[#9fcf83] p-5 text-[#10261c]"><h2 className="text-[20px] font-bold">{t('{n} on the farm', { n: h.total.toLocaleString('en-GB') })}</h2>{kinds.length > 0 && <Livestock kinds={kinds} />}</div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
            <div className="lift flex flex-wrap items-center gap-4 rounded-3xl bg-linear-to-br from-[#176043] to-[#0b3425] p-5 text-[#f3f8ef]"><span><Ring value={h.covered / h.total} size={72} width={8}><b className="num">{Math.round((h.covered / h.total) * 100)}%</b></Ring></span><span className="font-semibold">{t('Vaccinated this year')}</span></div>
            <Stat label={t('Passed on to other families')} value={h.given} look="amber" className="!min-h-28" />
          </div>
        </div>}
        {says.length > 0 && <Section title={t('What your records say')}><Says list={says} /></Section>}
        {by.some((m) => m.income || m.expense) && <Section title={t('Month by month')}><div className="lift rounded-3xl border border-line bg-panel p-4 sm:p-6"><Columns title={t('Month by month')} labels={months.slice(start).map(month)} series={[{ name: t('Money in'), values: by.slice(start).map((m) => m.income) }, { name: t('Money out'), values: by.slice(start).map((m) => m.expense) }]} format={(n) => money(n)} height={230} /></div></Section>}
        <div className="grid gap-10 lg:grid-cols-2">
          <Section title={t('Where money came from')}>{income.length ? <Shares rows={income.map((x) => ({ label: t(x.category), value: x.amount }))} format={(n) => money(n)} /> : none}</Section>
          <Section title={t('Where money went')}>{expense.length ? <Shares rows={expense.map((x) => ({ label: t(x.category), value: x.amount }))} format={(n) => money(n)} /> : none}</Section>
          <Section title={t('Best milkers')}>{r.milkers.length ? <List>{r.milkers.slice(0, 8).map((x) => <Row key={x.a.id} href={`/animals/view?id=${x.a.id}`} lead={<AnimalPic animal={x.a} />} title={x.a.name} sub={t('{n} L in all', { n: Math.round(x.litres).toLocaleString('en-GB') })} end={t('{n} L a day', { n: round(x.litres / x.days) })} />)}</List> : none}</Section>
          <Section title={t('Harvests')}>{r.harvest.length ? <List>{r.harvest.map((x) => <Row key={x.crop + x.unit} title={t(x.crop)} end={`${round(x.n, 2).toLocaleString('en-GB')} ${unit(x.unit, x.n)}`} />)}</List> : none}</Section>
        </div>
        <Section title={t('Download for Excel')} className="noprint"><div className="flex flex-wrap gap-2">{files.map(([label, go]) => <Button key={label} look="plain" small onClick={go}><Download size={17} />{label}</Button>)}</div></Section>
      </div>
      {share && <ShareSummary onClose={() => setShare(false)} />}
    </Page>
  );
}
