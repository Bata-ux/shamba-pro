'use client';
import { useMemo, useState } from 'react';
import { demoRows, loadDemo } from '@/lib/demo';
import { cloudReady } from '@/lib/cloud';
import { useFarm } from '@/lib/farm';
import { LANGS, useT } from '@/lib/i18n';
import { FarmScene } from './farm-scene';
import { useForms } from './forms';
import { Account } from './account';
import { Logo } from './shell';
import { Button, Choice, Sheet } from './ui';

export function Welcome() {
  const { t, lang, setLang } = useT();
  const { today } = useFarm();
  const forms = useForms();
  const [account, setAccount] = useState(false);
  const art = useMemo(() => demoRows(today), [today]);
  return (
    <div className="flex min-h-dvh flex-col bg-deep text-ondeep lg:flex-row">
      <FarmScene d={art} today={today} still headroom={0.2} className="h-[32dvh] lg:order-2 lg:h-auto lg:flex-1" />
      <main className="flex flex-1 flex-col justify-between gap-8 px-6 py-7 sm:px-12 lg:max-w-[34rem] lg:py-12">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4"><div className="flex items-center gap-3"><Logo size={42} /><span className="font-display text-2xl font-bold">Shamba Pro</span></div>
          <div className="text-ink"><Choice label={t('Language')} value={lang} onChange={setLang} options={LANGS} /></div></div>
        <div>
          <h1 className="text-[42px] leading-[1.02] font-bold tracking-tight sm:text-[56px]">{t('Know your farm, every day.')}</h1>
          <p className="mt-4 max-w-md text-lg text-ondeep/85">{t('Animals, milk, crops, stock and money in one place. It works without internet and speaks Luganda, Kiswahili and English.')}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button look="sun" onClick={() => forms.farm()}>{t('Set up my farm')}</Button>
            <button type="button" onClick={loadDemo} className="min-h-12 rounded-full border-[1.5px] border-ondeep/40 px-5 font-semibold hover:bg-deep2">{t('Look around a sample farm')}</button>
          </div>
          {cloudReady && <button type="button" onClick={() => setAccount(true)} className="mt-4 min-h-11 font-semibold text-sun underline underline-offset-4">{t('I already have an account')}</button>}
        </div>
        <p className="text-[15px] text-ondeep/70">{t('By Dr. Bulayimu Group')}</p>
      </main>
      {account && <Sheet title={t('Sign in')} onClose={() => setAccount(false)}><Account /></Sheet>}
    </div>
  );
}
