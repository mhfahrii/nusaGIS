'use client';

import React, { useCallback, useMemo, useState } from 'react';

export interface HistoryFilterState {
  tanggal: string;
  hari: string;
  bulan: string;
  tahun: string;
}

const EMPTY_FILTER: HistoryFilterState = { tanggal: '', hari: '', bulan: '', tahun: '' };

const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const NAMA_BULAN = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
export const PAGE_SIZE_OPTIONS = [10, 25, 50];

interface ParsedDate {
  y: number;
  m: number;
  d: number | null;
}

/** Menerima 'YYYY-MM-DD...' (tanggal penuh) atau 'YYYY-MM' (rekap bulanan). */
function parseDate(raw?: string | null): ParsedDate | null {
  if (!raw) return null;
  const full = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (full) return { y: Number(full[1]), m: Number(full[2]), d: Number(full[3]) };
  const part = /^(\d{4})-(\d{2})$/.exec(raw);
  if (part) return { y: Number(part[1]), m: Number(part[2]), d: null };
  return null;
}

function matchesFilter(parsed: ParsedDate | null, f: HistoryFilterState): boolean {
  const active = f.tanggal || f.hari || f.bulan || f.tahun;
  if (!active) return true;
  if (!parsed) return false;

  if (f.tahun && parsed.y !== Number(f.tahun)) return false;
  if (f.bulan && parsed.m !== Number(f.bulan)) return false;

  if (f.tanggal) {
    if (parsed.d === null) return false;
    const iso = `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    if (iso !== f.tanggal) return false;
  }

  if (f.hari) {
    if (parsed.d === null) return false;
    if (new Date(parsed.y, parsed.m - 1, parsed.d).getDay() !== Number(f.hari)) return false;
  }
  return true;
}

export function useHistoryFilter<T>(
  items: T[],
  getDate: (item: T) => string | null | undefined,
  initialPageSize = 10
) {
  const [filter, setFilter] = useState<HistoryFilterState>(EMPTY_FILTER);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(initialPageSize);

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    for (const it of items) {
      const p = parseDate(getDate(it));
      if (p) set.add(p.y);
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [items, getDate]);

  const filtered = useMemo(
    () => items.filter((it) => matchesFilter(parseDate(getDate(it)), filter)),
    [items, getDate, filter]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);

  const paged = useMemo(
    () => filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [filtered, currentPage, pageSize]
  );

  const updateFilter = useCallback((patch: Partial<HistoryFilterState>) => {
    setFilter((prev) => ({ ...prev, ...patch }));
    setPage(1);
  }, []);

  const resetFilter = useCallback(() => {
    setFilter(EMPTY_FILTER);
    setPage(1);
  }, []);

  const setPageSize = useCallback((size: number) => {
    setPageSizeState(size);
    setPage(1);
  }, []);

  const isFiltering = Boolean(filter.tanggal || filter.hari || filter.bulan || filter.tahun);

  return {
    filter,
    updateFilter,
    resetFilter,
    isFiltering,
    availableYears,
    filtered,
    paged,
    page: currentPage,
    setPage,
    pageSize,
    setPageSize,
    totalPages,
    totalItems: items.length,
  };
}

export interface HistoryFilterBarCtrl {
  filter: HistoryFilterState;
  updateFilter: (patch: Partial<HistoryFilterState>) => void;
  resetFilter: () => void;
  isFiltering: boolean;
  availableYears: number[];
  filtered: readonly unknown[];
  totalItems: number;
}

export interface HistoryPaginationCtrl {
  page: number;
  setPage: (p: number) => void;
  pageSize: number;
  setPageSize: (size: number) => void;
  totalPages: number;
  filtered: readonly unknown[];
}

const fieldCls =
  'bg-[#131D31] border border-[#1E2942] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#00D2FF]';

export function HistoryFilterBar({ ctrl }: { ctrl: HistoryFilterBarCtrl }) {
  const { filter, updateFilter, resetFilter, isFiltering, availableYears, filtered, totalItems } = ctrl;

  return (
    <div className="px-4 py-3 border-b border-[#1E2942] bg-[#0D1322]/60 space-y-2">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <label className="space-y-1">
          <span className="block text-[10px] font-semibold text-[#8B9BB4] uppercase">Tanggal</span>
          <input
            type="date"
            value={filter.tanggal}
            onChange={(e) => updateFilter({ tanggal: e.target.value })}
            className={`${fieldCls} w-full font-mono`}
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] font-semibold text-[#8B9BB4] uppercase">Hari</span>
          <select
            value={filter.hari}
            onChange={(e) => updateFilter({ hari: e.target.value })}
            className={`${fieldCls} w-full`}
          >
            <option value="">Semua hari</option>
            {NAMA_HARI.map((n, idx) => (
              <option key={n} value={idx}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] font-semibold text-[#8B9BB4] uppercase">Bulan</span>
          <select
            value={filter.bulan}
            onChange={(e) => updateFilter({ bulan: e.target.value })}
            className={`${fieldCls} w-full`}
          >
            <option value="">Semua bulan</option>
            {NAMA_BULAN.map((n, idx) => (
              <option key={n} value={idx + 1}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] font-semibold text-[#8B9BB4] uppercase">Tahun</span>
          <select
            value={filter.tahun}
            onChange={(e) => updateFilter({ tahun: e.target.value })}
            className={`${fieldCls} w-full`}
          >
            <option value="">Semua tahun</option>
            {availableYears.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px] text-[#8B9BB4]">
        <span>
          {isFiltering
            ? `${filtered.length} dari ${totalItems} data sesuai filter`
            : `${totalItems} data tercatat`}
        </span>
        {isFiltering && (
          <button
            type="button"
            onClick={resetFilter}
            className="px-2.5 py-1 rounded-lg bg-[#131D31] hover:bg-[#1E2942] text-[#00D2FF] font-semibold cursor-pointer"
          >
            Reset filter
          </button>
        )}
      </div>
    </div>
  );
}

function buildPageWindow(current: number, total: number): (number | '...')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | '...')[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('...');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push('...');
  pages.push(total);
  return pages;
}

export function HistoryPagination({ ctrl }: { ctrl: HistoryPaginationCtrl }) {
  const { page, setPage, pageSize, setPageSize, totalPages, filtered } = ctrl;
  if (filtered.length === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, filtered.length);
  const btn =
    'min-w-8 h-8 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';

  return (
    <div className="px-4 py-3 border-t border-[#1E2942] flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex items-center gap-2 text-[#8B9BB4]">
        <span>
          Menampilkan {from}-{to} dari {filtered.length}
        </span>
        <select
          value={pageSize}
          onChange={(e) => setPageSize(Number(e.target.value))}
          className={fieldCls}
          aria-label="Jumlah data per halaman"
        >
          {PAGE_SIZE_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {n} / halaman
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
          className={`${btn} bg-[#131D31] border-[#1E2942] text-slate-200 hover:bg-[#1E2942]`}
        >
          Sebelumnya
        </button>
        {buildPageWindow(page, totalPages).map((p, idx) =>
          p === '...' ? (
            <span key={`gap-${idx}`} className="px-1 text-[#566680]">
              ...
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => setPage(p)}
              className={`${btn} ${
                p === page
                  ? 'bg-[#00D2FF]/20 border-[#00D2FF]/60 text-[#00D2FF]'
                  : 'bg-[#131D31] border-[#1E2942] text-slate-300 hover:bg-[#1E2942]'
              }`}
            >
              {p}
            </button>
          )
        )}
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => setPage(page + 1)}
          className={`${btn} bg-[#131D31] border-[#1E2942] text-slate-200 hover:bg-[#1E2942]`}
        >
          Berikutnya
        </button>
      </div>
    </div>
  );
}
