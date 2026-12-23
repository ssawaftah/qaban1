export type CementInputs = {
  loadedDose: string;
  targetDose: string;
  loadedVolume: string;
  remainingVolume: string;
  capacity: string;
  roundRatio: boolean;
};

export type CementSettings = Pick<CementInputs, 'capacity' | 'roundRatio'>;

const defaultCementSettings: CementSettings = { capacity: '2', roundRatio: true };

export function emptyCementInputs(settings: CementSettings): CementInputs {
  return {
    loadedDose: '',
    targetDose: '',
    loadedVolume: '',
    remainingVolume: '',
    capacity: settings.capacity,
    roundRatio: settings.roundRatio,
  };
}

type Field = Exclude<keyof CementInputs, 'roundRatio'>;

// Store volumes in litres and cement doses in grams per m³. Half steps
// and exact multiples of the mixer capacity must not drift in binary floats.
function thousandths(value: string): bigint | null {
  const normalized = value.trim()
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0))
    .replace(/[٫،,]/g, '.');
  if (!/^(?:\d+(?:\.\d{0,3})?|\.\d{1,3})$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  return BigInt(whole + fraction.padEnd(3, '0'));
}

export function isValidCementCapacity(value: string): boolean {
  if (value.length > 12) return false;
  const capacity = thousandths(value);
  return capacity !== null && capacity > 0n;
}

export function parseCementSettings(stored: string | null): CementSettings {
  try {
    const value: unknown = JSON.parse(stored ?? 'null');
    if (value && typeof value === 'object' && 'capacity' in value && 'roundRatio' in value
      && typeof value.capacity === 'string' && isValidCementCapacity(value.capacity)
      && typeof value.roundRatio === 'boolean') {
      return { capacity: value.capacity, roundRatio: value.roundRatio };
    }
  } catch {
    // Corrupt or unavailable storage falls back to the calculator defaults.
  }
  return { ...defaultCementSettings };
}

// Round a non-negative quotient to the nearest whole unit, halves up.
function nearest(numerator: bigint, denominator: bigint) {
  return (2n * numerator + denominator) / (2n * denominator);
}

function invalid(message: string, field?: Field) {
  return { ok: false, message, field } as const;
}

export function calculateCement(inputs: CementInputs) {
  const loaded = thousandths(inputs.loadedVolume);
  const remaining = thousandths(inputs.remainingVolume);
  const capacity = thousandths(inputs.capacity);
  const target = thousandths(inputs.targetDose);
  const original = loaded === 0n && !inputs.loadedDose.trim() ? target : thousandths(inputs.loadedDose);

  const invalidNumber = (field: Field) => invalid(
    inputs[field].trim() ? 'أدخل رقمًا موجبًا بما لا يزيد عن ثلاث منازل عشرية.' : '', field,
  );
  if (loaded === null) return invalidNumber('loadedVolume');
  if (remaining === null) return invalidNumber('remainingVolume');
  if (target === null) return invalidNumber('targetDose');
  if (original === null) return invalidNumber('loadedDose');
  if (capacity === null) return invalidNumber('capacity');
  if (!remaining) return invalid('لا توجد كمية متبقية لتوزيع الفرق.', 'remainingVolume');
  if (!capacity) return invalid('يجب أن تكون سعة الخلاط أكبر من صفر.', 'capacity');
  if (!target) return invalid('أدخل عيارًا مطلوبًا أكبر من صفر.', 'targetDose');
  if (!original && loaded) return invalid('أدخل عيارًا محمّلًا أكبر من صفر.', 'loadedDose');

  const difference = target - original;
  const requiredExtra = difference * loaded;
  const ratioNumerator = inputs.roundRatio ? nearest(loaded * 10n, remaining) : loaded;
  const ratioDenominator = inputs.roundRatio ? 10n : remaining;

  // New dose = target + (target - original) × loaded / remaining.
  // Round the final dose to the station's 0.1 kg/m³ setting in both modes.
  const numerator = target * ratioDenominator + difference * ratioNumerator;
  if (target * remaining + requiredExtra <= 0n || numerator <= 0n) {
    return invalid('لا يمكن تعويض الفائض بعيار موجب للكمية المتبقية. راجع مسؤول الجودة.');
  }
  const dose = nearest(numerator, 100n * ratioDenominator) * 100n;
  if (!dose) return invalid('العيار بعد التقريب يساوي صفرًا. راجع مسؤول الجودة.');

  const count = (remaining + capacity - 1n) / capacity;
  const mass = dose * remaining;
  return {
    ok: true,
    dose: Number(dose) / 1000,
    adjustment: Number(dose - target) / 1000,
    doseDifference: Number(difference) / 1000,
    ratio: Number(ratioNumerator) / Number(ratioDenominator),
    requiredExtra: Number(requiredExtra) / 1_000_000,
    roundingDelta: Number(mass - (target * remaining + requiredExtra)) / 1_000_000,
    remainingMass: Number(mass) / 1_000_000,
    totalVolume: Number(loaded + remaining) / 1000,
    loadedShare: Number(loaded) / Number(loaded + remaining),
    batchCount: Number(count),
    batchVolume: Number(nearest(remaining, count)) / 1000,
    batchMass: Number(nearest(mass, count * 10_000n)) / 100,
  } as const;
}
