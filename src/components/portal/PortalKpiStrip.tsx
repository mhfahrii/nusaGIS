'use client';

import React from 'react';
import type { MonitoringStats } from '@/types/gis';

interface PortalKpiStripProps {
  stats: MonitoringStats | null;
  loading?: boolean;
  compact?: boolean;
  variant?: 'light' | 'map';
}

function fmtNum(v: number | undefined | null, digits = 1) {
  const n = v ?? 0;
  if (n === 0 && (v === null || v === undefined)) return null;
  return n.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function KpiCard({
  label,
  value,
  hint,
  empty,
  compact = false,
  dark = false,
  accent = 'emerald',
}: {
  label: string;
  value: string;
  hint?: string;
  empty?: boolean;
  compact?: boolean;
  dark?: boolean;
  accent?: 'emerald' | 'sky' | 'amber' | 'slate';
}) {
  const dot = {
    emerald: 'bg-emerald-500',
    sky: 'bg-sky-500',
    amber: 'bg-amber-500',
    slate: 'bg-slate-400',
  }[accent];

  return (
    <article
      className={`rounded-xl flex gap-3 min-w-0 transition-shadow duration-200 ${
        dark
          ? 'bg-[var(--map-chrome-elevated)] border border-[var(--map-chrome-border)]'
          : 'bg-[#0D1322] border border-[#1E2942] shadow-sm hover:shadow-md'
      } ${compact ? 'p-2.5' : 'p-3'}`}
    >
      <div className={`w-1 rounded-full shrink-0 self-stretch ${dot}`} />
      <div className="min-w-0 flex-1">
        <p className={`text-xs font-medium ${dark ? 'text-slate-400' : 'text-slate-300'}`}>{label}</p>
        <p
          className={`font-semibold tabular-nums mt-0.5 truncate ${
            dark ? 'text-slate-100' : 'text-white'
          } ${compact ? 'text-base' : 'text-lg sm:text-xl'} ${
            empty ? (dark ? 'text-slate-400 font-normal text-sm' : 'text-slate-500 font-normal text-sm') : ''
          }`}
        >
          {value}
        </p>
        {hint ? (
          <p className={`text-xs mt-0.5 leading-snug ${dark ? 'text-slate-500' : 'text-slate-500'}`}>
            {hint}
          </p>
        ) : null}
      </div>
    </article>
  );
}

export function PortalKpiStrip({
  stats,
  loading,
  compact = false,
  variant = 'light',
}: PortalKpiStripProps) {
  const dark = variant === 'map';
  const realisasi = stats?.realisasi_produksi_ton_bulan;
  const target = stats?.rkap_produksi_ton_bulan;
  const realisasiFmt = fmtNum(realisasi);
  const pct =
    target && target > 0 && realisasi != null
      ? Math.min(100, (realisasi / target) * 100)
      : null;

  const blokCount = stats?.total_blok ?? stats?.total_fitur ?? 0;
  const luasFmt = fmtNum(stats?.total_luas_ha);

  const cards = loading
    ? null
    : [
        {
          label: 'Produksi bulan ini',
          value: realisasiFmt ? `${realisasiFmt} ton` : 'Belum ada data',
          hint: realisasiFmt
            ? target
              ? `Target ${fmtNum(target)} ton`
              : undefined
            : 'Unggah atau pilih kebun untuk melihat angka',
          empty: !realisasiFmt,
          accent: 'emerald' as const,
        },
        {
          label: 'Capaian target',
          value: pct != null ? `${fmtNum(pct, 0)}%` : 'Belum diatur',
          hint:
            pct != null ? 'Dibanding rencana bulan ini' : 'Isi target produksi di menu data kebun',
          empty: pct == null,
          accent: 'sky' as const,
        },
        {
          label: 'Blok terpantau',
          value: `${blokCount} blok`,
          hint: `${stats?.total_kebun ?? 0} kebun · ${stats?.total_afdeling ?? 0} afdeling`,
          accent: 'amber' as const,
        },
        {
          label: 'Luas lahan',
          value: luasFmt ? `${luasFmt} ha` : 'Belum diukur',
          hint: stats?.komoditas ? `Tanaman: ${stats.komoditas}` : 'Tampilkan layer di peta',
          empty: !luasFmt,
          accent: 'slate' as const,
        },
      ];

  return (
    <div
      className={`shrink-0 px-3 sm:px-4 border-b ${
        dark
          ? 'border-[var(--map-chrome-border)] bg-[var(--map-shell)]'
          : 'border-[#1E2942] bg-[#070E1A]'
      } ${compact ? 'py-2' : 'py-2.5'}`}
    >
      <div
        className={`grid gap-2 sm:gap-3 ${
          compact
            ? 'grid-cols-2 lg:grid-cols-4'
            : 'grid-cols-2 lg:grid-cols-4 overflow-x-auto sm:overflow-visible'
        }`}
      >
        {loading || !cards
          ? Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className={`rounded-xl animate-pulse ${
                  dark
                    ? 'bg-[var(--map-chrome-elevated)] border border-[var(--map-chrome-border)]'
                    : 'bg-[#0D1322] border border-[#1E2942]'
                } ${compact ? 'h-[4.5rem]' : 'h-[5rem]'}`}
              />
            ))
          : cards.map((c) => (
              <KpiCard key={c.label} {...c} dark={dark} />
            ))}
      </div>
    </div>
  );
}