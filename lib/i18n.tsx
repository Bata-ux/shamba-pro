'use client';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { lg } from './lang/lg';
import { sw } from './lang/sw';
import { parseDay, type Day } from './dates';

export type Lang = 'en' | 'lg' | 'sw';
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' }, { id: 'lg', label: 'Luganda' }, { id: 'sw', label: 'Kiswahili' },
];
const DICT: Record<Lang, Record<string, string>> = { en: {}, lg, sw };
type Vars = Record<string, string | number>;

/** The English phrase is the key, so a missing translation still reads as English. */
export const translate = (lang: Lang, key: string, vars?: Vars) => {
  const s = DICT[lang][key] ?? key;
  const out = vars ? s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? '')) : s;
  return lang === 'en' && vars ? out.replace(/(?<![\d.,])1 (more )?(day|month|year|acre|plot|record|farm|bird|district|animal)s\b/g, '1 $1$2') : out;
};

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: 'en', setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState<Lang>('en');
  useEffect(() => {
    const l = localStorage.getItem('lang') as Lang | null;
    if (l && l in DICT) { set(l); document.documentElement.lang = l; }
  }, []);
  const setLang = (l: Lang) => { set(l); localStorage.setItem('lang', l); document.documentElement.lang = l; };
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

const MONTHS_LG = ['Gatonnya', 'Mukutulansanja', 'Mugulansigo', 'Kafuumuulampawu', 'Muzigo', 'Ssebaaseka', 'Kasambula', 'Muwakanya', 'Mutunda', 'Mukulukusabitungotungo', 'Museenene', 'Ntenvu'];
const DAYS_LG = ['Ssande', 'Bbalaza', 'Lwakubiri', 'Lwakusatu', 'Lwakuna', 'Lwakutaano', 'Lwamukaaga'];

export function useT() {
  const { lang, setLang } = useContext(Ctx);
  return useMemo(() => {
    const locale = lang === 'sw' ? 'sw-KE' : 'en-GB';
    const t = (key: string, vars?: Vars) => translate(lang, key, vars);
    /** Browsers have no Luganda calendar: long dates use its own names, short ones stay in English. */
    const date = (d: Day, style: 'short' | 'long' | 'full' = 'short') => {
      const x = parseDay(d);
      if (style === 'full') {
        return lang === 'lg' ? `${DAYS_LG[x.getDay()]}, ${x.getDate()} ${MONTHS_LG[x.getMonth()]}`
          : x.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
      }
      return x.toLocaleDateString(locale, { day: 'numeric', month: 'short', ...(style === 'long' && { year: 'numeric' }) });
    };
    const month = (m: string) => parseDay(`${m}-01`).toLocaleDateString(locale, { month: 'short' });
    /** 1 bag, 3 bags. Only English changes the word. */
    const unit = (u: string, n: number) => (lang === 'en' && n !== 1 && !['kg', 'ml', ''].includes(u) ? (u === 'bunch' ? 'bunches' : `${u}s`) : t(u));
    return { t, unit, lang, setLang, date, month };
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps
}
