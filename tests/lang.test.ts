import { expect, it } from 'vitest';
import { lg } from '@/lib/lang/lg';
import { sw } from '@/lib/lang/sw';
import { translate } from '@/lib/i18n';
const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
it('has the same phrases in both languages, with every blank kept', () => {
  expect(Object.keys(lg)).toEqual(Object.keys(sw));
  for (const d of [lg, sw]) for (const [k, v] of Object.entries(d)) expect(`${k} ${holes(v)}`).toBe(`${k} ${holes(k)}`);
});
it('uses the singular in English', () => {
  expect(translate('en', 'Expires in {n} days', { n: 1 })).toBe('Expires in 1 day');
  expect(translate('en', 'Expires in {n} days', { n: 21 })).toBe('Expires in 21 days');
  expect(translate('en', '{n} acres', { n: 0.1 })).toBe('0.1 acres');
});
