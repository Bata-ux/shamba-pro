'use client';
import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send } from 'lucide-react';
import { cloud } from '@/lib/cloud';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { farmSummary } from '@/lib/summary';
import { Button, ButtonLink, Empty, Page } from '@/components/ui';

type Turn = { role: 'user' | 'assistant'; text: string };
/* eslint-disable @typescript-eslint/no-explicit-any */
export default function Assistant() {
  const { farm, d, today } = useFarm();
  const { t, lang } = useT();
  const [state, setState] = useState<'loading' | 'ready' | 'off' | 'signin' | 'offline'>('loading');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [listening, setListening] = useState(false);
  const [canHear, setCanHear] = useState(false);
  const hear = useRef<any>(null);
  const end = useRef<HTMLDivElement>(null);
  const stop = useRef<AbortController | null>(null);

  useEffect(() => {
    // Browsers understand spoken English and Kiswahili, but not Luganda.
    setCanHear(lang !== 'lg' && Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition));
  }, [lang]);
  useEffect(() => {
    (async () => {
      try {
        const s = await (await fetch('/api/assistant')).json();
        if (!s.ready) return setState('off');
        if (s.account && !(await cloud?.auth.getSession())?.data.session) return setState('signin');
        setState('ready');
      } catch { setState('offline'); }
    })();
    return () => { stop.current?.abort(); hear.current?.abort(); };
  }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [turns]);

  const ask = async (q: string) => {
    q = q.trim();
    if (!q || busy) return;
    const next: Turn[] = [...turns, { role: 'user', text: q }];
    setTurns(next); setText(''); setError(''); setBusy(true);
    let answer = '';
    try {
      const token = (await cloud?.auth.getSession())?.data.session?.access_token;
      stop.current = new AbortController();
      const res = await fetch('/api/assistant', {
        method: 'POST', signal: stop.current.signal,
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        body: JSON.stringify({ turns: next.slice(-19), records: farmSummary(farm!, d, today), lang }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        answer += value;
        setTurns([...next, { role: 'assistant', text: answer }]);
      }
      if (!answer) throw new Error('failed');
    } catch (e) {
      const m = (e as Error).message;
      // The question goes back in the box so it can be sent again.
      setTurns(turns); setText(q);
      setError(!navigator.onLine ? t('You are offline. Connect to the internet and try again.') : m === 'limit' ? t('You have asked 40 questions today. Come back tomorrow.')
        : m === 'signin' ? t('Please sign in again.') : m === 'busy' ? t('The assistant is busy. Try again in a minute.') : t('No answer came back. Please try again.'));
    } finally { setBusy(false); }
  };

  const listen = () => {
    if (listening) { hear.current?.stop(); return; }
    const R = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const r = new R();
    r.lang = lang === 'sw' ? 'sw-KE' : 'en-GB';
    r.onresult = (e: any) => setText(Array.from(e.results, (x: any) => x[0].transcript).join(' '));
    r.onerror = () => setError(t('The microphone did not work. You can type instead.'));
    r.onend = () => setListening(false);
    hear.current = r; setListening(true); setError(''); r.start();
  };

  const ideas = [t('What should I do first today?'), t('Which cow gives the least milk, and why might that be?'), t('Where can I save money?'), t('What can I plant after beans?')];
  return (
    <Page title={t('Ask about your farm')} sub={state === 'ready' ? t('Your question and a summary of your records go to an AI service. It can be wrong; for a sick animal, call a vet.') : undefined}>
      {state === 'loading' ? null : state !== 'ready' ? (
        <Empty title={{ off: t('The assistant is not switched on yet'), signin: t('Sign in to ask questions'), offline: t('The assistant needs internet') }[state]}
          text={{ off: t('It has to be set up with an AI key first. The rest of the app works without it.'), signin: t('Questions are counted per person, so the assistant needs an account.'), offline: t('Everything else works offline. Come back here when you are connected.') }[state]}>
          {state === 'signin' && <ButtonLink href="/settings">{t('Sign in')}</ButtonLink>}
        </Empty>
      ) : (
        <div className="max-w-3xl">
          {!turns.length && <div className="mb-8 flex flex-wrap gap-2">{ideas.map((q) => <Button key={q} look="plain" className="!h-auto py-2.5 text-left" onClick={() => ask(q)}>{q}</Button>)}</div>}
          <div className="space-y-5" aria-live="polite" aria-busy={busy}>
            {turns.map((x, i) => x.role === 'user'
              ? <p key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-deep px-5 py-3 whitespace-pre-wrap text-ondeep">{x.text}</p>
              : <p key={i} className="max-w-prose text-[17px] whitespace-pre-wrap">{x.text}</p>)}
            {busy && turns.at(-1)?.role === 'user' && <p className="animate-pulse text-mute">{t('Looking at your records…')}</p>}
          </div>
          {error && <p role="alert" className="mt-5 rounded-xl bg-claysoft px-4 py-3 font-semibold text-clay">{error}</p>}
          <form className="sticky bottom-24 mt-8 flex items-end gap-2 rounded-3xl border-[1.5px] border-line bg-panel p-2 lg:bottom-6 lg:mr-0" onSubmit={(e) => { e.preventDefault(); ask(text); }}>
            <textarea aria-label={t('Your question')} rows={1} value={text} maxLength={2000} placeholder={listening ? t('Listening…') : t('Your question')} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(text); } }} className="field-sizing-content max-h-40 min-h-12 flex-1 resize-none bg-transparent px-3 py-3 outline-none" />
            {canHear && <button type="button" onClick={listen} aria-label={listening ? t('Stop listening') : t('Speak')} className={`grid size-12 shrink-0 place-items-center rounded-full ${listening ? 'bg-claysoft text-clay' : 'bg-soft'}`}>{listening ? <MicOff size={20} /> : <Mic size={20} />}</button>}
            <button type="submit" disabled={busy || !text.trim()} aria-label={t('Send')} className="grid size-12 shrink-0 place-items-center rounded-full bg-sun text-onsun disabled:opacity-40"><Send size={20} /></button>
          </form>
          <div ref={end} className="h-24 lg:h-6" />
        </div>
      )}
    </Page>
  );
}
