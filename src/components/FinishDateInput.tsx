import React, { useEffect, useState } from 'react';
import { toLocalDateStr } from '../lib/utils';

/** "2025-03-14" → o günün öğle saati (ms). Geçersiz ya da gelecekteki tarihte null. */
export function parseFinishDate(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01' || value > toLocalDateStr()) return null;
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d, 12).getTime();
}

/**
 * Kaydı hemen güncelleyen bitiş tarihi alanı. Tarih yazılırken ara değerler
 * (ör. "0002" yılı) kaydedilmez; alan boş bırakılıp çıkılırsa tarih silinir.
 */
export function FinishDateInput({ endDate, title, onChange }: {
  endDate?: number;
  title: string;
  onChange: (endDate: number | undefined) => void;
}) {
  const saved = endDate ? toLocalDateStr(endDate) : '';
  const [value, setValue] = useState(saved);
  useEffect(() => setValue(saved), [saved]);

  return (
    <input
      type="date"
      aria-label={`${title}: bitiş tarihi`}
      min="1900-01-01"
      max={toLocalDateStr()}
      value={value}
      onChange={e => {
        setValue(e.target.value);
        const ms = parseFinishDate(e.target.value);
        if (ms !== null && e.target.value !== saved) onChange(ms);
      }}
      onBlur={e => {
        // Yarım yazılmış tarih de boş görünür; onu silme isteği sayma
        if (e.target.value === '' && saved && !e.target.validity.badInput) onChange(undefined);
        else if (e.target.value !== saved && parseFinishDate(e.target.value) === null) setValue(saved);
      }}
      className="w-36 shrink-0 px-2 py-1.5 text-sm bg-stone-100 dark:bg-white/5 dark:[color-scheme:dark] border border-stone-200 dark:border-white/10 rounded-lg text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
    />
  );
}
