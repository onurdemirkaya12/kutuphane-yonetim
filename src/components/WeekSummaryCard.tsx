import React, { useMemo } from 'react';
import { ArrowDown, ArrowUp, BookOpen, CalendarCheck, CheckCircle2, Clock, Minus } from 'lucide-react';
import type { Book } from '../types';
import type { DayReading } from '../lib/habits';
import { PeriodTotals, weeklySummary } from '../lib/insights';
import { cn } from '../lib/utils';

const formatMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}s ${m % 60}dk` : `${m}dk`);

const TILES: { key: keyof PeriodTotals; label: string; icon: typeof BookOpen; color: string; format: (n: number) => string; unit: string }[] = [
  { key: 'pages', label: 'Sayfa', icon: BookOpen, color: 'text-blue-500', format: n => n.toLocaleString('tr-TR'), unit: 'sayfa' },
  { key: 'readDays', label: 'Okuma günü', icon: CalendarCheck, color: 'text-emerald-500', format: n => `${n}/7`, unit: 'gün' },
  { key: 'minutes', label: 'Okuma süresi', icon: Clock, color: 'text-indigo-500', format: formatMinutes, unit: 'dakika' },
  { key: 'finished', label: 'Biten kitap', icon: CheckCircle2, color: 'text-amber-500', format: n => String(n), unit: 'kitap' },
];

/** Genel Bakış: son 7 günün özeti ve önceki 7 günle farkı */
export function WeekSummaryCard({ days, books, today }: { days: Map<string, DayReading>; books: Book[]; today: string }) {
  const { current, previous } = useMemo(() => weeklySummary(days, books, today), [days, books, today]);

  const headline = (() => {
    if (current.pages === 0 && current.minutes === 0) {
      return previous.pages > 0 || previous.minutes > 0
        ? 'Bu hafta henüz kayıt yok. Birkaç sayfayla yeniden başlayabilirsin.'
        : 'Son 7 günde okuma kaydı yok.';
    }
    const diff = current.pages - previous.pages;
    if (previous.pages === 0 && current.pages > 0) return `Bu hafta ${current.pages.toLocaleString('tr-TR')} sayfa okudun.`;
    if (diff > 0) return `Önceki haftadan ${diff.toLocaleString('tr-TR')} sayfa fazla okudun. 🎉`;
    if (diff < 0) return `Önceki haftadan ${(-diff).toLocaleString('tr-TR')} sayfa az okudun.`;
    return 'Önceki haftayla aynı tempodasın.';
  })();

  return (
    <section aria-labelledby="week-title" className="glass-panel rounded-3xl p-6 sm:p-8">
      <h2 id="week-title" className="text-xl font-serif font-semibold text-stone-900 dark:text-stone-100 mb-1">Bu Hafta</h2>
      <p className="text-sm text-stone-500 dark:text-stone-400 mb-5">Son 7 gün · {headline}</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {TILES.map(t => {
          const value = current[t.key];
          const diff = value - previous[t.key];
          const DiffIcon = diff > 0 ? ArrowUp : diff < 0 ? ArrowDown : Minus;
          const diffText = t.key === 'minutes' ? formatMinutes(Math.abs(diff)) : Math.abs(diff).toLocaleString('tr-TR');
          return (
            <div key={t.key} className="rounded-2xl bg-stone-50 dark:bg-white/5 border border-stone-100 dark:border-white/5 p-4">
              <p className="flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-stone-400 mb-2">
                <t.icon size={14} className={t.color} /> {t.label}
              </p>
              <p className="text-2xl font-bold text-stone-900 dark:text-stone-100">{t.format(value)}</p>
              <p
                className={cn('mt-1 flex items-center gap-0.5 text-xs', diff > 0 ? 'text-emerald-600 dark:text-emerald-400' : diff < 0 ? 'text-stone-500 dark:text-stone-400' : 'text-stone-400 dark:text-stone-500')}
                title={`Önceki 7 gün: ${t.format(previous[t.key])}`}
              >
                <DiffIcon size={12} aria-hidden />
                {diff === 0 ? 'Aynı' : `${diffText} ${diff > 0 ? 'fazla' : 'az'}`}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
