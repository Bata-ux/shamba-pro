'use client';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { addDays } from '@/lib/dates';
import { useForms } from '@/components/forms';
import { TaskRow } from '@/components/task-row';
import { Button, Empty, List, Page, Section } from '@/components/ui';

export default function Tasks() {
  const { d, today } = useFarm();
  const { t } = useT();
  const forms = useForms();
  const open = d.tasks.filter((x) => !x.done_on).sort((a, b) => a.due.localeCompare(b.due) || a.priority.localeCompare(b.priority));
  const done = d.tasks.filter((x) => x.done_on).sort((a, b) => b.done_on!.localeCompare(a.done_on!)).slice(0, 20);
  const week = addDays(today, 7);
  const groups = [
    [t('Late'), open.filter((x) => x.due < today)], [t('Today'), open.filter((x) => x.due === today)],
    [t('Next 7 days'), open.filter((x) => x.due > today && x.due <= week)], [t('Later'), open.filter((x) => x.due > week)], [t('Done'), done],
  ] as const;
  return (
    <Page title={t('Tasks')} sub={d.tasks.length ? t('{n} to do', { n: open.length }) : undefined} actions={<Button onClick={() => forms.task()}>{t('Add a task')}</Button>}>
      {!d.tasks.length ? <Empty title={t('No tasks yet')} text={t('Add jobs to do once or again and again, like spraying for ticks every week. Next vaccinations are added for you.')}><Button onClick={() => forms.task()}>{t('Add a task')}</Button></Empty>
        : <div className="max-w-2xl space-y-8">{groups.map(([title, list]) => list.length > 0 && <Section key={title} title={title}><List>{list.map((x) => <TaskRow key={x.id} task={x} />)}</List></Section>)}</div>}
    </Page>
  );
}
