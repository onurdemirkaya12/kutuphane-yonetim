// Not ekleme ve düzenleme formlarında ortak parçalar
import React, { useMemo } from 'react';
import { Lightbulb, Quote } from 'lucide-react';
import { Book, NoteKind } from '../types';
import { cn } from '../lib/utils';

/** Alıntı / Düşünce seçimi */
export function NoteKindToggle({ value, onChange, className }: { value: NoteKind | undefined; onChange: (kind: NoteKind) => void; className?: string }) {
  const option = (kind: NoteKind, label: string, Icon: typeof Quote) => (
    <button
      type="button"
      role="radio"
      aria-checked={value === kind}
      onClick={() => onChange(kind)}
      className={cn(
        'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
        value === kind
          ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 shadow-sm'
          : 'text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
      )}
    >
      <Icon size={14} className={value === kind ? (kind === 'quote' ? 'text-amber-500' : 'text-sky-500') : ''} />
      {label}
    </button>
  );
  return (
    <div role="radiogroup" aria-label="Not türü" className={cn('inline-flex p-1 rounded-xl bg-stone-100 dark:bg-stone-800', className)}>
      {option('quote', 'Alıntı', Quote)}
      {option('thought', 'Düşünce', Lightbulb)}
    </div>
  );
}

/** Kitap seçimi: boş değer kitapsız demek. Okunanlar üstte, kalanlar alfabetik. */
export function BookSelect({ books, value, onChange, className, id }: {
  books: Book[];
  value: string;
  onChange: (bookId: string) => void;
  className?: string;
  id?: string;
}) {
  const sorted = useMemo(
    () => [...books].sort((a, b) => (a.title || '').localeCompare(b.title || '', 'tr')),
    [books]
  );
  const missing = !!value && !books.some(b => b.id === value);
  return (
    <select id={id} value={value} onChange={e => onChange(e.target.value)} className={className}>
      <option value="">Kitapsız not</option>
      {missing && <option value={value}>Silinmiş kitap</option>}
      <optgroup label="Şu An Okunanlar">
        {sorted.filter(b => b.status === 'reading').map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
      </optgroup>
      <optgroup label="Tüm Kitaplar">
        {sorted.filter(b => b.status !== 'reading').map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
      </optgroup>
    </select>
  );
}

/** Sayfa alanının değeri: boş ya da pozitif tam sayı değilse undefined */
export function parsePage(text: string): number | undefined {
  const page = Number(text);
  return text.trim() && Number.isInteger(page) && page > 0 ? page : undefined;
}
