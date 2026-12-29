'use client';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { growth, round, sum } from '@/lib/calc';
import { useForms } from '@/components/forms';
import { FarmScene } from '@/components/farm-scene';
import { CropPic } from '@/components/pics';
import { Button, Empty, List, Page, Pill, Row, Section } from '@/components/ui';

export default function Crops() {
  const { d, today } = useFarm();
  const { t, date } = useT();
  const forms = useForms();
  const plots = [...d.plots].sort((a, b) => a.name.localeCompare(b.name));
  const past = d.crops.filter((c) => c.status !== 'growing').sort((a, b) => b.planted_on.localeCompare(a.planted_on));
  return (
    <Page title={t('Crops')} sub={t('{n} acres in {p} plots', { n: round(sum(plots.map((p) => p.acres)), 2), p: plots.length })}
      actions={<>{plots.some((p) => p.use === 'crops') && <Button onClick={() => forms.crop()}>{t('Plant a crop')}</Button>}<Button look={plots.length ? 'plain' : 'main'} onClick={() => forms.plot()}>{t('Add a plot')}</Button></>}>
      {!plots.length ? <Empty title={t('No plots yet')} text={t('Add each garden, field and paddock with its size. Then record what you plant in it.')}><Button onClick={() => forms.plot()}>{t('Add a plot')}</Button></Empty> : (
        <div className="space-y-10">
          <FarmScene d={d} today={today} headroom={0.16} className="lift h-[400px] rounded-3xl lg:h-[480px]" />
          <div className="grid gap-8 lg:grid-cols-2">
            {plots.map((p) => {
              const crops = d.crops.filter((c) => c.plot_id === p.id && c.status === 'growing');
              return (
                <Section key={p.id} title={<>{p.name} <span className="num text-[16px] font-normal text-mute">{t('{n} acres', { n: p.acres })}</span></>} action={<Button small look="quiet" onClick={() => forms.plot(p)}>{t('Edit')}</Button>}>
                  {p.use === 'grazing' ? <p className="rounded-2xl bg-soft px-5 py-5 text-mute">{t('Grazing')}: {d.animals.filter((a) => a.status === 'active' && a.place?.toLowerCase() === p.name.toLowerCase()).map((a) => a.name).join(', ') || t('no animals here now')}</p>
                    : crops.length ? <List>{crops.map((c) => {
                      const g = growth(c, today);
                      return <Row key={c.id} lead={<CropPic crop={c} today={today} />} href={`/crops/view?id=${c.id}`} title={<span className="flex flex-wrap items-center gap-2">{t(c.crop)}{g !== null && g >= 1 && <Pill tone="warn">{t('Ready')}</Pill>}</span>} sub={[c.variety, t('planted {date}', { date: date(c.planted_on, 'long') })].filter(Boolean).join(' · ')} end={g !== null && `${Math.round(g * 100)}%`} endSub={c.harvest_on && date(c.harvest_on)} />;
                    })}</List>
                    : <button type="button" onClick={() => forms.crop(p.id)} className="min-h-16 w-full rounded-2xl border-2 border-dashed border-line px-5 text-left font-semibold text-mute hover:border-leaf hover:text-ink">{t('Bare ground. Plant something here.')}</button>}
                </Section>
              );
            })}
          </div>
          {past.length > 0 && <Section title={t('Past crops')}><List>{past.map((c) => <Row key={c.id} href={`/crops/view?id=${c.id}`} title={t(c.crop)} sub={d.plots.find((p) => p.id === c.plot_id)?.name} end={date(c.planted_on, 'long')} endSub={c.status === 'failed' ? t('Failed') : t('Finished')} />)}</List></Section>}
        </div>
      )}
    </Page>
  );
}
