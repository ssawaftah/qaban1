import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateCement, emptyCementInputs, isValidCementCapacity, parseCementSettings } from '../src/lib/cement.ts';

const example = {
  loadedDose: '250', targetDose: '270', loadedVolume: '7.86', remainingVolume: '3.14',
  capacity: '2', roundRatio: true,
};
const run = (values = {}) => calculateCement({ ...example, ...values });

test('round the volume ratio before multiplying, then dose all equal batches once', () => {
  const r = run();
  assert.equal(r.ok, true);
  assert.deepEqual([r.doseDifference, r.ratio, r.adjustment, r.dose], [20, 2.5, 50, 320]);
  assert.deepEqual([r.totalVolume, r.batchCount, r.batchVolume, r.batchMass], [11, 2, 1.57, 502.4]);
  assert.deepEqual([r.requiredExtra, r.remainingMass, r.roundingDelta], [157.2, 1004.8, -0.2]);
  assert.deepEqual(run({ capacity: '1.8' }), r);
});

test('full ratio mode rounds only the final station setting to tenths', () => {
  const r = run({ roundRatio: false });
  assert.equal(r.dose, 320.1);
  assert.equal(r.roundingDelta, 0.114);
  assert.equal(r.batchMass, 502.56);
  assert.equal(run({ loadedDose: '269.9', loadedVolume: '1', remainingVolume: '2' }).dose, 270.1);
  assert.equal(run({ loadedVolume: '1', remainingVolume: '4' }).ratio, 0.3);
});

test('changing mixer capacity only changes the equal batch plan', () => {
  const input = { loadedVolume: '4.5', remainingVolume: '5.5', roundRatio: false };
  const a = run(input);
  const b = run({ ...input, capacity: '١٫٨' });
  assert.deepEqual([a.dose, a.batchCount, a.batchVolume, a.batchMass], [286.4, 3, 1.833, 525.07]);
  assert.deepEqual([b.dose, b.batchCount, b.batchVolume, b.batchMass], [286.4, 4, 1.375, 393.8]);
  assert.equal(run({ capacity: '1.8', remainingVolume: '5.4' }).batchCount, 3);
  assert.equal(run({ capacity: '3.5' }).batchCount, 1);
});

test('Arabic numbers, surplus cement, same dose and no existing load', () => {
  assert.deepEqual(run({ loadedVolume: '٧٫٨٦', remainingVolume: '۳،۱۴', capacity: '2,0' }), run());
  const r = run({ loadedDose: '270', targetDose: '250' });
  assert.deepEqual([r.dose, r.requiredExtra, r.roundingDelta], [200, -157.2, 0.2]);
  assert.equal(run({ loadedDose: '270' }).adjustment, 0);
  assert.equal(run({ loadedVolume: '0', loadedDose: '', targetDose: '250', remainingVolume: '2' }).batchMass, 500);
});

test('incomplete, invalid or impossible corrections do not return a dose', () => {
  for (const name of ['loadedDose', 'targetDose', 'loadedVolume', 'remainingVolume', 'capacity']) {
    for (const value of ['', '-2', '0.1234', '1e2', '1..2', 'abc', ...(name === 'loadedVolume' ? [] : ['0'])]) {
      const r = run({ [name]: value });
      assert.equal(r.ok, false);
      assert.equal(r.field, name);
      assert.equal(r.dose, undefined);
    }
  }
  assert.equal(run({ loadedDose: '540', loadedVolume: '1', remainingVolume: '1' }).ok, false);
  assert.equal(run({ loadedDose: '500' }).ok, false);
});

test('a new calculator has blank load fields and retains only the settings', () => {
  const defaults = parseCementSettings(null);
  assert.deepEqual(defaults, { capacity: '2', roundRatio: true });
  const settings = parseCementSettings(JSON.stringify({ capacity: '1.8', roundRatio: false,
    loadedDose: '250', remainingVolume: '3.14' }));
  assert.deepEqual(settings, { capacity: '1.8', roundRatio: false });
  const inputs = emptyCementInputs(settings);
  assert.deepEqual(inputs, { loadedDose: '', targetDose: '', loadedVolume: '', remainingVolume: '',
    capacity: '1.8', roundRatio: false });
  assert.equal(calculateCement(inputs).ok, false);
  assert.equal(calculateCement({ ...inputs, loadedDose: '250', targetDose: '270',
    loadedVolume: '4.5', remainingVolume: '5.5' }).batchCount, 4);
});

test('saved capacity accepts localized decimals and rejects invalid settings', () => {
  assert.equal(isValidCementCapacity('١٫٨'), true);
  assert.equal(isValidCementCapacity('2.001'), true);
  for (const capacity of ['', '0', '-1', 'abc', '1.2345', '1e2', '9999999999999']) {
    assert.equal(isValidCementCapacity(capacity), false);
    assert.deepEqual(parseCementSettings(JSON.stringify({ capacity, roundRatio: false })),
      { capacity: '2', roundRatio: true });
  }
  for (const invalid of ['not json', 'null', '{}', '{"capacity":"1.8","roundRatio":"false"}']) {
    assert.deepEqual(parseCementSettings(invalid), { capacity: '2', roundRatio: true });
  }
});
