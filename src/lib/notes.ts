// Notlarla ilgili ortak hesaplar: tür, günün alıntısı, sıralama ve kitaba göre gruplama.
import type { Book, Note, NoteKind } from '../types';
import { toLocalDateStr } from './utils';

export const NOTE_KIND_LABEL: Record<NoteKind, string> = { quote: 'Alıntı', thought: 'Düşünce' };

/** Son seçilen tür hatırlanır: alıntı yazan çoğunlukla alıntı yazmaya devam eder */
const LAST_KIND_KEY = 'lastNoteKind';
export function lastNoteKind(): NoteKind {
  try { return localStorage.getItem(LAST_KIND_KEY) === 'thought' ? 'thought' : 'quote'; } catch { return 'quote'; }
}
export function rememberNoteKind(kind: NoteKind) {
  try { localStorage.setItem(LAST_KIND_KEY, kind); } catch { /* gizli sekme vb. */ }
}

/** Görselde ve ekranda tırnak içinde gösterilsin mi (türü seçilmemiş eski notlar da alıntı sayılır) */
export const looksLikeQuote = (note: Note) => note.kind !== 'thought';

/** Kısa ve sabit bir sayı üretir; aynı gün aynı not hep aynı sırada çıkar */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Günün alıntısının seçileceği notlar: önce yıldızlı alıntılar, yoksa alıntı olarak
 * işaretlenenler, o da yoksa türü seçilmemiş uzunca notlar. Düşünceler hiç seçilmez.
 */
export function quotePool(notes: Note[]): Note[] {
  const candidates = notes.filter(n => n.kind !== 'thought' && (n.content || '').trim());
  const favorites = candidates.filter(n => n.isFavoriteQuote);
  if (favorites.length) return favorites;
  const quotes = candidates.filter(n => n.kind === 'quote');
  if (quotes.length) return quotes;
  return candidates.filter(n => n.content.trim().length >= 20);
}

/**
 * Her gün için sabit bir alıntı. Notlar gün ve kimliklerine göre sıraya dizilir;
 * yeni bir not eklemek ya da yıldızlamak seçili alıntıyı çoğunlukla değiştirmez.
 * shift, "başka bir alıntı göster" ile sıradakine geçer.
 */
export function pickDailyQuote(notes: Note[], shift = 0, day = toLocalDateStr()): Note | null {
  const pool = quotePool(notes);
  if (!pool.length) return null;
  const order = [...pool].sort((a, b) => hash(day + a.id) - hash(day + b.id) || a.id.localeCompare(b.id));
  return order[shift % order.length];
}

export type NoteSort = 'newest' | 'oldest' | 'book';

const byNewest = (a: Note, b: Note) => (b.createdAt || 0) - (a.createdAt || 0);
/** Kitap içinde: sayfası olanlar sayfa sırasıyla, olmayanlar sonda eklenme sırasıyla */
export const byPage = (a: Note, b: Note) =>
  (a.pageNumber ?? Infinity) - (b.pageNumber ?? Infinity) || (a.createdAt || 0) - (b.createdAt || 0);

export function sortNotes(notes: Note[], sort: Exclude<NoteSort, 'book'>): Note[] {
  const sorted = [...notes].sort(byNewest);
  return sort === 'oldest' ? sorted.reverse() : sorted;
}

export interface NoteGroup {
  key: string;
  title: string;
  subtitle?: string;
  book?: Book;
  notes: Note[];
}

export const NO_BOOK = 'none';
export const DELETED_BOOK = 'deleted';

/** Notun kitap durumuna göre anahtarı: kitap kimliği, kitapsız ya da kitabı silinmiş */
export function noteBookKey(note: Note, bookById: Map<string, Book>): string {
  if (!note.bookId) return NO_BOOK;
  return bookById.has(note.bookId) ? note.bookId : DELETED_BOOK;
}

/** Kitap adına göre gruplar; kitapsız ve kitabı silinmiş notlar en sonda */
export function groupNotesByBook(notes: Note[], bookById: Map<string, Book>): NoteGroup[] {
  const groups = new Map<string, Note[]>();
  for (const note of notes) {
    const key = noteBookKey(note, bookById);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(note);
  }
  const result: NoteGroup[] = [];
  for (const [key, list] of groups) {
    list.sort(byPage);
    if (key === NO_BOOK) result.push({ key, title: 'Kitapsız notlar', notes: list });
    else if (key === DELETED_BOOK) result.push({ key, title: 'Kitabı silinmiş notlar', subtitle: 'Düzenle ile başka bir kitaba bağlayabilirsin', notes: list });
    else {
      const book = bookById.get(key)!;
      result.push({ key, title: book.title, subtitle: book.author, book, notes: list });
    }
  }
  const rank = (g: NoteGroup) => (g.key === NO_BOOK ? 1 : g.key === DELETED_BOOK ? 2 : 0);
  return result.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, 'tr'));
}

/** Uzun notlar kartta kısaltılır */
export const isLongNote = (content: string) => content.length > 420 || content.split('\n').length > 8;

// ---- Etiketler ----
// Etiketler notun içine "#felsefe" gibi yazılır; ayrı bir alan tutulmaz, eski notlar ve yedekler etkilenmez.
const TAG_BODY = '[\\p{L}\\p{N}_-]{1,40}';
const TAG_RE = new RegExp(`(?:^|\\s)#(${TAG_BODY})`, 'gu');
const TRAILING_TAGS_RE = new RegExp(`(?:(?:^|\\s+)#${TAG_BODY})+\\s*$`, 'u');

export const tagKey = (tag: string) => tag.replace(/^#/, '').toLocaleLowerCase('tr');

/** Notun etiketleri (küçük harfle, tekrarsız) */
export function extractTags(content: string): string[] {
  const out: string[] = [];
  for (const m of content.matchAll(TAG_RE)) {
    const t = tagKey(m[1]);
    if (!out.includes(t)) out.push(t);
  }
  return out;
}

/** Sondaki etiket satırı kartta ayrıca gösterildiği için metinden çıkarılır (yalnızca etiketten oluşan not bozulmaz) */
export function stripTrailingTags(content: string): string {
  const body = content.replace(TRAILING_TAGS_RE, '').trimEnd();
  return body || content;
}

/** Notun sonuna etiket ekler; zaten varsa olduğu gibi bırakır */
export function appendTag(content: string, tag: string): string {
  const key = tagKey(tag);
  if (!key || extractTags(content).includes(key)) return content;
  const trimmed = content.trimEnd();
  if (!trimmed) return `#${key} `;
  return `${trimmed}${TRAILING_TAGS_RE.test(trimmed) ? ' ' : '\n'}#${key} `;
}

/** Kullanılan etiketler, en çok kullanılandan */
export function tagCounts(notes: Note[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  notes.forEach(n => extractTags(n.content).forEach(t => counts.set(t, (counts.get(t) || 0) + 1)));
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'tr'));
}
