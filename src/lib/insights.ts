// Okuma alışkanlığı özetleri: haftalık özet, okuma hızı, okuma saatleri.
// Yalnızca hesap yapar; veritabanına ya da ekrana dokunmaz.
import type { Book, ReadingSession } from '../types';
import { addDays, DayReading } from './habits';
import { toLocalDateStr } from './utils';

export interface PeriodTotals {
  pages: number;
  minutes: number;
  /** Sayfa girilen ya da zamanlayıcıyla okunan gün sayısı */
  readDays: number;
  /** Bu dönemde bitirilen (bitiş tarihi olan) kitap sayısı */
  finished: number;
}

/** Bitmiş kitabın bitiş günü (YYYY-MM-DD); tarihsizse null */
export const finishDay = (book: Pick<Book, 'status' | 'endDate'>): string | null =>
  book.status === 'completed' && book.endDate ? toLocalDateStr(book.endDate) : null;

/** [start, end] günleri arasındaki (ikisi de dahil) toplamlar */
export function totalsBetween(days: Map<string, DayReading>, books: Book[], start: string, end: string): PeriodTotals {
  const totals: PeriodTotals = { pages: 0, minutes: 0, readDays: 0, finished: 0 };
  for (const [date, day] of days) {
    if (date < start || date > end) continue;
    totals.pages += day.pages;
    totals.minutes += day.minutes;
    if (day.pages > 0 || day.minutes > 0) totals.readDays++;
  }
  for (const book of books) {
    const d = finishDay(book);
    if (d && d >= start && d <= end) totals.finished++;
  }
  return totals;
}

/** Son 7 gün (bugün dahil) ve ondan önceki 7 gün */
export function weeklySummary(days: Map<string, DayReading>, books: Book[], today: string) {
  return {
    current: totalsBetween(days, books, addDays(today, -6), today),
    previous: totalsBetween(days, books, addDays(today, -13), addDays(today, -7)),
  };
}

const WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

export interface ReadingPace {
  /** Son 30 günde okuduğun günlerde ortalama sayfa */
  perReadingDay: number | null;
  /** Son 30 günün günlük ortalaması (okunmayan günler dahil) */
  perDay: number | null;
  /** Hem sayfa hem süre girilen günlerden: saatte sayfa */
  pagesPerHour: number | null;
  /** Son 90 günde en çok sayfa okunan gün */
  bestWeekday: string | null;
}

const PACE_DAYS = 30;
const WEEKDAY_DAYS = 90;
const MIN_TIMED_DAYS = 3; // saatte sayfa için en az bu kadar gün
const MIN_WEEKDAY_READS = 5; // en verimli gün için en az bu kadar okuma günü

export function readingPace(days: Map<string, DayReading>, today: string): ReadingPace {
  const paceStart = addDays(today, -(PACE_DAYS - 1));
  const weekdayStart = addDays(today, -(WEEKDAY_DAYS - 1));
  let pages = 0, pageDays = 0, timedPages = 0, timedMinutes = 0, timedDays = 0, weekdayReads = 0;
  const byWeekday = new Array(7).fill(0);

  for (const [date, day] of days) {
    if (date > today) continue;
    if (date >= paceStart && day.pages > 0) { pages += day.pages; pageDays++; }
    // Kısa oturumlar hızı çarpıtmasın: en az 10 dakika okunan günler
    if (day.pages > 0 && day.minutes >= 10) { timedPages += day.pages; timedMinutes += day.minutes; timedDays++; }
    if (date >= weekdayStart && day.pages > 0) { byWeekday[weekdayOf(date)] += day.pages; weekdayReads++; }
  }

  const best = byWeekday.indexOf(Math.max(...byWeekday));
  return {
    perReadingDay: pageDays ? Math.round(pages / pageDays) : null,
    perDay: pageDays ? Math.round((pages / PACE_DAYS) * 10) / 10 : null,
    pagesPerHour: timedDays >= MIN_TIMED_DAYS ? Math.round((timedPages / timedMinutes) * 60) : null,
    bestWeekday: weekdayReads >= MIN_WEEKDAY_READS ? WEEKDAYS[best] : null,
  };
}

export const TIME_SLOTS = [
  { id: 'morning', label: 'Sabah', hours: '05–10' },
  { id: 'day', label: 'Gündüz', hours: '10–17' },
  { id: 'evening', label: 'Akşam', hours: '17–22' },
  { id: 'night', label: 'Gece', hours: '22–05' },
] as const;
export type TimeSlot = typeof TIME_SLOTS[number]['id'];

export const slotOfHour = (h: number): TimeSlot =>
  h >= 22 || h < 5 ? 'night' : h < 10 ? 'morning' : h < 17 ? 'day' : 'evening';

/** Zamanlayıcı oturumlarının başladığı saat dilimine göre toplam dakika */
export function minutesBySlot(sessions: ReadingSession[]): Record<TimeSlot, number> {
  const result: Record<TimeSlot, number> = { morning: 0, day: 0, evening: 0, night: 0 };
  for (const s of sessions) {
    if (!(s.durationMinutes > 0) || !Number.isFinite(s.startTime)) continue;
    result[slotOfHour(new Date(s.startTime).getHours())] += s.durationMinutes;
  }
  return result;
}

/** En çok okunan saat (0-23); oturum yoksa null */
export function peakHour(sessions: ReadingSession[]): number | null {
  const byHour = new Array(24).fill(0);
  let any = false;
  for (const s of sessions) {
    if (!(s.durationMinutes > 0) || !Number.isFinite(s.startTime)) continue;
    byHour[new Date(s.startTime).getHours()] += s.durationMinutes;
    any = true;
  }
  return any ? byHour.indexOf(Math.max(...byHour)) : null;
}
