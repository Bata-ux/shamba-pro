'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { cloud, joinFarm, myFarms, openOnlineFarm, dropOnline, putFarmOnline, sync, unsentCount, type FarmRow } from '@/lib/cloud';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { Button, Pill, useToast } from './ui';

/** Sign-in, and tying this device to an online farm. */
export function Account() {
  const { t } = useT();
  const toast = useToast();
  const { farm, farms: here, demo, linked } = useFarm();
  const anyOnline = here.some((f) => f.linked);
  const [session, setSession] = useState<Session | null>(null);
  const [mode, setMode] = useState<'in' | 'up' | 'forgot' | 'reset'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [farms, setFarms] = useState<FarmRow[] | null>(null);
  const [share, setShare] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<number | null>(null);
  const real = Boolean(farm) && !demo;

  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setBusy(true); setMsg(null);
    try { await fn(); } catch (e) {
      const m = (e as Error).message ?? '';
      setMsg({ bad: true, text: !navigator.onLine ? t('You are offline. Connect to the internet and try again.')
        : /invalid login/i.test(m) ? t('That email and password do not match.')
        : /already registered/i.test(m) ? t('There is already an account with that email. Sign in instead.')
        : /not confirmed/i.test(m) ? t('Confirm your email first: we sent you a link.')
        : /password/i.test(m) ? t('Choose a longer password, at least 8 characters.')
        : /no farm has/i.test(m) ? t('No farm has that code. Check it and try again.')
        : t('That did not work. Please try again.') });
    } finally { setBusy(false); }
  }, [t]);

  useEffect(() => {
    if (!cloud) return;
    cloud.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = cloud.auth.onAuthStateChange((event, s) => { setSession(s); if (event === 'PASSWORD_RECOVERY') setMode('reset'); });
    if (location.hash.includes('type=recovery')) setMode('reset');
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!session) return;
    run(async () => setFarms(await myFarms()));
  }, [session, linked, run]);

  if (!cloud) return <p className="text-mute">{t('Online accounts are not switched on yet. Everything you record is kept on this device; make backups to be safe.')}</p>;

  const note = msg && <p role="alert" className={`rounded-xl px-4 py-3 font-semibold ${msg.bad ? 'bg-claysoft text-clay' : 'bg-leafsoft'}`}>{msg.text}</p>;
  const emailBox = <label className="block font-semibold">{t('Email')}<input className="field mt-1.5 font-normal" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>;
  const passBox = <label className="block font-semibold">{mode === 'reset' ? t('New password') : t('Password')}<input className="field mt-1.5 font-normal" type="password" required minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></label>;

  if (mode === 'reset' && session) return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => {
      const { error } = await cloud!.auth.updateUser({ password }); if (error) throw error;
      setMode('in'); setPassword(''); toast(t('Password changed'));
    }); }}>{passBox}{note}<Button type="submit" disabled={busy}>{t('Save new password')}</Button></form>
  );

  if (!session) return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => {
      if (mode === 'forgot') {
        const { error } = await cloud!.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/settings` });
        if (error) throw error;
        setMsg({ text: t('If that email has an account, a link is on its way.') });
      } else if (mode === 'up') {
        const { data, error } = await cloud!.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/settings` } });
        if (error) throw error;
        if (!data.session) setMsg({ text: t('Check your email and tap the link to finish.') });
      } else {
        const { error } = await cloud!.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    }); }}>
      <p className="text-mute">{t('An account keeps your records safe if the phone is lost, and lets your family or workers record too.')}</p>
      {emailBox}{mode !== 'forgot' && passBox}{note}
      <Button type="submit" disabled={busy} className="w-full">{mode === 'in' ? t('Sign in') : mode === 'up' ? t('Create account') : t('Send me a link')}</Button>
      <div className="flex flex-wrap justify-between gap-2 font-semibold text-leaf">
        <button type="button" className="min-h-10 underline underline-offset-4" onClick={() => { setMode(mode === 'up' ? 'in' : 'up'); setMsg(null); }}>{mode === 'up' ? t('I already have an account') : t('Create account')}</button>
        <button type="button" className="min-h-10 underline underline-offset-4" onClick={() => { setMode(mode === 'forgot' ? 'in' : 'forgot'); setMsg(null); }}>{mode === 'forgot' ? t('Sign in') : t('Forgot password?')}</button>
      </div>
    </form>
  );

  const signOut = () => run(async () => {
    if (anyOnline && leaving === null) {
      await sync();
      const n = await unsentCount();
      if (n) { setLeaving(n); return; }
    }
    await cloud!.auth.signOut({ scope: 'local' });
    await dropOnline();
    setLeaving(null); setFarms(null);
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><p className="font-semibold break-all">{session.user.email}</p>{linked && <Pill tone="good">{t('This farm is online')}</Pill>}</div>
        <Button look={leaving === null ? 'plain' : 'danger'} small disabled={busy} onClick={signOut}>{leaving === null ? t('Sign out') : t('Sign out and lose them')}</Button>
      </div>
      {leaving !== null && <p role="alert" className="rounded-xl bg-claysoft px-4 py-3 font-semibold text-clay">{t('{n} records have not been sent yet. Signing out removes them from this device for good.', { n: leaving })}</p>}
      {note}
      {farms && (
        <div className="space-y-4">
          {farms.filter((f) => f.id !== linked).map((f) => (
            <div key={f.id} className="rounded-2xl bg-soft p-4">
              <p className="font-display text-xl font-bold">{f.name}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button small disabled={busy} onClick={() => run(async () => { await openOnlineFarm(f.id, false); })}>{t('Open this farm')}</Button>
                {real && !linked && !here.some((x) => x.linked === f.id) && <Button small look="plain" disabled={busy} onClick={() => run(async () => { await openOnlineFarm(f.id, true); })}>{t("Put {name}'s records into it", { name: farm!.name })}</Button>}
              </div>
            </div>
          ))}
          {real && !linked && <Button className="w-full" disabled={busy} onClick={() => run(() => putFarmOnline(farm!.name))}>{t('Put {name} online', { name: farm!.name })}</Button>}
          {!real && !farms.length && <p className="text-mute">{t('Set up your farm first, then come back here to put it online. Or join one with a code.')}</p>}
          <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(() => joinFarm(code, false)); }}>
            <label className="min-w-0 flex-1 font-semibold">{t('Join with a farm code')}<input className="field mt-1.5 font-normal uppercase" required value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" /></label>
            <Button type="submit" look="plain" disabled={busy}>{t('Join')}</Button>
          </form>
          {real && <p className="text-[15px] text-mute">{t('A farm you open or join is added beside the ones already on this device.')}</p>}
        </div>
      )}
      {linked && (
        <div className="rounded-2xl bg-soft p-4">
          <p className="font-semibold">{t('Let someone else record too')}</p>
          <p className="mt-1 text-[15px] text-mute">{t('They create an account, then enter this code. They will see and can change everything, including money.')}</p>
          {share && <p className="num mt-3 font-display text-2xl font-bold tracking-wider break-all select-all">{share}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            {[false, true].map((fresh) => (share || !fresh) && (
              <Button key={String(fresh)} small look="plain" disabled={busy} onClick={() => run(async () => {
                const { data, error } = await cloud!.rpc('farm_code', { p_farm: linked, p_new: fresh });
                if (error) { setMsg({ bad: true, text: t('Only the person who put the farm online can share it.') }); return; }
                setShare(data as string);
              })}>{fresh ? t('Make a new code') : t('Show the farm code')}</Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
