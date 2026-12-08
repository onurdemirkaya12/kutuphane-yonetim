import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  type Firestore,
} from "firebase/firestore";

// Bu değerler gizli değildir; Firebase web uygulamaları bunları tarayıcıya zaten gönderir.
// Verileri koruyan şey firestore.rules dosyasındaki güvenlik kurallarıdır.
const firebaseConfig = {
  apiKey: "AIzaSyCVPxIB-_dA2agEq4NAceH3v3TBKKNKWZ4",
  authDomain: "kutuphane-yonetim-3470c.firebaseapp.com",
  projectId: "kutuphane-yonetim-3470c",
  storageBucket: "kutuphane-yonetim-3470c.firebasestorage.app",
  messagingSenderId: "160406416748",
  appId: "1:160406416748:web:db0b9153ff3a0420341749",
  measurementId: "G-XJLF680ZB1"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);

// Çevrimdışı önbellek: veriler tarayıcıda da saklanır. Açılış hızlanır, internet
// yokken kitaplar görünür ve yapılan değişiklikler bağlantı gelince gönderilir.
// Birden çok sekme açıkken de çalışır. Tarayıcı desteklemiyorsa (ör. gizli sekme)
// bellek önbelleğine düşülür.
function createDb(): Firestore {
  try {
    return initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      ignoreUndefinedProperties: true,
    });
  } catch (e) {
    console.warn("Kalıcı önbellek açılamadı, bellek önbelleği kullanılıyor:", e);
    return initializeFirestore(app, {
      localCache: memoryLocalCache(),
      ignoreUndefinedProperties: true,
    });
  }
}

export const db = createDb();

export default app;
