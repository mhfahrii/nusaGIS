'use client';

import React from 'react';
import { RPN_ENTITY_OPTIONS } from '@/lib/gis/rpnEntities';
import { formatKebunOptionLabel } from '@/lib/gis/wilayah';
import type { AfdelingRecord, KebunRecord } from './dashboardHelpers';
import type { LayerPeta } from '@/types/gis';

interface MonitoringGlobalFilterBarProps {
  perusahaan: string;
  onChangePerusahaan: (val: string) => void;
  wilayah: string;
  onChangeWilayah: (val: string) => void;
  lokasiOptions: string[];
  kebunId: number | null;
  onChangeKebunId: (val: number | null) => void;
  filteredKebunList: KebunRecord[];
  afdelingId: number | null;
  onChangeAfdelingId: (val: number | null) => void;
  afdelingOptions: AfdelingRecord[];
  layerId?: number | null;
  onChangeLayerId?: (val: number | null) => void;
  filteredLayers?: LayerPeta[];
  allKebunList?: KebunRecord[];
  periodeBulan: string;
  onChangePeriodeBulan: (val: string) => void;
  onReset: () => void;
  onOpenMap: () => void;
  isLockedScope?: boolean;
  compactRightColumn?: boolean;
}

export function MonitoringGlobalFilterBar({
  perusahaan,
  onChangePerusahaan,
  wilayah,
  onChangeWilayah,
  lokasiOptions,
  kebunId,
  onChangeKebunId,
  filteredKebunList,
  afdelingId,
  onChangeAfdelingId,
  afdelingOptions,
  layerId,
  onChangeLayerId,
  filteredLayers,
  allKebunList = [],
  periodeBulan,
  onChangePeriodeBulan,
  onReset,
  onOpenMap,
  isLockedScope = false,
  compactRightColumn = false,
}: MonitoringGlobalFilterBarProps) {
  const hasActiveFilter = Boolean(perusahaan || wilayah || kebunId || afdelingId);

  return (
    <div className="p-2.5 sm:px-3.5 sm:py-2.5 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-2 text-xs">
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 ${
          compactRightColumn ? '2xl:grid-cols-2' : ''
        }`}
      >
        <select
          disabled={isLockedScope}
          value={perusahaan}
          onChange={(e) => onChangePerusahaan(e.target.value)}
          aria-label="Filter Perusahaan"
          className="w-full min-w-0 bg-[#131D31] border border-[#23334D] focus:border-emerald-400 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none disabled:opacity-60"
        >
          <option value="">Semua Perusahaan</option>
          {RPN_ENTITY_OPTIONS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          disabled={isLockedScope}
          value={wilayah}
          onChange={(e) => onChangeWilayah(e.target.value)}
          aria-label="Filter Lokasi"
          className="w-full min-w-0 bg-[#131D31] border border-[#23334D] focus:border-emerald-400 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none disabled:opacity-60"
        >
          <option value="">Semua Lokasi</option>
          {lokasiOptions.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>

        <select
          disabled={isLockedScope}
          value={kebunId || ''}
          onChange={(e) => onChangeKebunId(e.target.value ? Number(e.target.value) : null)}
          aria-label="Filter Unit Kebun"
          className="w-full min-w-0 bg-[#131D31] border border-[#23334D] focus:border-emerald-400 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none disabled:opacity-60"
        >
          <option value="">Semua Kebun</option>
          {filteredKebunList.map((k) => (
            <option key={k.id} value={k.id}>
              {formatKebunOptionLabel(k.nama_kebun, k.kabupaten_kota, k.provinsi, k.wilayah)}
            </option>
          ))}
        </select>

        <select
          disabled={isLockedScope}
          value={afdelingId || ''}
          onChange={(e) => onChangeAfdelingId(e.target.value ? Number(e.target.value) : null)}
          aria-label="Filter Afdeling"
          className="w-full min-w-0 bg-[#131D31] border border-[#23334D] focus:border-emerald-400 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none disabled:opacity-60"
        >
          <option value="">Semua Afdeling</option>
          {afdelingOptions.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nama_afdeling}
            </option>
          ))}
        </select>

        {onChangeLayerId && filteredLayers ? (
          <select
            value={layerId || ''}
            onChange={(e) => onChangeLayerId(e.target.value ? Number(e.target.value) : null)}
            aria-label="Filter Layer Peta"
            className="w-full min-w-0 bg-[#131D31] border border-[#23334D] focus:border-emerald-400 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none"
          >
            {filteredLayers.length === 0 ? (
              <option value="">Tidak ada layer</option>
            ) : (
              filteredLayers.map((l, idx) => {
                const k = allKebunList.find((item) => item.id === Number(l.kebun_id));
                const codeLabel = k?.kode_kebun || l.nama_layer || `Layer #${idx + 1}`;
                return (
                  <option key={l.id} value={l.id}>
                    {codeLabel} ({l.jumlah_fitur} blok)
                  </option>
                );
              })
            )}
          </select>
        ) : (
          <div className="hidden lg:block 2xl:hidden" />
        )}

        <div className="flex items-center gap-1.5 min-w-0">
          <input
            type="month"
            value={periodeBulan}
            onChange={(e) => onChangePeriodeBulan(e.target.value)}
            aria-label="Periode Bulan"
            className="flex-1 min-w-0 bg-[#131D31] border border-[#23334D] focus:border-emerald-400 rounded-xl px-2 py-1.5 text-xs text-white font-mono focus:outline-none"
          />
          {hasActiveFilter && !isLockedScope && (
            <button
              type="button"
              onClick={onReset}
              className="px-2 py-1.5 rounded-xl bg-[#131D31] hover:bg-[#1E2942] border border-[#23334D] text-[11px] font-semibold text-slate-300 cursor-pointer shrink-0"
              title="Reset semua filter"
            >
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={onOpenMap}
            className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-bold text-emerald-300 cursor-pointer shrink-0"
            title="Arahkan ke peta"
          >
            Peta
          </button>
        </div>
      </div>
    </div>
  );
}
