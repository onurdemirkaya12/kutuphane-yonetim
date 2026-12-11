import React, { useMemo } from 'react';
import { CalendarDays, Gauge, Timer, TrendingUp } from 'lucide-react';
import type { ReadingSession } from '../types';
import type { DayReading } from '../lib/habits';
import { minutesBySlot, peakHour, readingPace, TIME_SLOTS } from '../lib/insights';

const formatMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}s ${m % 60}dk` : `${m}dk`);

/** Profil: okuma hızı (sayfa kayıtlarından) ve okuma saatleri (zamanlayıcı oturumlarından) */
export function ReadingRhythmCard({ days, sessions, today }: { days: Map<string, DayReading>; sessions: ReadingSession[]; today: string }) {
  const pace = useMemo(() => readingPace(days, today), [days, today]);
  const slots = useMemo(() => minutesBySlot(sessions), [sessions]);
  const peak = useMemo(() => peakHour(sessions), [sessions]);
  const maxSlot = Math.max(...(Object.values(slots) as number[]));

  const stats = [
    {
      icon: TrendingUp, color: 'text-blue-500', label: 'Okuduğun günlerde',
      value: pace.perReadingDay !== null ? `${pace.perReadingDay} sayfa` : '—',
      hint: pace.perDay !== null ? `Son 30 günde günde ortalama ${pace.perDay.toLocaleString('tr-TR')} sayfa` : 'Son 30 günde sayfa kaydı yok',
    },
    {
      icon: Gauge, color: 'text-emerald-500', label: 'Okuma hızın',
      value: pace.pagesPerHour !== null ? `Saatte ${pace.pagesPerHour} sayfa` : '—',
      hint: pace.pagesPerHour !== null ? 'Hem sayfa hem süre kaydettiğin günlerden' : 'Aynı gün sayfa ve zamanlayıcı kaydı olan en az 3 gün gerekli',
    },
    {
      icon: CalendarDays, color: 'text-amber-500', label: 'En verimli günün',
      value: pace.bestWeekday || '—',
      hint: pace.bestWeekday ? 'Son 90 günde en çok sayfa okuduğun gün' : 'Son 90 günde en az 5 okuma günü gerekli',
    },
  ];

  return (
    <section aria-labelledby="rhythm-title" className="glass-panel p-6 rounded-3xl">
      <h2 id="rhythm-title" className="text-sm font-bold text-stone-400 dark:text-stone-500 uppercase tracking-widest mb-6">Okuma Ritmin</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        {stats.map(s => (
          <div key={s.label}>
            <p className="flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-stone-400 mb-1"><s.icon size={14} className={s.color} /> {s.label}</p>
            <p className="text-2xl font-bold text-stone-900 dark:text-white">{s.value}</p>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{s.hint}</p>
          </div>
        ))}
      </div>

      <p className="flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-stone-400 mb-3">
        <Timer size={14} className="text-indigo-500" /> Hangi saatlerde okuyorsun?
        {peak !== null && <span className="text-stone-400">· en çok {String(peak).padStart(2, '0')}:00 civarı</span>}
      </p>
      {maxSlot === 0 ? (
        <p className="text-sm text-stone-500 dark:text-stone-400">Odak zamanlayıcısıyla okudukça burada hangi saatlerde okuduğun görünür.</p>
      ) : (
        <div className="space-y-2">
          {TIME_SLOTS.map(slot => (
            <div key={slot.id} className="flex items-center gap-3 text-sm">
              <span className="w-28 shrink-0 text-stone-600 dark:text-stone-300">{slot.label} <span className="text-xs text-stone-400">{slot.hours}</span></span>
              <div className="flex-1 h-3 rounded-full bg-stone-100 dark:bg-white/5 overflow-hidden" role="img" aria-label={`${slot.label}: ${formatMinutes(slots[slot.id])}`}>
                <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(slots[slot.id] / maxSlot) * 100}%` }} />
              </div>
              <span className="w-16 shrink-0 text-right text-xs text-stone-500 dark:text-stone-400">{formatMinutes(slots[slot.id])}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
