import { DriverSearch } from '@/components/driver-search';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { Check, RotateCcw, Scale, Weight, Boxes, ArrowLeft, Truck, Clock3 } from 'lucide-react';
import {
  getGetDashboardSummaryQueryKey,
  getListMixersQueryKey,
  getListOperationsQueryKey,
  useCreateOperation,
  useGetDashboardSummary,
  useListOperations,
  useListMixers,
} from '@/api';
import {
  CONCRETE_DENSITY_KG_PER_M3,
  cubicMeters,
  EmptyState,
  ErrorBox,
  kg,
  LoadingBlock,
  localDateInput,
  tareFreshness,
} from '@/components/shared';

export default function HomePage({ notify }: { notify: (message: string, error?: boolean) => void }) {
  const queryClient = useQueryClient();
  const mixersQuery = useListMixers();
  const summaryQuery = useGetDashboardSummary();
  const createOperation = useCreateOperation();
  const [mixerId, setMixerId] = useState('');
  const [searchKey, setSearchKey] = useState(0);
  const [gross, setGross] = useState('');
  const [scaleLoading, setScaleLoading] = useState(false);
  const [scaleMessage, setScaleMessage] = useState('');
  const readScale = async () => {
    if (scaleLoading) return;
    setScaleLoading(true);
    setScaleMessage('');
    try {
      const response = await fetch('/api/scale/latest', { credentials: 'include', cache: 'no-store' });
      if (!response.ok) throw new Error('connection');
      const data: { weightKg: number | null; receivedAt: string | null } = await response.json();
      if (typeof data.weightKg !== 'number' || !data.receivedAt) {
        setScaleMessage('لا توجد قراءة من القبان بعد.');
        return;
      }
      const age = Date.now() - Date.parse(data.receivedAt);
      if (!Number.isFinite(age) || age < -30000 || age > 15000) {
        setScaleMessage('قراءة القبان قديمة');
        return;
      }
      setGross(String(data.weightKg));
      document.getElementById('customer')?.focus();
      setValidation('');
      setScaleMessage('تم جلب الوزن');
    } catch {
      setScaleMessage('تعذّر الاتصال بالقبان');
    } finally {
      setScaleLoading(false);
    }
  };
  const [date, setDate] = useState(localDateInput());
  const [customer, setCustomer] = useState('');
  const today = localDateInput();
  const recent = useListOperations({ dateFrom: today, dateTo: today });
  const [validation, setValidation] = useState('');

  const mixers = mixersQuery.data ?? [];
  const tareDueSoonCount = mixers.filter((mixer) => {
    const age = tareFreshness(mixer.tareWeighedAt).age;
    return age >= 31 && age <= 89;
  }).length;
  const tareOverdueCount = mixers.filter((mixer) => tareFreshness(mixer.tareWeighedAt).age >= 90).length;
  const selectedMixer = mixers.find((mixer) => mixer.id === Number(mixerId));
  const grossNumber = Number(gross);
  const netWeightKg =
    selectedMixer && grossNumber > selectedMixer.tareWeightKg ? grossNumber - selectedMixer.tareWeightKg : 0;
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: getListMixersQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getListOperationsQueryKey() });
  };

  const clear = () => {
    setSearchKey((key) => key + 1);
    setScaleMessage('');
    setGross('');
    setCustomer('');
    setMixerId('');
    setDate(localDateInput());
    setValidation('');
  };
  const submit = () => {
    if (scaleLoading || createOperation.isPending) return;
    if (!mixerId || !selectedMixer) {
      setValidation('اختر الخلاطة قبل حفظ العملية.');
      return;
    }
    if (!date) {
      setValidation('أدخل تاريخ العملية.');
      return;
    }
    if (!Number.isFinite(grossNumber) || grossNumber <= selectedMixer.tareWeightKg) {
      setValidation('يجب أن يكون الوزن القائم أكبر من الوزن الفارغ للخلاطة.');
      return;
    }
    if (!customer.trim()) {
      setValidation('أدخل اسم العميل لإتمام الأرشفة.');
      return;
    }
    setValidation('');
    createOperation.mutate(
      {
        data: {
          operationDate: date,
          mixerId: selectedMixer.id,
          customerName: customer.trim(),
          grossWeightKg: grossNumber,
        },
      },
      {
        onSuccess: () => {
          refresh();
          requestAnimationFrame(() => document.getElementById('weigh-mixer')?.focus());
          clear();
          notify('تم حفظ كمية المرتجع.');
        },
        onError: () => notify('لم تُحفظ العملية. تحقق من الاتصال وحاول مجدداً.', true),
      },
    );
  };
  const summary = summaryQuery.data;
  const pending = createOperation.isPending;
  return (
    <>
      <section className="station panel">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          className="entry"
        >
          <div className="page-heading">
            <h1>
              <Scale />
              بيانات الوزن
            </h1>
            <button className="reset" type="button" disabled={pending || scaleLoading} onClick={clear}>
              <RotateCcw />
              مسح
            </button>
          </div>
          {mixersQuery.isError ? (
            <ErrorBox retry={() => void mixersQuery.refetch()} />
          ) : mixersQuery.isLoading ? (
            <LoadingBlock />
          ) : !mixers.length ? (
            <Link href="/mixers" className="btn btn-secondary">
              إضافة خلاطة
            </Link>
          ) : (
            <fieldset disabled={pending} className="grid field-grid" onChange={() => setValidation('')}>
              <div className="field full">
                <label htmlFor="weigh-mixer">السائق والمركبة</label>
                <DriverSearch
                  key={searchKey}
                  id="weigh-mixer"
                  testId="select-operation-mixer"
                  value={mixerId}
                  mixers={mixers}
                  placeholder="اسم السائق أو آخر رقمين"
                  onChange={(v) => {
                    setMixerId(v);
                    setValidation('');
                    if (v) setTimeout(() => document.getElementById('gross-weight')?.focus(), 0);
                  }}
                />
              </div>
              <div className="field full">
                <label htmlFor="gross-weight">
                  الوزن القائم <span role="status">{scaleMessage}</span>
                </label>
                <div className="measure">
                  <div className="digits">
                    <input
                      id="gross-weight"
                      data-testid="input-gross-weight"
                      dir="ltr"
                      className="control"
                      type="number"
                      step="any"
                      inputMode="decimal"
                      placeholder="0"
                      value={gross}
                      readOnly={scaleLoading}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          document.getElementById('customer')?.focus();
                        }
                      }}
                      onChange={(e) => {
                        setGross(e.target.value);
                        setScaleMessage('');
                      }}
                    />
                    <span>كغ</span>
                  </div>
                  <button type="button" className="btn read" disabled={scaleLoading} onClick={readScale}>
                    <Weight />
                    {scaleLoading ? 'جارٍ الجلب…' : 'جلب من القبان'}
                  </button>
                </div>
              </div>
              <div className="field">
                <label htmlFor="customer">اسم العميل</label>
                <input
                  className="control"
                  id="customer"
                  maxLength={150}
                  value={customer}
                  onChange={(e) => setCustomer(e.target.value)}
                  autoComplete="off"
                />
              </div>
              <div className="field">
                <label htmlFor="operation-date">التاريخ</label>
                <input
                  id="operation-date"
                  type="date"
                  className="control"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              {validation && (
                <div role="alert" className="error-box full">
                  {validation}
                </div>
              )}
              <div className="full save">
                <span aria-live="polite">{cubicMeters(netWeightKg)} م³</span>
                <button className="btn btn-primary" disabled={scaleLoading || pending}>
                  <Check />
                  {pending ? 'جارٍ الحفظ…' : 'حفظ'}
                </button>
              </div>
            </fieldset>
          )}
        </form>
        <aside className="ticket">
          <header>
            <Boxes />
            الكمية
          </header>
          <output data-testid="text-concrete-weight">
            {cubicMeters(netWeightKg)} <small>م³</small>
          </output>
          <dl>
            <div>
              <dt>الوزن الفارغ</dt>
              <dd>{selectedMixer ? kg(selectedMixer.tareWeightKg) : '—'} كغ</dd>
            </div>
            <div>
              <dt>الوزن الصافي</dt>
              <dd>{netWeightKg ? kg(netWeightKg) : '—'} كغ</dd>
            </div>
            <div>
              <dt>الكثافة</dt>
              <dd>{kg(CONCRETE_DENSITY_KG_PER_M3)} كغ/م³</dd>
            </div>
          </dl>
          <img src="/mixer.svg" alt="" />
        </aside>
      </section>
      {summaryQuery.isError && <ErrorBox retry={() => void summaryQuery.refetch()} />}
      <section className="below">
        <div className="panel">
          <div className="panel-head">
            <h2>
              رحلات اليوم <span className="count-badge">{summary?.todayOperationsCount ?? '—'}</span>
            </h2>
            <Link href="/archive">
              الأرشيف <ArrowLeft />
            </Link>
          </div>
          {recent.isError ? (
            <ErrorBox retry={() => void recent.refetch()} />
          ) : recent.isLoading ? (
            <LoadingBlock />
          ) : recent.data?.length ? (
            recent.data.slice(0, 5).map((o) => (
              <div className="trip" key={o.id}>
                <b>{o.customerName}</b>
                <span>{o.vehicleNumber}</span>
                <strong>{cubicMeters(o.concreteWeightKg)} م³</strong>
              </div>
            ))
          ) : (
            <EmptyState title="لا توجد رحلات اليوم" />
          )}
        </div>
        <div className="panel totals">
          <div>
            <Boxes />
            مرتجع اليوم<b>{summary ? cubicMeters(summary.todayConcreteKg) : '—'} م³</b>
          </div>
          <Link href="/mixers">
            <Truck />
            الخلاطات<b>{summary?.mixerCount ?? '—'}</b>
          </Link>
          <Link href="/mixers">
            <Clock3 />
            تحديث الوزن<b>{mixersQuery.data ? tareDueSoonCount + tareOverdueCount : '—'}</b>
          </Link>
        </div>
      </section>
    </>
  );
}
