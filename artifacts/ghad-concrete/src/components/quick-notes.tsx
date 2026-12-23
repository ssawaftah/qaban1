import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { changeQuickNotes, parseQuickNotes, QUICK_NOTES_KEY, type QuickNote, type QuickNoteChange } from '@/lib/quick-notes';
import './quick-notes.css';

function initialNotes(): QuickNote[] {
  try {
    return parseQuickNotes(window.localStorage.getItem(QUICK_NOTES_KEY));
  } catch {
    return [];
  }
}

export function QuickNotes() {
  const [notes, setNotes] = useState(initialNotes);
  const current = useRef(notes);
  const storageFailed = useRef(false);
  const [saveError, setSaveError] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const editors = useRef(new Map<string, HTMLTextAreaElement>());
  const focusNext = useRef<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.storageArea !== window.localStorage || storageFailed.current ||
        (event.key !== QUICK_NOTES_KEY && event.key !== null)) return;
      const next = parseQuickNotes(window.localStorage.getItem(QUICK_NOTES_KEY));
      current.current = next;
      setNotes(next);
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useLayoutEffect(() => {
    if (!focusNext.current) return;
    const editor = editors.current.get(focusNext.current);
    focusNext.current = null;
    if (track.current) track.current.scrollLeft = 0;
    editor?.focus({ preventScroll: true });
  }, [notes]);

  function apply(change: QuickNoteChange) {
    let base = current.current;
    try {
      // Merge the change with the latest saved notes so a second tab does not
      // restore a note deleted elsewhere or overwrite an unrelated edit.
      if (!storageFailed.current) base = parseQuickNotes(window.localStorage.getItem(QUICK_NOTES_KEY));
    } catch {
      storageFailed.current = true;
    }
    const next = changeQuickNotes(base, change);
    try {
      window.localStorage.setItem(QUICK_NOTES_KEY, JSON.stringify(next));
      storageFailed.current = false;
      setSaveError(false);
    } catch {
      storageFailed.current = true;
      setSaveError(true);
    }
    current.current = next;
    setNotes(next);
  }

  function add() {
    const id = window.crypto.randomUUID();
    focusNext.current = id;
    apply({ type: 'add', id });
  }

  function remove(id: string) {
    apply({ type: 'delete', id });
    addButton.current?.focus({ preventScroll: true });
  }

  return (
    <aside className="quick-notes-dock" aria-label="الملاحظات السريعة">
      <div className="quick-notes-wrap">
        {saveError && (
          <p className="quick-notes-error" role="alert">تعذّر حفظ الملاحظات في المتصفح. ستبقى التعديلات مؤقتة حتى يتاح الحفظ.</p>
        )}
        <div className="quick-notes-row">
          <button
            type="button"
            ref={addButton}
            className="quick-notes-add"
            aria-label="إضافة ملاحظة"
            title="إضافة ملاحظة"
            onClick={add}
          >
            <Plus aria-hidden="true" />
          </button>
          {notes.length > 0 && (
            <div className="quick-notes-track" ref={track} role="list" aria-label="الملاحظات">
              {notes.map((note, index) => (
                <article className="quick-note-paper" role="listitem" key={note.id} dir="rtl">
                  <textarea
                    ref={element => {
                      if (element) editors.current.set(note.id, element);
                      else editors.current.delete(note.id);
                    }}
                    aria-label={'ملاحظة ' + (index + 1)}
                    dir="auto"
                    placeholder="اكتب ملاحظة…"
                    value={note.text}
                    onChange={event => apply({ type: 'edit', id: note.id, text: event.target.value })}
                  />
                  <button
                    type="button"
                    className="quick-note-delete"
                    aria-label="حذف الملاحظة نهائيًا"
                    title="حذف الملاحظة نهائيًا"
                    onClick={() => remove(note.id)}
                  >
                    <X aria-hidden="true" />
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
