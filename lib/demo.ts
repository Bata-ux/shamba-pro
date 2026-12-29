import { db, MORE, newId, setKV, store, TABLES, wipe, type ShambaDB } from './db';
import { addDays, today as now } from './dates';
import { clearDemo, farmsChanged } from './farms';
import type { Data, Farm, TableName } from './types';

/** An invented farm for trying the app. It never syncs, and is cleared when a real farm is set up. */
export function demoRows(today = now()): { farm: Farm[] } & Data {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const near = (n: number, by: number) => Math.round((n + (rnd() - 0.5) * 2 * by) * 10) / 10;
  const ago = (n: number) => addDays(today, -n);
  const base = { updated_at: 1, deleted: 0 as const, dirty: 0 as const };
  let n = 0;
  const row = <T extends object>(x: T) => ({ id: `demo-${++n}`, ...base, ...x });

  const animals: Data['animals'] = [
    { name: 'Nakato', tag: '014', species: 'cattle', breed: 'Friesian', sex: 'female', born: ago(1900), place: 'Upper paddock', producing: true },
    { name: 'Babirye', tag: '015', species: 'cattle', breed: 'Friesian cross', sex: 'female', born: ago(1650), place: 'Upper paddock', producing: true },
    { name: 'Mugisha', tag: '021', species: 'cattle', breed: 'Ankole', sex: 'male', born: ago(1200), place: 'Upper paddock' },
    { name: 'Kirabo', tag: '027', species: 'cattle', breed: 'Jersey', sex: 'female', born: ago(1400), place: 'Upper paddock', producing: true },
    { name: 'Suubi', tag: '033', species: 'cattle', breed: 'Friesian cross', sex: 'female', born: ago(210), place: 'Calf pen' },
    { name: 'Kato', tag: 'G04', species: 'goat', breed: 'Boer', sex: 'male', born: ago(800), place: 'Goat shed' },
    { name: 'Nansubuga', tag: 'G07', species: 'goat', breed: 'Mubende', sex: 'female', born: ago(950), place: 'Goat shed' },
    { name: 'Layers, house 1', tag: 'L1', species: 'chicken', breed: 'Kuroiler', sex: 'female', born: ago(300), place: 'Poultry house', count: 120, producing: true },
    { name: 'Wasswa', tag: 'G02', species: 'goat', breed: 'Mubende', sex: 'male', born: ago(420), place: 'Goat shed', status: 'given', left_on: ago(45), given_to: 'A neighbour (sample)' },
  ].map((a) => row({ count: 1, status: 'active', ...a }) as Data['animals'][number]);
  const [nakato, babirye, mugisha, kirabo, suubi, kato, nansubuga, layers] = animals;

  const produce: Data['produce'] = [];
  const litres: [string, number][] = [[nakato.id, 9.5], [babirye.id, 7.5], [kirabo.id, 6]];
  for (let i = 60; i >= 0; i--) {
    for (const [id, l] of litres) {
      const lift = 1 + (60 - i) / 500;
      produce.push({ id: `${id}_${ago(i)}`, ...base, animal_id: id, date: ago(i), am: near(l * lift, 0.8), pm: i === 0 ? undefined : near(l * 0.7 * lift, 0.6) });
    }
    produce.push({ id: `${layers.id}_${ago(i)}`, ...base, animal_id: layers.id, date: ago(i), am: Math.round(near(88, 7)) });
  }
  const weights = [[suubi.id, 150, 62], [suubi.id, 90, 96], [suubi.id, 30, 131], [kato.id, 60, 48], [kato.id, 5, 54], [nakato.id, 40, 520]]
    .map(([a, d, kg]) => row({ animal_id: a as string, date: ago(d as number), kg: kg as number }));

  const items = [
    { name: 'Dairy meal', category: 'Feed', unit: 'kg', reorder_at: 100 },
    { name: 'Layers mash', category: 'Feed', unit: 'kg', reorder_at: 80 },
    { name: 'Hay', category: 'Feed', unit: 'bale', reorder_at: 10 },
    { name: 'Oxytetracycline 10%', category: 'Medicine', unit: 'ml', reorder_at: 50, expires_on: addDays(today, 24) },
    { name: 'Acaricide', category: 'Medicine', unit: 'litre', reorder_at: 1, expires_on: addDays(today, 300) },
    { name: 'Maize seed (Longe 5)', category: 'Seed', unit: 'kg', reorder_at: 5 },
    { name: 'NPK 17-17-17', category: 'Fertiliser', unit: 'kg', reorder_at: 25 },
    { name: 'Knapsack sprayer', category: 'Equipment', unit: 'piece' },
  ].map(row) as Data['items'];
  const [meal, mash, hay, oxy, acar, seedM, npk, sprayer] = items;

  const moves: Data['moves'] = [];
  const money: Data['money'] = [];
  const buy = (item: Data['items'][number], d: number, qty: number, cost: number) => {
    const m = row({ item_id: item.id, date: ago(d), qty, reason: 'bought' as const, cost });
    moves.push(m);
    money.push({ ...row({}), id: `${m.id}:money`, ref: m.id, date: ago(d), kind: 'expense', category: item.category, amount: cost, notes: item.name });
  };
  buy(meal, 58, 420, 630000); buy(meal, 24, 350, 525000);
  buy(mash, 57, 450, 810000); buy(mash, 27, 420, 756000);
  buy(hay, 40, 60, 360000); buy(oxy, 80, 200, 40000); buy(acar, 45, 3, 105000);
  buy(seedM, 72, 20, 140000); buy(npk, 70, 100, 260000); buy(sprayer, 100, 1, 145000);
  for (let i = 57; i >= 0; i--) {
    moves.push(row({ item_id: meal.id, date: ago(i), qty: -12, reason: 'used' as const }));
    moves.push(row({ item_id: mash.id, date: ago(i), qty: -14, reason: 'used' as const }));
    if (i % 2 === 0 && i < 40) moves.push(row({ item_id: hay.id, date: ago(i), qty: -2, reason: 'used' as const }));
  }
  moves.push(row({ item_id: seedM.id, date: ago(68), qty: -18, reason: 'used' as const }));
  moves.push(row({ item_id: npk.id, date: ago(48), qty: -60, reason: 'used' as const }));

  for (let w = 25; w >= 0; w--) {
    const d = w * 7 + 1;
    money.push(row({ date: ago(d), kind: 'income' as const, category: 'Milk sales', amount: Math.round(near(420, 45)) * 1000, party: 'Dairy co-operative' }));
    if (w % 2 === 0) money.push(row({ date: ago(d), kind: 'income' as const, category: 'Egg sales', amount: Math.round(near(390, 40)) * 1000 }));
    if (w % 4 === 0) money.push(row({ date: ago(d), kind: 'expense' as const, category: 'Labour', amount: 600000, notes: 'Two workers' }));
    if (w % 5 === 2) money.push(row({ date: ago(d), kind: 'income' as const, category: 'Crop sales', amount: Math.round(near(520, 160)) * 1000, notes: 'Matooke' }));
    if (w > 8 && w % 4 === 1) money.push(row({ date: ago(d), kind: 'expense' as const, category: 'Feed', amount: Math.round(near(900, 120)) * 1000 }));
  }

  const health: Data['health'] = [
    row({ animal_id: babirye.id, date: ago(2), type: 'Treatment', title: 'Mastitis', item_id: oxy.id, qty: 20, cost: 40000, hold_milk_days: 7, hold_meat_days: 28, notes: 'Left hind quarter. Vet to check again.' }),
    row({ animal_id: nakato.id, date: ago(120), type: 'Vaccination', title: 'Foot and mouth', cost: 15000, next_due: addDays(today, 62) }),
    row({ animal_id: kato.id, date: ago(90), type: 'Deworming', title: 'Deworming', next_due: addDays(today, 1) }),
    row({ animal_id: layers.id, date: ago(85), type: 'Vaccination', title: 'Newcastle', next_due: addDays(today, 5) }),
    ...[babirye, mugisha, kirabo].map((a) => row({ animal_id: a.id, date: ago(120), type: 'Vaccination', title: 'Foot and mouth' })),
  ];
  moves.push({ ...row({}), id: `${health[0].id}:moves`, ref: health[0].id, item_id: oxy.id, date: ago(2), qty: -20, reason: 'used', notes: 'Mastitis: Babirye' });
  money.push({ ...row({}), id: `${health[0].id}:money`, ref: health[0].id, date: ago(2), kind: 'expense', category: 'Vet', amount: 40000, notes: 'Mastitis: Babirye' });
  const breeding: Data['breeding'] = [
    row({ animal_id: kirabo.id, served_on: ago(271), sire: 'AI, Jersey', due_on: addDays(ago(271), 283), outcome: 'waiting' as const }),
    row({ animal_id: nansubuga.id, served_on: ago(70), sire: 'Kato', due_on: addDays(ago(70), 150), outcome: 'waiting' as const }),
  ];

  const plots: Data['plots'] = [
    { name: 'Matooke garden', acres: 2.5, use: 'crops' as const }, { name: 'Upper paddock', acres: 3, use: 'grazing' as const },
    { name: 'Kasozi', acres: 1.5, use: 'crops' as const }, { name: 'Coffee block', acres: 2, use: 'crops' as const },
    { name: 'Valley strip', acres: 0.75, use: 'crops' as const }, { name: 'Roadside', acres: 1, use: 'crops' as const },
    { name: 'New clearing', acres: 0.5, use: 'crops' as const },
  ].map(row);
  const crops: Data['crops'] = [
    { plot_id: plots[0].id, crop: 'Matooke', variety: 'Kibuzi', planted_on: ago(290), harvest_on: addDays(today, 75) },
    { plot_id: plots[2].id, crop: 'Maize', variety: 'Longe 5', planted_on: ago(68), harvest_on: addDays(today, 52) },
    { plot_id: plots[3].id, crop: 'Coffee', variety: 'Robusta', planted_on: ago(1500), harvest_on: addDays(today, 95) },
    { plot_id: plots[4].id, crop: 'Beans', variety: 'NABE 17', planted_on: ago(79), harvest_on: addDays(today, 6) },
    { plot_id: plots[5].id, crop: 'Napier grass', planted_on: ago(40), harvest_on: addDays(today, 50) },
  ].map((c) => row({ status: 'growing' as const, ...c }));
  const fieldlog: Data['fieldlog'] = [
    row({ crop_id: crops[1].id, date: ago(48), type: 'Fertiliser', item_id: npk.id, qty: 60 }),
    row({ crop_id: crops[1].id, date: ago(41), type: 'Weeding', cost: 60000 }),
    row({ crop_id: crops[0].id, date: ago(12), type: 'Mulching', cost: 45000 }),
    row({ crop_id: crops[3].id, date: ago(30), type: 'Weeding', cost: 30000 }),
  ];
  const tasks: Data['tasks'] = [
    { title: 'Spray cattle for ticks', due: today, priority: 'high' as const, repeat: 'weekly' as const },
    { title: 'Clean the water troughs', due: today, priority: 'normal' as const, repeat: 'weekly' as const },
    { title: 'Mend the fence at Upper paddock', due: ago(1), priority: 'normal' as const, repeat: 'none' as const },
    { title: 'Pay the workers', due: addDays(today, 6), priority: 'high' as const, repeat: 'monthly' as const },
  ].map(row);
  for (const h of health) if (h.next_due) {
    tasks.push({ ...row({}), id: `${h.id}:tasks`, ref: h.id, title: `${h.title}: ${animals.find((a) => a.id === h.animal_id)!.name}`, due: h.next_due, priority: 'high', repeat: 'none' });
  }
  const contacts = [
    { name: 'Sample vet', role: 'Vet', phone: '0700 000 001', place: 'Replace with your own vet' },
    { name: 'Dairy co-operative', role: 'Buyer', phone: '0700 000 002', place: 'Sample entry' },
  ].map(row);
  const farm = [{ id: 'farm', ...base, name: 'Kasozi Hill Farm', owner: '', place: 'Sample farm', currency: 'UGX', milk_goal: 48, profit_goal: 1500000 }];
  return { farm, animals, produce, weights, health, breeding, plots, crops, fieldlog, items, moves, money, tasks, contacts };
}

type Small = {
  name: string; seed: number; goals?: Partial<Farm>; animals: Partial<Data['animals'][number]>[]; litres?: number; eggs?: number;
  stock: [name: string, category: string, unit: string, bought: number, usedADay: number, warn: number, cost: number][];
  sales: [category: string, everyWeeks: number, about: number][]; labour: number;
  plots: [name: string, acres: number, use: 'crops' | 'grazing', crop?: string, planted?: number, harvest?: number][]; task: string;
};
/** The owner's other invented farms, so that several can be seen side by side. */
const OTHERS: Small[] = [
  { name: 'Valley View Farm', seed: 21, goals: { milk_goal: 30 }, litres: 6.5, labour: 450000, task: 'Move the goats to the lower field',
    animals: [
      { name: 'Akello', tag: '101', species: 'cattle', breed: 'Friesian cross', sex: 'female', producing: true, born: '-1500' },
      { name: 'Namata', tag: '102', species: 'cattle', breed: 'Jersey', sex: 'female', producing: true, born: '-1350' },
      { name: 'Ssanyu', tag: '103', species: 'cattle', breed: 'Ankole', sex: 'female', born: '-900' },
      { name: 'Boer does', tag: 'B1', species: 'goat', breed: 'Boer', sex: 'female', count: 14, born: '-700' },
      { name: 'Sheep', tag: 'S1', species: 'sheep', sex: 'female', count: 9, born: '-600' },
    ],
    stock: [['Dairy meal', 'Feed', 'kg', 200, 6.5, 60, 300000], ['Acaricide', 'Medicine', 'litre', 2, 0, 1, 70000]],
    sales: [['Milk sales', 1, 165], ['Crop sales', 6, 480], ['Animal sales', 9, 350]],
    plots: [['Lower field', 4, 'grazing'], ['Banana slope', 2, 'crops', 'Matooke', 240, 125], ['Terrace', 1.25, 'crops', 'Coffee', 1100, 110]] },
  { name: 'Lakeside Poultry', seed: 34, eggs: 265, labour: 700000, task: 'Clean the drinkers in house 2',
    animals: [
      { name: 'Layers, house 1', tag: 'H1', species: 'chicken', breed: 'Kuroiler', sex: 'female', count: 180, producing: true, born: '-280' },
      { name: 'Layers, house 2', tag: 'H2', species: 'chicken', breed: 'Kuroiler', sex: 'female', count: 160, producing: true, born: '-220' },
      { name: 'Turkeys', tag: 'T1', species: 'turkey', count: 22, born: '-160' },
    ],
    stock: [['Layers mash', 'Feed', 'kg', 1080, 34, 250, 1944000], ['Newcastle vaccine', 'Medicine', 'dose', 400, 0, 100, 60000]],
    sales: [['Egg sales', 1, 1010], ['Animal sales', 5, 300]],
    plots: [['Maize for feed', 1.5, 'crops', 'Maize', 60, 60], ['Greens', 0.25, 'crops', 'Cabbage', 50, 30]] },
];
export function otherRows(s: Small, today = now()): { farm: Farm[] } & Data {
  let seed = s.seed, n = 0;
  const near = (x: number, by: number) => x * (1 + (((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5) * 2 * by);
  const ago = (x: number) => addDays(today, -x);
  const base = { updated_at: 1, deleted: 0 as const, dirty: 0 as const };
  const row = <T extends object>(x: T) => ({ id: `demo-${s.seed}-${++n}`, ...base, ...x });
  const animals = s.animals.map((a) => row({ count: 1, status: 'active', ...a, born: addDays(today, Number(a.born)) })) as Data['animals'];
  const produce: Data['produce'] = [], moves: Data['moves'] = [], money: Data['money'] = [];
  const giving = animals.filter((a) => a.producing);
  for (let i = 60; i >= 0; i--) for (const a of giving) {
    const am = a.species === 'cattle' ? Math.round(near(s.litres!, 0.12) * 10) / 10 : Math.round(near(s.eggs! / giving.length, 0.06));
    produce.push({ id: `${a.id}_${ago(i)}`, ...base, animal_id: a.id, date: ago(i), am, pm: a.species === 'cattle' && i ? Math.round(am * 7) / 10 : undefined });
  }
  const items = s.stock.map(([name, category, unit, , , reorder_at]) => row({ name, category, unit, reorder_at })) as Data['items'];
  s.stock.forEach(([name, category, , qty, used, , cost], i) => {
    for (const d of category === 'Feed' ? [168, 138, 108, 78, 48, 18] : [80]) {
      const m = row({ item_id: items[i].id, date: ago(d), qty: d > 48 && used ? 0 : qty, reason: 'bought' as const, cost });
      if (m.qty) moves.push(m);
      money.push({ ...row({}), id: `${m.id}:money`, ref: m.id, date: ago(d), kind: 'expense', category, amount: cost, notes: name });
    }
    if (used) for (let d = 47; d >= 0; d--) moves.push(row({ item_id: items[i].id, date: ago(d), qty: -used, reason: 'used' as const }));
  });
  for (let w = 25; w >= 0; w--) {
    for (const [category, every, about] of s.sales) if (w % every === 0) money.push(row({ date: ago(w * 7 + 1), kind: 'income' as const, category, amount: Math.round(near(about, 0.1)) * 1000 }));
    if (w % 4 === 0) money.push(row({ date: ago(w * 7 + 1), kind: 'expense' as const, category: 'Labour', amount: s.labour }));
  }
  const health = animals.slice(0, -1).map((a) => row({ animal_id: a.id, date: ago(130), type: 'Vaccination', title: SHOT[a.species] ?? 'PPR' })) as Data['health'];
  const plots = s.plots.map(([name, acres, use]) => row({ name, acres, use }));
  const crops = s.plots.flatMap(([, , , crop, planted, harvest], i) => (crop ? [row({ plot_id: plots[i].id, crop, planted_on: ago(planted!), harvest_on: addDays(today, harvest!), status: 'growing' as const })] : []));
  const tasks = [row({ title: s.task, due: today, priority: 'normal' as const, repeat: 'none' as const })];
  return { farm: [{ id: 'farm', ...base, name: s.name, owner: '', place: 'Sample farm', currency: 'UGX', ...s.goals }], animals, produce, weights: [], health, breeding: [], plots, crops, fieldlog: [], items, moves, money, tasks, contacts: [] };
}
const SHOT: Record<string, string> = { cattle: 'Foot and mouth', chicken: 'Newcastle' };

/** Opens the sample on a device that has no farm yet. */
export async function loadDemo() {
  const put = async (at: ShambaDB, data: object) => {
    await wipe(false, at);
    await at.transaction('rw', at.tables, async () => {
      for (const t of TABLES) await at.table(t).bulkPut((data as Record<TableName, object[]>)[t]);
      await setKV('demo', true, at);
    });
  };
  await clearDemo();
  for (const s of OTHERS) await put(store(MORE + newId()), otherRows(s));
  await put(db, demoRows());
  farmsChanged();
}
export const sampleOthers = OTHERS;
