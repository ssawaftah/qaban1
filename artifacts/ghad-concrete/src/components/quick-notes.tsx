import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Plus, StickyNote, X } from 'lucide-react';
import { PageHeading } from './shared';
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
    editor?.focus();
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
    <>
      <PageHeading title="ملاحظاتي">
        <button type="button" ref={addButton} className="btn btn-primary" onClick={add}>
          <Plus aria-hidden="true" />
          إضافة ملاحظة
        </button>
      </PageHeading>
      {saveError && (
        <p className="quick-notes-error" role="alert">تعذّر حفظ الملاحظات في المتصفح. قد تفقد التعديلات عند مغادرة الصفحة.</p>
      )}
      {notes.length === 0 ? (
        <div className="quick-notes-empty">
          <StickyNote aria-hidden="true" />
          <p>لا توجد ملاحظات بعد</p>
        </div>
      ) : (
        <div className="quick-notes-grid" role="list" aria-label="الملاحظات">
          {notes.map((note, index) => (
            <article className="quick-note" role="listitem" key={note.id}>
              <div className="quick-note-paper">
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
                  onKeyDown={event => {
                    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
                    event.preventDefault();
                    apply({ type: 'edit', id: note.id, text: event.currentTarget.value });
                    if (!storageFailed.current) event.currentTarget.blur();
                  }}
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
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
