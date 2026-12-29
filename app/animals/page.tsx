'use client';
import { useState } from 'react';
import { Search } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { ageParts, heldUntil, sum } from '@/lib/calc';
import { SPECIES } from '@/lib/options';
import { AnimalPic } from '@/components/pics';
import { useForms } from '@/components/forms';
import { Button, Choice, Empty, List, Page, Pill, Row } from '@/components/ui';

export default function Animals() {
  const { d, today } = useFarm();
  const { t, date } = useT();
  const forms = useForms();
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');
  const active = d.animals.filter((a) => a.status === 'active');
  const pool = kind === 'gone' ? d.animals.filter((a) => a.status !== 'active') : active.filter((a) => kind === 'all' || a.species === kind);
  const list = pool.filter((a) => `${a.name} ${a.tag ?? ''} ${a.breed ?? ''} ${a.place ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.species.localeCompare(b.species) || (a.tag ?? a.name).localeCompare(b.tag ?? b.name, undefined, { numeric: true }));
  const kinds = Object.entries(SPECIES).filter(([k]) => active.some((a) => a.species === k));
  const hasGone = active.length < d.animals.length;
  return (
    <Page title={t('Animals')} sub={t('{n} on the farm', { n: sum(active.map((a) => a.count)) })} actions={<Button onClick={() => forms.animal()}>{t('Add an animal')}</Button>}>
      {!d.animals.length ? (
        <Empty title={t('No animals yet')} text={t('Add each cow, goat or sheep by name and tag, or a whole flock at once.')}><Button onClick={() => forms.animal()}>{t('Add an animal')}</Button></Empty>
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <Choice label={t('Kind of animal')} value={kind} onChange={setKind} options={[{ id: 'all', label: t('All') }, ...kinds.map(([id, s]) => ({ id, label: t(s.label) })), ...(hasGone ? [{ id: 'gone', label: t('Sold or died') }] : [])]} />
            <label className="relative min-w-52 flex-1"><span className="sr-only">{t('Search')}</span><Search size={18} className="absolute top-1/2 left-4 -translate-y-1/2 text-mute" />
              <input className="field !rounded-full !pl-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Name, tag, breed or place')} /></label>
          </div>
          {list.length ? (
            <List>
              {list.map((a) => {
                const age = a.born && ageParts(a.born, today);
                const held = heldUntil(a.id, d.health, today, 'milk');
                const due = d.breeding.find((b) => b.animal_id === a.id && b.outcome === 'waiting');
                return <Row key={a.id} href={`/animals/view?id=${a.id}`} lead={<AnimalPic animal={a} />}
                  title={<span className="flex flex-wrap items-center gap-2">{a.name}{a.count > 1 && <span className="num text-mute">× {a.count}</span>}
                    {a.status !== 'active' ? <Pill>{a.status === 'sold' ? t('Sold') : t('Died')}{a.left_on && ` ${date(a.left_on)}`}</Pill> : <>
                      {held && <Pill tone="bad">{t('Hold until {date}', { date: date(held) })}</Pill>}{due && <Pill tone="warn">{t('Pregnant')}</Pill>}</>}</span>}
                  sub={[a.tag, a.breed || t(SPECIES[a.species].label), a.place].filter(Boolean).join(' · ')} end={age && t(`{n} ${age.unit}`, { n: age.n })} />;
              })}
            </List>
          ) : <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('Nothing matches.')}</p>}
        </>
      )}
    </Page>
  );
}
