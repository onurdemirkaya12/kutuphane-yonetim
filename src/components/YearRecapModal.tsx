import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Download, Loader2, Share2, X } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { useToday } from '../hooks/useToday';
import { Book } from '../types';
import { cn, downloadBlob } from '../lib/utils';
import { computeYearRecap, recapYears } from '../lib/yearRecap';
import { drawRecap, RECAP_HEIGHT, RECAP_WIDTH } from '../lib/recapImage';
import { FinishDateInput } from './FinishDateInput';

interface RecapImage { file: File; url: string }

/** Yıl özeti: görsel önizleme, paylaşma/indirme ve özete giren kitapların tarihleri */
export function YearRecapModal({ initialYear, onClose }: { initialYear?: number; onClose: () => void }) {
  const { books, activityLogs, userProfile, updateBook } = useAppContext();
  const today = useToday();
  const currentYear = Number(today.slice(0, 4));
  const years = useMemo(() => recapYears(books, currentYear), [books, currentYear]);
  const [selectedYear, setSelectedYear] = useState(initialYear ?? currentYear);
  // Son kitabının tarihi değişince yıl listeden düşebilir
  const year = years.includes(selectedYear) ? selectedYear : currentYear;

  const [showName, setShowName] = useState(true);
  const [showBooks, setShowBooks] = useState(false);
  const [image, setImage] = useState<RecapImage | null>(null);
  const [error, setError] = useState('');

  const recap = useMemo(() => computeYearRecap({
    books, logs: activityLogs, year, today,
    yearlyGoal: year === currentYear ? userProfile.yearlyGoal : undefined,
  }), [books, activityLogs, year, today, currentYear, userProfile.yearlyGoal]);
  const undated = useMemo(() => books.filter(b => b.status === 'completed' && !b.endDate), [books]);
  const hasBooks = recap.books.length > 0;
  const name = showName ? userProfile.name : '';

  // Görsel önceden hazırlanır: telefonlar paylaşma penceresini yalnızca dokunma anında açar
  useEffect(() => {
    if (!hasBooks) { setImage(null); return; }
    let cancelled = false;
    let url = '';
    setError('');
    drawRecap(recap, name)
      .then(blob => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setImage({ file: new File([blob], `okuma-yilim-${recap.year}.png`, { type: 'image/png' }), url });
      })
      .catch(e => {
        console.error('Yıl özeti çizilemedi:', e);
        if (!cancelled) { setImage(null); setError('Görsel hazırlanamadı. Pencereyi kapatıp yeniden dene.'); }
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [recap, name, hasBooks]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const canShare = !!image && typeof navigator.canShare === 'function' && navigator.canShare({ files: [image.file] });

  const share = async () => {
    if (!image) return;
    try {
      await navigator.share({ files: [image.file] });
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') setError('Paylaşma penceresi açılamadı. Görseli indirip paylaşabilirsin.');
    }
  };

  const bookRow = (book: Book) => (
    <li key={book.id} className="flex items-center justify-between gap-3 py-2">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-stone-800 dark:text-stone-200 truncate">{book.title}</span>
        <span className="block text-xs text-stone-500 dark:text-stone-400 truncate">{book.author}</span>
      </span>
      <FinishDateInput endDate={book.endDate} title={book.title} onChange={endDate => updateBook(book.id, { endDate })} />
    </li>
  );

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-stone-900/60 dark:bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Yıl özeti"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md max-h-full overflow-y-auto bg-white dark:bg-[#151820] rounded-3xl shadow-2xl border border-stone-200 dark:border-white/10 p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-serif font-semibold text-stone-900 dark:text-stone-100">Yıl Özeti</h2>
          <div className="flex items-center gap-2">
            {years.length > 1 && (
              <select
                aria-label="Yıl"
                value={year}
                onChange={e => setSelectedYear(Number(e.target.value))}
                className="px-3 py-1.5 text-sm font-medium bg-stone-100 dark:bg-stone-800 border border-stone-200 dark:border-white/10 rounded-lg text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                {years.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            )}
            <button onClick={onClose} aria-label="Kapat" className="p-2 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-white/10"><X size={20} /></button>
          </div>
        </div>

        {hasBooks ? (
          <>
            <div className="rounded-2xl overflow-hidden bg-stone-900 flex items-center justify-center" style={{ aspectRatio: `${RECAP_WIDTH} / ${RECAP_HEIGHT}` }}>
              {image
                ? <img src={image.url} className="w-full h-full" alt={`${recap.year} okuma özeti: ${recap.stats.map(s => `${s.value} ${s.label}`).join(', ')}`} />
                : !error && <Loader2 size={32} className="animate-spin text-amber-500" />}
            </div>

            <label className="flex items-center gap-2 text-sm text-stone-600 dark:text-stone-300">
              <input type="checkbox" checked={showName} onChange={e => setShowName(e.target.checked)} className="w-4 h-4 accent-amber-500" />
              Kartta adım görünsün
            </label>

            <div className="flex gap-2">
              {canShare && (
                <button onClick={share} className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded-xl transition-colors">
                  <Share2 size={18} /> Paylaş
                </button>
              )}
              <button
                onClick={() => image && downloadBlob(image.file, image.file.name)}
                disabled={!image}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 py-2.5 font-semibold rounded-xl transition-colors disabled:opacity-50',
                  canShare ? 'bg-stone-100 dark:bg-white/10 text-stone-800 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-white/20' : 'bg-amber-500 hover:bg-amber-600 text-white'
                )}
              >
                <Download size={18} /> İndir
              </button>
            </div>
          </>
        ) : (
          <p className="text-sm text-stone-600 dark:text-stone-300 py-6 text-center">{year} yılında bitirdiğin bir kitap kayıtlı değil.</p>
        )}
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}

        {recap.missingPages > 0 && (
          <p className="text-xs text-stone-500 dark:text-stone-400">{recap.missingPages} kitabın sayfa sayısı kayıtlı değil; toplam sayfaya girmedi.</p>
        )}

        {(hasBooks || undated.length > 0) && (
          <div className="border-t border-stone-200 dark:border-white/10 pt-4">
            <button onClick={() => setShowBooks(v => !v)} aria-expanded={showBooks} className="w-full flex items-center justify-between gap-2 text-left">
              <span>
                <span className="block text-sm font-semibold text-stone-800 dark:text-stone-200">Kitapları ve bitiş tarihlerini kontrol et</span>
                <span className="block text-xs text-stone-500 dark:text-stone-400">
                  {recap.books.length} kitap özette{undated.length > 0 && `, ${undated.length} kitabın bitiş tarihi yok`}
                </span>
              </span>
              <ChevronDown size={18} className={cn('shrink-0 text-stone-400 transition-transform', showBooks && 'rotate-180')} />
            </button>
            {showBooks && (
              <div className="mt-3 space-y-4">
                <p className="text-xs text-stone-500 dark:text-stone-400">Daha önceki bir yılda okuduğun kitabın tarihini düzeltirsen bu özetten çıkar, o yılın özetine geçer.</p>
                {hasBooks && <ul className="divide-y divide-stone-100 dark:divide-white/5">{recap.books.map(bookRow)}</ul>}
                {undated.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-stone-500 dark:text-stone-400">Bitiş tarihi olmayanlar (hiçbir özete girmez)</h3>
                    <ul className="divide-y divide-stone-100 dark:divide-white/5">{undated.map(bookRow)}</ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
