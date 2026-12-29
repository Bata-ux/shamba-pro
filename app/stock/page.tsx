'use client';
import { useState } from 'react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { daysLeft, stockLevels, stockValue } from '@/lib/calc';
import { daysBetween } from '@/lib/dates';
import { CATEGORIES } from '@/lib/options';
import { useForms } from '@/components/forms';
import { ItemPic } from '@/components/pics';
import { Button, Choice, Empty, List, Page, Pill, Row, Section } from '@/components/ui';

export default function Stock() {
  const { d, today, money } = useFarm();
  const { t, unit } = useT();
  const forms = useForms();
  const [cat, setCat] = useState('all');
  const levels = stockLevels(d.moves);
  const cats = CATEGORIES.filter((c) => d.items.some((i) => i.category === c));
  return (
    <Page title={t('Stock')} sub={d.items.length ? t('Worth about {n} at what you paid', { n: money(stockValue(d.items, d.moves)) }) : undefined} actions={<Button onClick={() => forms.item()}>{t('Add a stock item')}</Button>}>
      {!d.items.length ? <Empty title={t('The store is empty')} text={t('Add feed, medicine, seed, fertiliser and tools. The app counts them down as you use them and warns you before they run out.')}><Button onClick={() => forms.item()}>{t('Add a stock item')}</Button></Empty> : (
        <>
          {cats.length > 1 && <div className="mb-6 flex"><Choice label={t('Category')} value={cat} onChange={setCat} options={[{ id: 'all', label: t('All') }, ...cats.map((id) => ({ id, label: t(id) }))]} /></div>}
          <div className="grid gap-8 lg:grid-cols-2">
            {cats.filter((c) => cat === 'all' || c === cat).map((c) => (
              <Section key={c} title={t(c)}>
                <List>
                  {d.items.filter((i) => i.category === c).sort((a, b) => a.name.localeCompare(b.name)).map((i) => {
                    const n = levels.get(i.id) ?? 0;
                    const left = daysLeft(i, d.moves, today);
                    const exp = i.expires_on && n > 0 ? daysBetween(today, i.expires_on) : null;
                    return <Row key={i.id} lead={<ItemPic category={i.category} />} href={`/stock/view?id=${encodeURIComponent(i.id)}`}
                      title={i.category === 'Produce' ? t(i.name) : i.name}
                      sub={<span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        {n <= 0 ? <Pill tone="bad">{t('Run out')}</Pill> : i.reorder_at && n <= i.reorder_at ? <Pill tone="warn">{t('Low')}</Pill> : null}
                        {exp !== null && exp < 0 ? <Pill tone="bad">{t('Expired')}</Pill> : exp !== null && exp <= 30 ? <Pill tone="warn">{t('Expires in {n} days', { n: exp })}</Pill> : null}
                        {left !== null && n > 0 && t('about {n} days left', { n: left })}</span>}
                      end={`${n.toLocaleString('en-GB')} ${unit(i.unit, n)}`} />;
                  })}
                </List>
              </Section>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
