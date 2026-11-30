'use client';

import React from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/AuthProvider';
import { getPeranLabel, hasPermission } from '@/types/auth';
import { IconTree } from '@/components/icons';
import { IconAddData } from '../GisIcons';

interface KebunItem {
  id: number;
  kode_kebun: string;
  nama_kebun: string;
}

interface MonitoringHeaderProps {
  kebunList?: KebunItem[];
  selectedKebunId?: number | null;
  onSelectKebun?: (id: number | null) => void;
  selectedYear?: string;
  onSelectYear?: (year: string) => void;
  selectedMonth?: string;
  onSelectMonth?: (month: string) => void;
  onOpenUpload: () => void;
  embedded?: boolean;
}

export function MonitoringHeader({
  kebunList = [],
  selectedKebunId = null,
  onOpenUpload,
  embedded = false,
}: MonitoringHeaderProps) {
  const { user } = useAuth();
  const activeKebun = selectedKebunId ? kebunList.find((k) => k.id === selectedKebunId) : null;

  return (
    <header
      className={`min-h-12 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-sm select-none shrink-0 z-30 border-b nusa-map-chrome bg-(--map-chrome) text-(--map-text) ${
        embedded ? 'rounded-t-2xl border-(--map-chrome-border)' : ''
      }`}
    >
      {!embedded ? (
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
            <IconTree className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <span className="font-semibold text-(--map-text) text-sm truncate">Peta kebun</span>
            <p className="hidden sm:block text-xs text-slate-400 leading-snug truncate">
              Pilih wilayah di panel kiri, lalu klik blok pada peta
            </p>
          </div>
        </div>
      ) : (
        <p className="text-xs text-slate-400 lg:hidden">Gunakan menu Filter untuk memilih kebun</p>
      )}

      {activeKebun && (
        <div
          className={`${
            embedded ? 'flex flex-1 flex-wrap' : 'hidden lg:flex'
          } items-end gap-4 text-sm text-slate-300`}
        >
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-slate-400">Kebun dipilih</span>
            <span className="min-h-10 inline-flex items-center px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-sm font-semibold text-emerald-300 truncate max-w-48">
              {activeKebun.nama_kebun}
            </span>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 shrink-0 ml-auto">
        {hasPermission(user, 'upload_layer') && (
          <button
            type="button"
            onClick={onOpenUpload}
            className="nusa-focus min-h-10 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-semibold text-sm shadow-sm transition-colors duration-200 flex items-center gap-2 cursor-pointer"
            title="Impor layer peta dari berkas atau folder"
            aria-label="Impor layer peta"
          >
            <IconAddData className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Unggah peta</span>
            <span className="sm:hidden">Unggah</span>
          </button>
        )}

        {!embedded && (
          <Link
            href="/dashboard"
            className="hidden sm:flex items-center gap-2 pl-1 pr-3 py-1 rounded-lg bg-bg-surface hover:bg-[#172136] border border-border-subtle transition-colors cursor-pointer group"
            title="Buka portal"
          >
            <div className="w-9 h-9 rounded-full bg-emerald-700 border border-border-subtle text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
              {user?.foto_profil ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.foto_profil} alt="" className="w-full h-full object-cover" />
              ) : (
                <span>{user?.nama ? user.nama.substring(0, 2).toUpperCase() : '?'}</span>
              )}
            </div>
            <div className="text-left min-w-0">
              <div className="text-sm font-semibold text-text-primary truncate max-w-27.5">
                {user?.nama || 'Pengguna'}
              </div>
              <div className="text-[10px] text-slate-500 font-medium leading-tight truncate">
                {getPeranLabel(user?.peran)}
              </div>
            </div>
          </Link>
        )}
      </div>
    </header>
  );
}