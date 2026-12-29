'use client';
import { useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, CloudOff, FileSpreadsheet, Languages, Syringe } from 'lucide-react';
import { demoRows, loadDemo } from '@/lib/demo';
import { cloudReady } from '@/lib/cloud';
import { growth, heldUntil, moneyByMonth, moneyIn, producePerDay, sum } from '@/lib/calc';
import { addDays, daysBetween, lastDays } from '@/lib/dates';
import { clearDemo } from '@/lib/farms';
import { formatMoney, useFarm } from '@/lib/farm';
import { enter } from '@/lib/front';
import { LANGS, useT } from '@/lib/i18n';
import { PHOTOS } from '@/lib/photos';
import { asset } from '@/lib/scene/asset';
import { FarmScene } from './farm-scene';
import { useForms } from './forms';
import { Account } from './account';
import { cropTile, Ring } from './pics';
import { Logo, LookButton } from './shell';
import { DistrictMap } from './district-map';
import { sampleFarms } from '@/lib/programme';
import { Button, ButtonLink, Choice, Sheet } from './ui';

/** Where each name hangs over the herd photograph, in percent. */
const TAGS = [['Mugisha', 17, 19], ['Nakato', 62, 20], ['Kato', 3, 34]] as const;
const wrap = 'mx-auto w-full max-w-6xl px-5 sm:px-8';
/* eslint-disable @next/next/no-img-element */

/** The main page: what the app is for, and the way in. */
export function Welcome() {
  const { t, lang, setLang, date } = useT();
  const { today, farm, demo } = useFarm();
  const forms = useForms();
  const router = useRouter();
  const [account, setAccount] = useState(false), [credits, setCredits] = useState(false);
  const art = useMemo(() => demoRows(today), [today]);
  const facts = useMemo(() => {
    const months = Array.from({ length: 6 }, (_, i) => { const x = new Date(`${today.slice(0, 7)}-15T12:00:00`); x.setMonth(x.getMonth() - 5 + i); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; });
    const matooke = art.crops.find((c) => c.crop === 'Matooke');
    const beans = art.crops.find((c) => c.crop === 'Beans' && c.status === 'growing');
    return {
      milk: Math.round(sum(producePerDay(art.animals, art.produce, 'milk', lastDays(7, addDays(today, -1))))),
      profit: moneyIn(art.money, addDays(today, -180), today).profit,
      matooke, beans, days: beans?.harvest_on ? daysBetween(today, beans.harvest_on) : 0,
      held: art.animals.map((a) => ({ a, until: heldUntil(a.id, art.health, today, 'milk') })).find((x) => x.until),
      bars: moneyByMonth(art.money, months),
    };
  }, [art, today]);
  const most = Math.max(1, ...facts.bars.flatMap((b) => [b.income, b.expense]));

  const spread = useMemo(() => { const m = new Map<string, number>(); for (const f of sampleFarms(today)) m.set(f.district!, (m.get(f.district!) ?? 0) + 1); return m; }, [today]);

  const open = () => { enter(); router.push('/'); };
  const setUp = () => forms.farm(undefined, demo ? clearDemo : undefined);
  const ways = (
    <div className="flex flex-wrap gap-3">
      {farm && !demo ? <Button look="sun" className="!min-h-14 !px-7 text-[17px]" onClick={open}>{t('Open {farm}', { farm: farm.name })}<ArrowRight size={20} /></Button> : <>
        <Button look="sun" className="!min-h-14 !px-7 text-[17px]" onClick={setUp}>{t('Set up my farm')}<ArrowRight size={20} /></Button>
        <button type="button" onClick={farm ? open : loadDemo} className="glass min-h-14 rounded-full px-6 text-[17px] font-semibold text-white hover:bg-black/60">{farm ? t('Back to the sample farm') : t('Look around a sample farm')}</button>
      </>}
    </div>
  );
  const card = 'relative flex flex-col overflow-hidden rounded-[2rem] p-6 sm:p-8';
  const Head = ({ title, text }: { title: string; text: string }) => <><h3 className="text-[27px] font-bold tracking-tight sm:text-[32px]">{title}</h3><p className="mt-2 max-w-md text-[17px] opacity-85">{text}</p></>;
  const Answer = ({ ask, say }: { ask: string; say: ReactNode }) => <li className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-line py-5"><span className="text-[19px] text-mute">{ask}</span><span className="num font-display text-[27px] font-bold sm:text-[34px]">{say}</span></li>;

  return (
    <div className="bg-bg">
      <header className="relative isolate flex min-h-[max(640px,100svh)] flex-col justify-between bg-[#0e3b2b] text-white">
        <FarmScene d={art} today={today} still headroom={0.34} className="!absolute inset-0 -z-10" />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-[#04140d]/85 via-[#04140d]/20 via-55% to-[#04140d]/35 lg:from-[#04140d]/45 lg:via-transparent lg:to-[#04140d]/30" />
        <div className="absolute inset-0 -z-10 hidden bg-linear-to-r from-[#04140d]/75 via-[#04140d]/30 via-45% to-transparent to-70% lg:block" />
        <div className={`${wrap} flex flex-wrap items-center justify-between gap-3 pt-5`}>
          <span className="flex items-center gap-3"><Logo size={42} /><span className="font-display text-2xl font-bold">Shamba Pro</span></span>
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-ink"><Choice label={t('Language')} value={lang} onChange={setLang} options={LANGS} /></span>
            <LookButton short className="glass size-12 justify-center rounded-full text-white hover:bg-black/60" />
            {cloudReady && !farm && <button type="button" onClick={() => setAccount(true)} className="glass min-h-11 rounded-full px-5 font-semibold">{t('Sign in')}</button>}
          </span>
        </div>
        <main className={`${wrap} pt-40 pb-10 sm:pb-14`}>
          <h1 className="max-w-3xl text-[46px] leading-[0.98] font-bold tracking-tight sm:text-[76px]">{t('Run your farm like the business it is.')}</h1>
          <p className="mt-5 max-w-xl text-lg text-white/90 sm:text-xl">{t('Shamba Pro shows what you have, what you earn and what needs you today. Animals, milk, crops, stock and money, all in one place.')}</p>
          <div className="mt-8">{ways}</div>
        </main>
      </header>

      <section className={`${wrap} grid gap-10 py-20 lg:grid-cols-2 lg:gap-16 lg:py-28`}>
        <div>
          <h2 className="text-[38px] leading-[1.03] font-bold tracking-tight sm:text-[54px]">{t('You know your farm by heart. Now know it by numbers.')}</h2>
          <p className="mt-5 max-w-lg text-lg text-mute">{t('Exercise books get lost and memory fades. Write it down once in Shamba Pro and the answer is there when the buyer, the vet or the bank asks.')}</p>
        </div>
        <div>
          <ul>
            <Answer ask={t('How much milk this past week?')} say={`${facts.milk} L`} />
            <Answer ask={t('What did we earn in six months?')} say={formatMoney('UGX', facts.profit, true)} />
            {facts.beans && <Answer ask={t('When are the beans ready?')} say={facts.days > 0 ? t('in {n} days', { n: facts.days }) : t('Ready')} />}
          </ul>
          <p className="border-t border-line pt-4 text-[15px] text-mute">{t('Answers from the sample farm.')}</p>
        </div>
      </section>

      <section className={`${wrap} grid gap-4 pb-20 lg:grid-cols-6 lg:pb-28`}>
        <article className={`${card} bg-[#0b3425] bg-[radial-gradient(ellipse_75%_55%_at_50%_82%,#2c8a60,#176043_45%,#0b3425)] text-white sm:min-h-[580px] lg:col-span-4`}>
          <Head title={t('Every animal, by name')} text={t('Its tag, mother, calves, weight, treatments and milk. Tap Nakato and see her whole life on the farm.')} />
          <div className="relative -mx-5 mt-auto -mb-4 pt-6 sm:-mx-4 sm:-mb-5 sm:pt-0" aria-hidden>
            <div className="relative">
              <img src={asset('views/herd.webp')} width={2000} height={1010} alt="" loading="lazy" className="h-auto w-full" />
              {TAGS.map(([name, x, y]) => { const a = art.animals.find((k) => k.name === name); return a && <span key={name} className="absolute hidden items-center gap-1.5 rounded-lg bg-sun px-2.5 py-1 text-[15px] font-bold text-onsun shadow-lg sm:flex" style={{ left: `${x}%`, top: `${y}%` }}><span className="size-2 rounded-full bg-[#0b3425]" />{name}<span className="num font-medium opacity-75">{a.tag}</span></span>; })}
            </div>
          </div>
        </article>
        <article className={`${card} min-h-[400px] bg-[#b23a1e] text-white lg:col-span-2`}>
          <Head title={t('Never sell milk too soon')} text={t('Record a treatment and Shamba Pro counts the safe days for you.')} />
          {facts.held && <div className="mt-auto rounded-2xl bg-white p-4 text-[#10261c]"><Syringe size={24} className="mb-2 text-[#b23a1e]" /><p className="font-semibold">{t('Do not sell milk from {name} until after {date}', { name: facts.held.a.name, date: date(facts.held.until!) })}</p></div>}
        </article>
        <article className={`${card} min-h-[400px] bg-sun text-onsun lg:col-span-3`}>
          <Head title={t('See what really pays')} text={t('Every sale and every cost, by month and by kind. Know what brings money in and what eats it up.')} />
          <div className="mt-auto flex h-36 items-end gap-3 pt-8" aria-hidden>{facts.bars.map((b) => <span key={b.month} className="flex h-full flex-1 items-end gap-1"><span className="flex-1 rounded-t-md bg-[#0e3b2b]" style={{ height: `${(b.income / most) * 100}%` }} /><span className="flex-1 rounded-t-md bg-[#0e3b2b]/30" style={{ height: `${(b.expense / most) * 100}%` }} /></span>)}</div>
          <p className="mt-3 flex gap-5 text-[15px] font-semibold"><span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-[#0e3b2b]" />{t('Money in')}</span><span className="flex items-center gap-2"><span className="size-3 rounded-sm bg-[#0e3b2b]/30" />{t('Money out')}</span></p>
        </article>
        <article className={`${card} min-h-[400px] text-white lg:col-span-3`}>
          <img src={asset('views/plantation.webp')} alt="" loading="lazy" className="absolute inset-0 size-full object-cover object-[62%_50%]" /><div className="absolute inset-0 bg-linear-to-b from-[#04140d]/90 via-[#04140d]/50 via-45% to-[#04140d]/20" />
          <div className="relative"><Head title={t('Watch every field grow')} text={t('Open your farm in 3D and see each plot at the stage its crop has reached today.')} /></div>
          {facts.matooke?.harvest_on && <div className="glass relative mt-auto flex items-center gap-4 rounded-2xl p-3 pr-5"><Ring value={growth(facts.matooke, today) ?? 0} size={62} width={6}><span className="num text-[15px] font-bold">{Math.round((growth(facts.matooke, today) ?? 0) * 100)}%</span></Ring>
            <p className="min-w-0"><span className="block font-display text-[21px] leading-tight font-bold">{t('Matooke')}</span><span>{t('Harvest')} {t('in {n} days', { n: daysBetween(today, facts.matooke.harvest_on) })}</span></p></div>}
        </article>
        <article className={`${card} bg-panel lift lg:col-span-6`}>
          <div className="grid items-center gap-8 lg:grid-cols-2">
            <div><Head title={t('Warned before it runs out')} text={t('Feed, medicine and seed count down as you use them. Births, harvests and expiry dates come up before the day, not after.')} /></div>
            <ul className="space-y-3">
              {art.crops.filter((c) => c.status === 'growing').slice(0, 3).map((c) => { const left = c.harvest_on ? daysBetween(today, c.harvest_on) : 0; return (
                <li key={c.id} className="flex items-center gap-4 rounded-2xl bg-soft p-2.5 pr-5"><span className="size-14 shrink-0 rounded-xl" style={{ background: `url(${cropTile(c, today)}) center / 150px` }} /><span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-4"><span className="font-semibold">{t(c.crop)}</span><span className="num text-mute">{left > 0 ? `${t('Harvest')} ${t('in {n} days', { n: left })}` : t('Ready to harvest')}</span></span></li>
              ); })}
            </ul>
          </div>
        </article>
      </section>

      <section className="bg-[#0e3b2b] py-20 text-[#f3f8ef] lg:py-28">
        <div className={`${wrap} grid gap-12 lg:grid-cols-2`}>
          <div><h2 className="text-[38px] leading-[1.03] font-bold tracking-tight sm:text-[54px]">{t('No network? Keep working.')}</h2>
            <p className="mt-5 max-w-lg text-lg opacity-85">{t('Shamba Pro was made for the garden, not the office. Everything is saved on your phone first, so it opens and records with no internet at all.')}</p></div>
          <ul className="grid content-center gap-6 text-[19px] font-semibold">
            {([[CloudOff, t('Works without internet')], [Languages, t('Speaks Luganda, Kiswahili and English')], [FileSpreadsheet, t('Your records open in Excel whenever you want them')]] as const).map(([Icon, s]) => <li key={s} className="flex items-center gap-4"><span className="grid size-13 shrink-0 place-items-center rounded-2xl bg-sun text-onsun"><Icon size={25} /></span>{s}</li>)}
          </ul>
        </div>
      </section>

      <section className={`${wrap} grid items-center gap-10 pt-20 lg:grid-cols-[1fr_1.1fr] lg:gap-16 lg:pt-28`}>
        <div>
          <h2 className="text-[38px] leading-[1.03] font-bold tracking-tight sm:text-[54px]">{t('Supporting many farms? See them all.')}</h2>
          <p className="mt-5 max-w-lg text-lg text-mute">{t('For co-operatives, NGOs and banks. Farmers choose what to share. You see milk, animals, vaccination and income across every district, and which farm to visit first.')}</p>
          <ButtonLink href="/programme" className="mt-7 !min-h-14 !px-7 text-[17px]">{t('Open a sample programme')}<ArrowRight size={20} /></ButtonLink>
        </div>
        <div className="lift rounded-[2rem] border border-line bg-panel p-5 sm:p-8">
          <DistrictMap values={spread} format={(n) => t('{n} farms', { n })} onPick={() => router.push('/programme')} label={t('Where the farms are')} />
          <p className="mt-3 text-center text-[15px] text-mute">{t('Sample programme: every farm, name and figure here is invented.')}</p>
        </div>
      </section>

      <section className={`${wrap} py-20 lg:py-28`}>
        <h2 className="max-w-2xl text-[38px] leading-[1.03] font-bold tracking-tight sm:text-[54px]">{t('Start this morning')}</h2>
        <ol className="mt-10 grid gap-8 sm:grid-cols-3">
          {[[t('Name your farm'), t('One short form. No account needed.')], [t('Add what you have'), t('Animals, plots and what is in the store. Do a few today and the rest later.')], [t('Open it each day'), t('Record the milk, tick off the work and see what needs you.')]].map(([a, b], i) => (
            <li key={a} className="border-t-4 border-leaf pt-5"><span className="num font-display text-[22px] font-bold text-leaf">{i + 1}</span><h3 className="mt-1 text-[25px] font-bold">{a}</h3><p className="mt-2 text-[17px] text-mute">{b}</p></li>
          ))}
        </ol>
      </section>

      <section className="relative isolate flex min-h-[600px] items-end bg-[#0e3b2b] text-white">
        <img src={asset('views/sunset.webp')} alt="" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover" /><div className="absolute inset-0 -z-10 bg-linear-to-t from-[#04140d]/90 via-[#04140d]/35 to-transparent" />
        <div className={`${wrap} pb-10`}>
          <h2 className="max-w-2xl text-[42px] leading-none font-bold tracking-tight sm:text-[64px]">{t('Your farm works hard. Let your records work too.')}</h2>
          <div className="mt-8">{ways}</div>
          <footer className="mt-14 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-white/20 pt-6 text-[15px] text-white/85"><span className="flex items-center gap-2.5"><Logo size={28} />Shamba Pro · {t('By Dr. Bulayimu Group')}</span><span className="flex items-center gap-2"><Check size={17} />{t('Your records stay on your device unless you choose to share them')}</span><button type="button" onClick={() => setCredits(true)} className="min-h-11 underline underline-offset-4">{t('Photo credits')}</button></footer>
        </div>
      </section>
      {account && <Sheet title={t('Sign in')} onClose={() => setAccount(false)}><Account /></Sheet>}
      {credits && <Sheet title={t('Photo credits')} onClose={() => setCredits(false)}>
        <ul className="divide-y divide-line">{PHOTOS.map((p) => <li key={p.from} className="py-3"><a href={p.from} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4">{p.what}</a> <span className="text-mute">{p.by}</span></li>)}</ul>
        <p className="mt-4 text-[15px] text-mute"><a href="https://creativecommons.org/licenses/by/2.0/" target="_blank" rel="noreferrer" className="underline underline-offset-4">CC BY 2.0</a>. {t('The animals were cut out of their photographs, and some were recoloured or mirrored.')}</p>
      </Sheet>}
    </div>
  );
}
