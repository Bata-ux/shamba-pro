import type { Species } from './types';

export const SPECIES: Record<Species, { label: string; carries?: number; gives?: 'milk' | 'eggs'; flock?: boolean; colour: string }> = {
  cattle: { label: 'Cattle', carries: 283, gives: 'milk', colour: '#f6c945' },
  goat: { label: 'Goat', carries: 150, gives: 'milk', colour: '#f0a35b' },
  sheep: { label: 'Sheep', carries: 147, colour: '#d9dccf' },
  pig: { label: 'Pig', carries: 114, colour: '#f1a9a0' },
  chicken: { label: 'Chicken', gives: 'eggs', flock: true, colour: '#e87a4d' },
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

type Look = 'rows' | 'trees' | 'low';
/** Typical days to first harvest, used only to suggest a date, and how the crop is drawn on the farm map. */
export const CROPS: Record<string, { days?: number; look: Look; leaf: string; ground: string }> = {
  Matooke: { days: 365, look: 'trees', leaf: '#4f9a3d', ground: '#2f6b35' },
  Coffee: { days: 1095, look: 'trees', leaf: '#2c7550', ground: '#1f5640' },
  Maize: { days: 120, look: 'rows', leaf: '#c4cf4a', ground: '#7f9a35' },
  Beans: { days: 85, look: 'low', leaf: '#8cc265', ground: '#5c8f48' },
  Cassava: { days: 330, look: 'trees', leaf: '#74a95c', ground: '#4b7d44' },
  'Sweet potato': { days: 120, look: 'low', leaf: '#5ba275', ground: '#3d7a5a' },
  'Irish potato': { days: 100, look: 'low', leaf: '#6fae5a', ground: '#47803f' },
  Groundnuts: { days: 110, look: 'low', leaf: '#a4c05a', ground: '#73933f' },
  Sorghum: { days: 120, look: 'rows', leaf: '#cf9a4a', ground: '#8d7a38' },
  Millet: { days: 110, look: 'rows', leaf: '#d6b65a', ground: '#93883f' },
  Rice: { days: 130, look: 'rows', leaf: '#b7d37a', ground: '#6d9f7a' },
  Tomatoes: { days: 80, look: 'low', leaf: '#d9583f', ground: '#4f8440' },
  Cabbage: { days: 90, look: 'low', leaf: '#b5dba0', ground: '#5d9a68' },
  Onions: { days: 110, look: 'rows', leaf: '#93bf9a', ground: '#5b8a66' },
  Avocado: { days: 1095, look: 'trees', leaf: '#3f8a4e', ground: '#2a6340' },
  'Napier grass': { days: 90, look: 'rows', leaf: '#97c44c', ground: '#5f9239' },
  Other: { look: 'rows', leaf: '#8fb56a', ground: '#5e8a4d' },
};
