'use client';
import { useRouter } from 'next/navigation';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { patch } from '@/lib/db';
import { growth, round, sum } from '@/lib/calc';
import { daysBetween } from '@/lib/dates';
import { useForms, useRemove } from '@/components/forms';
import { CropScene } from '@/components/farm-scene';
import { Gone, withId } from '@/components/view';
import { Button, Figure, List, Page, Pill, Row, Section } from '@/components/ui';

export default withId(function CropView({ id }) {
  const { d, today, money } = useFarm();
  const { t, date, unit } = useT();
  const forms = useForms();
  const del = useRemove();
  const router = useRouter();
  const c = d.crops.find((x) => x.id === id);
  if (!c) return <Gone back="/crops" />;
  const plot = d.plots.find((p) => p.id === c.plot_id);
  const log = d.fieldlog.filter((f) => f.crop_id === id).sort((a, b) => b.date.localeCompare(a.date));
  const g = growth(c, today);
  const got = new Map<string, number>();
  for (const f of log) if (f.type === 'Harvest' && f.qty) got.set(f.unit ?? 'kg', (got.get(f.unit ?? 'kg') ?? 0) + f.qty);
  const spent = sum(log.map((f) => f.cost ?? 0));
  const open = c.status === 'growing';
  const left = c.harvest_on ? daysBetween(today, c.harvest_on) : null;
  return (
    <Page back="/crops" stage={open && <CropScene crop={c} d={d} today={today} className="lift h-[250px] rounded-3xl sm:h-[360px]">{g !== null && <div className="glass absolute bottom-4 left-4 rounded-2xl px-4 py-2.5 text-white"><span className="num font-display text-2xl font-bold">{Math.round(g * 100)}%</span> <span className="text-[15px] text-white/85">{left! > 0 ? `${t('Harvest')} ${t('in {n} days', { n: left! })}` : t('Ready')}</span></div>}</CropScene>} title={t(c.crop)} sub={[plot?.name, c.variety].filter(Boolean).join(' · ')}
      actions={open ? <><Button onClick={() => forms.fieldwork(id, undefined, 'Harvest')}>{t('Record harvest')}</Button><Button look="plain" onClick={() => forms.fieldwork(id)}>{t('Record field work')}</Button><Button look="plain" onClick={() => forms.crop(c.plot_id, c)}>{t('Edit')}</Button></> : <Pill>{c.status === 'failed' ? t('Failed') : t('Finished')}</Pill>}>
      <div className="space-y-10">
        {open && g !== null && (
          <div>
            <div className="mb-2 flex justify-between gap-4 text-[15px] text-mute"><span>{t('planted {date}', { date: date(c.planted_on, 'long') })}</span><span className="text-right">{t('harvest {date}', { date: date(c.harvest_on!, 'long') })}</span></div>
            <div className="h-5 overflow-hidden rounded-full bg-leafsoft" role="img" aria-label={`${Math.round(g * 100)}%`}><div className="h-full rounded-full bg-leaf" style={{ width: `${Math.max(3, g * 100)}%` }} /></div>
          </div>
        )}
        <dl className="grid grid-cols-2 gap-6 lg:grid-cols-4">
          {open && left !== null && <Figure label={t('Harvest')} value={left > 0 ? t('in {n} days', { n: left }) : t('Ready')} />}
          {plot && <Figure label={t('Plot size')} value={t('{n} acres', { n: plot.acres })} />}
          {[...got].map(([u, n]) => <Figure key={u} label={t('Harvested')} value={`${n.toLocaleString('en-GB')} ${unit(u, n)}`} note={plot ? t('{n} per acre', { n: `${round(n / plot.acres).toLocaleString('en-GB')} ${t(u)}` }) : undefined} />)}
          {spent > 0 && <Figure label={t('Labour cost')} value={money(spent, true)} />}
        </dl>
        <Section title={t('Field work')}>
          {log.length ? <List>{log.map((f) => {
            const item = d.items.find((i) => i.id === f.item_id);
            const amount = f.qty ? `${f.qty} ${unit(f.type === 'Harvest' ? f.unit ?? 'kg' : item?.unit ?? '', f.qty)}` : '';
            return <Row key={f.id} onClick={() => forms.fieldwork(id, f)} title={t(f.type)} sub={[item?.name, amount, f.notes].filter(Boolean).join(' · ')} end={date(f.date, 'long')} endSub={f.cost ? money(f.cost) : undefined} />;
          })}</List> : <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('Nothing recorded yet. Note weeding, spraying, fertiliser and each harvest.')}</p>}
        </Section>
        {c.notes && <p className="max-w-prose whitespace-pre-wrap text-mute">{c.notes}</p>}
        <div className="flex flex-wrap gap-2 border-t border-line pt-6">
          {open ? <><Button look="plain" onClick={() => patch('crops', id, { status: 'finished' })}>{t('Crop is finished')}</Button><Button look="plain" onClick={() => patch('crops', id, { status: 'failed' })}>{t('Crop failed')}</Button></>
            : <Button look="plain" onClick={() => patch('crops', id, { status: 'growing' })}>{t('Still growing')}</Button>}
          <Button look="danger" onClick={() => del('crops', id, () => router.push('/crops'))}>{t('Delete')}</Button>
        </div>
      </div>
    </Page>
  );
});
