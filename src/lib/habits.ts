// Okuma alışkanlığı hesapları: günlük okuma, gün serisi, bitiş tahmini.
// Yalnızca hesap yapar; veritabanına ya da ekrana dokunmaz.
import type { ActivityLog, ActivityMonthDoc } from '../types';

export interface DayReading {
  pages: number;
  minutes: number;
}

export type DailyGoalType = 'pages' | 'minutes';

export const DEFAULT_DAILY_GOAL = 20;
export const MAX_DAILY_GOAL = 1000;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;

// Gün farkları yaz saati değişiminden etkilenmesin diye YYYY-MM-DD metni UTC gün numarasına çevrilir
const toDayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY_MS);
const fromDayNumber = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);

/** "2026-12-10" + (-1) → "2026-12-09" */
export const addDays = (date: string, delta: number) => fromDayNumber(toDayNumber(date) + delta);

/** Her gün okunan sayfa ve dakika. Not alma gibi diğer aktiviteler okuma sayılmaz. */
export function readingByDay(logs: ActivityLog[]): Map<string, DayReading> {
  const days = new Map<string, DayReading>();
  for (const log of logs) {
    if (log.type !== 'read' && log.type !== 'focus') continue;
    if (!DAY_RE.test(log.date) || !(log.count > 0)) continue;
    const day = days.get(log.date) || { pages: 0, minutes: 0 };
    if (log.type === 'read') day.pages += log.count;
    else day.minutes += log.count;
    days.set(log.date, day);
  }
  return days;
}

/** Tek bir kitabın gün gün okunan sayfaları */
export function bookPagesByDay(months: ActivityMonthDoc[], bookId: string): Map<string, number> {
  const days = new Map<string, number>();
  for (const month of months) {
    for (const [date, day] of Object.entries(month.days || {})) {
      const pages = day?.books?.[bookId];
      if (DAY_RE.test(date) && typeof pages === 'number' && pages > 0) days.set(date, pages);
    }
  }
  return days;
}

export interface Streak {
  /** Serideki okunan gün sayısı (affedilen gün sayılmaz) */
  current: number;
  longest: number;
  readToday: boolean;
  /** Bugün okunmazsa seri biter mi (kaçırma hakkı kullanılmış) */
  atRisk: boolean;
}

/**
 * Gün serisi. Herhangi 7 günlük dönemde bir gün kaçırmak seriyi bozmaz; ikincisi bozar.
 * Bugün henüz okunmadıysa gün bitmediği için kaçırılmış sayılmaz.
 */
export function computeStreak(days: Map<string, DayReading>, today: string): Streak {
  const todayNo = toDayNumber(today);
  const readDays = new Set<number>();
  for (const date of days.keys()) {
    const n = toDayNumber(date);
    if (n <= todayNo) readDays.add(n);
  }
  const readToday = readDays.has(todayNo);

  let current = 0;
  let longest = 0;
  let previous: number | null = null; // son okunan gün
  let lastMiss: number | null = null; // serideki son kaçırılan gün
  const canMiss = (day: number) => lastMiss === null || day - lastMiss >= 7;

  for (const day of [...readDays].sort((a, b) => a - b)) {
    const missed = previous === null ? 0 : day - previous - 1;
    if (missed === 1 && canMiss(day - 1)) {
      lastMiss = day - 1;
    } else if (missed > 0) {
      current = 0;
      lastMiss = null;
    }
    current++;
    longest = Math.max(longest, current);
    previous = day;
  }

  // Son okunan günle bugün arasında kaçırılan günler
  if (previous !== null && !readToday) {
    const missed = todayNo - previous - 1;
    if (missed === 1 && canMiss(todayNo - 1)) lastMiss = todayNo - 1;
    else if (missed > 0) { current = 0; lastMiss = null; }
  }

  return { current, longest, readToday, atRisk: current > 0 && !readToday && !canMiss(todayNo) };
}

export interface FinishForecast {
  date: string; // YYYY-MM-DD
  pagesPerDay: number;
  /** pace: son iki haftadaki gerçek hız · goal: yeterli kayıt yok, günlük hedef kullanıldı */
  basis: 'pace' | 'goal';
}

const PACE_WINDOW_DAYS = 14;

/**
 * Kitabın tahmini bitiş günü. Son 14 günde en az iki ayrı gün sayfa girildiyse
 * gerçek hız (okunmayan günler dahil ortalama), yoksa günlük sayfa hedefi kullanılır.
 */
export function forecastFinish(opts: {
  remainingPages: number;
  bookDays: Map<string, number>;
  today: string;
  dailyPagesGoal?: number;
}): FinishForecast | null {
  const { remainingPages, bookDays, today, dailyPagesGoal } = opts;
  if (!(remainingPages > 0)) return null;

  const todayNo = toDayNumber(today);
  const recent = [...bookDays]
    .map(([date, pages]) => ({ day: toDayNumber(date), pages }))
    .filter(d => d.day <= todayNo && d.day > todayNo - PACE_WINDOW_DAYS);
  const readToday = recent.some(d => d.day === todayNo);

  let pagesPerDay = 0;
  let basis: FinishForecast['basis'] = 'pace';
  if (recent.length >= 2) {
    const first = Math.min(...recent.map(d => d.day));
    const last = readToday ? todayNo : todayNo - 1; // bugün henüz bitmedi, ortalamayı düşürmesin
    pagesPerDay = recent.reduce((sum, d) => sum + d.pages, 0) / (last - first + 1);
  } else if (dailyPagesGoal && dailyPagesGoal > 0) {
    pagesPerDay = dailyPagesGoal;
    basis = 'goal';
  }
  if (!(pagesPerDay > 0)) return null;

  const daysNeeded = Math.ceil(remainingPages / pagesPerDay);
  // Bugün okunmadıysa bugün de okuma günü sayılır
  return { date: fromDayNumber(todayNo + daysNeeded - (readToday ? 0 : 1)), pagesPerDay, basis };
}

/** Yıllık hedefe yetişmek için gereken tempo; hedef tamamlandıysa boş metin */
export function yearlyPaceText(remainingBooks: number, today: string): string {
  if (remainingBooks <= 0) return '';
  const daysLeft = toDayNumber(`${today.slice(0, 4)}-12-31`) - toDayNumber(today);
  if (daysLeft === 0) return 'Bugün yılın son günü.';
  if (daysLeft <= 31) return `Yılın bitmesine ${daysLeft} gün var.`;
  const perMonth = remainingBooks / ((daysLeft + 1) / 30.44);
  if (perMonth <= 1) return 'Ayda 1 kitap bitirmen yeterli.';
  const rounded = Math.ceil(perMonth * 10 - 1e-9) / 10;
  return `Bunun için ayda yaklaşık ${rounded.toLocaleString('tr-TR')} kitap bitirmen gerekiyor.`;
}

/** "bugün", "yarın", "18 Aralık" ya da başka yılsa "3 Ocak 2027" */
export function formatDay(date: string, today: string): string {
  if (date === today) return 'bugün';
  if (date === addDays(today, 1)) return 'yarın';
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('tr-TR', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    ...(date.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}),
  });
}
