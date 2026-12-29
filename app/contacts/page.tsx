'use client';
import { MessageCircle, Phone } from 'lucide-react';
import { useFarm } from '@/lib/farm';
import { useT } from '@/lib/i18n';
import { ROLES } from '@/lib/options';
import { useForms } from '@/components/forms';
import { Button, Empty, List, Page, Section } from '@/components/ui';

const DIAL: Record<string, string> = { UGX: '256', KES: '254', TZS: '255', RWF: '250' };
/** WhatsApp needs the full number; a local one starting with 0 gets the farm's country code. */
const full = (phone: string, currency: string) => {
  const p = phone.replace(/[^\d+]/g, '');
  return p.startsWith('+') ? p.slice(1) : p.startsWith('0') && DIAL[currency] ? DIAL[currency] + p.slice(1) : p;
};
export default function Contacts() {
  const { d, farm } = useFarm();
  const { t } = useT();
  const forms = useForms();
  return (
    <Page title={t('Contacts')} sub={t('Your own vet, buyers and suppliers, one tap away.')} actions={<Button onClick={() => forms.contact()}>{t('Add a contact')}</Button>}>
      {!d.contacts.length ? <Empty title={t('Whose number do you need in a hurry?')} text={t('Start with your vet, so you can call straight from here when an animal is sick.')}><Button onClick={() => forms.contact()}>{t('Add a contact')}</Button></Empty> : (
        <div className="max-w-2xl space-y-8">
          {ROLES.map((r) => [r, d.contacts.filter((c) => c.role === r).sort((a, b) => a.name.localeCompare(b.name))] as const).filter(([, l]) => l.length).map(([r, l]) => (
            <Section key={r} title={t(r)}>
              <List>{l.map((c) => (
                <li key={c.id} className="flex items-center gap-2 pr-3">
                  <button type="button" onClick={() => forms.contact(c)} className="min-h-16 min-w-0 flex-1 px-4 py-3 text-left"><span className="block font-semibold">{c.name}</span><span className="block text-[15px] text-mute">{[c.phone, c.place].filter(Boolean).join(' · ')}</span></button>
                  {c.phone && <><a href={`https://wa.me/${full(c.phone, farm!.currency)}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${c.name}`} className="grid size-12 place-items-center rounded-full bg-soft"><MessageCircle size={20} /></a>
                    <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`} aria-label={t('Call {name}', { name: c.name })} className="grid size-12 place-items-center rounded-full bg-sun text-onsun"><Phone size={20} /></a></>}
                </li>
              ))}</List>
            </Section>
          ))}
        </div>
      )}
    </Page>
  );
}
