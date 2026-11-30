'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';

export interface DropdownOption<T extends number | string = number> {
  value: T;
  label: string;
  sublabel?: string;
  badge?: string;
}

interface CustomFilterDropdownProps<T extends number | string = number> {
  label: string;
  value: T | null;
  placeholder?: string;
  options: DropdownOption<T>[];
  onChange: (value: T | null) => void;
  disabled?: boolean;
  searchable?: boolean;
}

export function CustomFilterDropdown<T extends number | string = number>({
  label,
  value,
  placeholder = 'Semua',
  options,
  onChange,
  disabled = false,
  searchable = false,
}: CustomFilterDropdownProps<T>) {
  const showSearch = searchable || options.length > 5;
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Focus search input when opened
  useEffect(() => {
    if (isOpen && showSearch && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen, showSearch]);

  const selectedOption = useMemo(
    () => options.find((opt) => String(opt.value) === String(value)),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    if (!searchQuery.trim()) return options;
    const q = searchQuery.toLowerCase().trim();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.sublabel && opt.sublabel.toLowerCase().includes(q))
    );
  }, [options, searchQuery]);

  return (
    <div className="space-y-1.5 relative" ref={containerRef}>
      <label className="text-[11px] font-semibold text-[var(--map-text-muted)] block">
        {label}
      </label>

      {/* Trigger Button */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (!disabled) {
            setIsOpen((prev) => !prev);
            setSearchQuery('');
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`w-full min-h-10 lg:min-h-0 nusa-map-field px-2.5 py-2 lg:py-1.5 text-xs transition-colors flex items-center justify-between text-left cursor-pointer nusa-focus ${
          isOpen ? 'ring-1 ring-emerald-500 border-emerald-500' : ''
        } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
      >
        <div className="truncate pr-2">
          {selectedOption ? (
            <span className="font-medium text-[var(--map-text)]">{selectedOption.label}</span>
          ) : (
            <span className="text-[var(--map-text-muted)]">{placeholder}</span>
          )}
        </div>
        <svg
          className={`w-3.5 h-3.5 text-[var(--map-text-muted)] shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-emerald-400' : ''
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Floating Dropdown Menu with Max-Height and Smooth Dark Scrollbar */}
      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1 bg-[var(--map-chrome)] border border-[var(--map-chrome-border)] rounded-lg shadow-2xl overflow-hidden backdrop-blur-md">
          {showSearch && (
            <div className="p-1.5 border-b border-[var(--map-chrome-border)] bg-[var(--map-chrome-elevated)]">
              <input
                ref={searchInputRef}
                type="text"
                placeholder={`Cari ${label.toLowerCase()}...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[var(--map-chrome)] border border-[var(--map-chrome-border)] focus:border-emerald-500 rounded px-2.5 py-1 text-xs text-[var(--map-text)] placeholder-[var(--map-text-muted)] focus:outline-none"
              />
            </div>
          )}

          {/* Scrollable list */}
          <div className="max-h-56 overflow-y-auto p-1 space-y-0.5 custom-scrollbar" role="listbox">
            {/* Opsi Reset (Semua) */}
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setIsOpen(false);
              }}
              role="option"
              aria-selected={value === null}
              className={`w-full text-left px-2.5 py-1.5 text-xs rounded transition-colors flex items-center justify-between cursor-pointer ${
                value === null
                  ? 'bg-emerald-600/20 text-emerald-400 font-semibold'
                  : 'text-[var(--map-text-muted)] hover:bg-[var(--map-chrome-elevated)] hover:text-[var(--map-text)]'
              }`}
            >
              <span>{placeholder}</span>
              {value === null && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
              )}
            </button>

            {filteredOptions.length === 0 ? (
              <div className="px-2.5 py-3 text-[11px] text-[var(--map-text-muted)] text-center italic">
                Tidak ada data yang cocok
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                    }}
                    role="option"
                    aria-selected={isSelected}
                    className={`w-full text-left px-2.5 py-1.5 text-xs rounded transition-colors flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-600/20 text-emerald-400 font-semibold'
                        : 'text-[var(--map-text)] hover:bg-[var(--map-chrome-elevated)]'
                    }`}
                  >
                    <div className="truncate pr-2 min-w-0">
                      <div className="truncate">{opt.label}</div>
                      {opt.sublabel && (
                        <div className="text-[10px] text-[var(--map-text-muted)] font-mono truncate">
                          {opt.sublabel}
                        </div>
                      )}
                    </div>
                    {isSelected && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
