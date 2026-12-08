import React, { useEffect, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, X, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { Book } from '../types';

/** "Geri al" için kitabın bitirilmeden önceki hâli */
export interface FinishSnapshot {
  id: string;
  title: string;
  readPages?: number;
  endDate?: number;
  rating?: number;
}

type Mode = 'idle' | 'progress' | 'pages' | 'finish';

const MAX_PAGES = 20000;

export function CurrentlyReadingCard({ books, onFinished }: { books: Book[]; onFinished: (snap: FinishSnapshot) => void }) {
  const { updateBook } = useAppContext();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('idle');
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [rating, setRating] = useState<number | null>(null);
  const [finishNote, setFinishNote] = useState('');
  const [saving, setSaving] = useState(false);

  const index = Math.max(0, books.findIndex(b => b.id === selectedId));
  const book = books[index];

  // Kitap değişince (geçiş ya da bitirme sonrası) açık giriş alanlarını kapat
  useEffect(() => {
    setMode('idle');
    setInput('');
    setError('');
  }, [book?.id]);

  if (!book) return null;

  const pageCount = book.pageCount && book.pageCount > 0 ? book.pageCount : undefined;
  const readPages = book.readPages || 0;
  const percent = pageCount ? Math.min(100, Math.round((readPages / pageCount) * 100)) : 0;

  const go = (delta: number) => {
    const next = books[(index + delta + books.length) % books.length];
    setSelectedId(next.id);
  };

  const open = (m: Mode, value = '') => {
    setMode(m);
    setInput(value);
    setError('');
    if (m === 'finish') {
      setRating(book.rating ?? null);
    }
  };

  const close = () => { setMode('idle'); setInput(''); setError(''); setFinishNote(''); };

  const parseWhole = (raw: string) => {
    const t = raw.trim();
    if (!/^\d+$/.test(t)) return NaN;
    return parseInt(t, 10);
  };

  const saveProgress = async () => {
    const n = parseWhole(input);
    if (Number.isNaN(n)) return setError('Geçerli bir sayfa numarası yaz.');
    if (pageCount && n > pageCount) return setError(`Bu kitap ${pageCount} sayfa; en fazla ${pageCount} yazabilirsin.`);
    if (!pageCount && n > MAX_PAGES) return setError('Bu sayı çok büyük görünüyor.');
    setSaving(true);
    await updateBook(book.id, { readPages: n });
    setSaving(false);
    if (pageCount && n === pageCount) {
      setFinishNote('Son sayfaya geldin!');
      open('finish');
    } else {
      close();
    }
  };

  const savePageCount = async () => {
    const n = parseWhole(input);
    if (Number.isNaN(n) || n < 1) return setError('Sayfa sayısı 1 veya daha büyük olmalı.');
    if (n > MAX_PAGES) return setError('Bu sayı çok büyük görünüyor.');
    if (n < readPages) return setError(`Şu ana kadar ${readPages} sayfa okumuşsun; sayfa sayısı bundan az olamaz.`);
    setSaving(true);
    await updateBook(book.id, { pageCount: n });
    setSaving(false);
    close();
  };

  const confirmFinish = async () => {
    const snap: FinishSnapshot = {
      id: book.id,
      title: book.title,
      readPages: book.readPages,
      endDate: book.endDate,
      rating: book.rating,
    };
    setSaving(true);
    await updateBook(book.id, {
      status: 'completed',
      endDate: Date.now(),
      ...(pageCount ? { readPages: pageCount } : {}),
      ...(rating ? { rating } : {}),
    });
    setSaving(false);
    close();
    setSelectedId(null);
    onFinished(snap);
  };

  const inputBox = (placeholder: string, onSave: () => void) => (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2 items-center">
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={pageCount}
          autoFocus
          placeholder={placeholder}
          value={input}
          onChange={(e) => { setInput(e.target.value); setError(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter') onSave(); if (e.key === 'Escape') close(); }}
          className="w-24 px-2 py-1.5 bg-black/50 border border-white/20 rounded-lg text-white text-sm focus:outline-none focus:border-amber-400"
        />
        <button onClick={onSave} disabled={saving} className="px-3 py-1.5 bg-amber-500 text-stone-900 text-sm font-bold rounded-lg hover:bg-amber-400 disabled:opacity-50">Kaydet</button>
        <button onClick={close} className="px-2 py-1.5 text-stone-400 hover:text-white" aria-label="Vazgeç"><X size={18} /></button>
      </div>
      {error && <p className="text-xs text-red-400 max-w-[260px]">{error}</p>}
    </div>
  );

  const lowProgress = pageCount ? percent < 90 : false;

  return (
    <div className="flex flex-col gap-5 w-full">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 w-full">
        <div className="flex items-start gap-4 min-w-0">
          <div className="w-16 h-24 rounded-lg overflow-hidden shadow-lg shrink-0">
            {book.coverImageUrl ? (
              <img src={book.coverImageUrl} alt={book.title} className="w-full h-full object-cover" />
            ) : (
              <div className={`w-full h-full ${book.coverColor} flex items-center justify-center`}><BookOpen size={24} className="text-white/50" /></div>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs uppercase tracking-wider text-stone-400 font-semibold">Şu An Okuyorsunuz</span>
              {books.length > 1 && (
                <span className="flex items-center gap-1 ml-1">
                  <button onClick={() => go(-1)} className="p-0.5 rounded hover:bg-white/10 text-stone-400 hover:text-white" aria-label="Önceki kitap"><ChevronLeft size={16} /></button>
                  <span className="text-xs text-stone-400 tabular-nums">{index + 1}/{books.length}</span>
                  <button onClick={() => go(1)} className="p-0.5 rounded hover:bg-white/10 text-stone-400 hover:text-white" aria-label="Sonraki kitap"><ChevronRight size={16} /></button>
                </span>
              )}
            </div>
            <h3 className="font-serif text-2xl font-bold text-white mb-1">{book.title}</h3>
            <p className="text-stone-400 text-sm">{book.author}</p>
          </div>
        </div>

        {mode !== 'finish' && (
          <div className="flex items-center gap-4 bg-white/5 p-3 rounded-xl border border-white/10 shrink-0">
            <div className="text-right">
              <div className="text-2xl font-bold text-amber-400">{pageCount ? `%${percent}` : '—'}</div>
              <div className="text-xs text-stone-400">
                {pageCount ? (
                  <>{readPages} / {pageCount} Sayfa</>
                ) : (
                  <>
                    {readPages} sayfa okundu
                    <br />
                    <button onClick={() => open('pages')} className="underline decoration-dotted hover:text-amber-400">Sayfa sayısı ekle</button>
                  </>
                )}
              </div>
            </div>
            <div className="h-10 w-px bg-white/10 mx-2" />
            {mode === 'idle' && (
              <div className="flex flex-col gap-2">
                <button onClick={() => open('progress', readPages ? String(readPages) : '')} className="px-4 py-1.5 bg-white/10 hover:bg-white/20 text-sm font-medium rounded-lg transition-colors">İlerlemeyi Güncelle</button>
                <button onClick={() => open('finish')} className="px-4 py-1.5 bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 text-sm font-medium rounded-lg transition-colors">Kitabı Bitirdim</button>
              </div>
            )}
            {mode === 'progress' && inputBox(pageCount ? `0-${pageCount}` : 'Sayfa', saveProgress)}
            {mode === 'pages' && inputBox('Toplam', savePageCount)}
          </div>
        )}
      </div>

      {mode === 'finish' && (
        <div className="bg-white/5 border border-white/10 rounded-xl p-4 flex flex-col gap-4">
          <div>
            <p className="font-medium text-white flex items-center gap-2">
              <CheckCircle2 size={18} className="text-emerald-400" />
              {finishNote ? `${finishNote} ` : ''}Bu kitabı bitirdin mi?
            </p>
            {lowProgress && (
              <p className="text-sm text-amber-300 mt-1.5 flex items-center gap-1.5">
                <AlertTriangle size={14} className="shrink-0" />
                İlerlemen şu an %{percent} ({readPages}/{pageCount} sayfa). Bitirdiysen okunan sayfa {pageCount} olarak kaydedilir.
              </p>
            )}
            {!pageCount && (
              <p className="text-sm text-stone-400 mt-1.5">Bu kitabın sayfa sayısı kayıtlı değil.</p>
            )}
          </div>

          <div>
            <p className="text-xs uppercase tracking-wider text-stone-400 font-semibold mb-2">Puanın (isteğe bağlı)</p>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
                <button
                  key={n}
                  onClick={() => setRating(rating === n ? null : n)}
                  className={`w-8 h-8 rounded-lg text-sm font-semibold transition-colors ${rating !== null && n <= rating ? 'bg-amber-500 text-stone-900' : 'bg-white/10 text-stone-300 hover:bg-white/20'}`}
                  aria-label={`${n} puan`}
                  aria-pressed={rating === n}
                >{n}</button>
              ))}
            </div>
            <p className="text-xs text-stone-500 mt-1.5">{rating ? `${rating}/10 · seçimi kaldırmak için aynı puana tekrar bas` : 'Puan vermeden de bitirebilirsin.'}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={confirmFinish} disabled={saving} className="px-4 py-2 bg-emerald-500 text-white text-sm font-semibold rounded-lg hover:bg-emerald-600 disabled:opacity-50">Evet, bitirdim</button>
            <button onClick={close} disabled={saving} className="px-4 py-2 bg-white/10 text-stone-200 text-sm font-medium rounded-lg hover:bg-white/20">Henüz bitmedi</button>
          </div>
        </div>
      )}
    </div>
  );
}
