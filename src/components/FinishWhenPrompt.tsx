import React, { useState } from 'react';
import { CalendarDays, History, Sun } from 'lucide-react';
import { toLocalDateStr } from '../lib/utils';
import { parseFinishDate } from './FinishDateInput';

/**
 * Bitiş tarihi olmayan bir kitap "Tamamlandı" yapılırken sorulur.
 * onChoose: sayı = bitiş tarihi, null = tarihsiz (daha önce okundu; bu yılın hedefine girmez).
 */
export function FinishWhenPrompt({ onChoose, onCancel }: {
  onChoose: (endDate: number | null) => void;
  onCancel: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const [date, setDate] = useState('');
  const parsed = parseFinishDate(date);

  const option = 'w-full flex items-start gap-2 text-left px-3 py-2 rounded-lg text-sm bg-white dark:bg-white/5 border border-stone-200 dark:border-white/10 hover:border-emerald-400 dark:hover:border-emerald-500/50 transition-colors';

  return (
    <div role="group" aria-label="Ne zaman bitirdin?" className="mt-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 space-y-2">
      <p className="text-sm font-semibold text-stone-800 dark:text-stone-100">Ne zaman bitirdin?</p>
      <button type="button" onClick={() => onChoose(Date.now())} className={option}>
        <Sun size={16} className="mt-0.5 shrink-0 text-amber-500" />
        <span className="text-stone-800 dark:text-stone-200">Bugün</span>
      </button>
      {picking ? (
        <div className="flex gap-2">
          <input
            type="date"
            aria-label="Bitiş tarihi"
            min="1900-01-01"
            max={toLocalDateStr()}
            value={date}
            onChange={e => setDate(e.target.value)}
            autoFocus
            className="flex-1 min-w-0 px-2 py-1.5 text-sm bg-white dark:bg-white/5 dark:[color-scheme:dark] border border-stone-200 dark:border-white/10 rounded-lg text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button type="button" disabled={parsed === null} onClick={() => parsed !== null && onChoose(parsed)} className="px-3 rounded-lg text-sm font-semibold bg-emerald-600 text-white disabled:opacity-50">
            Kaydet
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setPicking(true)} className={option}>
          <CalendarDays size={16} className="mt-0.5 shrink-0 text-sky-500" />
          <span className="text-stone-800 dark:text-stone-200">Tarih seçeceğim</span>
        </button>
      )}
      <button type="button" onClick={() => onChoose(null)} className={option}>
        <History size={16} className="mt-0.5 shrink-0 text-emerald-600" />
        <span>
          <span className="block text-stone-800 dark:text-stone-200">Daha önce okudum, tarihi bilmiyorum</span>
          <span className="block text-xs text-stone-500 dark:text-stone-400">Toplam okuduklarına girer; bu yılın hedefine girmez.</span>
        </span>
      </button>
      <button type="button" onClick={onCancel} className="w-full text-xs text-stone-500 dark:text-stone-400 hover:underline">Vazgeç</button>
    </div>
  );
}
