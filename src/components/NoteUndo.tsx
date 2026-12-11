import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Undo2 } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { Note } from '../types';

const UNDO_MS = 7000;

/**
 * Notu onay sormadan siler ve birkaç saniye "Geri al" bildirimi gösterir.
 * Bildirim, sayfanın altında ve açık pencerelerin üstünde görünür.
 */
export function useNoteDeleteWithUndo() {
  const { deleteNote, restoreNote } = useAppContext();
  const [deleted, setDeleted] = useState<Note | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const remove = useCallback((note: Note) => {
    deleteNote(note.id);
    setDeleted(note);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setDeleted(null), UNDO_MS);
  }, [deleteNote]);

  const undo = () => {
    if (deleted) restoreNote(deleted);
    clearTimeout(timer.current);
    setDeleted(null);
  };

  const toast = deleted ? createPortal(
    <div role="status" className="fixed z-[80] left-1/2 -translate-x-1/2 bottom-24 md:bottom-8 flex items-center gap-4 pl-5 pr-2 py-2 rounded-2xl bg-stone-900 dark:bg-stone-100 text-stone-100 dark:text-stone-900 shadow-2xl text-sm">
      <span>Not silindi.</span>
      <button onClick={undo} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold text-amber-400 dark:text-amber-600 hover:bg-white/10 dark:hover:bg-black/5">
        <Undo2 size={16} /> Geri al
      </button>
    </div>,
    document.body
  ) : null;

  return { remove, toast };
}
