import { useRef, useState, type FormEvent } from 'react';
import {
  Box, Calculator, Check, ChevronDown, Layers3, RotateCcw, Scale, Settings, Weight, X,
} from 'lucide-react';
import { PageHeading } from '@/components/shared';
import { calculateCement, emptyCementInputs, isValidCementCapacity, parseCementSettings, type CementSettings } from '@/lib/cement';
import './tools.css';

const settingsKey = 'ghad.cement-settings.v1';

function loadSettings(): CementSettings {
  try {
    return parseCementSettings(window.localStorage.getItem(settingsKey));
  } catch {
    return parseCementSettings(null);
  }
}

const fields = [
  ['loadedDose', 'عيار المحمّل', 'كغم/م³'],
  ['targetDose', 'العيار المطلوب', 'كغم/م³'],
  ['loadedVolume', 'الحجم المحمّل', 'م³'],
  ['remainingVolume', 'الحجم المتبقي', 'م³'],
] as const;

const number = new Intl.NumberFormat('en', { useGrouping: false, maximumFractionDigits: 6 });

function Value({ value, unit }: { value?: number; unit?: string }) {
  if (value === undefined) return <>—</>;
  return (
    <span>
      <bdi dir="ltr">{number.format(value)}</bdi>
      {unit && <> {unit}</>}
    </span>
  );
}

export default function ToolsPage() {
  const [inputs, setInputs] = useState(() => emptyCementInputs(loadSettings()));
  const [draft, setDraft] = useState<CementSettings>(() => loadSettings());
  const [settingsError, setSettingsError] = useState('');
  const settingsDialog = useRef<HTMLDialogElement>(null);
  const capacityInput = useRef<HTMLInputElement>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const firstInput = useRef<HTMLInputElement>(null);
  const calculation = calculateCement(inputs);
  const result = calculation.ok ? calculation : undefined;
  const error = calculation.ok ? null : calculation;

  function clear() {
    setInputs(emptyCementInputs(inputs));
    firstInput.current?.focus();
  }

  function openSettings() {
    setDraft({ capacity: inputs.capacity, roundRatio: inputs.roundRatio });
    setSettingsError('');
    settingsDialog.current?.showModal();
    capacityInput.current?.focus();
    capacityInput.current?.select();
  }

  function closeSettings() {
    settingsDialog.current?.close();
  }

  function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidCementCapacity(draft.capacity)) {
      setSettingsError('أدخل سعة أكبر من صفر بما لا يزيد عن ثلاث منازل عشرية.');
      capacityInput.current?.focus();
      return;
    }
    const next = { capacity: draft.capacity.trim(), roundRatio: draft.roundRatio };
    setInputs((current) => ({ ...current, ...next }));
    try {
      window.localStorage.setItem(settingsKey, JSON.stringify(next));
    } catch {
      setSettingsError('تم تطبيق الإعدادات، لكن تعذّر حفظها في المتصفح. ستبقى حتى مغادرة الصفحة.');
      return;
    }
    closeSettings();
  }

  return (
    <>
      <PageHeading title="أدواتي">
        <button type="button" className="btn btn-secondary" onClick={clear}>
          <RotateCcw /> حساب جديد
        </button>
      </PageHeading>

      <section className="panel cement-tool" aria-labelledby="cement-title">
        <div className="entry">
          <div className="page-heading">
            <h2 id="cement-title"><Calculator /> حاسبة فرق الإسمنت</h2>
            <button
              ref={settingsButton}
              type="button"
              className="btn btn-secondary cement-settings-button"
              onClick={openSettings}
              aria-haspopup="dialog"
            >
              <Settings aria-hidden="true" /> الإعدادات
            </button>
          </div>

          <div className="grid cement-fields">
            {fields.map(([key, label, unit]) => {
              const invalid = Boolean(error?.message && error.field === key);
              return (
                <div className="field" key={key}>
                  <label htmlFor={'cement-' + key}>{label}</label>
                  <div className="cement-input">
                    <input
                      ref={key === 'loadedDose' ? firstInput : undefined}
                      id={'cement-' + key}
                      className="control"
                      type="text"
                      dir="ltr"
                      inputMode="decimal"
                      maxLength={12}
                      autoComplete="off"
                      value={inputs[key]}
                      aria-invalid={invalid}
                      aria-describedby={invalid ? 'cement-error' : undefined}
                      aria-label={label + ' (' + unit + ')'}
                      onFocus={(event) => event.target.select()}
                      onChange={(event) => setInputs({ ...inputs, [key]: event.target.value })}
                    />
                    <span aria-hidden="true">{unit}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {error?.message ? (
            <div className="error-box cement-feedback" id="cement-error" role="alert">{error.message}</div>
          ) : (
            <div className="cement-volume">
              <div><span>إجمالي الحمولة</span><strong><Value value={result?.totalVolume} unit="م³" /></strong></div>
              <div className="cement-bar" aria-hidden="true">
                {result && <span style={{ width: result.loadedShare * 100 + '%' }} />}
              </div>
            </div>
          )}
        </div>

        <aside className="ticket cement-result" aria-label="نتيجة الحاسبة">
          <div aria-live="polite" aria-atomic="true">
            <h2>العيار الجديد للمتبقي</h2>
            <div className="cement-dose" data-testid="cement-dose">
              <bdi dir="ltr">{result ? number.format(result.dose) : '—'}</bdi> <small>كغم/م³</small>
            </div>
            <p>
              {!result ? 'أكمل بيانات الخلطة' : result.adjustment === 0 ? 'لا يلزم تعديل العيار' : (
                <>{result.adjustment > 0 ? 'زيادة' : 'تخفيض'} <Value value={Math.abs(result.adjustment)} unit="كغم لكل متر مكعب" /></>
              )}
            </p>
          </div>

          <section className="cement-batch-panel" aria-labelledby="batch-title">
            <h2 id="batch-title"><Layers3 /> توزيع الباتشات</h2>
            <dl className="cement-batches" aria-live="polite">
              <div>
                <dt><Box /> عدد الباتشات</dt>
                <dd><Value value={result?.batchCount} /></dd>
              </div>
              <div>
                <dt><Scale /> حجم كل باتش</dt>
                <dd><Value value={result?.batchVolume} unit="م³" /></dd>
              </div>
              <div>
                <dt><Weight /> إسمنت كل باتش</dt>
                <dd><Value value={result?.batchMass} unit="كغم" /></dd>
              </div>
            </dl>
            <div className="cement-sum">
              <span>إسمنت الكمية المتبقية</span>
              <strong><Value value={result?.remainingMass} unit="كغم" /></strong>
            </div>
          </section>
        </aside>
      </section>

      <dialog
        ref={settingsDialog}
        className="modal cement-settings-dialog"
        aria-labelledby="cement-settings-title"
        onClose={() => settingsButton.current?.focus()}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            const bounds = event.currentTarget.getBoundingClientRect();
            if (event.clientX < bounds.left || event.clientX > bounds.right ||
                event.clientY < bounds.top || event.clientY > bounds.bottom) closeSettings();
          }
        }}
      >
        <div className="modal-head">
          <h2 id="cement-settings-title"><Settings aria-hidden="true" /> إعدادات الحاسبة</h2>
          <button type="button" className="icon-btn" aria-label="إغلاق الإعدادات" onClick={closeSettings}>
            <X />
          </button>
        </div>
        <form className="modal-body" onSubmit={saveSettings}>
          <div className="grid cement-settings-fields">
            <div className="field">
              <label htmlFor="cement-capacity">سعة الخلاط</label>
              <div className="cement-input">
                <input
                  ref={capacityInput}
                  id="cement-capacity"
                  className="control"
                  type="text"
                  dir="ltr"
                  inputMode="decimal"
                  maxLength={12}
                  autoComplete="off"
                  value={draft.capacity}
                  aria-invalid={!!settingsError && !isValidCementCapacity(draft.capacity)}
                  aria-describedby={settingsError ? 'cement-settings-error' : undefined}
                  onChange={(event) => {
                    setDraft({ ...draft, capacity: event.target.value });
                    setSettingsError('');
                  }}
                />
                <span aria-hidden="true">م³</span>
              </div>
            </div>
            <div className="field">
              <label htmlFor="cement-ratio">تقريب نسبة الحجمين</label>
              <div className="cement-input">
                <select
                  id="cement-ratio"
                  className="control"
                  value={draft.roundRatio ? 'tenth' : 'full'}
                  onChange={(event) => setDraft({ ...draft, roundRatio: event.target.value === 'tenth' })}
                >
                  <option value="tenth">منزلة واحدة</option>
                  <option value="full">بدون تقريب</option>
                </select>
                <ChevronDown aria-hidden="true" />
              </div>
            </div>
          </div>
          {settingsError && <div className="error-box" id="cement-settings-error" role="alert">{settingsError}</div>}
          <div className="actions">
            <button type="submit" className="btn btn-primary"><Check /> حفظ الإعدادات</button>
            <button type="button" className="btn btn-secondary" onClick={closeSettings}>إلغاء</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
