import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2, Search, Undo2, X } from 'lucide-react';
import { BookStatusSnapshot, useAppContext } from '../context/AppContext';
import { Book } from '../types';
import { cn, normalizeTr } from '../lib/utils';

type Mode = 'mark' | 'revert';

const MODES: Record<Mode, { tab: string; help: string; empty: string; action: (n: number) => string; done: (n: number) => string }> = {
  mark: {
    tab: 'Okundu işaretle',
    help: 'Seçtiğin "Okunacak" kitaplar tarihsiz okundu olarak kaydedilir. Toplam okuduğun kitap ve sayfaya girer; bu yılın hedefine, aylık grafiğe ve yıl özetine girmez.',
    empty: 'Okunacak listende kitap yok.',
    action: n => `${n} kitabı okundu yap`,
    done: n => `${n} kitap okundu olarak işaretlendi.`,
  },
  revert: {
    tab: 'Okunacak\'a geri al',
    help: 'Tarihsiz okundu olarak işaretlenmiş kitaplar. Seçtiklerin yeniden "Okunacak" olur.',
    empty: 'Tarihsiz okundu olarak işaretlenmiş kitap yok.',
    action: n => `${n} kitabı Okunacak'a al`,
    done: n => `${n} kitap yeniden Okunacak oldu.`,
  },
};

/** Daha önce okunan kitapları topluca, tarihsiz okundu olarak işaretleme (ve geri alma) */
export function ReadBeforeModal({ onClose }: { onClose: () => void }) {
  const { books, setBooksStatus, restoreBookStatuses } = useAppContext();
  const [mode, setMode] = useState<Mode>('mark');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [last, setLast] = useState<{ text: string; snapshots: BookStatusSnapshot[] } | null>(null);

  const candidates = useMemo(() => books
    .filter(b => mode === 'mark' ? b.status === 'want-to-read' : b.status === 'completed' && !b.endDate)
    .sort((a, b) => (a.title || '').localeCompare(b.title || '', 'tr')), [books, mode]);

  const visible = useMemo(() => {
    const q = normalizeTr(query);
    return q ? candidates.filter(b => normalizeTr(b.title).includes(q) || normalizeTr(b.author).includes(q)) : candidates;
  }, [candidates, query]);

  // Listeden çıkan kitaplar seçimden de düşer
  const chosen = candidates.filter(b => selected.has(b.id));
  const allVisibleSelected = visible.length > 0 && visible.every(b => selected.has(b.id));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const switchMode = (next: Mode) => { setMode(next); setSelected(new Set()); setQuery(''); setError(''); };

  const toggle = (id: string) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const toggleAllVisible = () => setSelected(prev => {
    const next = new Set(prev);
    visible.forEach(b => (allVisibleSelected ? next.delete(b.id) : next.add(b.id)));
    return next;
  });

  const apply = async () => {
    if (!chosen.length) return;
    setBusy(true);
    setError('');
    try {
      const snapshots = await setBooksStatus(chosen.map(b => b.id), mode === 'mark' ? 'completed' : 'want-to-read');
      setLast({ text: MODES[mode].done(snapshots.length), snapshots });
      setSelected(new Set());
    } catch (e) {
      console.error('Toplu durum değişikliği yapılamadı:', e);
      setError('Kaydedilemedi. İnternet bağlantını kontrol edip yeniden dene.');
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    if (!last) return;
    setBusy(true);
    try {
      await restoreBookStatuses(last.snapshots);
      setLast(null);
    } catch (e) {
      console.error('Geri alınamadı:', e);
      setError('Geri alınamadı. İnternet bağlantını kontrol edip yeniden dene.');
    } finally {
      setBusy(false);
    }
  };

  const row = (book: Book) => (
    <li key={book.id}>
      <label className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-stone-50 dark:hover:bg-white/5 cursor-pointer">
        <input type="checkbox" checked={selected.has(book.id)} onChange={() => toggle(book.id)} className="w-4 h-4 accent-emerald-600 shrink-0" />
        <span className="min-w-0">
          <span className="block text-sm font-medium text-stone-800 dark:text-stone-200 truncate">{book.title}</span>
          <span className="block text-xs text-stone-500 dark:text-stone-400 truncate">{book.author}</span>
        </span>
      </label>
    </li>
  );

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-stone-900/60 dark:bg-black/70 backdrop-blur-sm" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Daha önce okuduklarım"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-lg max-h-full flex flex-col bg-white dark:bg-[#151820] rounded-3xl shadow-2xl border border-stone-200 dark:border-white/10 p-5 sm:p-6 gap-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-serif font-semibold text-stone-900 dark:text-stone-100">Daha Önce Okuduklarım</h2>
          <button onClick={onClose} disabled={busy} aria-label="Kapat" className="p-2 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-white/10"><X size={20} /></button>
        </div>

        <div role="tablist" className="grid grid-cols-2 p-1 rounded-xl bg-stone-100 dark:bg-stone-800">
          {(Object.keys(MODES) as Mode[]).map(m => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => switchMode(m)}
              className={cn('py-1.5 rounded-lg text-sm font-medium transition-colors', mode === m ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-sm' : 'text-stone-500 dark:text-stone-400')}
            >
              {MODES[m].tab}
            </button>
          ))}
        </div>

        <p className="text-sm text-stone-600 dark:text-stone-300">{MODES[mode].help}</p>
        {mode === 'mark' && (
          <p className="text-xs text-stone-500 dark:text-stone-400">İstersen önce Profil → Verilerim'den yedek indirebilirsin. İşaretlediklerini sonradan "Okunacak'a geri al" sekmesinden geri alabilirsin.</p>
        )}

        {last && (
          <div role="status" className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-sm">
            <span className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300"><Check size={16} /> {last.text}</span>
            <button onClick={undo} disabled={busy} className="flex items-center gap-1 px-2 py-1 rounded-lg font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/10">
              <Undo2 size={15} /> Geri al
            </button>
          </div>
        )}

        {candidates.length === 0 ? (
          <p className="py-8 text-center text-sm text-stone-500 dark:text-stone-400">{MODES[mode].empty}</p>
        ) : (
          <>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="search"
                  aria-label="Kitap ara"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="Kitap ya da yazar ara…"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-stone-100 dark:bg-white/5 border border-stone-200 dark:border-white/10 rounded-xl text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <button onClick={toggleAllVisible} disabled={!visible.length} className="shrink-0 px-3 py-2 text-sm font-medium rounded-xl bg-stone-100 dark:bg-white/5 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-white/10 disabled:opacity-50">
                {allVisibleSelected ? 'Seçimi kaldır' : query ? 'Bulunanları seç' : 'Tümünü seç'}
              </button>
            </div>
            <ul className="flex-1 min-h-[8rem] overflow-y-auto -mx-2 divide-y divide-stone-100 dark:divide-white/5">
              {visible.map(row)}
              {visible.length === 0 && <li className="py-6 text-center text-sm text-stone-500">Aramana uyan kitap yok.</li>}
            </ul>
          </>
        )}

        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}

        <button
          onClick={apply}
          disabled={!chosen.length || busy}
          className="flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 transition-colors"
        >
          {busy && <Loader2 size={18} className="animate-spin" />}
          {chosen.length ? MODES[mode].action(chosen.length) : 'Kitap seç'}
        </button>
      </div>
    </div>,
    document.body
  );
}
