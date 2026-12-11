import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, Plus, Swords, Trash2, X } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import type { Challenge, ChallengeKind } from '../types';
import type { DayReading } from '../lib/habits';
import {
  challengeProgress, challengeStatus, ChallengeDraft, ChallengeStatus, daysLeft, describeGoal, KIND_INFO, knownCategories,
  monthEnd, monthlySuggestions, monthStart, paceHint, periodLabel, validateDraft, weekEnd, weekStart,
} from '../lib/challenges';
import { cn } from '../lib/utils';

type Period = 'week' | 'month' | 'custom';
const KINDS = Object.keys(KIND_INFO) as ChallengeKind[];

interface Row { c: Challenge; progress: number; status: ChallengeStatus }

/** Genel Bakış: aktif meydan okumalar, öneriler, yeni ekleme ve geçmiş */
export function ChallengesCard({ days, today }: { days: Map<string, DayReading>; today: string }) {
  const { books, challenges, addChallenge, deleteChallenge, viewingUserId } = useAppContext();
  const readOnly = !!viewingUserId;
  const [formOpen, setFormOpen] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [error, setError] = useState('');

  const rows = useMemo<Row[]>(() => challenges.map(c => {
    const progress = challengeProgress(c, days, books);
    return { c, progress, status: challengeStatus(c, progress, today) };
  }), [challenges, days, books, today]);

  // Süresi süren (bitmiş olsa da) meydan okumalar üstte; süresi geçenler geçmişte
  const current = rows.filter(r => r.c.end >= today).sort((a, b) => a.c.end.localeCompare(b.c.end));
  const past = rows.filter(r => r.c.end < today).sort((a, b) => b.c.end.localeCompare(a.c.end));
  const suggestions = useMemo(() => (readOnly ? [] : monthlySuggestions(days, books, challenges, today)), [readOnly, days, books, challenges, today]);

  const add = async (draft: ChallengeDraft) => {
    const problem = validateDraft(draft, today);
    if (problem) { setError(problem); return false; }
    setError('');
    try {
      await addChallenge(draft);
      return true;
    } catch (e) {
      console.error('Meydan okuma eklenemedi:', e);
      setError('Kaydedilemedi. İnternet bağlantını kontrol edip yeniden dene.');
      return false;
    }
  };

  const remove = async (c: Challenge) => {
    if (!window.confirm(`"${describeGoal(c)}" meydan okuması silinsin mi?`)) return;
    try { await deleteChallenge(c.id); } catch (e) { console.error(e); setError('Silinemedi.'); }
  };

  return (
    <section aria-labelledby="challenges-title" className="glass-panel rounded-3xl p-6">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 id="challenges-title" className="text-lg font-serif font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
          <Swords size={20} className="text-rose-500" /> Meydan Okumalar
        </h2>
        {!readOnly && !formOpen && (
          <button onClick={() => { setFormOpen(true); setError(''); }} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10">
            <Plus size={16} /> Yeni
          </button>
        )}
      </div>

      {formOpen && <ChallengeForm today={today} onCancel={() => { setFormOpen(false); setError(''); }} onSave={async d => { if (await add(d)) setFormOpen(false); }} />}
      {error && <p role="alert" className="mb-3 text-sm text-red-500">{error}</p>}

      {current.length > 0 ? (
        <ul className="space-y-4">
          {current.map(r => <React.Fragment key={r.c.id}><ChallengeRow row={r} today={today} onDelete={readOnly ? undefined : () => remove(r.c)} /></React.Fragment>)}
        </ul>
      ) : !formOpen && (
        <p className="text-sm text-stone-500 dark:text-stone-400">
          Kısa süreli hedefler koy; ilerlemen okuma kayıtlarından kendiliğinden hesaplanır.
        </p>
      )}

      {!formOpen && suggestions.length > 0 && (
        <div className="mt-5">
          <p className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-2">Bu ay için öneriler</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map(s => (
              <button
                key={s.kind}
                onClick={() => add(s)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-full text-sm bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/20"
              >
                <Plus size={14} /> {describeGoal(s)}
              </button>
            ))}
          </div>
        </div>
      )}

      {past.length > 0 && (
        <div className="mt-5 border-t border-stone-200 dark:border-white/10 pt-4">
          <button onClick={() => setShowPast(v => !v)} aria-expanded={showPast} className="flex items-center gap-1 text-sm font-medium text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200">
            <ChevronDown size={16} className={cn('transition-transform', showPast && 'rotate-180')} />
            Geçmiş ({past.filter(r => r.status === 'done').length} tamamlandı / {past.length})
          </button>
          {showPast && (
            <ul className="mt-3 space-y-2">
              {past.map(r => (
                <li key={r.c.id} className="flex items-center gap-2 text-sm">
                  {r.status === 'done'
                    ? <Check size={16} className="shrink-0 text-emerald-500" aria-label="Tamamlandı" />
                    : <X size={16} className="shrink-0 text-stone-400" aria-label="Kaçırıldı" />}
                  <span className={cn('flex-1 min-w-0', r.status === 'done' ? 'text-stone-700 dark:text-stone-200' : 'text-stone-500 dark:text-stone-400')}>
                    {periodLabel(r.c.start, r.c.end, today)} {describeGoal(r.c)}
                    <span className="text-xs text-stone-400"> · {r.progress.toLocaleString('tr-TR')}/{r.c.target.toLocaleString('tr-TR')}</span>
                  </span>
                  {!readOnly && (
                    <button onClick={() => remove(r.c)} className="p-1 text-stone-400 hover:text-red-500" aria-label="Sil"><Trash2 size={14} /></button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function ChallengeRow({ row, today, onDelete }: { row: Row; today: string; onDelete?: () => void }) {
  const { c, progress, status } = row;
  const percent = Math.min(100, Math.round((progress / c.target) * 100));
  const left = daysLeft(c, today);
  const hint = status === 'active' ? paceHint(c, progress, today) : '';
  const unit = KIND_INFO[c.kind].unit;

  return (
    <li className="group">
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <p className="text-sm font-medium text-stone-800 dark:text-stone-200">
          <span className="text-stone-500 dark:text-stone-400">{periodLabel(c.start, c.end, today)}</span> {describeGoal(c)}
        </p>
        {onDelete && (
          <button onClick={onDelete} className="p-1 -m-1 text-stone-400 hover:text-red-500 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 focus:opacity-100" aria-label="Meydan okumayı sil">
            <Trash2 size={14} />
          </button>
        )}
      </div>
      <div className="h-2.5 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={describeGoal(c)}>
        <div className={cn('h-full rounded-full transition-all duration-700', status === 'done' ? 'bg-emerald-500' : 'bg-rose-500')} style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
        {status === 'done'
          ? <span className="text-emerald-600 dark:text-emerald-400 font-medium">Tamamlandı! 🎉 {progress.toLocaleString('tr-TR')} {unit}</span>
          : status === 'upcoming'
            ? `Başlangıç: ${periodLabel(c.start, c.start, today)}`
            : `${progress.toLocaleString('tr-TR')} / ${c.target.toLocaleString('tr-TR')} ${unit} · ${left === 1 ? 'son gün' : `${left} gün kaldı`}${hint ? ` · ${hint}` : ''}`}
      </p>
    </li>
  );
}

function ChallengeForm({ today, onSave, onCancel }: { today: string; onSave: (d: ChallengeDraft) => void; onCancel: () => void }) {
  const { books } = useAppContext();
  const categories = useMemo(() => knownCategories(books), [books]);
  const [kind, setKind] = useState<ChallengeKind>('pages');
  const [target, setTarget] = useState('300');
  const [period, setPeriod] = useState<Period>('month');
  const [end, setEnd] = useState('');
  const [category, setCategory] = useState(categories[0] || '');
  const [minPages, setMinPages] = useState('500');
  const [saving, setSaving] = useState(false);

  const range = period === 'week' ? { start: weekStart(today), end: weekEnd(today) }
    : period === 'month' ? { start: monthStart(today), end: monthEnd(today) }
      : { start: today, end };

  const draft: ChallengeDraft = {
    kind,
    target: Number(target),
    ...range,
    ...(kind === 'category' ? { category } : {}),
    ...(kind === 'longBook' ? { minPages: Number(minPages) } : {}),
  };

  const defaults: Record<ChallengeKind, string> = { pages: '300', books: '2', days: '15', minutes: '300', category: '1', longBook: '1' };
  const chip = (active: boolean) => cn('px-2.5 py-1 rounded-lg text-sm border transition-colors', active ? 'bg-rose-600 border-rose-600 text-white' : 'bg-white dark:bg-white/5 border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300 hover:border-rose-400');
  const field = 'px-3 py-1.5 text-sm bg-white dark:bg-white/5 dark:[color-scheme:dark] border border-stone-200 dark:border-white/10 rounded-lg text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-rose-500';

  return (
    <form
      onSubmit={async e => { e.preventDefault(); setSaving(true); await onSave(draft); setSaving(false); }}
      className="mb-5 p-4 rounded-2xl bg-stone-50 dark:bg-white/5 border border-stone-200 dark:border-white/10 space-y-3"
    >
      <div role="group" aria-label="Tür" className="flex flex-wrap gap-1.5">
        {KINDS.map(k => (
          <button type="button" key={k} aria-pressed={kind === k} onClick={() => { setKind(k); setTarget(defaults[k]); }} className={chip(kind === k)}>{KIND_INFO[k].label}</button>
        ))}
      </div>
      <p className="text-xs text-stone-500 dark:text-stone-400">{KIND_INFO[kind].help}</p>

      <div className="flex flex-wrap items-center gap-2 text-sm text-stone-700 dark:text-stone-300">
        <input type="number" inputMode="numeric" min={1} aria-label="Hedef" value={target} onChange={e => setTarget(e.target.value)} className={cn(field, 'w-24')} />
        <span>{KIND_INFO[kind].unit}</span>
        {kind === 'category' && (
          <>
            <span>·</span>
            <input list="challenge-categories" aria-label="Kategori" value={category} onChange={e => setCategory(e.target.value)} placeholder="Kategori" className={cn(field, 'w-40')} />
            <datalist id="challenge-categories">{categories.map(c => <option key={c} value={c} />)}</datalist>
          </>
        )}
        {kind === 'longBook' && (
          <>
            <span>· en az</span>
            <input type="number" inputMode="numeric" min={100} step={50} aria-label="En az sayfa" value={minPages} onChange={e => setMinPages(e.target.value)} className={cn(field, 'w-24')} />
            <span>sayfalık</span>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {([['week', 'Bu hafta'], ['month', 'Bu ay'], ['custom', 'Bitiş tarihi seç']] as const).map(([p, label]) => (
          <button type="button" key={p} aria-pressed={period === p} onClick={() => setPeriod(p)} className={chip(period === p)}>{label}</button>
        ))}
        {period === 'custom' && <input type="date" aria-label="Bitiş tarihi" min={today} value={end} onChange={e => setEnd(e.target.value)} className={field} />}
      </div>

      {(period !== 'custom' || end) && (
        <p className="text-sm text-stone-600 dark:text-stone-300">
          Önizleme: <strong>{periodLabel(range.start, range.end || today, today)} {describeGoal({ ...draft, target: Number(target) || 0 })}</strong>
        </p>
      )}

      <div className="flex gap-2">
        <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-lg text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50">Başlat</button>
        <button type="button" onClick={onCancel} className="px-4 py-1.5 rounded-lg text-sm font-medium text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200">Vazgeç</button>
      </div>
    </form>
  );
}
