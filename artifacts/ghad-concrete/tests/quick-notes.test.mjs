import assert from 'node:assert/strict';
import test from 'node:test';
import { parseQuickNotes, changeQuickNotes } from '../src/lib/quick-notes.ts';

test('note changes are isolated, retain Arabic text and immediately delete only the selected note', () => {
  let notes = changeQuickNotes([], { type: 'add', id: 'first' });
  notes = changeQuickNotes(notes, { type: 'edit', id: 'first', text: 'اتصل بالعميل\nالساعة 10' });
  notes = changeQuickNotes(notes, { type: 'add', id: 'second' });
  notes = changeQuickNotes(notes, { type: 'edit', id: 'second', text: 'طلب 3 م³' });
  assert.deepEqual(notes.map(n => n.id), ['second', 'first']);
  assert.deepEqual(parseQuickNotes(JSON.stringify(notes)), notes);
  notes = changeQuickNotes(notes, { type: 'delete', id: 'first' });
  assert.deepEqual(parseQuickNotes(JSON.stringify(notes)), [{ id: 'second', text: 'طلب 3 م³' }]);
  assert.deepEqual(changeQuickNotes(notes, { type: 'edit', id: 'first', text: 'old tab' }), notes);
});

test('missing or corrupted storage does not break the page', () => {
  for (const value of [null, 'invalid JSON', '{}', '42', '[null,true,{}]']) {
    assert.deepEqual(parseQuickNotes(value), []);
  }
  assert.deepEqual(parseQuickNotes(JSON.stringify([
    { id: 'unique', text: 'نص' },
    { id: 'unique', text: 'duplicate' },
    { id: 'missing' },
    { id: 3, text: 'wrong id type' },
    { id: 'two', text: '', extra: true },
  ])), [{ id: 'unique', text: 'نص' }, { id: 'two', text: '' }]);
});
