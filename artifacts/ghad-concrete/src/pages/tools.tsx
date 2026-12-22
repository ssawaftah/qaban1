import { useRef, useState } from 'react';
import {
  Box, Calculator, ChevronDown, Copy, Layers3, RotateCcw, Scale, ShieldCheck, Weight,
} from 'lucide-react';
import { PageHeading } from '@/components/shared';
import { calculateCement, type CementInputs } from '@/lib/cement';
import './tools.css';

const example: CementInputs = {
  loadedDose: '250',
  targetDose: '270',
  loadedVolume: '7.86',
  remainingVolume: '3.14',
  capacity: '2',
  roundRatio: true,
};

const fields = [
  ['loadedDose', 'عيار المحمّل', 'كغم/م³'],
  ['targetDose', 'العيار المطلوب', 'كغم/م³'],
  ['loadedVolume', 'الحجم المحمّل', 'م³'],
  ['remainingVolume', 'الحجم المتبقي', 'م³'],
  ['capacity', 'سعة الخلاط', 'م³'],
] as const;

const number = new Intl.NumberFormat('en', { useGrouping: false, maximumFractionDigits: 6 });

function Value({ value, unit, signed }: { value?: number; unit?: string; signed?: boolean }) {
  if (value === undefined) return <>—</>;
  return (
    <span>
      <bdi dir="ltr">{signed && value > 0 ? '+' : ''}{number.format(value)}</bdi>
      {unit && <> {unit}</>}
    </span>
  );
}

export default function ToolsPage({ notify }: { notify: (message: string, error?: boolean) => void }) {
  const [inputs, setInputs] = useState(example);
  const firstInput = useRef<HTMLInputElement>(null);
  const calculation = calculateCement(inputs);
  const result = calculation.ok ? calculation : undefined;
  const error = calculation.ok ? null : calculation;
  const isExample = fields.every(([key]) => inputs[key] === example[key]) && inputs.roundRatio;
  const delta = result?.roundingDelta;

  function clear() {
    setInputs({ ...inputs, loadedVolume: '', remainingVolume: '', loadedDose: '', targetDose: '' });
    firstInput.current?.focus();
  }

  async function copyDose() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(String(result.dose));
      notify('تم نسخ العيار ' + number.format(result.dose) + ' كغم/م³');
    } catch {
      notify('تعذّر النسخ التلقائي. حدّد رقم العيار وانسخه يدويًا.', true);
    }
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
            {isExample ? (
              <span className="count-badge">بيانات المثال</span>
            ) : (
              <button type="button" className="reset" onClick={() => setInputs(example)}>
                استعادة المثال
              </button>
            )}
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
                      placeholder="—"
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
            <div className="field">
              <label htmlFor="cement-ratio">تقريب نسبة الحجمين</label>
              <div className="cement-input">
                <select
                  id="cement-ratio"
                  className="control"
                  value={inputs.roundRatio ? 'tenth' : 'full'}
                  onChange={(event) => setInputs({ ...inputs, roundRatio: event.target.value === 'tenth' })}
                >
                  <option value="tenth">منزلة واحدة</option>
                  <option value="full">بدون تقريب</option>
                </select>
                <ChevronDown aria-hidden="true" />
              </div>
            </div>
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
          <button type="button" className="btn btn-primary" disabled={!result} onClick={copyDose}>
            <Copy /> نسخ العيار
          </button>
          <img src="/mixer.svg" alt="" />
        </aside>
      </section>

      <div className="cement-below">
        <section className="panel" aria-labelledby="batch-title">
          <div className="panel-head">
            <h2 id="batch-title"><Layers3 /> توزيع الباتشات</h2>
            <span className="count-badge">بالتساوي</span>
          </div>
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

        <section className="panel" aria-labelledby="details-title">
          <div className="panel-head"><h2 id="details-title">تفاصيل الحساب</h2></div>
          <dl className="cement-details">
            <div><dt>فرق العيار</dt><dd><Value value={result?.doseDifference} unit="كغم/م³" signed /></dd></div>
            <div><dt>نسبة المحمّل إلى المتبقي</dt><dd><Value value={result?.ratio} /></dd></div>
            <div><dt>فرق الإسمنت قبل التقريب</dt><dd><Value value={result?.requiredExtra} unit="كغم" signed /></dd></div>
            <div>
              <dt>أثر التقريب على الحمولة</dt>
              <dd aria-live="polite">
                {delta === undefined ? '—' : delta === 0 ? 'لا يوجد فرق' : (
                  <>{delta > 0 ? 'زيادة' : 'نقص'} <Value value={Math.abs(delta)} unit="كغم" /></>
                )}
              </dd>
            </div>
          </dl>
        </section>
      </div>
      <p className="cement-note muted">
        <ShieldCheck />
        الحاسبة لوزن الإسمنت فقط. راجع مسؤول الجودة قبل اعتماد الكسر المطلوب.
      </p>
    </>
  );
}
