'use client';
import { Check, Repeat } from 'lucide-react';
import { toggleTask } from '@/lib/actions';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import type { Task } from '@/lib/types';
import { useForms } from './forms';

export function TaskRow({ task }: { task: Task }) {
  const { today } = useFarm();
  const { t, date } = useT();
  const forms = useForms();
  const late = !task.done_on && task.due < today;
  return (
    <li className="flex min-h-16 items-center">
      <button type="button" role="checkbox" aria-checked={!!task.done_on} aria-label={task.title} onClick={() => toggleTask(task)} className="grid size-14 shrink-0 place-items-center">
        <span className={`grid size-7 place-items-center rounded-full border-2 ${task.done_on ? 'border-leaf bg-leaf text-bg' : 'border-mute'}`}>{task.done_on && <Check size={17} strokeWidth={3} />}</span>
      </button>
      <button type="button" onClick={() => forms.task(task)} className="min-w-0 flex-1 py-3 pr-4 text-left">
        <span className={`block font-semibold break-words ${task.done_on ? 'text-mute line-through' : ''}`}>{task.title}</span>
        <span className={`flex flex-wrap items-center gap-x-2 text-[15px] ${late ? 'font-semibold text-clay' : 'text-mute'}`}>
          {task.done_on ? t('Done {date}', { date: date(task.done_on) }) : task.due === today ? t('Today') : late ? t('Late: {date}', { date: date(task.due) }) : date(task.due)}
          {task.priority === 'high' && !task.done_on && <span className="font-semibold text-clay">{t('Urgent')}</span>}
          {task.repeat !== 'none' && <Repeat size={14} aria-label={t('Repeat')} />}
        </span>
      </button>
    </li>
  );
}
