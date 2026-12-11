import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import { PenLine, Star, Send, Search, Download, Shuffle, Check, Hash, X } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { Book, Note, NoteKind } from '../types';
import { normalizeTr, downloadBlob, toLocalDateStr, cn } from '../lib/utils';
import {
  DELETED_BOOK, NO_BOOK, NOTE_KIND_LABEL, NoteSort, groupNotesByBook, lastNoteKind,
  noteBookKey, pickDailyQuote, quotePool, rememberNoteKind, sortNotes, appendTag, extractTags, tagCounts,
} from '../lib/notes';
import { BookSelect, NoteKindToggle, parsePage } from '../components/NoteParts';
import { NoteCard } from '../components/NoteCard';
import { QuoteShareModal } from '../components/QuoteShareModal';
import { useNoteDeleteWithUndo } from '../components/NoteUndo';

type KindFilter = 'all' | NoteKind;

const fieldClass = 'w-full bg-stone-100 dark:bg-stone-800 border-none rounded-xl px-4 py-3 text-stone-700 dark:text-stone-200 focus:ring-2 focus:ring-amber-500 outline-none transition-all';
const toolClass = 'px-3 py-2.5 bg-white dark:bg-[#1A1E29] border border-stone-200 dark:border-white/10 rounded-xl text-sm text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer';

export function Notes() {
  const { notes, books, addNote } = useAppContext();
  const { remove, toast } = useNoteDeleteWithUndo();

  // Not ekleme formu. Kullanıcı kitap seçimine dokunana kadar okunan kitap önerilir;
  // "Kitapsız not" seçilince bu seçim korunur.
  const [chosenBookId, setChosenBookId] = useState<string | null>(null);
  const [pageNumber, setPageNumber] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [kind, setKind] = useState<NoteKind>(lastNoteKind);
  const [justSaved, setJustSaved] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterBookId, setFilterBookId] = useState('all');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [filterFavorites, setFilterFavorites] = useState(false);
  const [tagFilter, setTagFilter] = useState('');
  const [showAllTags, setShowAllTags] = useState(false);
  const [sort, setSort] = useState<NoteSort>('newest');

  const [quoteShift, setQuoteShift] = useState(0);
  const [sharing, setSharing] = useState<Note | null>(null);

  const bookById = useMemo(() => new Map<string, Book>(books.map(b => [b.id, b])), [books]);
  const readingBook = books.find(b => b.status === 'reading');
  const selectedBookId = chosenBookId ?? readingBook?.id ?? '';
  const selectedBook = bookById.get(selectedBookId);

  const dailyQuote = useMemo(() => pickDailyQuote(notes, quoteShift), [notes, quoteShift]);
  const poolSize = useMemo(() => quotePool(notes).length, [notes]);
  const dailyQuoteBook = dailyQuote?.bookId ? bookById.get(dailyQuote.bookId) : undefined;

  const filteredNotes = useMemo(() => {
    const query = normalizeTr(searchQuery);
    return notes.filter(note => {
      const book = note.bookId ? bookById.get(note.bookId) : undefined;
      const matchesSearch = !query ||
        normalizeTr(note.content).includes(query) ||
        normalizeTr(book?.title).includes(query) ||
        normalizeTr(book?.author).includes(query);
      const matchesBook = filterBookId === 'all' || noteBookKey(note, bookById) === filterBookId;
      const matchesKind = kindFilter === 'all' || note.kind === kindFilter;
      const matchesTag = !tagFilter || extractTags(note.content).includes(tagFilter);
      return matchesSearch && matchesBook && matchesKind && matchesTag && (!filterFavorites || note.isFavoriteQuote);
    });
  }, [notes, bookById, searchQuery, filterBookId, kindFilter, filterFavorites, tagFilter]);

  const allTags = useMemo(() => tagCounts(notes), [notes]);
  const TAG_LIMIT = 12;
  const visibleTags = showAllTags ? allTags : allTags.slice(0, TAG_LIMIT);
  const toggleTag = (tag: string) => setTagFilter(t => (t === tag ? '' : tag));

  // Kitap filtresinde yalnızca notu olan kitaplar; kitapsız ve kitabı silinmiş notlar varsa onlar da
  const filterOptions = useMemo(() => {
    const keys = new Set(notes.map(n => noteBookKey(n, bookById)));
    const withNotes = books
      .filter(b => keys.has(b.id))
      .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'tr'));
    return { withNotes, hasNoBook: keys.has(NO_BOOK), hasDeleted: keys.has(DELETED_BOOK) };
  }, [notes, books, bookById]);

  const groups = useMemo(
    () => (sort === 'book' ? groupNotesByBook(filteredNotes, bookById) : null),
    [sort, filteredNotes, bookById]
  );
  const flatNotes = useMemo(
    () => (sort === 'book' ? [] : sortNotes(filteredNotes, sort)),
    [sort, filteredNotes]
  );

  const filtersActive = !!searchQuery.trim() || filterBookId !== 'all' || kindFilter !== 'all' || filterFavorites || !!tagFilter;
  const clearFilters = () => { setSearchQuery(''); setFilterBookId('all'); setKindFilter('all'); setFilterFavorites(false); setTagFilter(''); };

  const exportNotes = () => {
    const list = groups ? groups.flatMap(g => g.notes) : flatNotes;
    const textContent = list.map(note => {
      const book = note.bookId ? bookById.get(note.bookId) : undefined;
      const bookInfo = book
        ? `Kitap: ${book.title}${book.author ? ` (${book.author})` : ''}`
        : note.bookId ? 'Kitabı silinmiş' : 'Kitapsız';
      const pageInfo = note.pageNumber ? ` - Sayfa: ${note.pageNumber}` : '';
      const kindInfo = note.kind ? `${NOTE_KIND_LABEL[note.kind]} · ` : '';
      const dateInfo = `${kindInfo}Tarih: ${note.createdAt && !isNaN(new Date(note.createdAt).getTime()) ? new Date(note.createdAt).toLocaleDateString('tr-TR') : 'Bilinmiyor'}`;
      return `----------------------------------------\n${bookInfo}${pageInfo}\n${dateInfo}\n\n${note.content}\n`;
    }).join('\n');
    const blob = new Blob(['﻿' + textContent], { type: 'text/plain;charset=utf-8;' });
    downloadBlob(blob, `kutuphanem_notlar_${toLocalDateStr()}.txt`);
  };

  const pageInvalid = pageNumber.trim() !== '' && parsePage(pageNumber) === undefined;

  const handleAddNote = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!noteContent.trim() || pageInvalid) return;
    addNote(noteContent.trim(), selectedBookId || undefined, parsePage(pageNumber), kind);
    rememberNoteKind(kind);
    setNoteContent('');
    setPageNumber('');
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2000);
  };

  const renderCard = (note: Note, showBook = true) => (
    <React.Fragment key={note.id}>
    <NoteCard
      note={note}
      book={note.bookId ? bookById.get(note.bookId) : undefined}
      showBook={showBook}
      onShare={setSharing}
      onDelete={remove}
      onTagClick={toggleTag}
      activeTag={tagFilter}
    />
    </React.Fragment>
  );

  return (
    <div className="p-4 sm:p-8 max-w-4xl mx-auto min-h-full space-y-8 pb-28">
      <div>
        <h1 className="text-3xl font-serif font-semibold text-stone-900 dark:text-stone-100 mb-2">Notlarım</h1>
        <p className="text-stone-500 dark:text-stone-400">Kitaplardan aldığın alıntılar ve kendi düşüncelerin.</p>
      </div>

      {dailyQuote && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 sm:p-8 rounded-3xl relative overflow-hidden bg-gradient-to-br from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/20"
        >
          <div className="relative z-10 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-amber-600 dark:text-amber-500 uppercase tracking-widest flex items-center gap-2">
                <Star size={14} className="fill-current" /> Günün Alıntısı
              </h2>
              {poolSize > 1 && (
                <button onClick={() => setQuoteShift(n => n + 1)} className="p-1.5 rounded-lg text-amber-700/70 dark:text-amber-400/70 hover:bg-amber-500/10 hover:text-amber-700" title="Başka bir alıntı göster" aria-label="Başka bir alıntı göster">
                  <Shuffle size={16} />
                </button>
              )}
            </div>
            <p className="text-xl sm:text-2xl font-serif text-stone-800 dark:text-stone-200 italic leading-relaxed whitespace-pre-wrap break-words line-clamp-[10]">
              “{dailyQuote.content}”
            </p>
            {dailyQuoteBook && (
              <p className="text-sm text-stone-600 dark:text-stone-400 font-medium">
                — {dailyQuoteBook.title}{dailyQuoteBook.author ? `, ${dailyQuoteBook.author}` : ''}{dailyQuote.pageNumber ? ` (s. ${dailyQuote.pageNumber})` : ''}
              </p>
            )}
          </div>
        </motion.div>
      )}

      {/* Not ekleme */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel p-5 sm:p-6 rounded-3xl relative overflow-hidden"
      >
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-amber-500/10 to-orange-500/10 blur-3xl rounded-full -translate-y-1/2 translate-x-1/3" />

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-lg font-serif font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <PenLine size={18} className="text-amber-500" />
            Not Ekle
          </h2>
          <NoteKindToggle value={kind} onChange={setKind} />
        </div>

        <form onSubmit={handleAddNote} className="relative z-10 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_8rem] gap-3">
            <div>
              <label htmlFor="note-book" className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1 uppercase tracking-wider">Kitap</label>
              <BookSelect id="note-book" books={books} value={selectedBookId} onChange={setChosenBookId} className={cn(fieldClass, 'appearance-none')} />
            </div>
            <div>
              <label htmlFor="note-page" className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1 uppercase tracking-wider">Sayfa</label>
              <input
                id="note-page"
                inputMode="numeric"
                placeholder="Örn: 45"
                value={pageNumber}
                onChange={e => setPageNumber(e.target.value.replace(/[^\d]/g, ''))}
                className={fieldClass}
              />
            </div>
          </div>
          {selectedBook?.pageCount && parsePage(pageNumber) && parsePage(pageNumber)! > selectedBook.pageCount ? (
            <p className="text-xs text-amber-600 dark:text-amber-400">Bu kitap {selectedBook.pageCount} sayfa görünüyor; sayfa numarasını kontrol et.</p>
          ) : null}
          <div>
            <label htmlFor="note-content" className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1 uppercase tracking-wider">
              {kind === 'quote' ? 'Alıntı' : 'Düşüncen'}
            </label>
            <textarea
              id="note-content"
              placeholder={kind === 'quote' ? 'Kitaptaki cümleyi olduğu gibi yaz…' : 'Bu bölüm sana ne düşündürdü?'}
              value={noteContent}
              onChange={e => setNoteContent(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleAddNote(); }}
              rows={4}
              className={cn(fieldClass, 'resize-y min-h-24')}
            />
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
              <Hash size={13} className="shrink-0" />
              {allTags.length === 0 ? (
                <span>Etiket eklemek için notun sonuna #felsefe gibi yazabilirsin.</span>
              ) : (
                <>
                  <span>Etiket ekle:</span>
                  {allTags.slice(0, 8).map(({ tag }) => {
                    const used = extractTags(noteContent).includes(tag);
                    return (
                      <button
                        type="button"
                        key={tag}
                        disabled={used}
                        onClick={() => setNoteContent(c => appendTag(c, tag))}
                        className="px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/20 disabled:opacity-40"
                      >#{tag}</button>
                    );
                  })}
                  <span className="text-stone-400">ya da #yeni yaz</span>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center justify-end gap-3">
            {justSaved && (
              <span role="status" className="text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Check size={16} /> Kaydedildi
              </span>
            )}
            <button
              type="submit"
              disabled={!noteContent.trim() || pageInvalid}
              className="bg-amber-500 hover:bg-amber-600 disabled:opacity-50 disabled:hover:bg-amber-500 text-white px-6 py-2 rounded-xl font-medium transition-colors flex items-center gap-2"
            >
              <Send size={16} />
              Kaydet
            </button>
          </div>
        </form>
      </motion.div>

      {/* Arama ve filtreler */}
      <div className="space-y-3">
        <div className="flex gap-2">
          <div className="relative flex-1 min-w-0">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-stone-400">
              <Search size={18} />
            </div>
            <input
              type="search"
              aria-label="Notlarda ara"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-3 bg-white dark:bg-[#1A1E29] border border-stone-200 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 dark:text-stone-200"
              placeholder="Notlarda, kitap adında ya da yazarda ara…"
            />
          </div>
          <button
            onClick={exportNotes}
            disabled={filteredNotes.length === 0}
            className="flex items-center gap-2 bg-stone-100 dark:bg-white/5 text-stone-700 dark:text-stone-300 px-4 rounded-xl font-medium hover:bg-stone-200 dark:hover:bg-white/10 transition-colors shrink-0 disabled:opacity-50"
            title="Görünen notları indir (TXT)"
            aria-label="Görünen notları indir"
          >
            <Download size={18} />
            <span className="hidden sm:inline">İndir</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Kitap" value={filterBookId} onChange={e => setFilterBookId(e.target.value)} className={cn(toolClass, 'max-w-full sm:max-w-[16rem]')}>
            <option value="all">Tüm kitaplar</option>
            {filterOptions.hasNoBook && <option value={NO_BOOK}>Kitapsız notlar</option>}
            {filterOptions.hasDeleted && <option value={DELETED_BOOK}>Kitabı silinmiş notlar</option>}
            {filterOptions.withNotes.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
          </select>
          <select aria-label="Tür" value={kindFilter} onChange={e => setKindFilter(e.target.value as KindFilter)} className={toolClass}>
            <option value="all">Tüm türler</option>
            <option value="quote">Alıntılar</option>
            <option value="thought">Düşünceler</option>
          </select>
          <select aria-label="Sıralama" value={sort} onChange={e => setSort(e.target.value as NoteSort)} className={toolClass}>
            <option value="newest">En yeni</option>
            <option value="oldest">En eski</option>
            <option value="book">Kitaba göre</option>
          </select>
          <button
            onClick={() => setFilterFavorites(!filterFavorites)}
            aria-pressed={filterFavorites}
            className={cn(
              'flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors border',
              filterFavorites
                ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-600 border-amber-200 dark:border-amber-500/30'
                : 'bg-white dark:bg-[#1A1E29] text-stone-600 dark:text-stone-300 border-stone-200 dark:border-white/10 hover:border-stone-300 dark:hover:border-white/20'
            )}
          >
            <Star size={16} className={filterFavorites ? 'fill-current' : ''} />
            Favoriler
          </button>
          <span className="ml-auto text-sm text-stone-500 dark:text-stone-400">
            {filtersActive ? `${filteredNotes.length} / ${notes.length} not` : `${notes.length} not`}
          </span>
        </div>

        {allTags.length > 0 && (
          <div role="group" aria-label="Etiketler" className="flex flex-wrap items-center gap-1.5">
            <Hash size={14} className="text-stone-400 shrink-0" />
            {visibleTags.map(({ tag, count }) => (
              <button
                key={tag}
                onClick={() => toggleTag(tag)}
                aria-pressed={tagFilter === tag}
                className={cn(
                  'flex items-center gap-1 px-2.5 py-1 rounded-full text-sm font-medium transition-colors',
                  tagFilter === tag ? 'bg-violet-600 text-white' : 'bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-300 hover:bg-violet-100 dark:hover:bg-violet-500/20'
                )}
              >
                #{tag} <span className={cn('text-xs', tagFilter === tag ? 'text-violet-200' : 'text-violet-400')}>{count}</span>
                {tagFilter === tag && <X size={13} aria-hidden />}
              </button>
            ))}
            {allTags.length > TAG_LIMIT && (
              <button onClick={() => setShowAllTags(v => !v)} className="px-2 py-1 text-sm text-stone-500 hover:text-stone-800 dark:hover:text-stone-200">
                {showAllTags ? 'Daha az' : `+${allTags.length - TAG_LIMIT} etiket`}
              </button>
            )}
            {tagFilter && !visibleTags.some(t => t.tag === tagFilter) && (
              <button onClick={() => setTagFilter('')} className="flex items-center gap-1 px-2.5 py-1 rounded-full text-sm font-medium bg-violet-600 text-white">#{tagFilter} <X size={13} aria-hidden /></button>
            )}
          </div>
        )}
      </div>

      {/* Notlar */}
      {notes.length === 0 ? (
        <div className="py-16 text-center flex flex-col items-center text-stone-400">
          <PenLine size={56} className="mb-4 opacity-50" />
          <p className="text-lg">Henüz hiç not eklemedin.</p>
          <p className="text-sm mt-2">Yukarıdaki alana ilk alıntını ya da düşünceni yazabilirsin.</p>
        </div>
      ) : filteredNotes.length === 0 ? (
        <div className="py-16 text-center flex flex-col items-center text-stone-400">
          <Search size={48} className="mb-4 opacity-50" />
          <p className="text-lg">Aramana uyan not bulunamadı.</p>
          <button onClick={clearFilters} className="mt-3 px-4 py-2 rounded-xl text-sm font-medium bg-stone-100 dark:bg-white/5 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-white/10">
            Filtreleri temizle
          </button>
        </div>
      ) : groups ? (
        <div className="space-y-10">
          {groups.map(group => (
            <section key={group.key} aria-label={group.title}>
              <div className="flex items-baseline justify-between gap-3 mb-3 border-b border-stone-200 dark:border-white/10 pb-2">
                <div className="min-w-0">
                  <h2 className="text-lg font-serif font-semibold text-stone-900 dark:text-stone-100 truncate">{group.title}</h2>
                  {group.subtitle && <p className="text-sm text-stone-500 dark:text-stone-400 truncate">{group.subtitle}</p>}
                </div>
                <span className="text-sm text-stone-500 dark:text-stone-400 shrink-0">{group.notes.length} not</span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-4">
                {group.notes.map(note => renderCard(note, false))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-4">
          {flatNotes.map(note => renderCard(note))}
        </div>
      )}

      {sharing && (
        <QuoteShareModal
          note={sharing}
          book={sharing.bookId ? bookById.get(sharing.bookId) : undefined}
          onClose={() => setSharing(null)}
        />
      )}
      {toast}
    </div>
  );
}
