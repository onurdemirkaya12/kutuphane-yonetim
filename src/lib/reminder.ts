// Takvim hatırlatması: telefonun takvimine tekrarlanan "Okuma zamanı" etkinliği.
// Bildirimi takvim uygulaması gönderir; sunucu gerekmez. Tercih yalnızca bu cihazda saklanır.
import { addDays } from './habits';

export interface ReminderPrefs {
  time: string; // HH:MM
  /** 0 = pazar … 6 = cumartesi */
  days: number[];
  minutes: number;
  /** Site açıkken, saat geçtiyse ve o gün okunmadıysa Genel Bakış'ta hatırlat */
  inApp: boolean;
}

export const DEFAULT_REMINDER: ReminderPrefs = { time: '21:30', days: [0, 1, 2, 3, 4, 5, 6], minutes: 30, inApp: true };
const KEY = 'readingReminder';
export const REMINDER_CHANGED = 'reading-reminder-changed';

/** Pazartesiden başlayan sıra */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const DAY_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

const isTime = (t: unknown): t is string => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

export function loadReminder(): ReminderPrefs | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw || !isTime(raw.time) || !Array.isArray(raw.days)) return null;
    const days = [...new Set<number>(raw.days.filter((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6))].sort();
    if (!days.length) return null;
    return { time: raw.time, days, minutes: [15, 30, 45, 60].includes(raw.minutes) ? raw.minutes : 30, inApp: raw.inApp !== false };
  } catch {
    return null;
  }
}

export function saveReminder(prefs: ReminderPrefs | null) {
  if (prefs) localStorage.setItem(KEY, JSON.stringify(prefs));
  else localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(REMINDER_CHANGED));
}

/** "Her gün", "Hafta içi", "Pzt, Çar, Cum" */
export function daysText(days: number[]): string {
  const set = new Set(days);
  if (set.size === 7) return 'Her gün';
  if (set.size === 5 && [1, 2, 3, 4, 5].every(d => set.has(d))) return 'Hafta içi';
  if (set.size === 2 && set.has(0) && set.has(6)) return 'Hafta sonu';
  return WEEK_ORDER.filter(d => set.has(d)).map(d => DAY_SHORT[d]).join(', ');
}

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Seçili günlerden bugün ya da sonraki ilk gün */
export function firstDay(prefs: ReminderPrefs, today: string): string {
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, i);
    if (prefs.days.includes(weekday(d))) return d;
  }
  return today;
}

const stamp = (date: string, time: string) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`;

function endOf(date: string, time: string, minutes: number) {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const d = total >= 1440 ? addDays(date, 1) : date;
  const t = total % 1440;
  return stamp(d, `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`);
}

function rrule(prefs: ReminderPrefs) {
  return prefs.days.length === 7
    ? 'RRULE:FREQ=DAILY'
    : `RRULE:FREQ=WEEKLY;BYDAY=${WEEK_ORDER.filter(d => prefs.days.includes(d)).map(d => BYDAY[d]).join(',')}`;
}

const TITLE = '📖 Okuma zamanı';
const details = (siteUrl: string) => `Kitabını al, birkaç sayfa oku. Okuduğun sayfaları kaydetmeyi unutma: ${siteUrl}`;

/** Google Takvim'de etkinlik ekleme sayfası (kaydetmeden önce kullanıcı görür) */
export function googleCalendarUrl(prefs: ReminderPrefs, today: string, siteUrl: string): string {
  const start = firstDay(prefs, today);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: TITLE,
    details: details(siteUrl),
    dates: `${stamp(start, prefs.time)}/${endOf(start, prefs.time, prefs.minutes)}`,
    recur: rrule(prefs),
    ctz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

/** iPhone, Outlook ve diğer takvimler için .ics dosyası. Saat cihazın kendi saat dilimindedir. */
export function buildIcs(prefs: ReminderPrefs, today: string, siteUrl: string, now = new Date()): string {
  const start = firstDay(prefs, today);
  const utc = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kutuphanem//Okuma Hatirlatmasi//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:okuma-${now.getTime()}@kutuphanem`,
    `DTSTAMP:${utc}`,
    `DTSTART:${stamp(start, prefs.time)}`,
    `DTEND:${endOf(start, prefs.time, prefs.minutes)}`,
    rrule(prefs),
    `SUMMARY:${icsText(TITLE)}`,
    `DESCRIPTION:${icsText(details(siteUrl))}`,
    `URL:${siteUrl}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${icsText(TITLE)}`,
    'TRIGGER:-PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

/** Bugün hatırlatma günü mü ve saati geçti mi */
export function reminderDue(prefs: ReminderPrefs | null, now: Date): boolean {
  if (!prefs || !prefs.inApp || !prefs.days.includes(now.getDay())) return false;
  const [h, m] = prefs.time.split(':').map(Number);
  return now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
}
