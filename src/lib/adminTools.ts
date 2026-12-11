// Yönetim paneli için yardımcılar. Hepsi tarayıcıda çalışır ve Firestore
// güvenlik kurallarındaki yönetici yetkisine dayanır; ücretli bir servis gerekmez.

import {
  collection, deleteDoc, doc, getDoc, getDocs, getCountFromServer, query, where, writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { Book, Note, Shelf, UserProfile, ActivityMonthDoc, Challenge } from '../types';
import { DEFAULT_DAILY_GOAL } from './habits';
import { buildBackup, BackupFile } from './dataTransfer';

const USER_COLLECTIONS = ['books', 'notes', 'shelves', 'activity', 'challenges'] as const;

const byUser = (name: string, uid: string) => query(collection(db, name), where('userId', '==', uid));

/** Kitap ve not sayısı. Firestore'un sayım sorgusu kullanılır: belgeleri indirmez, kotadan çok az harcar. */
export async function fetchUserCounts(uid: string): Promise<{ books: number; notes: number }> {
  const [books, notes] = await Promise.all([
    getCountFromServer(byUser('books', uid)),
    getCountFromServer(byUser('notes', uid)),
  ]);
  return { books: books.data().count, notes: notes.data().count };
}

/** Bir kullanıcının tüm verisini yedek dosyası biçiminde toplar */
export async function fetchUserBackup(uid: string): Promise<BackupFile> {
  const [books, notes, shelves, activity, challenges, userSnap] = await Promise.all([
    getDocs(byUser('books', uid)),
    getDocs(byUser('notes', uid)),
    getDocs(byUser('shelves', uid)),
    getDocs(byUser('activity', uid)),
    getDocs(byUser('challenges', uid)),
    getDoc(doc(db, 'users', uid)),
  ]);
  const p = (userSnap.data()?.profile || {}) as Partial<UserProfile>;
  return buildBackup({
    profile: {
      name: p.name || 'Kitap Kurdu',
      yearlyGoal: Number(p.yearlyGoal) || 50,
      joinDate: Number(p.joinDate) || 0,
      dailyGoal: Number(p.dailyGoal) || DEFAULT_DAILY_GOAL,
      dailyGoalType: p.dailyGoalType === 'minutes' ? 'minutes' : 'pages',
      ...(p.avatarUrl ? { avatarUrl: p.avatarUrl } : {}),
    },
    books: books.docs.map(d => ({ id: d.id, ...d.data() }) as Book),
    notes: notes.docs.map(d => ({ id: d.id, ...d.data() }) as Note),
    shelves: shelves.docs.map(d => ({ id: d.id, ...d.data() }) as Shelf),
    activityMonths: activity.docs.map(d => d.data() as ActivityMonthDoc),
    challenges: challenges.docs.map(d => ({ id: d.id, ...d.data() }) as Challenge),
  });
}

/**
 * Kullanıcının kaydını (users/{uid}) siler; yönetim panelindeki listeden kalkar.
 * Kitapları, notları ve giriş hesabı etkilenmez. Hesap hâlâ varsa ve kişi tekrar
 * giriş yaparsa kayıt yeniden oluşur.
 */
export async function removeUserRecord(uid: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid));
}

/**
 * Kullanıcının kitaplarını, notlarını, raflarını ve okuma geçmişini kalıcı olarak siler.
 * Giriş hesabı (e-posta/şifre) silinmez; bu yalnızca Firebase Console'dan yapılabilir.
 */
export async function deleteUserData(uid: string): Promise<number> {
  let deleted = 0;
  for (const name of USER_COLLECTIONS) {
    const snap = await getDocs(byUser(name, uid));
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(db);
      snap.docs.slice(i, i + 400).forEach(d => batch.delete(d.ref));
      await batch.commit();
    }
    deleted += snap.size;
  }
  return deleted;
}
