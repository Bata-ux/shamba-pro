'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Syringe } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { ageParts, heldUntil, round, sum } from '@/lib/calc';
import { givers, herd } from '@/lib/insight';
import { SPECIES } from '@/lib/options';
import { AnimalPic, Livestock, Ring } from '@/components/pics';
import { useForms } from '@/components/forms';
import { Parts, Stat, Stats } from '@/components/stat';
import { Button, Choice, Empty, Page, Pill } from '@/components/ui';

export default function Animals() {
  const { d, today } = useFarm();
  const { t, date } = useT();
  const forms = useForms();
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(60);
  const h = useMemo(() => herd(d, today), [d, today]);
  const gives = useMemo(() => new Map([...givers(d, 'milk', today), ...givers(d, 'eggs', today)].map((x) => [x.animal.id, x.avg])), [d, today]);
  const weight = useMemo(() => new Map([...d.weights].sort((a, b) => a.date.localeCompare(b.date)).map((w) => [w.animal_id, w.kg])), [d.weights]);
  const active = h.active;
  const pool = kind === 'gone' ? d.animals.filter((a) => a.status !== 'active') : active.filter((a) => (kind === 'all' ? true : kind === 'novax' ? !h.vaccinated.has(a.id) : a.species === kind));
  const list = pool.filter((a) => `${a.name} ${a.tag ?? ''} ${a.breed ?? ''} ${a.place ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.species.localeCompare(b.species) || (a.tag ?? a.name).localeCompare(b.tag ?? b.name, undefined, { numeric: true }));
  const kinds = Object.entries(SPECIES).filter(([k]) => active.some((a) => a.species === k));
  const shown = kinds.filter(([k]) => k !== 'other').slice(0, 6).map(([k, s]) => { const of = active.filter((a) => a.species === k); return { animal: of[0], label: t(s.label), count: sum(of.map((a) => a.count)) }; });
  const hasGone = active.length < d.animals.length, cover = h.total ? h.covered / h.total : 0;
  const left = { sold: t('Sold'), dead: t('Died'), given: t('Passed on'), moved: t('Moved'), active: '' };
  return (
    <Page title={t('Animals')} sub={t('{n} on the farm', { n: h.total })} actions={<><Button onClick={() => forms.animal()}>{t('Add an animal')}</Button>{active.length > 1 && <Button look="plain" onClick={forms.herdHealth}><Syringe size={18} />{t('Treat many animals')}</Button>}</>}>
      {!d.animals.length ? (
        <Empty title={t('No animals yet')} text={t('Add each cow, goat or sheep by name and tag, or a whole flock at once.')}><Button onClick={() => forms.animal()}>{t('Add an animal')}</Button></Empty>
      ) : (
        <>
          {h.total > 0 && <div className="mb-8 grid gap-3 lg:grid-cols-[1.5fr_1fr] lg:gap-4">
            <div className="lift flex min-h-64 flex-col rounded-3xl bg-linear-to-b from-[#dceff5] via-[#dff0d8] via-55% to-[#9fcf83] p-5 text-[#10261c]">
              <span className="text-[15px] font-semibold opacity-85">{t('Your herd and flock')}</span>
              {shown.length > 0 && <Livestock kinds={shown} />}
            </div>
            <Stats className="">
              <button type="button" onClick={() => setKind(kind === 'novax' ? 'all' : 'novax')} disabled={h.covered === h.total} className="lift col-span-2 flex items-center gap-4 rounded-3xl bg-linear-to-br from-[#176043] to-[#0b3425] p-5 text-left text-[#f3f8ef] transition enabled:hover:brightness-110">
                <Ring value={cover} size={84} width={9}><b className="num font-display text-[19px]">{Math.round(cover * 100)}%</b></Ring>
                <span className="min-w-0"><span className="block font-display text-[20px] leading-tight font-bold">{t('Vaccinated this year')}</span><span className="mt-1 block text-[15px] opacity-85">{h.covered === h.total ? t('Every animal is covered') : t('{n} still to vaccinate. Tap to see them.', { n: h.total - h.covered })}</span></span>
              </button>
              <Stat label={t('Giving milk')} value={h.milking} look="leaf" className="!min-h-28" /><Stat label={t('Pregnant')} value={h.expecting} look="amber" className="!min-h-28" />
            </Stats>
            {h.female + h.male + h.young + h.unsure > 0 && <div className="lift rounded-3xl border border-line bg-panel p-5 lg:col-span-2"><Parts label={t('The herd by age and sex')} parts={[{ label: t('Females'), value: h.female }, { label: t('Young, under a year'), value: h.young }, { label: t('Males'), value: h.male }, { label: t('Sex not recorded'), value: h.unsure }]} /><p className="mt-2 text-[14px] text-mute">{t('Flocks of birds are not counted here.')}{h.given > 0 && ` ${t('Passed on to other families so far: {n}', { n: h.given })}`}</p></div>}
          </div>}
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <Choice label={t('Kind of animal')} value={kind} onChange={setKind} options={[{ id: 'all', label: t('All') }, ...kinds.map(([id, s]) => ({ id, label: t(s.label) })), ...(h.covered < h.total ? [{ id: 'novax', label: t('To vaccinate') }] : []), ...(hasGone ? [{ id: 'gone', label: t('No longer here') }] : [])]} />
            <label className="relative min-w-52 flex-1"><span className="sr-only">{t('Search')}</span><Search size={18} className="absolute top-1/2 left-4 -translate-y-1/2 text-mute" />
              <input className="field !rounded-full !pl-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Name, tag, breed or place')} /></label>
          </div>
          {list.length ? (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
              {list.slice(0, limit).map((a) => {
                const age = a.born && ageParts(a.born, today), here = a.status === 'active';
                const held = here && SPECIES[a.species].gives && heldUntil(a.id, d.health, today, 'milk');
                const facts = [age && [t('Age'), t(`{n} ${age.unit}`, { n: age.n })], gives.has(a.id) && [SPECIES[a.species].gives === 'eggs' ? t('Eggs a day') : t('Milk a day'), `${round(gives.get(a.id)!)}${SPECIES[a.species].gives === 'eggs' ? '' : ' L'}`], weight.has(a.id) && [t('Weight'), `${weight.get(a.id)} kg`]].filter(Boolean) as string[][];
                return (
                  <li key={a.id}><Link href={`/animals/view?id=${a.id}`} className="lift flex h-full flex-col overflow-hidden rounded-3xl border border-line bg-panel transition hover:-translate-y-0.5">
                    <span className="flex items-center gap-4 p-4">
                      <AnimalPic animal={a} size={92} className={here ? 'bg-linear-to-b from-[#dceff5] to-[#b9dd9f]' : 'bg-soft grayscale'} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-[21px] leading-tight font-bold break-words">{a.name}{a.count > 1 && <span className="num text-mute"> × {a.count}</span>}</span>
                        <span className="mt-0.5 block text-[15px] break-words text-mute">{[a.tag, a.breed || t(SPECIES[a.species].label), a.place].filter(Boolean).join(' · ')}</span>
                        <span className="mt-1.5 flex flex-wrap gap-1.5">
                          {!here ? <Pill>{left[a.status]}{a.left_on && ` ${date(a.left_on)}`}</Pill> : <>
                            {held && <Pill tone="bad">{t('Hold until {date}', { date: date(held) })}</Pill>}{h.pregnant.has(a.id) && <Pill tone="warn">{t('Pregnant')}</Pill>}{h.vaccinated.has(a.id) && <Pill tone="good">{t('Vaccinated')}</Pill>}</>}
                        </span>
                      </span>
                    </span>
                    {facts.length > 0 && <span className="mt-auto flex gap-5 border-t border-line px-4 py-3">{facts.map(([k, v]) => <span key={k} className="min-w-0"><span className="block text-[14px] text-mute">{k}</span><b className="num">{v}</b></span>)}</span>}
                  </Link></li>
                );
              })}
            </ul>
          ) : <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('Nothing matches.')}</p>}
          {list.length > limit && <Button look="plain" className="mt-4 w-full" onClick={() => setLimit(limit + 60)}>{t('Show more')}</Button>}
        </>
      )}
    </Page>
  );
}
