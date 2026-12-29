'use client';
import { useState } from 'react';
import { Send } from 'lucide-react';
import { getKV, newId, setKV } from '@/lib/db';
import { DISTRICTS } from '@/lib/districts';
import { useFarm } from '@/lib/farm';
import { download } from '@/lib/files';
import { useT } from '@/lib/i18n';
import { districtOf, shareFile, summarise, type ShareChoice } from '@/lib/programme';
import { Button, Choice, Sheet, useToast } from './ui';

/** The farmer decides, part by part, what a programme may see. Nothing leaves until they press the button. */
export function ShareSummary({ onClose }: { onClose: () => void }) {
  const { d, farm, today, money } = useFarm();
  const { t } = useT();
  const toast = useToast();
  const [c, setC] = useState<ShareChoice>({ animals: true, milk: true, money: false, district: districtOf(farm!.place) });
  const [people, setPeople] = useState('');
  const set = (x: Partial<ShareChoice>) => setC((o) => ({ ...o, ...x }));
  const household = /^\d{1,2}$/.test(people.trim()) && Number(people) > 0 ? Number(people) : undefined;
  const s = summarise('preview', farm!, d, today, { ...c, household });
  const kept = s.money ? s.money.income.reduce((a, b) => a + b, 0) - s.money.expense.reduce((a, b) => a + b, 0) : 0;
  const send = async () => {
    // The same farm keeps the same number, so a newer summary replaces the older one.
    let id = await getKV<string>('shareId');
    if (!id) await setKV('shareId', (id = newId()));
    const text = shareFile(summarise(id, farm!, d, today, { ...c, household }));
    const name = `${farm!.name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${today}.json`;
    const file = new File([text], name, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else download(name, text, 'application/json');
      toast(t('Summary ready')); onClose();
    } catch (e) { if ((e as Error).name !== 'AbortError') { download(name, text, 'application/json'); onClose(); } }
  };
  const tick = (key: 'animals' | 'milk' | 'money', title: string, what: string) => (
    <label className="flex items-start gap-3 rounded-2xl bg-soft p-4"><input type="checkbox" checked={c[key]} onChange={(e) => set({ [key]: e.target.checked })} className="mt-1 size-5 shrink-0 accent-[var(--leaf)]" /><span><span className="block font-semibold">{title}</span><span className="block text-[15px] text-mute">{what}</span></span></label>
  );
  return (
    <Sheet title={t('Share with a programme')} onClose={onClose} footer={<Button className="w-full" onClick={send}><Send size={18} />{t('Share this summary')}</Button>}>
      <p className="mb-4 text-mute">{t('For a co-operative, NGO or bank you work with. They get totals only, never your buyers, contacts or notes. You choose what goes in.')}</p>
      <div className="space-y-2">
        {tick('animals', t('Animals'), s.animals ? t('{n} animals, {v} vaccinated, {g} passed on', { n: s.animals.total, v: s.animals.vaccinated, g: s.animals.given }) : t('Not shared'))}
        {tick('milk', t('Milk'), s.milk ? t('Litres a month for the last 12 months: {n} L in all', { n: s.milk.reduce((a, b) => a + b, 0).toLocaleString('en-GB') }) : t('Not shared'))}
        {tick('money', t('Money'), s.money ? t('Money in and out each month for 12 months. {n} left over.', { n: money(kept, true) }) : t('Not shared'))}
      </div>
      <p className="mt-3 text-[15px] text-mute">{t('Always included: farm name, {n} acres, and the day of your last record.', { n: s.acres })}</p>
      <h3 className="mt-6 mb-3 text-lg font-bold">{t('About the farm, if you want to say')}</h3>
      <div className="grid grid-cols-2 gap-3">
        <label className="font-semibold">{t('District')}<select className="field mt-1.5 font-normal" value={c.district ?? ''} onChange={(e) => set({ district: e.target.value || undefined })}><option value="">{t('None')}</option>{DISTRICTS.map((x) => <option key={x[0]}>{x[0]}</option>)}</select></label>
        <label className="font-semibold">{t('People at home')}<input className="field mt-1.5 font-normal" inputMode="numeric" value={people} onChange={(e) => setPeople(e.target.value)} /></label>
        <label className="col-span-2 font-semibold">{t('Your group or co-operative')}<input className="field mt-1.5 font-normal" maxLength={80} value={c.group ?? ''} onChange={(e) => set({ group: e.target.value || undefined })} /></label>
      </div>
      <p className="mt-4 mb-1.5 font-semibold">{t('Who runs the farm')}</p>
      <div className="flex"><Choice label={t('Who runs the farm')} value={c.lead ?? 'none'} onChange={(x) => set({ lead: x === 'none' ? undefined : x })} options={[{ id: 'none', label: t('Not said') }, { id: 'woman', label: t('A woman') }, { id: 'man', label: t('A man') }]} /></div>
      <label className="mt-4 flex min-h-12 items-center gap-3 rounded-xl bg-soft px-4 font-semibold"><input type="checkbox" checked={!!c.youth} onChange={(e) => set({ youth: e.target.checked || undefined })} className="size-5 accent-[var(--leaf)]" />{t('They are 35 or younger')}</label>
    </Sheet>
  );
}
