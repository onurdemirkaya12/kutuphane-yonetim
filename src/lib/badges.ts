// Profil rozetleri. Yalnızca hesap yapar; hepsi mevcut kayıtlardan çıkarılır.
import { Award, BookOpen, Bookmark, CalendarCheck, Compass, Flag, Flame, Heart, Library, Mountain, Quote, Target, Trophy, type LucideIcon } from 'lucide-react';
import type { Book } from '../types';
import { normalizeTr } from './utils';

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: LucideIcon;
  color: string;
  current: number;
  target: number;
  unlocked: boolean;
}

export interface BadgeInput {
  books: Book[];
  totalPagesRead: number;
  completedThisYear: number;
  yearlyGoal: number;
  longestStreak: number;
  noteCount: number;
  challengesDone: number;
}

const distinctCategories = (books: Book[]) => {
  const set = new Set<string>();
  books.forEach(b => (b.category || '').split(',').forEach(c => { const k = normalizeTr(c); if (k) set.add(k); }));
  return set.size;
};

const mostBooksBySameAuthor = (books: Book[]) => {
  const counts = new Map<string, number>();
  books.forEach(b => { const k = normalizeTr(b.author || ''); if (k) counts.set(k, (counts.get(k) || 0) + 1); });
  return Math.max(0, ...counts.values());
};

export function computeBadges(input: BadgeInput): Badge[] {
  const completed = input.books.filter(b => b.status === 'completed');
  const longest = Math.max(0, ...completed.map(b => b.pageCount || 0));

  const defs: Omit<Badge, 'unlocked'>[] = [
    { id: 'first_book', name: 'İlk Adım', description: 'İlk kitabını bitir.', icon: BookOpen, color: 'bg-emerald-500', current: completed.length, target: 1 },
    { id: 'five_books', name: 'Okuma Kurdu', description: '5 kitap bitir.', icon: Award, color: 'bg-blue-500', current: completed.length, target: 5 },
    { id: 'fifty_books', name: 'Kütüphane Faresi', description: '50 kitap bitir.', icon: Library, color: 'bg-sky-600', current: completed.length, target: 50 },
    { id: 'goal_achiever', name: 'Hedef Avcısı', description: 'Yıllık okuma hedefine ulaş.', icon: Target, color: 'bg-amber-500', current: input.completedThisYear, target: input.yearlyGoal },
    { id: 'page_turner', name: 'Sayfa Canavarı', description: 'Toplam 1.000 sayfa oku.', icon: Bookmark, color: 'bg-purple-500', current: input.totalPagesRead, target: 1000 },
    { id: 'page_master', name: 'Sayfa Ustası', description: 'Toplam 10.000 sayfa oku.', icon: Mountain, color: 'bg-violet-600', current: input.totalPagesRead, target: 10000 },
    { id: 'streak_7', name: 'Kararlı Okur', description: '7 günlük okuma serisi yap.', icon: Flame, color: 'bg-orange-500', current: input.longestStreak, target: 7 },
    { id: 'streak_30', name: 'Alışkanlık Ustası', description: '30 günlük okuma serisi yap.', icon: CalendarCheck, color: 'bg-red-500', current: input.longestStreak, target: 30 },
    { id: 'marathon', name: 'Maratoncu', description: '500 sayfadan uzun bir kitap bitir.', icon: Flag, color: 'bg-teal-500', current: longest >= 500 ? 1 : 0, target: 1 },
    { id: 'explorer', name: 'Kaşif', description: '5 farklı kategoriden kitap bitir.', icon: Compass, color: 'bg-cyan-600', current: distinctCategories(completed), target: 5 },
    { id: 'loyal', name: 'Sadık Okur', description: 'Aynı yazardan 3 kitap bitir.', icon: Heart, color: 'bg-pink-500', current: mostBooksBySameAuthor(completed), target: 3 },
    { id: 'quote_hunter', name: 'Alıntı Avcısı', description: '25 not ya da alıntı kaydet.', icon: Quote, color: 'bg-lime-600', current: input.noteCount, target: 25 },
    { id: 'challenger', name: 'Meydan Okuyucu', description: 'Bir meydan okumayı tamamla.', icon: Trophy, color: 'bg-yellow-500', current: input.challengesDone, target: 1 },
    { id: 'champion', name: 'Şampiyon', description: '5 meydan okumayı tamamla.', icon: Trophy, color: 'bg-yellow-600', current: input.challengesDone, target: 5 },
  ];

  return defs.map(d => ({ ...d, current: Math.min(d.current, d.target), unlocked: d.current >= d.target }));
}
