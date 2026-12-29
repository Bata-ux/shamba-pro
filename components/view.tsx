'use client';
import { Suspense, type ComponentType } from 'react';
import { useSearchParams } from 'next/navigation';
import { useT } from '@/lib/i18n';
import { ButtonLink, Empty, Page } from './ui';

/** Detail pages take ?id= instead of a path, so each is one file that works offline and inside an app. */
export function withId(Inner: ComponentType<{ id: string }>) {
  const Read = () => { const id = useSearchParams().get('id') ?? ''; return <Inner key={id} id={id} />; };
  return function View() { return <Suspense><Read /></Suspense>; };
}
export function Gone({ back }: { back: string }) {
  const { t } = useT();
  return <Page title={t('This record is not here')}><Empty title={t('Nothing to show')} text={t('It may have been deleted, or not reached this device yet.')}><ButtonLink href={back}>{t('Go back')}</ButtonLink></Empty></Page>;
}
