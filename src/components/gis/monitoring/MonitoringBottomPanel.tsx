'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  IconChevronDown,
  IconChevronUp,
  IconTable,
  IconSearch,
  IconDownload,
  IconClose,
} from '../GisIcons';
import type { LayerPeta, MonitoringStats } from '@/types/gis';
import { ShapefileInsightPanel } from './ShapefileInsightPanel';

interface AttributeRecord extends Record<string, unknown> {
  id: number;
  layer_id: number;
  _bbox?: [number, number, number, number] | null;
  _luas_geodesik_ha?: number;
}

interface KebunItem {
  id: number;
  kode_kebun: string;
  nama_kebun: string;
  wilayah: string | null;
}

interface AfdelingItem {
  id: number;
  kebun_id: number;
  kode_afdeling: string;
  nama_afdeling: string;
}

interface BlokItem {
  id: number;
  afdeling_id: number;
  kode_blok: string;
  nama_blok: string;
}

interface MonitoringBottomPanelProps {
  isOpen?: boolean;
  onToggle?: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  embedded?: boolean;
  layers: LayerPeta[];
  selectedLayerId: number | null;
  onSelectLayer?: (id: number) => void;
  selectedFeatureId: number | null;
  onSelectFeature: (id: number | null) => void;
  onZoomToFeature?: (bbox: [number, number, number, number]) => void;
  selectedKebunId?: number | null;
  selectedAfdelingId?: number | null;
  kebunList?: KebunItem[];
  afdelingList?: AfdelingItem[];
  blokList?: BlokItem[];
  stats?: MonitoringStats | null;
  periodYear?: string;
  periodMonth?: string;
  onFeatureDeleted?: (featureId: number, layerId: number) => void;
  dataRevision?: number;
  onOpenMonitoring?: () => void;
}

export function MonitoringBottomPanel({
  isOpen = true,
  onToggle,
  isMobileOpen = false,
  onCloseMobile,
  embedded = false,
  layers,
  selectedLayerId,
  selectedFeatureId,
  onSelectFeature,
  onZoomToFeature,
  selectedKebunId = null,
  selectedAfdelingId = null,
  kebunList = [],
  afdelingList = [],
  stats = null,
  onFeatureDeleted,
  dataRevision,
  onOpenMonitoring,
}: MonitoringBottomPanelProps) {
  const [panelView, setPanelView] = useState<'chart' | 'table'>('chart');
  const [columns, setColumns] = useState<string[]>([]);
  const [records, setRecords] = useState<AttributeRecord[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const page = 1;
  const pageSize = 50;
  const [loading, setLoading] = useState(false);

  // Ambil record fitur yang sedang dipilih
  const selectedRecord = records.find((r) => r.id === selectedFeatureId);

  // Fetch atribut saat layer dipilih
  useEffect(() => {
    let ignore = false;
    async function loadAttributes() {
      if (!selectedLayerId) {
        if (!ignore) {
          setRecords([]);
          setColumns([]);
          setTotalRecords(0);
        }
        return;
      }

      setLoading(true);
      try {
        const offset = (page - 1) * pageSize;
        const params = new URLSearchParams({
          layer_id: String(selectedLayerId),
          limit: String(pageSize),
          offset: String(offset),
        });
        if (searchQuery.trim()) {
          params.set('search', searchQuery.trim());
        }

        const res = await fetch(`/api/gis/features?${params.toString()}`);
        if (res.ok && !ignore) {
          const json = await res.json();
          setColumns(json.columns || []);
          setRecords(json.data || []);
          setTotalRecords(Number(json.total || 0));
        }
      } catch (err) {
        console.error('Fetch attributes error:', err);
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    loadAttributes();
    return () => {
      ignore = true;
    };
  }, [selectedLayerId, page, pageSize, searchQuery, dataRevision]);

  // 1. Identifikasi Entitas / Wilayah yang Aktif (1 Blok vs 1 Afdeling vs Semua Wilayah)
  const activeScope = useMemo(() => {
    // A. Jika ada 1 fitur / poligon blok lahan yang diklik di peta
    if (selectedFeatureId && selectedRecord) {
      const nameVal =
        selectedRecord.Name ||
        selectedRecord.nama_blok ||
        selectedRecord.KODE_BLOK ||
        selectedRecord.kode_blok ||
        `Blok #${selectedFeatureId}`;

      const luasRaw =
        selectedRecord._luas_geodesik_ha ||
        selectedRecord.luas ||
        selectedRecord['Luas (Ha)'] ||
        1.5;
      const luasHa = Number(Number(luasRaw).toFixed(2));

      return {
        type: 'blok' as const,
        title: `Blok: ${String(nameVal)}`,
        subtitle: `1 Blok Spesifik (${luasHa} Ha)`,
        luasHa,
        label: String(nameVal),
      };
    }

    // B. Jika ada 1 Afdeling yang dipilih di filter
    if (selectedAfdelingId) {
      const afd = afdelingList.find((a) => a.id === selectedAfdelingId);
      const afdName = afd ? afd.nama_afdeling : `Afdeling #${selectedAfdelingId}`;
      const luasHa = stats?.total_luas_ha ? Math.round((stats.total_luas_ha / 2) * 10) / 10 : 8.0;

      return {
        type: 'afdeling' as const,
        title: `Afdeling: ${afdName}`,
        subtitle: `Wilayah 1 Afdeling (${luasHa} Ha)`,
        luasHa,
        label: afdName,
      };
    }

    // C. Jika ada 1 Kebun yang dipilih
    if (selectedKebunId) {
      const kbn = kebunList.find((k) => k.id === selectedKebunId);
      const kbnName = kbn ? kbn.nama_kebun : `Kebun #${selectedKebunId}`;
      const luasHa = stats?.total_luas_ha || 14.14;

      return {
        type: 'kebun' as const,
        title: `Kebun: ${kbnName}`,
        subtitle: `Total Akumulasi Seluruh Afdeling Kebun (${luasHa} Ha)`,
        luasHa,
        label: kbnName,
      };
    }

    // D. Default: Total Akumulasi Seluruh Wilayah & Afdeling
    const totalLuas = stats?.total_luas_ha || 4352.7;
    return {
      type: 'all' as const,
      title: 'Semua Afdeling & Wilayah',
      subtitle: `Total Akumulasi Seluruh Wilayah Perkebunan (${totalLuas} Ha)`,
      luasHa: totalLuas,
      label: 'Total Wilayah',
    };
  }, [selectedFeatureId, selectedRecord, selectedAfdelingId, selectedKebunId, afdelingList, kebunList, stats]);

  // Ekspor CSV Atribut
  const exportCsv = () => {
    if (records.length === 0) return;
    const cleanCols = columns.filter((c) => !c.startsWith('_'));
    const headerRow = cleanCols.join(',');
    const rows = records.map((r) =>
      cleanCols
        .map((c) => {
          const val = r[c] ?? '';
          const str = String(val).replace(/"/g, '""');
          return `"${str}"`;
        })
        .join(',')
    );
    const csvContent = [headerRow, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `atribut_layer_${selectedLayerId || 'data'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // State tertutup (Collapsible Bar di bawah layar, hanya desktop karena mobile pakai bottom nav)
  if (!isOpen && !isMobileOpen) {
    return (
      <div className="hidden lg:flex h-9 bg-[#0D1322] border-t border-[#1E2942] items-center justify-between px-4 select-none shrink-0 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onToggle}
            className="flex items-center gap-1.5 text-xs font-bold text-white hover:text-[#00D2FF] transition-colors cursor-pointer truncate"
          >
            <IconChevronUp className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">Analisis Atribut Shapefile ({activeScope.label})</span>
          </button>
          <span className="text-xs text-[#8B9BB4] hidden sm:inline tabular-nums shrink-0">
            Luas Ukur GIS: <strong className="text-emerald-400">{activeScope.luasHa} Ha</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={onToggle}
          className="p-1 rounded text-[#8B9BB4] hover:text-white hover:bg-[#19233A] transition-colors cursor-pointer"
          title="Buka Panel Visualisasi"
          aria-label="Buka Panel Visualisasi"
        >
          <IconChevronUp className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <>
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-[1140] bg-black/55 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {!isOpen && (
        <div className="hidden lg:flex h-9 bg-[#0D1322] border-t border-[#1E2942] items-center justify-between px-4 select-none shrink-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onToggle}
              className="flex items-center gap-1.5 text-xs font-bold text-white hover:text-[#00D2FF] transition-colors cursor-pointer truncate"
            >
              <IconChevronUp className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">Analisis Atribut Shapefile ({activeScope.label})</span>
            </button>
            <span className="text-xs text-[#8B9BB4] hidden sm:inline tabular-nums shrink-0">
              Luas Ukur GIS: <strong className="text-emerald-400">{activeScope.luasHa} Ha</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={onToggle}
            className="p-1 rounded text-[#8B9BB4] hover:text-white hover:bg-[#19233A] transition-colors cursor-pointer"
            title="Buka Panel Visualisasi"
            aria-label="Buka Panel Visualisasi"
          >
            <IconChevronUp className="w-4 h-4" />
          </button>
        </div>
      )}

      <div
        className={
          embedded
            ? 'flex h-[500px] w-full rounded-2xl border border-[#1E2942] bg-[#0D1322] flex-col select-none shadow-2xl overflow-hidden text-slate-100'
            : `${
                isMobileOpen
                  ? 'fixed inset-x-0 bottom-[56px] z-[1150] flex h-[64dvh] max-h-[540px] rounded-t-2xl border-t border-[#1E2942]'
                  : 'hidden'
              } ${
                isOpen
                  ? 'lg:static lg:inset-auto lg:bottom-auto lg:z-20 lg:flex lg:h-64 xl:h-72 lg:max-h-none lg:rounded-none lg:border-[#1E2942]'
                  : 'lg:hidden'
              } bg-[#0D1322] border-t flex-col select-none shrink-0 shadow-2xl overflow-hidden text-slate-100`
        }
      >
        {!embedded && (
          <div className="flex justify-center pt-1.5 pb-0.5 lg:hidden shrink-0">
            <span className="w-10 h-1 rounded-full bg-[#283858]" aria-hidden="true" />
          </div>
        )}

        <div className="min-h-12 px-4 py-2 bg-[#12192B] border-b border-[#1E2942] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.6)] shrink-0" />
              <h4 className="text-sm font-bold text-white tracking-tight truncate">
                <span className="hidden sm:inline">Analisis Atribut Kebun: </span>
                {(() => {
                  const activeL = layers.find((l) => l.id === selectedLayerId);
                  const activeK = activeL
                    ? kebunList.find((k) => Number(k.id) === Number(activeL.kebun_id))
                    : null;
                  return activeK?.kode_kebun || activeL?.nama_kebun || 'Semua Kebun Aktif';
                })()}
              </h4>
            </div>

            <div className="hidden md:flex items-center gap-1.5 bg-[#0A101D] border border-[#1E2942] px-3 py-1 rounded-full text-xs shrink-0">
              <span className="font-semibold text-[#00D2FF] truncate max-w-[200px]">
                {activeScope.title}
              </span>
              {selectedFeatureId && (
                <button
                  type="button"
                  onClick={() => onSelectFeature(null)}
                  className="ml-1 text-xs text-emerald-400 hover:underline cursor-pointer"
                  title="Batalkan pilihan blok & tampilkan semua afdeling"
                >
                  (Reset ke Semua)
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="inline-flex rounded-xl bg-[#0A101D] border border-[#1E2942] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPanelView('chart')}
                className={`min-h-8 lg:min-h-0 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  panelView === 'chart'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-[#8B9BB4] hover:text-white'
                }`}
              >
                <span className="sm:hidden">Grafik</span>
                <span className="hidden sm:inline">Visualisasi Grafik</span>
              </button>
              <button
                type="button"
                onClick={() => setPanelView('table')}
                className={`min-h-8 lg:min-h-0 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  panelView === 'table'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-[#8B9BB4] hover:text-white'
                }`}
              >
                <IconTable className="w-3.5 h-3.5 shrink-0" />
                <span className="sm:hidden">Tabel</span>
                <span className="hidden sm:inline">Tabel Atribut</span>
              </button>
            </div>

            {!embedded && onToggle && (
              <button
                type="button"
                onClick={onToggle}
                className="hidden lg:inline-flex p-1.5 rounded-lg text-[#8B9BB4] hover:text-white hover:bg-[#19233A] transition-colors cursor-pointer"
                title="Kecilkan Panel Bawah"
                aria-label="Kecilkan Panel Bawah"
              >
                <IconChevronDown className="w-4 h-4" />
              </button>
            )}
            {!embedded && onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="lg:hidden min-w-9 min-h-9 flex items-center justify-center rounded-lg text-[#8B9BB4] hover:text-white hover:bg-[#19233A] transition-colors cursor-pointer"
                title="Tutup Panel Analisis"
                aria-label="Tutup Panel Analisis"
              >
                <IconClose className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

      {/* 2. BODY CONTENT: ANALISIS ATRIBUT SHAPEFILE (Luas, Status Lahan, Varietas & MT) */}
      {panelView === 'chart' ? (
        <ShapefileInsightPanel
          layers={layers}
          selectedLayerId={selectedLayerId}
          selectedFeatureId={selectedFeatureId}
          onSelectFeature={onSelectFeature}
          onZoomToFeature={onZoomToFeature}
          selectedAfdelingId={selectedAfdelingId}
          afdelingList={afdelingList}
          dataRevision={dataRevision}
          onOpenMonitoring={onOpenMonitoring}
        />
      ) : (
        /* 4. TAMPILAN TABEL ATRIBUT (Bila Pengguna Memilih Tab Tabel) */
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#0D1322]">
          <div className="min-h-11 px-4 py-2 bg-[#0F172A] border-b border-[#1E2942] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-bold text-white truncate max-w-[240px] sm:max-w-none">
                Kode Kebun:{' '}
                {(() => {
                  const activeL = layers.find((l) => l.id === selectedLayerId);
                  const activeK = activeL
                    ? kebunList.find((k) => Number(k.id) === Number(activeL.kebun_id))
                    : null;
                  return activeK?.kode_kebun || activeL?.nama_kebun || 'Pilih Kebun';
                })()}
              </span>
              <span className="text-xs text-[#8B9BB4] tabular-nums shrink-0">
                ({totalRecords} baris)
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative w-40 sm:w-48">
                <IconSearch className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Cari atribut..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full min-h-8 bg-[#12192B] border border-[#23334D] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#00D2FF]"
                />
              </div>

              <button
                type="button"
                onClick={exportCsv}
                disabled={records.length === 0}
                className="min-h-8 px-3 py-1.5 rounded-lg text-xs font-bold border bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <IconDownload className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>

              {selectedFeatureId && onFeatureDeleted && (
                <button
                  type="button"
                  onClick={async () => {
                    const name =
                      selectedRecord?.Name ||
                      selectedRecord?.nama_blok ||
                      `Fitur #${selectedFeatureId}`;
                    if (
                      !window.confirm(
                        `Yakin ingin menghapus lahan "${name}" ini dari database?`
                      )
                    )
                      return;
                    try {
                      const res = await fetch(`/api/gis/features?id=${selectedFeatureId}`, {
                        method: 'DELETE',
                      });
                      if (res.ok) {
                        setRecords((prev) => prev.filter((r) => r.id !== selectedFeatureId));
                        setTotalRecords((prev) => Math.max(0, prev - 1));
                        onSelectFeature(null);
                        if (selectedLayerId && onFeatureDeleted) {
                          onFeatureDeleted(selectedFeatureId, selectedLayerId);
                        }
                      } else {
                        const err = await res.json().catch(() => null);
                        setActionFeedback(err?.message || 'Gagal menghapus lahan.');
                      }
                    } catch (err) {
                      console.error('Delete error:', err);
                      setActionFeedback('Gagal menghubungi server.');
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold border border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 transition-colors flex items-center gap-1 cursor-pointer"
                  title="Hapus baris lahan terpilih dari database"
                >
                  <svg
                    className="w-3.5 h-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
                    />
                  </svg>
                  <span>Hapus Lahan</span>
                </button>
              )}
            </div>
          </div>

          {actionFeedback && (
            <div
              role="alert"
              className="px-4 py-2.5 bg-rose-500/15 border-b border-rose-500/30 text-xs text-rose-200 flex items-center justify-between"
            >
              <span>{actionFeedback}</span>
              <button
                type="button"
                onClick={() => setActionFeedback(null)}
                className="text-rose-300 hover:text-white p-0.5 cursor-pointer"
                aria-label="Tutup pesan"
              >
                ✕
              </button>
            </div>
          )}

          <div className="flex-1 overflow-auto bg-[#0D1322] custom-scrollbar">
            {records.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#8B9BB4] italic">
                {loading ? 'Memuat data atribut...' : 'Tidak ada data atribut pada layer ini.'}
              </div>
            ) : (
              <table className="w-full text-left text-xs border-collapse font-sans">
                <thead className="bg-[#12192B] sticky top-0 z-10 text-slate-300 font-bold border-b border-[#1E2942] text-xs uppercase tracking-wider">
                  <tr>
                    <th className="py-2.5 px-3 w-10">#</th>
                    {columns
                      .filter((c) => !c.startsWith('_'))
                      .map((col) => (
                        <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2942] text-xs tabular-nums">
                  {records.map((r, idx) => {
                    const isSelected = r.id === selectedFeatureId;
                    return (
                      <tr
                        key={r.id}
                        onClick={() => {
                          onSelectFeature(r.id);
                          if (r._bbox && onZoomToFeature) {
                            onZoomToFeature(r._bbox);
                          }
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-emerald-500/20 text-emerald-300 font-bold'
                            : idx % 2 === 0
                            ? 'bg-[#0D1322] hover:bg-[#19233A]'
                            : 'bg-[#101829] hover:bg-[#19233A]'
                        }`}
                      >
                        <td className="py-2.5 px-3 text-slate-400">{idx + 1}</td>
                        {columns
                          .filter((c) => !c.startsWith('_'))
                          .map((col) => (
                            <td key={col} className="py-2.5 px-3 whitespace-nowrap text-slate-100">
                              {String(r[col] ?? '-')}
                            </td>
                          ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
    </>
  );
}
