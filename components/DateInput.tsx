'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { formatDate, parseDateInput } from '@/lib/dates';
import { useLanguage } from '@/components/LanguageProvider';

export default function DateInput({ value, onChange }: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useLanguage();
  const picker = useRef<HTMLInputElement>(null);
  const [canOpenPicker, setCanOpenPicker] = useState(false);

  useEffect(() => {
    setCanOpenPicker(typeof HTMLInputElement.prototype.showPicker === 'function');
  }, []);

  return (
    <div className="relative">
      <input
        type="text"
        placeholder="dd/mm/yyyy"
        maxLength={10}
        aria-label={t('date')}
        value={value}
        onChange={event => onChange(event.target.value)}
        className="w-full bg-black/5 dark:bg-black/20 border border-zinc-300 dark:border-white/10 rounded-xl pl-3 pr-10 py-2 text-sm text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500 transition-colors"
      />
      {canOpenPicker && (
        <>
          <input
            ref={picker}
            type="date"
            tabIndex={-1}
            aria-hidden="true"
            value={parseDateInput(value) ?? ''}
            onChange={event => onChange(formatDate(event.target.value))}
            className="pointer-events-none absolute right-0 top-full h-px w-px opacity-0"
          />
          <button
            type="button"
            aria-label={t('chooseDate')}
            onClick={() => picker.current?.showPicker()}
            className="absolute inset-y-0 right-0 px-3 text-zinc-500 hover:text-indigo-500 dark:text-zinc-400"
          >
            <CalendarDays size={16} aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}
