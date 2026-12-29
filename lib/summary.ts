import { alerts, daysLeft, heldUntil, moneyByMonth, producePerDay, round, stockLevels, sum, totalOf } from './calc';
import { lastDays, lastMonths, type Day } from './dates';
import { SPECIES } from './options';
import { translate } from './i18n';
import type { Data, Farm } from './types';

/** What the assistant is told about the farm. No contacts, buyers or other people's names are included. */
export function farmSummary(farm: Farm, d: Data, today: Day): string {
  const week = lastDays(7, today);
  const levels = stockLevels(d.moves);
  const lines: string[] = [`Date: ${today}. Currency: ${farm.currency}. Place: ${farm.place || 'not given'}.`];
  const active = d.animals.filter((a) => a.status === 'active');
  lines.push('', `ANIMALS (${sum(active.map((a) => a.count))})`);
  for (const a of active.slice(0, 80)) {
    const rows = d.produce.filter((p) => p.animal_id === a.id && week.includes(p.date) && p.date !== today);
    const kg = d.weights.filter((w) => w.animal_id === a.id).sort((x, y) => x.date.localeCompare(y.date)).at(-1);
    const care = d.health.filter((h) => h.animal_id === a.id).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 3);
    const calf = d.breeding.find((b) => b.animal_id === a.id && b.outcome === 'waiting');
    const hold = heldUntil(a.id, d.health, today, 'milk');
    lines.push(`- ${a.name}: ${[a.count > 1 && `group of ${a.count}`, a.species, a.breed, a.sex, a.born && `born ${a.born}`, kg && `${kg.kg} kg on ${kg.date}`,
      rows.length && `${round(sum(rows.map(totalOf)) / rows.length)} ${SPECIES[a.species].gives === 'eggs' ? 'eggs' : 'L milk'} a day`,
      calf && `served ${calf.served_on}, due ${calf.due_on ?? 'unknown'}`, hold && `milk or eggs held until ${hold}`,
      ...care.map((h) => `${h.type} "${h.title}" ${h.date}${h.notes ? ` (${h.notes.slice(0, 120)})` : ''}`)].filter(Boolean).join('; ')}`);
  }
  const milk = producePerDay(d.animals, d.produce, 'milk', lastDays(14, today));
  lines.push('', `MILK, litres a day, last 14 days, today may be incomplete: ${milk.join(', ')}`);
  lines.push('', 'CROPS');
  for (const c of d.crops.filter((x) => x.status === 'growing')) {
    const p = d.plots.find((x) => x.id === c.plot_id);
    const work = d.fieldlog.filter((f) => f.crop_id === c.id).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4);
    lines.push(`- ${c.crop}${c.variety ? ` (${c.variety})` : ''}, ${p?.name} ${p?.acres} acres, planted ${c.planted_on}, harvest expected ${c.harvest_on ?? 'unknown'}; ${work.map((f) => `${f.type} ${f.date}`).join(', ')}`);
  }
  lines.push('', 'STOCK');
  for (const i of d.items.slice(0, 80)) {
    const left = daysLeft(i, d.moves, today);
    lines.push(`- ${i.name} (${i.category}): ${levels.get(i.id) ?? 0} ${i.unit}${left !== null ? `, about ${left} days left` : ''}${i.expires_on ? `, expires ${i.expires_on}` : ''}`);
  }
  lines.push('', 'MONEY BY MONTH');
  for (const m of moneyByMonth(d.money, lastMonths(4, today))) lines.push(`- ${m.month}: in ${m.income}, out ${m.expense}`);
  lines.push('', 'WARNINGS NOW', ...alerts(d, today).map((a) => `- ${translate('en', a.text, a.vars)}`));
  return lines.join('\n').slice(0, 24_000);
}
