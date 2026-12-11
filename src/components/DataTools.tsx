import React, { useRef, useState } from 'react';
import { Download, Upload, BookUp, Loader2, Database } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { downloadBlob } from '../lib/utils';
import { buildBackup, backupFileName, restoreBackup, importGoodreadsCsv } from '../lib/dataTransfer';

/** Profil sayfasındaki "Verilerim" bölümü: yedek indir, yedekten yükle, Goodreads'ten al */
export function DataTools() {
  const { user, targetUserId, userProfile, books, notes, shelves, activityMonths, challenges, findBook } = useAppContext();
  const [busy, setBusy] = useState<null | 'restore' | 'goodreads'>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [toReadAsWishlist, setToReadAsWishlist] = useState(true);
  const restoreInput = useRef<HTMLInputElement>(null);
  const goodreadsInput = useRef<HTMLInputElement>(null);

  const isOwnAccount = !!user && targetUserId === user.uid;

  const handleBackup = () => {
    const backup = buildBackup({ profile: userProfile, books, notes, shelves, activityMonths, challenges });
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    downloadBlob(blob, backupFileName());
    setMessage({ ok: true, text: `Yedek indirildi: ${books.length} kitap, ${notes.length} not, ${shelves.length} raf.` });
  };

  const handleRestore = async (file: File) => {
    if (!targetUserId) return;
    setMessage(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      setMessage({ ok: false, text: 'Dosya okunamadı. Bu uygulamadan indirilen .json yedeğini seçin.' });
      return;
    }
    const count = Array.isArray((parsed as any)?.books) ? (parsed as any).books.length : 0;
    if (!window.confirm(
      `Yedekteki ${count} kitap, notlar, raflar ve okuma geçmişi hesabına yüklenecek.\n\n` +
      `Aynı kayıtlar yedekteki haliyle güncellenir, eksikler eklenir. Yedekte olmayan kayıtların silinmez.\n\nDevam edilsin mi?`
    )) return;

    setBusy('restore');
    try {
      const r = await restoreBackup(parsed, targetUserId, { includeProfile: isOwnAccount, currentEmail: user?.email });
      setMessage({ ok: true, text: `Yedek yüklendi: ${r.books} kitap, ${r.notes} not, ${r.shelves} raf, ${r.months} aylık okuma geçmişi.` });
    } catch (e: any) {
      console.error(e);
      setMessage({ ok: false, text: e?.message?.includes('uygulamanın') ? e.message : 'Yedek yüklenemedi. Dosyayı ve internet bağlantını kontrol et.' });
    } finally {
      setBusy(null);
    }
  };

  const handleGoodreads = async (file: File) => {
    if (!targetUserId) return;
    setMessage(null);
    setBusy('goodreads');
    try {
      const r = await importGoodreadsCsv(await file.text(), targetUserId, {
        toReadAsWishlist,
        isDuplicate: (q) => !!findBook(q),
      });
      setMessage({
        ok: true,
        text: r.added > 0
          ? `${r.added} kitap eklendi${r.skipped ? `, ${r.skipped} kitap zaten kütüphanende olduğu için atlandı` : ''}. Kapak ve kategorileri Kütüphane'deki "Otomatik Kategori Bul" ve kitap penceresindeki "Kapak ve Bilgileri İnternetten Bul" ile tamamlayabilirsin.`
          : `Yeni kitap yok: dosyadaki ${r.skipped} kitabın hepsi zaten kütüphanende.`,
      });
    } catch (e: any) {
      console.error(e);
      setMessage({ ok: false, text: e?.message || 'Dosya içe aktarılamadı.' });
    } finally {
      setBusy(null);
    }
  };

  const buttonClass = "flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-medium text-sm transition-colors disabled:opacity-50";

  return (
    <div className="glass-panel p-6 rounded-3xl">
      <h2 className="text-sm font-bold text-stone-400 dark:text-stone-500 uppercase tracking-widest flex items-center gap-2 mb-2">
        <Database size={16} /> Verilerim
      </h2>
      <p className="text-xs text-stone-500 dark:text-stone-400 mb-6">
        Kitapların, notların, rafların ve okuma geçmişin hesabında saklanır. Ara sıra yedek indirip bilgisayarında ya da Drive'ında saklaman iyi olur.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button onClick={handleBackup} disabled={!!busy} className={`${buttonClass} bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 hover:bg-stone-800 dark:hover:bg-white`}>
          <Download size={18} /> Yedek İndir
        </button>
        <button onClick={() => restoreInput.current?.click()} disabled={!!busy} className={`${buttonClass} bg-stone-100 dark:bg-white/5 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-white/10`}>
          {busy === 'restore' ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />} Yedekten Yükle
        </button>
        <button onClick={() => goodreadsInput.current?.click()} disabled={!!busy} className={`${buttonClass} bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 hover:bg-amber-200 dark:hover:bg-amber-900/50`}>
          {busy === 'goodreads' ? <Loader2 size={18} className="animate-spin" /> : <BookUp size={18} />} Goodreads'ten Al
        </button>
      </div>

      <label className="flex items-start gap-2 mt-4 text-xs text-stone-500 dark:text-stone-400 cursor-pointer">
        <input type="checkbox" checked={toReadAsWishlist} onChange={e => setToReadAsWishlist(e.target.checked)} className="mt-0.5 accent-amber-500" />
        <span>Goodreads'teki "Want to Read" (to-read) rafındaki kitapları istek listeme ekle (işaretsizse kütüphanene "Okunacak" olarak eklenir).</span>
      </label>
      <p className="text-xs text-stone-400 dark:text-stone-500 mt-2">
        Goodreads dosyası: goodreads.com → My Books → Import and export → Export Library.
      </p>

      {message && (
        <p className={`mt-4 text-sm font-medium ${message.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>{message.text}</p>
      )}

      <input ref={restoreInput} type="file" accept=".json,application/json" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleRestore(f); }} />
      <input ref={goodreadsInput} type="file" accept=".csv,text/csv" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleGoodreads(f); }} />
    </div>
  );
}
