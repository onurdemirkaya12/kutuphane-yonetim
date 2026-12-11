// Yedek alma / geri yükleme ve Goodreads'ten içe aktarma.
// Hepsi tarayıcıda çalışır; ek bir sunucu ya da ücretli servis gerekmez.

import { collection, doc, writeBatch, type DocumentReference } from 'firebase/firestore';
import { db } from './firebase';
import { Book, Note, Shelf, UserProfile, ActivityMonthDoc, Challenge } from '../types';
import { toLocalDateStr } from './utils';
import { MAX_DAILY_GOAL } from './habits';

const BACKUP_APP = 'kutuphane-yonetim';
const BACKUP_VERSION = 1;
const BATCH_LIMIT = 400; // Firestore tek seferde en çok 500 yazma kabul eder

const COVER_COLORS = ['bg-red-800', 'bg-blue-800', 'bg-emerald-800', 'bg-amber-800', 'bg-purple-800', 'bg-stone-800'];
const randomCoverColor = () => COVER_COLORS[Math.floor(Math.random() * COVER_COLORS.length)];

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  profile: UserProfile;
  books: Book[];
  notes: Note[];
  shelves: Shelf[];
  activity: Omit<ActivityMonthDoc, 'userId'>[];
  /** Eski yedeklerde yoktur */
  challenges?: Challenge[];
}

/** userId gibi hesaba bağlı alanları çıkarır; yedek başka bir hesaba da yüklenebilir */
function withoutUserId<T extends object>(item: T): T {
  const { userId, ...rest } = item as any;
  return rest as T;
}

export function buildBackup(data: {
  profile: UserProfile;
  books: Book[];
  notes: Note[];
  shelves: Shelf[];
  activityMonths: ActivityMonthDoc[];
  challenges: Challenge[];
}): BackupFile {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    profile: data.profile,
    books: data.books.map(withoutUserId),
    notes: data.notes.map(withoutUserId),
    shelves: data.shelves.map(withoutUserId),
    activity: data.activityMonths.map(m => withoutUserId(m)),
    challenges: data.challenges.map(withoutUserId),
  };
}

export function backupFileName() {
  return `kutuphanem_yedek_${toLocalDateStr()}.json`;
}

/** Yazmaları 400'lük gruplar halinde gönderir */
class BatchWriter {
  private batch = writeBatch(db);
  private count = 0;
  private pending: Promise<void>[] = [];

  set(ref: DocumentReference, data: object, merge = true) {
    this.batch.set(ref, data, { merge });
    if (++this.count >= BATCH_LIMIT) this.flush();
  }

  private flush() {
    if (this.count === 0) return;
    this.pending.push(this.batch.commit());
    this.batch = writeBatch(db);
    this.count = 0;
  }

  async commit() {
    this.flush();
    await Promise.all(this.pending);
  }
}

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Yedekteki bir kitabı kuralların kabul edeceği biçime getirir */
function sanitizeBook(raw: any): Omit<Book, 'id'> | null {
  const title = typeof raw?.title === 'string' ? raw.title.trim() : '';
  if (!title) return null;
  const book: any = {
    ...raw,
    title,
    author: typeof raw.author === 'string' ? raw.author : '',
    status: ['reading', 'completed', 'want-to-read'].includes(raw.status) ? raw.status : 'want-to-read',
    isFavorite: raw.isFavorite === true,
    quantity: Math.max(1, Math.round(Number(raw.quantity) || 1)),
  };
  delete book.id;
  delete book.userId;
  if (book.rating !== undefined) {
    if (isFiniteNumber(book.rating)) book.rating = Math.min(10, Math.max(0, book.rating));
    else delete book.rating;
  }
  if (book.itemType !== undefined && !['book', 'magazine', 'comic'].includes(book.itemType)) delete book.itemType;
  for (const key of ['readPages', 'pageCount', 'loanedAt', 'seriesIndex', 'addedAt', 'startDate', 'endDate']) {
    if (book[key] !== undefined && !isFiniteNumber(book[key])) delete book[key];
  }
  for (const key of ['loanedTo', 'series']) {
    if (book[key] !== undefined && typeof book[key] !== 'string') delete book[key];
  }
  if (book.owned !== undefined && typeof book.owned !== 'boolean') delete book.owned;
  return book;
}

export interface RestoreResult {
  books: number;
  notes: number;
  shelves: number;
  months: number;
}

/**
 * Yedeği hesaba yükler. Kayıtlar aynı kimlikleriyle yazılır: var olanlar yedekteki
 * haliyle güncellenir, eksikler eklenir. Yedekte olmayan kayıtlar SİLİNMEZ.
 */
export async function restoreBackup(file: unknown, uid: string, opts: { includeProfile: boolean; currentEmail?: string | null }): Promise<RestoreResult> {
  const data = file as Partial<BackupFile>;
  if (!data || data.app !== BACKUP_APP || !Array.isArray(data.books)) {
    throw new Error('Bu dosya bu uygulamanın yedeği değil.');
  }

  const writer = new BatchWriter();
  const result: RestoreResult = { books: 0, notes: 0, shelves: 0, months: 0 };

  for (const raw of data.books) {
    const book = sanitizeBook(raw);
    if (!book || typeof raw.id !== 'string' || !raw.id) continue;
    writer.set(doc(db, 'books', raw.id), { ...book, userId: uid });
    result.books++;
  }

  for (const raw of data.notes || []) {
    if (typeof raw?.id !== 'string' || typeof raw.content !== 'string') continue;
    const note: any = {
      content: raw.content,
      isFavoriteQuote: raw.isFavoriteQuote === true,
      createdAt: isFiniteNumber(raw.createdAt) ? raw.createdAt : Date.now(),
      userId: uid,
    };
    if (typeof raw.bookId === 'string') note.bookId = raw.bookId;
    if (isFiniteNumber(raw.pageNumber)) note.pageNumber = raw.pageNumber;
    if (raw.kind === 'quote' || raw.kind === 'thought') note.kind = raw.kind;
    writer.set(doc(db, 'notes', raw.id), note);
    result.notes++;
  }

  for (const raw of data.shelves || []) {
    if (typeof raw?.id !== 'string' || typeof raw.name !== 'string' || !raw.name.trim()) continue;
    writer.set(doc(db, 'shelves', raw.id), {
      userId: uid,
      name: raw.name.trim().slice(0, 100),
      color: typeof raw.color === 'string' ? raw.color : 'bg-stone-500',
      bookIds: Array.isArray(raw.bookIds) ? raw.bookIds.filter((x: unknown) => typeof x === 'string') : [],
      createdAt: isFiniteNumber(raw.createdAt) ? raw.createdAt : Date.now(),
    });
    result.shelves++;
  }

  for (const raw of data.activity || []) {
    if (typeof raw?.month !== 'string' || !/^\d{4}-\d{2}$/.test(raw.month)) continue;
    writer.set(doc(db, 'activity', `${uid}_${raw.month}`), {
      userId: uid,
      month: raw.month,
      ...(raw.days && typeof raw.days === 'object' ? { days: raw.days } : {}),
      ...(Array.isArray(raw.sessions) ? { sessions: raw.sessions } : {}),
    });
    result.months++;
  }

  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const KINDS = ['pages', 'books', 'days', 'minutes', 'category', 'longBook'];
  const isCount = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 100000;
  for (const raw of data.challenges || []) {
    if (typeof raw?.id !== 'string' || !KINDS.includes(raw.kind) || !isCount(raw.target)) continue;
    if (typeof raw.start !== 'string' || !DAY.test(raw.start) || typeof raw.end !== 'string' || !DAY.test(raw.end)) continue;
    writer.set(doc(db, 'challenges', raw.id), {
      userId: uid,
      kind: raw.kind,
      target: raw.target,
      start: raw.start,
      end: raw.end,
      createdAt: isFiniteNumber(raw.createdAt) ? raw.createdAt : Date.now(),
      ...(typeof raw.category === 'string' ? { category: raw.category.slice(0, 100) } : {}),
      ...(isCount(raw.minPages) ? { minPages: raw.minPages } : {}),
    });
  }

  if (opts.includeProfile && data.profile && opts.currentEmail) {
    const p = data.profile;
    writer.set(doc(db, 'users', uid), {
      email: opts.currentEmail,
      lastLogin: new Date().toISOString(),
      profile: {
        name: typeof p.name === 'string' ? p.name.slice(0, 100) : 'Kitap Kurdu',
        yearlyGoal: Math.max(1, Number(p.yearlyGoal) || 50),
        joinDate: isFiniteNumber(p.joinDate) ? p.joinDate : Date.now(),
        ...(typeof p.avatarUrl === 'string' && p.avatarUrl ? { avatarUrl: p.avatarUrl } : {}),
        // Eski yedeklerde günlük hedef yoktur; o zaman hesaptaki hedef korunur
        ...(isFiniteNumber(p.dailyGoal) ? { dailyGoal: Math.min(MAX_DAILY_GOAL, Math.max(1, Math.round(p.dailyGoal))) } : {}),
        ...(p.dailyGoalType === 'pages' || p.dailyGoalType === 'minutes' ? { dailyGoalType: p.dailyGoalType } : {}),
      },
    });
  }

  await writer.commit();
  return result;
}

// ---------------- Goodreads ----------------

/** Tırnaklı alanları, alan içindeki virgül ve satır sonlarını destekleyen CSV okuyucu */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const s = text.replace(/^﻿/, '');

  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field); field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(f => f !== '')) rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  row.push(field);
  if (row.some(f => f !== '')) rows.push(row);
  return rows;
}

/** "Yüzüklerin Efendisi (Yüzüklerin Efendisi, #1)" → başlık + seri + sıra */
export function splitSeriesFromTitle(title: string): { title: string; series?: string; seriesIndex?: number } {
  const m = title.match(/^(.*\S)\s*\(([^()]+?),?\s*#(\d+(?:\.\d+)?)\)\s*$/);
  if (!m) return { title: title.trim() };
  return { title: m[1].trim(), series: m[2].trim(), seriesIndex: Number(m[3]) };
}

const parseGoodreadsDate = (value?: string) => {
  if (!value) return undefined;
  const m = value.trim().match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!m) return undefined;
  const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getTime();
  return Number.isFinite(t) ? t : undefined;
};

/** Goodreads ISBN alanları ="9780140449136" biçimindedir */
const cleanGoodreadsIsbn = (value?: string) => (value || '').replace(/[="\s-]/g, '');

export interface GoodreadsImportResult {
  added: number;
  skipped: number;
  total: number;
}

export async function importGoodreadsCsv(
  text: string,
  uid: string,
  opts: {
    toReadAsWishlist: boolean;
    isDuplicate: (q: { isbn?: string; title: string; author: string }) => boolean;
  }
): Promise<GoodreadsImportResult> {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('Dosyada kitap bulunamadı.');

  const header = rows[0].map(h => h.trim());
  const col = (name: string) => header.indexOf(name);
  const iTitle = col('Title');
  const iAuthor = col('Author');
  if (iTitle < 0 || iAuthor < 0) {
    throw new Error('Bu bir Goodreads dışa aktarma dosyası gibi görünmüyor ("Title" ve "Author" sütunları yok).');
  }
  const iIsbn = col('ISBN'), iIsbn13 = col('ISBN13'), iRating = col('My Rating'), iPages = col('Number of Pages');
  const iShelf = col('Exclusive Shelf'), iDateRead = col('Date Read'), iDateAdded = col('Date Added');

  const writer = new BatchWriter();
  const seen = new Set<string>();
  let added = 0, skipped = 0;

  for (const r of rows.slice(1)) {
    const get = (i: number) => (i >= 0 ? (r[i] || '').trim() : '');
    const rawTitle = get(iTitle);
    if (!rawTitle) continue;
    const { title, series, seriesIndex } = splitSeriesFromTitle(rawTitle);
    const author = get(iAuthor);
    const isbn = cleanGoodreadsIsbn(get(iIsbn13)) || cleanGoodreadsIsbn(get(iIsbn));

    const key = isbn || `${title.toLocaleLowerCase('tr-TR')}|${author.toLocaleLowerCase('tr-TR')}`;
    if (seen.has(key) || opts.isDuplicate({ isbn, title, author })) {
      skipped++;
      continue;
    }
    seen.add(key);

    const shelf = get(iShelf);
    const status: Book['status'] = shelf === 'read' ? 'completed' : shelf === 'currently-reading' ? 'reading' : 'want-to-read';
    const rating = Number(get(iRating));
    const pages = Number(get(iPages));
    const addedAt = parseGoodreadsDate(get(iDateAdded)) || Date.now();
    const endDate = status === 'completed' ? parseGoodreadsDate(get(iDateRead)) : undefined;

    const book: Omit<Book, 'id'> & { userId: string } = {
      userId: uid,
      title,
      author,
      status,
      isFavorite: false,
      coverColor: randomCoverColor(),
      quantity: 1,
      readPages: 0,
      addedAt,
      itemType: 'book',
      ...(isbn ? { isbn } : {}),
      ...(pages > 0 ? { pageCount: pages } : {}),
      ...(rating > 0 ? { rating: Math.min(10, rating * 2) } : {}), // Goodreads 5 üzerinden, uygulama 10 üzerinden
      ...(endDate ? { endDate } : {}),
      ...(series ? { series, seriesIndex } : {}),
      ...(shelf === 'to-read' && opts.toReadAsWishlist ? { owned: false } : {}),
    };
    writer.set(doc(collection(db, 'books')), book, false);
    added++;
  }

  await writer.commit();
  return { added, skipped, total: added + skipped };
}
