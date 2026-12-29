'use client';
import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowUpDown, Download, FileUp, MapPinned, Printer, Search, TriangleAlert } from 'lucide-react';
import { sum } from '@/lib/calc';
import { parseDay } from '@/lib/dates';
import { home } from '@/lib/db';
import { DISTRICTS } from '@/lib/districts';
import { formatMoney, useFarm } from '@/lib/farm';
import { download, toCSV } from '@/lib/files';
import { useT } from '@/lib/i18n';
import { FLAGS, look, overall, readShared, sampleFarms, type Look } from '@/lib/programme';
import { SPECIES } from '@/lib/options';
import type { Animal, Species } from '@/lib/types';
import { Columns } from '@/components/charts';
import { DistrictMap } from '@/components/district-map';
import { AnimalPic, Ring } from '@/components/pics';
import { Change, Meter, Stat, Stats } from '@/components/stat';
import { Button, Choice, Figure, Page, Pill, Section, Sheet, useToast } from '@/components/ui';

const pc = (n: number | null) => (n === null ? '–' : `${Math.round(n * 100)}%`);
type By = 'farms' | 'milk' | 'cover';
type Sort = 'farm' | 'district' | 'animals' | 'milk' | 'kept' | 'cover' | 'last';

export default function Programme() {
  const { today } = useFarm();
  const { t, date, month, lang } = useT();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const real = useLiveQuery(() => home.shared.toArray(), []);
  const [view, setView] = useState<'real' | 'sample' | null>(null);
  const [place, setPlace] = useState<string>();
  const [who, setWho] = useState<'all' | 'woman' | 'youth' | 'visit'>('all');
  const [by, setBy] = useState<By>('farms');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ on: Sort; down: boolean }>({ on: 'milk', down: true });
  const [limit, setLimit] = useState(12);
  const [open, setOpen] = useState<Look | null>(null);
  const mode = view ?? (real?.length ? 'real' : 'sample'), sample = mode === 'sample';
  const all = useMemo(() => (sample ? sampleFarms(today) : real ?? []).map((s) => look(s, today)), [sample, real, today]);
  const inPlace = all.filter((x) => !place || x.s.district === place);
  const farms = inPlace.filter((x) => who === 'all' || (who === 'woman' ? x.s.lead === 'woman' : who === 'youth' ? x.s.youth : x.flags.length > 0));
  const o = useMemo(() => overall(farms, today), [farms, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const cash = (n: number, cur = o.currency) => formatMoney(cur, Math.round(n), true);
  const groups = useMemo(() => {
    const m = new Map<string, Look[]>();
    for (const x of all) if (x.s.district && (who === 'all' || (who === 'woman' ? x.s.lead === 'woman' : who === 'youth' ? x.s.youth : x.flags.length > 0))) m.set(x.s.district, [...(m.get(x.s.district) ?? []), x]);
    return m;
  }, [all, who]);
  const measure = (xs: Look[]) => {
    if (by === 'farms') return xs.length;
    if (by === 'milk') { const w = xs.filter((x) => x.s.milk); return w.length ? sum(w.map((x) => x.milk)) / w.length : 0; }
    const w = xs.filter((x) => x.s.animals); return w.length ? (sum(w.map((x) => x.s.animals!.vaccinated)) / Math.max(1, sum(w.map((x) => x.s.animals!.total)))) * 100 : 0;
  };
  const show = (n: number) => (by === 'farms' ? t('{n} farms', { n }) : by === 'milk' ? t('{n} L a farm', { n: Math.round(n).toLocaleString('en-GB') }) : t('{n}% vaccinated', { n: Math.round(n) }));
  const values = new Map([...groups].map(([k, xs]) => [k, measure(xs)]));
  const ranked = [...values].sort((a, b) => b[1] - a[1]);
  const offMap = all.filter((x) => !DISTRICTS.some((d) => d[0] === x.s.district)).length;
  const key: Record<Sort, (x: Look) => string | number> = { farm: (x) => x.s.farm, district: (x) => x.s.district ?? '', animals: (x) => x.s.animals?.total ?? -1, milk: (x) => (x.s.milk ? x.milk : -1), kept: (x) => (x.s.money ? x.kept : -1e15), cover: (x) => x.cover ?? -1, last: (x) => x.s.last_record ?? '' };
  const rows = farms.filter((x) => `${x.s.farm} ${x.s.district ?? ''} ${x.s.group ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => { const [m, n] = [key[sort.on](a), key[sort.on](b)]; return (typeof m === 'number' ? m - (n as number) : m.localeCompare(n as string)) * (sort.down ? -1 : 1); });
  const visit = farms.filter((x) => x.flags.length).sort((a, b) => b.flags.length - a.flags.length || (a.s.last_record ?? '').localeCompare(b.s.last_record ?? ''));
  const lastMonth = o.months[10];
  const longMonth = lang === 'lg' ? `${month(lastMonth)} ${lastMonth.slice(0, 4)}` : parseDay(`${lastMonth}-01`).toLocaleDateString(lang === 'sw' ? 'sw-KE' : 'en-GB', { month: 'long', year: 'numeric' });

  const add = async (files: File[]) => {
    let good = 0;
    for (const f of files) {
      try {
        if (f.size > 1e6) throw new Error('too big');
        const s = readShared(await f.text()), old = await home.shared.get(s.id);
        if (!old || old.made_on <= s.made_on) await home.shared.put(s);
        good++;
      } catch (e) { console.warn('Skipped a file', e); }
    }
    if (good) { setView('real'); setPlace(undefined); setWho('all'); }
    toast(good === files.length ? t('{n} farms added', { n: good }) : t('{n} added. {m} were not farm summaries.', { n: good, m: files.length - good }));
  };
  const csv = () => download(`${sample ? 'SAMPLE-' : ''}programme-${today}.csv`, toCSV([
    ...(sample ? [['SAMPLE DATA: every farm here is invented']] : []),
    ['Farm', 'District', 'Group', 'Run by', '35 or younger', 'People', 'Acres', 'Animals', 'Vaccinated', 'Passed on', `Milk in ${lastMonth} (L)`, 'Currency', 'Money in a month', 'Money out a month', 'Last record', 'Summary made', 'To look at'],
    ...rows.map((x) => [x.s.farm, x.s.district, x.s.group, x.s.lead, x.s.youth ? 'yes' : '', x.s.household, x.s.acres, x.s.animals?.total, x.s.animals?.vaccinated, x.s.animals?.given, x.s.milk ? (x.s.months[10] === lastMonth ? x.milk : '') : '', x.s.money ? x.s.currency : '', x.s.money ? Math.round(x.income) : '', x.s.money ? Math.round(x.expense) : '', x.s.last_record, x.s.made_on, x.flags.map((f) => FLAGS[f]).join('; ')]),
  ]));
  const head = (on: Sort, label: string, right = true) => (
    <th key={on} aria-sort={sort.on === on ? (sort.down ? 'descending' : 'ascending') : 'none'} className={`px-3 py-2 ${right ? 'text-right' : 'text-left'}`}>
      <button type="button" onClick={() => setSort({ on, down: sort.on === on ? !sort.down : right })} className={`inline-flex min-h-10 items-center gap-1 font-semibold ${sort.on === on ? 'text-ink' : 'text-mute'}`}>{label}<ArrowUpDown size={14} className="noprint shrink-0" /></button>
    </th>
  );
  const flags = (x: Look) => x.flags.map((f) => <Pill key={f} tone={f === 'quiet' ? 'plain' : 'warn'}>{t(FLAGS[f])}</Pill>);

  return (
    <Page title={t('Programme')} sub={t('Every farm you support, on one screen')} actions={<><Button onClick={() => file.current!.click()}><FileUp size={18} />{t('Add farm summaries')}</Button><Button look="plain" onClick={csv}><Download size={18} />{t('Download for Excel')}</Button><Button look="plain" onClick={() => { flushSync(() => setLimit(rows.length)); print(); }}><Printer size={18} />{t('Print')}</Button></>}>
      <input ref={file} type="file" multiple accept="application/json,.json" className="hidden" onChange={async (e) => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) await add(fs); }} />
      {sample && <p className="printcolour mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-sun px-5 py-3.5 font-semibold text-onsun"><TriangleAlert size={20} className="shrink-0" /><span className="min-w-0 flex-1">{t('Sample programme: every farm, name and figure here is invented.')}</span></p>}
      <div className="noprint mb-5 flex flex-wrap items-center gap-3">
        {!!real?.length && <Choice label={t('Which farms')} value={mode} onChange={(v) => { setView(v); setPlace(undefined); }} options={[{ id: 'real', label: t('My farms') }, { id: 'sample', label: t('Sample') }]} />}
        <Choice label={t('Show')} value={who} onChange={setWho} options={[{ id: 'all', label: t('All farms') }, { id: 'woman', label: t('Run by women') }, { id: 'youth', label: t('35 or younger') }, { id: 'visit', label: t('To visit') }]} />
        <label className="min-w-44"><span className="sr-only">{t('District')}</span><select className="field !rounded-full" value={place ?? ''} onChange={(e) => setPlace(e.target.value || undefined)}><option value="">{t('All districts')}</option>{[...new Set(all.map((x) => x.s.district).filter(Boolean))].sort().map((x) => <option key={x}>{x}</option>)}</select></label>
      </div>

      <div className="space-y-10">
        <Stats>
          <Stat look="deep" label={t('Farms')} value={<span className="text-[34px] sm:text-[46px]">{o.farms}</span>}><span className="opacity-85">{o.people > 0 ? t('{n} people at home on them', { n: o.people.toLocaleString('en-GB') }) : t('{n} districts', { n: new Set(farms.map((x) => x.s.district).filter(Boolean)).size })}</span></Stat>
          <Stat look="leaf" label={t('Milk in {month}', { month: longMonth })} value={`${o.milk[10].toLocaleString('en-GB')} L`} spark={sum(o.milk) ? o.milk : undefined}><Change value={o.milkChange} than={t('against the month before')} /></Stat>
          <Stat label={t('Left over, a farm a month')} value={o.kept === null ? '–' : cash(o.kept)}><span className="opacity-80">{o.income === null ? t('No farm has shared money yet') : t('After costs, from {n} farms that share money', { n: o.sharesMoney })}</span></Stat>
          <Stat look="amber" label={t('Animals')} value={o.animals.toLocaleString('en-GB')}><span className="opacity-80">{t('{n} passed on to other families', { n: o.given })}</span></Stat>
        </Stats>

        <section className="printcolour lift grid gap-6 rounded-3xl bg-linear-to-br from-[#14503a] to-[#0a2a1e] p-5 text-[#f3f8ef] sm:grid-cols-3 sm:p-7">
          {([[o.cover, t('Animals vaccinated this year')], [o.women, t('Farms run by women')], [o.farms ? o.youth / o.farms : null, t('Farms run by people 35 or younger')]] as const).map(([v, label]) => <div key={label} className="flex items-center gap-4"><Ring value={v ?? 0} size={84} width={9}><b className="num font-display text-[19px]">{pc(v)}</b></Ring><span className="font-semibold">{label}</span></div>)}
        </section>

        <Section title={t('Where the farms are')} action={<Choice label={t('Show on the map')} value={by} onChange={setBy} options={[{ id: 'farms', label: t('Farms') }, { id: 'milk', label: t('Milk') }, { id: 'cover', label: t('Vaccinated') }]} />}>
          <div className="lift grid gap-6 printside rounded-3xl border border-line bg-panel p-4 sm:p-6 lg:grid-cols-[1.25fr_1fr]">
            <DistrictMap values={values} format={show} picked={place} onPick={setPlace} label={t('Where the farms are')} />
            <div className="min-w-0">
              {ranked.length ? <ul className="printflow max-h-[560px] space-y-1 overflow-y-auto">{ranked.map(([name, v]) => (
                <li key={name}><button type="button" aria-pressed={place === name} onClick={() => setPlace(place === name ? undefined : name)} className={`w-full rounded-2xl px-3 py-2.5 text-left hover:bg-soft ${place === name ? 'bg-soft ring-2 ring-ink' : ''}`}>
                  <span className="mb-1.5 flex justify-between gap-3"><span className="font-semibold">{name}</span><span className="num">{show(v)}</span></span><Meter value={v / (by === 'cover' ? 100 : ranked[0][1] || 1)} label={show(v)} />
                </button></li>))}</ul> : <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('No district has been given for these farms.')}</p>}
              {offMap > 0 && <p className="mt-3 text-[15px] text-mute">{t('{n} farms are not on the map: no district was given, or it is outside Uganda.', { n: offMap })}</p>}
            </div>
          </div>
        </Section>

        {sum(o.milk) > 0 && <Section title={t('Milk from all farms, month by month')}><div className="lift rounded-3xl border border-line bg-panel p-4 sm:p-6">
          <Columns title={t('Milk from all farms, month by month')} labels={o.months.map(month)} series={[{ name: t('Milk'), values: o.milk }]} format={(n) => `${n.toLocaleString('en-GB')} L`} height={240} />
          {o.upToDate < o.milkFarms && <p className="mt-3 text-[15px] text-mute">{t('{n} of {all} farms have sent figures for {month}.', { n: o.upToDate, all: o.milkFarms, month: longMonth })}</p>}
        </div></Section>}

        {visit.length > 0 && <Section title={t('Visit these farms first')} action={<span className="num text-mute">{t('{n} farms', { n: visit.length })}</span>}>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visit.slice(0, 6).map((x) => <li key={x.s.id}><button type="button" onClick={() => setOpen(x)} className="lift flex h-full w-full flex-col gap-3 rounded-3xl border border-line bg-panel p-5 text-left transition hover:-translate-y-0.5"><span><span className="block font-display text-[20px] leading-tight font-bold">{x.s.farm}</span><span className="text-[15px] text-mute">{[x.s.district, x.s.group].filter(Boolean).join(' · ')}</span></span><span className="mt-auto flex flex-wrap gap-1.5">{flags(x)}</span></button></li>)}</ul>
          {visit.length > 6 && who !== 'visit' && <Button look="plain" className="noprint mt-4 w-full" onClick={() => { setWho('visit'); setLimit(60); }}>{t('Show all {n}', { n: visit.length })}</Button>}
        </Section>}

        <Section title={t('All farms')}>
          <label className="noprint relative mb-4 block"><span className="sr-only">{t('Search')}</span><Search size={18} className="absolute top-1/2 left-4 -translate-y-1/2 text-mute" /><input className="field !rounded-full !pl-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Farm, district or group')} /></label>
          {rows.length ? <div className="printflow lift overflow-x-auto rounded-3xl border border-line bg-panel" tabIndex={0} role="region" aria-label={t('All farms')}>
            <table className="num w-full min-w-[760px] text-[15px]">
              <thead className="bg-soft"><tr>{head('farm', t('Farm'), false)}{head('district', t('District'), false)}{head('animals', t('Animals'))}{head('milk', t('Milk a month'))}{head('kept', t('Left over a month'))}{head('cover', t('Vaccinated'))}{head('last', t('Last record'))}</tr></thead>
              <tbody>{rows.slice(0, limit).map((x) => <tr key={x.s.id} className="border-t border-line hover:bg-soft">
                <td className="px-3 py-2"><button type="button" onClick={() => setOpen(x)} className="min-h-11 text-left font-semibold underline decoration-line decoration-2 underline-offset-4 hover:decoration-leaf">{x.s.farm}</button></td>
                <td className="px-3 py-2">{x.s.district ?? '–'}</td><td className="px-3 py-2 text-right">{x.s.animals?.total.toLocaleString('en-GB') ?? '–'}</td>
                <td className="px-3 py-2 text-right">{x.s.milk ? `${x.milk.toLocaleString('en-GB')} L` : '–'}</td><td className={`px-3 py-2 text-right ${x.s.money && x.kept < 0 ? 'font-semibold text-clay' : ''}`}>{x.s.money ? cash(x.kept, x.s.currency) : '–'}</td>
                <td className="px-3 py-2 text-right">{pc(x.cover)}</td><td className="px-3 py-2 text-right whitespace-nowrap">{x.s.last_record ? date(x.s.last_record) : '–'}</td></tr>)}</tbody>
            </table>
          </div> : <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('Nothing matches.')}</p>}
          {rows.length > limit && <Button look="plain" className="noprint mt-4 w-full" onClick={() => setLimit(limit + 60)}>{t('Show more')}</Button>}
        </Section>

        <section className="noprint rounded-3xl bg-soft p-6 sm:p-8">
          <h2 className="flex items-center gap-3 text-[22px] font-bold"><MapPinned className="shrink-0 text-leaf" />{t('How farms get here')}</h2>
          <ol className="mt-4 grid gap-4 sm:grid-cols-3">{[t('The farmer opens Reports and taps Share with a programme.'), t('They choose what you may see: animals, milk, money. Then they send you the file.'), t('You add the files here. A newer one replaces the older one from the same farm.')].map((x, i) => <li key={x} className="flex gap-3"><b className="num grid size-9 shrink-0 place-items-center rounded-full bg-deep text-ondeep">{i + 1}</b><span className="pt-1">{x}</span></li>)}</ol>
          <p className="mt-4 text-[15px] text-mute">{t('The files stay on this device only.')}</p>
        </section>
      </div>
      {open && <FarmSheet x={open} sample={sample} flags={flags(open)} onClose={() => setOpen(null)} />}
    </Page>
  );
}

function FarmSheet({ x, sample, flags, onClose }: { x: Look; sample: boolean; flags: React.ReactNode; onClose: () => void }) {
  const { t, date, month } = useT();
  const toast = useToast();
  const s = x.s, no = <p className="rounded-2xl bg-soft px-4 py-3 text-mute">{t('Not shared')}</p>;
  return (
    <Sheet title={s.farm} onClose={onClose} footer={!sample && <Button look="danger" className="w-full" onClick={async () => { await home.shared.delete(s.id); onClose(); toast(t('Deleted'), () => { home.shared.put(s); }); }}>{t('Take this farm out')}</Button>}>
      <p className="text-mute">{[s.district, s.group, s.lead && (s.lead === 'woman' ? t('Run by a woman') : t('Run by a man')), s.youth && t('35 or younger'), s.household && t('{n} people at home', { n: s.household }), t('{n} acres', { n: s.acres })].filter(Boolean).join(' · ')}</p>
      {sample && <p className="mt-2"><Pill tone="warn">{t('Invented farm')}</Pill></p>}
      {x.flags.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{flags}</div>}
      <h3 className="mt-6 mb-2 text-lg font-bold">{t('Animals')}</h3>
      {s.animals ? <><ul className="grid grid-cols-3 gap-2">{(Object.entries(s.animals.by) as [Species, number][]).map(([k, n]) => <li key={k} className="rounded-2xl bg-soft p-3 text-center"><span className="flex justify-center"><AnimalPic animal={{ species: k, name: t(SPECIES[k].label) } as Animal} size={72} className="" /></span><b className="num block text-lg">{n.toLocaleString('en-GB')}</b><span className="text-[14px] text-mute">{t(SPECIES[k].label)}</span></li>)}</ul>
        <div className="mt-4"><div className="mb-1.5 flex justify-between gap-3"><span>{t('Vaccinated this year')}</span><b className="num">{pc(x.cover)}</b></div><Meter value={x.cover ?? 0} tone={(x.cover ?? 1) < 0.5 ? 'warn' : 'good'} label={pc(x.cover)} /></div>
        <p className="mt-3">{t('{n} passed on to other families', { n: s.animals.given })}</p></> : no}
      <h3 className="mt-6 mb-2 text-lg font-bold">{t('Milk')}</h3>
      {s.milk ? <Columns title={t('Milk')} labels={s.months.slice(0, 11).map(month)} series={[{ name: t('Milk'), values: s.milk.slice(0, 11) }]} format={(n) => `${n.toLocaleString('en-GB')} L`} height={170} /> : no}
      <h3 className="mt-6 mb-2 text-lg font-bold">{t('Money, a month')}</h3>
      {s.money ? <dl className="grid grid-cols-2 gap-4"><Figure label={t('Money in')} value={formatMoney(s.currency, Math.round(x.income), true)} /><Figure label={t('Money out')} value={formatMoney(s.currency, Math.round(x.expense), true)} /></dl> : no}
      <p className="mt-6 text-[15px] text-mute">{t('Summary made {date}.', { date: date(s.made_on, 'long') })}{s.last_record && ` ${t('Last record {date}.', { date: date(s.last_record, 'long') })}`}</p>
    </Sheet>
  );
}
