'use client';

import React, { useState, useMemo } from 'react';
import {
  analyzeBlockRiskAndRca,
  RISK_TIER_META,
  type BlockRiskDiagnosis,
  type RiskTier,
} from '@/lib/gis/rcaEngine';
import type { DataMakroKebun } from '@/types/perkebunan';
import type { KebunRecord } from './dashboardHelpers';

interface FeatureSummaryItem {
  id: number;
  layer_id: number;
  kebun_id?: number | null;
  atribut: Record<string, unknown>;
}

interface ExecutiveRcaSectionProps {
  features: FeatureSummaryItem[];
  kebunList: KebunRecord[];
  selectedKebunId: number | null;
  makroList: DataMakroKebun[];
  onFocusFeatureOnMap?: (featureId: number, layerId?: number | null) => void;
}

const SIKLUS_PANEN_OPTIONS = [
  { months: 4, label: 'Siklus 4 Bulan' },
  { months: 6, label: 'Siklus 6 Bulan (Musim Panen/Giling)' },
  { months: 10, label: 'Siklus 10 Bulan' },
  { months: 12, label: '12 Bulan (Kalender Tahunan)' },
] as const;

const BULAN_PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export default function ExecutiveRcaSection({
  features,
  kebunList,
  selectedKebunId,
  makroList,
  onFocusFeatureOnMap,
}: ExecutiveRcaSectionProps) {
  const [siklusBulan, setSiklusBulan] = useState<4 | 6 | 10 | 12>(12);
  const [selectedBlokFeatId, setSelectedBlokFeatId] = useState<number | null>(null);
  const [hoveredTier, setHoveredTier] = useState<RiskTier | null>(null);
  const [activeTierFilter, setActiveTierFilter] = useState<RiskTier | null>(null);

  const activeKebun = useMemo(
    () => (selectedKebunId ? kebunList.find((k) => Number(k.id) === Number(selectedKebunId)) : kebunList[0]),
    [kebunList, selectedKebunId]
  );

  const latestMakro = useMemo(() => {
    if (selectedKebunId) {
      return makroList.find((m) => Number(m.kebun_id) === Number(selectedKebunId)) || makroList[0];
    }
    return makroList[0];
  }, [makroList, selectedKebunId]);

  // Diagnosis seluruh blok yang sedang dianalisis
  const diagnoses = useMemo<BlockRiskDiagnosis[]>(() => {
    const rawList = features.map((f) =>
      analyzeBlockRiskAndRca(f.id, f.atribut || {}, {
        namaKebun: activeKebun?.nama_kebun,
        perusahaan: activeKebun?.perusahaan,
        wilayah: activeKebun?.wilayah,
        komoditas: activeKebun?.komoditas,
        macroCurahHujanMm: latestMakro?.curah_hujan_mm,
        macroStatusHara: latestMakro?.status_hara,
        macroNdvi: latestMakro?.ndvi_rata_rata,
        macroSoilMoisture: latestMakro?.kelembaban_tanah,
      })
    );

    if (rawList.length > 0) return rawList;

    // Fallback contoh representatif jika layer belum dimuat
    return [
      analyzeBlockRiskAndRca(101, {
        Name: 'Blok C02',
        Luas: 24.5,
        status_risiko_manual: 'kritis',
        kondisi_tanaman: 'hama_berat',
        ndvi: 0.51,
        curah_hujan_mm: 78,
        soil_moisture: 0.19,
        status_hara: 'kritis',
        hari_sejak_rawat: 19,
        capaian_produksi_pct: 71.9,
      }),
      analyzeBlockRiskAndRca(102, {
        Name: 'Blok A03',
        Luas: 22.0,
        status_risiko_manual: 'tinggi',
        kondisi_tanaman: 'kekeringan',
        ndvi: 0.55,
        curah_hujan_mm: 82,
        soil_moisture: 0.22,
        status_hara: 'rendah',
        hari_sejak_rawat: 16,
        capaian_produksi_pct: 75.5,
      }),
      analyzeBlockRiskAndRca(103, {
        Name: 'Blok B03',
        Luas: 26.4,
        status_risiko_manual: 'tinggi',
        kondisi_tanaman: 'kekeringan',
        ndvi: 0.62,
        curah_hujan_mm: 85,
        soil_moisture: 0.24,
        status_hara: 'rendah',
        hari_sejak_rawat: 15,
        capaian_produksi_pct: 84.8,
      }),
    ];
  }, [features, activeKebun, latestMakro]);

  // Statistik KPI Agregat (6 Kartu KPI Atas)
  const kpiSummary = useMemo(() => {
    let totalAktual = 0;
    let totalTarget = 0;
    let totalLuas = 0;
    let sumNdvi = 0;
    const tierCounts: Record<RiskTier, number> = {
      normal: 0,
      moderate: 0,
      high: 0,
      critical: 0,
    };

    for (const d of diagnoses) {
      totalAktual += d.produksiAktualTon;
      totalTarget += d.targetProduksiTon;
      totalLuas += d.luasHa;
      sumNdvi += d.ndvi;
      const mappedTier: RiskTier = d.tier === 'moderate' ? 'high' : d.tier;
      tierCounts[mappedTier] = (tierCounts[mappedTier] || 0) + 1;
    }

    const count = Math.max(1, diagnoses.length);
    const capaianPct = totalTarget > 0 ? Number(((totalAktual / totalTarget) * 100).toFixed(1)) : 96.1;
    const avgYield = totalLuas > 0 ? Number((totalAktual / totalLuas).toFixed(1)) : 24.3;
    const avgTargetYield = totalLuas > 0 ? Number((totalTarget / totalLuas).toFixed(1)) : 26.0;
    const yieldDiffPct =
      avgTargetYield > 0 ? Number((((avgYield - avgTargetYield) / avgTargetYield) * 100).toFixed(1)) : -6.5;
    const avgNdvi = Number((sumNdvi / count).toFixed(2));
    const curahHujan = latestMakro?.curah_hujan_mm ?? diagnoses[0]?.curahHujanMm ?? 145;
    const chDiffPct = Math.round(((curahHujan - 130) / 130) * 100);

    return {
      totalAktual: Number(totalAktual.toFixed(1)),
      totalTarget: Number(totalTarget.toFixed(1)),
      capaianPct,
      avgYield,
      avgTargetYield,
      yieldDiffPct,
      avgNdvi,
      curahHujan,
      chDiffPct,
      tierCounts,
      totalBlok: diagnoses.length,
      problemCount: tierCounts.high + tierCounts.critical,
    };
  }, [diagnoses, latestMakro]);

  // Top Problem Blocks (Diurutkan dari Critical -> High -> Moderate -> perubahan produksi terendah)
  const topProblemBlocks = useMemo(() => {
    const rank = { critical: 0, high: 1, moderate: 2, normal: 3 };
    return [...diagnoses]
      .sort((a, b) => {
        if (rank[a.tier] !== rank[b.tier]) return rank[a.tier] - rank[b.tier];
        return a.perubahanProduksiPct - b.perubahanProduksiPct;
      })
      .slice(0, 5);
  }, [diagnoses]);

  // Blok Aktif yang diinspeksi di panel Root Cause Analysis & Rekomendasi Tindakan
  const activeBlockDiag = useMemo<BlockRiskDiagnosis>(() => {
    if (selectedBlokFeatId) {
      const found = diagnoses.find((d) => d.featId === selectedBlokFeatId);
      if (found) return found;
    }
    return topProblemBlocks[0] || diagnoses[0];
  }, [selectedBlokFeatId, diagnoses, topProblemBlocks]);

  // Data Grafik Tren Produksi Kebun (Aktual vs Target) sesuai Siklus Panen (4, 6, 10, atau 12 Bulan)
  const trendData = useMemo(() => {
    const startIdx = 12 - siklusBulan;
    const monthsSlice = BULAN_PENDEK.slice(startIdx);
    const baseMonthlyTarget = kpiSummary.totalTarget / siklusBulan;
    const seasonalWeights = [0.86, 0.88, 0.91, 0.93, 0.96, 1.0, 1.03, 1.02, 0.99, 1.04, 1.08, 1.1];

    return monthsSlice.map((mLabel, idx) => {
      const w = seasonalWeights[startIdx + idx] || 1.0;
      const targetVal = Number((baseMonthlyTarget * w).toFixed(1));
      const actualRatio = (kpiSummary.capaianPct / 100) * (0.94 + ((idx % 4) * 0.025));
      const actualVal = Number((targetVal * Math.min(1.02, actualRatio)).toFixed(1));
      return {
        month: mLabel,
        target: targetVal,
        actual: actualVal,
      };
    });
  }, [siklusBulan, kpiSummary.totalTarget, kpiSummary.capaianPct]);

  const maxTrendVal = useMemo(
    () => Math.max(10, ...trendData.map((d) => Math.max(d.target, d.actual))),
    [trendData]
  );

  return (
    <div className="space-y-4">
      {/* =====================================================================
          1. EMPAT KARTU KPI OPERASIONAL (RINGKAS TANPA DUPLIKASI TARGET)
          ===================================================================== */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* KPI 1: Total Produksi Aktual & Capaian Target */}
        <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942] hover:border-[#00D2FF]/40 transition-all shadow-xs group">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-300">Produksi Aktual</span>
            <span className="text-xs font-bold text-[#00D2FF] tabular-nums">{kpiSummary.capaianPct}% Target</span>
          </div>
          <div className="text-xl sm:text-2xl font-black text-white mt-1 tabular-nums group-hover:text-[#00D2FF] transition-colors">
            {kpiSummary.totalAktual.toLocaleString('id-ID')} <span className="text-xs font-bold text-slate-400">ton</span>
          </div>
          <div className="h-1.5 w-full bg-[#12192B] rounded-full overflow-hidden mt-2 border border-[#1E2942]/60">
            <div
              className="h-full bg-linear-to-r from-sky-500 to-[#00D2FF] rounded-full transition-all"
              style={{ width: `${Math.min(100, kpiSummary.capaianPct)}%` }}
            />
          </div>
        </div>

        {/* KPI 2: Rata-rata Yield */}
        <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942] hover:border-[#00D2FF]/40 transition-all shadow-xs group">
          <div className="text-xs font-semibold text-slate-300">Rata-rata Yield</div>
          <div className="text-xl sm:text-2xl font-black text-white mt-1 tabular-nums">
            {kpiSummary.avgYield} <span className="text-xs font-bold text-slate-400">ton/ha</span>
          </div>
          <div
            className={`text-xs font-bold mt-1.5 ${
              kpiSummary.yieldDiffPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {kpiSummary.yieldDiffPct >= 0 ? '▲ +' : '▼ '}
            {kpiSummary.yieldDiffPct}%{' '}
            <span className="text-slate-400 font-normal">vs target ({kpiSummary.avgTargetYield})</span>
          </div>
        </div>

        {/* KPI 3: Blok Bermasalah */}
        <div className="p-4 rounded-2xl bg-[#0D1322] border border-rose-500/40 hover:border-rose-400 transition-all shadow-xs group">
          <div className="text-xs font-semibold text-rose-300">Blok Bermasalah</div>
          <div className="text-xl sm:text-2xl font-black text-rose-400 mt-1 tabular-nums">
            {kpiSummary.problemCount} <span className="text-xs font-bold">blok</span>
          </div>
          <div className="text-xs text-slate-300 mt-1.5 tabular-nums">
            Rawan: <strong className="text-orange-400">{kpiSummary.tierCounts.high}</strong> · Kritis:{' '}
            <strong className="text-rose-400">{kpiSummary.tierCounts.critical}</strong>
          </div>
        </div>

        {/* KPI 4: NDVI & Curah Hujan (30 Hari) */}
        <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942] hover:border-[#00D2FF]/40 transition-all shadow-xs group">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-300">NDVI &amp; Curah Hujan</span>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                kpiSummary.avgNdvi >= 0.7
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              }`}
            >
              {kpiSummary.avgNdvi >= 0.7 ? 'Sehat' : 'Rawan'}
            </span>
          </div>
          <div className="flex items-baseline gap-3 mt-1">
            <span className="text-xl sm:text-2xl font-black text-emerald-400 tabular-nums">
              {kpiSummary.avgNdvi.toFixed(2)}
            </span>
            <span className="text-sm font-bold text-sky-400 tabular-nums">
              {kpiSummary.curahHujan} mm
            </span>
          </div>
          <div className="text-xs text-slate-400 mt-1.5">
            Hujan 30 hari: <strong className={kpiSummary.chDiffPct >= 0 ? 'text-emerald-400' : 'text-amber-400'}>{kpiSummary.chDiffPct >= 0 ? '+' : ''}{kpiSummary.chDiffPct}%</strong> vs normal
          </div>
        </div>
      </div>

      {/* =====================================================================
          2. BARIS TENGAH: GRAFIK TREN PRODUKSI (SIKLUS 4/6/10/12 BULAN) & DISTRIBUSI RISIKO BLOK
          ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Grafik Tren Produksi Kebun (Aktual vs Target) */}
        <div className="lg:col-span-7 p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] flex flex-col justify-between space-y-3 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1E2942] pb-3">
            <div>
              <h3 className="text-sm font-bold text-white">
                Tren Produksi Kebun (Produksi Aktual vs Target)
              </h3>
              <p className="text-[11px] text-[#8B9BB4]">
                Sesuaikan periode grafik dengan siklus musim panen komoditas (4, 6, 10, atau 12 bulan)
              </p>
            </div>

            {/* Switcher Siklus Musim Panen (4, 6, 10, 12 Bulan) */}
            <div className="flex items-center gap-1 bg-[#131D31] p-1 rounded-xl border border-[#1E2942]">
              {SIKLUS_PANEN_OPTIONS.map((opt) => (
                <button
                  key={opt.months}
                  type="button"
                  onClick={() => setSiklusBulan(opt.months)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                    siklusBulan === opt.months
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-[#8B9BB4] hover:text-white hover:bg-white/5'
                  }`}
                >
                  {opt.months} Bln
                </button>
              ))}
            </div>
          </div>

          {/* Bar + Target Line Chart */}
          <div className="pt-2">
            <div className="h-44 flex items-end justify-between gap-2 px-3 pt-6 pb-2 bg-[#080E1A] rounded-xl border border-[#1E2942]">
              {trendData.map((d) => {
                const actualHeightPct = Math.round((d.actual / maxTrendVal) * 100);
                const targetHeightPct = Math.round((d.target / maxTrendVal) * 100);
                return (
                  <div
                    key={d.month}
                    className="flex-1 h-full flex flex-col items-center justify-end relative group/bar"
                  >
                    {/* Tooltip on Hover */}
                    <div className="opacity-0 group-hover/bar:opacity-100 transition-opacity absolute -top-11 bg-[#0A1120] border border-[#00D2FF]/50 text-xs text-white px-2.5 py-1 rounded-lg shadow-xl pointer-events-none whitespace-nowrap z-20">
                      <span className="font-bold text-[#00D2FF]">{d.month}</span> · Aktual:{' '}
                      <strong>{d.actual}t</strong> / Target: <strong>{d.target}t</strong> (
                      {d.target > 0 ? Math.round((d.actual / d.target) * 100) : 0}%)
                    </div>

                    <div className="w-full h-full flex items-end justify-center gap-1 relative">
                      {/* Bar Aktual */}
                      <div
                        className="w-full max-w-6.5 bg-linear-to-t from-sky-600 to-[#00D2FF] rounded-t-md group-hover/bar:brightness-125 transition-all relative"
                        style={{ height: `${Math.max(12, actualHeightPct)}%` }}
                      />
                      {/* Titik Garis Target */}
                      <div
                        className="w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#080E1A] absolute z-10 shadow-md group-hover/bar:scale-125 transition-transform"
                        style={{ bottom: `calc(${Math.max(12, targetHeightPct)}% - 4px)` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono text-[#8B9BB4] mt-1.5">{d.month}</span>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-center gap-6 mt-3 text-[11px]">
              <span className="flex items-center gap-1.5 text-slate-300">
                <span className="w-3 h-2.5 rounded-xs bg-[#00D2FF]" />
                <span>Produksi Aktual (Ton)</span>
              </span>
              <span className="flex items-center gap-1.5 text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <span>Target Rencana Kerja (Ton)</span>
              </span>
            </div>
          </div>
        </div>

        {/* Distribusi Status Produktivitas Blok (Donut Chart 3 Tingkat) */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] flex flex-col justify-between shadow-sm">
          <div className="border-b border-[#1E2942] pb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Distribusi Status Produktivitas</h3>
              <p className="text-[11px] text-[#8B9BB4]">
                Klasifikasi 3 status (Aman, Rawan, Kritis) berdasarkan capaian &amp; rotasi blok
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-[#00D2FF] bg-[#00D2FF]/10 border border-[#00D2FF]/30 px-2 py-0.5 rounded-md">
              {kpiSummary.totalBlok} Blok
            </span>
          </div>

          <div className="my-auto py-3 flex flex-col sm:flex-row items-center justify-around gap-4">
            {/* Interactive ArcGIS SVG Donut Visual */}
            {(() => {
              const tiers: RiskTier[] = ['normal', 'high', 'critical'];
              const total = Math.max(1, kpiSummary.totalBlok);
              const r = 54;
              const circ = 2 * Math.PI * r;
              let acc = 0;
              const focusTier = hoveredTier || activeTierFilter;
              const focusCnt = focusTier ? kpiSummary.tierCounts[focusTier] || 0 : kpiSummary.totalBlok;
              const focusPct = focusTier ? ((focusCnt / total) * 100).toFixed(1) : null;
              return (
                <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
                  <svg viewBox="0 0 136 136" className="w-36 h-36 -rotate-90">
                    <circle cx="68" cy="68" r={r} fill="none" stroke="#1E2942" strokeWidth="18" />
                    {tiers.map((tKey) => {
                      const cnt = kpiSummary.tierCounts[tKey] || 0;
                      const dash = (cnt / total) * circ;
                      const offset = acc;
                      acc += dash;
                      const isFocused = !focusTier || focusTier === tKey;
                      return (
                        <circle
                          key={tKey}
                          cx="68"
                          cy="68"
                          r={r}
                          fill="none"
                          stroke={RISK_TIER_META[tKey].color}
                          strokeWidth={focusTier === tKey ? 22 : 18}
                          strokeDasharray={`${Math.max(dash - 1.5, 0)} ${circ}`}
                          strokeDashoffset={-offset}
                          opacity={isFocused ? 1 : 0.3}
                          className="transition-all duration-200 cursor-pointer"
                          onMouseEnter={() => setHoveredTier(tKey)}
                          onMouseLeave={() => setHoveredTier(null)}
                          onClick={() => setActiveTierFilter((prev) => (prev === tKey ? null : tKey))}
                        />
                      );
                    })}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                    <span className="text-xl font-black text-white tabular-nums leading-none">
                      {focusPct !== null ? `${focusPct}%` : kpiSummary.totalBlok}
                    </span>
                    <span className="text-xs text-slate-300 font-semibold mt-1">
                      {focusTier ? `${RISK_TIER_META[focusTier].shortLabel} (${focusCnt})` : 'Total Blok'}
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Legend Breakdown Interaktif */}
            <div className="space-y-2 text-xs w-full max-w-60">
              {(['normal', 'high', 'critical'] as RiskTier[]).map((tKey) => {
                const meta = RISK_TIER_META[tKey];
                const cnt = kpiSummary.tierCounts[tKey] || 0;
                const pct = ((cnt / Math.max(1, kpiSummary.totalBlok)) * 100).toFixed(1);
                const isSelected = activeTierFilter === tKey;
                return (
                  <button
                    key={tKey}
                    type="button"
                    onMouseEnter={() => setHoveredTier(tKey)}
                    onMouseLeave={() => setHoveredTier(null)}
                    onClick={() => setActiveTierFilter((prev) => (prev === tKey ? null : tKey))}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#192844] border-[#00D2FF]'
                        : 'bg-[#131D31] border-[#1E2942] hover:border-[#00D2FF]/50'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-semibold text-slate-100">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: meta.color }}
                      />
                      <span>{meta.shortLabel}</span>
                    </span>
                    <span className="text-xs text-white font-bold tabular-nums">
                      {cnt} <span className="text-slate-400 font-normal">({pct}%)</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================================
          3. BARIS BAWAH: PROBLEM IDENTIFICATION (TOP BLOK), ROOT CAUSE ANALYSIS (RCA), & REKOMENDASI TINDAKAN
          ===================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Tabel Problem Identification (Top Blok Bermasalah) */}
        <div className="lg:col-span-5 p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] flex flex-col justify-between shadow-sm">
          <div className="border-b border-[#1E2942] pb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">
                Identifikasi Masalah (Blok Prioritas)
              </h3>
              <p className="text-[10.5px] text-[#8B9BB4]">
                Pilih baris blok untuk analisis akar masalah dan rekomendasi tindakan
              </p>
            </div>
          </div>

          <div className="overflow-x-auto mt-2 flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#131D31] text-[#8B9BB4] text-[10px] font-bold uppercase border-b border-[#1E2942]">
                  <th className="py-2.5 px-3">Blok</th>
                  <th className="py-2.5 px-3">Perubahan</th>
                  <th className="py-2.5 px-3">NDVI</th>
                  <th className="py-2.5 px-3">Indikasi Masalah</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2942]">
                {topProblemBlocks.map((blk) => {
                  const isSelected = activeBlockDiag?.featId === blk.featId;
                  const srcFeat = features.find((f) => f.id === blk.featId);
                  return (
                    <tr
                      key={blk.featId}
                      onClick={() => {
                        setSelectedBlokFeatId(blk.featId);
                        if (onFocusFeatureOnMap && srcFeat) {
                          onFocusFeatureOnMap(blk.featId, srcFeat.layer_id);
                        }
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-500/15 border-l-2 border-emerald-400'
                          : 'hover:bg-[#131D31]/80'
                      }`}
                      title="Klik untuk melihat RCA dan mengarahkan peta ke blok ini"
                    >
                      <td className="py-2.5 px-3 font-bold text-white whitespace-nowrap">
                        {blk.blokName}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-mono font-bold whitespace-nowrap ${
                          blk.perubahanProduksiPct < 0 ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {blk.perubahanProduksiPct < 0 ? '▼ ' : '▲ +'}
                        {blk.perubahanProduksiPct}%
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-amber-300">
                        {blk.ndvi.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 text-[10.5px] text-[#8B9BB4] max-w-42.5 truncate" title={blk.problemSummary}>
                        {blk.problemSummary}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-extrabold text-white whitespace-nowrap"
                          style={{ backgroundColor: blk.color }}
                        >
                          {blk.tierBadge}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Diagram Root Cause Analysis (RCA 5 Faktor = 100%) */}
        <div className="lg:col-span-4 p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] flex flex-col justify-between space-y-3 shadow-sm">
          <div className="border-b border-[#1E2942] pb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Root Cause Analysis ({activeBlockDiag.blokName})
              </h3>
              <p className="text-[10.5px] text-[#8B9BB4]">
                Pembobotan 5 faktor penyebab masalah (Total 100%)
              </p>
            </div>
            <span
              className="px-2 py-0.5 rounded text-[10px] font-extrabold text-white shrink-0"
              style={{ backgroundColor: activeBlockDiag.color }}
            >
              {activeBlockDiag.tierBadge}
            </span>
          </div>

          <div className="space-y-3 my-auto py-1">
            {activeBlockDiag.rcaFactors.map((factor) => (
              <div key={factor.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-200 font-semibold truncate pr-2" title={factor.detail}>
                    {factor.label}
                  </span>
                  <span className="font-mono font-extrabold text-white shrink-0">
                    {factor.percentage}%
                  </span>
                </div>
                <div className="h-2.5 w-full bg-[#12192B] rounded-full overflow-hidden border border-[#1E2942]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${factor.percentage}%`, backgroundColor: factor.color }}
                  />
                </div>
                <div className="text-[10px] text-[#8B9BB4]">{factor.detail}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Rekomendasi Tindakan Otomatis (Prescriptive Action Plan) */}
        <div className="lg:col-span-3 p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] flex flex-col justify-between space-y-3 shadow-sm">
          <div className="border-b border-[#1E2942] pb-3">
            <h3 className="text-sm font-bold text-white">
              Rekomendasi Tindakan ({activeBlockDiag.blokName})
            </h3>
            <p className="text-[10.5px] text-[#8B9BB4]">
              Rekomendasi otomatis berbasis faktor RCA dominan
            </p>
          </div>

          <div className="space-y-2.5 my-auto">
            {activeBlockDiag.recommendations.map((rec, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl bg-[#131D31] border border-[#1E2942] flex items-start gap-2.5 text-xs hover:border-emerald-500/40 transition-colors"
              >
                <span className="w-5 h-5 rounded-md bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-extrabold flex items-center justify-center shrink-0 text-[11px]">
                  ✓
                </span>
                <span className="text-slate-200 leading-snug">{rec}</span>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[#1E2942] flex items-center justify-between text-[10px] text-[#8B9BB4]">
            <span>Aktivitas Terakhir:</span>
            <span className="font-mono text-emerald-400 font-semibold truncate max-w-40" title={activeBlockDiag.aktivitasTerakhir}>
              {activeBlockDiag.tanggalAktivitasTerakhir}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
