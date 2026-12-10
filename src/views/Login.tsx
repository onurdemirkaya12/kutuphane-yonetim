import React, { useState } from 'react';
import { BookOpen, Mail, Lock, ArrowRight, AlertCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auth } from '../lib/firebase';
import {
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail,
  setPersistence, indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence,
} from 'firebase/auth';

const REMEMBER_KEY = 'rememberMe';

export function Login() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  // Varsayılan: hatırla. Ortak bilgisayarda işaret kaldırılırsa tarayıcı kapanınca oturum kapanır.
  const [rememberMe, setRememberMe] = useState(() => localStorage.getItem(REMEMBER_KEY) !== 'false');

  const handleForgotPassword = async () => {
    setError(null);
    setInfo(null);
    if (!email.trim()) {
      setError('Önce e-posta adresini yaz, sonra "Şifremi unuttum"a bas.');
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfo('Şifre sıfırlama bağlantısı e-postana gönderildi (spam klasörüne de bak).');
    } catch (err: any) {
      console.error(err);
      setError(err.code === 'auth/invalid-email' ? 'E-posta adresi geçersiz.' : 'Bağlantı gönderilemedi. Biraz sonra tekrar dene.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      // Beni hatırla: oturum bu cihazda kalıcı olarak saklanır (çıkış yapana kadar).
      // İşaretsizse yalnızca bu sekme/tarayıcı oturumu boyunca açık kalır.
      localStorage.setItem(REMEMBER_KEY, String(rememberMe));
      // Kalıcı oturum IndexedDB'de tutulur: Firebase her sayfa açılışında oturumu zaten
      // oraya taşır. localStorage'a yazılırsa ikinci sekme açılınca kayıt taşınıp
      // silinir ve ilk sekme kendiliğinden çıkış yapar.
      const permanent = typeof indexedDB !== 'undefined' ? indexedDBLocalPersistence : browserLocalPersistence;
      await setPersistence(auth, rememberMe ? permanent : browserSessionPersistence);
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        await sendEmailVerification(userCredential.user);
      }
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
        setError('E-posta veya şifre hatalı.');
      } else if (err.code === 'auth/email-already-in-use') {
        setError('Bu e-posta adresi zaten kullanımda.');
      } else if (err.code === 'auth/weak-password') {
        setError('Şifre en az 6 karakter olmalıdır.');
      } else if (err.code === 'auth/too-many-requests') {
        setError('Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar dene.');
      } else {
        setError('Bir hata oluştu. Lütfen tekrar deneyin.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center relative overflow-hidden bg-stone-50 dark:bg-[#0a0a0a] text-stone-900 dark:text-stone-100 p-4">
      {/* Background Orbs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[70vw] h-[70vw] rounded-full bg-amber-500/10 blur-[120px]" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[60vw] h-[60vw] rounded-full bg-emerald-500/10 blur-[120px]" />
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md relative z-10"
      >
        <div className="text-center mb-10">
          <motion.div 
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 20 }}
            className="w-20 h-20 bg-black dark:bg-white rounded-2xl mx-auto flex items-center justify-center mb-6 shadow-2xl"
          >
            <BookOpen size={40} className="text-white dark:text-black" />
          </motion.div>
          <h1 className="text-3xl font-serif font-bold mb-2">
            {isLogin ? 'Tekrar Hoş Geldiniz' : 'Yolculuğa Başlayın'}
          </h1>
          <p className="text-stone-500 dark:text-stone-400">
            {isLogin 
              ? 'Kişisel kütüphanenize erişmek için giriş yapın.' 
              : 'Kendi dijital kütüphanenizi oluşturmak için kayıt olun.'}
          </p>
        </div>

        <div className="glass-panel p-8 rounded-3xl shadow-xl border border-stone-200/50 dark:border-stone-800/50">
          <form onSubmit={handleSubmit} className="space-y-6">
            
            <AnimatePresence>
              {error && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 p-4 rounded-xl text-sm flex items-start gap-3 border border-red-100 dark:border-red-900/50"
                >
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <p>{error}</p>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="space-y-4">
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Mail size={18} className="text-stone-400" />
                </div>
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 bg-stone-100 dark:bg-black/50 border border-stone-200 dark:border-stone-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all text-sm"
                  placeholder="E-posta adresiniz"
                />
              </div>

              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                  <Lock size={18} className="text-stone-400" />
                </div>
                <input
                  type="password"
                  name="password"
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 bg-stone-100 dark:bg-black/50 border border-stone-200 dark:border-stone-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 transition-all text-sm"
                  placeholder="Şifreniz"
                />
              </div>
            </div>

            {isLogin && (
              <div className="flex items-center justify-between gap-3 -mt-2">
                <label className="flex items-center gap-2 text-sm text-stone-600 dark:text-stone-400 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 accent-amber-500"
                  />
                  Beni hatırla
                </label>
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-sm text-amber-600 dark:text-amber-400 hover:underline"
                >
                  Şifremi unuttum
                </button>
              </div>
            )}

            {info && (
              <p className="text-sm text-emerald-600 dark:text-emerald-400 -mt-2">{info}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-black dark:bg-white text-white dark:text-black py-3.5 rounded-xl font-medium flex items-center justify-center gap-2 hover:bg-stone-800 dark:hover:bg-stone-200 transition-colors disabled:opacity-50 disabled:cursor-not-allowed group"
            >
              {loading ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <>
                  {isLogin ? 'Giriş Yap' : 'Kayıt Ol'}
                  <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>

          <div className="mt-8 text-center">
            <p className="text-sm text-stone-500 dark:text-stone-400">
              {isLogin ? 'Hesabınız yok mu?' : 'Zaten bir hesabınız var mı?'}
              <button 
                onClick={() => {
                  setIsLogin(!isLogin);
                  setError(null);
                }}
                className="ml-2 font-medium text-amber-600 dark:text-amber-400 hover:underline focus:outline-none"
              >
                {isLogin ? 'Kayıt Olun' : 'Giriş Yapın'}
              </button>
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
