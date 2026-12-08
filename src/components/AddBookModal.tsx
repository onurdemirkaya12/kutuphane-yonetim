import React, { useState, lazy, Suspense } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X, Plus, BookOpen, Search, Loader2, Camera, Zap, CheckCircle2, ScanSearch, ShoppingCart, Library as LibraryIcon, AlertTriangle, XCircle } from 'lucide-react';
import { useAppContext, AddBookResult } from '../context/AppContext';
import { Book, isOwned } from '../types';
// Barkod okuyucu kütüphanesi büyük; yalnızca kamera açılınca indirilir
const BarcodeScanner = lazy(() => import('./BarcodeScanner').then(m => ({ default: m.BarcodeScanner })));

interface AddBookModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type Mode = 'detail' | 'bulk' | 'check';

interface FoundInfo {
  title: string;
  author: string;
  pageCount: string;
  description: string;
  category: string;
  coverImageUrl: string;
}

const COVER_COLORS = ['bg-red-800', 'bg-blue-800', 'bg-emerald-800', 'bg-amber-800', 'bg-purple-800', 'bg-stone-800'];
const randomColor = () => COVER_COLORS[Math.floor(Math.random() * COVER_COLORS.length)];

const STATUS_LABEL: Record<Book['status'], string> = {
  'want-to-read': 'Okunacak',
  'reading': 'Okunuyor',
  'completed': 'Okundu',
};

const RESULT_LABEL: Record<AddBookResult, { text: string; tone: 'ok' | 'info' | 'warn' }> = {
  added: { text: 'Eklendi', tone: 'ok' },
  incremented: { text: 'Zaten vardı, adedi artırıldı', tone: 'info' },
  converted: { text: 'İstek listesinden kütüphaneye taşındı', tone: 'ok' },
  exists: { text: 'Zaten kayıtlı, eklenmedi', tone: 'info' },
  error: { text: 'Eklenemedi', tone: 'warn' },
};

/** Google Books, bulamazsa Open Library: ikisi de ücretsiz ve anahtarsız */
async function fetchBookInfo(cleanIsbn: string): Promise<FoundInfo | null> {
  const gbResponse = await fetch(`https://www.googleapis.com/books/v1/volumes?q=isbn:${cleanIsbn}`);
  if (gbResponse.ok) {
    const gbData = await gbResponse.json();
    if (gbData.items && gbData.items.length > 0) {
      const v = gbData.items[0].volumeInfo;
      return {
        title: v.title || '',
        author: v.authors ? v.authors.join(', ') : '',
        pageCount: v.pageCount ? v.pageCount.toString() : '',
        description: v.description || '',
        category: (v.categories && v.categories.length > 0) ? v.categories.join(', ') : '',
        coverImageUrl: v.imageLinks?.thumbnail ? v.imageLinks.thumbnail.replace('http:', 'https:') : '',
      };
    }
  }

  const olResponse = await fetch(`https://openlibrary.org/search.json?isbn=${cleanIsbn}`);
  if (olResponse.ok) {
    const olData = await olResponse.json();
    if (olData.docs && olData.docs.length > 0) {
      const d = olData.docs[0];
      return {
        title: d.title || '',
        author: d.author_name ? d.author_name.join(', ') : '',
        pageCount: d.number_of_pages_median ? d.number_of_pages_median.toString() : '',
        description: d.first_publish_year ? `İlk basım yılı: ${d.first_publish_year}` : '',
        category: (d.subject && d.subject.length > 0) ? d.subject[0] : '',
        coverImageUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : '',
      };
    }
  }
  return null;
}

const cleanIsbnOf = (value: string) => value.replace(/[- ]/g, '');

export function AddBookModal({ isOpen, onClose }: AddBookModalProps) {
  const { addBook, findBook } = useAppContext();
  const [isbn, setIsbn] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [pageCount, setPageCount] = useState('');
  const [description, setDescription] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [category, setCategory] = useState('');
  const [itemType, setItemType] = useState<'book' | 'magazine' | 'comic'>('book');
  const [isSearchingIsbn, setIsSearchingIsbn] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('detail');
  const [toWishlist, setToWishlist] = useState(false);
  const [scannedBooks, setScannedBooks] = useState<(Omit<Book, 'id'> & { result?: AddBookResult; key: number })[]>([]);
  // "Bende var mı?" sonucu
  const [checkResult, setCheckResult] = useState<{ isbn: string; info: FoundInfo | null; existing: Book | null; added?: AddBookResult } | null>(null);

  const isBulkMode = mode === 'bulk';

  // Detaylı eklemede: formdaki kitap zaten kayıtlı mı?
  const existingForForm = mode === 'detail' && (isbn.trim() || title.trim())
    ? findBook({ isbn, title, author })
    : null;

  const buildPayload = (info: FoundInfo, cleanIsbn: string, owned: boolean): Omit<Book, 'id'> => ({
    title: info.title || 'İsimsiz Kitap',
    author: info.author || 'Bilinmeyen Yazar',
    status: 'want-to-read',
    isFavorite: false,
    coverColor: randomColor(),
    readPages: 0,
    addedAt: Date.now(),
    ...(info.pageCount && { pageCount: parseInt(info.pageCount, 10) }),
    ...(info.description && { description: info.description }),
    ...(info.category && { category: info.category }),
    ...(info.coverImageUrl && { coverImageUrl: info.coverImageUrl }),
    ...(cleanIsbn && { isbn: cleanIsbn }),
    ...(!owned && { owned: false }),
    itemType,
  });

  const handleIsbnSearch = async (overrideIsbn?: string) => {
    const isbnToSearch = typeof overrideIsbn === 'string' ? overrideIsbn : isbn;
    if (!isbnToSearch.trim()) return;
    const cleanIsbn = cleanIsbnOf(isbnToSearch);

    // Kontrol modunda önce kendi kütüphanene bak: internet gerekmeden anında cevap
    if (mode === 'check') {
      const existing = findBook({ isbn: cleanIsbn });
      if (existing) {
        setCheckResult({ isbn: cleanIsbn, info: null, existing });
        setIsbn('');
        return;
      }
    }

    setIsSearchingIsbn(true);
    try {
      const foundBook = await fetchBookInfo(cleanIsbn);

      if (mode === 'check') {
        // ISBN'siz eklenmiş kitaplar için başlık + yazar ile de bak
        const existing = foundBook ? findBook({ title: foundBook.title, author: foundBook.author }) : null;
        setCheckResult({ isbn: cleanIsbn, info: foundBook, existing });
        setIsbn('');
        return;
      }

      if (foundBook) {
        if (isBulkMode) {
          const bookPayload = buildPayload(foundBook, cleanIsbn, !toWishlist);
          const key = Date.now();
          setScannedBooks(prev => [{ ...bookPayload, key }, ...prev]);
          setIsbn('');
          const result = await addBook(bookPayload);
          setScannedBooks(prev => prev.map(b => (b.key === key ? { ...b, result } : b)));
        } else {
          setTitle(foundBook.title);
          setAuthor(foundBook.author);
          setPageCount(foundBook.pageCount);
          setDescription(foundBook.description);
          setCategory(foundBook.category);
          setCoverImageUrl(foundBook.coverImageUrl);
        }
      } else {
        alert('Bu ISBN numarasına ait kitap bulunamadı.');
      }
    } catch (error) {
      console.error('ISBN araması başarısız:', error);
      if (mode === 'check') {
        setCheckResult({ isbn: cleanIsbn, info: null, existing: null });
      } else {
        alert('Arama sırasında bir hata oluştu.');
      }
    } finally {
      setIsSearchingIsbn(false);
    }
  };

  const addFromCheck = async (owned: boolean) => {
    if (!checkResult?.info) return;
    const result = await addBook(buildPayload(checkResult.info, checkResult.isbn, owned));
    setCheckResult(prev => (prev ? { ...prev, added: result } : prev));
  };

  const resetForm = () => {
    setIsbn('');
    setTitle('');
    setAuthor('');
    setPageCount('');
    setDescription('');
    setCategory('');
    setCoverImageUrl('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !author.trim()) return;

    const bookPayload: Omit<Book, 'id'> = {
      title: title.trim(),
      author: author.trim(),
      status: 'want-to-read',
      isFavorite: false,
      coverColor: randomColor(),
      readPages: 0,
      addedAt: Date.now(),
      itemType
    };

    if (pageCount) bookPayload.pageCount = parseInt(pageCount, 10);
    if (description.trim()) bookPayload.description = description.trim();
    if (category.trim()) bookPayload.category = category.trim();
    if (coverImageUrl) bookPayload.coverImageUrl = coverImageUrl;
    if (isbn.trim()) bookPayload.isbn = cleanIsbnOf(isbn.trim());
    if (toWishlist) bookPayload.owned = false;

    addBook(bookPayload);
    resetForm();
    onClose();
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setCheckResult(null);
  };

  if (!document.body) return null;

  const segmentBtn = (active: boolean, accent = false) =>
    `flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-lg transition-colors ${active
      ? (accent ? 'bg-amber-500 text-white shadow-sm' : 'bg-white dark:bg-[#0B0C10] text-stone-900 dark:text-stone-100 shadow-sm')
      : 'text-stone-500 hover:text-stone-700 dark:hover:text-stone-300'}`;

  const wishlistToggle = (
    <div className="flex bg-stone-100 dark:bg-[#151820] p-1 rounded-xl">
      <button type="button" onClick={() => setToWishlist(false)} className={segmentBtn(!toWishlist)}>
        <LibraryIcon size={16} /> Kütüphaneme
      </button>
      <button type="button" onClick={() => setToWishlist(true)} className={segmentBtn(toWishlist, true)}>
        <ShoppingCart size={16} /> İstek listeme
      </button>
    </div>
  );

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <React.Fragment>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-stone-900/40 dark:bg-black/60 backdrop-blur-sm z-40"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="fixed inset-0 md:inset-auto md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 w-full md:max-w-lg bg-white dark:bg-[#1A1E29] md:rounded-2xl shadow-2xl z-50 overflow-hidden border-0 md:border border-stone-200 dark:border-white/10 flex flex-col h-full md:max-h-[90vh]"
          >
            <div className="p-4 md:p-6 border-b border-stone-100 dark:border-white/5 flex items-center justify-between bg-stone-50/50 dark:bg-[#0B0C10]/50 shrink-0 mt-[env(safe-area-inset-top)]">
              <h2 className="text-xl font-serif font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <BookOpen size={20} className="text-amber-500" />
                Kitap Ekle
              </h2>
              <button
                onClick={onClose}
                className="p-2 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 hover:bg-stone-200 dark:hover:bg-white/5 rounded-xl transition-colors"
              >
                <X size={20} />
              </button>
            </div>

            <div className="px-6 pt-4 border-b border-stone-100 dark:border-white/5 bg-stone-50/50 dark:bg-[#0B0C10]/50 shrink-0">
              <div className="flex gap-2 mb-4">
                {([['book', 'Kitap'], ['magazine', 'Dergi'], ['comic', 'Çizgi Roman']] as const).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setItemType(value)}
                    className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors ${itemType === value ? 'bg-amber-500 text-white shadow-sm' : 'bg-stone-200 dark:bg-[#151820] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-6 overflow-y-auto">
              <div className="flex bg-stone-100 dark:bg-[#151820] p-1 rounded-xl mb-4">
                <button type="button" onClick={() => switchMode('detail')} className={segmentBtn(mode === 'detail')}>
                  <Plus size={16} />
                  <span>Detaylı<span className="hidden sm:inline"> Ekle</span></span>
                </button>
                <button type="button" onClick={() => switchMode('bulk')} className={segmentBtn(mode === 'bulk', true)}>
                  <Zap size={16} />
                  <span>Hızlı<span className="hidden sm:inline"> Çoklu</span></span>
                </button>
                <button type="button" onClick={() => switchMode('check')} className={segmentBtn(mode === 'check', true)}>
                  <ScanSearch size={16} />
                  Bende Var mı?
                </button>
              </div>

              {mode !== 'check' && <div className="mb-4">{wishlistToggle}</div>}
              {mode === 'check' && (
                <p className="text-xs text-stone-500 dark:text-stone-400 mb-4">
                  Kitapçıda barkodu okut ya da ISBN yaz: kitabın sende olup olmadığını söyler, hiçbir şey eklemez.
                </p>
              )}

              <div className="mb-6 p-4 bg-stone-50 dark:bg-[#151820] rounded-xl border border-stone-200 dark:border-white/5 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-2">
                    {mode === 'check'
                      ? 'Barkodu okut veya ISBN yaz'
                      : isBulkMode
                        ? `${itemType === 'magazine' ? 'Dergileri' : itemType === 'comic' ? 'Çizgi Romanları' : 'Kitapları'} Arka Arkaya Tarayın`
                        : `${itemType === 'magazine' ? 'ISSN' : itemType === 'comic' ? 'ISBN / Barkod' : 'ISBN'} ile Otomatik Doldur`}
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setIsScannerOpen(!isScannerOpen)}
                      className={`p-2 rounded-xl border transition-colors flex items-center justify-center ${isScannerOpen ? 'bg-amber-100 border-amber-200 text-amber-700 dark:bg-amber-900/30 dark:border-amber-800 dark:text-amber-500' : 'bg-white dark:bg-[#0B0C10] border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-white/5'}`}
                      title="Kamera ile Tara"
                    >
                      <Camera size={20} />
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      value={isbn}
                      onChange={(e) => setIsbn(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleIsbnSearch();
                        }
                      }}
                      className="flex-1 min-w-0 px-4 py-2 bg-white dark:bg-[#0B0C10] border border-stone-200 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-500 dark:text-stone-200"
                      placeholder={itemType === 'magazine' ? 'Örn: 1234-5678' : 'Örn: 9780140449136'}
                    />
                    <button
                      type="button"
                      onClick={() => handleIsbnSearch()}
                      disabled={isSearchingIsbn || !isbn.trim()}
                      className="flex items-center justify-center gap-2 bg-stone-200 dark:bg-white/10 text-stone-700 dark:text-stone-200 px-3 sm:px-4 py-2 rounded-xl hover:bg-stone-300 dark:hover:bg-white/20 transition-colors disabled:opacity-50 shrink-0"
                    >
                      {isSearchingIsbn ? <Loader2 size={18} className="animate-spin shrink-0" /> : <Search size={18} className="shrink-0" />}
                      <span>{mode === 'check' ? 'Kontrol' : 'Bul'}</span>
                    </button>
                  </div>
                </div>

                {isScannerOpen && (
                  <div className="animate-in fade-in slide-in-from-top-2 duration-300">
                    <Suspense fallback={<div className="w-full min-h-[250px] rounded-xl bg-stone-900 flex items-center justify-center"><Loader2 className="animate-spin text-stone-500" /></div>}>
                    <BarcodeScanner
                      onResult={(result) => {
                        setIsbn(result);
                        if (mode === 'detail') {
                          setIsScannerOpen(false);
                        }
                        handleIsbnSearch(result);
                      }}
                    />
                    </Suspense>
                  </div>
                )}
              </div>

              {mode === 'check' ? (
                <CheckResultCard result={checkResult} onAdd={addFromCheck} />
              ) : !isBulkMode ? (
                <form onSubmit={handleSubmit} className="space-y-4">
                  {existingForForm && (
                    <div className="flex gap-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-900/40 text-sm text-amber-800 dark:text-amber-300">
                      <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                      <div>
                        <p className="font-medium">
                          {isOwned(existingForForm) ? 'Bu kitap zaten kütüphanende.' : 'Bu kitap istek listende.'}
                        </p>
                        <p className="text-xs mt-1 opacity-90">
                          "{existingForForm.title}" · {STATUS_LABEL[existingForForm.status] || 'Okunacak'}
                          {isOwned(existingForForm) && ` · ${existingForForm.quantity || 1} adet`}
                          {' — '}
                          {isOwned(existingForForm)
                            ? (toWishlist ? 'tekrar eklenmez.' : 'eklersen adedi 1 artar.')
                            : (toWishlist ? 'tekrar eklenmez.' : 'eklersen kütüphanene taşınır.')}
                        </p>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">{itemType === 'magazine' ? 'Dergi Adı' : itemType === 'comic' ? 'Çizgi Roman Adı' : 'Kitap Adı'} *</label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full px-4 py-3 bg-stone-50 dark:bg-[#0B0C10] border border-stone-200 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-500 dark:text-stone-200 transition-shadow"
                      placeholder="Örn: Suç ve Ceza"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Yazar *</label>
                    <input
                      type="text"
                      required
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      className="w-full px-4 py-3 bg-stone-50 dark:bg-[#0B0C10] border border-stone-200 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-500 dark:text-stone-200 transition-shadow"
                      placeholder="Örn: Dostoyevski"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Kategori (İsteğe Bağlı)</label>
                    <input
                      type="text"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-4 py-3 bg-stone-50 dark:bg-[#0B0C10] border border-stone-200 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-500 dark:text-stone-200 transition-shadow"
                      placeholder="Örn: Edebiyat, Psikoloji"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Sayfa Sayısı (İsteğe Bağlı)</label>
                    <input
                      type="number"
                      value={pageCount}
                      onChange={(e) => setPageCount(e.target.value)}
                      className="w-full px-4 py-3 bg-stone-50 dark:bg-[#0B0C10] border border-stone-200 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-500 dark:text-stone-200 transition-shadow"
                      placeholder="Örn: 687"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Açıklama / Konu (İsteğe Bağlı)</label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={3}
                      className="w-full px-4 py-3 bg-stone-50 dark:bg-[#0B0C10] border border-stone-200 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-500 dark:text-stone-200 transition-shadow resize-none"
                      placeholder={itemType === 'magazine' ? 'Dergi hakkında kısa bir bilgi...' : itemType === 'comic' ? 'Çizgi roman hakkında kısa bir bilgi...' : 'Kitap hakkında kısa bir bilgi...'}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Kapak Görseli URL (İsteğe Bağlı)</label>
                    <input
                      type="url"
                      value={coverImageUrl}
                      onChange={(e) => setCoverImageUrl(e.target.value)}
                      className="w-full px-4 py-3 bg-stone-50 dark:bg-[#0B0C10] border border-stone-200 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-500 dark:text-stone-200 transition-shadow"
                      placeholder="Örn: https://ornek.com/kapak.jpg"
                    />
                    <p className="text-xs text-stone-500 mt-1">İnternette bulduğunuz bir görselin bağlantısını kopyalayıp buraya yapıştırabilirsiniz.</p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">{itemType === 'magazine' ? 'ISSN (İsteğe Bağlı)' : itemType === 'comic' ? 'ISBN / Barkod (İsteğe Bağlı)' : 'ISBN (İsteğe Bağlı)'}</label>
                    <input
                      type="text"
                      value={isbn}
                      onChange={(e) => setIsbn(e.target.value)}
                      className="w-full px-4 py-3 bg-stone-50 dark:bg-[#0B0C10] border border-stone-200 dark:border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-stone-500 dark:text-stone-200 transition-shadow"
                      placeholder={itemType === 'magazine' ? 'Örn: 1234-5678' : 'Örn: 9780140449136'}
                    />
                    <p className="text-xs text-stone-500 mt-1">Bu bilgiyi girmek, ileride Excel çıktısı alırken eşleştirmenizi kolaylaştırır.</p>
                  </div>

                  <div className="pt-4 pb-2">
                    <button
                      type="submit"
                      disabled={!title.trim() || !author.trim()}
                      className="w-full flex items-center justify-center gap-2 bg-stone-900 dark:bg-stone-100 text-stone-50 dark:text-stone-900 py-3 px-4 rounded-xl font-medium hover:bg-stone-800 dark:hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      {toWishlist ? <ShoppingCart size={20} /> : <Plus size={20} />}
                      {toWishlist ? 'İstek Listeme Ekle' : 'Kütüphaneye Ekle'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3">
                  <h3 className="text-sm font-medium text-stone-500 dark:text-stone-400 px-1">Bu Oturumda Taranan ({scannedBooks.length})</h3>
                  {scannedBooks.length === 0 ? (
                    <div className="py-8 text-center text-stone-400 dark:text-stone-500 border border-dashed border-stone-200 dark:border-white/10 rounded-xl">
                      Henüz kitap taranmadı. Taradığınız kitaplar doğrudan {toWishlist ? 'istek listenize' : 'kütüphanenize'} eklenecektir.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {scannedBooks.map((book) => {
                        const label = book.result ? RESULT_LABEL[book.result] : null;
                        return (
                          <div key={book.key} className="flex items-center gap-3 p-3 bg-white dark:bg-[#0B0C10] border border-stone-200 dark:border-white/5 rounded-xl animate-in slide-in-from-top-2">
                            <div className="w-10 h-14 rounded overflow-hidden shrink-0 bg-stone-100 dark:bg-stone-800">
                              {book.coverImageUrl ? (
                                <img src={book.coverImageUrl} alt={book.title} className="w-full h-full object-cover" />
                              ) : (
                                <div className={`w-full h-full ${book.coverColor}`} />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <h4 className="font-medium text-stone-900 dark:text-stone-100 truncate">{book.title}</h4>
                              <p className="text-sm text-stone-500 truncate">{book.author}</p>
                              {label && (
                                <p className={`text-xs mt-0.5 ${label.tone === 'ok' ? 'text-emerald-600 dark:text-emerald-400' : label.tone === 'info' ? 'text-amber-600 dark:text-amber-400' : 'text-red-500'}`}>
                                  {label.text}
                                </p>
                              )}
                            </div>
                            {!book.result ? (
                              <Loader2 className="text-stone-400 animate-spin shrink-0" size={20} />
                            ) : book.result === 'error' ? (
                              <XCircle className="text-red-500 shrink-0" size={20} />
                            ) : book.result === 'added' || book.result === 'converted' ? (
                              <CheckCircle2 className="text-emerald-500 shrink-0" size={20} />
                            ) : (
                              <AlertTriangle className="text-amber-500 shrink-0" size={20} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </React.Fragment>
      )}
    </AnimatePresence>,
    document.body
  );
}

function CheckResultCard({
  result,
  onAdd,
}: {
  result: { isbn: string; info: FoundInfo | null; existing: Book | null; added?: AddBookResult } | null;
  onAdd: (owned: boolean) => void;
}) {
  if (!result) {
    return (
      <div className="py-8 text-center text-stone-400 dark:text-stone-500 border border-dashed border-stone-200 dark:border-white/10 rounded-xl text-sm px-4">
        Sonuç burada görünecek.
      </div>
    );
  }

  const { existing, info, added } = result;

  if (existing) {
    const owned = isOwned(existing);
    return (
      <div className={`p-5 rounded-2xl border ${owned ? 'bg-emerald-50 dark:bg-emerald-900/10 border-emerald-200 dark:border-emerald-900/40' : 'bg-amber-50 dark:bg-amber-900/10 border-amber-200 dark:border-amber-900/40'}`}>
        <p className={`text-lg font-semibold flex items-center gap-2 ${owned ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
          {owned ? <CheckCircle2 size={22} /> : <ShoppingCart size={22} />}
          {owned ? 'Evet, bu kitap sende var' : 'İstek listende, henüz almadın'}
        </p>
        <div className="flex gap-3 mt-4">
          <div className="w-12 h-16 rounded overflow-hidden shrink-0 bg-stone-200 dark:bg-stone-800">
            {existing.coverImageUrl ? <img src={existing.coverImageUrl} alt="" className="w-full h-full object-cover" /> : <div className={`w-full h-full ${existing.coverColor || 'bg-stone-800'}`} />}
          </div>
          <div className="min-w-0 text-sm">
            <p className="font-medium text-stone-900 dark:text-stone-100 truncate">{existing.title}</p>
            <p className="text-stone-500 truncate">{existing.author}</p>
            {owned && (
              <p className="text-xs text-stone-500 mt-1">
                {STATUS_LABEL[existing.status] || 'Okunacak'} · {existing.quantity || 1} adet
                {existing.loanedTo ? ` · ödünçte: ${existing.loanedTo}` : ''}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 rounded-2xl border bg-stone-50 dark:bg-[#151820] border-stone-200 dark:border-white/10">
      <p className="text-lg font-semibold flex items-center gap-2 text-stone-800 dark:text-stone-100">
        <XCircle size={22} className="text-stone-400" /> Hayır, kütüphanende yok
      </p>
      {info ? (
        <>
          <div className="flex gap-3 mt-4">
            <div className="w-12 h-16 rounded overflow-hidden shrink-0 bg-stone-200 dark:bg-stone-800">
              {info.coverImageUrl && <img src={info.coverImageUrl} alt="" className="w-full h-full object-cover" />}
            </div>
            <div className="min-w-0 text-sm">
              <p className="font-medium text-stone-900 dark:text-stone-100">{info.title}</p>
              <p className="text-stone-500">{info.author}</p>
            </div>
          </div>
          {added ? (
            <p className="mt-4 text-sm font-medium text-emerald-600 dark:text-emerald-400">{RESULT_LABEL[added].text}.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 mt-4">
              <button onClick={() => onAdd(false)} className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-sm font-medium bg-amber-500 text-white hover:bg-amber-600 transition-colors">
                <ShoppingCart size={16} /> İstek listeme
              </button>
              <button onClick={() => onAdd(true)} className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-sm font-medium bg-stone-900 dark:bg-white text-white dark:text-stone-900 hover:opacity-90 transition-opacity">
                <Plus size={16} /> Satın aldım
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-stone-500 mt-2">ISBN {result.isbn} için kitap bilgisi de bulunamadı.</p>
      )}
    </div>
  );
}
