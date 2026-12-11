export type BookStatus = 'reading' | 'completed' | 'want-to-read';

export interface Book {
  id: string;
  title: string;
  author: string;
  status: BookStatus;
  isFavorite: boolean;
  coverColor?: string; // We'll keep this as fallback if no image is found
  coverImageUrl?: string;
  isbn?: string;
  pageCount?: number;
  readPages?: number; // For the progress bar of currently reading books
  description?: string;
  category?: string;
  addedAt?: number;
  startDate?: number;
  endDate?: number;
  rating?: number; // 1-10
  emotion?: string; // Emotion tag (e.g., "Sarsıcı", "İlham Verici")
  quantity?: number; // Aynı kitaptan kaç adet olduğunu tutmak için
  itemType?: 'book' | 'magazine' | 'comic'; // Kayıt tipi (eski kayıtlar undefined kalabilir, book sayılacak)
  owned?: boolean; // false = istek listesi (henüz alınmadı). Eski kayıtlarda yok = sahip olunan kitap
  loanedTo?: string; // Ödünç verildiği kişi
  loanedAt?: number; // Ödünç verildiği tarih (ms)
  series?: string; // Seri adı, ör. "Yüzüklerin Efendisi"
  seriesIndex?: number; // Serideki sırası, ör. 2
}

/** Kitap sahip olunanlar arasında mı (istek listesinde değil mi) */
export const isOwned = (book: Pick<Book, 'owned'>) => book.owned !== false;

/** Alıntı: kitaptan aynen alınan söz. Düşünce: okurun kendi notu. Eski notlarda yok. */
export type NoteKind = 'quote' | 'thought';

export interface Note {
  id: string;
  content: string;
  isFavoriteQuote: boolean;
  createdAt: number;
  bookId?: string; // Kitapsız notlarda yok
  pageNumber?: number;
  kind?: NoteKind;
}

/** null verilen alan nottan silinir (ör. kitaptan ayırmak) */
export interface NoteUpdate {
  content?: string;
  kind?: NoteKind;
  bookId?: string | null;
  pageNumber?: number | null;
}

export interface ReadingStat {
  month: string;
  pagesRead: number;
}

export interface UserProfile {
  name: string;
  avatarUrl?: string;
  yearlyGoal: number;
  joinDate: number;
  dailyGoal: number; // Günlük okuma hedefi (sayfa ya da dakika)
  dailyGoalType: 'pages' | 'minutes';
}

export interface Shelf {
  id: string;
  name: string;
  color: string;
  bookIds: string[];
  createdAt: number;
}

export interface ActivityLog {
  id: string;
  date: string; // YYYY-MM-DD format
  type: 'read' | 'note' | 'focus';
  count: number;
}

export interface ReadingSession {
  id: string;
  date: string; // YYYY-MM-DD format
  startTime: number; // timestamp in ms
  endTime: number; // timestamp in ms
  durationMinutes: number;
  bookId?: string;
}

/** Bir günün sayaçları: okunan sayfa (read), odak dakikası (focus), kitap başına sayfa (books) */
export interface ActivityDay extends Partial<Record<ActivityLog['type'], number>> {
  books?: Record<string, number>;
}

/** Firestore'da kullanıcı başına ay belgesi: activity/{uid}_{YYYY-MM} */
export interface ActivityMonthDoc {
  userId: string;
  month: string; // YYYY-MM
  days?: Record<string, ActivityDay>;
  sessions?: ReadingSession[];
}
