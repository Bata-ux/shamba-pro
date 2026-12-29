'use client';
import { useId, useState, type ReactNode } from 'react';
import { useT } from '@/lib/i18n';
import { Button, Sheet, useToast } from './ui';

type V = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Field = {
  name: string; label: string; type?: 'text' | 'number' | 'date' | 'select' | 'area' | 'tel' | 'check' | 'pick';
  options?: { id: string; label: string }[] | ((v: V) => { id: string; label: string }[]);
  required?: boolean; min?: number; max?: number | ((v: V) => number | undefined); whole?: boolean; hint?: string | ((v: V) => string | undefined);
  show?: (v: V) => boolean; half?: boolean; maxDate?: string; placeholder?: string; list?: string[];
};
export type FormSpec = {
  title: string; fields: Field[]; initial?: V; button?: string; done?: string; intro?: ReactNode;
  /** Runs after each change, to fill in one answer from another. */
  react?: (next: V, changed: string) => V;
  submit: (v: V) => Promise<unknown>;
  onDelete?: () => void;
};

export function FormSheet({ spec, onClose }: { spec: FormSpec; onClose: () => void }) {
  const { t } = useT();
  const toast = useToast();
  const uid = useId();
  const [v, setV] = useState<V>(() => {
    const o: V = {};
    for (const f of spec.fields) {
      const x = spec.initial?.[f.name];
      o[f.name] = f.type === 'check' ? Boolean(x) : x === undefined || x === null ? '' : String(x);
    }
    return o;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const shown = spec.fields.filter((f) => !f.show || f.show(v));
  const set = (name: string, x: unknown) => {
    setV((old) => { const n = { ...old, [name]: x }; return spec.react ? spec.react(n, name) : n; });
    setErrors((e) => ({ ...e, [name]: '' }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const out: V = {};
    const bad: Record<string, string> = {};
    for (const f of shown) {
      const raw = v[f.name];
      if (f.type === 'check') { out[f.name] = raw; continue; }
      const s = String(raw).trim();
      if (!s) { if (f.required) bad[f.name] = t('Please fill this in'); continue; }
      if (f.type === 'number') {
        const n = Number(s.replaceAll(',', ''));
        const max = typeof f.max === 'function' ? f.max(v) : f.max;
        if (!Number.isFinite(n)) bad[f.name] = t('Enter a number');
        else if (n < (f.min ?? 0)) bad[f.name] = t('Must be {n} or more', { n: f.min ?? 0 });
        else if (max !== undefined && n > max) bad[f.name] = t('Must be {n} or less', { n: max });
        else if (f.whole && !Number.isInteger(n)) bad[f.name] = t('Enter a whole number');
        else out[f.name] = n;
      } else if (f.type === 'date' && f.maxDate && s > f.maxDate) bad[f.name] = t('This date is in the future');
      else out[f.name] = s;
    }
    setErrors(bad);
    const first = Object.keys(bad)[0];
    if (first) { document.getElementById(`${uid}${first}`)?.focus(); return; }
    setBusy(true);
    try {
      await spec.submit(out);
      toast(spec.done ?? t('Saved'));
      onClose();
    } catch (err) {
      console.error(err);
      toast(t('That could not be saved. Please try again.'));
      setBusy(false);
    }
  };

  return (
    <Sheet title={spec.title} onClose={onClose} footer={
      <div className="flex gap-2">
        {spec.onDelete && <Button look="danger" onClick={() => { spec.onDelete!(); onClose(); }}>{t('Delete')}</Button>}
        <Button type="submit" form={uid} disabled={busy} className="flex-1">{spec.button ?? t('Save')}</Button>
      </div>
    }>
      {spec.intro && <div className="mb-4 text-mute">{spec.intro}</div>}
      <form id={uid} onSubmit={submit} noValidate className="grid grid-cols-2 gap-x-3 gap-y-4">
        {shown.map((f) => {
          const id = uid + f.name;
          const err = errors[f.name];
          const hint = typeof f.hint === 'function' ? f.hint(v) : f.hint;
          const options = typeof f.options === 'function' ? f.options(v) : f.options;
          const aria = { id, 'aria-invalid': !!err, 'aria-describedby': err || hint ? `${id}-h` : undefined, className: `field ${err ? '!border-clay' : ''}` };
          const on = (e: { target: { value: string } }) => set(f.name, e.target.value);
          if (f.type === 'check') return (
            <label key={f.name} className="col-span-2 flex min-h-12 items-center gap-3 rounded-xl bg-soft px-4 font-semibold">
              <input type="checkbox" checked={v[f.name]} onChange={(e) => set(f.name, e.target.checked)} className="size-5 accent-[var(--leaf)]" /> {f.label}
            </label>
          );
          return (
            <div key={f.name} className={f.half ? 'col-span-2 min-[360px]:col-span-1' : 'col-span-2'}>
              {f.type === 'pick' ? <span id={id} className="mb-1.5 block font-semibold">{f.label}</span>
                : <label htmlFor={id} className="mb-1.5 block font-semibold">{f.label}{!f.required && <span className="font-normal text-mute"> · {t('optional')}</span>}</label>}
              {f.type === 'pick' ? (
                <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-2">
                  {options!.map((o) => (
                    <button key={o.id} type="button" role="radio" aria-checked={v[f.name] === o.id} onClick={() => set(f.name, o.id)}
                      className={`min-h-11 rounded-full border-[1.5px] px-4 font-semibold ${v[f.name] === o.id ? 'border-deep bg-deep text-ondeep dark:border-leaf dark:bg-leaf dark:text-bg' : 'border-line hover:bg-soft'}`}>{o.label}</button>
                  ))}
                </div>
              ) : f.type === 'select' ? (
                <select {...aria} value={v[f.name]} onChange={on}>
                  <option value="">{f.required ? t('Choose…') : t('None')}</option>
                  {options!.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              ) : f.type === 'area' ? <textarea {...aria} rows={3} value={v[f.name]} onChange={on} maxLength={2000} />
                : <input {...aria} type={f.type === 'date' ? 'date' : f.type === 'tel' ? 'tel' : 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined}
                    max={f.maxDate} list={f.list ? `${id}-l` : undefined} placeholder={f.placeholder} value={v[f.name]} onChange={on} maxLength={200} autoComplete="off" />}
              {f.list && <datalist id={`${id}-l`}>{f.list.map((x) => <option key={x} value={x} />)}</datalist>}
              {(err || hint) && <p id={`${id}-h`} className={`mt-1 text-[15px] ${err ? 'font-semibold text-clay' : 'text-mute'}`}>{err || hint}</p>}
            </div>
          );
        })}
      </form>
    </Sheet>
  );
}
