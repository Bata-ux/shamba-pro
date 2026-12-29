'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useFarm } from '@/lib/farm';
import { LANGS, useT } from '@/lib/i18n';
import { wipe } from '@/lib/db';
import { download, makeBackup, restoreBackup } from '@/lib/files';
import { Account } from '@/components/account';
import { wants3d } from '@/components/farm-scene';
import { useForms } from '@/components/forms';
import { Button, Choice, Page, Section, Sheet, useToast } from '@/components/ui';

type InstallEvent = Event & { prompt: () => Promise<void> };
export default function Settings() {
  const { farm, demo, linked, today } = useFarm();
  const { t, lang, setLang } = useT();
  const forms = useForms();
  const toast = useToast();
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [theme, setTheme] = useState('system');
  const [scene, setScene] = useState('on');
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [erase, setErase] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => {
    setTheme(localStorage.getItem('theme') ?? 'system');
    setScene(wants3d() ? 'on' : 'off');
    const f = (e: Event) => { e.preventDefault(); setInstall(e as InstallEvent); };
    addEventListener('beforeinstallprompt', f);
    return () => removeEventListener('beforeinstallprompt', f);
  }, []);
  const pickTheme = (x: string) => {
    setTheme(x);
    localStorage.setItem('theme', x);
    document.documentElement.dataset.theme = x === 'system' ? (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light') : x;
  };
  const backup = async () => download(`shamba-pro-backup-${today}.json`, await makeBackup(), 'application/json');
  const restore = async () => {
    try { await restoreBackup(pending!); toast(t('Backup restored')); } catch (e) { console.error(e); toast(t('That file is not a Shamba Pro backup.')); }
    setPending(null);
  };
  return (
    <Page title={t('Settings')}>
      <div className="max-w-2xl space-y-10">
        {demo && <div id="start" className="rounded-2xl bg-sun p-6 text-onsun"><h2 className="text-2xl font-bold">{t('Ready to record your own farm?')}</h2><p className="mt-1">{t('The sample farm is cleared away and you start fresh.')}</p>
          <Button className="mt-4 dark:!bg-deep dark:!text-ondeep" onClick={() => forms.farm(undefined, async () => { await wipe(); router.push('/'); })}>{t('Set up my farm')}</Button></div>}
        <Section title={t('Language')}><div className="flex"><Choice label={t('Language')} value={lang} onChange={setLang} options={LANGS} /></div></Section>
        <Section title={t('Look')}><div className="flex"><Choice label={t('Look')} value={theme} onChange={pickTheme} options={[{ id: 'system', label: t('Same as phone') }, { id: 'light', label: t('Light') }, { id: 'dark', label: t('Dark') }]} /></div></Section>
        <Section title={t('Farm pictures')}><div className="flex"><Choice label={t('Farm pictures')} value={scene} onChange={(x) => { setScene(x); localStorage.setItem('scene', x); }} options={[{ id: 'on', label: t('In 3D') }, { id: 'off', label: t('Simple, saves battery') }]} /></div></Section>
        {!demo && <Section title={t('Farm')}><div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-soft p-5"><div><p className="font-display text-xl font-bold">{farm!.name}</p><p className="text-mute">{[farm!.owner, farm!.place, farm!.currency].filter(Boolean).join(' · ')}</p></div><Button look="plain" small onClick={() => forms.farm(farm!)}>{t('Edit')}</Button></div><Button look="plain" small className="mt-3" onClick={forms.goals}>{t('Farm goals')}</Button></Section>}
        <Section title={t('Account and sharing')}><Account /></Section>
        {install && <Section title={t('Put it on your phone')}><p className="mb-3 text-mute">{t('Opens like any other app, also without internet.')}</p><Button look="sun" onClick={async () => { await install.prompt(); setInstall(null); }}>{t('Install Shamba Pro')}</Button></Section>}
        {!demo && (
          <Section title={t('Backup')}>
            <p className="mb-4 text-mute">{t('A backup is one file with everything in it. Keep it somewhere other than this phone, like email or WhatsApp to yourself.')}</p>
            <div className="flex flex-wrap gap-2"><Button onClick={backup}>{t('Save a backup')}</Button><Button look="plain" onClick={() => file.current!.click()}>{t('Restore from a backup')}</Button></div>
            <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setPending(await f.text()); }} />
          </Section>
        )}
        {!linked && <Section title={t('Erase')}><Button look="danger" onClick={() => setErase(true)}>{t('Erase everything on this device')}</Button></Section>}
        <p className="border-t border-line pt-6 text-[15px] text-mute">Shamba Pro 2 · {t('By Dr. Bulayimu Group')}</p>
      </div>
      {erase && <Sheet title={t('Erase everything?')} onClose={() => setErase(false)} footer={<div className="flex gap-2"><Button look="plain" className="flex-1" onClick={() => setErase(false)}>{t('Keep it')}</Button><Button look="danger" className="flex-1" onClick={async () => { await wipe(true); router.push('/'); }}>{t('Erase')}</Button></div>}><p>{t('Every record on this device is deleted and cannot be brought back without a backup.')}</p></Sheet>}
      {pending && <Sheet title={t('Restore this backup?')} onClose={() => setPending(null)} footer={<div className="flex gap-2"><Button look="plain" className="flex-1" onClick={() => setPending(null)}>{t('Cancel')}</Button><Button className="flex-1" onClick={restore}>{t('Restore')}</Button></div>}><p>{linked ? t('Its records replace the matching ones on the shared farm, for everyone.') : t('It replaces everything on this device.')}</p></Sheet>}
    </Page>
  );
}
