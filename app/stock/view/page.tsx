'use client';
import { useRouter } from 'next/navigation';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { daysLeft, round, stockLevels, stockValue, sum, usePerDay } from '@/lib/calc';
import { useForms, useRemove } from '@/components/forms';
import { Gone, withId } from '@/components/view';
import { Button, Figure, List, Page, Row, Section } from '@/components/ui';

const WHY = { opening: 'Starting amount', bought: 'Bought', used: 'Used', sold: 'Sold', lost: 'Lost or spoiled', counted: 'Count corrected', harvested: 'Harvested', moved: 'Moved between farms' };

export default withId(function ItemView({ id }) {
  const { d, today, money } = useFarm();
  const { t, date, unit } = useT();
  const forms = useForms();
  const del = useRemove();
  const router = useRouter();
  const i = d.items.find((x) => x.id === id);
  if (!i) return <Gone back="/stock" />;
  const moves = d.moves.filter((m) => m.item_id === id).sort((a, b) => b.date.localeCompare(a.date) || b.updated_at - a.updated_at);
  const n = stockLevels(moves).get(id) ?? 0;
  const left = daysLeft(i, moves, today);
  const rate = usePerDay(id, moves, today);
  const bought = moves.filter((m) => m.reason === 'bought' && m.cost);
  const price = bought.length ? sum(bought.map((m) => m.cost!)) / sum(bought.map((m) => m.qty)) : 0;
  return (
    <Page back="/stock" title={i.category === 'Produce' ? t(i.name) : i.name} sub={t(i.category)}
      actions={<><Button onClick={() => forms.move(i, 'used')} disabled={n <= 0}>{t('Use')}</Button><Button look="plain" onClick={() => forms.move(i, 'bought')}>{t('Buy')}</Button><Button look="plain" onClick={() => forms.move(i, 'sold')} disabled={n <= 0}>{t('Sell')}</Button><Button look="plain" onClick={() => forms.move(i, 'counted')}>{t('Count')}</Button></>}>
      <div className="space-y-10">
        <dl className="grid grid-cols-2 gap-6 lg:grid-cols-4">
          <Figure label={t('In stock now')} value={`${n.toLocaleString('en-GB')} ${unit(i.unit, n)}`} tone={n <= (i.reorder_at ?? 0) ? 'bad' : undefined} note={i.reorder_at ? t('Warns at {n}', { n: i.reorder_at }) : undefined} />
          {rate > 0 && <Figure label={t('Used a day')} value={`${round(rate)} ${unit(i.unit, round(rate))}`} note={left !== null ? t('about {n} days left', { n: left }) : undefined} />}
          {price > 0 && <Figure label={t('Average price')} value={money(price)} note={t('Worth {n}', { n: money(stockValue([i], moves), true) })} />}
          {i.expires_on && <Figure label={t('Expiry date')} value={date(i.expires_on, 'long')} tone={i.expires_on < today ? 'bad' : undefined} />}
        </dl>
        <Section title={t('History')}>
          {moves.length ? <List>{moves.slice(0, 200).map((m) => <Row key={m.id} title={t(WHY[m.reason])} sub={[date(m.date, 'long'), m.farm && (m.qty > 0 ? t('From {farm}', { farm: m.farm }) : t('To {farm}', { farm: m.farm })), m.notes, m.cost && m.reason !== 'moved' && money(m.cost)].filter(Boolean).join(' · ')}
            end={`${m.qty > 0 ? '+' : '−'}${Math.abs(round(m.qty, 3)).toLocaleString('en-GB')}`} endSub={!m.ref && m.reason !== 'moved' && <button type="button" className="min-h-8 underline underline-offset-4" onClick={() => del('moves', m.id)}>{t('Delete')}</button>} />)}</List>
            : <p className="rounded-2xl bg-soft px-5 py-6 text-mute">{t('Nothing has gone in or out yet.')}</p>}
        </Section>
        {i.notes && <p className="max-w-prose whitespace-pre-wrap text-mute">{i.notes}</p>}
        <div className="flex flex-wrap gap-2 border-t border-line pt-6">
          <Button look="plain" onClick={() => forms.item(i)}>{t('Edit')}</Button><Button look="plain" onClick={() => forms.move(i, 'lost')} disabled={n <= 0}>{t('Record loss')}</Button>{forms.others.length > 0 && <Button look="plain" onClick={() => forms.moveStock(i)} disabled={n <= 0}>{t('Move to another farm')}</Button>}
          <Button look="danger" onClick={() => del('items', id, () => router.push('/stock'))}>{t('Delete')}</Button>
        </div>
      </div>
    </Page>
  );
});
