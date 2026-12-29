import type { Day } from './dates';

export type Base = { id: string; updated_at: number; deleted: 0 | 1; dirty: 0 | 1 };
export type Species = 'cattle' | 'goat' | 'sheep' | 'chicken' | 'turkey' | 'rabbit' | 'other';

export type Farm = Base & { name: string; owner?: string; place?: string; currency: string; milk_goal?: number; profit_goal?: number };
export type Animal = Base & {
  name: string; tag?: string; species: Species; breed?: string; sex?: 'female' | 'male';
  born?: Day; count: number; place?: string; producing?: boolean; mother_id?: string;
  status: 'active' | 'sold' | 'dead' | 'given' | 'moved'; left_on?: Day;
  /** Who it was passed on to. */
  given_to?: string;
  /** The owner's other farm it went to, or came from. */
  moved_to?: string; moved_from?: string; notes?: string;
};
/** One animal's milk (litres) or eggs (count) for one day. The id is `${animal_id}_${date}`. */
export type Produce = Base & { animal_id: string; date: Day; am?: number; pm?: number };
export type Weight = Base & { animal_id: string; date: Day; kg: number };
export type Health = Base & {
  animal_id: string; date: Day; type: string; title: string; item_id?: string; qty?: number;
  cost?: number; hold_milk_days?: number; hold_meat_days?: number; next_due?: Day; notes?: string;
};
export type Breeding = Base & {
  animal_id: string; served_on: Day; sire?: string; due_on?: Day;
  outcome: 'waiting' | 'born' | 'failed'; ended_on?: Day; young?: number; notes?: string;
};
export type Plot = Base & { name: string; acres: number; use: 'crops' | 'grazing'; notes?: string };
export type Crop = Base & {
  plot_id: string; crop: string; variety?: string; planted_on: Day; harvest_on?: Day;
  status: 'growing' | 'finished' | 'failed'; notes?: string;
};
export type FieldLog = Base & {
  crop_id: string; date: Day; type: string; item_id?: string; qty?: number; unit?: string;
  cost?: number; stock?: boolean; notes?: string;
};
export type Item = Base & {
  name: string; category: string; unit: string; reorder_at?: number; expires_on?: Day; notes?: string;
};
/** Stock is never overwritten, only added to: the level is the sum of its movements. */
export type Move = Base & {
  item_id: string; date: Day; qty: number;
  reason: 'opening' | 'bought' | 'used' | 'sold' | 'lost' | 'counted' | 'harvested' | 'moved';
  /** For stock moved between the owner's farms: the other farm. */
  farm?: string;
  /** Money paid or received. For stock moved in, what it had cost: no money changed hands. */
  cost?: number; notes?: string; ref?: string;
};
export type Money = Base & {
  date: Day; kind: 'income' | 'expense'; category: string; amount: number; party?: string; notes?: string; ref?: string;
};
export type Task = Base & {
  title: string; due: Day; priority: 'high' | 'normal'; repeat: 'none' | 'daily' | 'weekly' | 'monthly';
  done_on?: Day; ref?: string; notes?: string;
};
export type Contact = Base & { name: string; role: string; phone?: string; place?: string; notes?: string };

export type Tables = {
  farm: Farm; animals: Animal; produce: Produce; weights: Weight; health: Health; breeding: Breeding;
  plots: Plot; crops: Crop; fieldlog: FieldLog; items: Item; moves: Move; money: Money; tasks: Task; contacts: Contact;
};
export type TableName = keyof Tables;
export type Data = { [K in Exclude<TableName, 'farm'>]: Tables[K][] };
export type New<T> = Omit<T, keyof Base> & { id?: string };
