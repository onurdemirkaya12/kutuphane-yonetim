import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { useAppContext } from '../context/AppContext';
import { Users, Eye, LogOut, Search, RefreshCw, KeyRound, Download, Trash2, Loader2, ShieldCheck, MailWarning, BookOpen, StickyNote, UserX } from 'lucide-react';
import { ADMIN_EMAIL } from '../config/admin';
import { downloadBlob, normalizeTr, toLocalDateStr } from '../lib/utils';
import { fetchUserCounts, fetchUserBackup, deleteUserData, removeUserRecord } from '../lib/adminTools';

interface UserData {
  id: string;
  email: string;
  lastLogin?: string;
  createdAt?: string;
  emailVerified?: boolean;
  profile?: { name?: string };
}

type SortKey = 'lastLogin' | 'createdAt' | 'email' | 'books';

const formatDate = (iso?: string, withTime = false) => {
  if (!iso) return 'Bilinmiyor';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Bilinmiyor';
  return withTime ? d.toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' }) : d.toLocaleDateString('tr-TR', { dateStyle: 'medium' });
};

export function Admin({ onChangeView }: { onChangeView?: (view: 'overview' | 'library' | 'notes' | 'profile' | 'admin') => void }) {
  const { user, viewingUserId, setViewingUserId } = useAppContext();
  const [users, setUsers] = useState<UserData[]>([]);
  const [counts, setCounts] = useState<Record<string, { books: number; notes: number }>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('lastLogin');
  const [busy, setBusy] = useState<string | null>(null); // "işlem:uid"
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const isAdmin = !!user && user.email === ADMIN_EMAIL;

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const snapshot = await getDocs(collection(db, 'users'));
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() })) as UserData[];
      setUsers(list);
      // Sayılar ayrı ayrı gelir; liste beklemeden görünür
      list.forEach(u => {
        fetchUserCounts(u.id)
          .then(c => setCounts(prev => ({ ...prev, [u.id]: c })))
          .catch(e => console.error('Sayım alınamadı:', e));
      });
    } catch (error) {
      console.error("Kullanıcılar alınırken hata:", error);
      setMessage({ ok: false, text: 'Kullanıcı listesi alınamadı.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) loadUsers();
  }, [isAdmin, loadUsers]);

  const visibleUsers = useMemo(() => {
    const q = normalizeTr(search);
    const filtered = users.filter(u => !q || normalizeTr(`${u.email} ${u.profile?.name || ''}`).includes(q));
    return filtered.sort((a, b) => {
      // Yönetici hesabı her zaman en üstte
      if (a.email === ADMIN_EMAIL) return -1;
      if (b.email === ADMIN_EMAIL) return 1;
      if (sortBy === 'email') return (a.email || '').localeCompare(b.email || '', 'tr');
      if (sortBy === 'books') return (counts[b.id]?.books ?? -1) - (counts[a.id]?.books ?? -1);
      const key = sortBy === 'createdAt' ? 'createdAt' : 'lastLogin';
      return (Date.parse(b[key] || '') || 0) - (Date.parse(a[key] || '') || 0);
    });
  }, [users, search, sortBy, counts]);

  const totals = useMemo(() => ({
    users: users.length,
    unverified: users.filter(u => u.emailVerified === false).length,
    books: Object.values(counts).reduce((sum: number, c: { books: number }) => sum + c.books, 0),
  }), [users, counts]);

  if (!isAdmin) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-stone-500">Bu sayfaya erişim yetkiniz yok.</p>
      </div>
    );
  }

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setMessage(null);
    try {
      await fn();
    } catch (e: any) {
      console.error(e);
      setMessage({ ok: false, text: e?.message || 'İşlem başarısız oldu.' });
    } finally {
      setBusy(null);
    }
  };

  const handlePasswordReset = (u: UserData) => {
    if (!window.confirm(`${u.email} adresine şifre sıfırlama bağlantısı gönderilsin mi?\n\nKullanıcı bağlantıya tıklayıp yeni şifresini kendisi belirler; sen şifreyi görmezsin.`)) return;
    run(`reset:${u.id}`, async () => {
      await sendPasswordResetEmail(auth, u.email);
      setMessage({ ok: true, text: `${u.email} adresine şifre sıfırlama bağlantısı gönderildi.` });
    });
  };

  const downloadBackup = async (u: UserData) => {
    const backup = await fetchUserBackup(u.id);
    const safeName = u.email.replace(/[^a-z0-9._-]/gi, '_');
    downloadBlob(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }), `yedek_${safeName}_${toLocalDateStr()}.json`);
    return backup;
  };

  const handleBackup = (u: UserData) => run(`backup:${u.id}`, async () => {
    const b = await downloadBackup(u);
    setMessage({ ok: true, text: `${u.email} yedeği indirildi: ${b.books.length} kitap, ${b.notes.length} not, ${b.shelves.length} raf.` });
  });

  const handleDelete = (u: UserData) => {
    const c = counts[u.id];
    const typed = window.prompt(
      `${u.email} kullanıcısının TÜM kitapları${c ? ` (${c.books})` : ''}, notları${c ? ` (${c.notes})` : ''}, rafları ve okuma geçmişi KALICI olarak silinecek. Bu işlem geri alınamaz.\n\n` +
      `Giriş hesabı silinmez (o yalnızca Firebase Console → Authentication'dan silinebilir).\n\n` +
      `Onaylamak için kullanıcının e-posta adresini yaz:`
    );
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== u.email.toLowerCase()) {
      setMessage({ ok: false, text: 'E-posta eşleşmedi, hiçbir şey silinmedi.' });
      return;
    }
    const withBackup = window.confirm('Silmeden önce bu kullanıcının yedeği indirilsin mi? (Önerilir)\n\nTamam = önce yedek indir, İptal = yedeksiz sil');
    run(`delete:${u.id}`, async () => {
      if (withBackup) await downloadBackup(u);
      const n = await deleteUserData(u.id);
      if (viewingUserId === u.id) setViewingUserId(null);
      setCounts(prev => ({ ...prev, [u.id]: { books: 0, notes: 0 } }));
      setMessage({ ok: true, text: `${u.email} kullanıcısının ${n} kaydı silindi${withBackup ? ' (önce yedeği indirildi)' : ''}.` });
    });
  };

  const handleRemove = (u: UserData) => {
    const c = counts[u.id];
    const hasData = !!c && (c.books > 0 || c.notes > 0);
    const ok = window.confirm(
      `${u.email} yönetim panelindeki listeden kaldırılsın mı?

` +
      `Bu, giriş hesabı Firebase Console'dan silinmiş kullanıcıları listeden temizlemek içindir. ` +
      `Giriş hesabı hâlâ duruyorsa ve kişi tekrar giriş yaparsa listede yeniden görünür.` +
      (hasData ? `

DİKKAT: Bu kullanıcının ${c.books} kitabı ve ${c.notes} notu var; bunlar silinmez. Onları da silmek istiyorsan önce "Verilerini Sil" butonunu kullan.` : '')
    );
    if (!ok) return;
    run(`remove:${u.id}`, async () => {
      await removeUserRecord(u.id);
      if (viewingUserId === u.id) setViewingUserId(null);
      setUsers(prev => prev.filter(x => x.id !== u.id));
      setMessage({ ok: true, text: `${u.email} listeden kaldırıldı.` });
    });
  };

  const iconBtn = "flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 whitespace-nowrap";

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto h-full space-y-6 pb-24 md:pb-8">
      <div className="flex items-center gap-4 mb-2">
        <div className="w-12 h-12 bg-amber-500 text-white rounded-xl flex items-center justify-center shadow-lg">
          <Users size={24} />
        </div>
        <div>
          <h1 className="text-3xl font-serif font-bold text-stone-900 dark:text-stone-100">Yönetim Paneli</h1>
          <p className="text-stone-500">Tüm kullanıcıları görüntüleyin ve kütüphanelerini yönetin.</p>
        </div>
      </div>

      {viewingUserId && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 p-4 rounded-xl flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Eye size={20} />
            <span className="font-medium">Şu anda başka bir kullanıcının kütüphanesini görüntülüyorsunuz.</span>
          </div>
          <button
            onClick={() => setViewingUserId(null)}
            className="flex items-center gap-2 px-4 py-2 bg-amber-500 text-white rounded-lg hover:bg-amber-600 transition-colors"
          >
            <LogOut size={16} />
            Kendi Kütüphaneme Dön
          </button>
        </div>
      )}

      {/* Özet */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'Kullanıcı', value: totals.users },
          { label: 'Doğrulanmamış', value: totals.unverified },
          { label: 'Toplam kitap kaydı', value: totals.books },
        ].map(s => (
          <div key={s.label} className="glass-panel rounded-2xl p-4">
            <p className="text-2xl font-bold text-stone-900 dark:text-stone-100">{s.value}</p>
            <p className="text-xs text-stone-500">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="glass-panel p-4 sm:p-6 rounded-3xl">
        <div className="flex flex-col sm:flex-row gap-3 mb-4">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="E-posta veya ada göre ara..."
              className="w-full pl-9 pr-3 py-2.5 bg-white dark:bg-[#1A1E29] border border-stone-200 dark:border-white/10 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 dark:text-stone-200"
            />
          </div>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as SortKey)}
            className="px-3 py-2.5 bg-white dark:bg-[#1A1E29] border border-stone-200 dark:border-white/10 rounded-xl text-sm dark:text-stone-200"
          >
            <option value="lastLogin">Son girişe göre</option>
            <option value="createdAt">Kayıt tarihine göre</option>
            <option value="books">Kitap sayısına göre</option>
            <option value="email">E-postaya göre (A-Z)</option>
          </select>
          <button onClick={loadUsers} disabled={loading} className={`${iconBtn} justify-center bg-stone-100 dark:bg-white/5 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-white/10 py-2.5`} title="Listeyi yenile">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Yenile
          </button>
        </div>

        {message && (
          <p className={`mb-4 text-sm font-medium ${message.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>{message.text}</p>
        )}

        {loading && users.length === 0 ? (
          <p className="text-stone-500 text-center py-8">Yükleniyor...</p>
        ) : visibleUsers.length === 0 ? (
          <p className="text-stone-500 text-center py-8">Aramaya uyan kullanıcı yok.</p>
        ) : (
          <div className="space-y-3">
            {visibleUsers.map(u => {
              const self = u.email === ADMIN_EMAIL;
              const c = counts[u.id];
              const isBusy = (op: string) => busy === `${op}:${u.id}`;
              return (
                <div
                  key={u.id}
                  className={`p-4 rounded-xl border ${viewingUserId === u.id ? 'border-amber-500 bg-amber-500/5' : 'border-stone-200 dark:border-stone-800 bg-white/50 dark:bg-black/20'}`}
                >
                  <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-stone-900 dark:text-white flex flex-wrap items-center gap-2">
                        <span className="truncate">{u.email}</span>
                        {self && <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"><ShieldCheck size={12} /> Yönetici (Sen)</span>}
                        {u.emailVerified === false && <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"><MailWarning size={12} /> E-posta doğrulanmamış</span>}
                      </p>
                      {u.profile?.name && <p className="text-sm text-stone-600 dark:text-stone-400">{u.profile.name}</p>}
                      <p className="text-xs text-stone-500 mt-1 flex flex-wrap gap-x-3 gap-y-1">
                        <span>Son giriş: {formatDate(u.lastLogin, true)}</span>
                        <span>Kayıt: {formatDate(u.createdAt)}</span>
                        <span className="inline-flex items-center gap-1"><BookOpen size={12} /> {c ? c.books : '…'} kitap</span>
                        <span className="inline-flex items-center gap-1"><StickyNote size={12} /> {c ? c.notes : '…'} not</span>
                      </p>
                    </div>

                    {!self && (
                      <div className="flex flex-wrap gap-2 xl:shrink-0">
                        <button
                          onClick={() => { setViewingUserId(u.id); onChangeView?.('library'); }}
                          className={`${iconBtn} bg-stone-900 dark:bg-white text-white dark:text-stone-900 hover:opacity-90`}
                        >
                          <Eye size={14} /> Kütüphanesini Gör
                        </button>
                        <button onClick={() => handlePasswordReset(u)} disabled={!!busy} className={`${iconBtn} bg-stone-100 dark:bg-white/5 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-white/10`} title="Şifre sıfırlama bağlantısı gönder">
                          {isBusy('reset') ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />} Şifre Sıfırla
                        </button>
                        <button onClick={() => handleBackup(u)} disabled={!!busy} className={`${iconBtn} bg-stone-100 dark:bg-white/5 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-white/10`} title="Bu kullanıcının verisini JSON olarak indir">
                          {isBusy('backup') ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Yedek
                        </button>
                        <button onClick={() => handleDelete(u)} disabled={!!busy} className={`${iconBtn} bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40`} title="Kullanıcının tüm verisini sil">
                          {isBusy('delete') ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />} Verilerini Sil
                        </button>
                        <button onClick={() => handleRemove(u)} disabled={!!busy} className={`${iconBtn} bg-stone-100 dark:bg-white/5 text-stone-700 dark:text-stone-300 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 dark:hover:text-red-400`} title="Kullanıcıyı bu listeden kaldır (giriş hesabı silinmez)">
                          {isBusy('remove') ? <Loader2 size={14} className="animate-spin" /> : <UserX size={14} />} Listeden Kaldır
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-xs text-stone-400 dark:text-stone-500 mt-6">
          Bir kullanıcının giriş hesabını silmek veya dondurmak için: Firebase Console → Authentication → Users → kullanıcının satırındaki menü.
          Bu işlemler ücretsiz planda yalnızca oradan yapılabilir. Hesabı oradan sildikten sonra burada "Listeden Kaldır" ile kaydını da temizleyebilirsin.
        </p>
      </div>
    </div>
  );
}
