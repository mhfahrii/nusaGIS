'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { IconChevronRight, IconClose } from '../GisIcons';
import type { MonitoringStats } from '@/types/gis';
import type { MapBlokFeature } from './MonitoringMap';
import { RISK_TIER_META, type BlockRiskDiagnosis, type RiskTier } from '@/lib/gis/rcaEngine';
import type { CatatanAktivitasBlok, LaporanKendalaLapangan } from '@/types/perkebunan';
import {
  MonitoringSpecializedSidebars,
  type MonitoringContextMode,
} from './MonitoringSpecializedSidebars';

export type { MonitoringContextMode };

interface MonitoringRightPanelProps {
  isOpen: boolean;
  onToggle: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  stats: MonitoringStats | null;
  periodMonth: string;
  periodYear: string;
  activeKebunName?: string;
  activeAfdelingName?: string;
  activeBlokName?: string;
  selectedBlokFeature?: MapBlokFeature | null;
  onClearSelectedBlok?: () => void;
  onFeatureUpdated?: () => void;
  onFeatureDeleted?: (featureId: number, layerId: number) => void;
  isAdmin?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  activeDiagnosis?: BlockRiskDiagnosis | null;
  activeMapLayer?: 'produktivitas' | 'kesehatan';
  onChangeActiveMapLayer?: (layer: 'produktivitas' | 'kesehatan') => void;
  selectedRiskFilter?: RiskTier | 'all';
  onChangeSelectedRiskFilter?: (tier: RiskTier | 'all') => void;
  mapBlokFeatures?: MapBlokFeature[];
  onSelectBlockFromSidebar?: (
    featureId: number,
    layerId: number,
    layerType: 'produktivitas' | 'kesehatan'
  ) => void;
  riskSummary?: Record<RiskTier, number>;
  onOpenAnalisa?: () => void;
  monitoringMode?: MonitoringContextMode;
  catatanList?: CatatanAktivitasBlok[];
  kendalaList?: LaporanKendalaLapangan[];
}

const fmt = (val: number | undefined | null, digits = 2) =>
  Number(val || 0).toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

export function MonitoringRightPanel({
  isOpen,
  onToggle,
  isMobileOpen = false,
  onCloseMobile,
  stats,
  periodMonth,
  periodYear,
  activeKebunName,
  activeBlokName,
  selectedBlokFeature = null,
  activeMapLayer = 'produktivitas',
  onChangeActiveMapLayer,
  selectedRiskFilter = 'all',
  onChangeSelectedRiskFilter,
  mapBlokFeatures = [],
  onSelectBlockFromSidebar,
  monitoringMode = 'overview',
  catatanList = [],
  kendalaList = [],
}: MonitoringRightPanelProps) {
  const [liveDateLabel, setLiveDateLabel] = useState('');

  useEffect(() => {
    const updateDate = () => {
      const formatted = new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      setLiveDateLabel((prev) => (prev === formatted ? prev : formatted));
    };
    const initTimer = setTimeout(updateDate, 0);
    const interval = setInterval(updateDate, 60_000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, []);

  const luasUkurHa = stats?.total_luas_ha ?? 0;
  const luasBakuHa = stats?.total_luas_baku_ha;
  const totalBlok = stats?.total_fitur || stats?.total_blok || 0;
  const isSingleBoundary = Boolean(stats?.is_single_boundary);

  const selisihHa = stats?.selisih_luas_ha;
  const selisihPct = stats?.selisih_luas_pct;
  const auditStatus = stats?.audit_status;

  const cp = stats?.commodity_profile;
  const estPanenTon = stats?.estimasi_panen_ton ?? 0;
  const estOlahanTon = stats?.estimasi_olahan_ton;
  const afdBreakdown = stats?.afdeling_breakdown || [];

  const auditColor = useMemo(() => {
    if (selisihPct !== undefined && Math.abs(selisihPct) < 1) return '#94A3B8';
    if (auditStatus === 'sesuai') return '#10B981';
    if (auditStatus === 'lebih') return '#38BDF8';
    return '#F59E0B';
  }, [auditStatus, selisihPct]);

  const auditLabel = useMemo(() => {
    if (selisihPct !== undefined && Math.abs(selisihPct) < 1) return 'Selisih kecil: masih dalam batas wajar';
    if (auditStatus === 'sesuai') return 'Sesuai dokumen';
    if (auditStatus === 'lebih') return 'Luas fisik lebih besar';
    return 'Luas fisik lebih kecil';
  }, [auditStatus, selisihPct]);

  // Simpan query beserta scope aktif agar otomatis kosong saat layer/tier berganti tanpa useEffect
  const searchScope = `${activeMapLayer}:${selectedRiskFilter}`;
  const [searchState, setSearchState] = useState<{ scope: string; query: string }>({
    scope: searchScope,
    query: '',
  });
  const blockSearchQuery = searchState.scope === searchScope ? searchState.query : '';

  const { prodByTier, healthByTier, totalNonOuterBloks } = useMemo(() => {
    const prod: Record<RiskTier, MapBlokFeature[]> = { normal: [], moderate: [], high: [], critical: [] };
    const health: Record<RiskTier, MapBlokFeature[]> = { normal: [], moderate: [], high: [], critical: [] };
    let total = 0;

    for (const f of mapBlokFeatures) {
      if (f.isOuterBoundary || !f.diagnosis) continue;
      total += 1;
      prod[f.diagnosis.productivityDiagnosis.tier]?.push(f);
      health[f.diagnosis.healthDiagnosis.tier]?.push(f);
    }

    const sortByName = (a: MapBlokFeature, b: MapBlokFeature) =>
      a.name.localeCompare(b.name, 'id', { numeric: true });
    (['normal', 'high', 'critical'] as RiskTier[]).forEach((t) => {
      prod[t].sort(sortByName);
      health[t].sort(sortByName);
    });

    return { prodByTier: prod, healthByTier: health, totalNonOuterBloks: total };
  }, [mapBlokFeatures]);

  const [openSections, setOpenSections] = useState({
    ringkasan: true,
    produktivitas: true,
    kesehatan: true,
    luas: true,
    produksi: true,
    afdeling: false,
  });

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((s) => ({ ...s, [key]: !s[key] }));
  };

  return (
    <>
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-1190 bg-black/60 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {!isOpen && (
        <div className="hidden lg:flex w-11 bg-(--map-chrome) border-l border-(--map-chrome-border) flex-col items-center py-3 select-none shrink-0 z-20">
          <button
            type="button"
            onClick={onToggle}
            className="min-w-9 min-h-9 px-1.5 flex items-center justify-center rounded-lg bg-(--map-chrome-elevated) border border-(--map-chrome-border) hover:border-emerald-500/40 text-(--map-text-muted) hover:text-emerald-400 transition-colors cursor-pointer nusa-focus"
            title="Buka Panel Ringkasan Kebun"
            aria-label="Buka Panel Ringkasan Kebun"
          >
            <span className="text-[11px] font-semibold text-emerald-400">Info</span>
          </button>
        </div>
      )}

      <aside
        className={`${
          isMobileOpen
            ? 'fixed inset-y-0 right-0 z-1200 flex w-[90vw] max-w-[378px] shadow-2xl'
            : 'hidden'
        } ${
          isOpen ? 'lg:static lg:z-20 lg:flex lg:w-[268px] xl:w-[302px] lg:shadow-none' : 'lg:hidden'
        } nusa-dark-glass-panel border-l border-slate-400/20 flex-col select-none shrink-0 h-full overflow-hidden text-slate-100`}
      >
        <div className="min-h-11 px-3 py-2 border-b border-white/10 flex items-center justify-between shrink-0 bg-white/[0.03]">
          <div>
            <div className="text-sm font-bold text-slate-100 leading-tight">
              {monitoringMode === 'produksi'
                ? 'Ringkasan Produksi'
                : monitoringMode === 'kesehatan'
                ? 'Ringkasan Kesehatan'
                : monitoringMode === 'pupuk'
                ? 'Ringkasan Pemupukan'
                : monitoringMode === 'pemeliharaan'
                ? 'Ringkasan Pemeliharaan'
                : liveDateLabel || `${periodMonth} ${periodYear}`}
            </div>
            <div className="text-[11px] text-slate-400">
              {monitoringMode === 'produksi'
                ? 'Capaian, yield & prioritas RCA'
                : monitoringMode === 'kesehatan'
                ? 'Status sehat/sakit, hama & pemulihan'
                : monitoringMode === 'pupuk'
                ? 'Status hara N-P-K & realisasi dosis'
                : monitoringMode === 'pemeliharaan'
                ? 'Rotasi rawat & keterlambatan blok'
                : 'Ringkasan kebun & produksi'}
            </div>
          </div>

          <button
            type="button"
            onClick={onToggle}
            className="hidden lg:inline-flex p-1 rounded text-(--map-text-muted) hover:text-(--map-text) hover:bg-(--map-chrome-elevated) transition-colors cursor-pointer"
            title="Sembunyikan Panel Informasi"
            aria-label="Sembunyikan Panel Informasi"
          >
            <IconChevronRight className="w-3.5 h-3.5" />
          </button>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden min-w-10 min-h-10 flex items-center justify-center rounded-lg text-(--map-text-muted) hover:text-(--map-text) hover:bg-(--map-chrome-elevated) transition-colors cursor-pointer"
              title="Tutup Panel Informasi"
              aria-label="Tutup Panel Informasi"
            >
              <IconClose className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar text-sm">
          {monitoringMode !== 'overview' ? (
            <MonitoringSpecializedSidebars
              mode={monitoringMode}
              mapBlokFeatures={mapBlokFeatures}
              selectedBlokFeature={selectedBlokFeature}
              selectedRiskFilter={selectedRiskFilter}
              onChangeActiveMapLayer={onChangeActiveMapLayer}
              onChangeSelectedRiskFilter={onChangeSelectedRiskFilter}
              onSelectBlockFromSidebar={onSelectBlockFromSidebar}
              catatanList={catatanList}
              kendalaList={kendalaList}
            />
          ) : (
            <>
          <section className="rounded-xl border border-white/10 bg-white/[0.04] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('ringkasan')}
              className="w-full flex items-center justify-between px-4 py-3 text-left cursor-pointer hover:bg-white/[0.06] min-h-11"
              aria-expanded={openSections.ringkasan}
            >
              <span className="text-sm font-semibold text-slate-100">Ringkasan unit kebun</span>
              <span className="text-xs text-slate-400">{openSections.ringkasan ? '−' : '+'}</span>
            </button>
            {openSections.ringkasan && (
              <div className="px-4 pb-4 space-y-3 border-t border-white/10">
                <div className="grid grid-cols-2 gap-3 pt-3">
                  <div>
                    <p className="text-xs text-slate-400">Kebun</p>
                    <p className="text-lg font-semibold text-slate-100 tabular-nums mt-0.5 truncate">
                      {activeKebunName || stats?.total_kebun || '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">Total blok</p>
                    <p className="text-lg font-semibold text-slate-100 tabular-nums mt-0.5">
                      {totalBlok} <span className="text-xs font-normal text-slate-400">petak</span>
                    </p>
                  </div>
                </div>
                {activeBlokName && (
                  <p className="flex justify-between gap-2 text-sm">
                    <span className="text-slate-400">Blok aktif</span>
                    <span className="font-medium text-emerald-400 truncate">{activeBlokName}</span>
                  </p>
                )}
              </div>
            )}
          </section>

          {totalNonOuterBloks > 0 &&
            (
              [
                {
                  key: 'produktivitas' as const,
                  title: 'Status produktivitas blok',
                  byTier: prodByTier,
                  labels: { normal: 'Aman', high: 'Rawan', critical: 'Kritis' } as Record<RiskTier, string>,
                },
                {
                  key: 'kesehatan' as const,
                  title: 'Status kesehatan blok',
                  byTier: healthByTier,
                  labels: { normal: 'Sehat', high: 'Rawan', critical: 'Sakit' } as Record<RiskTier, string>,
                },
              ] as const
            ).map((card) => {
              const isActiveLayer = activeMapLayer === card.key;
              const isSectionOpen = openSections[card.key];
              const activeTierList =
                isActiveLayer && selectedRiskFilter !== 'all'
                  ? card.byTier[selectedRiskFilter] || []
                  : [];
              const q = blockSearchQuery.trim().toLowerCase();
              const filteredBloks = q
                ? activeTierList.filter(
                    (b) =>
                      b.name.toLowerCase().includes(q) ||
                      (b.afdelingName || '').toLowerCase().includes(q)
                  )
                : activeTierList;

              return (
                <section
                  key={card.key}
                  className={`rounded-xl border transition-colors overflow-hidden ${
                    isActiveLayer
                      ? card.key === 'produktivitas'
                        ? 'border-emerald-500/40 bg-emerald-950/15'
                        : 'border-sky-500/40 bg-sky-950/15'
                      : 'border-white/10 bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center justify-between px-3.5 py-2.5 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (!isActiveLayer) {
                          onChangeActiveMapLayer?.(card.key);
                          onChangeSelectedRiskFilter?.('all');
                        }
                        if (!isSectionOpen) toggleSection(card.key);
                      }}
                      className="flex-1 flex items-center justify-between gap-2 text-left cursor-pointer group min-w-0"
                      title={`Aktifkan pewarnaan peta: ${card.title}`}
                    >
                      <span className="text-[13px] font-semibold text-slate-100 group-hover:text-white truncate">
                        {card.title}
                      </span>
                      {isActiveLayer ? (
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                            card.key === 'produktivitas'
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                              : 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              card.key === 'produktivitas' ? 'bg-emerald-400' : 'bg-sky-400'
                            }`}
                          />
                          Peta Aktif
                        </span>
                      ) : (
                        <span className="shrink-0 text-[10px] text-slate-400 group-hover:text-slate-200 transition-colors">
                          Pilih
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSection(card.key)}
                      className="text-xs text-slate-400 hover:text-white px-1 py-0.5 cursor-pointer"
                      aria-expanded={isSectionOpen}
                      aria-label={`Buka/tutup ${card.title}`}
                    >
                      {isSectionOpen ? '−' : '+'}
                    </button>
                  </div>

                  {isSectionOpen && (
                    <div className="px-3 pb-3 border-t border-white/10 pt-2.5 space-y-2.5">
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['normal', 'high', 'critical'] as RiskTier[]).map((t) => {
                          const m = RISK_TIER_META[t];
                          const count = card.byTier[t]?.length || 0;
                          const isTileSelected = isActiveLayer && selectedRiskFilter === t;
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() => {
                                if (isTileSelected) {
                                  onChangeSelectedRiskFilter?.('all');
                                } else {
                                  if (!isActiveLayer) onChangeActiveMapLayer?.(card.key);
                                  onChangeSelectedRiskFilter?.(t);
                                }
                              }}
                              className={`px-2 py-2 rounded-lg border flex flex-col items-center justify-center gap-0.5 text-center transition-all cursor-pointer ${
                                isTileSelected
                                  ? 'bg-white/[0.11] border-white/35'
                                  : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.08] hover:border-white/20'
                              }`}
                              style={
                                isTileSelected
                                  ? { boxShadow: `0 0 0 1px ${m.color}80` }
                                  : undefined
                              }
                              title={`Lihat ${count} blok ${card.labels[t]} & Auto-Zoom di peta`}
                              aria-pressed={isTileSelected}
                            >
                              <span className="flex items-center gap-1 text-[11px] text-slate-300 font-medium">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: m.color }}
                                  aria-hidden
                                />
                                {card.labels[t]}
                              </span>
                              <span className="text-[15px] font-bold tabular-nums text-slate-100 leading-tight">
                                {count}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <AnimatePresence initial={false}>
                        {isActiveLayer && selectedRiskFilter !== 'all' && (
                          <motion.div
                            key={`${card.key}-${selectedRiskFilter}`}
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className="overflow-hidden"
                          >
                            <div className="rounded-lg bg-slate-950/55 border border-white/10 p-2 space-y-1.5">
                              <div className="flex items-center justify-between gap-2 px-1">
                                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{
                                      backgroundColor: RISK_TIER_META[selectedRiskFilter].color,
                                    }}
                                  />
                                  Blok {card.labels[selectedRiskFilter]} ({activeTierList.length})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onChangeSelectedRiskFilter?.('all')}
                                  className="text-[10px] text-slate-400 hover:text-white px-1 py-0.5 rounded cursor-pointer"
                                  title="Tutup daftar & tampilkan semua blok"
                                >
                                  Tutup
                                </button>
                              </div>

                              {activeTierList.length > 6 && (
                                <input
                                  type="text"
                                  value={blockSearchQuery}
                                  onChange={(e) =>
                                    setSearchState({ scope: searchScope, query: e.target.value })
                                  }
                                  placeholder="Cari nama blok..."
                                  className="w-full px-2.5 py-1 rounded-md bg-slate-900/90 border border-white/10 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50"
                                />
                              )}

                              {filteredBloks.length === 0 ? (
                                <p className="text-[11px] text-slate-400 text-center py-2">
                                  {activeTierList.length === 0
                                    ? `Tidak ada blok berstatus ${card.labels[selectedRiskFilter]}.`
                                    : 'Blok tidak ditemukan.'}
                                </p>
                              ) : (
                                <div className="max-h-40 overflow-y-auto custom-scrollbar divide-y divide-white/5">
                                  {filteredBloks.map((blok) => {
                                    const isCurrent =
                                      selectedBlokFeature?.featureId === blok.featureId;
                                    return (
                                      <button
                                        key={`${blok.layerId}-${blok.featureId}`}
                                        type="button"
                                        onClick={() =>
                                          onSelectBlockFromSidebar?.(
                                            blok.featureId,
                                            blok.layerId,
                                            card.key
                                          )
                                        }
                                        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-left text-[11px] rounded transition-colors cursor-pointer ${
                                          isCurrent
                                            ? 'bg-emerald-500/20 text-emerald-200 font-semibold'
                                            : 'text-slate-200 hover:bg-white/[0.07]'
                                        }`}
                                      >
                                        <span className="truncate">{blok.name}</span>
                                        <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                                          {blok.luasHa > 0 ? `${fmt(blok.luasHa, 1)} ha` : '→'}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </section>
              );
            })}

          <section className="rounded-xl border border-white/10 bg-white/[0.04] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleSection('luas')}
              className="w-full px-4 py-3 text-left min-h-11 hover:bg-white/[0.06] cursor-pointer flex justify-between items-center"
              aria-expanded={openSections.luas}
            >
              <span className="text-sm font-semibold text-slate-100">
                {isSingleBoundary ? 'Luas konsesi kebun' : 'Luas wilayah kelola'}
              </span>
              <span className="text-xs text-slate-400">{openSections.luas ? '−' : '+'}</span>
            </button>
            {openSections.luas && (
              <div className="px-4 pb-4 space-y-3 border-t border-white/10 pt-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-slate-400">Luas ukur peta</p>
                    <p className="text-2xl font-semibold text-(--map-text) tabular-nums leading-none mt-1">
                      {fmt(luasUkurHa)}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">hektar</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">
                      {luasBakuHa ? 'Luas baku' : isSingleBoundary ? 'Areal efektif' : 'Jumlah blok'}
                    </p>
                    <p className="text-2xl font-semibold text-(--map-text) tabular-nums leading-none mt-1">
                      {luasBakuHa
                        ? fmt(luasBakuHa)
                        : isSingleBoundary
                        ? fmt(stats?.potensi_tanam_efektif_ha)
                        : totalBlok}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {luasBakuHa ? 'dari dokumen' : isSingleBoundary ? 'potensi tanam' : 'petak terdata'}
                    </p>
                  </div>
                </div>

                {selisihHa !== undefined && selisihPct !== undefined && (
                  <div
                    className="p-3 rounded-lg border flex items-center justify-between gap-3 text-sm"
                    style={{
                      background: `${auditColor}14`,
                      borderColor: `${auditColor}50`,
                    }}
                  >
                    <div>
                      <p className="text-slate-200 font-medium">Selisih luas</p>
                      <p className="text-xs mt-0.5" style={{ color: auditColor }}>
                        {auditLabel}
                      </p>
                    </div>
                    <div className="text-right tabular-nums font-semibold" style={{ color: auditColor }}>
                      <p>
                        {selisihHa >= 0 ? '+' : ''}
                        {fmt(selisihHa)} ha
                      </p>
                      <p className="text-xs font-medium">
                        ({selisihPct >= 0 ? '+' : ''}
                        {fmt(selisihPct, 1)}%)
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {estPanenTon > 0 && cp && (
            <div className="p-3.5 bg-emerald-950/40 border border-emerald-500/35 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-emerald-200 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-status-success" />
                  <span>Estimasi Produksi</span>
                </span>
                <span className="text-xs font-mono font-semibold text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded border border-emerald-500/30">
                  {cp.yieldPerHa} Ton/Ha
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-emerald-500/20">
                <div>
                  <div className="text-xs text-slate-300 font-medium">Est. Hasil Panen</div>
                  <div className="text-xl font-black text-emerald-300 font-mono tracking-tight mt-1">
                    {fmt(estPanenTon, 1)}
                  </div>
                  <div className="text-xs font-semibold text-emerald-400 mt-0.5">{cp.yieldUnit}</div>
                </div>
                {estOlahanTon !== null && estOlahanTon !== undefined && cp.processedUnit && (
                  <div>
                    <div className="text-xs text-slate-300 font-medium">
                      {cp.processedLabel || 'Hasil Olahan'}
                    </div>
                    <div className="text-xl font-black text-sky-300 font-mono tracking-tight mt-1">
                      {fmt(estOlahanTon, 2)}
                    </div>
                    <div className="text-xs font-semibold text-sky-400 mt-0.5">{cp.processedUnit}</div>
                  </div>
                )}
              </div>
            </div>
          )}

          {afdBreakdown.length > 0 && !isSingleBoundary && (
            <div className="p-3.5 bg-white/[0.04] border border-white/10 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between text-sm font-bold text-slate-100">
                <span>Pembagian Afdeling</span>
                <span className="text-xs font-mono font-semibold text-emerald-400 bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-500/30">
                  {afdBreakdown.length} Afdeling
                </span>
              </div>

              <div className="h-2.5 w-full bg-white/10 rounded-full overflow-hidden flex border border-white/10">
                {afdBreakdown.map((a) => (
                  <div
                    key={a.name}
                    style={{
                      width: `${luasUkurHa > 0 ? (a.luas_ukur_ha / luasUkurHa) * 100 : 0}%`,
                      background: a.color,
                    }}
                  />
                ))}
              </div>

              <div className="space-y-2 pt-1 text-xs">
                {afdBreakdown.map((a) => (
                  <div key={a.name} className="flex items-center justify-between gap-2 py-0.5">
                    <span className="flex items-center gap-2 text-slate-200 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ background: a.color }} />
                      <span className="truncate font-semibold text-xs text-slate-100">{a.name}</span>
                      <span className="text-xs text-slate-400 shrink-0">({a.count} blok)</span>
                    </span>
                    <span className="font-mono font-bold text-emerald-300 text-xs tabular-nums shrink-0">
                      {fmt(a.luas_ukur_ha)} Ha
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
            </>
          )}
        </div>
      </aside>
    </>
  );
}
