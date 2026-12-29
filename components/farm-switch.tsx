'use client';
import Link from 'next/link';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, ChevronsUpDown, LayoutGrid, Plus } from 'lucide-react';
import { store } from '@/lib/db';
import { useFarm } from '@/lib/farm';
import { go } from '@/lib/farms';
import { useT } from '@/lib/i18n';
import { useForms } from './forms';
import { AnimalPic } from './pics';
import { Logo } from './shell';
import { Sheet } from './ui';

/** The farm on screen, by name. Tapping it shows the others. */
export function FarmButton({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  const { farm } = useFarm();
  const { t } = useT();
  return (
    <button type="button" onClick={onClick} aria-label={t('{farm}. Change farm', { farm: farm!.name })} className={`flex min-h-11 min-w-0 items-center gap-2 rounded-xl px-3 text-left font-semibold ${className}`}>
      <span className="min-w-0 flex-1 truncate">{farm!.name}</span><ChevronsUpDown size={17} className="shrink-0 opacity-70" />
    </button>
  );
}

export function FarmSheet({ onClose }: { onClose: () => void }) {
  const { farms, demo } = useFarm();
  const { t } = useT();
  const forms = useForms();
  // Each farm is known by the animal it keeps: cattle first, then whatever it has most of.
  const faces = useLiveQuery(async () => new Map(await Promise.all(farms.map(async (f) => {
    const kept = (await store(f.store).of('animals').toArray()).filter((a) => !a.deleted && a.status === 'active' && a.species !== 'other');
    return [f.store, kept.find((a) => a.species === 'cattle') ?? kept.sort((a, b) => b.count - a.count)[0]] as const;
  }))), [farms]);
  return (
    <Sheet title={t('My farms')} onClose={onClose}>
      <ul className="grid gap-2">
        {farms.map((f) => {
          const face = faces?.get(f.store);
          return (
            <li key={f.store}><button type="button" aria-current={f.here || undefined} onClick={() => (f.here ? onClose() : go(f.store))} className={`flex min-h-18 w-full items-center gap-3.5 rounded-2xl p-2.5 pr-4 text-left ${f.here ? 'bg-leafsoft' : 'bg-soft hover:brightness-97'}`}>
              {face ? <AnimalPic animal={face} size={56} className="bg-panel" /> : <span className="grid size-14 shrink-0 place-items-center"><Logo size={40} /></span>}
              <span className="min-w-0 flex-1"><span className="block text-[18px] leading-tight font-bold break-words">{f.farm.name}</span>{f.farm.place && <span className="block text-[15px] text-mute">{f.demo ? t('Sample farm') : f.farm.place}</span>}</span>
              {f.here && <Check size={22} className="shrink-0 text-leaf" aria-label={t('Open now')} />}
            </button></li>
          );
        })}
      </ul>
      <div className="mt-3 grid gap-2">
        {farms.length > 1 && <Link href="/farms" onClick={onClose} className="flex min-h-14 items-center justify-center gap-2.5 rounded-2xl bg-deep px-4 font-semibold text-ondeep"><LayoutGrid size={20} />{t('See all my farms together')}</Link>}
        {!demo && <button type="button" onClick={() => { onClose(); forms.another(); }} className="flex min-h-14 items-center justify-center gap-2.5 rounded-2xl border-[1.5px] border-line px-4 font-semibold"><Plus size={20} />{t('Add another farm')}</button>}
      </div>
    </Sheet>
  );
}
