import React, { useState } from 'react';
import { BellRing, CalendarPlus, Download, Trash2 } from 'lucide-react';
import { useToday } from '../hooks/useToday';
import { cn, downloadBlob } from '../lib/utils';
import {
  buildIcs, DAY_SHORT, daysText, DEFAULT_REMINDER, googleCalendarUrl, loadReminder, ReminderPrefs, saveReminder, WEEK_ORDER,
} from '../lib/reminder';

const siteUrl = () => window.location.origin;

/** Profil: telefonun takvimine tekrarlanan okuma hatırlatması ekleme */
export function ReminderCard() {
  const today = useToday();
  const [saved, setSaved] = useState<ReminderPrefs | null>(() => loadReminder());
  const [prefs, setPrefs] = useState<ReminderPrefs>(() => loadReminder() || DEFAULT_REMINDER);
  const [added, setAdded] = useState(false);

  const changedSinceSave = !!saved && (saved.time !== prefs.time || saved.minutes !== prefs.minutes || daysText(saved.days) !== daysText(prefs.days));
  const valid = prefs.days.length > 0 && /^\d{2}:\d{2}$/.test(prefs.time);

  const toggleDay = (d: number) => setPrefs(p => ({ ...p, days: p.days.includes(d) ? p.days.filter(x => x !== d) : [...p.days, d].sort() }));

  const remember = (next: ReminderPrefs) => {
    saveReminder(next);
    setSaved(next);
    setAdded(true);
  };

  const addToGoogle = () => {
    window.open(googleCalendarUrl(prefs, today, siteUrl()), '_blank', 'noopener');
    remember(prefs);
  };

  const downloadIcs = () => {
    downloadBlob(new Blob([buildIcs(prefs, today, siteUrl())], { type: 'text/calendar;charset=utf-8' }), 'okuma-hatirlatmasi.ics');
    remember(prefs);
  };

  const toggleInApp = () => {
    const next = { ...prefs, inApp: !prefs.inApp };
    setPrefs(next);
    if (saved) { saveReminder({ ...saved, inApp: next.inApp }); setSaved({ ...saved, inApp: next.inApp }); }
  };

  const remove = () => {
    saveReminder(null);
    setSaved(null);
    setAdded(false);
  };

  const pill = (active: boolean) => cn(
    'px-2.5 py-1.5 rounded-lg text-sm font-medium border transition-colors',
    active ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white dark:bg-white/5 border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300 hover:border-indigo-400',
  );

  return (
    <section aria-labelledby="reminder-title" className="glass-panel p-6 rounded-3xl">
      <h2 id="reminder-title" className="text-sm font-bold text-stone-400 dark:text-stone-500 uppercase tracking-widest mb-2 flex items-center gap-2">
        <BellRing size={16} /> Okuma Hatırlatması
      </h2>
      <p className="text-sm text-stone-600 dark:text-stone-300 mb-5">
        Takvimine tekrarlanan bir "📖 Okuma zamanı" etkinliği eklenir. Bildirimi takvim uygulaman gönderir; site kapalıyken de çalışır.
      </p>

      {saved && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-100 dark:border-indigo-500/20 text-sm">
          <span className="text-indigo-700 dark:text-indigo-300">Takvimine eklediğin: <strong>{daysText(saved.days)} {saved.time}</strong></span>
          <button onClick={remove} className="flex items-center gap-1 text-xs text-stone-500 hover:text-red-500" title="Bu cihazdaki kaydı siler; takvimdeki etkinliği takviminden silmelisin">
            <Trash2 size={14} /> Kaydı kaldır
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-4 mb-4">
        <label className="text-xs font-medium text-stone-500 dark:text-stone-400">
          Saat
          <input
            type="time"
            value={prefs.time}
            onChange={e => e.target.value && setPrefs(p => ({ ...p, time: e.target.value }))}
            className="block mt-1 px-3 py-2 text-sm bg-white dark:bg-white/5 dark:[color-scheme:dark] border border-stone-200 dark:border-white/10 rounded-lg text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </label>
        <label className="text-xs font-medium text-stone-500 dark:text-stone-400">
          Süre
          <select
            value={prefs.minutes}
            onChange={e => setPrefs(p => ({ ...p, minutes: Number(e.target.value) }))}
            className="block mt-1 px-3 py-2 text-sm bg-white dark:bg-[#151820] border border-stone-200 dark:border-white/10 rounded-lg text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {[15, 30, 45, 60].map(m => <option key={m} value={m}>{m} dakika</option>)}
          </select>
        </label>
      </div>

      <div role="group" aria-label="Günler" className="flex flex-wrap gap-1.5 mb-2">
        {WEEK_ORDER.map(d => (
          <button key={d} type="button" aria-pressed={prefs.days.includes(d)} onClick={() => toggleDay(d)} className={pill(prefs.days.includes(d))}>{DAY_SHORT[d]}</button>
        ))}
      </div>
      <p className="text-xs text-stone-500 dark:text-stone-400 mb-5">
        {valid ? `${daysText(prefs.days)} ${prefs.time}, ${prefs.minutes} dakika.` : 'En az bir gün seç.'}
      </p>

      <div className="flex flex-col sm:flex-row gap-2">
        <button onClick={addToGoogle} disabled={!valid} className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50">
          <CalendarPlus size={18} /> Google Takvim'e ekle
        </button>
        <button onClick={downloadIcs} disabled={!valid} className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold bg-stone-100 dark:bg-white/5 text-stone-700 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-white/10 disabled:opacity-50">
          <Download size={18} /> iPhone / Outlook için dosya indir
        </button>
      </div>

      <ul className="mt-4 space-y-1 text-xs text-stone-500 dark:text-stone-400 list-disc pl-4">
        <li>Google Takvim açılınca "Kaydet"e bas. Bildirim, takviminin varsayılan süresiyle gelir; kaydetmeden önce değiştirebilirsin.</li>
        <li>iPhone'da inen dosyaya dokun ve "Tümünü Ekle"yi seç.</li>
        <li>Hatırlatma, o gün okumuş olsan da gelir. Saati değiştirirsen takvimindeki eski etkinliği sil.</li>
      </ul>

      {changedSinceSave ? (
        <p role="status" className="mt-3 text-sm text-amber-600 dark:text-amber-400">
          Takvimindeki etkinlik eski ayarda kaldı. Yenisini ekle ve takviminden eskisini sil.
        </p>
      ) : added && (
        <p role="status" className="mt-3 text-sm text-emerald-600 dark:text-emerald-400">
          Takvim açıldı ya da dosya indirildi. Ekledikten sonra telefonunda takvim bildirimlerinin açık olduğundan emin ol.
        </p>
      )}

      <label className="mt-5 flex items-start gap-2 text-sm text-stone-700 dark:text-stone-300 cursor-pointer">
        <input type="checkbox" checked={prefs.inApp} onChange={toggleInApp} className="mt-0.5 w-4 h-4 accent-indigo-600" />
        <span>
          Site açıkken de hatırlat
          <span className="block text-xs text-stone-500 dark:text-stone-400">Saat geçtiyse ve o gün henüz okumadıysan Genel Bakış'ta küçük bir uyarı çıkar.</span>
        </span>
      </label>
    </section>
  );
}
