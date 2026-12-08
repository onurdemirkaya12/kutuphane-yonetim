import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { collection, onSnapshot, addDoc, doc, updateDoc, query, where, setDoc } from 'firebase/firestore';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import { db, auth } from '../lib/firebase';
import { Book, Note, ReadingStat, UserProfile, Shelf, ActivityLog, ReadingSession } from '../types';
import { toLocalDateStr } from '../lib/utils';

export type Theme = 'light' | 'dark';

interface AppContextType {
  user: User | null;
  authLoading: boolean;
  logout: () => Promise<void>;
  viewingUserId: string | null;
  setViewingUserId: (id: string | null) => void;
  books: Book[];
  notes: Note[];
  stats: ReadingStat[];
  userProfile: UserProfile;
  shelves: Shelf[];
  activityLogs: ActivityLog[];
  readingSessions: ReadingSession[];
  updateUserProfile: (profile: Partial<UserProfile>) => void;
  addShelf: (name: string, color: string) => void;
  deleteShelf: (id: string) => void;
  toggleBookInShelf: (shelfId: string, bookId: string) => void;
  logActivity: (type: ActivityLog['type'], count?: number) => void;
  addReadingSession: (session: Omit<ReadingSession, 'id' | 'date'>) => void;
  theme: Theme;
  toggleTheme: () => void;
  addBook: (book: Omit<Book, 'id'>) => void;
  addBooksBulk: (booksText: string) => void;
  addNote: (content: string, bookId?: string, pageNumber?: number) => void;
  toggleFavoriteBook: (id: string) => void;
  toggleFavoriteNote: (id: string) => void;
  updateBookStatus: (id: string, status: Book['status']) => void;
  updateBook: (id: string, updates: Partial<Book>) => void;
  deleteBook: (id: string) => void;
  updateNote: (id: string, content: string) => void;
  deleteNote: (id: string) => void;
  mergeDuplicates: () => Promise<void>;
}

const defaultStats: ReadingStat[] = [
  { month: 'Oca', pagesRead: 450 },
  { month: 'Şub', pagesRead: 320 },
  { month: 'Mar', pagesRead: 600 },
  { month: 'Nis', pagesRead: 410 },
  { month: 'May', pagesRead: 750 },
  { month: 'Haz', pagesRead: 500 },
];

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [viewingUserId, setViewingUserId] = useState<string | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [theme, setTheme] = useState<Theme>('light');
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    const saved = localStorage.getItem('userProfile');
    return saved ? JSON.parse(saved) : {
      name: 'Kitap Kurdu',
      yearlyGoal: 50,
      joinDate: Date.now()
    };
  });
  
  const [shelves, setShelves] = useState<Shelf[]>(() => {
    try {
      const saved = localStorage.getItem('shelves');
      return saved ? JSON.parse(saved) : [];
    } catch(e) { return []; }
  });

  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(() => {
    try {
      const saved = localStorage.getItem('activityLogs');
      return saved ? JSON.parse(saved) : [];
    } catch(e) { return []; }
  });

  const [readingSessions, setReadingSessions] = useState<ReadingSession[]>(() => {
    try {
      const saved = localStorage.getItem('readingSessions');
      return (saved && saved !== 'undefined') ? JSON.parse(saved) : [];
    } catch(e) { return []; }
  });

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
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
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

      if (currentUser && currentUser.emailVerified) {
        try {
          await setDoc(doc(db, 'users', currentUser.uid), {
            email: currentUser.email,
            lastLogin: new Date().toISOString()
          }, { merge: true });
        } catch (e) {
          console.error("Error saving user data:", e);
        }
      }
    });
    return () => unsubscribe();
  }, []);

  // Firebase Realtime Listeners
  useEffect(() => {
    if (!user) {
      setBooks([]);
      setNotes([]);
      return;
    }
    const targetUserId = viewingUserId || user.uid;

    // Kitapları dinle
    const qBooks = query(collection(db, 'books'), where('userId', '==', targetUserId));
    const unsubscribeBooks = onSnapshot(qBooks, (snapshot) => {
      const booksData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Book[];
      setBooks(booksData);
    });

    // Notları dinle
    const qNotes = query(collection(db, 'notes'), where('userId', '==', targetUserId));
    const unsubscribeNotes = onSnapshot(qNotes, (snapshot) => {
      const notesData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Note[];
      
      // En son eklenen not en üstte olsun
      notesData.sort((a, b) => b.createdAt - a.createdAt);
      setNotes(notesData);
    });

    // Component unmount olduğunda dinlemeyi bırak
    return () => {
      unsubscribeBooks();
      unsubscribeNotes();
    };
  }, [user, viewingUserId]);

  const addBook = async (bookData: Omit<Book, 'id'>) => {
    try {
      let existingBook = null;
      if (bookData.isbn) {
        existingBook = books.find(b => b.isbn === bookData.isbn);
      } else {
        existingBook = books.find(b => 
          b.title.toLowerCase() === bookData.title.toLowerCase() && 
          b.author.toLowerCase() === bookData.author.toLowerCase()
        );
      }

      if (existingBook) {
        const bookRef = doc(db, 'books', existingBook.id);
        const newQuantity = (existingBook.quantity || 1) + 1;
        await updateDoc(bookRef, { quantity: newQuantity });
      } else {
        if (!user) throw new Error('Oturum açılmamış!');
        await addDoc(collection(db, 'books'), {
          ...bookData,
          quantity: 1,
          userId: viewingUserId || user.uid
        });
      }
    } catch (error) {
      console.error("Kitap eklenirken hata oluştu: ", error);
    }
  };

  const addBooksBulk = async (booksText: string) => {
    const lines = booksText.split('\n').filter(line => line.trim() !== '');
    const colors = ['bg-red-800', 'bg-blue-800', 'bg-emerald-800', 'bg-amber-800', 'bg-purple-800', 'bg-stone-800'];
    
    for (const line of lines) {
      const parts = line.split('-').map(p => p.trim());
      const title = parts[0] || 'Bilinmeyen Kitap';
      const author = parts[1] || 'Bilinmeyen Yazar';
      const randomColor = colors[Math.floor(Math.random() * colors.length)];
      
      const bookData = {
        title,
        author,
        status: 'want-to-read',
        isFavorite: false,
        coverColor: randomColor
      };
      
      try {
        const existingBook = books.find(b => 
          b.title.toLowerCase() === title.toLowerCase() && 
          b.author.toLowerCase() === author.toLowerCase()
        );

        if (existingBook) {
          const bookRef = doc(db, 'books', existingBook.id);
          const newQuantity = (existingBook.quantity || 1) + 1;
          await updateDoc(bookRef, { quantity: newQuantity });
        } else {
          if (!user) continue;
          await addDoc(collection(db, 'books'), {
            ...bookData,
            quantity: 1,
            userId: viewingUserId || user.uid
          });
        }
      } catch (error) {
        console.error("Toplu kitap eklenirken hata oluştu: ", error);
      }
    }
  };

  const addNote = async (content: string, bookId?: string, pageNumber?: number) => {
    try {
      if (!user) throw new Error('Oturum açılmamış!');
      const noteData: any = {
        content,
        isFavoriteQuote: false,
        createdAt: Date.now(),
        userId: viewingUserId || user.uid
      };
      if (bookId) noteData.bookId = bookId;
      if (pageNumber !== undefined) noteData.pageNumber = pageNumber;

      await addDoc(collection(db, 'notes'), noteData);
    } catch (error) {
      console.error("Not eklenirken hata oluştu: ", error);
    }
  };

  const toggleFavoriteBook = async (id: string) => {
    const book = books.find(b => b.id === id);
    if (book) {
      const bookRef = doc(db, 'books', id);
      try {
        await updateDoc(bookRef, {
          isFavorite: !book.isFavorite
        });
      } catch (error) {
        console.error("Favori durumu güncellenirken hata oluştu: ", error);
      }
    }
  };

  const toggleFavoriteNote = async (id: string) => {
    const note = notes.find(n => n.id === id);
    if (note) {
      const noteRef = doc(db, 'notes', id);
      try {
        await updateDoc(noteRef, {
          isFavoriteQuote: !note.isFavoriteQuote
        });
      } catch (error) {
        console.error("Not favori durumu güncellenirken hata oluştu: ", error);
      }
    }
  };

  const updateBookStatus = async (id: string, status: Book['status']) => {
    const bookRef = doc(db, 'books', id);
    try {
      const updates: Partial<Book> = { status };
      
      if (status === 'reading') {
        updates.startDate = Date.now();
      } else if (status === 'completed') {
        updates.endDate = Date.now();
      }

      await updateDoc(bookRef, updates);
    } catch (error) {
      console.error("Kitap durumu güncellenirken hata oluştu: ", error);
    }
  };

  const updateBook = async (id: string, updates: Partial<Book>) => {
    const bookRef = doc(db, 'books', id);
    try {
      await updateDoc(bookRef, updates);
    } catch (error) {
      console.error("Kitap bilgileri güncellenirken hata oluştu: ", error);
    }
  };

  const deleteBook = async (id: string) => {
    const { deleteDoc } = await import('firebase/firestore');
    const bookRef = doc(db, 'books', id);
    try {
      await deleteDoc(bookRef);
    } catch (error) {
      console.error("Kitap silinirken hata oluştu: ", error);
    }
  };

  const updateNote = async (id: string, content: string) => {
    const noteRef = doc(db, 'notes', id);
    try {
      await updateDoc(noteRef, { content });
    } catch (error) {
      console.error("Not güncellenirken hata oluştu: ", error);
    }
  };

  const deleteNote = async (id: string) => {
    const { deleteDoc } = await import('firebase/firestore');
    const noteRef = doc(db, 'notes', id);
    try {
      await deleteDoc(noteRef);
    } catch (error) {
      console.error("Not silinirken hata oluştu: ", error);
    }
  };

  const addShelf = (name: string, color: string) => {
    setShelves(prev => {
      const newShelves = [...prev, {
        id: 'shelf_' + Date.now().toString(),
        name,
        color,
        bookIds: [],
        createdAt: Date.now()
      }];
      localStorage.setItem('shelves', JSON.stringify(newShelves));
      return newShelves;
    });
  };

  const deleteShelf = (id: string) => {
    setShelves(prev => {
      const newShelves = prev.filter(s => s.id !== id);
      localStorage.setItem('shelves', JSON.stringify(newShelves));
      return newShelves;
    });
  };

  const toggleBookInShelf = (shelfId: string, bookId: string) => {
    setShelves(prev => {
      const newShelves = prev.map(shelf => {
        if (shelf.id === shelfId) {
          const hasBook = shelf.bookIds.includes(bookId);
          return {
            ...shelf,
            bookIds: hasBook ? shelf.bookIds.filter(id => id !== bookId) : [...shelf.bookIds, bookId]
          };
        }
        return shelf;
      });
      localStorage.setItem('shelves', JSON.stringify(newShelves));
      return newShelves;
    });
  };

  const logActivity = (type: ActivityLog['type'], count: number = 1) => {
    setActivityLogs(prev => {
      const today = toLocalDateStr(); // YYYY-MM-DD (yerel saat)
      const existingLogIndex = prev.findIndex(log => log.date === today && log.type === type);
      
      let newLogs;
      if (existingLogIndex >= 0) {
        newLogs = [...prev];
        newLogs[existingLogIndex] = {
          ...newLogs[existingLogIndex],
          count: newLogs[existingLogIndex].count + count
        };
      } else {
        newLogs = [...prev, {
          id: 'log_' + Date.now().toString(),
          date: today,
          type,
          count
        }];
      }
      
      localStorage.setItem('activityLogs', JSON.stringify(newLogs));
      return newLogs;
    });
  };

  const addReadingSession = (sessionData: Omit<ReadingSession, 'id' | 'date'>) => {
    setReadingSessions(prev => {
      const today = toLocalDateStr();
      const newSession: ReadingSession = {
        ...sessionData,
        id: 'session_' + Date.now().toString(),
        date: today
      };
      const newSessions = [...prev, newSession];
      localStorage.setItem('readingSessions', JSON.stringify(newSessions));
      return newSessions;
    });
  };

  const updateUserProfile = (profileUpdates: Partial<UserProfile>) => {
    setUserProfile(prev => {
      const newProfile = { ...prev, ...profileUpdates };
      localStorage.setItem('userProfile', JSON.stringify(newProfile));
      return newProfile;
    });
  };

  const mergeDuplicates = async () => {
    const { deleteDoc } = await import('firebase/firestore');
    const groups = new Map<string, Book[]>();
    
    books.forEach(book => {
      const key = book.isbn ? book.isbn : `${book.title.toLowerCase()}_${book.author.toLowerCase()}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(book);
    });

    for (const group of groups.values()) {
      if (group.length > 1) {
        const sorted = [...group].sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));
        const primary = sorted[0];
        const duplicates = sorted.slice(1);
        
        const totalQuantity = group.reduce((sum, b) => sum + (b.quantity || 1), 0);
        
        const bookRef = doc(db, 'books', primary.id);
        await updateDoc(bookRef, { quantity: totalQuantity });
        
        for (const dup of duplicates) {
          const dupRef = doc(db, 'books', dup.id);
          await deleteDoc(dupRef);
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
      viewingUserId,
      setViewingUserId,
      books,
      notes,
      stats: defaultStats,
      userProfile,
      shelves,
      activityLogs,
      readingSessions,
      updateUserProfile,
      addShelf,
      deleteShelf,
      toggleBookInShelf,
      logActivity,
      addReadingSession,
      theme,
      toggleTheme,
      addBook,
      addBooksBulk,
      addNote,
      toggleFavoriteBook,
      toggleFavoriteNote,
      updateBookStatus,
      updateBook,
      deleteBook,
      updateNote,
      deleteNote,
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
