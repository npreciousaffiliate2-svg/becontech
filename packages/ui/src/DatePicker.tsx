import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react';

export interface DatePickerProps {
  label?: string;
  value?: string; // ISO date string YYYY-MM-DD
  onChange: (value: string) => void;
  error?: string;
  placeholder?: string;
  disabled?: boolean;
  minYear?: number;
  maxYear?: number;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const DAYS_OF_WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function parseIsoDate(value?: string): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null;
  return date;
}

function parseFlexibleDateInput(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  // YYYY-MM-DD
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    const candidate = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return parseIsoDate(candidate) ? candidate : null;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = Number(dmy[2]);
    const y = Number(dmy[3]);
    const candidate = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return parseIsoDate(candidate) ? candidate : null;
  }
  return null;
}

export const DatePicker: React.FC<DatePickerProps> = ({
  label,
  value,
  onChange,
  error,
  placeholder = 'Select date (DD/MM/YYYY)',
  disabled = false,
  minYear = 1930,
  maxYear = new Date().getFullYear() + 15,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState<'day' | 'month' | 'year'>('day');
  const [typedInput, setTypedInput] = useState('');
  const [typedError, setTypedError] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const activeYearRef = useRef<HTMLButtonElement>(null);

  const parsedDate = parseIsoDate(value);
  const [viewDate, setViewDate] = useState<Date>(parsedDate || new Date());

  // Sync viewDate when value changes externally (e.g. UseOneID auto-fill)
  useEffect(() => {
    const parsed = parseIsoDate(value);
    if (parsed) {
      setViewDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    }
  }, [value]);

  // Reset mode & populate quick-type input on open
  useEffect(() => {
    if (isOpen) {
      setPickerMode('day');
      setTypedError(false);
      const parsed = parseIsoDate(value);
      setTypedInput(
        parsed
          ? `${String(parsed.getDate()).padStart(2, '0')}/${String(parsed.getMonth() + 1).padStart(2, '0')}/${parsed.getFullYear()}`
          : ''
      );
    }
  }, [isOpen, value]);

  // Scroll active year into view when opening Year selector
  useEffect(() => {
    if (isOpen && pickerMode === 'year' && activeYearRef.current) {
      activeYearRef.current.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
    }
  }, [isOpen, pickerMode]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (containerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!isOpen || !containerRef.current) return;
    const update = () => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUp = spaceBelow < 340 && rect.top > 340;
      const margin = 8;
      const width = Math.min(276, window.innerWidth - margin * 2);
      let left = rect.left;
      if (left + width > window.innerWidth - margin) {
        left = Math.max(margin, window.innerWidth - margin - width);
      }
      setMenuStyle({
        position: 'fixed',
        left,
        width,
        zIndex: 10000,
        top: openUp ? rect.top - 4 : rect.bottom + 4,
        transform: openUp ? 'translateY(-100%)' : undefined,
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [isOpen]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayIndex = new Date(year, month, 1).getDay();

  const formattedDisplay = parsedDate
    ? `${String(parsedDate.getDate()).padStart(2, '0')}/${String(
        parsedDate.getMonth() + 1
      ).padStart(2, '0')}/${parsedDate.getFullYear()}`
    : '';

  const yearsList: number[] = [];
  for (let y = maxYear; y >= minYear; y--) {
    yearsList.push(y);
  }

  const handlePrevMonth = () => {
    setViewDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setViewDate(new Date(year, month + 1, 1));
  };

  const handleSelectDay = (day: number) => {
    const monthStr = String(month + 1).padStart(2, '0');
    const dayStr = String(day).padStart(2, '0');
    onChange(`${year}-${monthStr}-${dayStr}`);
    setIsOpen(false);
  };

  const handleApplyTypedDate = () => {
    const iso = parseFlexibleDateInput(typedInput);
    if (!iso) {
      setTypedError(true);
      return;
    }
    setTypedError(false);
    const parsed = parseIsoDate(iso);
    if (parsed) {
      setViewDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    }
    onChange(iso);
    setIsOpen(false);
  };

  return (
    <div className="w-full space-y-1 relative" ref={containerRef}>
      {label && (
        <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
          {label}
        </label>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        className={`w-full h-9 rounded-[4px] border px-3 flex items-center justify-between text-sm transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F7640] focus-visible:ring-offset-1 disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed ${
          error ? 'border-[#F83A20]' : 'border-slate-300 hover:border-slate-400 bg-white'
        } ${formattedDisplay ? 'text-slate-900' : 'text-slate-400'}`}
      >
        <span>{formattedDisplay || placeholder}</span>
        <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            className="p-3 rounded-[4px] border border-slate-200 bg-white shadow-md flex flex-col font-sans"
            style={menuStyle}
          >
            {/* Quick Direct Date Input (DD/MM/YYYY or YYYY-MM-DD) */}
            <div className="flex items-center gap-1.5 mb-2.5 pb-2 border-b border-slate-100">
              <input
                type="text"
                value={typedInput}
                onChange={(e) => {
                  setTypedInput(e.target.value);
                  if (typedError) setTypedError(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleApplyTypedDate();
                  }
                }}
                placeholder="Type DD/MM/YYYY"
                aria-label="Type date directly"
                className={`flex-1 min-w-0 h-7 px-2 text-xs rounded-[4px] border bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#0F7640] ${
                  typedError ? 'border-[#F83A20] text-[#F83A20]' : 'border-slate-200 text-slate-800'
                }`}
              />
              <button
                type="button"
                onClick={handleApplyTypedDate}
                className="h-7 px-2 text-[11px] font-semibold rounded-[4px] bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 transition-colors"
              >
                Set
              </button>
            </div>

            {/* Interactive Month / Year Header */}
            <div className="flex items-center justify-between mb-2 gap-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPickerMode(pickerMode === 'month' ? 'day' : 'month')}
                  className={`px-2 py-1 rounded-[4px] text-xs font-semibold flex items-center gap-1 transition-colors ${
                    pickerMode === 'month'
                      ? 'bg-[#0F7640] text-white'
                      : 'text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <span>{MONTH_NAMES[month]}</span>
                  <ChevronDown className="w-3 h-3 opacity-75" />
                </button>
                <button
                  type="button"
                  onClick={() => setPickerMode(pickerMode === 'year' ? 'day' : 'year')}
                  className={`px-2 py-1 rounded-[4px] text-xs font-semibold flex items-center gap-1 transition-colors ${
                    pickerMode === 'year'
                      ? 'bg-[#0F7640] text-white'
                      : 'text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  <span>{year}</span>
                  <ChevronDown className="w-3 h-3 opacity-75" />
                </button>
              </div>
              {pickerMode === 'day' && (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    aria-label="Previous month"
                    className="p-1 rounded-[4px] hover:bg-slate-100 text-slate-600"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    aria-label="Next month"
                    className="p-1 rounded-[4px] hover:bg-slate-100 text-slate-600"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* YEAR PICKER GRID (1930 .. currentYear + 15) */}
            {pickerMode === 'year' && (
              <div className="grid grid-cols-4 gap-1 max-h-52 overflow-y-auto pr-1">
                {yearsList.map((y) => {
                  const isCurrent = y === year;
                  return (
                    <button
                      key={y}
                      ref={isCurrent ? activeYearRef : undefined}
                      type="button"
                      onClick={() => {
                        setViewDate(new Date(y, month, 1));
                        setPickerMode('month');
                      }}
                      className={`h-8 text-xs rounded-[4px] flex items-center justify-center transition-colors ${
                        isCurrent
                          ? 'bg-[#0F7640] text-white font-bold'
                          : 'text-slate-700 hover:bg-slate-100 font-medium'
                      }`}
                    >
                      {y}
                    </button>
                  );
                })}
              </div>
            )}

            {/* MONTH PICKER GRID */}
            {pickerMode === 'month' && (
              <div className="grid grid-cols-3 gap-1.5 py-1">
                {SHORT_MONTHS.map((mLabel, mIdx) => {
                  const isCurrent = mIdx === month;
                  return (
                    <button
                      key={mLabel}
                      type="button"
                      onClick={() => {
                        setViewDate(new Date(year, mIdx, 1));
                        setPickerMode('day');
                      }}
                      className={`h-9 text-xs rounded-[4px] flex items-center justify-center transition-colors ${
                        isCurrent
                          ? 'bg-[#0F7640] text-white font-bold'
                          : 'text-slate-700 hover:bg-slate-100 font-medium'
                      }`}
                    >
                      {mLabel}
                    </button>
                  );
                })}
              </div>
            )}

            {/* DAY PICKER GRID */}
            {pickerMode === 'day' && (
              <>
                <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-400 mb-1">
                  {DAYS_OF_WEEK.map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-1">
                  {Array.from({ length: firstDayIndex }).map((_, i) => (
                    <span key={`empty-${i}`} />
                  ))}
                  {Array.from({ length: daysInMonth }).map((_, i) => {
                    const day = i + 1;
                    const isSelected =
                      parsedDate &&
                      parsedDate.getFullYear() === year &&
                      parsedDate.getMonth() === month &&
                      parsedDate.getDate() === day;

                    return (
                      <button
                        key={`day-${day}`}
                        type="button"
                        onClick={() => handleSelectDay(day)}
                        className={`h-7 w-7 text-xs rounded-[4px] flex items-center justify-center transition-colors ${
                          isSelected
                            ? 'bg-[#0F7640] text-white font-semibold'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>,
          document.body
        )}
      {error && <p className="text-xs text-[#F83A20] font-medium">{error}</p>}
    </div>
  );
};
