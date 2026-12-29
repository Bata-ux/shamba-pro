import { growth } from '../calc';
import type { Day } from '../dates';
import type { Animal, Data } from '../types';
import type { ScenePlot } from './world';

/** Turns the farm's records into what the 3D scene draws. */
export function toScene(d: Pick<Data, 'plots' | 'crops' | 'animals'>, today: Day): ScenePlot[] {
  return d.plots.map((p) => {
    const crop = d.crops.find((c) => c.plot_id === p.id && c.status === 'growing');
    const herd = p.use === 'grazing' ? d.animals.filter((a) => a.status === 'active' && a.place?.toLowerCase() === p.name.toLowerCase()) : [];
    return {
      id: p.id, acres: p.acres, kind: p.use === 'grazing' ? 'grass' : crop ? 'crop' : 'bare', crop: crop?.crop, grown: crop ? growth(crop, today) ?? 0.8 : 0,
      herd: herd.flatMap((a) => Array.from({ length: Math.min(a.count, 14) }, () => one(a))),
    };
  });
}
export const one = (a: Pick<Animal, 'species' | 'breed'>) => ({ species: a.species, breed: a.breed ?? undefined });
