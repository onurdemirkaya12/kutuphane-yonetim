import React from 'react';
import { toLocalDateStr, cn } from '../lib/utils';
import { addDays } from '../lib/habits';

/** Girilen sayfaların hangi güne yazılacağı; 'none' = günlük sayıma eklenmez */
export type ReadDay = 'today' | 'yesterday' | 'none';

/** Seçilen günün tarihi (YYYY-MM-DD); 'none' için null */
export const readDayDate = (day: ReadDay): string | null =>
  day === 'none' ? null : addDays(toLocalDateStr(), day === 'today' ? 0 : -1);

/**
 * Sayfa ilerlemesi değişince sorulur: "Bu 30 sayfayı ne zaman okudun?"
 * Sayı azaldıysa (yanlış giriş düzeltiliyorsa) hangi günün sayısının düzeltileceğini sorar.
 */
export function ReadDayPicker({ pages, value, onChange, onDark = false }: {
  pages: number;
  value: ReadDay;
  onChange: (day: ReadDay) => void;
  onDark?: boolean;
}) {
  if (!pages || !Number.isFinite(pages)) return null;
  const correcting = pages < 0;
  const options: [ReadDay, string][] = [
    ['today', 'Bugün'],
    ['yesterday', 'Dün'],
    ['none', correcting ? 'Hiçbiri' : 'Daha önce'],
  ];
  return (
    <div className="space-y-1.5" role="group" aria-label="Okuma günü">
      <p className={cn('text-xs', onDark ? 'text-stone-300' : 'text-stone-500 dark:text-stone-400')}>
        {correcting ? 'Hangi günün sayısı düzeltilsin?' : `Bu ${pages} sayfayı ne zaman okudun?`}
      </p>
      <div className="flex gap-1.5">
        {options.map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            aria-pressed={value === id}
            className={cn(
              'px-2.5 py-1 rounded-lg text-xs font-medium transition-colors',
              value === id
                ? 'bg-amber-500 text-stone-900'
                : onDark
                  ? 'bg-white/10 text-stone-300 hover:bg-white/20'
                  : 'bg-stone-100 dark:bg-white/10 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-white/20'
            )}
          >{label}</button>
        ))}
      </div>
    </div>
  );
}
