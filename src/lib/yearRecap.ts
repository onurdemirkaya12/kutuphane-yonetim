// Yıl özeti hesapları. Yalnızca hesap yapar; çizim recapImage.ts içindedir.
import type { ActivityLog, Book } from '../types';
import { computeStreak, readingByDay } from './habits';

export interface RecapStat { value: string; label: string }
export interface RecapFact { label: string; value: string; detail?: string }

export interface YearRecap {
  year: number;
  /** O yıl bitirilen kitaplar, bitiş sırasına göre */
  books: Book[];
  /** Kartın üstündeki en çok üç büyük sayı */
  stats: RecapStat[];
  /** Kartın altındaki en çok dört bilgi */
  facts: RecapFact[];
  /** Sayfa sayısı kayıtlı olmadığı için toplama girmeyen kitap sayısı */
  missingPages: number;
}

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

const num = (n: number) => n.toLocaleString('tr-TR');

/** Kitabın bitirildiği yıl; bitmediyse ya da tarihi yoksa null */
export const finishYear = (book: Pick<Book, 'status' | 'endDate'>): number | null =>
  book.status === 'completed' && book.endDate ? new Date(book.endDate).getFullYear() : null;

/** Özeti çıkarılabilecek yıllar (en yeni önce); içinde bulunulan yıl hep vardır */
export function recapYears(books: Book[], currentYear: number): number[] {
  const years = new Set([currentYear]);
  for (const b of books) {
    const y = finishYear(b);
    if (y !== null && y < currentYear) years.add(y);
  }
  return [...years].sort((a, b) => b - a);
}

/** Aralık'ta bu yılın, Ocak'ta geçen yılın özeti öne çıkarılır; diğer aylarda null */
export function featuredRecapYear(today: string): number | null {
  const year = Number(today.slice(0, 4));
  const month = today.slice(5, 7);
  return month === '12' ? year : month === '01' ? year - 1 : null;
}

/** En çok geçen değer; eşitlikte ilk görülen */
function mostCommon(values: string[]): { value: string; count: number } | null {
  const counts = new Map<string, { value: string; count: number }>();
  for (const raw of values) {
    const value = raw.trim();
    if (!value) continue;
    const key = value.toLocaleLowerCase('tr-TR');
    const entry = counts.get(key) || { value, count: 0 };
    entry.count++;
    counts.set(key, entry);
  }
  let best: { value: string; count: number } | null = null;
  for (const entry of counts.values()) if (!best || entry.count > best.count) best = entry;
  return best;
}

export function computeYearRecap(opts: {
  books: Book[];
  logs: ActivityLog[];
  year: number;
  today: string;
  /** Yıllık hedef yalnızca içinde bulunulan yıl için bilinir */
  yearlyGoal?: number;
}): YearRecap {
  const { year, today } = opts;
  const books = opts.books
    .filter(b => finishYear(b) === year)
    .sort((a, b) => (a.endDate || 0) - (b.endDate || 0));

  const pages = books.reduce((sum, b) => sum + (b.pageCount || 0), 0);
  const missingPages = books.filter(b => !b.pageCount).length;

  const days = readingByDay(opts.logs.filter(l => l.date.startsWith(`${year}-`)));
  const minutes = [...days.values()].reduce((sum, d) => sum + d.minutes, 0);
  const longestStreak = computeStreak(days, today).longest;
  const authors = new Set(books.map(b => (b.author || '').trim().toLocaleLowerCase('tr-TR')).filter(Boolean)).size;

  const stats: RecapStat[] = [{ value: num(books.length), label: 'kitap' }];
  if (pages > 0) stats.push({ value: num(pages), label: 'sayfa' });
  if (minutes >= 60) stats.push({ value: num(Math.floor(minutes / 60)), label: 'saat okuma' });
  if (longestStreak >= 3) stats.push({ value: num(longestStreak), label: 'günlük en uzun seri' });
  if (authors > 0) stats.push({ value: num(authors), label: 'farklı yazar' });

  const facts: RecapFact[] = [];
  const favorite = books
    .filter(b => (b.rating || 0) >= 7 || b.isFavorite)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || Number(b.isFavorite) - Number(a.isFavorite))[0];
  if (favorite) {
    facts.push({
      label: 'Yılın favorisi',
      value: favorite.title,
      detail: [favorite.author, favorite.rating ? `${favorite.rating}/10` : ''].filter(Boolean).join(' · '),
    });
  }
  const author = mostCommon(books.map(b => b.author || ''));
  if (author && author.count >= 2) facts.push({ label: 'En çok okuduğum yazar', value: author.value, detail: `${author.count} kitap` });
  const genre = mostCommon(books.flatMap(b => [...new Set((b.category || '').split(',').map(s => s.trim()))]));
  if (genre && genre.count >= 2) facts.push({ label: 'En çok okuduğum tür', value: genre.value, detail: `${genre.count} kitap` });
  const month = mostCommon(books.map(b => MONTHS[new Date(b.endDate!).getMonth()]));
  if (month && month.count >= 2) facts.push({ label: 'En verimli ayım', value: month.value, detail: `${month.count} kitap bitti` });
  const thickest = [...books].sort((a, b) => (b.pageCount || 0) - (a.pageCount || 0))[0];
  if (thickest?.pageCount && books.length >= 2) facts.push({ label: 'En kalın kitap', value: thickest.title, detail: `${num(thickest.pageCount)} sayfa` });
  if (opts.yearlyGoal && books.length >= opts.yearlyGoal) facts.push({ label: 'Yıllık hedef', value: 'Tamamlandı', detail: `${books.length} / ${opts.yearlyGoal} kitap` });

  return { year, books, stats: stats.slice(0, 3), facts: facts.slice(0, 4), missingPages };
}
