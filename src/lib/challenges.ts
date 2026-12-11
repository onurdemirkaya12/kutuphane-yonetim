// Meydan okumalar: ilerleme, durum, açıklama ve aylık öneriler.
// Yalnızca hesap yapar; veritabanına ya da ekrana dokunmaz.
import type { Book, Challenge, ChallengeKind } from '../types';
import { addDays, DayReading } from './habits';
import { finishDay, totalsBetween } from './insights';
import { normalizeTr } from './utils';

export type ChallengeDraft = Omit<Challenge, 'id' | 'createdAt'>;
export type ChallengeStatus = 'upcoming' | 'active' | 'done' | 'missed';

export const MAX_TARGET = 100000;

export const KIND_INFO: Record<ChallengeKind, { label: string; unit: string; help: string }> = {
  pages: { label: 'Sayfa', unit: 'sayfa', help: 'Girdiğin sayfalar sayılır.' },
  books: { label: 'Kitap', unit: 'kitap', help: 'Bu sürede bitirdiğin kitaplar sayılır.' },
  days: { label: 'Okuma günü', unit: 'gün', help: 'Sayfa girdiğin ya da zamanlayıcıyla okuduğun günler.' },
  minutes: { label: 'Süre', unit: 'dakika', help: 'Odak zamanlayıcısıyla okuduğun süre.' },
  category: { label: 'Kategori', unit: 'kitap', help: 'Bu kategoriden bitirdiğin kitaplar.' },
  longBook: { label: 'Uzun kitap', unit: 'kitap', help: 'Belirlediğin sayfadan uzun, bitirdiğin kitaplar.' },
};

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
// "Aralık'ta", "Nisan'da", "Eylül'de"
const MONTH_IN = ["Ocak'ta", "Şubat'ta", "Mart'ta", "Nisan'da", "Mayıs'ta", "Haziran'da", "Temmuz'da", "Ağustos'ta", "Eylül'de", "Ekim'de", "Kasım'da", "Aralık'ta"];

const dayNo = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / 86400000);
const monthIndex = (date: string) => Number(date.slice(5, 7)) - 1;

export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
export function monthEnd(date: string) {
  const [y, m] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${date.slice(0, 7)}-${String(last).padStart(2, '0')}`;
}
/** Pazartesi başlayan hafta */
export function weekStart(date: string) {
  const wd = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = pazar
  return addDays(date, -((wd + 6) % 7));
}
export const weekEnd = (date: string) => addDays(weekStart(date), 6);

const shortDay = (date: string, withYear: boolean) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}) });

/** "Aralık'ta", "Bu hafta", "12 Ara – 5 Oca" */
export function periodLabel(start: string, end: string, today: string): string {
  if (start === monthStart(start) && end === monthEnd(start)) {
    return start.slice(0, 4) === today.slice(0, 4) ? MONTH_IN[monthIndex(start)] : `${MONTHS[monthIndex(start)]} ${start.slice(0, 4)}`;
  }
  if (start === weekStart(today) && end === weekEnd(today)) return 'Bu hafta';
  const otherYear = start.slice(0, 4) !== today.slice(0, 4) || end.slice(0, 4) !== today.slice(0, 4);
  return `${shortDay(start, otherYear)} – ${shortDay(end, otherYear)}`;
}

/** "500 sayfa oku", "Roman kategorisinden 2 kitap bitir" */
export function describeGoal(c: Pick<Challenge, 'kind' | 'target' | 'category' | 'minPages'>): string {
  const n = c.target.toLocaleString('tr-TR');
  switch (c.kind) {
    case 'pages': return `${n} sayfa oku`;
    case 'books': return `${n} kitap bitir`;
    case 'days': return `${n} gün oku`;
    case 'minutes': return `${n} dakika oku`;
    case 'category': return `${c.category || 'Bir kategori'} kategorisinden ${n} kitap bitir`;
    case 'longBook': return `${(c.minPages || 0).toLocaleString('tr-TR')}+ sayfalık ${n} kitap bitir`;
  }
}

const hasCategory = (book: Book, category: string) => {
  const want = normalizeTr(category);
  return !!book.category && book.category.split(',').some(c => normalizeTr(c) === want);
};

/** Şu ana kadarki ilerleme (hedefle aynı birimde) */
export function challengeProgress(c: Challenge, days: Map<string, DayReading>, books: Book[]): number {
  const inRange = (b: Book) => { const d = finishDay(b); return !!d && d >= c.start && d <= c.end; };
  switch (c.kind) {
    case 'pages': return totalsBetween(days, [], c.start, c.end).pages;
    case 'minutes': return totalsBetween(days, [], c.start, c.end).minutes;
    case 'days': return totalsBetween(days, [], c.start, c.end).readDays;
    case 'books': return books.filter(inRange).length;
    case 'category': return books.filter(b => inRange(b) && !!c.category && hasCategory(b, c.category)).length;
    case 'longBook': return books.filter(b => inRange(b) && (b.pageCount || 0) >= (c.minPages || 0)).length;
  }
}

export function challengeStatus(c: Challenge, progress: number, today: string): ChallengeStatus {
  if (progress >= c.target) return 'done';
  if (today > c.end) return 'missed';
  if (today < c.start) return 'upcoming';
  return 'active';
}

/** Bitişe kalan gün (bugün dahil) */
export const daysLeft = (c: Challenge, today: string) => Math.max(0, dayNo(c.end) - dayNo(today) + 1);

/** Hedefe yetişmek için gereken günlük tempo; anlamsızsa boş metin */
export function paceHint(c: Challenge, progress: number, today: string): string {
  const left = daysLeft(c, today);
  const remaining = c.target - progress;
  if (remaining <= 0 || left <= 1 || today < c.start) return '';
  if (c.kind === 'pages' || c.kind === 'minutes') {
    return `Günde ${Math.ceil(remaining / left).toLocaleString('tr-TR')} ${KIND_INFO[c.kind].unit} yetişir.`;
  }
  if (c.kind === 'days' && remaining > left) return 'Kalan günler yetmiyor, yine de her gün sayılır.';
  return '';
}

/** Taslak geçerli mi; değilse kullanıcıya gösterilecek neden */
export function validateDraft(d: ChallengeDraft, today: string): string | null {
  if (!Number.isInteger(d.target) || d.target < 1 || d.target > MAX_TARGET) return `Hedef 1 ile ${MAX_TARGET.toLocaleString('tr-TR')} arasında bir tam sayı olmalı.`;
  if (!d.end) return 'Bitiş tarihi seç.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.start) || !/^\d{4}-\d{2}-\d{2}$/.test(d.end) || d.end < d.start) return 'Bitiş tarihi başlangıçtan önce olamaz.';
  if (d.end < today) return 'Bitiş tarihi geçmişte olamaz.';
  if (dayNo(d.end) - dayNo(d.start) > 366) return 'Süre en çok bir yıl olabilir.';
  if (d.kind === 'days' && d.target > dayNo(d.end) - dayNo(d.start) + 1) return 'Hedef gün sayısı sürenin gün sayısından fazla olamaz.';
  if (d.kind === 'category' && !d.category?.trim()) return 'Bir kategori seç.';
  if (d.kind === 'longBook' && !(Number.isInteger(d.minPages) && (d.minPages as number) >= 100 && (d.minPages as number) <= 5000)) return 'Sayfa sınırı 100 ile 5000 arasında olmalı.';
  return null;
}

const roundUp = (n: number, step: number) => Math.max(step, Math.ceil(n / step) * step);

/**
 * Bu ay için öneriler. Son aylardaki okumana göre biraz zorlayıcı hedefler;
 * bu ay için aynı türde bir meydan okuma varsa o tür önerilmez.
 */
export function monthlySuggestions(days: Map<string, DayReading>, books: Book[], challenges: Challenge[], today: string): ChallengeDraft[] {
  const start = monthStart(today);
  const end = monthEnd(today);
  const taken = new Set(challenges.filter(c => c.end >= today && c.start <= end).map(c => c.kind));
  const monthLength = dayNo(end) - dayNo(start) + 1;

  // Son üç tam ay
  const past: ReturnType<typeof totalsBetween>[] = [];
  for (let s = start, i = 0; i < 3; i++) {
    s = monthStart(addDays(s, -1));
    past.push(totalsBetween(days, books, s, monthEnd(s)));
  }
  // Hiç okunmayan aylar ortalamayı düşürmesin: yalnızca kaydı olan aylar
  const active = past.filter(t => t.pages > 0 || t.minutes > 0 || t.finished > 0);
  const avg = (f: (t: typeof past[number]) => number) => (active.length ? active.reduce((sum, t) => sum + f(t), 0) / active.length : 0);

  const pagesAvg = avg(t => t.pages);
  const daysBest = Math.max(...past.map(t => t.readDays));
  const booksAvg = avg(t => t.finished);

  // Ay ortasında öneri fazla kolay olmasın: bu ayki tempo da hesaba katılır (en az bir haftalık veriyle)
  const now = totalsBetween(days, books, start, today);
  const elapsed = dayNo(today) - dayNo(start) + 1;
  const remainingDays = monthLength - elapsed + 1;
  const projected = (v: number) => (elapsed >= 7 ? (v * monthLength) / elapsed : 0);

  const out: ChallengeDraft[] = [];
  if (!taken.has('pages')) {
    const base = Math.max(pagesAvg * 1.1, projected(now.pages) * 1.1, now.pages + 50);
    out.push({ kind: 'pages', target: base > 50 ? roundUp(base, 50) : 300, start, end });
  }
  if (!taken.has('days')) {
    const wanted = Math.max(10, daysBest + 2, Math.ceil(projected(now.readDays)), now.readDays + 1);
    const target = Math.min(monthLength, now.readDays + remainingDays, wanted);
    if (target > now.readDays) out.push({ kind: 'days', target, start, end });
  }
  if (!taken.has('books')) out.push({ kind: 'books', target: Math.max(1, Math.ceil(booksAvg), now.finished + 1), start, end });
  return out;
}

/** Kullanıcının kitaplarındaki kategoriler, en çok kullanılandan */
export function knownCategories(books: Book[]): string[] {
  const counts = new Map<string, { name: string; n: number }>();
  for (const b of books) {
    for (const raw of (b.category || '').split(',')) {
      const name = raw.trim();
      if (!name) continue;
      const key = normalizeTr(name);
      const entry = counts.get(key) || { name, n: 0 };
      entry.n++;
      counts.set(key, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'tr')).map(e => e.name);
}

/** Tamamlanan meydan okuma sayısı (rozetler için) */
export function completedChallengeCount(challenges: Challenge[], days: Map<string, DayReading>, books: Book[]): number {
  return challenges.filter(c => challengeProgress(c, days, books) >= c.target).length;
}
