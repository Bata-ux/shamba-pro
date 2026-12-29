import type { Species } from './types';

export const SPECIES: Record<Species, { label: string; carries?: number; gives?: 'milk' | 'eggs'; flock?: boolean; colour: string }> = {
  cattle: { label: 'Cattle', carries: 283, gives: 'milk', colour: '#f6c945' },
  goat: { label: 'Goat', carries: 150, gives: 'milk', colour: '#f0a35b' },
  sheep: { label: 'Sheep', carries: 147, colour: '#d9dccf' },
  chicken: { label: 'Chicken', gives: 'eggs', flock: true, colour: '#e87a4d' },
  turkey: { label: 'Turkey', gives: 'eggs', flock: true, colour: '#8d9bd6' },
  rabbit: { label: 'Rabbit', carries: 31, colour: '#c5b299' },
  other: { label: 'Other', colour: '#a9c1b4' },
};
export const CURRENCIES = ['UGX', 'KES', 'TZS', 'RWF', 'USD'];
export const HEALTH = ['Vaccination', 'Treatment', 'Deworming', 'Tick control', 'Check-up', 'Illness'];
export const FIELDWORK = ['Harvest', 'Weeding', 'Fertiliser', 'Spraying', 'Watering', 'Pruning', 'Mulching', 'Scouting', 'Other'];
export const CATEGORIES = ['Feed', 'Medicine', 'Seed', 'Fertiliser', 'Chemical', 'Equipment', 'Produce', 'Other'];
export const UNITS = ['kg', 'bag', 'litre', 'ml', 'piece', 'dose', 'bale', 'bunch', 'tray', 'roll'];
export const INCOME = ['Milk sales', 'Egg sales', 'Crop sales', 'Animal sales', 'Manure', 'Other income'];
export const EXPENSE = ['Feed', 'Medicine', 'Vet', 'Seed', 'Fertiliser', 'Chemical', 'Labour', 'Transport', 'Equipment', 'Animals bought', 'Rent', 'Other costs'];
export const ROLES = ['Vet', 'Extension officer', 'Buyer', 'Supplier', 'Worker', 'Other'];

/** Typical days to first harvest, used only to suggest a date, and the colour under its picture on the simple map. */
export const CROPS: Record<string, { days?: number; ground: string }> = {
  Matooke: { days: 365, ground: '#2f6b35' },
  Coffee: { days: 1095, ground: '#1f5640' },
  Maize: { days: 120, ground: '#7f9a35' },
  Beans: { days: 85, ground: '#5c8f48' },
  Cassava: { days: 330, ground: '#4b7d44' },
  'Sweet potato': { days: 120, ground: '#3d7a5a' },
  'Irish potato': { days: 100, ground: '#47803f' },
  Groundnuts: { days: 110, ground: '#73933f' },
  Sorghum: { days: 120, ground: '#8d7a38' },
  Millet: { days: 110, ground: '#93883f' },
  Rice: { days: 130, ground: '#6d9f7a' },
  Tomatoes: { days: 80, ground: '#4f8440' },
  Cabbage: { days: 90, ground: '#5d9a68' },
  Onions: { days: 110, ground: '#5b8a66' },
  Avocado: { days: 1095, ground: '#2a6340' },
  'Napier grass': { days: 90, ground: '#5f9239' },
  Other: { ground: '#5e8a4d' },
};
