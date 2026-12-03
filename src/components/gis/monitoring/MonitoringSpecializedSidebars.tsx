'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { MapBlokFeature } from './MonitoringMap';
import type { RiskTier } from '@/lib/gis/rcaEngine';
import type { CatatanAktivitasBlok, LaporanKendalaLapangan } from '@/types/perkebunan';

export type MonitoringContextMode = 'overview' | 'produksi' | 'kesehatan' | 'pupuk' | 'pemeliharaan';

interface SpecializedSidebarProps {
  mode: Exclude<MonitoringContextMode, 'overview'>;
  mapBlokFeatures: MapBlokFeature[];
  selectedBlokFeature?: MapBlokFeature | null;
  selectedRiskFilter: RiskTier | 'all';
  onChangeActiveMapLayer?: (layer: 'produktivitas' | 'kesehatan') => void;
  onChangeSelectedRiskFilter?: (tier: RiskTier | 'all') => void;
  onSelectBlockFromSidebar?: (
    featureId: number,
    layerId: number,
    layerType: 'produktivitas' | 'kesehatan'
  ) => void;
  catatanList?: CatatanAktivitasBlok[];
  kendalaList?: LaporanKendalaLapangan[];
}

const fmt = (val: number | undefined | null, digits = 1) =>
  Number(val || 0).toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

function ExpandableBlockList({
  title,
  dotColor,
  blocks,
  selectedFeatureId,
  layerType,
  onSelectBlock,
  onClose,
  metricLabel,
}: {
  title: string;
  dotColor: string;
  blocks: MapBlokFeature[];
  selectedFeatureId?: number | null;
  layerType: 'produktivitas' | 'kesehatan';
  onSelectBlock?: (featureId: number, layerId: number, layerType: 'produktivitas' | 'kesehatan') => void;
  onClose: () => void;
  metricLabel?: (b: MapBlokFeature) => string;
}) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return blocks;
    return blocks.filter(
      (b) => b.name.toLowerCase().includes(q) || (b.afdelingName || '').toLowerCase().includes(q)
    );
  }, [blocks, query]);

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.2 }}
      className="overflow-hidden"
    >
      <div className="mt-2 pt-2 border-t border-white/10 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: dotColor }} />
            {title} ({blocks.length})
          </span>
          <button
            type="button"
            onClick={onClose}
            className="text-[10px] text-slate-400 hover:text-white px-1 py-0.5 rounded cursor-pointer"
          >
            Tutup
          </button>
        </div>

        {blocks.length > 6 && (
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama blok..."
            className="w-full px-2.5 py-1 rounded-md bg-slate-900/90 border border-white/10 text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/50"
          />
        )}

        {filtered.length === 0 ? (
          <p className="text-[11px] text-slate-400 text-center py-2">Tidak ada blok pada kategori ini.</p>
        ) : (
          <div className="max-h-40 overflow-y-auto custom-scrollbar divide-y divide-white/5">
            {filtered.map((blok) => {
              const isCurrent = selectedFeatureId === blok.featureId;
              return (
                <button
                  key={`${blok.layerId}-${blok.featureId}`}
                  type="button"
                  onClick={() => onSelectBlock?.(blok.featureId, blok.layerId, layerType)}
                  className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-left text-[11px] rounded transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-emerald-500/20 text-emerald-200 font-semibold'
                      : 'text-slate-200 hover:bg-white/[0.07]'
                  }`}
                >
                  <span className="truncate">{blok.name}</span>
                  <span className="shrink-0 text-[10px] text-slate-400 tabular-nums">
                    {metricLabel ? metricLabel(blok) : blok.luasHa > 0 ? `${fmt(blok.luasHa, 1)} ha` : '→'}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </motion.div>
  );
}

export function MonitoringSpecializedSidebars({
  mode,
  mapBlokFeatures,
  selectedBlokFeature,
  selectedRiskFilter,
  onChangeActiveMapLayer,
  onChangeSelectedRiskFilter,
  onSelectBlockFromSidebar,
  catatanList = [],
  kendalaList = [],
}: SpecializedSidebarProps) {
  const [selectedHaraBucket, setSelectedHaraBucket] = useState<'optimal' | 'normal' | 'rendah' | 'kritis' | null>(null);
  const [selectedRotasiBucket, setSelectedRotasiBucket] = useState<'normal' | 'high' | 'critical' | null>(null);

  const nonOuterBloks = useMemo(
    () =>
      mapBlokFeatures
        .filter((f) => !f.isOuterBoundary && f.diagnosis)
        .sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true })),
    [mapBlokFeatures]
  );

  // 1. DATA PRODUKSI & RCA
  const prodData = useMemo(() => {
    const byTier: Record<RiskTier, MapBlokFeature[]> = { normal: [], moderate: [], high: [], critical: [] };
    let totalAktual = 0;
    let totalTarget = 0;
    let totalLuas = 0;

    for (const f of nonOuterBloks) {
      const d = f.diagnosis!;
      byTier[d.productivityDiagnosis.tier].push(f);
      totalAktual += d.produksiAktualTon;
      totalTarget += d.targetProduksiTon;
      totalLuas += d.luasHa;
    }

    const capaianPct = totalTarget > 0 ? Number(((totalAktual / totalTarget) * 100).toFixed(1)) : 0;
    const avgYield = totalLuas > 0 ? Number((totalAktual / totalLuas).toFixed(1)) : 0;

    const topDeclining = [...nonOuterBloks]
      .sort((a, b) => (a.diagnosis!.perubahanProduksiPct || 0) - (b.diagnosis!.perubahanProduksiPct || 0))
      .slice(0, 5);

    const panenLogs = catatanList.filter((c) => (c.kategori_aktivitas || '').toLowerCase() === 'panen');
    const panenKg = panenLogs.reduce((acc, i) => acc + (Number(i.volume_hasil) || 0), 0);
    const panenHk = panenLogs.reduce((acc, i) => acc + (Number(i.tenaga_kerja_hk) || 0), 0);
    const pekoVals = panenLogs.map((i) => Number(i.persen_peko)).filter((v) => Number.isFinite(v) && v > 0);
    const avgPeko = pekoVals.length > 0 ? (pekoVals.reduce((a, b) => a + b, 0) / pekoVals.length).toFixed(1) : null;

    return { byTier, totalAktual, totalTarget, capaianPct, avgYield, topDeclining, panenKg, panenHk, avgPeko };
  }, [nonOuterBloks, catatanList]);

  // 2. DATA KESEHATAN TANAMAN
  const healthData = useMemo(() => {
    const byTier: Record<RiskTier, MapBlokFeature[]> = { normal: [], moderate: [], high: [], critical: [] };
    let sumNdvi = 0;

    for (const f of nonOuterBloks) {
      const d = f.diagnosis!;
      byTier[d.healthDiagnosis.tier].push(f);
      sumNdvi += d.ndvi;
    }

    const avgNdvi = nonOuterBloks.length > 0 ? sumNdvi / nonOuterBloks.length : 0;
    const hamaLogs = catatanList.filter(
      (c) => (c.kategori_aktivitas || '').toLowerCase() === 'hama_penyakit' || (c.kondisi_tanaman && c.kondisi_tanaman !== 'sehat')
    );

    const rank = { critical: 0, high: 1, normal: 2 };
    const topPriority = [...nonOuterBloks]
      .filter((f) => f.diagnosis!.healthDiagnosis.tier !== 'normal')
      .sort((a, b) => rank[a.diagnosis!.healthDiagnosis.tier] - rank[b.diagnosis!.healthDiagnosis.tier])
      .slice(0, 5);

    return { byTier, avgNdvi, hamaCount: hamaLogs.length, kendalaCount: kendalaList.length, topPriority };
  }, [nonOuterBloks, catatanList, kendalaList]);

  // 3. DATA PEMUPUKAN & HARA
  const pupukData = useMemo(() => {
    const byHara: Record<'optimal' | 'normal' | 'rendah' | 'kritis', MapBlokFeature[]> = {
      optimal: [],
      normal: [],
      rendah: [],
      kritis: [],
    };
    for (const f of nonOuterBloks) {
      const h = f.diagnosis!.statusHara || 'normal';
      byHara[h].push(f);
    }

    const pupukLogs = catatanList.filter((c) => (c.kategori_aktivitas || '').toLowerCase() === 'pemupukan');
    const realisasiKg = pupukLogs.reduce((acc, c) => acc + (Number(c.dosis_kg) || Number(c.volume_hasil) || 0), 0);
    const rencanaKg = pupukLogs.reduce(
      (acc, c) => acc + (Number(c.target_dosis_kg) || Number(c.dosis_kg) || Number(c.volume_hasil) || 0),
      0
    );
    const luasHa = pupukLogs.reduce((acc, c) => acc + (Number(c.luas_dikerjakan_ha) || 0), 0);
    const capaianPct = rencanaKg > 0 ? Math.round((realisasiKg / rencanaKg) * 100) : pupukLogs.length > 0 ? 100 : 0;

    const jenisMap = new Map<string, number>();
    for (const c of pupukLogs) {
      const k = c.jenis_pupuk || c.nama_aktivitas || 'NPK';
      jenisMap.set(k, (jenisMap.get(k) || 0) + (Number(c.dosis_kg) || Number(c.volume_hasil) || 0));
    }
    const topJenis = Array.from(jenisMap.entries())
      .map(([name, kg]) => ({ name, kg }))
      .sort((a, b) => b.kg - a.kg)
      .slice(0, 3);

    const priorityDefisit = [...byHara.kritis, ...byHara.rendah].slice(0, 5);
    return { byHara, realisasiKg, rencanaKg, luasHa, capaianPct, topJenis, priorityDefisit, logCount: pupukLogs.length };
  }, [nonOuterBloks, catatanList]);

  // 4. DATA PEMELIHARAAN & ROTASI
  const rawatData = useMemo(() => {
    const byRotasi: Record<'normal' | 'high' | 'critical', MapBlokFeature[]> = {
      normal: [],
      high: [],
      critical: [],
    };
    for (const f of nonOuterBloks) {
      const days = f.diagnosis!.hariSejakRawat;
      if (days > 30) byRotasi.critical.push(f);
      else if (days > 14) byRotasi.high.push(f);
      else byRotasi.normal.push(f);
    }

    const rawatLogs = catatanList.filter((c) =>
      ['pemeliharaan', 'pangkas', 'penyiraman', 'pengolahan_tanah'].includes((c.kategori_aktivitas || '').toLowerCase())
    );
    const luasHa = rawatLogs.reduce((acc, c) => acc + (Number(c.luas_dikerjakan_ha) || 0), 0);
    const totalHk = rawatLogs.reduce((acc, c) => acc + (Number(c.tenaga_kerja_hk) || 0), 0);
    const pangkasCnt = rawatLogs.filter((c) => c.kategori_aktivitas === 'pangkas').length;
    const rawatCnt = rawatLogs.filter((c) => c.kategori_aktivitas === 'pemeliharaan').length;
    const drainaseCnt = rawatLogs.filter((c) => c.kategori_aktivitas === 'pengolahan_tanah').length;

    const topOverdue = [...nonOuterBloks]
      .sort((a, b) => b.diagnosis!.hariSejakRawat - a.diagnosis!.hariSejakRawat)
      .slice(0, 5);

    return { byRotasi, luasHa, totalHk, pangkasCnt, rawatCnt, drainaseCnt, topOverdue, logCount: rawatLogs.length };
  }, [nonOuterBloks, catatanList]);

  // === MODE 1: MONITORING PRODUKSI ===
  if (mode === 'produksi') {
    const activeBlocks = selectedRiskFilter !== 'all' ? prodData.byTier[selectedRiskFilter] || [] : [];
    const tierMeta: Record<'normal' | 'high' | 'critical', { label: string; color: string }> = {
      normal: { label: 'Aman', color: '#10B981' },
      high: { label: 'Rawan', color: '#F97316' },
      critical: { label: 'Kritis', color: '#EF4444' },
    };

    return (
      <div className="space-y-3">
        {/* 1. Status Produktivitas Blok */}
        <section className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.05] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-100">Status produktivitas blok</span>
            <span className="text-[10px] font-mono text-emerald-300">{nonOuterBloks.length} blok</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['normal', 'high', 'critical'] as const).map((tier) => {
              const isSelected = selectedRiskFilter === tier;
              const cnt = prodData.byTier[tier].length;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => {
                    onChangeActiveMapLayer?.('produktivitas');
                    onChangeSelectedRiskFilter?.(isSelected ? 'all' : tier);
                  }}
                  className={`rounded-lg border px-2 py-2 text-left transition cursor-pointer ${
                    isSelected
                      ? 'bg-white/12 border-emerald-400/70'
                      : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tierMeta[tier].color }} />
                    <span className="text-[11px] font-medium text-slate-300">{tierMeta[tier].label}</span>
                  </div>
                  <div className="text-base font-bold text-white tabular-nums mt-0.5">{cnt}</div>
                </button>
              );
            })}
          </div>
          <AnimatePresence initial={false}>
            {selectedRiskFilter !== 'all' && selectedRiskFilter !== 'moderate' && (
              <ExpandableBlockList
                title={`Blok ${tierMeta[selectedRiskFilter].label}`}
                dotColor={tierMeta[selectedRiskFilter].color}
                blocks={activeBlocks}
                selectedFeatureId={selectedBlokFeature?.featureId}
                layerType="produktivitas"
                onSelectBlock={onSelectBlockFromSidebar}
                onClose={() => onChangeSelectedRiskFilter?.('all')}
                metricLabel={(b) => `${b.diagnosis?.capaianPct ?? 0}%`}
              />
            )}
          </AnimatePresence>
        </section>

        {/* 2. Capaian Produksi & Realisasi Lapangan */}
        <section className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-100">Capaian produksi &amp; yield</span>
            <span className="font-mono font-bold text-sky-300">{prodData.capaianPct}% target</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-2 rounded-lg bg-white/[0.03] border border-white/10">
              <div className="text-[10.5px] text-slate-400">Aktual vs Target</div>
              <div className="text-sm font-bold text-white font-mono mt-0.5">
                {fmt(prodData.totalAktual, 1)} / {fmt(prodData.totalTarget, 1)} t
              </div>
            </div>
            <div className="p-2 rounded-lg bg-white/[0.03] border border-white/10">
              <div className="text-[10.5px] text-slate-400">Rata-rata Yield</div>
              <div className="text-sm font-bold text-emerald-400 font-mono mt-0.5">
                {prodData.avgYield} t/ha
              </div>
            </div>
          </div>
          <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-400 rounded-full"
              style={{ width: `${Math.min(100, prodData.capaianPct)}%` }}
            />
          </div>
          <div className="pt-1.5 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-300">
            <span>Input Panen Lapangan</span>
            <span className="font-mono font-semibold text-emerald-300">
              {prodData.panenKg.toLocaleString('id-ID')} Kg · {prodData.panenHk} HK
              {prodData.avgPeko ? ` · Peko ${prodData.avgPeko}%` : ''}
            </span>
          </div>
        </section>

        {/* 3. Top Blok Penurunan & Faktor RCA Dominan */}
        <section className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2 text-xs">
          <div className="font-semibold text-slate-100">Prioritas penurunan produksi (RCA)</div>
          <div className="divide-y divide-white/5">
            {prodData.topDeclining.map((b) => {
              const d = b.diagnosis!;
              const topRca = d.rcaFactors[0];
              return (
                <button
                  key={`${b.layerId}-${b.featureId}`}
                  type="button"
                  onClick={() => onSelectBlockFromSidebar?.(b.featureId, b.layerId, 'produktivitas')}
                  className="w-full py-2 text-left hover:bg-white/[0.06] rounded px-1.5 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white truncate">{b.name}</span>
                    <span
                      className={`font-mono text-[11px] font-bold shrink-0 ${
                        d.perubahanProduksiPct < 0 ? 'text-rose-400' : 'text-emerald-400'
                      }`}
                    >
                      {d.perubahanProduksiPct >= 0 ? '+' : ''}
                      {d.perubahanProduksiPct}%
                    </span>
                  </div>
                  <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                    {topRca ? `RCA utama: ${topRca.label} (${topRca.percentage}%)` : d.productivityDiagnosis.summary}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // === MODE 2: MONITORING KESEHATAN ===
  if (mode === 'kesehatan') {
    const activeBlocks = selectedRiskFilter !== 'all' ? healthData.byTier[selectedRiskFilter] || [] : [];
    const tierMeta: Record<'normal' | 'high' | 'critical', { label: string; color: string }> = {
      normal: { label: 'Sehat', color: '#10B981' },
      high: { label: 'Rawan', color: '#F97316' },
      critical: { label: 'Sakit', color: '#EF4444' },
    };

    return (
      <div className="space-y-3">
        {/* 1. Status Kesehatan Blok */}
        <section className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.05] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-100">Status kesehatan blok</span>
            <span className="text-[10px] font-mono text-emerald-300">{nonOuterBloks.length} blok</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['normal', 'high', 'critical'] as const).map((tier) => {
              const isSelected = selectedRiskFilter === tier;
              const cnt = healthData.byTier[tier].length;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => {
                    onChangeActiveMapLayer?.('kesehatan');
                    onChangeSelectedRiskFilter?.(isSelected ? 'all' : tier);
                  }}
                  className={`rounded-lg border px-2 py-2 text-left transition cursor-pointer ${
                    isSelected
                      ? 'bg-white/12 border-emerald-400/70'
                      : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tierMeta[tier].color }} />
                    <span className="text-[11px] font-medium text-slate-300">{tierMeta[tier].label}</span>
                  </div>
                  <div className="text-base font-bold text-white tabular-nums mt-0.5">{cnt}</div>
                </button>
              );
            })}
          </div>
          <AnimatePresence initial={false}>
            {selectedRiskFilter !== 'all' && selectedRiskFilter !== 'moderate' && (
              <ExpandableBlockList
                title={`Blok ${tierMeta[selectedRiskFilter].label}`}
                dotColor={tierMeta[selectedRiskFilter].color}
                blocks={activeBlocks}
                selectedFeatureId={selectedBlokFeature?.featureId}
                layerType="kesehatan"
                onSelectBlock={onSelectBlockFromSidebar}
                onClose={() => onChangeSelectedRiskFilter?.('all')}
                metricLabel={(b) => `NDVI ${b.diagnosis?.ndvi.toFixed(2) ?? '-'}`}
              />
            )}
          </AnimatePresence>
        </section>

        {/* 2. Ringkasan Hama, Penyakit & NDVI */}
        <section className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2.5 text-xs">
          <div className="font-semibold text-slate-100">Indikator hama, kendala &amp; vegetasi</div>
          <div className="grid grid-cols-3 gap-2">
            <div className="p-2 rounded-lg bg-white/[0.03] border border-white/10">
              <div className="text-[10px] text-slate-400">Rata NDVI</div>
              <div className="text-sm font-bold text-emerald-400 font-mono mt-0.5">
                {healthData.avgNdvi.toFixed(2)}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-white/[0.03] border border-white/10">
              <div className="text-[10px] text-slate-400">Kendala</div>
              <div className="text-sm font-bold text-purple-300 font-mono mt-0.5">
                {healthData.kendalaCount}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-white/[0.03] border border-white/10">
              <div className="text-[10px] text-slate-400">Hama/Rawat</div>
              <div className="text-sm font-bold text-rose-300 font-mono mt-0.5">
                {healthData.hamaCount}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Prioritas Blok Sakit & Rawan */}
        <section className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2 text-xs">
          <div className="font-semibold text-slate-100">Prioritas pemulihan blok</div>
          {healthData.topPriority.length === 0 ? (
            <p className="text-[11px] text-emerald-300 py-2">Seluruh blok saat ini berstatus Sehat.</p>
          ) : (
            <div className="divide-y divide-white/5">
              {healthData.topPriority.map((b) => {
                const hd = b.diagnosis!.healthDiagnosis;
                const isSakit = hd.tier === 'critical';
                return (
                  <button
                    key={`${b.layerId}-${b.featureId}`}
                    type="button"
                    onClick={() => onSelectBlockFromSidebar?.(b.featureId, b.layerId, 'kesehatan')}
                    className="w-full py-2 text-left hover:bg-white/[0.06] rounded px-1.5 transition cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white truncate">{b.name}</span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          isSakit ? 'bg-rose-500/20 text-rose-300' : 'bg-orange-500/20 text-orange-300'
                        }`}
                      >
                        {isSakit ? 'Sakit' : 'Rawan'}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-400 truncate mt-0.5">{hd.summary}</div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  // === MODE 3: MONITORING PUPUK ===
  if (mode === 'pupuk') {
    const haraMeta: Record<'optimal' | 'normal' | 'rendah' | 'kritis', { label: string; color: string; mapTier: RiskTier }> = {
      optimal: { label: 'Optimal', color: '#10B981', mapTier: 'normal' },
      normal: { label: 'Normal', color: '#38BDF8', mapTier: 'normal' },
      rendah: { label: 'Rendah', color: '#F97316', mapTier: 'high' },
      kritis: { label: 'Kritis', color: '#EF4444', mapTier: 'critical' },
    };

    return (
      <div className="space-y-3">
        {/* 1. Status Hara Tanah Blok */}
        <section className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.05] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-100">Status hara tanah (N-P-K)</span>
            <span className="text-[10px] font-mono text-emerald-300">{nonOuterBloks.length} blok</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['optimal', 'normal', 'rendah', 'kritis'] as const).map((hKey) => {
              const isSelected = selectedHaraBucket === hKey;
              const cnt = pupukData.byHara[hKey].length;
              return (
                <button
                  key={hKey}
                  type="button"
                  onClick={() => {
                    const next = isSelected ? null : hKey;
                    setSelectedHaraBucket(next);
                    onChangeActiveMapLayer?.('produktivitas');
                    onChangeSelectedRiskFilter?.(next ? haraMeta[next].mapTier : 'all');
                  }}
                  className={`rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                    isSelected
                      ? 'bg-white/12 border-emerald-400/70'
                      : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: haraMeta[hKey].color }} />
                    <span className="text-[11px] font-medium text-slate-300">{haraMeta[hKey].label}</span>
                  </div>
                  <div className="text-base font-bold text-white tabular-nums mt-0.5">{cnt}</div>
                </button>
              );
            })}
          </div>
          <AnimatePresence initial={false}>
            {selectedHaraBucket && (
              <ExpandableBlockList
                title={`Blok Hara ${haraMeta[selectedHaraBucket].label}`}
                dotColor={haraMeta[selectedHaraBucket].color}
                blocks={pupukData.byHara[selectedHaraBucket]}
                selectedFeatureId={selectedBlokFeature?.featureId}
                layerType="produktivitas"
                onSelectBlock={onSelectBlockFromSidebar}
                onClose={() => {
                  setSelectedHaraBucket(null);
                  onChangeSelectedRiskFilter?.('all');
                }}
                metricLabel={(b) => `${fmt(b.luasHa, 1)} ha`}
              />
            )}
          </AnimatePresence>
        </section>

        {/* 2. Rencana vs Realisasi Pupuk */}
        <section className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-100">Realisasi vs rencana pupuk</span>
            <span className="font-mono font-bold text-emerald-400">{pupukData.capaianPct}%</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2 rounded-lg bg-white/[0.03] border border-white/10">
              <div className="text-[10px] text-slate-400">Realisasi</div>
              <div className="text-sm font-bold text-emerald-400 font-mono mt-0.5">
                {pupukData.realisasiKg.toLocaleString('id-ID')} Kg
              </div>
            </div>
            <div className="p-2 rounded-lg bg-white/[0.03] border border-white/10">
              <div className="text-[10px] text-slate-400">Luas Terpupuk</div>
              <div className="text-sm font-bold text-sky-300 font-mono mt-0.5">
                {fmt(pupukData.luasHa, 1)} Ha
              </div>
            </div>
          </div>
          <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
            <div
              className="h-full bg-purple-400 rounded-full"
              style={{ width: `${Math.min(100, pupukData.capaianPct)}%` }}
            />
          </div>
          {pupukData.topJenis.length > 0 && (
            <div className="pt-1.5 border-t border-white/10 space-y-1">
              <div className="text-[10.5px] text-slate-400">Jenis pupuk terbanyak</div>
              {pupukData.topJenis.map((j) => (
                <div key={j.name} className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-200 truncate">{j.name}</span>
                  <span className="font-mono text-purple-300 font-semibold">{j.kg} Kg</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 3. Prioritas Blok Defisit Hara */}
        <section className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2 text-xs">
          <div className="font-semibold text-slate-100">Blok prioritas pemupukan</div>
          {pupukData.priorityDefisit.length === 0 ? (
            <p className="text-[11px] text-emerald-300 py-1.5">Belum ada blok defisit hara (Rendah/Kritis).</p>
          ) : (
            <div className="divide-y divide-white/5">
              {pupukData.priorityDefisit.map((b) => (
                <button
                  key={`${b.layerId}-${b.featureId}`}
                  type="button"
                  onClick={() => onSelectBlockFromSidebar?.(b.featureId, b.layerId, 'produktivitas')}
                  className="w-full py-2 text-left hover:bg-white/[0.06] rounded px-1.5 transition cursor-pointer flex items-center justify-between gap-2"
                >
                  <span className="font-semibold text-white truncate">{b.name}</span>
                  <span
                    className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                      b.diagnosis!.statusHara === 'kritis'
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {b.diagnosis!.statusHara}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // === MODE 4: MONITORING PEMELIHARAAN ===
  const rotasiMeta: Record<'normal' | 'high' | 'critical', { label: string; sub: string; color: string }> = {
    normal: { label: 'Aman', sub: '≤14h', color: '#10B981' },
    high: { label: 'Rawan', sub: '15-30h', color: '#F97316' },
    critical: { label: 'Kritis', sub: '>30h', color: '#EF4444' },
  };

  return (
    <div className="space-y-3">
      {/* 1. Status Rotasi Pemeliharaan */}
      <section className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.05] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-100">Status rotasi rawat blok</span>
          <span className="text-[10px] font-mono text-emerald-300">{nonOuterBloks.length} blok</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(['normal', 'high', 'critical'] as const).map((rKey) => {
            const isSelected = selectedRotasiBucket === rKey;
            const cnt = rawatData.byRotasi[rKey].length;
            return (
              <button
                key={rKey}
                type="button"
                onClick={() => {
                  const next = isSelected ? null : rKey;
                  setSelectedRotasiBucket(next);
                  onChangeActiveMapLayer?.('produktivitas');
                  onChangeSelectedRiskFilter?.(next ?? 'all');
                }}
                className={`rounded-lg border px-2 py-2 text-left transition cursor-pointer ${
                  isSelected
                    ? 'bg-white/12 border-emerald-400/70'
                    : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
                }`}
              >
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: rotasiMeta[rKey].color }} />
                  <span className="text-[10.5px] font-medium text-slate-300 truncate">{rotasiMeta[rKey].sub}</span>
                </div>
                <div className="text-base font-bold text-white tabular-nums mt-0.5">{cnt}</div>
              </button>
            );
          })}
        </div>
        <AnimatePresence initial={false}>
          {selectedRotasiBucket && (
            <ExpandableBlockList
              title={`Rotasi ${rotasiMeta[selectedRotasiBucket].label} (${rotasiMeta[selectedRotasiBucket].sub})`}
              dotColor={rotasiMeta[selectedRotasiBucket].color}
              blocks={rawatData.byRotasi[selectedRotasiBucket]}
              selectedFeatureId={selectedBlokFeature?.featureId}
              layerType="produktivitas"
              onSelectBlock={onSelectBlockFromSidebar}
              onClose={() => {
                setSelectedRotasiBucket(null);
                onChangeSelectedRiskFilter?.('all');
              }}
              metricLabel={(b) => `${b.diagnosis?.hariSejakRawat ?? 0} hr`}
            />
          )}
        </AnimatePresence>
      </section>

      {/* 2. Realisasi Pekerjaan Rawat */}
      <section className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2.5 text-xs">
        <div className="font-semibold text-slate-100">Realisasi pemeliharaan</div>
        <div className="grid grid-cols-2 gap-2">
          <div className="p-2 rounded-lg bg-white/[0.03] border border-white/10">
            <div className="text-[10px] text-slate-400">Luas Dikerjakan</div>
            <div className="text-sm font-bold text-emerald-400 font-mono mt-0.5">
              {fmt(rawatData.luasHa, 1)} Ha
            </div>
          </div>
          <div className="p-2 rounded-lg bg-white/[0.03] border border-white/10">
            <div className="text-[10px] text-slate-400">Serapan Tenaga</div>
            <div className="text-sm font-bold text-sky-300 font-mono mt-0.5">{rawatData.totalHk} HK</div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-center text-[10.5px]">
          <div className="p-1.5 rounded bg-white/[0.03] border border-white/10">
            <div className="text-slate-400">Pangkas</div>
            <div className="font-mono font-bold text-white">{rawatData.pangkasCnt}x</div>
          </div>
          <div className="p-1.5 rounded bg-white/[0.03] border border-white/10">
            <div className="text-slate-400">Rawat</div>
            <div className="font-mono font-bold text-white">{rawatData.rawatCnt}x</div>
          </div>
          <div className="p-1.5 rounded bg-white/[0.03] border border-white/10">
            <div className="text-slate-400">Drainase</div>
            <div className="font-mono font-bold text-white">{rawatData.drainaseCnt}x</div>
          </div>
        </div>
      </section>

      {/* 3. Blok Terlama Belum Dirawat */}
      <section className="rounded-xl border border-white/10 bg-white/[0.04] p-3.5 space-y-2 text-xs">
        <div className="font-semibold text-slate-100">Blok terlama belum dirawat</div>
        <div className="divide-y divide-white/5">
          {rawatData.topOverdue.map((b) => {
            const days = b.diagnosis!.hariSejakRawat;
            return (
              <button
                key={`${b.layerId}-${b.featureId}`}
                type="button"
                onClick={() => onSelectBlockFromSidebar?.(b.featureId, b.layerId, 'produktivitas')}
                className="w-full py-2 text-left hover:bg-white/[0.06] rounded px-1.5 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white truncate">{b.name}</span>
                  <span
                    className={`font-mono text-[11px] font-bold shrink-0 ${
                      days > 30 ? 'text-rose-400' : days > 14 ? 'text-orange-400' : 'text-emerald-400'
                    }`}
                  >
                    {days} hari
                  </span>
                </div>
                <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                  {b.diagnosis!.aktivitasTerakhir || 'Belum tercatat'}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
