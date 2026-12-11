import React, { useState } from 'react';
import { BookOpen, Bookmark, Edit2, Lightbulb, Quote, Save, Share2, Star, Trash2, X } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { Book, Note, NoteKind } from '../types';
import { cn } from '../lib/utils';
import { extractTags, isLongNote, NOTE_KIND_LABEL, stripTrailingTags } from '../lib/notes';
import { BookSelect, NoteKindToggle, parsePage } from './NoteParts';

interface Props {
  note: Note;
  /** Notun kitabı; kitapsız ya da kitabı silinmişse yok */
  book?: Book;
  /** Kitap adı kartta gösterilsin mi (kitaba göre gruplu görünümde ve kitap sayfasında gerekmez) */
  showBook?: boolean;
  compact?: boolean;
  onShare: (note: Note) => void;
  onDelete: (note: Note) => void;
  /** Etikete tıklanınca (Notlarım'da o etikete göre süzer) */
  onTagClick?: (tag: string) => void;
  activeTag?: string;
}

const inputClass = 'w-full bg-stone-50 dark:bg-stone-800/50 border border-stone-200 dark:border-stone-700 rounded-xl px-3 py-2 text-sm text-stone-700 dark:text-stone-200 focus:ring-2 focus:ring-amber-500 outline-none';

export function NoteCard({ note, book, showBook = true, compact = false, onShare, onDelete, onTagClick, activeTag }: Props) {
  const { books, updateNote, toggleFavoriteNote } = useAppContext();
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [content, setContent] = useState('');
  const [kind, setKind] = useState<NoteKind | undefined>(undefined);
  const [bookId, setBookId] = useState('');
  const [page, setPage] = useState('');

  const bookDeleted = !!note.bookId && !book;
  const long = isLongNote(note.content);
  const body = stripTrailingTags(note.content);
  const tags = extractTags(note.content);
  const pageInvalid = page.trim() !== '' && parsePage(page) === undefined;

  const startEdit = () => {
    setContent(note.content);
    setKind(note.kind); // eski notlarda tür seçilmemiş kalabilir
    setBookId(note.bookId ?? '');
    setPage(note.pageNumber ? String(note.pageNumber) : '');
    setEditing(true);
  };

  const save = () => {
    if (!content.trim() || pageInvalid) return;
    const nextPage = parsePage(page);
    updateNote(note.id, {
      content: content.trim(),
      kind,
      bookId: bookId || null,
      pageNumber: nextPage ?? null,
    });
    setEditing(false);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); setEditing(false); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save();
  };

  const date = note.createdAt && !isNaN(new Date(note.createdAt).getTime())
    ? new Date(note.createdAt).toLocaleDateString('tr-TR') : '';

  // Fareyle kullanılan ekranlarda düğmeler kartın üstüne gelince görünür; dokunmatikte hep görünür
  const hoverOnly = 'pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100 transition-opacity';
  const iconButton = 'p-2 rounded-full text-stone-400 hover:bg-stone-100 dark:hover:bg-white/5 transition-colors';

  return (
    <article className={cn('glass-panel group relative overflow-hidden', compact ? 'p-4 rounded-xl' : 'p-5 sm:p-6 rounded-2xl')}>
      {book && <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${book.coverColor || 'bg-stone-300 dark:bg-stone-600'}`} />}
      <div className={book ? 'pl-2' : ''}>
        {editing ? (
          <div className="space-y-3" onKeyDown={onKeyDown}>
            <NoteKindToggle value={kind} onChange={setKind} />
            <textarea
              aria-label="Not"
              value={content}
              onChange={e => setContent(e.target.value)}
              rows={Math.min(12, Math.max(4, content.split('\n').length + 1))}
              className={cn(inputClass, 'resize-y text-base')}
              autoFocus
            />
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <BookSelect books={books} value={bookId} onChange={setBookId} className={inputClass} />
              <input
                aria-label="Sayfa"
                inputMode="numeric"
                placeholder="Sayfa"
                value={page}
                onChange={e => setPage(e.target.value.replace(/[^\d]/g, ''))}
                className={cn(inputClass, 'w-24')}
              />
            </div>
            <div className="flex gap-2">
              <button onClick={save} disabled={!content.trim() || pageInvalid} className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white px-4 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1">
                <Save size={14} /> Kaydet
              </button>
              <button onClick={() => setEditing(false)} className="bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-300 dark:hover:bg-stone-600 px-4 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1">
                <X size={14} /> İptal
              </button>
            </div>
          </div>
        ) : (
          <>
            {note.kind && (
              <span className={cn(
                'inline-flex items-center gap-1 mb-2 text-[11px] font-semibold uppercase tracking-wider',
                note.kind === 'quote' ? 'text-amber-600 dark:text-amber-400' : 'text-sky-600 dark:text-sky-400'
              )}>
                {note.kind === 'quote' ? <Quote size={12} /> : <Lightbulb size={12} />}
                {NOTE_KIND_LABEL[note.kind]}
              </span>
            )}
            <p className={cn(
              'text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-wrap break-words',
              note.kind === 'quote' ? 'font-serif italic text-lg' : note.kind === 'thought' ? 'text-base' : 'text-lg',
              compact && 'text-base',
              long && !expanded && 'line-clamp-8'
            )}>
              {note.kind === 'quote' ? `“${body}”` : body}
            </p>
            {long && (
              <button onClick={() => setExpanded(v => !v)} className="mt-1 text-sm font-medium text-amber-600 dark:text-amber-400 hover:underline">
                {expanded ? 'Daha az göster' : 'Devamını göster'}
              </button>
            )}

            {tags.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {tags.map(t => onTagClick ? (
                  <button
                    key={t}
                    onClick={() => onTagClick(t)}
                    aria-pressed={activeTag === t}
                    title={activeTag === t ? 'Etiket süzgecini kaldır' : 'Bu etiketteki notları göster'}
                    className={cn('px-2 py-0.5 rounded-full text-xs font-medium transition-colors', activeTag === t ? 'bg-violet-600 text-white' : 'bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/20')}
                  >#{t}</button>
                ) : (
                  <span key={t} className="px-2 py-0.5 rounded-full text-xs font-medium bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300">#{t}</span>
                ))}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-stone-400 dark:text-stone-500">
              {date && <span>{date}</span>}
              {note.pageNumber && (
                <span className="flex items-center gap-1 text-amber-600/80 dark:text-amber-400/80">
                  <Bookmark size={13} /> Sayfa {note.pageNumber}
                </span>
              )}
              {showBook && book && (
                <span className="flex items-center gap-1 text-blue-500/80 dark:text-blue-400/80 min-w-0">
                  <BookOpen size={13} className="shrink-0" /> <span className="truncate">{book.title}</span>
                </span>
              )}
              {showBook && bookDeleted && (
                <span className="text-stone-400 dark:text-stone-500 italic">Kitabı silinmiş</span>
              )}
            </div>

            <div className="mt-2 -ml-2 flex items-center gap-0.5">
              <button
                onClick={() => toggleFavoriteNote(note.id)}
                aria-pressed={note.isFavoriteQuote}
                title={note.isFavoriteQuote ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                aria-label={note.isFavoriteQuote ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                className={cn(iconButton, note.isFavoriteQuote ? 'text-amber-500' : cn('hover:text-amber-500', hoverOnly))}
              >
                <Star size={17} className={note.isFavoriteQuote ? 'fill-current' : ''} />
              </button>
              <button onClick={startEdit} title="Düzenle" aria-label="Düzenle" className={cn(iconButton, 'hover:text-blue-500', hoverOnly)}>
                <Edit2 size={17} />
              </button>
              <button onClick={() => onShare(note)} title="Görsel olarak paylaş" aria-label="Görsel olarak paylaş" className={cn(iconButton, 'hover:text-emerald-500', hoverOnly)}>
                <Share2 size={17} />
              </button>
              <button onClick={() => onDelete(note)} title="Sil" aria-label="Sil" className={cn(iconButton, 'hover:text-red-500', hoverOnly)}>
                <Trash2 size={17} />
              </button>
            </div>
          </>
        )}
      </div>
    </article>
  );
}
