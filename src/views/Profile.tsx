import React, { useMemo, useState } from 'react';
import { User, Award, BookOpen, Target, Settings, CheckCircle2, ChevronRight, Bookmark, Pencil, Camera, Calendar, LogOut, X, Moon, Sun, Sunrise, Coffee, Clock, Sparkles } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { motion } from 'motion/react';
import { toLocalDateStr } from '../lib/utils';
import { DataTools } from '../components/DataTools';
import { YearRecapModal } from '../components/YearRecapModal';
import { ReadingRhythmCard } from '../components/ReadingRhythmCard';
import { ReminderCard } from '../components/ReminderCard';
import { useToday } from '../hooks/useToday';
import { computeStreak, readingByDay } from '../lib/habits';
import { completedChallengeCount } from '../lib/challenges';
import { computeBadges } from '../lib/badges';

export function Profile() {
  const { userProfile, updateUserProfile, books, notes, challenges, activityLogs, readingSessions, user, logout } = useAppContext();
  const today = useToday();
  const [isEditingGoal, setIsEditingGoal] = useState(false);
  const [tempGoal, setTempGoal] = useState(userProfile.yearlyGoal.toString());
  
  const [showRecap, setShowRecap] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(userProfile.name);

  // İstatistikleri Hesapla
  const completedBooks = books.filter(b => b.status === 'completed');
  const totalCompletedCount = completedBooks.length;
  
  // Toplam okunan sayfa (okunan sayfalar + bitirilen kitapların toplam sayfası)
  const totalPagesRead = books.reduce((acc, book) => {
    if (book.status === 'completed') return acc + (book.pageCount || 0);
    if (book.status === 'reading') return acc + (book.readPages || 0);
    return acc;
  }, 0);

  // Yıllık hedef yalnızca bu yıl bitirilen kitapları sayar (Genel Bakış ile aynı)
  const currentYear = new Date().getFullYear();
  const completedThisYear = completedBooks.filter(b => b.endDate && new Date(b.endDate).getFullYear() === currentYear).length;
  const yearlyGoal = Math.max(1, userProfile.yearlyGoal || 50);
  const goalProgressPercentage = Math.min(100, Math.round((completedThisYear / yearlyGoal) * 100));

  const handleChangeAvatar = () => {
    const url = window.prompt('Profil fotoğrafı için bir görsel bağlantısı (URL) yapıştırın. Kaldırmak için boş bırakın.', userProfile.avatarUrl || '');
    if (url === null) return;
    updateUserProfile({ avatarUrl: url.trim() || undefined });
  };
  const dashOffset = 283 - (283 * goalProgressPercentage) / 100; // 283 is approx circumference of r=45

  // Favori Kategori Bulma
  const categoryCount = completedBooks.reduce((acc, book) => {
    if (book.category) {
      acc[book.category] = (acc[book.category] || 0) + 1;
    }
    return acc;
  }, {} as Record<string, number>);
  
  let favoriteCategory = 'Henüz Yok';
  let maxCount = 0;
  for (const [category, count] of Object.entries(categoryCount)) {
    const numCount = Number(count);
    if (numCount > maxCount) {
      maxCount = numCount;
      favoriteCategory = category;
    }
  }

  const validSessions = Array.isArray(readingSessions) ? readingSessions : [];
  const totalFocusTime = validSessions.reduce((acc, session) => acc + (session.durationMinutes || 0), 0);
  const longestSession = validSessions.length > 0 ? Math.max(...validSessions.map(s => s.durationMinutes || 0)) : 0;
  
  let character = { name: "Henüz Belli Değil", desc: "Daha fazla okuma seansı kaydetmelisin.", icon: Clock, color: "text-stone-500 dark:text-stone-400" };
  if (validSessions.length > 0) {
    let night = 0, early = 0, day = 0, evening = 0;
    validSessions.forEach(s => {
      const h = new Date(s.startTime).getHours();
      if (h >= 22 || h < 5) night++;
      else if (h >= 5 && h < 10) early++;
      else if (h >= 10 && h < 17) day++;
      else evening++;
    });
    
    const max = Math.max(night, early, day, evening);
    if (max === night) character = { name: "Gece Kuşu", desc: "Sessizliği ve karanlığı seviyorsun.", icon: Moon, color: "text-indigo-500 dark:text-indigo-400" };
    else if (max === early) character = { name: "Erkenci Kuş", desc: "Güne okuyarak başlıyorsun.", icon: Sunrise, color: "text-emerald-500 dark:text-emerald-400" };
    else if (max === day) character = { name: "Gündüz Okuru", desc: "Gün ortasında kitap molaları favorin.", icon: Sun, color: "text-amber-500 dark:text-amber-400" };
    else character = { name: "Akşam Okuru", desc: "Günün yorgunluğunu kitapla atıyorsun.", icon: Coffee, color: "text-orange-500 dark:text-orange-400" };
  }

  // Rozetler: hepsi mevcut kayıtlardan hesaplanır
  const readingDays = useMemo(() => readingByDay(activityLogs), [activityLogs]);
  const longestStreak = useMemo(() => computeStreak(readingDays, today).longest, [readingDays, today]);
  const challengesDone = useMemo(() => completedChallengeCount(challenges, readingDays, books), [challenges, readingDays, books]);
  const badges = useMemo(() => computeBadges({
    books, totalPagesRead, completedThisYear, yearlyGoal, longestStreak, noteCount: notes.length, challengesDone,
  }), [books, totalPagesRead, completedThisYear, yearlyGoal, longestStreak, notes.length, challengesDone]);

  const handleSaveGoal = () => {
    const goal = parseInt(tempGoal, 10);
    if (!isNaN(goal) && goal > 0) {
      updateUserProfile({ yearlyGoal: goal });
    }
    setIsEditingGoal(false);
  };

  const handleSaveName = () => {
    if (tempName.trim()) {
      updateUserProfile({ name: tempName.trim() });
    } else {
      setTempName(userProfile.name);
    }
    setIsEditingName(false);
  };

  // Isı Haritası Verisi (Son 20 hafta x 7 gün = 140 gün)
  const heatmapDays = Array.from({ length: 140 }).map((_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (139 - i));
    const dateStr = toLocalDateStr(d);
    
    // O güne ait aktiviteleri topla
    const dayLogs = activityLogs.filter(log => log.date === dateStr);
    const totalActivityCount = dayLogs.reduce((acc, log) => acc + log.count, 0);
    
    // Kitap eklenme tarihi veya not alınma tarihleri de aslında buraya eklenebilir ama şu an için activityLogs var
    return {
      date: dateStr,
      count: totalActivityCount
    };
  });

  const getIntensityClass = (count: number) => {
    if (count === 0) return 'bg-stone-100 dark:bg-stone-800';
    if (count < 3) return 'bg-amber-200 dark:bg-amber-900/40';
    if (count < 10) return 'bg-amber-400 dark:bg-amber-700/60';
    if (count < 30) return 'bg-amber-500 dark:bg-amber-500';
    return 'bg-amber-600 dark:bg-amber-400';
  };

  return (
    <div className="p-4 md:p-8 pt-6 md:pt-8 max-w-5xl mx-auto min-h-full space-y-6 md:space-y-8 pb-24 md:pb-8">
      
      {/* Üst Profil Kartı */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel anti-gravity p-8 rounded-3xl relative overflow-hidden flex flex-col md:flex-row items-center gap-8"
      >
        <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-amber-500/20 to-orange-500/20 blur-3xl rounded-full -translate-y-1/2 translate-x-1/3" />
        
        {/* Avatar */}
        <div className="relative group shrink-0">
          <div className="w-32 h-32 rounded-full bg-gradient-to-tr from-stone-200 to-white dark:from-stone-800 dark:to-stone-700 shadow-xl border-4 border-white dark:border-stone-800 flex items-center justify-center text-5xl font-serif text-stone-400 dark:text-stone-500 overflow-hidden">
            {userProfile.avatarUrl ? (
               <img src={userProfile.avatarUrl} alt="Profil" className="w-full h-full object-cover" />
            ) : (
               <User size={48} />
            )}
          </div>
          <button onClick={handleChangeAvatar} title="Profil fotoğrafını değiştir" className="absolute bottom-0 right-0 p-2.5 bg-stone-900 dark:bg-white text-white dark:text-stone-900 rounded-full shadow-lg md:opacity-0 md:group-hover:opacity-100 transition-opacity">
            <Camera size={16} />
          </button>
        </div>

        {/* Info & Progress */}
        <div className="flex-1 text-center md:text-left z-10 w-full">
          <div className="flex flex-col md:flex-row md:items-start justify-between w-full mb-6 gap-4">
            <div>
              <h1 className="text-3xl font-serif font-semibold text-stone-900 dark:text-stone-100 mb-1 flex items-center justify-center md:justify-start gap-2">
                {isEditingName ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={tempName}
                      onChange={(e) => setTempName(e.target.value)}
                      className="bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-600 rounded-lg px-3 py-1 focus:outline-none focus:ring-2 focus:ring-amber-500 text-2xl font-serif w-48"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveName();
                        if (e.key === 'Escape') {
                          setTempName(userProfile.name);
                          setIsEditingName(false);
                        }
                      }}
                    />
                    <button onClick={handleSaveName} className="text-emerald-600 hover:text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20 p-2 rounded-lg transition-colors">
                      <CheckCircle2 size={20} />
                    </button>
                    <button onClick={() => { setTempName(userProfile.name); setIsEditingName(false); }} className="text-stone-500 hover:text-stone-700 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 p-2 rounded-lg transition-colors">
                      <X size={20} />
                    </button>
                  </div>
                ) : (
                  <>
                    {userProfile.name}
                    <button onClick={() => setIsEditingName(true)} className="text-stone-400 hover:text-amber-500 transition-colors p-1">
                      <Pencil size={16} />
                    </button>
                  </>
                )}
              </h1>
              <p className="text-stone-500 dark:text-stone-400">
                {user?.email} • {totalCompletedCount < 5 ? 'Acemi Okur' : totalCompletedCount < 15 ? 'Kitap Kurdu' : 'Bilge Okuyucu'}
              </p>
            </div>
            
            <button 
              onClick={logout}
              className="flex items-center justify-center gap-2 px-4 py-2 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors text-sm font-medium shrink-0 mx-auto md:mx-0"
            >
              <LogOut size={16} />
              Çıkış Yap
            </button>
          </div>

          <div className="bg-white/50 dark:bg-[#1A1E29]/50 rounded-2xl p-4 flex flex-col sm:flex-row items-center gap-4 sm:gap-6 shadow-sm border border-stone-200/50 dark:border-white/5">
            {/* Circular Progress */}
            <div className="relative w-24 h-24 shrink-0">
              <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                <circle cx="50" cy="50" r="45" fill="none" strokeWidth="8" className="stroke-stone-200 dark:stroke-stone-800" />
                <circle 
                  cx="50" 
                  cy="50" 
                  r="45" 
                  fill="none" 
                  strokeWidth="8" 
                  strokeLinecap="round"
                  className="stroke-amber-500 transition-all duration-1000 ease-out"
                  strokeDasharray="283"
                  strokeDashoffset={dashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-bold text-stone-800 dark:text-stone-200">{goalProgressPercentage}%</span>
              </div>
            </div>

            {/* Goal Text & Edit */}
            <div className="flex-1 w-full min-w-0 flex flex-col items-center sm:items-start text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-between w-full mb-2 gap-2">
                <span className="text-[11px] sm:text-sm font-bold sm:font-medium text-stone-500 dark:text-stone-400 uppercase tracking-wider truncate">Yıllık Okuma Hedefi</span>
                <button 
                  onClick={() => { setTempGoal(String(userProfile.yearlyGoal)); setIsEditingGoal(!isEditingGoal); }}
                  className="text-amber-600 dark:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-500/10 p-1.5 rounded-lg transition-colors shrink-0"
                >
                  <Settings size={16} />
                </button>
              </div>
              
              {isEditingGoal ? (
                <div className="flex items-center justify-center sm:justify-start gap-2 w-full">
                  <input
                    type="number"
                    value={tempGoal}
                    onChange={(e) => setTempGoal(e.target.value)}
                    className="w-16 sm:w-20 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-600 rounded-lg px-2 sm:px-3 py-1.5 text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500 font-medium shrink-0"
                    min="1"
                  />
                  <button onClick={handleSaveGoal} className="bg-amber-500 hover:bg-amber-600 text-white px-2 sm:px-3 py-1.5 rounded-lg text-sm font-medium transition-colors shrink-0">Kaydet</button>
                </div>
              ) : (
                <div className="flex items-baseline justify-center sm:justify-start gap-2 w-full">
                  <span className="text-3xl font-bold text-stone-900 dark:text-white">{completedThisYear}</span>
                  <span className="text-stone-500 dark:text-stone-400 font-medium">/ {userProfile.yearlyGoal} kitap</span>
                </div>
              )}
              <p className="text-xs text-stone-400 dark:text-stone-500 mt-2 sm:mt-1">{currentYear} yılında {completedThisYear} kitap bitirdin.</p>
            </div>
          </div>
        </div>
      </motion.div>


      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* İstatistikler */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="md:col-span-1 space-y-6"
        >
          <div className="glass-panel p-6 rounded-3xl">
            <h2 className="text-sm font-bold text-stone-400 dark:text-stone-500 uppercase tracking-widest mb-6">Özet İstatistikler</h2>
            <div className="space-y-6">
              <div>
                <p className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">Toplam Biten Kitap</p>
                <p className="text-2xl font-bold text-stone-900 dark:text-white">{totalCompletedCount}</p>
              </div>
              <div className="h-px bg-stone-200 dark:bg-white/5" />
              <div>
                <p className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">Okunan Toplam Sayfa</p>
                <p className="text-2xl font-bold text-stone-900 dark:text-white">{totalPagesRead.toLocaleString('tr-TR')}</p>
              </div>
              <div className="h-px bg-stone-200 dark:bg-white/5" />
              <div>
                <p className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">Favori Kategori</p>
                <p className="text-xl font-bold text-amber-600 dark:text-amber-500 truncate">{favoriteCategory}</p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Rozetler */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="md:col-span-2 glass-panel p-6 rounded-3xl flex flex-col"
        >
          <h2 className="text-sm font-bold text-stone-400 dark:text-stone-500 uppercase tracking-widest mb-6 flex items-center justify-between">
            Kazanılan Rozetler
            <span className="bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300 px-2.5 py-1 rounded-full text-xs font-medium">
              {badges.filter(b => b.unlocked).length} / {badges.length}
            </span>
          </h2>
          
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 flex-1">
            {badges.map((badge) => {
              const Icon = badge.icon;
              return (
                <div 
                  key={badge.id}
                  className={`p-4 rounded-2xl border flex flex-col items-center text-center transition-all relative ${
                    badge.unlocked 
                      ? 'bg-white dark:bg-[#1A1E29] border-stone-200 dark:border-white/10 shadow-sm' 
                      : 'bg-stone-50 dark:bg-[#1A1E29]/30 border-stone-100 dark:border-white/5 opacity-60 grayscale'
                  }`}
                >
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-white mb-3 shadow-md ${badge.unlocked ? badge.color : 'bg-stone-300 dark:bg-stone-700 shadow-none'}`}>
                    <Icon size={24} />
                  </div>
                  <h3 className="text-sm font-bold text-stone-800 dark:text-stone-200 mb-1">{badge.name}</h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 leading-tight">{badge.description}</p>
                  {!badge.unlocked && badge.target > 1 && (
                    <p className="mt-2 text-[11px] font-medium text-stone-500 dark:text-stone-400">
                      {badge.current.toLocaleString('tr-TR')} / {badge.target.toLocaleString('tr-TR')}
                    </p>
                  )}
                  
                  {badge.unlocked && (
                    <div className="absolute top-2 right-2 text-emerald-500">
                      <CheckCircle2 size={16} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>

      {/* Detaylı Seans İstatistikleri */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25 }}
        className="grid grid-cols-1 md:grid-cols-3 gap-6"
      >
        <div className="glass-panel p-6 rounded-3xl flex flex-col items-center justify-center text-center">
          <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-4 bg-stone-100 dark:bg-stone-800/50 ${character.color}`}>
            {React.createElement(character.icon, { size: 32 })}
          </div>
          <h2 className="text-sm font-bold text-stone-400 dark:text-stone-500 uppercase tracking-widest mb-1">Okuma Karakteri</h2>
          <p className="text-xl font-bold text-stone-900 dark:text-white mb-1">{character.name}</p>
          <p className="text-sm text-stone-500 dark:text-stone-400">{character.desc}</p>
        </div>

        <div className="glass-panel p-6 rounded-3xl md:col-span-2 flex flex-col justify-center">
          <h2 className="text-sm font-bold text-stone-400 dark:text-stone-500 uppercase tracking-widest mb-6">Odaklanma Seansları</h2>
          <div className="grid grid-cols-2 gap-6">
            <div>
              <p className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">Toplam Odaklanma Süresi</p>
              <p className="text-3xl font-bold text-stone-900 dark:text-white">
                {Math.floor(totalFocusTime / 60)}<span className="text-lg text-stone-500 font-medium">s</span> {totalFocusTime % 60}<span className="text-lg text-stone-500 font-medium">dk</span>
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">En Uzun Seans</p>
              <p className="text-3xl font-bold text-stone-900 dark:text-white">
                {Math.floor(longestSession / 60) > 0 ? `${Math.floor(longestSession / 60)}` : '0'}<span className="text-lg text-stone-500 font-medium">s</span> {longestSession % 60}<span className="text-lg text-stone-500 font-medium">dk</span>
              </p>
            </div>
          </div>
        </div>
      </motion.div>

      <ReadingRhythmCard days={readingDays} sessions={validSessions} today={today} />

      <ReminderCard />

      {/* Isı Haritası (Heatmap) */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="glass-panel p-6 rounded-3xl"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-4">
          <div>
            <h2 className="text-sm font-bold text-stone-400 dark:text-stone-500 uppercase tracking-widest flex items-center gap-2">
              <Calendar size={16} /> Okuma Alışkanlığı Haritası
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">Son 140 günlük okuma ve odaklanma aktiviteniz.</p>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400">
            <span>Az</span>
            <div className="flex gap-1">
              <div className="w-3 h-3 rounded-sm bg-stone-100 dark:bg-stone-800"></div>
              <div className="w-3 h-3 rounded-sm bg-amber-200 dark:bg-amber-900/40"></div>
              <div className="w-3 h-3 rounded-sm bg-amber-400 dark:bg-amber-700/60"></div>
              <div className="w-3 h-3 rounded-sm bg-amber-500 dark:bg-amber-500"></div>
              <div className="w-3 h-3 rounded-sm bg-amber-600 dark:bg-amber-400"></div>
            </div>
            <span>Çok</span>
          </div>
        </div>

        <div className="w-full overflow-x-auto pb-4 hide-scrollbar">
          <div className="inline-grid grid-rows-7 grid-flow-col gap-1.5">
            {heatmapDays.map((day, i) => (
              <div 
                key={i} 
                title={`${day.date}: ${day.count} aktivite`}
                className={`w-3 h-3 md:w-4 md:h-4 rounded-sm transition-colors hover:ring-2 hover:ring-offset-1 hover:ring-amber-500 hover:ring-offset-white dark:hover:ring-offset-[#1A1E29] ${getIntensityClass(day.count)}`}
              />
            ))}
          </div>
        </div>
      </motion.div>

      {/* Yıl Özeti */}
      <button
        onClick={() => setShowRecap(true)}
        className="w-full glass-panel p-6 rounded-3xl flex items-center gap-4 text-left group"
      >
        <span className="p-3 rounded-2xl bg-amber-500/10 text-amber-500 shrink-0"><Sparkles size={24} /></span>
        <span className="flex-1 min-w-0">
          <span className="block text-lg font-serif font-semibold text-stone-900 dark:text-stone-100">Yıl Özeti</span>
          <span className="block text-sm text-stone-500 dark:text-stone-400">Bir yılda okuduklarını paylaşılabilir bir karta dönüştür.</span>
        </span>
        <ChevronRight size={20} className="text-stone-400 shrink-0 group-hover:translate-x-1 transition-transform" />
      </button>
      {showRecap && <YearRecapModal onClose={() => setShowRecap(false)} />}

      <DataTools />

    </div>
  );
}
