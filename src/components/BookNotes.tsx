import React, { useMemo, useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { Book, Note, NoteKind } from '../types';
import { byPage, lastNoteKind, rememberNoteKind } from '../lib/notes';
import { cn } from '../lib/utils';
import { NoteKindToggle, parsePage } from './NoteParts';
import { NoteCard } from './NoteCard';
import { QuoteShareModal } from './QuoteShareModal';
import { useNoteDeleteWithUndo } from './NoteUndo';

const SHOWN_AT_FIRST = 4;
const fieldClass = 'bg-stone-50 dark:bg-[#0B0C10] border border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-stone-500';

/** Kitap sayfasında: o kitabın notları (sayfa sırasıyla) ve yeni not ekleme */
export function BookNotes({ book }: { book: Book }) {
  const { notes, addNote } = useAppContext();
  const { remove, toast } = useNoteDeleteWithUndo();
  const [content, setContent] = useState('');
  const [page, setPage] = useState('');
  const [kind, setKind] = useState<NoteKind>(lastNoteKind);
  const [showAll, setShowAll] = useState(false);
  const [sharing, setSharing] = useState<Note | null>(null);

  const bookNotes = useMemo(() => notes.filter(n => n.bookId === book.id).sort(byPage), [notes, book.id]);
  const shown = showAll ? bookNotes : bookNotes.slice(0, SHOWN_AT_FIRST);
  const pageInvalid = page.trim() !== '' && parsePage(page) === undefined;

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!content.trim() || pageInvalid) return;
    addNote(content.trim(), book.id, parsePage(page), kind);
    rememberNoteKind(kind);
    setContent('');
    setPage('');
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className="text-xs font-medium text-stone-400 dark:text-stone-500 uppercase tracking-wider">
          Notlar{bookNotes.length > 0 && ` (${bookNotes.length})`}
        </p>
      </div>

      {bookNotes.length > 0 && (
        <div className="space-y-2 mb-4">
          {shown.map(note => (
            <React.Fragment key={note.id}>
              <NoteCard note={note} book={book} showBook={false} compact onShare={setSharing} onDelete={remove} />
            </React.Fragment>
          ))}
          {bookNotes.length > SHOWN_AT_FIRST && (
            <button onClick={() => setShowAll(v => !v)} className="text-sm font-medium text-amber-600 dark:text-amber-400 hover:underline">
              {showAll ? 'Daha az göster' : `Tüm notları göster (${bookNotes.length})`}
            </button>
          )}
        </div>
      )}

      <form onSubmit={submit} className="space-y-2">
        <div className="flex items-center gap-2">
          <NoteKindToggle value={kind} onChange={setKind} />
          <input
            aria-label="Sayfa"
            inputMode="numeric"
            placeholder="Sayfa"
            value={page}
            onChange={e => setPage(e.target.value.replace(/[^\d]/g, ''))}
            className={cn(fieldClass, 'w-24')}
          />
        </div>
        <div className="flex gap-2">
          <textarea
            aria-label={kind === 'quote' ? 'Alıntı' : 'Düşünce'}
            value={content}
            onChange={e => setContent(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(); }}
            rows={2}
            placeholder={kind === 'quote' ? 'Kitaptan bir cümle…' : 'Bu kitap hakkında ne düşünüyorsun?'}
            className={cn(fieldClass, 'flex-1 resize-y')}
          />
          <button
            type="submit"
            disabled={!content.trim() || pageInvalid}
            aria-label="Notu kaydet"
            title="Notu kaydet"
            className="bg-stone-900 dark:bg-white text-stone-50 dark:text-stone-900 px-4 rounded-xl hover:bg-stone-800 dark:hover:bg-stone-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <MessageSquarePlus size={20} />
          </button>
        </div>
      </form>

      {sharing && <QuoteShareModal note={sharing} book={book} onClose={() => setSharing(null)} />}
      {toast}
    </div>
  );
}
