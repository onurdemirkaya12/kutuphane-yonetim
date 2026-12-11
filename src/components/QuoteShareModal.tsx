import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Loader2, Share2, X } from 'lucide-react';
import { Book, Note } from '../types';
import { cn, downloadBlob } from '../lib/utils';
import { drawQuote, QUOTE_HEIGHT, QUOTE_WIDTH } from '../lib/quoteImage';
import { looksLikeQuote, stripTrailingTags } from '../lib/notes';

interface QuoteImage { file: File; url: string; truncated: boolean }

/** Bir notu görsel olarak paylaşma: önizleme, paylaş ve indir */
export function QuoteShareModal({ note, book, onClose }: { note: Note; book?: Book; onClose: () => void }) {
  const [image, setImage] = useState<QuoteImage | null>(null);
  const [error, setError] = useState('');

  // Görsel önceden hazırlanır: telefonlar paylaşma penceresini yalnızca dokunma anında açar
  useEffect(() => {
    let cancelled = false;
    let url = '';
    drawQuote({
      text: stripTrailingTags(note.content),
      isQuote: looksLikeQuote(note),
      title: book?.title,
      author: book?.author,
      page: note.pageNumber,
    })
      .then(({ blob, truncated }) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setImage({ file: new File([blob], `alinti-${note.id.slice(0, 6)}.png`, { type: 'image/png' }), url, truncated });
      })
      .catch(e => {
        console.error('Alıntı görseli çizilemedi:', e);
        if (!cancelled) setError('Görsel hazırlanamadı. Pencereyi kapatıp yeniden dene.');
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [note, book]);

  useEffect(() => {
    // Kitap penceresinin üstünde açıldığında Esc yalnızca bu pencereyi kapatsın
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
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

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-6 bg-stone-900/60 dark:bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Alıntıyı paylaş"
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md max-h-full overflow-y-auto bg-white dark:bg-[#151820] rounded-3xl shadow-2xl border border-stone-200 dark:border-white/10 p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-serif font-semibold text-stone-900 dark:text-stone-100">Görsel Olarak Paylaş</h2>
          <button onClick={onClose} aria-label="Kapat" className="p-2 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-white/10"><X size={20} /></button>
        </div>

        <div className="rounded-2xl overflow-hidden bg-stone-900 flex items-center justify-center" style={{ aspectRatio: `${QUOTE_WIDTH} / ${QUOTE_HEIGHT}` }}>
          {image
            ? <img src={image.url} className="w-full h-full" alt={`Alıntı görseli: ${note.content.slice(0, 120)}`} />
            : !error && <Loader2 size={32} className="animate-spin text-amber-500" />}
        </div>
        {image?.truncated && (
          <p className="text-xs text-stone-500 dark:text-stone-400">Not uzun olduğu için görselde sonu kısaltıldı.</p>
        )}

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
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
      </div>
    </div>,
    document.body
  );
}
