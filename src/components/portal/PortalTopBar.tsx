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
  variant?: 'light' | 'map';
  onToggleMobileNav?: () => void;
  onOpenUpload?: () => void;
  onOpenMap?: () => void;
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

export function PortalTopBar({
  title,
  subtitle,
  user,
  kebunList = [],
  selectedKebunId = null,
  onSelectKebun,
  notificationCount = 0,
  onAvatarClick,
  variant = 'map',
  onToggleMobileNav,
  onOpenUpload,
  onOpenMap,
}: PortalTopBarProps) {
  const [periodLabel, setPeriodLabel] = useState('Bulan berjalan');

  useEffect(() => {
    setPeriodLabel(
      new Date().toLocaleDateString('id-ID', { month: 'short', year: 'numeric' })
    );
  }, []);

  return (
    <header
      className="shrink-0 border-b border-[#1E2942] bg-[#0A101D]/92 backdrop-blur-xl px-3.5 sm:px-5 py-1.5 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between text-slate-100 shadow-md z-30 min-h-[52px]"
    >
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {onToggleMobileNav && (
          <button
            type="button"
            onClick={onToggleMobileNav}
            className="lg:hidden min-w-8 min-h-8 rounded-lg border border-[#1E2942] bg-[#12192B] text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer nusa-focus shrink-0"
            title="Buka menu navigasi"
            aria-label="Buka menu navigasi"
          >
            <IconMenu className="w-4 h-4" />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-sm sm:text-[15px] font-extrabold text-white tracking-tight truncate">{title}</h1>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#00D2FF]/15 text-[#00D2FF] border border-[#00D2FF]/30 shrink-0">
              PT RPN
            </span>
          </div>
          {subtitle && (
            <p className="text-[11px] text-slate-400 truncate leading-tight">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap justify-end">
        {onOpenMap && (
          <button
            type="button"
            onClick={onOpenMap}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-[#00D2FF] border border-[#00D2FF]/40 text-xs font-bold transition shadow-xs cursor-pointer h-8"
          >
            <span>🗺️ Peta GIS</span>
          </button>
        )}

        {onOpenUpload && (
          <button
            type="button"
            onClick={onOpenUpload}
            className="nusa-focus inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-sm cursor-pointer h-8"
            title="Unggah berkas spasial GeoJSON/Shapefile"
          >
            <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
            </svg>
            <span>Unggah Peta</span>
          </button>
        )}

        <span className="hidden md:inline-flex items-center text-xs rounded-lg px-2.5 h-8 border border-[#1E2942] bg-[#12192B] text-slate-300 font-medium">
          Periode:&nbsp;<strong className="text-white">{periodLabel}</strong>
        </span>

        {onSelectKebun && kebunList.length > 0 && (
          <select
            value={selectedKebunId ?? ''}
            onChange={(e) => onSelectKebun(e.target.value ? Number(e.target.value) : null)}
            style={{ colorScheme: 'dark' }}
            className="hidden sm:block text-xs font-medium text-white bg-[#12192B] border border-[#1E2942] rounded-lg px-2.5 h-8 focus:outline-none focus:border-[#00D2FF] cursor-pointer"
            aria-label="Pilih kebun"
          >
            <option value="">Semua Kebun</option>
            {kebunList.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama_kebun}
              </option>
            ))}
          </select>
        )}

        <div className="relative">
          <button
            type="button"
            className="w-8 h-8 rounded-lg border border-[#1E2942] bg-[#12192B] text-slate-300 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer relative"
            title="Notifikasi"
            aria-label="Notifikasi"
          >
            <IconBell className="w-4 h-4" />
            {notificationCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black flex items-center justify-center shadow-xs">
                {notificationCount}
              </span>
            )}
          </button>
        </div>

        {user && (
          <div
            onClick={onAvatarClick}
            className="flex items-center gap-2 pl-0.5 cursor-pointer select-none group"
            title="Klik untuk mengubah foto profil"
          >
            <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-[11px] font-bold text-emerald-300 overflow-hidden shrink-0 group-hover:border-emerald-400 transition-colors">
              {user.foto_profil ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.foto_profil} alt={user.nama} className="w-full h-full object-cover" />
              ) : (
                user.nama.slice(0, 2).toUpperCase()
              )}
            </div>
            <div className="hidden lg:block text-left min-w-0">
              <div className="text-xs font-bold text-white truncate max-w-28 leading-tight">
                {user.nama}
              </div>
              <div className="text-[10.5px] text-slate-400 capitalize truncate leading-tight">
                {user.peran.replace('_', ' ')}
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
