import { useRef, useState } from 'react';
import { Search, X, ChevronDown, UserRound } from 'lucide-react';
import type { Mixer } from '@/api';
import { kg } from './shared';
import { matchesMixerSearch, normalizeName } from '@/lib/mixer-search';
import './driver-search.css';

type Props = {
  id: string;
  testId: string;
  value: string;
  mixers: Mixer[];
  placeholder: string;
  onChange: (value: string) => void;
};

export function DriverSearch({ id, testId, value, mixers, placeholder, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const selected = mixers.find((m) => String(m.id) === value);
  const name = normalizeName(query);
  const results = mixers
    .filter((m) => matchesMixerSearch(m, query))
    .sort(
      (a, b) =>
        Number(normalizeName(b.driverName).startsWith(name)) -
        Number(normalizeName(a.driverName).startsWith(name)),
    );
  const active = results[index];
  const choose = (m: Mixer) => {
    setQuery('');
    setIndex(0);
    setOpen(false);
    onChange(String(m.id));
  };
  const edit = (text: string) => {
    if (value) onChange('');
    setQuery(text);
    setIndex(0);
    setOpen(true);
  };
  const list = id + '-results';
  return (
    <div className="driver-search">
      <div className="driver-input">
        {selected ? <UserRound /> : <Search />}
        <input
          ref={input}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? list : undefined}
          aria-autocomplete="list"
          aria-activedescendant={open && active ? list + '-' + active.id : undefined}
          autoComplete="off"
          placeholder={placeholder}
          data-testid={testId}
          value={selected ? selected.driverName + ' — ' + selected.vehicleNumber : query}
          onFocus={(e) => {
            if (selected) e.target.select();
          }}
          onClick={(e) => {
            if (selected) e.currentTarget.select();
            setOpen(true);
          }}
          onBlur={() => {
            setOpen(false);
            setIndex(0);
          }}
          onChange={(e) => edit(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Escape') {
              setOpen(false);
              setIndex(0);
              return;
            }
            if (e.key === 'Enter') {
              e.preventDefault();
              if (open && active) choose(active);
              else setOpen(true);
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              setOpen(true);
              if (!results.length) return;
              const next = open
                ? (index + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length
                : 0;
              setIndex(next);
              requestAnimationFrame(() =>
                document.getElementById(list + '-' + results[next].id)?.scrollIntoView({ block: 'nearest' }),
              );
            }
          }}
        />
        <button
          type="button"
          aria-label={selected || query ? 'مسح السائق' : 'عرض السائقين'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            input.current?.focus();
            if (selected || query) edit('');
            else setOpen(!open);
          }}
        >
          {selected || query ? <X /> : <ChevronDown />}
        </button>
      </div>
      {open && (
        <div className="driver-results" role="listbox" aria-label="السائقون" id={list}>
          {!results.length && <div role="status">لا توجد نتائج</div>}
          {results.map((m, i) => (
            <div
              key={m.id}
              id={list + '-' + m.id}
              role="option"
              aria-selected={String(m.id) === value}
              className={i === index ? 'highlight' : ''}
              data-testid={testId + '-option-' + m.id}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(m)}
            >
              <span>
                <b>{m.driverName}</b>
                <small>فارغ {kg(m.tareWeightKg)} كغ</small>
              </span>
              <bdi dir="ltr">
                {m.vehicleNumber.slice(0, -2)}
                <strong>{m.vehicleNumber.slice(-2)}</strong>
              </bdi>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
