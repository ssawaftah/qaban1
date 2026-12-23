import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { QuickNotes } from './quick-notes';
import { Link, useLocation } from 'wouter';
import { Scale, Archive, CalendarDays, CircleHelp, LogOut, Truck, Wrench } from 'lucide-react';

export type Notice = { id: number; message: string; error?: boolean };

export function Toasts({ notices, dismiss }: { notices: Notice[]; dismiss: (id: number) => void }) {
  useEffect(() => {
    if (!notices.length) return;
    const id = notices[0].id;
    const timer = window.setTimeout(() => dismiss(id), 3800);
    return () => window.clearTimeout(timer);
  }, [notices, dismiss]);
  return (
    <div className="toast-stack" aria-live="polite">
      {notices.map((n) => (
        <div key={n.id} className={`toast${n.error ? ' error' : ''}`} data-testid={`status-toast-${n.id}`}>
          {n.message}
        </div>
      ))}
    </div>
  );
}

export function Shell({ children, onLogout }: { children: ReactNode; onLogout: () => void }) {
  const [path] = useLocation();
  const links = [
    { href: '/', label: 'الميزان', Icon: Scale },
    { href: '/archive', label: 'الأرشيف', Icon: Archive },
    { href: '/mixers', label: 'الخلاطات', Icon: Truck },
    { href: '/tools', label: 'أدواتي', Icon: Wrench },
  ];
  const today = new Intl.DateTimeFormat('ar-JO-u-nu-latn', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
  return (
    <div className="app-shell" dir="rtl">
      <div className="app-shell-content">
        <header className="mast">
          <div className="wrap bar">
            <Link href="/" className="identity">
              <span className="brand-mark">
                <img src="/favicon.svg?v=ghad1" alt="" />
              </span>
              الغد للباطون الجاهز
            </Link>
            <nav aria-label="التنقل الرئيسي">
              {links.map(({ href, label, Icon }) => (
                <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
                  <Icon />
                  {label}
                </Link>
              ))}
            </nav>
            <span className="today">
              <CalendarDays />
              {today}
            </span>
            <button className="exit" onClick={onLogout} aria-label="تسجيل الخروج" title="تسجيل الخروج">
              <LogOut />
            </button>
          </div>
        </header>
        <main className="wrap workspace">{children}</main>
      </div>
      <QuickNotes />
    </div>
  );
}

export function PageHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="page-heading">
      <h1>{title}</h1>
      {children}
    </div>
  );
}

export function ErrorBox({
  retry,
  text = 'تعذّر تحميل البيانات من الخادم.',
}: {
  retry: () => void;
  text?: string;
}) {
  return (
    <div className="error-box" role="alert" data-testid="status-api-error">
      <span>{text}</span>
      <button type="button" onClick={retry} data-testid="button-retry">
        إعادة المحاولة
      </button>
    </div>
  );
}

export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div className="grid" aria-label="جارٍ التحميل">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}

export function EmptyState({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="empty-state" data-testid="status-empty">
      <div className="empty-mark">
        <CircleHelp size={21} />
      </div>
      <strong>{title}</strong>
      {detail && <p>{detail}</p>}
    </div>
  );
}

export function kg(value: number) {
  return new Intl.NumberFormat('ar-JO-u-nu-latn', { maximumFractionDigits: 0 }).format(value);
}
export const CONCRETE_DENSITY_KG_PER_M3 = 2330;
export function cubicMeters(weightKg: number) {
  return new Intl.NumberFormat('ar-JO-u-nu-latn', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  }).format(weightKg / CONCRETE_DENSITY_KG_PER_M3);
}
export function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('ar-JO-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' }).format(
        date,
      );
}
export function localDateInput(value?: string) {
  const date = value ? new Date(value) : new Date();
  const valid = Number.isNaN(date.getTime()) ? new Date() : date;
  return `${valid.getFullYear()}-${String(valid.getMonth() + 1).padStart(2, '0')}-${String(valid.getDate()).padStart(2, '0')}`;
}

export function tareAgeDays(weighedAt: string, now = Date.now()) {
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Amman',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const current = `${dateParts.find((part) => part.type === 'year')?.value}-${dateParts.find((part) => part.type === 'month')?.value}-${dateParts.find((part) => part.type === 'day')?.value}`;
  const toDayNumber = (value: string) => {
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    return Date.UTC(year, month - 1, day) / 86400000;
  };
  return Math.max(0, toDayNumber(current) - toDayNumber(weighedAt));
}
export function tareFreshness(weighedAt: string, now = Date.now()) {
  const age = tareAgeDays(weighedAt, now);
  if (age <= 30) return { age, label: 'حديث', cls: 'status-green' };
  if (age <= 89) return { age, label: 'يُحدّث قريباً', cls: 'status-amber' };
  return { age, label: 'متأخر', cls: 'status-red' };
}
