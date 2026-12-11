import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef, ReactNode } from 'react';
import {
  collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc, query, where, setDoc, getDoc,
  writeBatch, increment, arrayUnion, arrayRemove, deleteField, type FirestoreError,
} from 'firebase/firestore';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import { db, auth } from '../lib/firebase';
import { Book, Note, NoteKind, NoteUpdate, UserProfile, Shelf, ActivityLog, ReadingSession, ActivityMonthDoc, Challenge, isOwned } from '../types';
import { toLocalDateStr, normalizeTr } from '../lib/utils';
import { DEFAULT_DAILY_GOAL } from '../lib/habits';

export type Theme = 'light' | 'dark';

/** addBook sonucu: yeni mi eklendi, adedi mi arttı, istek listesinden mi taşındı, zaten var mıydı */
export type AddBookResult = 'added' | 'incremented' | 'converted' | 'exists' | 'error';

interface AppContextType {
  user: User | null;
  authLoading: boolean;
  logout: () => Promise<void>;
  /** Veriler sunucudan okunamıyor; ekranda cihazdaki kopya var */
  syncProblem: boolean;
  viewingUserId: string | null;
  setViewingUserId: (id: string | null) => void;
  /** Şu an görüntülenen kütüphanenin sahibi (kendi hesabın ya da yöneticinin baktığı kullanıcı) */
  targetUserId: string | null;
  /** Görüntülenen kütüphane sahibinin e-postası (yönetici başkasına bakarken gösterilir) */
  targetEmail: string | null;
  books: Book[];
  notes: Note[];
  userProfile: UserProfile;
  shelves: Shelf[];
  challenges: Challenge[];
  addChallenge: (challenge: Omit<Challenge, 'id' | 'createdAt'>) => Promise<void>;
  deleteChallenge: (id: string) => Promise<void>;
  activityLogs: ActivityLog[];
  readingSessions: ReadingSession[];
  /** Ham ay belgeleri (yedekleme için) */
  activityMonths: ActivityMonthDoc[];
  updateUserProfile: (profile: Partial<UserProfile>) => void;
  addShelf: (name: string, color: string) => void;
  deleteShelf: (id: string) => void;
  toggleBookInShelf: (shelfId: string, bookId: string) => void;
  logActivity: (type: ActivityLog['type'], count?: number) => void;
  /**
   * Okunan sayfayı güne yazar. Eksi değer yanlış girişi düzeltir (o günkü kayıttan
   * fazlası düşülmez). Gerçekten yazılan miktarı döndürür; geri almak için kullanılır.
   */
  logPages: (pages: number, bookId?: string, date?: string) => number;
  addReadingSession: (session: Omit<ReadingSession, 'id' | 'date'>) => void;
  theme: Theme;
  toggleTheme: () => void;
  findBook: (q: { isbn?: string; title?: string; author?: string }) => Book | null;
  addBook: (book: Omit<Book, 'id'>) => Promise<AddBookResult>;
  addNote: (content: string, bookId?: string, pageNumber?: number, kind?: NoteKind) => void;
  toggleFavoriteBook: (id: string) => void;
  toggleFavoriteNote: (id: string) => void;
  /**
   * Durumu değiştirir. Bitti'de endDate: sayı = o tarih, null = tarihsiz (daha önce okundu),
   * verilmezse kayıtlı tarih korunur, o da yoksa bugün yazılır.
   */
  updateBookStatus: (id: string, status: Book['status'], opts?: { endDate?: number | null }) => void;
  /** Kitapların durumunu topluca değiştirir; geri almak için önceki hallerini döndürür */
  setBooksStatus: (ids: string[], status: Book['status']) => Promise<BookStatusSnapshot[]>;
  restoreBookStatuses: (snapshots: BookStatusSnapshot[]) => Promise<void>;
  updateBook: (id: string, updates: Partial<Book>) => void;
  deleteBook: (id: string) => void;
  updateNote: (id: string, updates: NoteUpdate) => void;
  deleteNote: (id: string) => void;
  /** Silinen notu aynı kimlikle geri yazar (geri al) */
  restoreNote: (note: Note) => void;
  mergeDuplicates: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export interface BookStatusSnapshot { id: string; status: Book['status']; endDate?: number }

/** Firestore tek seferde en çok 500 yazma kabul eder */
const BATCH_LIMIT = 400;
async function inBatches<T>(items: T[], write: (batch: ReturnType<typeof writeBatch>, item: T) => void) {
  for (let i = 0; i < items.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    items.slice(i, i + BATCH_LIMIT).forEach(item => write(batch, item));
    await batch.commit();
  }
}

/** Okuma reddedilince yeniden bağlanma bekleme süreleri; sonuncudan sonra denenmez */
const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 15000, 30000, 30000, 30000];
/** Bu kadar üst üste ret olunca kullanıcı uyarılır (yaklaşık 7 saniye) */
const WARN_AFTER_FAILURES = 4;
/** Bağlantı bu süre sorunsuz kalınca düzelmiş sayılır */
const STABLE_MS = 3000;

const cleanIsbn = (isbn?: string) => (isbn || '').replace(/[- ]/g, '');
const monthOf = (date: string) => date.slice(0, 7); // YYYY-MM-DD → YYYY-MM
const activityDocId = (uid: string, month: string) => `${uid}_${month}`;

function readLocal<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw || raw === 'undefined') return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/**
 * Eski sürüm raf, profil, aktivite ve okuma oturumlarını yalnızca tarayıcıda
 * (localStorage) tutuyordu. Bu tarayıcıda o veriler varsa hesabına bir kez aktarılır.
 * Tek bir toplu yazma (batch) kullanılır: ya hepsi yazılır ya hiçbiri.
 * Tarayıcıdaki kopya silinmez, yedek olarak kalır.
 */
async function migrateLocalData(uid: string, email: string | null) {
  const profile = readLocal<UserProfile>('userProfile');
  const shelves = readLocal<Shelf[]>('shelves') || [];
  const logs = readLocal<ActivityLog[]>('activityLogs') || [];
  const sessions = readLocal<ReadingSession[]>('readingSessions') || [];

  if (!profile && shelves.length === 0 && logs.length === 0 && sessions.length === 0) return;

  const batch = writeBatch(db);

  if (profile) {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (!userSnap.data()?.profile && email) {
      // email ve lastLogin de yazılır: kullanıcı kaydı henüz yoksa kurallar bunları ister
      batch.set(doc(db, 'users', uid), {
        email,
        lastLogin: new Date().toISOString(),
        profile: {
          name: profile.name || 'Kitap Kurdu',
          yearlyGoal: Number(profile.yearlyGoal) || 50,
          joinDate: Number(profile.joinDate) || Date.now(),
          ...(profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
        },
      }, { merge: true });
    }
  }

  for (const s of shelves) {
    if (!s?.id || !s.name) continue;
    batch.set(doc(db, 'shelves', s.id), {
      userId: uid,
      name: s.name,
      color: s.color || 'bg-stone-500',
      bookIds: Array.isArray(s.bookIds) ? s.bookIds : [],
      createdAt: Number(s.createdAt) || Date.now(),
    }, { merge: true });
  }

  const months = new Map<string, { days: Record<string, Record<string, any>>; sessions: ReadingSession[] }>();
  const monthEntry = (m: string) => {
    if (!months.has(m)) months.set(m, { days: {}, sessions: [] });
    return months.get(m)!;
  };
  for (const log of logs) {
    if (!log?.date || !log.type || !log.count) continue;
    const day = (monthEntry(monthOf(log.date)).days[log.date] ||= {});
    day[log.type] = (day[log.type] || 0) + log.count;
  }
  for (const s of sessions) {
    if (!s?.date || !s.startTime) continue;
    monthEntry(monthOf(s.date)).sessions.push({
      id: s.id || `session_${s.startTime}`,
      date: s.date,
      startTime: s.startTime,
      endTime: s.endTime || s.startTime,
      durationMinutes: s.durationMinutes || 0,
      ...(s.bookId ? { bookId: s.bookId } : {}),
    });
  }
  for (const [month, data] of months) {
    const days: Record<string, Record<string, any>> = {};
    for (const [date, counts] of Object.entries(data.days)) {
      days[date] = {};
      for (const [type, count] of Object.entries(counts)) days[date][type] = increment(count as number);
    }
    batch.set(doc(db, 'activity', activityDocId(uid, month)), {
      userId: uid,
      month,
      ...(Object.keys(days).length ? { days } : {}),
      ...(data.sessions.length ? { sessions: arrayUnion(...data.sessions) } : {}),
    }, { merge: true });
  }

  await batch.commit();
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [theme, setTheme] = useState<Theme>('light');
  const [profileData, setProfileData] = useState<Partial<UserProfile> | null>(null);
  const [targetEmail, setTargetEmail] = useState<string | null>(null);
  const [shelves, setShelves] = useState<Shelf[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [activityMonths, setActivityMonths] = useState<ActivityMonthDoc[]>([]);

  const [syncProblem, setSyncProblem] = useState(false);
  const [listenRound, setListenRound] = useState(0); // artınca dinleyiciler yeniden kurulur
  const failedRounds = useRef(0);

  const targetUserId = user ? (viewingUserId || user.uid) : null;

  // Theme logic
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') as Theme | null;
    if (savedTheme) {
      setTheme(savedTheme);
      if (savedTheme === 'dark') document.documentElement.classList.add('dark');
    } else if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      setTheme('dark');
      document.documentElement.classList.add('dark');
    }
  }, []);

  const toggleTheme = () => {
    setTheme(prev => {
      const newTheme = prev === 'light' ? 'dark' : 'light';
      localStorage.setItem('theme', newTheme);
      if (newTheme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      return newTheme;
    });
  };

  // Auth Listener
  useEffect(() => {
    let wasSignedIn = false;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      // Çıkış yapılan sekme yenilenir. Firestore'da sunucuyla tek bir sekme konuşur;
      // oturumu kapanmış sekme bağlantıyı elinde tutarsa, oturumu açık olan diğer
      // sekmelerin okuma istekleri de "izin yok" hatası alır.
      if (!currentUser && wasSignedIn) {
        window.location.reload();
        return;
      }
      wasSignedIn = !!currentUser;

      // E-posta yeni doğrulandıysa oturum anahtarı hâlâ eski "doğrulanmamış"
      // bilgisini taşıyabilir; Firestore kuralları email_verified istediği için
      // veri dinleyicileri başlamadan önce anahtarı yenile.
      if (currentUser && currentUser.emailVerified) {
        try {
          const tokenResult = await currentUser.getIdTokenResult();
          if (tokenResult.claims.email_verified !== true) {
            await currentUser.getIdToken(true);
          }
        } catch (e) {
          console.error("Oturum anahtarı yenilenemedi:", e);
        }
      }

      setUser(currentUser);
      setAuthLoading(false);

      // Kullanıcı kaydı e-postası doğrulanmamış hesaplar için de tutulur;
      // böylece yönetim panelinde "doğrulanmamış" olarak görünürler.
      if (currentUser && currentUser.email) {
        try {
          const created = Date.parse(currentUser.metadata.creationTime || '');
          await setDoc(doc(db, 'users', currentUser.uid), {
            email: currentUser.email,
            lastLogin: new Date().toISOString(),
            emailVerified: currentUser.emailVerified,
            ...(Number.isFinite(created) ? { createdAt: new Date(created).toISOString() } : {}),
          }, { merge: true });
        } catch (e) {
          console.error("Error saving user data:", e);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  // Eski tarayıcı verilerini hesaba bir kez aktar
  useEffect(() => {
    if (!user || !user.emailVerified) return;
    const flagKey = `firestoreMigrated_${user.uid}`;
    if (localStorage.getItem(flagKey)) return;
    migrateLocalData(user.uid, user.email)
      .then(() => localStorage.setItem(flagKey, String(Date.now())))
      .catch(e => console.error("Tarayıcıdaki veriler hesaba aktarılamadı:", e));
  }, [user]);

  // Firebase Realtime Listeners
  useEffect(() => {
    if (!user || !user.emailVerified || !targetUserId) {
      setBooks([]);
      setNotes([]);
      setShelves([]);
      setChallenges([]);
      setActivityMonths([]);
      setProfileData(null);
      setTargetEmail(null);
      return;
    }

    // Reddedilen dinleyici bir daha veri almaz; site yenilenene kadar ekran eski kalırdı.
    // Bu yüzden artan aralıklarla hepsi yeniden kurulur.
    let roundFailed = false;
    let retryTimer: number | undefined;
    let stableTimer: number | undefined;

    const onError = (what: string) => (e: FirestoreError) => {
      console.error(`${what} okunamadı:`, e);
      if (roundFailed || (e.code !== 'permission-denied' && e.code !== 'unauthenticated')) return;
      roundFailed = true;
      clearTimeout(stableTimer);
      const failures = ++failedRounds.current;
      if (failures >= WARN_AFTER_FAILURES) setSyncProblem(true);
      const delay = RETRY_DELAYS_MS[failures - 1];
      if (delay !== undefined) retryTimer = window.setTimeout(() => setListenRound(r => r + 1), delay);
    };

    const onServerData = () => {
      if (roundFailed || stableTimer !== undefined) return;
      stableTimer = window.setTimeout(() => {
        failedRounds.current = 0;
        setSyncProblem(false);
      }, STABLE_MS);
    };

    const unsubscribers = [
      onSnapshot(query(collection(db, 'books'), where('userId', '==', targetUserId)), (snapshot) => {
        setBooks(snapshot.docs.map(d => ({ id: d.id, ...d.data() })) as Book[]);
      }, onError('Kitaplar')),

      onSnapshot(query(collection(db, 'notes'), where('userId', '==', targetUserId)), (snapshot) => {
        const notesData = snapshot.docs.map(d => ({ id: d.id, ...d.data() })) as Note[];
        notesData.sort((a, b) => b.createdAt - a.createdAt);
        setNotes(notesData);
      }, onError('Notlar')),

      onSnapshot(query(collection(db, 'shelves'), where('userId', '==', targetUserId)), (snapshot) => {
        const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() })) as Shelf[];
        data.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        setShelves(data);
      }, onError('Raflar')),

      onSnapshot(query(collection(db, 'challenges'), where('userId', '==', targetUserId)), (snapshot) => {
        const data = snapshot.docs.map(d => ({ id: d.id, ...d.data() })) as Challenge[];
        data.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        setChallenges(data);
      }, onError('Meydan okumalar')),

      onSnapshot(query(collection(db, 'activity'), where('userId', '==', targetUserId)), (snapshot) => {
        setActivityMonths(snapshot.docs.map(d => d.data() as ActivityMonthDoc));
      }, onError('Okuma geçmişi')),

      // includeMetadataChanges: verinin sunucudan mı cihazdan mı geldiği de bildirilir
      onSnapshot(doc(db, 'users', targetUserId), { includeMetadataChanges: true }, (snapshot) => {
        if (!snapshot.metadata.fromCache) onServerData();
        setProfileData((snapshot.data()?.profile as Partial<UserProfile>) || null);
        setTargetEmail((snapshot.data()?.email as string) || null);
      }, onError('Profil')),
    ];

    return () => {
      clearTimeout(retryTimer);
      clearTimeout(stableTimer);
      unsubscribers.forEach(u => u());
    };
  }, [user, targetUserId, listenRound]);

  const userProfile = useMemo<UserProfile>(() => {
    const created = user?.metadata.creationTime ? Date.parse(user.metadata.creationTime) : Date.now();
    return {
      name: profileData?.name || 'Kitap Kurdu',
      yearlyGoal: Number(profileData?.yearlyGoal) || 50,
      joinDate: Number(profileData?.joinDate) || created,
      dailyGoal: Number(profileData?.dailyGoal) || DEFAULT_DAILY_GOAL,
      dailyGoalType: profileData?.dailyGoalType === 'minutes' ? 'minutes' : 'pages',
      ...(profileData?.avatarUrl ? { avatarUrl: profileData.avatarUrl } : {}),
    };
  }, [profileData, user]);

  const activityLogs = useMemo<ActivityLog[]>(() =>
    activityMonths.flatMap(m =>
      Object.entries(m.days || {}).flatMap(([date, counts]) =>
        Object.entries(counts || {})
          .filter(([, count]) => typeof count === 'number' && count > 0)
          .map(([type, count]) => ({ id: `${date}_${type}`, date, type: type as ActivityLog['type'], count: count as number }))
      )
    ), [activityMonths]);

  const readingSessions = useMemo<ReadingSession[]>(() =>
    activityMonths.flatMap(m => m.sessions || []).sort((a, b) => a.startTime - b.startTime),
    [activityMonths]);

  const findBook = useCallback((q: { isbn?: string; title?: string; author?: string }) => {
    const isbn = cleanIsbn(q.isbn);
    if (isbn) {
      const byIsbn = books.find(b => cleanIsbn(b.isbn) === isbn);
      if (byIsbn) return byIsbn;
    }
    const title = normalizeTr(q.title);
    if (!title) return null;
    const author = normalizeTr(q.author);
    return books.find(b => {
      if (normalizeTr(b.title) !== title) return false;
      const bAuthor = normalizeTr(b.author);
      return !author || !bAuthor || bAuthor === author;
    }) || null;
  }, [books]);

  const addBook = async (bookData: Omit<Book, 'id'>): Promise<AddBookResult> => {
    try {
      if (!targetUserId) throw new Error('Oturum açılmamış!');
      const existing = findBook(bookData);

      if (existing) {
        const ref = doc(db, 'books', existing.id);
        // İstek listesindeki kitap satın alındı: kütüphaneye taşı
        if (!isOwned(existing) && isOwned(bookData)) {
          await updateDoc(ref, { owned: true, addedAt: Date.now() });
          return 'converted';
        }
        // İstek listesine eklenmek istenen kitap zaten var
        if (!isOwned(bookData)) return 'exists';
        await updateDoc(ref, { quantity: (existing.quantity || 1) + 1 });
        return 'incremented';
      }

      await addDoc(collection(db, 'books'), {
        ...bookData,
        quantity: 1,
        userId: targetUserId
      });
      return 'added';
    } catch (error) {
      console.error("Kitap eklenirken hata oluştu: ", error);
      return 'error';
    }
  };

  const addNote = async (content: string, bookId?: string, pageNumber?: number, kind?: NoteKind) => {
    try {
      if (!targetUserId) throw new Error('Oturum açılmamış!');
      const noteData: any = {
        content,
        isFavoriteQuote: false,
        createdAt: Date.now(),
        userId: targetUserId
      };
      if (bookId) noteData.bookId = bookId;
      if (pageNumber !== undefined) noteData.pageNumber = pageNumber;
      if (kind) noteData.kind = kind;

      await addDoc(collection(db, 'notes'), noteData);
    } catch (error) {
      console.error("Not eklenirken hata oluştu: ", error);
    }
  };

  const toggleFavoriteBook = async (id: string) => {
    const book = books.find(b => b.id === id);
    if (book) {
      try {
        await updateDoc(doc(db, 'books', id), { isFavorite: !book.isFavorite });
      } catch (error) {
        console.error("Favori durumu güncellenirken hata oluştu: ", error);
      }
    }
  };

  const toggleFavoriteNote = async (id: string) => {
    const note = notes.find(n => n.id === id);
    if (note) {
      try {
        await updateDoc(doc(db, 'notes', id), { isFavoriteQuote: !note.isFavoriteQuote });
      } catch (error) {
        console.error("Not favori durumu güncellenirken hata oluştu: ", error);
      }
    }
  };

  const updateBookStatus = async (id: string, status: Book['status'], opts?: { endDate?: number | null }) => {
    try {
      const updates: Record<string, unknown> = { status };
      if (status === 'reading') {
        updates.startDate = Date.now();
      } else if (status === 'completed') {
        // Eskiden her seferinde bugün yazılıyordu; durum yanlışlıkla değişip geri
        // alınınca gerçek bitiş tarihi kayboluyordu.
        if (opts?.endDate === null) updates.endDate = deleteField();
        else if (opts?.endDate !== undefined) updates.endDate = opts.endDate;
        else if (!books.find(b => b.id === id)?.endDate) updates.endDate = Date.now();
      }
      await updateDoc(doc(db, 'books', id), updates);
    } catch (error) {
      console.error("Kitap durumu güncellenirken hata oluştu: ", error);
    }
  };

  // Toplu işaretlemede tarih yazılmaz: "daha önce okudum" bu yılın hedefini etkilemez
  const setBooksStatus = async (ids: string[], status: Book['status']): Promise<BookStatusSnapshot[]> => {
    const snapshots: BookStatusSnapshot[] = books
      .filter(b => ids.includes(b.id) && b.status !== status)
      .map(b => ({ id: b.id, status: b.status, ...(b.endDate ? { endDate: b.endDate } : {}) }));
    await inBatches(snapshots, (batch, s) => batch.update(doc(db, 'books', s.id), { status }));
    return snapshots;
  };

  const restoreBookStatuses = async (snapshots: BookStatusSnapshot[]) => {
    await inBatches(snapshots, (batch, s) => batch.update(doc(db, 'books', s.id), {
      status: s.status,
      endDate: s.endDate ?? deleteField(),
    }));
  };

  /** undefined verilen alanlar kayıttan silinir (ör. ödünçten geri gelince loanedTo) */
  const updateBook = async (id: string, updates: Partial<Book>) => {
    const payload: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (key === 'id') continue;
      payload[key] = value === undefined ? deleteField() : value;
    }
    try {
      await updateDoc(doc(db, 'books', id), payload);
    } catch (error) {
      console.error("Kitap bilgileri güncellenirken hata oluştu: ", error);
    }
  };

  const deleteBook = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'books', id));
      // Silinen kitabı raflardan da çıkar
      await Promise.all(shelves
        .filter(s => s.bookIds.includes(id))
        .map(s => updateDoc(doc(db, 'shelves', s.id), { bookIds: arrayRemove(id) })));
    } catch (error) {
      console.error("Kitap silinirken hata oluştu: ", error);
    }
  };

  const updateNote = async (id: string, updates: NoteUpdate) => {
    const payload: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value === undefined) continue;
      payload[key] = value === null ? deleteField() : value;
    }
    if (!Object.keys(payload).length) return;
    try {
      await updateDoc(doc(db, 'notes', id), payload);
    } catch (error) {
      console.error("Not güncellenirken hata oluştu: ", error);
    }
  };

  const restoreNote = async (note: Note) => {
    if (!targetUserId) return;
    const { id, ...data } = note;
    try {
      await setDoc(doc(db, 'notes', id), { ...data, userId: targetUserId });
    } catch (error) {
      console.error("Not geri alınamadı: ", error);
    }
  };

  const deleteNote = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notes', id));
    } catch (error) {
      console.error("Not silinirken hata oluştu: ", error);
    }
  };

  const addShelf = async (name: string, color: string) => {
    if (!targetUserId) return;
    try {
      await addDoc(collection(db, 'shelves'), {
        userId: targetUserId,
        name,
        color,
        bookIds: [],
        createdAt: Date.now()
      });
    } catch (error) {
      console.error("Raf oluşturulamadı: ", error);
    }
  };

  // Hata çağırana iletilir: form ekranda kalıp kullanıcıya söyleyebilsin
  const addChallenge = async (challenge: Omit<Challenge, 'id' | 'createdAt'>) => {
    if (!targetUserId) return;
    const data: Record<string, unknown> = {
      userId: targetUserId,
      kind: challenge.kind,
      target: challenge.target,
      start: challenge.start,
      end: challenge.end,
      createdAt: Date.now(),
    };
    if (challenge.kind === 'category' && challenge.category) data.category = challenge.category.trim().slice(0, 100);
    if (challenge.kind === 'longBook' && challenge.minPages) data.minPages = challenge.minPages;
    await addDoc(collection(db, 'challenges'), data);
  };

  const deleteChallenge = async (id: string) => {
    await deleteDoc(doc(db, 'challenges', id));
  };

  const deleteShelf = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'shelves', id));
    } catch (error) {
      console.error("Raf silinemedi: ", error);
    }
  };

  const toggleBookInShelf = async (shelfId: string, bookId: string) => {
    const shelf = shelves.find(s => s.id === shelfId);
    if (!shelf) return;
    try {
      await updateDoc(doc(db, 'shelves', shelfId), {
        bookIds: shelf.bookIds.includes(bookId) ? arrayRemove(bookId) : arrayUnion(bookId)
      });
    } catch (error) {
      console.error("Raf güncellenemedi: ", error);
    }
  };

  // Odak zamanlayıcısı ve okuma kayıtları her zaman giriş yapan kişinin kendi
  // hesabına yazılır (yönetici başkasının kütüphanesine bakarken bile).
  const logActivity = async (type: ActivityLog['type'], count: number = 1) => {
    const ownerId = user?.uid;
    if (!ownerId || !count) return;
    const today = toLocalDateStr();
    const month = monthOf(today);
    try {
      await setDoc(doc(db, 'activity', activityDocId(ownerId, month)), {
        userId: ownerId,
        month,
        days: { [today]: { [type]: increment(count) } }
      }, { merge: true });
    } catch (error) {
      console.error("Aktivite kaydedilemedi: ", error);
    }
  };

  // İnternet yokken de çalışsın diye yazmanın bitmesi beklenmez: Firestore kaydı
  // önce cihaza yazar, bağlantı gelince gönderir.
  const logPages = (pages: number, bookId?: string, date: string = toLocalDateStr()): number => {
    const ownerId = user?.uid;
    // Yönetici başkasının kitabını düzenlerken kendi okuma geçmişine yazılmasın
    if (!ownerId || targetUserId !== ownerId || !Number.isFinite(pages)) return 0;
    const month = monthOf(date);
    let delta = Math.round(pages);
    if (delta < 0) {
      const day = activityMonths.find(m => m.month === month)?.days?.[date];
      const total = day?.read || 0;
      const recorded = bookId ? Math.min(total, day?.books?.[bookId] || 0) : total;
      delta = -Math.min(-delta, recorded);
    }
    if (!delta) return 0;
    setDoc(doc(db, 'activity', activityDocId(ownerId, month)), {
      userId: ownerId,
      month,
      days: { [date]: { read: increment(delta), ...(bookId ? { books: { [bookId]: increment(delta) } } : {}) } }
    }, { merge: true }).catch(error => console.error("Okunan sayfa kaydedilemedi: ", error));
    return delta;
  };

  const addReadingSession = async (sessionData: Omit<ReadingSession, 'id' | 'date'>) => {
    const ownerId = user?.uid;
    if (!ownerId) return;
    const today = toLocalDateStr(sessionData.startTime || Date.now());
    const month = monthOf(today);
    const session: ReadingSession = {
      ...sessionData,
      id: 'session_' + Date.now().toString(),
      date: today
    };
    try {
      await setDoc(doc(db, 'activity', activityDocId(ownerId, month)), {
        userId: ownerId,
        month,
        sessions: arrayUnion(session)
      }, { merge: true });
    } catch (error) {
      console.error("Okuma oturumu kaydedilemedi: ", error);
    }
  };

  const updateUserProfile = async (profileUpdates: Partial<UserProfile>) => {
    // Profil yalnızca hesabın sahibi tarafından değiştirilebilir
    if (!user || targetUserId !== user.uid) return;
    const next = { ...userProfile, ...profileUpdates };
    try {
      await setDoc(doc(db, 'users', user.uid), {
        profile: {
          name: next.name,
          yearlyGoal: next.yearlyGoal,
          joinDate: next.joinDate,
          avatarUrl: next.avatarUrl ? next.avatarUrl : deleteField(),
          ...(profileUpdates.dailyGoal !== undefined ? { dailyGoal: profileUpdates.dailyGoal } : {}),
          ...(profileUpdates.dailyGoalType !== undefined ? { dailyGoalType: profileUpdates.dailyGoalType } : {}),
        }
      }, { merge: true });
    } catch (error) {
      console.error("Profil kaydedilemedi: ", error);
    }
  };

  const mergeDuplicates = async () => {
    const groups = new Map<string, Book[]>();

    books.forEach(book => {
      const key = book.isbn ? cleanIsbn(book.isbn) : `${normalizeTr(book.title)}_${normalizeTr(book.author)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(book);
    });

    for (const group of groups.values()) {
      if (group.length > 1) {
        const sorted = [...group].sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
        const primary = sorted[0];
        const duplicates = sorted.slice(1);
        const totalQuantity = group.reduce((sum, b) => sum + (b.quantity || 1), 0);

        await updateDoc(doc(db, 'books', primary.id), { quantity: totalQuantity });
        for (const dup of duplicates) {
          // Kopyanın notları kalan kitaba taşınır; yoksa kitabı silinmiş görünürlerdi
          await Promise.all(notes
            .filter(n => n.bookId === dup.id)
            .map(n => updateDoc(doc(db, 'notes', n.id), { bookId: primary.id })));
          await deleteDoc(doc(db, 'books', dup.id));
        }
      }
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Çıkış yapılırken hata oluştu: ", error);
    }
  };

  return (
    <AppContext.Provider value={{
      user,
      authLoading,
      logout,
      syncProblem,
      viewingUserId,
      setViewingUserId,
      targetUserId,
      targetEmail,
      books,
      notes,
      userProfile,
      shelves,
      challenges,
      addChallenge,
      deleteChallenge,
      activityLogs,
      readingSessions,
      activityMonths,
      updateUserProfile,
      addShelf,
      deleteShelf,
      toggleBookInShelf,
      logActivity,
      logPages,
      addReadingSession,
      theme,
      toggleTheme,
      findBook,
      addBook,
      addNote,
      toggleFavoriteBook,
      toggleFavoriteNote,
      updateBookStatus,
      setBooksStatus,
      restoreBookStatuses,
      updateBook,
      deleteBook,
      updateNote,
      deleteNote,
      restoreNote,
      mergeDuplicates
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
}
