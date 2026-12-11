import React, { useEffect, useMemo, useState } from 'react';
import { AlarmClock, Check, Flame, Settings, Target } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { cn } from '../lib/utils';
import { loadReminder, REMINDER_CHANGED, reminderDue } from '../lib/reminder';
import { addDays, computeStreak, DailyGoalType, DayReading, formatDay, MAX_DAILY_GOAL } from '../lib/habits';

const UNIT: Record<DailyGoalType, string> = { pages: 'sayfa', minutes: 'dakika' };

const weekdayShort = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('tr-TR', { weekday: 'short', timeZone: 'UTC' });

/** Genel Bakış: bugünkü hedef, gün serisi ve son 7 gün */
export function HabitCard({ days, today }: { days: Map<string, DayReading>; today: string }) {
  const { userProfile, updateUserProfile, viewingUserId } = useAppContext();
  const { dailyGoal: goal, dailyGoalType: goalType } = userProfile;

  const [editing, setEditing] = useState(false);
  const [tempType, setTempType] = useState<DailyGoalType>(goalType);
  const [tempGoal, setTempGoal] = useState('');
  const [error, setError] = useState('');

  const streak = useMemo(() => computeStreak(days, today), [days, today]);

  // Profil'de kurulan okuma saati geçtiyse ve bugün okunmadıysa küçük hatırlatma (yalnızca bu cihazda)
  const [reminder, setReminder] = useState(() => loadReminder());
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const reload = () => setReminder(loadReminder());
    const tick = window.setInterval(() => setNow(new Date()), 60000);
    window.addEventListener(REMINDER_CHANGED, reload);
    window.addEventListener('storage', reload);
    return () => {
      clearInterval(tick);
      window.removeEventListener(REMINDER_CHANGED, reload);
      window.removeEventListener('storage', reload);
    };
  }, []);
  const showReminder = !viewingUserId && !streak.readToday && reminderDue(reminder, now);
  const todayReading = days.get(today) || { pages: 0, minutes: 0 };
  const done = todayReading[goalType];
  const percent = Math.min(100, Math.round((done / goal) * 100));
  const otherType: DailyGoalType = goalType === 'pages' ? 'minutes' : 'pages';
  const otherDone = todayReading[otherType];

  const startEditing = () => {
    setTempType(goalType);
    setTempGoal(String(goal));
    setError('');
    setEditing(true);
  };

  const saveGoal = () => {
    const n = /^\d+$/.test(tempGoal.trim()) ? parseInt(tempGoal, 10) : NaN;
    if (!(n >= 1 && n <= MAX_DAILY_GOAL)) {
      setError(`1 ile ${MAX_DAILY_GOAL} arasında bir sayı yaz.`);
      return;
    }
    updateUserProfile({ dailyGoal: n, dailyGoalType: tempType });
    setEditing(false);
  };

  const goalText = done >= goal
    ? 'Bugünkü hedefin tamam! 🎉'
    : done > 0 || otherDone > 0
      ? `Hedefe ${goal - done} ${UNIT[goalType]} kaldı.`
      : 'Bugün henüz kayıt yok. Birkaç sayfa bile seriyi sürdürür.';

  const streakText = streak.current === 0
    ? 'Bugün oku, yeni bir seri başlat.'
    : streak.readToday
      ? 'Bugün de okudun, seri sürüyor.'
      : streak.atRisk
        ? 'Son 7 günde bir gün kaçırdın; bugün okumazsan seri sıfırlanır.'
        : 'Bugün okuyunca seri bir gün uzar.';

  return (
    <section className="glass-panel rounded-3xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10" aria-label="Okuma alışkanlığı">
      {/* Bugünkü hedef */}
      <div className="min-w-0">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-serif font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Target size={20} className="text-amber-500" /> Bugünkü Hedef
          </h2>
          {/* Hedefi yalnızca hesabın sahibi değiştirebilir */}
          {!viewingUserId && !editing && (
            <button onClick={startEditing} className="p-2 -m-1 rounded-lg text-stone-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition-colors" title="Günlük hedefi değiştir" aria-label="Günlük hedefi değiştir">
              <Settings size={18} />
            </button>
          )}
        </div>

        {editing ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-stone-600 dark:text-stone-300">Günde</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_DAILY_GOAL}
                autoFocus
                aria-label="Günlük hedef"
                value={tempGoal}
                onChange={e => { setTempGoal(e.target.value); setError(''); }}
                onKeyDown={e => { if (e.key === 'Enter') saveGoal(); if (e.key === 'Escape') setEditing(false); }}
                className="w-20 px-3 py-1.5 bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-600 rounded-lg text-stone-800 dark:text-stone-200 font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
              <div className="flex bg-stone-200/60 dark:bg-white/5 rounded-lg p-1">
                {(['pages', 'minutes'] as const).map(type => (
                  <button
                    key={type}
                    onClick={() => setTempType(type)}
                    aria-pressed={tempType === type}
                    className={cn(
                      'px-3 py-1 text-sm font-medium rounded-md transition-colors',
                      tempType === type ? 'bg-white dark:bg-stone-700 shadow-sm text-amber-700 dark:text-amber-400' : 'text-stone-500 dark:text-stone-400'
                    )}
                  >{UNIT[type]}</button>
                ))}
              </div>
            </div>
            {error && <p className="text-xs text-red-500">{error}</p>}
            <div className="flex gap-2">
              <button onClick={saveGoal} className="px-4 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold rounded-lg transition-colors">Kaydet</button>
              <button onClick={() => setEditing(false)} className="px-4 py-1.5 text-sm font-medium text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200">Vazgeç</button>
            </div>
          </div>
        ) : (
          <>
            <p className="flex items-baseline gap-2 mb-3">
              <span className="text-4xl font-bold text-stone-900 dark:text-white tabular-nums">{done}</span>
              <span className="text-stone-500 dark:text-stone-400 font-medium">/ {goal} {UNIT[goalType]}</span>
            </p>
            <div
              className="h-3 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden"
              role="progressbar" aria-label="Bugünkü hedef" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
            >
              <div className={cn('h-full rounded-full transition-all duration-700', done >= goal ? 'bg-emerald-500' : 'bg-amber-500')} style={{ width: `${percent}%` }} />
            </div>
            <p className="text-sm text-stone-500 dark:text-stone-400 mt-3">
              {goalText}{otherDone > 0 && ` Bugün ${done > 0 ? 'ayrıca ' : ''}${otherDone} ${UNIT[otherType]} okudun.`}
            </p>
            {showReminder && (
              <p role="status" className="mt-3 flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-sm text-amber-800 dark:text-amber-300">
                <AlarmClock size={16} className="shrink-0" /> Okuma saatin geldi ({reminder?.time}). Birkaç sayfa bile seriyi sürdürür.
              </p>
            )}
            {goalType === 'minutes' && !viewingUserId && done < goal && (
              <p className="text-xs text-stone-400 dark:text-stone-500 mt-1">Süreyi sağ alttaki turuncu zamanlayıcı düğmesiyle kaydedebilirsin.</p>
            )}
          </>
        )}
      </div>

      {/* Gün serisi */}
      <div className="min-w-0 border-t md:border-t-0 md:border-l border-stone-200 dark:border-white/10 pt-6 md:pt-0 md:pl-10">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-lg font-serif font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Flame size={20} className={streak.current > 0 ? 'text-orange-500' : 'text-stone-400'} /> Gün Serisi
          </h2>
          {streak.longest > 0 && <span className="text-xs font-medium text-stone-500 dark:text-stone-400">Rekorun: {streak.longest} gün</span>}
        </div>
        <p className="flex items-baseline gap-2 mb-3">
          <span className="text-4xl font-bold text-stone-900 dark:text-white tabular-nums">{streak.current}</span>
          <span className="text-stone-500 dark:text-stone-400 font-medium">gün</span>
        </p>
        <div className="flex justify-between gap-1 max-w-sm">
          {Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map(date => {
            const read = days.has(date);
            return (
              <div key={date} className="flex flex-col items-center gap-1" title={`${formatDay(date, today)}: ${read ? 'okudun' : 'kayıt yok'}`}>
                <div className={cn(
                  'w-7 h-7 rounded-full flex items-center justify-center',
                  read ? 'bg-orange-500 text-white' : 'bg-stone-200 dark:bg-stone-800',
                  date === today && 'ring-2 ring-offset-2 ring-orange-300 dark:ring-orange-500/50 ring-offset-white dark:ring-offset-[#151820]'
                )}>
                  {read && <Check size={14} strokeWidth={3} aria-label="okundu" />}
                </div>
                <span className={cn('text-[11px]', date === today ? 'font-bold text-stone-800 dark:text-stone-200' : 'text-stone-500 dark:text-stone-400')}>{weekdayShort(date)}</span>
              </div>
            );
          })}
        </div>
        <p className={cn('text-sm mt-3', streak.atRisk ? 'text-orange-600 dark:text-orange-400 font-medium' : 'text-stone-500 dark:text-stone-400')}>{streakText}</p>
        <p className="text-xs text-stone-400 dark:text-stone-500 mt-1">7 günde bir gün kaçırmak seriyi bozmaz.</p>
      </div>
    </section>
  );
}
