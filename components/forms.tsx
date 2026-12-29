'use client';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { newId, save } from '@/lib/db';
import { addFarm, go, moveAnimals, moveStock } from '@/lib/farms';
import { addDays } from '@/lib/dates';
import { stockLevels } from '@/lib/calc';
import { recordBirth, remove, removeAnimals, saveBreeding, saveFieldLog, saveHealth, saveHerdHealth, saveItem, saveMove } from '@/lib/actions';
import { CATEGORIES, CROPS, CURRENCIES, EXPENSE, FIELDWORK, HEALTH, INCOME, ROLES, SPECIES, UNITS } from '@/lib/options';
import type * as T from '@/lib/types';
import { FormSheet, type FormSpec } from './form';
import { useToast } from './ui';

const Ctx = createContext<(s: FormSpec) => void>(() => {});
export function FormProvider({ children }: { children: ReactNode }) {
  const [spec, setSpec] = useState<(FormSpec & { key: number }) | null>(null);
  const open = useMemo(() => (s: FormSpec) => setSpec({ ...s, key: Date.now() }), []);
  return <Ctx.Provider value={open}>{children}{spec && <FormSheet key={spec.key} spec={spec} onClose={() => setSpec(null)} />}</Ctx.Provider>;
}

export function useRemove() {
  const toast = useToast();
  const { t } = useT();
  return async (name: T.TableName, id: string, after?: () => void) => {
    const undo = await remove(name, id);
    after?.();
    toast(t('Deleted'), undo);
  };
}

/** Every form in the app, in one place. */
export function useForms() {
  const open = useContext(Ctx);
  const { t, date } = useT();
  const { d, today, farm, farms, demo } = useFarm();
  const del = useRemove();

  return useMemo(() => {
    const opts = (xs: string[]) => xs.map((id) => ({ id, label: t(id) }));
    const cur = farm?.currency ?? 'UGX';
    const levels = stockLevels(d.moves);
    const itemOpts = (cats?: string[]) => d.items.filter((i) => !cats || cats.includes(i.category))
      .map((i) => ({ id: i.id, label: `${i.name} (${levels.get(i.id) ?? 0} ${t(i.unit)})` }));
    const unitOf = (id: string) => { const u = d.items.find((i) => i.id === id)?.unit; return u ? t(u) : ''; };
    const stockHint = (id: string) => (id ? t('In stock: {n} {unit}', { n: levels.get(id) ?? 0, unit: unitOf(id) }) : undefined);
    const places = [...new Set([...d.plots.filter((p) => p.use === 'grazing').map((p) => p.name), ...d.animals.map((a) => a.place ?? '')])].filter(Boolean);
    const active = d.animals.filter((a) => a.status === 'active');
    const animalOpts = active.map((a) => ({ id: a.id, label: a.tag ? `${a.name} (${a.tag})` : a.name }));

    // Sample farms and real ones never exchange anything.
    const others = farms.filter((f) => !f.here && f.demo === demo);
    const toFarm = { name: 'to', label: t('Which farm'), type: 'pick' as const, options: others.map((f) => ({ id: f.store, label: f.farm.name })), required: true };
    const target = (v: { to: string }) => others.find((f) => f.store === v.to)!;
    const first = others.length === 1 ? others[0].store : undefined;

    return {
      others,
      moveAnimal: (a: T.Animal) => {
        const key = newId();
        open({
          title: t('Move {name}', { name: a.name }), button: t('Move'), done: t('Moved'), initial: { to: first, on: today, n: a.count },
          intro: t('Health records, medicine warnings and reminders go along. Milk already recorded stays on {farm}.', { farm: farm?.name ?? '' }),
          fields: [
            toFarm,
            { name: 'on', label: t('Date'), type: 'date', required: true, maxDate: today, half: true },
            { name: 'n', label: t('How many'), type: 'number', required: true, whole: true, min: 1, max: a.count, half: true, show: () => a.count > 1 },
          ],
          submit: (v) => moveAnimals(a, farm!, target(v as { to: string }), v.on, v.n ?? a.count, key),
        });
      },
      moveStock: (i: T.Item) => {
        const key = newId(), now = levels.get(i.id) ?? 0, u = t(i.unit);
        open({
          title: t('Move {name}', { name: i.name }), button: t('Move'), done: t('Moved'), initial: { to: first, date: today },
          intro: <>{t('In stock: {n} {unit}', { n: now, unit: u })}. {t('The cost stays with the farm that bought it.')}</>,
          fields: [
            toFarm,
            { name: 'qty', label: t('Amount ({unit})', { unit: u }), type: 'number', required: true, half: true, min: 0.001, max: Math.max(now, 0) },
            { name: 'date', label: t('Date'), type: 'date', required: true, maxDate: today, half: true },
            { name: 'notes', label: t('Notes') },
          ],
          submit: (v) => moveStock(i, farm!, target(v as { to: string }), v.date, v.qty, key, v.notes),
        });
      },
      animal: (a?: T.Animal) => open({
        title: a ? t('Edit {name}', { name: a.name }) : t('Add an animal'),
        initial: a ? { ...a } : { species: 'cattle', count: 1 },
        fields: [
          { name: 'species', label: t('Kind of animal'), type: 'pick', options: Object.entries(SPECIES).map(([id, s]) => ({ id, label: t(s.label) })), required: true },
          { name: 'name', label: t('Name'), required: true, half: true },
          { name: 'tag', label: t('Tag number'), half: true },
          { name: 'breed', label: t('Breed'), half: true },
          { name: 'born', label: t('Date of birth'), type: 'date', maxDate: today, half: true },
          { name: 'sex', label: t('Sex'), type: 'pick', options: [{ id: 'female', label: t('Female') }, { id: 'male', label: t('Male') }] },
          { name: 'count', label: t('How many'), type: 'number', min: 1, whole: true, required: true, half: true, hint: t('More than 1 for a flock or group') },
          { name: 'place', label: t('Where it is kept'), list: places, half: true },
          { name: 'producing', label: t('Giving milk now'), type: 'check', show: (v) => SPECIES[v.species as T.Species]?.gives === 'milk' && v.sex !== 'male' },
          { name: 'producing', label: t('Laying now'), type: 'check', show: (v) => SPECIES[v.species as T.Species]?.gives === 'eggs' && v.sex !== 'male' },
          { name: 'notes', label: t('Notes'), type: 'area' },
        ],
        submit: (v) => save('animals', { ...(a ?? { status: 'active' }), ...blank(['tag', 'breed', 'born', 'sex', 'place', 'notes']), producing: false, ...v } as T.New<T.Animal>),
      }),
      weight: (animal_id: string) => open({
        title: t('Record weight'), initial: { date: today },
        fields: [
          { name: 'kg', label: t('Weight in kg'), type: 'number', required: true, min: 0.01, max: 2000, half: true },
          { name: 'date', label: t('Date'), type: 'date', required: true, maxDate: today, half: true },
        ],
        submit: (v) => save('weights', { animal_id, ...v } as T.New<T.Weight>),
      }),
      health: (animal_id?: string, h?: T.Health) => open({
        title: h ? t('Edit health record') : t('Record health care'), initial: h ? { ...h } : { type: 'Treatment', date: today, animal_id },
        fields: [
          { name: 'animal_id', label: t('Animal'), type: 'select', options: animalOpts, required: true, show: () => !animal_id },
          { name: 'type', label: t('What was done'), type: 'pick', options: opts(HEALTH), required: true },
          { name: 'title', label: t('Illness, vaccine or reason'), required: true },
          { name: 'date', label: t('Date'), type: 'date', required: true, maxDate: today, half: true },
          { name: 'cost', label: t('Vet cost ({cur})', { cur }), type: 'number', half: true },
          { name: 'item_id', label: t('Medicine used from stock'), type: 'select', options: itemOpts(['Medicine', 'Chemical']), hint: (v) => stockHint(v.item_id) },
          { name: 'qty', label: t('Amount used'), type: 'number', min: 0.001, required: true, show: (v) => !!v.item_id, hint: (v) => unitOf(v.item_id) },
          { name: 'hold_milk_days', label: t('Keep milk or eggs back (days)'), type: 'number', whole: true, max: 365, half: true, hint: t('See the medicine label') },
          { name: 'hold_meat_days', label: t('Do not slaughter for (days)'), type: 'number', whole: true, max: 365, half: true, hint: t('See the medicine label') },
          { name: 'next_due', label: t('Next due'), type: 'date', hint: t('Adds a reminder to your tasks') },
          { name: 'notes', label: t('Notes'), type: 'area' },
        ],
        submit: (v) => saveHealth({ id: h?.id, animal_id: animal_id ?? v.animal_id, ...v } as T.New<T.Health>),
        onDelete: h && (() => del('health', h.id)),
      }),
      herdHealth: () => {
        const kinds = Object.entries(SPECIES).filter(([k]) => active.some((a) => a.species === k));
        const chosen = (k: string) => active.filter((a) => k === 'all' || a.species === k);
        open({
          title: t('Treat many animals'), initial: { who: kinds.length === 1 ? kinds[0][0] : 'all', type: 'Vaccination', date: today },
          fields: [
            { name: 'who', label: t('Which animals'), type: 'pick', options: [{ id: 'all', label: t('All') }, ...kinds.map(([id, s]) => ({ id, label: t(s.label) }))], required: true, hint: (v) => t('Adds this to {n} animal records', { n: chosen(v.who).length }) },
            { name: 'type', label: t('What was done'), type: 'pick', options: opts(HEALTH.filter((h) => h !== 'Illness')), required: true },
            { name: 'title', label: t('Illness, vaccine or reason'), required: true },
            { name: 'date', label: t('Date'), type: 'date', required: true, maxDate: today, half: true },
            { name: 'cost', label: t('Total cost ({cur})', { cur }), type: 'number', half: true },
            { name: 'hold_milk_days', label: t('Keep milk or eggs back (days)'), type: 'number', whole: true, max: 365, half: true, hint: t('See the medicine label') },
            { name: 'hold_meat_days', label: t('Do not slaughter for (days)'), type: 'number', whole: true, max: 365, half: true, hint: t('See the medicine label') },
            { name: 'next_due', label: t('Next due'), type: 'date', hint: t('Adds a reminder to your tasks') },
          ],
          submit: ({ who, ...v }) => saveHerdHealth(chosen(who), v as T.New<T.Health>, who === 'all' ? t('All animals') : t(SPECIES[who as T.Species].label)),
        });
      },
      goals: () => open({
        title: t('Farm goals'), intro: t('Goals show on your charts and on Today. Leave one empty to go without it.'), initial: { ...farm },
        fields: [
          { name: 'milk_goal', label: t('Milk a day (litres)'), type: 'number', min: 0.1, half: true },
          { name: 'profit_goal', label: t('Profit a month ({cur})', { cur }), type: 'number', min: 1, half: true },
        ],
        submit: (v) => save('farm', { ...farm, ...blank(['milk_goal', 'profit_goal']), ...v } as T.New<T.Farm>),
      }),
      breeding: (a: T.Animal, b?: T.Breeding) => {
        const n = SPECIES[a.species].carries;
        open({
          title: b ? t('Edit breeding') : t('Record breeding'), initial: b ? { ...b } : { served_on: today, due_on: n ? addDays(today, n) : '' },
          react: (v, c) => (c === 'served_on' && v.served_on && n ? { ...v, due_on: addDays(v.served_on, n) } : v),
          fields: [
            { name: 'served_on', label: t('Date served'), type: 'date', required: true, maxDate: today, half: true },
            { name: 'due_on', label: t('Expected birth'), type: 'date', half: true, hint: n ? t('Usually {n} days', { n }) : undefined },
            { name: 'sire', label: t('Bull, buck or AI') },
            { name: 'notes', label: t('Notes'), type: 'area' },
          ],
          submit: (v) => saveBreeding({ animal_id: a.id, outcome: 'waiting', ...b, ...blank(['sire', 'notes']), ...v } as T.New<T.Breeding>),
          onDelete: b && (() => del('breeding', b.id)),
        });
      },
      birth: (a: T.Animal, b: T.Breeding) => open({
        title: t('Record birth'), initial: { on: today, n: 1 }, button: t('Save birth'),
        fields: [
          { name: 'on', label: t('Date'), type: 'date', required: true, maxDate: today, half: true },
          { name: 'n', label: t('Born alive'), type: 'number', required: true, whole: true, max: 30, half: true },
          { name: 'names', label: t('Names'), hint: t('Separate with commas. More than 3 young are kept as one group.'), show: (v) => Number(v.n) > 0 },
          { name: 'sex', label: t('Sex'), type: 'pick', options: [{ id: 'female', label: t('Female') }, { id: 'male', label: t('Male') }], show: (v) => Number(v.n) > 0, hint: t('Leave empty if mixed; you can set it later.') },
        ],
        submit: (v) => {
          const names = String(v.names ?? '').split(',').map((s) => s.trim()).filter(Boolean);
          const name = (i: number) => names[i] ?? t("{name}'s young {n}", { name: a.name, n: i + 1 });
          return recordBirth(b, v.on, v.n > 3 ? [{ name: names[0] ?? t("{name}'s litter", { name: a.name }), sex: v.sex, count: v.n }]
            : Array.from({ length: v.n }, (_, i) => ({ name: name(i), sex: v.sex })));
        },
      }),
      leave: (a: T.Animal, how: 'sold' | 'dead' | 'given') => open({
        title: how === 'sold' ? t('Sell {name}', { name: a.name }) : how === 'given' ? t('Pass on {name}', { name: a.name }) : t('Record a death'),
        intro: how === 'given' ? t('For an animal given to another family, for example under a pass-on promise. It is counted in your reports.') : undefined, initial: { on: today, n: a.count },
        fields: [
          { name: 'on', label: t('Date'), type: 'date', required: true, maxDate: today, half: true },
          { name: 'n', label: t('How many'), type: 'number', required: true, whole: true, min: 1, max: a.count, half: true, show: () => a.count > 1 },
          { name: 'price', label: t('Total price ({cur})', { cur }), type: 'number', show: () => how === 'sold', hint: t('Added to your income') },
          { name: 'party', label: t('Buyer'), show: () => how === 'sold' },
          { name: 'to', label: t('Who received it'), show: () => how === 'given', hint: t('Stays on your farm record. It is never put in a shared summary.') },
        ],
        submit: (v) => removeAnimals(a, how, v.on, v.n ?? a.count, v.price, v.party ?? v.to),
      }),
      plot: (p?: T.Plot) => open({
        title: p ? t('Edit {name}', { name: p.name }) : t('Add a plot'), initial: p ? { ...p } : { use: 'crops' },
        fields: [
          { name: 'name', label: t('Name'), required: true, half: true },
          { name: 'acres', label: t('Size in acres'), type: 'number', min: 0.01, max: 100000, required: true, half: true },
          { name: 'use', label: t('Used for'), type: 'pick', options: [{ id: 'crops', label: t('Crops') }, { id: 'grazing', label: t('Grazing') }], required: true },
          { name: 'notes', label: t('Notes'), type: 'area' },
        ],
        submit: (v) => save('plots', { ...p, ...blank(['notes']), ...v } as T.New<T.Plot>),
        onDelete: p && (() => del('plots', p.id)),
      }),
      crop: (plot_id?: string, c?: T.Crop) => open({
        title: c ? t('Edit crop') : t('Plant a crop'), initial: c ? { ...c } : { plot_id, planted_on: today },
        react: (v, ch) => {
          const n = CROPS[v.crop]?.days;
          return (ch === 'crop' || ch === 'planted_on') && n && v.planted_on ? { ...v, harvest_on: addDays(v.planted_on, n) } : v;
        },
        fields: [
          { name: 'crop', label: t('Crop'), type: 'select', options: opts(Object.keys(CROPS)), required: true, half: true },
          { name: 'variety', label: t('Variety'), half: true },
          { name: 'plot_id', label: t('Plot'), type: 'select', options: d.plots.filter((p) => p.use === 'crops').map((p) => ({ id: p.id, label: p.name })), required: true },
          { name: 'planted_on', label: t('Planted on'), type: 'date', required: true, half: true },
          { name: 'harvest_on', label: t('Expected harvest'), type: 'date', half: true, hint: t('A typical time; change it to suit your variety') },
          { name: 'notes', label: t('Notes'), type: 'area' },
        ],
        submit: (v) => save('crops', { status: 'growing', ...c, ...blank(['variety', 'harvest_on', 'notes']), ...v } as T.New<T.Crop>),
      }),
      fieldwork: (crop_id: string, f?: T.FieldLog, type = 'Weeding') => {
        const work = (v: Record<string, string>) => v.type !== 'Harvest';
        open({
          title: f ? t('Edit field work') : type === 'Harvest' ? t('Record harvest') : t('Record field work'),
          initial: f ? { ...f, harvested: f.qty } : { type, date: today, unit: 'kg', stock: true },
          fields: [
            { name: 'type', label: t('What was done'), type: 'pick', options: opts(FIELDWORK), required: true },
            { name: 'date', label: t('Date'), type: 'date', required: true, maxDate: today, half: true },
            { name: 'cost', label: t('Labour cost ({cur})', { cur }), type: 'number', half: true },
            { name: 'harvested', label: t('Amount harvested'), type: 'number', min: 0.01, required: true, half: true, show: (v) => !work(v) },
            { name: 'unit', label: t('Unit'), type: 'select', options: opts(UNITS), required: true, half: true, show: (v) => !work(v) },
            { name: 'stock', label: t('Add the harvest to stock'), type: 'check', show: (v) => !work(v) },
            { name: 'item_id', label: t('Used from stock'), type: 'select', options: itemOpts(['Seed', 'Fertiliser', 'Chemical', 'Other']), show: work, hint: (v) => stockHint(v.item_id) },
            { name: 'qty', label: t('Amount used'), type: 'number', min: 0.001, required: true, show: (v) => work(v) && !!v.item_id, hint: (v) => unitOf(v.item_id) },
            { name: 'notes', label: t('Notes'), type: 'area' },
          ],
          submit: ({ harvested, ...v }) => saveFieldLog({ id: f?.id, crop_id, ...v, qty: harvested ?? v.qty } as T.New<T.FieldLog>),
          onDelete: f && (() => del('fieldlog', f.id)),
        });
      },
      item: (i?: T.Item) => open({
        title: i ? t('Edit {name}', { name: i.name }) : t('Add a stock item'), initial: i ? { ...i } : { category: 'Feed', unit: 'kg' },
        fields: [
          { name: 'name', label: t('Name'), required: true },
          { name: 'category', label: t('Category'), type: 'pick', options: opts(CATEGORIES), required: true },
          { name: 'unit', label: t('Counted in'), type: 'select', options: opts(UNITS), required: true, half: true },
          { name: 'opening', label: t('How much you have now'), type: 'number', half: true, show: () => !i },
          { name: 'reorder_at', label: t('Warn me when down to'), type: 'number', half: true },
          { name: 'expires_on', label: t('Expiry date'), type: 'date', half: true },
          { name: 'notes', label: t('Notes'), type: 'area' },
        ],
        submit: ({ opening, ...v }) => saveItem({ ...i, ...blank(['reorder_at', 'expires_on', 'notes']), ...v } as T.New<T.Item>, opening),
      }),
      move: (i: T.Item, how: 'bought' | 'used' | 'sold' | 'lost' | 'counted') => {
        const now = levels.get(i.id) ?? 0;
        const u = t(i.unit);
        open({
          title: { bought: t('Buy {name}', { name: i.name }), used: t('Use {name}', { name: i.name }), sold: t('Sell {name}', { name: i.name }), lost: t('Record loss'), counted: t('Count {name}', { name: i.name }) }[how],
          intro: t('In stock: {n} {unit}', { n: now, unit: u }), initial: { date: today },
          fields: [
            { name: 'qty', label: how === 'counted' ? t('Actually there ({unit})', { unit: u }) : t('Amount ({unit})', { unit: u }), type: 'number', required: true, half: true, min: how === 'counted' ? 0 : 0.001, max: how === 'bought' || how === 'counted' ? undefined : Math.max(now, 0) },
            { name: 'date', label: t('Date'), type: 'date', required: true, maxDate: today, half: true },
            { name: 'cost', label: how === 'sold' ? t('Total received ({cur})', { cur }) : t('Total paid ({cur})', { cur }), type: 'number', show: () => how === 'bought' || how === 'sold', hint: t('Added to your money records') },
            { name: 'notes', label: t('Notes') },
          ],
          submit: (v) => saveMove({ item_id: i.id, reason: how, ...v, qty: how === 'counted' ? v.qty - now : how === 'bought' ? v.qty : -v.qty } as T.New<T.Move>),
        });
      },
      money: (kind: 'income' | 'expense', m?: T.Money) => open({
        title: m ? t('Edit record') : kind === 'income' ? t('Money in') : t('Money out'), initial: m ? { ...m } : { date: today },
        fields: [
          { name: 'amount', label: t('Amount ({cur})', { cur }), type: 'number', min: 0.01, required: true, half: true },
          { name: 'date', label: t('Date'), type: 'date', required: true, maxDate: today, half: true },
          { name: 'category', label: t('What for'), type: 'pick', options: opts(kind === 'income' ? INCOME : EXPENSE), required: true },
          { name: 'party', label: kind === 'income' ? t('From') : t('Paid to') },
          { name: 'notes', label: t('Notes'), type: 'area' },
        ],
        submit: (v) => save('money', { kind, ...m, ...blank(['party', 'notes']), ...v } as T.New<T.Money>),
        onDelete: m && (() => del('money', m.id)),
      }),
      task: (x?: T.Task) => open({
        title: x ? t('Edit task') : t('Add a task'), initial: x ? { ...x } : { due: today, priority: 'normal', repeat: 'none' },
        fields: [
          { name: 'title', label: t('What needs doing'), required: true },
          { name: 'due', label: t('When'), type: 'date', required: true },
          { name: 'repeat', label: t('Repeat'), type: 'pick', options: [{ id: 'none', label: t('Once') }, { id: 'daily', label: t('Every day') }, { id: 'weekly', label: t('Every week') }, { id: 'monthly', label: t('Every month') }], required: true },
          { name: 'priority', label: t('Priority'), type: 'pick', options: [{ id: 'normal', label: t('Normal') }, { id: 'high', label: t('Urgent') }], required: true },
          { name: 'notes', label: t('Notes'), type: 'area' },
        ],
        submit: (v) => save('tasks', { ...x, ...blank(['notes']), ...v } as T.New<T.Task>),
        onDelete: x && (() => del('tasks', x.id)),
      }),
      contact: (c?: T.Contact) => open({
        title: c ? t('Edit contact') : t('Add a contact'), initial: c ? { ...c } : { role: 'Vet' },
        fields: [
          { name: 'role', label: t('Who they are'), type: 'pick', options: opts(ROLES), required: true },
          { name: 'name', label: t('Name'), required: true },
          { name: 'phone', label: t('Phone'), type: 'tel', half: true }, { name: 'place', label: t('Place'), half: true },
          { name: 'notes', label: t('Notes'), type: 'area' },
        ],
        submit: (v) => save('contacts', { ...c, ...blank(['phone', 'place', 'notes']), ...v } as T.New<T.Contact>),
        onDelete: c && (() => del('contacts', c.id)),
      }),
      farm: (f?: T.Farm, before?: () => Promise<unknown>) => open({
        title: f ? t('Farm details') : t('Set up your farm'), initial: f ? { ...f } : { currency: 'UGX' }, button: f ? undefined : t('Start'),
        done: f ? undefined : t('Your farm is ready'),
        fields: [
          { name: 'name', label: t('Farm name'), required: true },
          { name: 'owner', label: t('Your name'), half: true }, { name: 'place', label: t('District or village'), half: true },
          { name: 'currency', label: t('Currency'), type: 'pick', options: CURRENCIES.map((id) => ({ id, label: id })), required: true },
        ],
        submit: async (v) => { await before?.(); await save('farm', { ...f, ...blank(['owner', 'place']), ...v, id: 'farm' } as T.New<T.Farm>); },
      }),
      /** Starts another farm beside this one and opens it. */
      another: () => open({
        title: t('Add another farm'), initial: { currency: cur, owner: farm?.owner }, button: t('Start'), done: t('Your farm is ready'),
        intro: t('It keeps its own animals, stock, money and tasks. {farm} stays as it is.', { farm: farm?.name ?? '' }),
        fields: [
          { name: 'name', label: t('Farm name'), required: true },
          { name: 'owner', label: t('Your name'), half: true }, { name: 'place', label: t('District or village'), half: true },
          { name: 'currency', label: t('Currency'), type: 'pick', options: CURRENCIES.map((id) => ({ id, label: id })), required: true },
        ],
        submit: async (v) => { go(await addFarm(v as T.New<T.Farm>)); },
      }),
      date,
    };
  }, [d, today, farm, farms, demo, t]); // eslint-disable-line react-hooks/exhaustive-deps
}
/** Lets a cleared answer replace the old one. */
const blank = (names: string[]) => Object.fromEntries(names.map((n) => [n, undefined]));
