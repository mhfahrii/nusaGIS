'use client';

import React, { useEffect, useState } from 'react';
import type { PenggunaPublik } from '@/types/auth';

interface KebunOption {
  id: number;
  nama_kebun: string;
}

interface PortalTopBarProps {
  title: string;
  subtitle?: string;
  user?: PenggunaPublik | null;
  kebunList?: KebunOption[];
  selectedKebunId?: number | null;
  onSelectKebun?: (id: number | null) => void;
  notificationCount?: number;
  onAvatarClick?: () => void;
  /** `map` = selaras dengan sidebar & workspace peta (gelap) */
  variant?: 'light' | 'map';
  onToggleMobileNav?: () => void;
  onOpenUpload?: () => void;
}

function IconMenu({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  );
}

function IconBell({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function IconHelp({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 2-3 4" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export function PortalTopBar({
  title,
  subtitle,
  user,
  kebunList = [],
  selectedKebunId = null,
  onSelectKebun,
  notificationCount = 0,
  onAvatarClick,
  variant = 'light',
  onToggleMobileNav,
  onOpenUpload,
}: PortalTopBarProps) {
  const [periodLabel, setPeriodLabel] = useState('Bulan berjalan');
  const isMap = variant === 'map';

  useEffect(() => {
    setPeriodLabel(
      new Date().toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })
    );
  }, []);

  const shell = isMap
    ? 'bg-[var(--map-chrome)] border-[var(--map-chrome-border)] text-slate-100 shadow-none'
    : 'bg-white border-slate-200 text-slate-900 shadow-sm';

  const titleCls = isMap ? 'text-slate-100' : 'text-slate-900';
  const subCls = isMap ? 'text-slate-400' : 'text-slate-500';
  const chipCls = isMap
    ? 'text-slate-300 bg-[var(--map-chrome-elevated)] border-[var(--map-chrome-border)]'
    : 'text-slate-500 bg-slate-100 border-slate-200';
  const iconBtn = isMap
    ? 'border-[var(--map-chrome-border)] text-slate-300 hover:bg-white/5'
    : 'border-slate-200 text-slate-600 hover:bg-slate-50';
  const selectCls = isMap
    ? 'nusa-map-field text-sm min-h-11 px-3 py-1.5 w-full min-w-0 sm:w-auto sm:min-w-34 cursor-pointer'
    : 'text-sm text-slate-800 bg-white border border-slate-200 rounded-lg px-3 py-1.5 w-full min-w-0 sm:w-auto sm:min-w-34 min-h-11 focus:outline-none focus:border-emerald-500 cursor-pointer';

  return (
    <header
      className={`shrink-0 border-b px-3 sm:px-5 py-2.5 sm:py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3 ${shell}`}
    >
      <div className="flex items-center gap-2.5 min-w-0 w-full sm:flex-1">
        {onToggleMobileNav && (
          <button
            type="button"
            onClick={onToggleMobileNav}
            className={`lg:hidden min-w-10 min-h-10 rounded-lg border flex items-center justify-center cursor-pointer nusa-focus shrink-0 ${iconBtn}`}
            title="Buka menu navigasi"
            aria-label="Buka menu navigasi"
          >
            <IconMenu className="w-5 h-5" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <h1 className={`text-base sm:text-lg font-semibold truncate ${titleCls}`}>{title}</h1>
          {subtitle ? <p className={`text-xs sm:text-sm truncate mt-0.5 ${subCls}`}>{subtitle}</p> : null}
        </div>
      </div>

      <div className={`${onOpenUpload ? 'flex' : 'hidden sm:flex'} items-center gap-2 sm:gap-3 flex-wrap w-full sm:w-auto`}>
        {onOpenUpload && (
          <button
            type="button"
            onClick={onOpenUpload}
            className="nusa-focus inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition shadow-sm cursor-pointer min-h-10 shrink-0"
            title="Unggah berkas spasial GeoJSON/Shapefile"
          >
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            <span>Unggah peta</span>
          </button>
        )}

        <span className={`hidden md:inline text-xs rounded-lg px-3 py-1.5 border ${chipCls}`}>
          Periode: {periodLabel}
        </span>

        {onSelectKebun && kebunList.length > 0 && (
          <select
            value={selectedKebunId ?? ''}
            onChange={(e) => onSelectKebun(e.target.value ? Number(e.target.value) : null)}
            className={`hidden sm:block ${selectCls}`}
            aria-label="Pilih kebun"
          >
            <option value="">Semua kebun</option>
            {kebunList.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama_kebun}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          className={`hidden sm:flex relative min-w-10 min-h-10 rounded-lg border items-center justify-center cursor-pointer nusa-focus ${iconBtn}`}
          title="Notifikasi"
          aria-label="Notifikasi"
        >
          <IconBell className="w-4.5 h-4.5" />
          {notificationCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-amber-500 text-[#0f1419] text-[9px] font-bold flex items-center justify-center">
              {notificationCount}
            </span>
          )}
        </button>

        <button
          type="button"
          className={`hidden sm:flex min-w-10 min-h-10 rounded-lg border items-center justify-center cursor-pointer nusa-focus ${iconBtn}`}
          title="Bantuan"
          aria-label="Bantuan"
        >
          <IconHelp className="w-4.5 h-4.5" />
        </button>

        <button
          type="button"
          onClick={onAvatarClick}
          className={`hidden sm:flex w-10 h-10 rounded-full text-xs font-bold items-center justify-center overflow-hidden border-2 cursor-pointer disabled:opacity-70 nusa-focus ${
            isMap ? 'bg-emerald-600 border-(--map-chrome-border)' : 'bg-emerald-600 border-white shadow-sm'
          } text-white`}
          title={user?.nama ? `Profil: ${user.nama}` : 'Profil'}
          disabled={!onAvatarClick}
        >
          {user?.foto_profil ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.foto_profil} alt="" className="w-full h-full object-cover" />
          ) : (
            <span>{user?.nama ? user.nama.substring(0, 2).toUpperCase() : '?'}</span>
          )}
        </button>
      </div>
    </header>
  );
}