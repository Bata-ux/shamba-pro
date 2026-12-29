'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Share2 } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { daysLeft, stockLevels, stockValue, sum } from '@/lib/calc';
import { daysBetween } from '@/lib/dates';
import { toBuy } from '@/lib/insight';
import { CATEGORIES } from '@/lib/options';
import type { Item } from '@/lib/types';
import { useForms } from '@/components/forms';
import { ItemPic } from '@/components/pics';
import { Meter, Stat, Stats } from '@/components/stat';
import { Button, Choice, Empty, List, Page, Pill, Row, Section, useToast } from '@/components/ui';

export default function Stock() {
  const { d, today, money, farm } = useFarm();
  const { t, unit } = useT();
  const forms = useForms();
  const toast = useToast();
  const [cat, setCat] = useState('all');
  const levels = useMemo(() => stockLevels(d.moves), [d.moves]);
  const buy = useMemo(() => toBuy(d, today), [d, today]);
  /** The most there has been at once: a full bar. */
  const most = useMemo(() => {
    const m = new Map<string, number>(), at = new Map<string, number>();
    for (const x of [...d.moves].sort((a, b) => a.date.localeCompare(b.date) || b.qty - a.qty)) { const n = (at.get(x.item_id) ?? 0) + x.qty; at.set(x.item_id, n); m.set(x.item_id, Math.max(m.get(x.item_id) ?? 0, n)); }
    return m;
  }, [d.moves]);
  const cats = CATEGORIES.filter((c) => d.items.some((i) => i.category === c));
  const amount = (n: number, u: string) => `${n.toLocaleString('en-GB')} ${unit(u, n)}`;
  const low = d.items.filter((i) => (i.reorder_at && (levels.get(i.id) ?? 0) <= i.reorder_at));
  const expiring = d.items.filter((i) => i.expires_on && (levels.get(i.id) ?? 0) > 0 && daysBetween(today, i.expires_on) <= 30);
  const feed = d.items.filter((i) => i.category === 'Feed').map((i) => daysLeft(i, d.moves, today)).filter((n) => n !== null);
  const cost = sum(buy.map((b) => b.cost ?? 0));
  const send = async () => {
    const text = [`${t('To buy')}: ${farm!.name}`, ...buy.map((b) => `- ${b.item.name}: ${amount(b.qty, b.item.unit)}`)].join('\n');
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast(t('List copied')); }
    } catch (e) { if ((e as Error).name !== 'AbortError') toast(t('That did not work. Please try again.')); }
  };
  const card = (i: Item) => {
    const n = levels.get(i.id) ?? 0, left = daysLeft(i, d.moves, today), full = Math.max(most.get(i.id) ?? 0, (i.reorder_at ?? 0) * 2, 1);
    const exp = i.expires_on && n > 0 ? daysBetween(today, i.expires_on) : null, isLow = !!i.reorder_at && n <= i.reorder_at;
    return (
      <li key={i.id}><Link href={`/stock/view?id=${encodeURIComponent(i.id)}`} className="lift flex h-full flex-col gap-3 rounded-3xl border border-line bg-panel p-4 transition hover:-translate-y-0.5">
        <span className="flex items-center gap-3.5"><ItemPic category={i.category} size={52} />
          <span className="min-w-0 flex-1"><span className="block leading-tight font-semibold break-words">{i.category === 'Produce' ? t(i.name) : i.name}</span><span className="num block font-display text-[22px] leading-tight font-bold">{amount(n, i.unit)}</span></span></span>
        {i.category !== 'Equipment' && <Meter value={Math.max(0, n) / full} mark={i.reorder_at ? i.reorder_at / full : undefined} tone={n <= 0 ? 'bad' : isLow ? 'warn' : 'good'} label={amount(n, i.unit)} />}
        <span className="flex min-h-6 flex-wrap items-center gap-1.5 text-[15px] text-mute">
          {n <= 0 ? <Pill tone="bad">{t('Run out')}</Pill> : isLow ? <Pill tone="warn">{t('Low')}</Pill> : null}
          {exp !== null && exp < 0 ? <Pill tone="bad">{t('Expired')}</Pill> : exp !== null && exp <= 30 ? <Pill tone="warn">{t('Expires in {n} days', { n: exp })}</Pill> : null}
          {left !== null && n > 0 ? t('about {n} days left', { n: left }) : i.reorder_at && n > 0 ? t('warns at {n}', { n: amount(i.reorder_at, i.unit) }) : null}
        </span>
      </Link></li>
    );
  };
  return (
    <Page title={t('Stock')} actions={<Button onClick={() => forms.item()}>{t('Add a stock item')}</Button>}>
      {!d.items.length ? <Empty title={t('The store is empty')} text={t('Add feed, medicine, seed, fertiliser and tools. The app counts them down as you use them and warns you before they run out.')}><Button onClick={() => forms.item()}>{t('Add a stock item')}</Button></Empty> : (
        <div className="space-y-10">
          <Stats>
            <Stat look="deep" label={t('In the store')} value={money(stockValue(d.items, d.moves), true)}><span className="opacity-85">{t('At the price you paid')}</span></Stat>
            <Stat look="amber" label={t('Running low')} value={low.length}><span className="opacity-80">{low.length ? low.map((i) => i.name).slice(0, 2).join(', ') : t('Nothing is low')}</span></Stat>
            <Stat look="leaf" label={t('Feed for')} value={feed.length ? t('{n} days', { n: Math.min(...feed) }) : '–'}><span className="opacity-80">{feed.length ? t('Until the first feed runs out') : t('Shows after a week of use')}</span></Stat>
            <Stat label={t('Expiring soon')} value={expiring.length}><span className="opacity-80">{expiring.length ? expiring.map((i) => i.name).slice(0, 2).join(', ') : t('Nothing in the next 30 days')}</span></Stat>
          </Stats>
          {buy.length > 0 && <Section title={t('To buy')} action={<Button small look="plain" onClick={send}><Share2 size={16} />{t('Send this list')}</Button>}>
            <List>{buy.map((b) => <Row key={b.item.id} onClick={() => forms.move(b.item, 'bought')} lead={<ItemPic category={b.item.category} size={48} />} title={b.item.name}
              sub={b.left !== null && b.level > 0 ? t('about {n} days left', { n: b.left }) : t('In stock: {n} {unit}', { n: b.level, unit: unit(b.item.unit, b.level) })} end={amount(b.qty, b.item.unit)} endSub={b.cost ? t('about {n}', { n: money(Math.round(b.cost), true) }) : undefined} />)}</List>
            <p className="mt-3 px-1 text-[15px] text-mute">{t('Enough for about a month.')}{cost > 0 && ` ${t('About {n} at the last price you paid.', { n: money(cost, true) })}`}</p>
          </Section>}
          <div>
            {cats.length > 1 && <div className="mb-6 flex"><Choice label={t('Category')} value={cat} onChange={setCat} options={[{ id: 'all', label: t('All') }, ...cats.map((id) => ({ id, label: t(id) }))]} /></div>}
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">{d.items.filter((i) => cat === 'all' || i.category === cat).sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.name.localeCompare(b.name)).map(card)}</ul>
          </div>
        </div>
      )}
    </Page>
  );
}
