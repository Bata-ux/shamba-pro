'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRightLeft, CircleAlert, Printer } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { patch } from '@/lib/db';
import { whereNow } from '@/lib/farms';
import { ageParts, heldUntil, round, sum, totalOf } from '@/lib/calc';
import { daysBetween, lastDays } from '@/lib/dates';
import { SPECIES } from '@/lib/options';
import { useForms, useRemove } from '@/components/forms';
import { AnimalScene } from '@/components/farm-scene';
import { AnimalPic, portrait } from '@/components/pics';
import { Gone, withId } from '@/components/view';
import { Columns } from '@/components/charts';
import { Button, ButtonLink, Choice, EarTag, Figure, List, Page, Pill, Row, Section, useToast } from '@/components/ui';

export default withId(function AnimalView({ id }) {
  const { d, today, money } = useFarm();
  const { t, date } = useT();
  const forms = useForms();
  const del = useRemove();
  const router = useRouter();
  const toast = useToast();
  const [seen, setSeen] = useState<'photo' | '3d'>('photo');
  const a = d.animals.find((x) => x.id === id);
  const mine = useMemo(() => {
    const by = <X extends { animal_id: string }>(xs: X[]) => xs.filter((x) => x.animal_id === id);
    return { health: by(d.health).sort((x, y) => y.date.localeCompare(x.date)), weights: by(d.weights).sort((x, y) => x.date.localeCompare(y.date)), produce: by(d.produce), breeding: by(d.breeding).sort((x, y) => y.served_on.localeCompare(x.served_on)) };
  }, [d, id]);
  if (!a) return <Gone back="/animals" />;
  const putBack = async () => {
    const on = a.status === 'moved' ? await whereNow(id) : null;
    if (on) return toast(t('{name} is on {farm} now. Open that farm to move it back.', { name: a.name, farm: on.farm.name }));
    await patch('animals', id, { status: 'active', left_on: undefined, given_to: undefined, moved_to: undefined });
  };
  const s = SPECIES[a.species];
  const here = a.status === 'active';
  const age = a.born && ageParts(a.born, today);
  const milkHold = heldUntil(id, d.health, today, 'milk');
  const meatHold = heldUntil(id, d.health, today, 'meat');
  const days = lastDays(30, today);
  const perDay = new Map(mine.produce.map((p) => [p.date, totalOf(p)]));
  const series = days.map((x) => round(perDay.get(x) ?? 0, 2));
  const recorded = days.filter((x) => perDay.has(x) && x !== today);
  const avg = recorded.length ? sum(recorded.map((x) => perDay.get(x)!)) / recorded.length : 0;
  const last = mine.weights.at(-1), before = mine.weights.at(-2);
  const gain = last && before && daysBetween(before.date, last.date) > 0 ? ((last.kg - before.kg) * 1000) / daysBetween(before.date, last.date) : null;
  const waiting = mine.breeding.find((b) => b.outcome === 'waiting');
  const mother = d.animals.find((x) => x.id === a.mother_id);
  const young = d.animals.filter((x) => x.mother_id === id);
  const unit = s.gives === 'eggs' ? '' : ' L';
  return (
    <Page back="/animals" stage={here && a.species !== 'other' && (
      <div className="relative">
        {seen === '3d' ? <AnimalScene animal={a} className="lift h-[260px] rounded-3xl sm:h-[360px]" /> : (
          <div className="lift relative flex h-[260px] items-end justify-center overflow-hidden rounded-3xl bg-linear-to-b from-[#cfe8f2] via-[#e3f1da] via-60% to-[#86bd6b] sm:h-[360px]">
            <span className="absolute inset-x-[28%] bottom-4 h-6 rounded-[50%] bg-[#0b3425]/45 blur-[9px]" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={portrait(a)} alt={t('A picture of this kind of animal')} className="relative mb-5 h-[80%] max-w-[86%] object-contain object-bottom" />
          </div>)}
        <div className="absolute top-3 right-3"><Choice label={t('Picture')} value={seen} onChange={setSeen} options={[{ id: 'photo', label: t('Photo') }, { id: '3d', label: '3D' }]} /></div>
      </div>)}
      title={<span className="flex items-center gap-4"><EarTag animal={a} size={64} /><span className="min-w-0 break-words">{a.name}{a.count > 1 && ` × ${a.count}`}</span></span>}
      sub={[a.breed, t(s.label), a.sex && t(a.sex === 'female' ? 'Female' : 'Male'), a.place].filter(Boolean).join(' · ')}
      actions={here ? <><Button onClick={() => forms.health(id)}>{t('Record health care')}</Button><Button look="plain" onClick={() => forms.weight(id)}>{t('Weigh')}</Button><Button look="plain" onClick={() => forms.animal(a)}>{t('Edit')}</Button></>
        : <Pill>{a.status === 'sold' ? t('Sold') : a.status === 'given' ? t('Passed on') : a.status === 'moved' ? t('Moved') : t('Died')} {a.left_on && date(a.left_on, 'long')}{(a.given_to || a.moved_to) && ` · ${a.given_to ?? a.moved_to}`}</Pill>}>
      <div className="space-y-10">
        {here && (milkHold || meatHold) && (
          <div role="alert" className="flex gap-3 rounded-2xl bg-claysoft px-5 py-4 text-clay">
            <CircleAlert className="mt-0.5 shrink-0" size={22} />
            <div className="font-semibold">
              {milkHold && s.gives && <p>{s.gives === 'eggs' ? t('Do not sell the eggs until after {date}', { date: date(milkHold, 'long') }) : t('Do not sell the milk until after {date}', { date: date(milkHold, 'long') })}</p>}
              {meatHold && <p>{t('Do not slaughter until after {date}', { date: date(meatHold, 'long') })}</p>}
            </div>
          </div>
        )}
        <dl className="grid grid-cols-2 gap-6 lg:grid-cols-4">
          {age && <Figure label={t('Age')} value={t(`{n} ${age.unit}`, { n: age.n })} note={t('Born {date}', { date: date(a.born!, 'long') })} />}
          {last && <Figure label={t('Weight')} value={`${last.kg} kg`} note={gain !== null ? t('{n} g a day since last time', { n: `${gain >= 0 ? '+' : '−'}${Math.abs(Math.round(gain))}` }) : date(last.date)} />}
          {s.gives && avg > 0 && <Figure label={s.gives === 'eggs' ? t('Eggs a day') : t('Milk a day')} value={`${round(avg)}${unit}`} note={t('30-day average')} />}
          {waiting?.due_on && <Figure label={t('Birth expected')} value={date(waiting.due_on)} note={daysBetween(today, waiting.due_on) >= 0 ? t('in {n} days', { n: daysBetween(today, waiting.due_on) }) : t('{n} days late', { n: -daysBetween(today, waiting.due_on) })} />}
        </dl>
        {s.gives && sum(series) > 0 && (
          <Section title={s.gives === 'eggs' ? t('Eggs, last 30 days') : t('Milk, last 30 days')} action={here && <ButtonLink href="/produce" look="quiet" small>{t('Record')}</ButtonLink>}>
            <Columns title={a.name} labels={days.map((x) => date(x))} series={[{ name: s.gives === 'eggs' ? t('Eggs') : t('Milk'), values: series }]} format={(n) => `${n}${unit}`} height={180} />
          </Section>
        )}
        <div className="grid gap-10 lg:grid-cols-2">
          <Section title={t('Health')}>
            {mine.health.length ? <List>{mine.health.map((h) => <Row key={h.id} onClick={() => forms.health(id, h)} title={h.title} sub={[t(h.type), h.notes].filter(Boolean).join(' · ')} end={date(h.date, 'long')} endSub={h.cost ? money(h.cost) : undefined} />)}</List>
              : <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('No health records yet.')}</p>}
          </Section>
          {s.carries && a.sex !== 'male' && (
            <Section title={t('Breeding')} action={here && !waiting && <Button small look="quiet" onClick={() => forms.breeding(a)}>{t('Record breeding')}</Button>}>
              {waiting && here && (
                <div className="mb-3 rounded-2xl bg-ambersoft px-5 py-4">
                  <p className="font-semibold">{t('Served {date}', { date: date(waiting.served_on, 'long') })}{waiting.sire && ` · ${waiting.sire}`}</p>
                  <div className="mt-3 flex flex-wrap gap-2"><Button small onClick={() => forms.birth(a, waiting)}>{t('Record birth')}</Button><Button small look="plain" onClick={() => patch('breeding', waiting.id, { outcome: 'failed', ended_on: today })}>{t('Not pregnant')}</Button><Button small look="quiet" onClick={() => forms.breeding(a, waiting)}>{t('Edit')}</Button></div>
                </div>
              )}
              {mine.breeding.some((b) => b !== waiting || !here) && <List>{mine.breeding.filter((b) => b !== waiting || !here).map((b) => <Row key={b.id} onClick={() => forms.breeding(a, b)} title={b.outcome === 'born' ? t('{n} born', { n: b.young ?? 0 }) : b.outcome === 'failed' ? t('Not pregnant') : t('Pregnant')} sub={b.sire} end={date(b.ended_on ?? b.served_on, 'long')} />)}</List>}
              {!mine.breeding.length && <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('No breeding records yet.')}</p>}
            </Section>
          )}
          {mine.weights.length > 0 && <Section title={t('Weights')}><List>{[...mine.weights].reverse().map((w) => <Row key={w.id} title={`${w.kg} kg`} end={date(w.date, 'long')} endSub={<button type="button" className="min-h-8 underline underline-offset-4" onClick={() => del('weights', w.id)}>{t('Delete')}</button>} />)}</List></Section>}
          {(mother || young.length > 0) && <Section title={t('Family')}><List>
            {mother && <Row href={`/animals/view?id=${mother.id}`} lead={<AnimalPic animal={mother} />} title={mother.name} sub={t('Mother')} />}
            {young.map((y) => <Row key={y.id} href={`/animals/view?id=${y.id}`} lead={<AnimalPic animal={y} />} title={y.name} sub={t('Young')} end={y.born && date(y.born, 'long')} />)}
          </List></Section>}
        </div>
        {a.moved_from && here && <p className="text-mute">{t('Came from {farm}.', { farm: a.moved_from })}</p>}
        {a.notes && <p className="max-w-prose whitespace-pre-wrap text-mute">{a.notes}</p>}
        <div className="noprint flex flex-wrap gap-2 border-t border-line pt-6">
          <Button look="plain" onClick={() => print()}><Printer size={18} />{t('Print this record')}</Button>
          {here ? <><Button look="plain" onClick={() => forms.leave(a, 'sold')}>{t('Sold')}</Button><Button look="plain" onClick={() => forms.leave(a, 'given')}>{t('Passed on')}</Button><Button look="plain" onClick={() => forms.leave(a, 'dead')}>{t('Died')}</Button>{forms.others.length > 0 && <Button look="plain" onClick={() => forms.moveAnimal(a)}><ArrowRightLeft size={18} />{t('Move to another farm')}</Button>}</>
            : <Button look="plain" onClick={putBack}>{t('Put back on the farm')}</Button>}
          <Button look="danger" onClick={() => del('animals', id, () => router.push('/animals'))}>{t('Delete')}</Button>
        </div>
      </div>
    </Page>
  );
});
