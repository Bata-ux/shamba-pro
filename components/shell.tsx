'use client';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Banknote, Building2, ChartColumn, CircleCheckBig, Cloud, CloudAlert, CloudOff, House, LayoutGrid, LogOut, Menu, MessageCircleQuestion, Milk, Moon, Package, Phone, Plus, RefreshCw, Settings, Sprout, Sun } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { enter, leave, useInside } from '@/lib/front';
import { setLook, useDark } from '@/lib/look';
import { startSync, sync, syncStore } from '@/lib/cloud';
import { useForms } from './forms';
import { FarmButton, FarmSheet } from './farm-switch';
import { Sheet } from './ui';
import { Welcome } from './welcome';

/** An ear tag, to match how animals are shown throughout. */
const TagIcon = ({ size = 24, className }: { size?: number; className?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" className={className} aria-hidden>
    <path d="M10 2h4a1 1 0 0 1 1 1v3l4 3a2 2 0 0 1 1 1.7V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9.3A2 2 0 0 1 5 9l4-3V3a1 1 0 0 1 1-1Z" /><path d="M12 6h.01M9 15h6" />
  </svg>
);

const NAV = [
  { href: '/', label: 'Today', icon: House }, { href: '/animals', label: 'Animals', icon: TagIcon },
  { href: '/produce', label: 'Milk and eggs', icon: Milk }, { href: '/crops', label: 'Crops', icon: Sprout },
  { href: '/stock', label: 'Stock', icon: Package }, { href: '/money', label: 'Money', icon: Banknote },
  { href: '/tasks', label: 'Tasks', icon: CircleCheckBig }, { href: '/reports', label: 'Reports', icon: ChartColumn },
  { href: '/programme', label: 'Programme', icon: Building2 }, { href: '/assistant', label: 'Ask', icon: MessageCircleQuestion }, { href: '/contacts', label: 'Contacts', icon: Phone },
  { href: '/settings', label: 'Settings', icon: Settings },
];
/** Shown only to someone with more than one farm. */
const FARMS = { href: '/farms', label: 'All my farms', icon: LayoutGrid };
const isAt = (path: string, href: string) => (href === '/' ? path === '/' : path.startsWith(href));

export const useSync = () => useSyncExternalStore(syncStore.subscribe, syncStore.get, syncStore.get);
function SyncBadge() {
  const s = useSync();
  const { linked } = useFarm();
  const { t } = useT();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const f = () => setOffline(!navigator.onLine);
    f(); addEventListener('online', f); addEventListener('offline', f);
    return () => { removeEventListener('online', f); removeEventListener('offline', f); };
  }, []);
  const [Icon, text] = offline ? [CloudOff, t('Offline. Your records are safe on this device.')] as const
    : !linked ? [CloudOff, t('Saved on this device only')] as const
    : s.status === 'busy' ? [RefreshCw, t('Syncing…')] as const
    : s.status === 'error' ? [CloudAlert, t('Sync failed. Tap to try again.')] as const
    : [Cloud, t('Synced')] as const;
  return (
    <button type="button" onClick={() => sync()} disabled={!linked} className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 text-left text-[14px] text-ondeep/80 enabled:hover:bg-deep2">
      <Icon size={17} className={`shrink-0 ${s.status === 'busy' ? 'animate-spin' : ''}`} /> {text}
    </button>
  );
}

/** One tap between light and dark. "Same as phone" is in Settings. */
export function LookButton({ className = '', short }: { className?: string; short?: boolean }) {
  const dark = useDark();
  const { t } = useT();
  const Icon = dark ? Sun : Moon, name = dark ? t('Light mode') : t('Dark mode');
  return <button type="button" onClick={() => setLook(dark ? 'light' : 'dark')} aria-label={name} className={`flex items-center gap-3 font-semibold ${className}`}><Icon size={20} className="shrink-0" />{!short && name}</button>;
}

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="shrink-0">
      <rect width="40" height="40" rx="10" fill="#ffc928" />
      <path d="M5 23.5 17.5 20v14.5H11a6 6 0 0 1-6-6Z" fill="#1f7a4d" /><path d="m20.5 19.2 14.5-4V28.5a6 6 0 0 1-6 6h-8.5Z" fill="#0e3b2b" />
      <path d="M11 5.5h6.5V17L5 20.5V11.5a6 6 0 0 1 6-6Z" fill="#b9643f" /><path d="M20.5 5.5H29a6 6 0 0 1 6 6v.7l-14.5 4Z" fill="#4f9a3d" />
    </svg>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const { ready, farm, farms, demo } = useFarm();
  const many = farms.length > 1;
  const { t } = useT();
  const path = usePathname();
  const forms = useForms();
  const router = useRouter();
  const [sheet, setSheet] = useState<'more' | 'add' | 'farms' | null>(null);
  useEffect(() => setSheet(null), [path]);
  useEffect(() => startSync(), []);
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    navigator.storage?.persist?.().catch(() => {});
  }, []);

  const inside = useInside();
  const front = !farm || path === '/welcome' || (path === '/' && !inside);
  // A farm that has just been set up, opened or joined goes straight to Today.
  const had = useRef<boolean | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (farm && (had.current === false || (path !== '/' && path !== '/welcome'))) enter();
    if (farm && had.current === false && path === '/welcome') router.replace('/');
    had.current = !!farm;
  }, [ready, farm, path, router]);

  if (!ready) return <div className="grid min-h-dvh place-items-center bg-deep"><Logo size={72} /></div>;
  // Someone running a programme may have no farm of their own.
  if (!farm && path === '/programme') return (
    <><header className="noprint flex items-center gap-3 bg-deep px-4 py-3 text-ondeep sm:px-8"><Logo /><span className="flex-1 font-display text-xl font-bold">Shamba Pro</span><Link href="/welcome" className="inline-flex min-h-11 items-center gap-2 font-semibold"><LogOut size={19} />{t('Exit')}</Link></header><main id="main">{children}</main></>
  );
  if (front) return <Welcome />;

  const add: [string, () => void][] = [
    [t('Money in'), () => forms.money('income')], [t('Money out'), () => forms.money('expense')],
    [t('Record health care'), () => forms.health()], [t('Add a task'), () => forms.task()],
    [t('Add an animal'), () => forms.animal()], [t('Add a stock item'), () => forms.item()], [t('Plant a crop'), () => forms.crop()],
  ];
  const tab = (n: (typeof NAV)[number]) => (
    <Link key={n.href} href={n.href} aria-current={isAt(path, n.href) ? 'page' : undefined}
      className="flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[13px] font-semibold text-ondeep/70 aria-[current]:text-sun">
      <n.icon size={23} /><span className="max-w-full truncate">{t(n.label)}</span>
    </Link>
  );
  return (
    <div className="lg:pl-64">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-sun focus:px-4 focus:py-2 focus:text-onsun">{t('Skip to content')}</a>
      <aside className="noprint fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-y-auto bg-linear-to-b from-deep to-[#071f16] p-4 text-ondeep lg:flex">
        <Link href="/" className="mb-4 flex items-center gap-3 px-2 pt-2"><Logo /><span className="font-display text-xl leading-tight font-bold">Shamba Pro</span></Link>
        <FarmButton onClick={() => setSheet('farms')} className="mb-3 w-full bg-white/10 hover:bg-white/15" />
        <button type="button" onClick={() => setSheet('add')} className="mb-4 flex min-h-12 items-center gap-2.5 rounded-xl bg-sun px-3 font-bold text-onsun hover:brightness-105"><Plus size={21} strokeWidth={2.5} />{t('Add a record')}</button>
        <nav aria-label={t('Main')} className="flex-1 space-y-0.5">
          {(many ? [NAV[0], FARMS, ...NAV.slice(1)] : NAV).map((n) => (
            <Link key={n.href} href={n.href} aria-current={isAt(path, n.href) ? 'page' : undefined}
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-semibold text-ondeep/80 hover:bg-deep2 aria-[current]:bg-deep2 aria-[current]:text-sun">
              <n.icon size={20} /> {t(n.label)}
            </Link>
          ))}
        </nav>
        <LookButton className="mt-3 min-h-11 w-full rounded-xl px-3 text-ondeep/80 hover:bg-deep2" />
        <Link href="/welcome" onClick={leave} className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-semibold text-ondeep/80 hover:bg-deep2"><LogOut size={20} /> {t('Exit to main page')}</Link>
        <SyncBadge />
      </aside>
      {demo && (
        <div className="noprint flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-[#06120c] px-3 sm:gap-x-4 py-1.5 text-center text-[14px] font-semibold text-white/85">
          {t('Sample farm: nothing here is real.')} <Link href="/settings#start" className="py-1 text-sun underline underline-offset-4">{t('Set up my farm')}</Link> <Link href="/welcome" onClick={leave} className="inline-flex items-center gap-1.5 py-1 underline underline-offset-4"><LogOut size={16} /><span className="sr-only sm:not-sr-only">{t('Exit')}</span></Link>
        </div>
      )}
      {many && <div className="noprint sticky top-0 z-20 bg-deep px-2 py-1 text-ondeep lg:hidden"><FarmButton onClick={() => setSheet('farms')} className="w-full" /></div>}
      <main id="main" className="min-h-dvh pb-32 lg:pb-0">{children}</main>
      <nav aria-label={t('Main')} className="noprint fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex items-stretch rounded-[1.75rem] border border-white/15 bg-[#0b2f22]/90 px-1 text-ondeep shadow-[0_16px_40px_-12px_rgb(0_0_0/.5)] backdrop-blur-xl lg:hidden">
        {tab(NAV[0])}{tab(NAV[1])}
        <div className="flex flex-1 justify-center">
          <button type="button" onClick={() => setSheet('add')} aria-label={t('Add a record')} className="my-1.5 grid size-13 place-items-center rounded-full bg-sun text-onsun shadow-[0_6px_18px_-4px_rgb(255_201_40/.6)] transition active:scale-95"><Plus size={30} strokeWidth={2.5} /></button>
        </div>
        {tab(NAV[4])}
        <button type="button" onClick={() => setSheet('more')} className="flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[13px] font-semibold text-ondeep/70"><Menu size={23} />{t('More')}</button>
      </nav>
      {sheet === 'more' && (
        <Sheet title={t('More')} onClose={() => setSheet(null)}>
          <button type="button" onClick={() => setSheet('farms')} className="mb-2 flex min-h-14 w-full items-center gap-3 rounded-2xl bg-deep px-4 text-left font-semibold text-ondeep"><LayoutGrid size={21} className="shrink-0 text-sun" /><span className="min-w-0 flex-1 truncate">{farm.name}</span><span className="shrink-0 text-[15px] text-ondeep/75">{t('My farms')}</span></button>
          <div className="grid grid-cols-2 gap-2">
            {[...NAV.slice(2, 4), ...NAV.slice(5)].map((n) => <Link key={n.href} href={n.href} onClick={() => setSheet(null)} className="flex min-h-14 items-center gap-3 rounded-2xl bg-soft px-4 font-semibold"><n.icon size={21} className="shrink-0 text-leaf" />{t(n.label)}</Link>)}
          </div>
          <LookButton className="mt-2 min-h-14 w-full justify-center rounded-2xl border-[1.5px] border-line px-4" />
          <Link href="/welcome" onClick={() => { setSheet(null); leave(); }} className="mt-2 flex min-h-14 items-center justify-center gap-3 rounded-2xl border-[1.5px] border-line px-4 font-semibold"><LogOut size={20} />{t('Exit to main page')}</Link>
          <div className="mt-3 rounded-2xl bg-deep p-1"><SyncBadge /></div>
        </Sheet>
      )}
      {sheet === 'farms' && <FarmSheet onClose={() => setSheet(null)} />}
      {sheet === 'add' && (
        <Sheet title={t('Add a record')} onClose={() => setSheet(null)}>
          {many && <p className="mb-3 text-mute">{t('On {farm}', { farm: farm.name })}</p>}
          <div className="grid gap-2">
            <Link href="/produce" onClick={() => setSheet(null)} className="flex min-h-14 items-center rounded-2xl bg-sun px-5 font-semibold text-onsun">{t('Milk and eggs')}</Link>
            {add.map(([label, go]) => <button key={label} type="button" onClick={() => { setSheet(null); go(); }} className="min-h-14 rounded-2xl bg-soft px-5 text-left font-semibold hover:brightness-97">{label}</button>)}
          </div>
        </Sheet>
      )}
    </div>
  );
}
