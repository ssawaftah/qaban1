export type QuickNote = { id: string; text: string };

export const QUICK_NOTES_KEY = 'ghad.quick-notes.v1';

export function parseQuickNotes(raw: string | null): QuickNote[] {
  try {
    const value: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    return value.flatMap((item: unknown) => {
      if (!item || typeof item !== 'object' || !('id' in item) || !('text' in item)
        || typeof item.id !== 'string' || !item.id || typeof item.text !== 'string'
        || seen.has(item.id)) return [];
      seen.add(item.id);
      return [{ id: item.id, text: item.text }];
    });
  } catch {
    return [];
  }
}

export type QuickNoteChange =
  | { type: 'add'; id: string }
  | { type: 'edit'; id: string; text: string }
  | { type: 'delete'; id: string };

export function changeQuickNotes(notes: QuickNote[], change: QuickNoteChange): QuickNote[] {
  switch (change.type) {
    case 'add':
      return notes.some(note => note.id === change.id) ? notes : [{ id: change.id, text: '' }, ...notes];
    case 'edit':
      return notes.map(note => note.id === change.id ? { ...note, text: change.text } : note);
    case 'delete':
      return notes.filter(note => note.id !== change.id);
  }
}
