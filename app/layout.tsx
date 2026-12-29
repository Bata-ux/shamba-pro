import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/gabarito/index.css';
import '@fontsource-variable/hanken-grotesk/index.css';
import './globals.css';
import { LangProvider } from '@/lib/i18n';
import { FarmProvider } from '@/lib/farm';
import { ToastProvider } from '@/components/ui';
import { FormProvider } from '@/components/forms';
import { Shell } from '@/components/shell';

export const metadata: Metadata = {
  title: 'Shamba Pro',
  description: 'Farm records for animals, milk, crops, stock and money. Works offline, in Luganda, Kiswahili and English.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon.svg', apple: '/icon-192.png' },
  appleWebApp: { capable: true, title: 'Shamba Pro', statusBarStyle: 'black-translucent' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0e3b2b' };

const theme = `try{var t=localStorage.getItem('theme');document.documentElement.dataset.theme=t==='dark'||t==='light'?t:matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'}catch(e){}`;

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: theme }} /></head>
      <body>
        <LangProvider><FarmProvider><ToastProvider><FormProvider><Shell>{children}</Shell></FormProvider></ToastProvider></FarmProvider></LangProvider>
      </body>
    </html>
  );
}
