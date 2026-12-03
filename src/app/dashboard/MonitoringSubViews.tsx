'use client';

import React, { useMemo, useState } from 'react';
import { analyzeBlockRiskAndRca, type BlockRiskDiagnosis } from '@/lib/gis/rcaEngine';
import { isFeatureMatchingAfdeling } from '@/components/gis/monitoring/mapSymbology';
import type {
  CatatanAktivitasBlok,
  DataMakroKebun,
  LaporanKendalaLapangan,
} from '@/types/perkebunan';
import type { AfdelingRecord, KebunRecord } from './dashboardHelpers';
import { exportRowsToCsv } from '@/lib/exportCsv';
import {
  COMMODITY_DISEASE_GROUPS,
  PLANT_DISEASE_CATALOG,
  resolveBlockDisease,
  resolveCommodityKeysFromHint,
  type CommodityKey,
  type PlantDiseaseEntry,
  type ResolvedBlockDisease,
} from '@/lib/gis/diseaseCatalog';

const SUB_TABLE_PAGE_SIZE = 8;

function CompactTablePager({
  page,
  totalItems,
  onPageChange,
}: {
  page: number;
  totalItems: number;
  onPageChange: (next: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / SUB_TABLE_PAGE_SIZE));
  if (totalPages <= 1) return null;
  const safePage = Math.min(page, totalPages);
  return (
    <div className="px-4 py-2.5 border-t border-[#1E2942] flex items-center justify-between text-xs text-slate-300 bg-[#0A1120]">
      <span className="font-mono text-[11px] text-[#8B9BB4]">
        Hal. {safePage} / {totalPages} ({totalItems} baris)
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className="px-2.5 py-1 rounded-lg bg-[#131D31] hover:bg-[#1E2942] border border-[#23334D] text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
        >
          &larr; Prev
        </button>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
          className="px-2.5 py-1 rounded-lg bg-[#131D31] hover:bg-[#1E2942] border border-[#23334D] text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
        >
          Next &rarr;
        </button>
      </div>
    </div>
  );
}

export interface FeatureAnalisaRow {
  id: number;
  layer_id: number;
  kebun_id?: number | null;
  atribut: Record<string, unknown>;
}

interface SharedSubViewProps {
  features: FeatureAnalisaRow[];
  kebunList: KebunRecord[];
  afdelingList: AfdelingRecord[];
  selectedKebunId: number | null;
  selectedAfdelingId: number | null;
  periodeBulan: string;
  catatanList: CatatanAktivitasBlok[];
  kendalaList: LaporanKendalaLapangan[];
  makroList: DataMakroKebun[];
  onFocusFeatureOnMap: (featureId: number, layerId: number) => void;
  onHighlightDiseaseBlocks?: (featureIds: number[] | null, diseaseLabel: string | null) => void;
  topLeftMap?: React.ReactNode;
  filterBar?: React.ReactNode;
}

function useFilteredDiagnoses({
  features,
  kebunList,
  afdelingList,
  selectedKebunId,
  selectedAfdelingId,
  makroList,
}: Pick<
  SharedSubViewProps,
  'features' | 'kebunList' | 'afdelingList' | 'selectedKebunId' | 'selectedAfdelingId' | 'makroList'
>) {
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

  const scopedFeatures = useMemo(() => {
    if (!selectedAfdelingId) return features;
    return features.filter((f) =>
      isFeatureMatchingAfdeling(f.atribut || {}, selectedAfdelingId, afdelingList, f.kebun_id)
    );
  }, [features, selectedAfdelingId, afdelingList]);

  const diagnoses = useMemo<(BlockRiskDiagnosis & { layerId: number })[]>(() => {
    return scopedFeatures.map((f) => ({
      ...analyzeBlockRiskAndRca(f.id, f.atribut || {}, {
        namaKebun: activeKebun?.nama_kebun,
        perusahaan: activeKebun?.perusahaan,
        wilayah: activeKebun?.wilayah,
        komoditas: activeKebun?.komoditas,
        macroCurahHujanMm: latestMakro?.curah_hujan_mm,
        macroStatusHara: latestMakro?.status_hara,
        macroNdvi: latestMakro?.ndvi_rata_rata,
        macroSoilMoisture: latestMakro?.kelembaban_tanah,
      }),
      layerId: f.layer_id,
    }));
  }, [scopedFeatures, activeKebun, latestMakro]);

  return { diagnoses, latestMakro };
}

/** Ringkasan Realisasi Panen Lapangan untuk melengkapi halaman Monitoring Produksi */
export function ProduksiLapanganRecapStrip({
  catatanList,
  selectedKebunId,
  selectedAfdelingId,
  periodeBulan,
}: {
  catatanList: CatatanAktivitasBlok[];
  selectedKebunId: number | null;
  selectedAfdelingId: number | null;
  periodeBulan: string;
}) {
  const panenLogs = useMemo(() => {
    return catatanList.filter((c) => {
      if ((c.kategori_aktivitas || '').toLowerCase() !== 'panen') return false;
      if (selectedKebunId && c.kebun_id && Number(c.kebun_id) !== Number(selectedKebunId)) return false;
      if (selectedAfdelingId && c.afdeling_id && Number(c.afdeling_id) !== Number(selectedAfdelingId)) return false;
      if (periodeBulan && c.tanggal_aktivitas && !c.tanggal_aktivitas.startsWith(periodeBulan)) return false;
      return true;
    });
  }, [catatanList, selectedKebunId, selectedAfdelingId, periodeBulan]);

  const stats = useMemo(() => {
    const totalKg = panenLogs.reduce((acc, item) => acc + (Number(item.volume_hasil) || 0), 0);
    const totalHk = panenLogs.reduce((acc, item) => acc + (Number(item.tenaga_kerja_hk) || 0), 0);
    const pekoArr = panenLogs.map((i) => Number(i.persen_peko)).filter((v) => Number.isFinite(v) && v > 0);
    const pusArr = panenLogs.map((i) => Number(i.pusingan_petik)).filter((v) => Number.isFinite(v) && v > 0);
    const avgPeko = pekoArr.length > 0 ? (pekoArr.reduce((a, b) => a + b, 0) / pekoArr.length).toFixed(1) : '-';
    const avgPusingan = pusArr.length > 0 ? Math.round(pusArr.reduce((a, b) => a + b, 0) / pusArr.length) : null;
    return { totalKg, totalHk, avgPeko, avgPusingan, count: panenLogs.length };
  }, [panenLogs]);

  return (
    <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942] flex flex-wrap items-center justify-between gap-4 text-xs">
      <div>
        <div className="font-bold text-white">Realisasi Panen dari Input Catatan Lapangan ({periodeBulan || 'Semua Periode'})</div>
        <div className="text-[11px] text-[#8B9BB4]">
          Terekam langsung dari form Operasional Inputer/Mandor ({stats.count} catatan panen)
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-5 font-mono">
        <div>
          <div className="text-[10px] text-[#8B9BB4] uppercase">Volume Tercatat</div>
          <div className="text-sm font-bold text-emerald-400">{stats.totalKg.toLocaleString('id-ID')} Kg</div>
        </div>
        <div>
          <div className="text-[10px] text-[#8B9BB4] uppercase">Tenaga Pemetik</div>
          <div className="text-sm font-bold text-white">{stats.totalHk} HK</div>
        </div>
        <div>
          <div className="text-[10px] text-[#8B9BB4] uppercase">Rata-rata Pusingan</div>
          <div className="text-sm font-bold text-sky-300">{stats.avgPusingan ? `H-${stats.avgPusingan}` : '-'}</div>
        </div>
        <div>
          <div className="text-[10px] text-[#8B9BB4] uppercase">Mutu Peko</div>
          <div className="text-sm font-bold text-amber-300">{stats.avgPeko !== '-' ? `${stats.avgPeko}%` : '-'}</div>
        </div>
      </div>
    </div>
  );
}

/** 2. MONITORING KESEHATAN TANAMAN (Sehat, Rawan, Sakit + Hama/Penyakit & Pemulihan) */
export function MonitoringKesehatanSection(props: SharedSubViewProps) {
  const { diagnoses } = useFilteredDiagnoses(props);
  const [statusFilter, setStatusFilter] = useState<'all' | 'normal' | 'high' | 'critical'>('all');
  const [commodityFilter, setCommodityFilter] = useState<'all' | CommodityKey>('all');
  const [diseaseFilterId, setDiseaseFilterId] = useState<string>('all');
  const [affectedDropdownOpen, setAffectedDropdownOpen] = useState(false);
  const [affectedBlockSearch, setAffectedBlockSearch] = useState('');
  const [modalDiseaseBlock, setModalDiseaseBlock] = useState<{
    blokName: string;
    afdelingName: string;
    luasHa: number;
    featId: number;
    layerId: number;
    resolved: ResolvedBlockDisease;
  } | null>(null);
  const [healthTab, setHealthTab] = useState<'grafik' | 'tabel'>('grafik');
  const [healthPage, setHealthPage] = useState(1);

  const activeKebunObj = useMemo(
    () =>
      props.selectedKebunId
        ? props.kebunList.find((k) => Number(k.id) === Number(props.selectedKebunId))
        : props.kebunList[0],
    [props.kebunList, props.selectedKebunId]
  );

  const blockDiseaseMap = useMemo(() => {
    const map = new Map<number, ResolvedBlockDisease | null>();
    for (const d of diagnoses) {
      const resolved = resolveBlockDisease({
        featId: d.featId,
        blokName: d.blokName,
        healthTier: d.healthDiagnosis.tier,
        ndvi: d.ndvi,
        soilMoisture: d.soilMoisture,
        komoditasHint: activeKebunObj?.komoditas,
        perusahaanHint: activeKebunObj?.perusahaan,
        namaKebunHint: activeKebunObj?.nama_kebun,
        catatanList: props.catatanList,
        kendalaList: props.kendalaList,
      });
      map.set(d.featId, resolved);
    }
    return map;
  }, [diagnoses, activeKebunObj, props.catatanList, props.kendalaList]);

  const diseaseCountsById = useMemo(() => {
    const counts = new Map<string, number>();
    for (const res of blockDiseaseMap.values()) {
      if (res) counts.set(res.disease.id, (counts.get(res.disease.id) || 0) + 1);
    }
    return counts;
  }, [blockDiseaseMap]);

  const preferredCommodities = useMemo(
    () =>
      resolveCommodityKeysFromHint(
        activeKebunObj?.komoditas,
        activeKebunObj?.perusahaan,
        activeKebunObj?.nama_kebun
      ),
    [activeKebunObj]
  );

  const visibleCatalogDiseases = useMemo(() => {
    if (commodityFilter !== 'all') {
      return PLANT_DISEASE_CATALOG.filter((d) => d.komoditas === commodityFilter);
    }
    return PLANT_DISEASE_CATALOG.filter((d) => preferredCommodities.includes(d.komoditas));
  }, [commodityFilter, preferredCommodities]);

  const activeGuideDisease: PlantDiseaseEntry | null = useMemo(() => {
    if (diseaseFilterId !== 'all') {
      return PLANT_DISEASE_CATALOG.find((d) => d.id === diseaseFilterId) || null;
    }
    const topDetected = visibleCatalogDiseases
      .slice()
      .sort((a, b) => (diseaseCountsById.get(b.id) || 0) - (diseaseCountsById.get(a.id) || 0))[0];
    return topDetected || visibleCatalogDiseases[0] || PLANT_DISEASE_CATALOG[0];
  }, [diseaseFilterId, visibleCatalogDiseases, diseaseCountsById]);

  const handleSelectDiseaseFilter = (nextDiseaseId: string) => {
    setDiseaseFilterId(nextDiseaseId);
    setAffectedDropdownOpen(false);
    setAffectedBlockSearch('');
    setHealthPage(1);
    if (nextDiseaseId === 'all') {
      props.onHighlightDiseaseBlocks?.(null, null);
      return;
    }
    const disease = PLANT_DISEASE_CATALOG.find((d) => d.id === nextDiseaseId);
    const matching = diagnoses.filter((d) => blockDiseaseMap.get(d.featId)?.disease.id === nextDiseaseId);
    props.onHighlightDiseaseBlocks?.(
      matching.map((m) => m.featId),
      disease ? `${disease.nama} (${matching.length} blok)` : null
    );
    if (matching.length > 0) {
      props.onFocusFeatureOnMap(matching[0].featId, matching[0].layerId);
    }
  };

  const healthCounts = useMemo(() => {
    let sehat = 0;
    let rawan = 0;
    let sakit = 0;
    for (const d of diagnoses) {
      if (d.healthDiagnosis.tier === 'critical') sakit++;
      else if (d.healthDiagnosis.tier === 'high') rawan++;
      else sehat++;
    }
    return { sehat, rawan, sakit, total: diagnoses.length };
  }, [diagnoses]);

  const scopedHealthLogs = useMemo(() => {
    return props.catatanList.filter((c) => {
      const isHealth =
        (c.kategori_aktivitas || '').toLowerCase() === 'hama_penyakit' ||
        (c.kondisi_tanaman && c.kondisi_tanaman !== 'sehat');
      if (!isHealth) return false;
      if (props.selectedKebunId && c.kebun_id && Number(c.kebun_id) !== Number(props.selectedKebunId)) return false;
      if (props.selectedAfdelingId && c.afdeling_id && Number(c.afdeling_id) !== Number(props.selectedAfdelingId)) return false;
      return true;
    });
  }, [props.catatanList, props.selectedKebunId, props.selectedAfdelingId]);

  const scopedKendala = useMemo(() => {
    return props.kendalaList.filter((k) => {
      if (props.selectedKebunId && k.kebun_id && Number(k.kebun_id) !== Number(props.selectedKebunId)) return false;
      if (props.selectedAfdelingId && k.afdeling_id && Number(k.afdeling_id) !== Number(props.selectedAfdelingId)) return false;
      return true;
    });
  }, [props.kendalaList, props.selectedKebunId, props.selectedAfdelingId]);

  const issueBreakdown = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of scopedHealthLogs) {
      const key = c.jenis_hama_penyakit || (c.kondisi_tanaman || 'Gangguan Vegetasi').replace(/_/g, ' ');
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    for (const k of scopedKendala) {
      const key = k.kategori_kendala.replace(/_/g, ' ');
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    if (counts.size === 0) {
      for (const d of diagnoses) {
        if (d.healthDiagnosis.tier !== 'normal') {
          const label = d.ndvi < 0.6 ? 'Penurunan Vigor Tajuk (NDVI)' : 'Stres Lingkungan / Rotasi';
          counts.set(label, (counts.get(label) || 0) + 1);
        }
      }
    }
    return Array.from(counts.entries())
      .map(([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [scopedHealthLogs, scopedKendala, diagnoses]);

  const filteredBlocks = useMemo(() => {
    const rank = { critical: 0, high: 1, normal: 2 };
    return diagnoses
      .filter((d) => {
        if (statusFilter !== 'all' && d.healthDiagnosis.tier !== statusFilter) return false;
        const resolved = blockDiseaseMap.get(d.featId);
        if (diseaseFilterId !== 'all') {
          return resolved?.disease.id === diseaseFilterId;
        }
        if (commodityFilter !== 'all') {
          return !resolved || resolved.disease.komoditas === commodityFilter;
        }
        return true;
      })
      .sort((a, b) => rank[a.healthDiagnosis.tier] - rank[b.healthDiagnosis.tier]);
  }, [diagnoses, statusFilter, blockDiseaseMap, diseaseFilterId, commodityFilter]);

  // Grafik Gabungan: Tren Kenaikan/Penurunan Skor Kesehatan (0-100) vs Kerajinan Perawatan (Pupuk, Siram, Rawat)
  const careHealthAnalytics = useMemo(() => {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const baseYM = /^\d{4}-\d{2}$/.test(props.periodeBulan) ? props.periodeBulan : '2026-12';
    const [endY, endM] = baseYM.split('-').map(Number);

    const months: { ym: string; label: string }[] = [];
    for (let offset = 5; offset >= 0; offset--) {
      const totalM = endY * 12 + (endM - 1) - offset;
      const y = Math.floor(totalM / 12);
      const m = (totalM % 12) + 1;
      months.push({
        ym: `${y}-${String(m).padStart(2, '0')}`,
        label: monthNames[m - 1],
      });
    }

    const scopedAllLogs = props.catatanList.filter((c) => {
      if (props.selectedKebunId && c.kebun_id && Number(c.kebun_id) !== Number(props.selectedKebunId)) return false;
      if (props.selectedAfdelingId && c.afdeling_id && Number(c.afdeling_id) !== Number(props.selectedAfdelingId)) return false;
      return true;
    });

    const calcBlockHealthScore = (d: BlockRiskDiagnosis) =>
      d.healthDiagnosis.tier === 'normal' ? 92 : d.healthDiagnosis.tier === 'high' ? 62 : 34;

    const currentAvgHealth =
      diagnoses.length > 0
        ? Math.round(diagnoses.reduce((acc, d) => acc + calcBlockHealthScore(d), 0) / diagnoses.length)
        : 78;

    const wellCared = diagnoses.filter((d) => d.hariSejakRawat <= 14);
    const neglected = diagnoses.filter((d) => d.hariSejakRawat > 14);
    const avgWellCaredScore =
      wellCared.length > 0
        ? Math.round(wellCared.reduce((acc, d) => acc + calcBlockHealthScore(d), 0) / wellCared.length)
        : 90;
    const avgNeglectedScore =
      neglected.length > 0
        ? Math.round(neglected.reduce((acc, d) => acc + calcBlockHealthScore(d), 0) / neglected.length)
        : 58;

    let runningScore = Math.max(40, Math.min(92, currentAvgHealth - 6));
    const series = months.map((m, idx) => {
      const mLogs = scopedAllLogs.filter((c) => (c.tanggal_aktivitas || '').startsWith(m.ym));
      const pupuk = mLogs.filter((c) => (c.kategori_aktivitas || '').toLowerCase() === 'pemupukan').length;
      const siram = mLogs.filter((c) => (c.kategori_aktivitas || '').toLowerCase() === 'penyiraman').length;
      const rawat = mLogs.filter((c) =>
        ['pemeliharaan', 'pangkas', 'pengolahan_tanah'].includes((c.kategori_aktivitas || '').toLowerCase())
      ).length;
      const gangguan = mLogs.filter(
        (c) => (c.kategori_aktivitas || '').toLowerCase() === 'hama_penyakit' || (c.kondisi_tanaman && c.kondisi_tanaman !== 'sehat')
      ).length;

      const totalCare = pupuk + siram + rawat;
      const careBoost = pupuk * 3.5 + siram * 2.5 + rawat * 2.0 - gangguan * 4.0;
      if (idx === months.length - 1) {
        runningScore = Math.max(25, Math.min(98, Math.round(currentAvgHealth + Math.min(6, careBoost * 0.4))));
      } else {
        runningScore = Math.max(
          30,
          Math.min(96, Math.round(runningScore + (totalCare > 0 ? Math.min(7, careBoost) : -1.5)))
        );
      }

      return {
        ym: m.ym,
        label: m.label,
        pupuk,
        siram,
        rawat,
        totalCare,
        healthScore: runningScore,
      };
    });

    const maxCare = Math.max(4, ...series.map((s) => s.totalCare));
    const latest = series[series.length - 1];
    const prev = series[series.length - 2];
    const delta = latest && prev ? latest.healthScore - prev.healthScore : 0;

    return {
      series,
      maxCare,
      delta,
      currentScore: latest?.healthScore ?? currentAvgHealth,
      wellCaredCount: wellCared.length,
      neglectedCount: neglected.length,
      avgWellCaredScore,
      avgNeglectedScore,
      totalPupuk6m: series.reduce((a, b) => a + b.pupuk, 0),
      totalSiram6m: series.reduce((a, b) => a + b.siram, 0),
      totalRawat6m: series.reduce((a, b) => a + b.rawat, 0),
    };
  }, [props.periodeBulan, props.catatanList, props.selectedKebunId, props.selectedAfdelingId, diagnoses]);

  const totalPctBase = Math.max(1, healthCounts.total);

  return (
    <div className="space-y-4 w-full">
      {/* BARIS ATAS: PETA (KIRI 8 KOL) SEJAJAR FILTER + 4 KPI KESEHATAN (KANAN 4 KOL) */}
      <div className={props.topLeftMap ? 'grid grid-cols-1 2xl:grid-cols-12 gap-3.5 sm:gap-4 items-start' : 'space-y-3.5'}>
        {props.topLeftMap}
        <div className={props.topLeftMap ? '2xl:col-span-4 min-w-0 space-y-3.5' : 'space-y-3.5'}>
          {props.filterBar}
          {/* 4 Kartu KPI Kesehatan */}
          <div className="grid grid-cols-2 lg:grid-cols-4 2xl:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setStatusFilter('normal')}
          className={`text-left p-4 rounded-2xl bg-[#0D1322] border transition cursor-pointer ${
            statusFilter === 'normal' ? 'border-emerald-400' : 'border-[#1E2942] hover:border-emerald-500/40'
          }`}
        >
          <div className="text-xs font-semibold text-emerald-300">Blok Sehat</div>
          <div className="text-2xl font-black text-emerald-400 mt-1 font-mono">{healthCounts.sehat}</div>
          <div className="text-[11px] text-[#8B9BB4] mt-1">
            {((healthCounts.sehat / totalPctBase) * 100).toFixed(1)}% dari {healthCounts.total} blok
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('high')}
          className={`text-left p-4 rounded-2xl bg-[#0D1322] border transition cursor-pointer ${
            statusFilter === 'high' ? 'border-orange-400' : 'border-[#1E2942] hover:border-orange-500/40'
          }`}
        >
          <div className="text-xs font-semibold text-orange-300">Blok Rawan</div>
          <div className="text-2xl font-black text-orange-400 mt-1 font-mono">{healthCounts.rawan}</div>
          <div className="text-[11px] text-[#8B9BB4] mt-1">
            Gejala awal hama / stres air / terlambat rawat &gt;14 hari
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('critical')}
          className={`text-left p-4 rounded-2xl bg-[#0D1322] border transition cursor-pointer ${
            statusFilter === 'critical' ? 'border-rose-400' : 'border-[#1E2942] hover:border-rose-500/40'
          }`}
        >
          <div className="text-xs font-semibold text-rose-300">Blok Sakit</div>
          <div className="text-2xl font-black text-rose-400 mt-1 font-mono">{healthCounts.sakit}</div>
          <div className="text-[11px] text-[#8B9BB4] mt-1">
            Prioritas pemulihan intensif &amp; sanitasi
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className="text-left p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942] hover:border-purple-400/50 transition cursor-pointer"
        >
          <div className="text-xs font-semibold text-purple-300">Laporan Kendala &amp; Hama</div>
          <div className="text-2xl font-black text-purple-300 mt-1 font-mono">
            {scopedKendala.length + scopedHealthLogs.length}
          </div>
          <div className="text-[11px] text-[#8B9BB4] mt-1">
            {scopedKendala.length} kendala spasial · {scopedHealthLogs.length} catatan proteksi
          </div>
        </button>
      </div>

      {/* Strip Ringkas Dampak Perawatan (Menyamakan Keseimbangan Kolom Kanan dengan Produksi) */}
      <div className="p-3.5 rounded-2xl bg-[#0D1322] border border-[#1E2942] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <div className="font-bold text-white">Ringkasan Skor &amp; Dampak Perawatan</div>
          <div className="text-[11px] text-[#8B9BB4]">
            Skor kesehatan rata-rata blok rajin dirawat vs jarang dirawat
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono">
          <div>
            <div className="text-[10px] text-[#8B9BB4] uppercase">Skor Kebun</div>
            <div className="text-sm font-bold text-emerald-400">{careHealthAnalytics.currentScore}/100</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8B9BB4] uppercase">Rajin (&le;14H)</div>
            <div className="text-sm font-bold text-white">{careHealthAnalytics.avgWellCaredScore}/100</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8B9BB4] uppercase">Jarang (&gt;14H)</div>
            <div className="text-sm font-bold text-orange-400">{careHealthAnalytics.avgNeglectedScore}/100</div>
          </div>
        </div>
      </div>
        </div>
      </div>

      {/* FILTER PENYAKIT PER KOMODITAS (7 KOMODITAS · 35 PENYAKIT RESMI PT RPN) + PANDUAN PENCEGAHAN & PENYEMBUHAN */}
      <div className="p-4 sm:p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2942] pb-3">
          <div>
            <h3 className="text-sm font-bold text-white">
              Filter Sebaran Penyakit Komoditas &amp; Panduan Pengendalian (35 Penyakit PT RPN)
            </h3>
            <p className="text-[11px] text-[#8B9BB4]">
              Pilih komoditas atau penyakit untuk menyaring blok, menyorot sebaran di peta atas, dan melihat cara pencegahan serta penyembuhannya
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={commodityFilter}
              onChange={(e) => {
                const next = e.target.value as 'all' | CommodityKey;
                setCommodityFilter(next);
                handleSelectDiseaseFilter('all');
              }}
              aria-label="Filter Komoditas Penyakit"
              className="bg-[#131D31] border border-[#23334D] focus:border-emerald-400 rounded-xl px-3 py-1.5 text-xs text-white font-semibold"
            >
              <option value="all">Sesuai Kebun Aktif ({preferredCommodities.map((k) => k.toUpperCase()).join(' & ')})</option>
              {COMMODITY_DISEASE_GROUPS.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.groupLabel} (5 Penyakit)
                </option>
              ))}
            </select>
            {diseaseFilterId !== 'all' && (
              <button
                type="button"
                onClick={() => handleSelectDiseaseFilter('all')}
                className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-[11px] font-bold text-rose-300 cursor-pointer"
              >
                Reset Filter Penyakit
              </button>
            )}
          </div>
        </div>

        {/* Chip 5 Penyakit per Komoditas + Jumlah Blok Terdampak */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleSelectDiseaseFilter('all')}
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
              diseaseFilterId === 'all'
                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                : 'bg-[#131D31] border-[#23334D] text-slate-300 hover:text-white'
            }`}
          >
            Semua Penyakit ({Array.from(blockDiseaseMap.values()).filter(Boolean).length} blok terindikasi)
          </button>
          {visibleCatalogDiseases.map((dis) => {
            const cnt = diseaseCountsById.get(dis.id) || 0;
            const isSelected = diseaseFilterId === dis.id;
            return (
              <button
                key={dis.id}
                type="button"
                onClick={() => handleSelectDiseaseFilter(isSelected ? 'all' : dis.id)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer flex items-center gap-2 ${
                  isSelected
                    ? 'bg-rose-500/20 border-rose-400 text-rose-200 shadow-xs'
                    : cnt > 0
                    ? 'bg-[#131D31] border-amber-500/40 text-slate-100 hover:border-amber-400'
                    : 'bg-[#101829] border-[#1E2942] text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{dis.nama}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/30 text-slate-300">
                  {dis.komoditasLabel} · {cnt}
                </span>
              </button>
            );
          })}
        </div>

        {/* Panel Panduan Cara Mencegah & Menyembuhkan Penyakit Aktif */}
        {activeGuideDisease && (
          <div className="p-4 rounded-xl bg-[#080E1A] border border-[#1E2942] space-y-3 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#1E2942] pb-2.5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-[10px] font-bold text-sky-300">
                    {activeGuideDisease.komoditasLabel} · {activeGuideDisease.lembaga}
                  </span>
                  <h4 className="text-sm font-bold text-white">{activeGuideDisease.nama}</h4>
                </div>
                <div className="text-[11px] text-amber-300/90 italic mt-0.5">
                  Patogen / Penyebab: {activeGuideDisease.patogen}
                </div>
                <p className="text-[11px] text-slate-300 mt-1">
                  <strong className="text-white">Gejala Kunci:</strong> {activeGuideDisease.gejalaKunci}
                </p>
              </div>
              {(() => {
                const affectedForActive = diagnoses.filter(
                  (d) => blockDiseaseMap.get(d.featId)?.disease.id === activeGuideDisease.id
                );
                const q = affectedBlockSearch.trim().toLowerCase();
                const matchedAffected = q
                  ? affectedForActive.filter(
                      (b) =>
                        b.blokName.toLowerCase().includes(q) ||
                        b.afdelingName.toLowerCase().includes(q)
                    )
                  : affectedForActive;

                return (
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      disabled={affectedForActive.length === 0}
                      onClick={() => setAffectedDropdownOpen((prev) => !prev)}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 font-mono text-[11px] font-bold text-rose-200 flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition"
                      title={
                        affectedForActive.length > 0
                          ? 'Klik untuk memilih & mencari blok terdampak'
                          : 'Belum ada blok terdampak penyakit ini'
                      }
                    >
                      <span>{affectedForActive.length} Blok Terdampak</span>
                      <span className="text-[10px]">{affectedDropdownOpen ? '▲' : '▼'}</span>
                    </button>

                    {affectedDropdownOpen && affectedForActive.length > 0 && (
                      <div className="absolute right-0 mt-1.5 w-72 sm:w-80 rounded-xl bg-[#0D1322] border border-[#23334D] shadow-2xl z-40 overflow-hidden">
                        <div className="p-2 border-b border-[#1E2942] bg-[#0A1120] flex items-center gap-1.5">
                          <input
                            type="text"
                            autoFocus
                            value={affectedBlockSearch}
                            onChange={(e) => setAffectedBlockSearch(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setAffectedDropdownOpen(false);
                            }}
                            placeholder="Cari nama blok / afdeling..."
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#131D31] border border-[#23334D] focus:border-rose-400 text-[11px] text-white placeholder:text-slate-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setAffectedDropdownOpen(false)}
                            className="w-7 h-7 rounded-lg bg-[#131D31] hover:bg-white/10 text-slate-400 hover:text-white text-xs font-bold cursor-pointer shrink-0"
                            aria-label="Tutup daftar blok"
                          >
                            ✕
                          </button>
                        </div>

                        <div className="max-h-56 overflow-y-auto divide-y divide-[#1E2942]/80">
                          {matchedAffected.length === 0 ? (
                            <div className="py-5 text-center text-[11px] text-[#8B9BB4]">
                              Blok &ldquo;{affectedBlockSearch}&rdquo; tidak ditemukan.
                            </div>
                          ) : (
                            matchedAffected.map((b) => {
                              const resolved = blockDiseaseMap.get(b.featId);
                              const isCritical = b.healthDiagnosis.tier === 'critical';
                              return (
                                <button
                                  key={b.featId}
                                  type="button"
                                  onClick={() => {
                                    props.onFocusFeatureOnMap(b.featId, b.layerId);
                                    setAffectedDropdownOpen(false);
                                  }}
                                  className="w-full px-3 py-2 text-left hover:bg-[#131E33] flex items-center justify-between gap-2 transition cursor-pointer"
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold text-white truncate">{b.blokName}</div>
                                    <div className="text-[10px] text-[#8B9BB4] truncate">
                                      {b.afdelingName} · {b.luasHa} Ha ·{' '}
                                      {resolved?.source === 'laporan_lapangan' ? 'Laporan' : 'Indikasi'}
                                    </div>
                                  </div>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold border shrink-0 ${
                                      isCritical
                                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                        : 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                                    }`}
                                  >
                                    {isCritical ? 'Sakit' : 'Rawan'}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-emerald-950/20 border border-emerald-500/30 space-y-1.5">
                <div className="font-bold text-emerald-300">Cara Pencegahan (Preventif)</div>
                <ul className="list-disc pl-4 space-y-1 text-[11.5px] text-slate-200 leading-relaxed">
                  {activeGuideDisease.pencegahan.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/30 space-y-1.5">
                <div className="font-bold text-amber-300">Cara Penyembuhan &amp; Pengendalian (Kuratif)</div>
                <ul className="list-disc pl-4 space-y-1 text-[11.5px] text-slate-200 leading-relaxed">
                  {activeGuideDisease.penyembuhan.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* BARIS BAWAH FULL-WIDTH: 2 TAB ANALISIS & GRAFIK vs DAFTAR BLOK */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="inline-flex rounded-xl bg-[#0D1322] p-1 border border-[#1E2942] text-xs">
          <button
            type="button"
            onClick={() => setHealthTab('grafik')}
            className={`px-3.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
              healthTab === 'grafik'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            Analisis &amp; Grafik Kesehatan
          </button>
          <button
            type="button"
            onClick={() => setHealthTab('tabel')}
            className={`px-3.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
              healthTab === 'tabel'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            Daftar Kesehatan &amp; Pemulihan ({filteredBlocks.length})
          </button>
        </div>
        <span className="text-[11px] text-[#8B9BB4]">
          Klik kartu KPI di kanan atas untuk memfilter status, atau klik baris blok untuk fokus peta
        </span>
      </div>

      {/* TAB 1: GRAFIK GABUNGAN + PROPORSI & SEBARAN GANGGUAN (FULL-WIDTH) */}
      {healthTab === 'grafik' && (
        <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2942] pb-3">
          <div>
            <h3 className="text-sm font-bold text-white">
              Analisis Tren Kesehatan vs Kerajinan Perawatan Kebun (6 Bulan)
            </h3>
            <p className="text-[11px] text-[#8B9BB4]">
              Batang menunjukkan aktivitas perawatan (Pupuk, Siram, Rawat/Pangkas), garis menunjukkan kenaikan/penurunan Skor Kesehatan (0-100)
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span
              className={`px-2.5 py-1 rounded-lg font-mono font-bold border ${
                careHealthAnalytics.delta >= 0
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : 'bg-rose-500/15 text-rose-300 border-rose-500/35'
              }`}
            >
              Skor {careHealthAnalytics.currentScore}/100 ({careHealthAnalytics.delta >= 0 ? `+${careHealthAnalytics.delta}` : careHealthAnalytics.delta} poin)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Grafik Gabungan SVG (Bar Perawatan + Garis Skor Kesehatan) */}
          <div className="lg:col-span-8 bg-[#080E1A] border border-[#1E2942] rounded-xl p-3.5 flex flex-col justify-between">
            <div className="relative h-52 w-full">
              <svg viewBox="0 0 600 200" className="w-full h-full overflow-visible" role="img" aria-label="Grafik tren kesehatan vs perawatan">
                {/* Grid horizontal */}
                {[0, 25, 50, 75, 100].map((v) => {
                  const y = 170 - (v / 100) * 145;
                  return (
                    <g key={v}>
                      <line x1="34" y1={y} x2="585" y2={y} stroke="#1E2942" strokeDasharray="3 3" strokeWidth="1" />
                      <text x="26" y={y + 3} textAnchor="end" fill="#64748B" fontSize="9.5" fontFamily="monospace">
                        {v}
                      </text>
                    </g>
                  );
                })}

                {/* Batang Perawatan (Pupuk, Siram, Rawat) */}
                {careHealthAnalytics.series.map((s, idx) => {
                  const cx = 75 + idx * 92;
                  const barW = 28;
                  const totalH = (s.totalCare / careHealthAnalytics.maxCare) * 120;
                  const hPupuk = s.totalCare > 0 ? (s.pupuk / s.totalCare) * totalH : 0;
                  const hSiram = s.totalCare > 0 ? (s.siram / s.totalCare) * totalH : 0;
                  const hRawat = s.totalCare > 0 ? (s.rawat / s.totalCare) * totalH : 0;
                  return (
                    <g key={s.ym}>
                      {hRawat > 0 && (
                        <rect
                          x={cx - barW / 2}
                          y={170 - hRawat}
                          width={barW}
                          height={hRawat}
                          rx="3"
                          fill="#0EA5E9"
                          opacity="0.72"
                        />
                      )}
                      {hSiram > 0 && (
                        <rect
                          x={cx - barW / 2}
                          y={170 - hRawat - hSiram}
                          width={barW}
                          height={hSiram}
                          rx="3"
                          fill="#38BDF8"
                          opacity="0.85"
                        />
                      )}
                      {hPupuk > 0 && (
                        <rect
                          x={cx - barW / 2}
                          y={170 - hRawat - hSiram - hPupuk}
                          width={barW}
                          height={hPupuk}
                          rx="3"
                          fill="#A855F7"
                          opacity="0.85"
                        />
                      )}
                      <text x={cx} y="188" textAnchor="middle" fill="#94A3B8" fontSize="10.5" fontFamily="monospace">
                        {s.label}
                      </text>
                    </g>
                  );
                })}

                {/* Garis Tren Skor Kesehatan (0-100) */}
                <polyline
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={careHealthAnalytics.series
                    .map((s, idx) => `${75 + idx * 92},${170 - (s.healthScore / 100) * 145}`)
                    .join(' ')}
                />

                {/* Titik & Nilai Skor Kesehatan */}
                {careHealthAnalytics.series.map((s, idx) => {
                  const cx = 75 + idx * 92;
                  const cy = 170 - (s.healthScore / 100) * 145;
                  return (
                    <g key={`pt-${s.ym}`}>
                      <circle cx={cx} cy={cy} r="5" fill="#10B981" stroke="#080E1A" strokeWidth="2" />
                      <text
                        x={cx}
                        y={cy - 10}
                        textAnchor="middle"
                        fill="#34D399"
                        fontSize="10"
                        fontWeight="bold"
                        fontFamily="monospace"
                      >
                        {s.healthScore}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-2 text-[11px] text-slate-300 border-t border-[#1E2942]/60">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-emerald-400" />
                Skor Kesehatan (0-100)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-purple-500" />
                Pemupukan ({careHealthAnalytics.totalPupuk6m}x)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-400" />
                Penyiraman ({careHealthAnalytics.totalSiram6m}x)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-600" />
                Rawat / Pangkas ({careHealthAnalytics.totalRawat6m}x)
              </span>
            </div>
          </div>

          {/* Panel Indikator Pengaruh Kerajinan Perawatan */}
          <div className="lg:col-span-4 space-y-2.5 flex flex-col justify-between text-xs">
            <div className="p-3.5 rounded-xl bg-[#131D31] border border-emerald-500/30 space-y-1">
              <div className="text-[11px] font-semibold text-emerald-300">Blok Rajin Dirawat (&le;14 Hari)</div>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-black text-emerald-400 font-mono">
                  {careHealthAnalytics.avgWellCaredScore}/100
                </span>
                <span className="text-[11px] text-slate-300 font-mono">
                  {careHealthAnalytics.wellCaredCount} blok
                </span>
              </div>
              <p className="text-[11px] text-[#8B9BB4]">
                Rutin dipupuk, disiram, dan dirawat menjaga vigor daun serta menekan serangan hama.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#131D31] border border-orange-500/30 space-y-1">
              <div className="text-[11px] font-semibold text-orange-300">Blok Jarang Dirawat (&gt;14 Hari)</div>
              <div className="flex items-baseline justify-between">
                <span className="text-xl font-black text-orange-400 font-mono">
                  {careHealthAnalytics.avgNeglectedScore}/100
                </span>
                <span className="text-[11px] text-slate-300 font-mono">
                  {careHealthAnalytics.neglectedCount} blok
                </span>
              </div>
              <p className="text-[11px] text-[#8B9BB4]">
                Keterlambatan pemeliharaan menurunkan skor kesehatan sebesar{' '}
                <strong className="text-rose-300">
                  -{Math.max(0, careHealthAnalytics.avgWellCaredScore - careHealthAnalytics.avgNeglectedScore)} poin
                </strong>
                .
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#101726] border border-[#1E2942] text-[11px] text-slate-300">
              Dampak Perawatan:{' '}
              <strong className="text-white">
                {careHealthAnalytics.delta >= 0
                  ? 'Tren kesehatan kebun membaik seiring frekuensi pemupukan dan pemeliharaan aktif.'
                  : 'Tren kesehatan menurun; tingkatkan frekuensi pemupukan, penyiraman, dan sanitasi blok.'}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Grafik Proporsi Kesehatan & Sebaran Jenis Gangguan */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-4">
          <div className="flex items-center justify-between border-b border-[#1E2942] pb-3">
            <div>
              <h3 className="text-sm font-bold text-white">Proporsi Status Kesehatan Tanaman</h3>
              <p className="text-[11px] text-[#8B9BB4]">Klasifikasi 3 tingkat murni: Sehat, Rawan, Sakit</p>
            </div>
            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="text-[11px] text-sky-300 font-semibold cursor-pointer"
              >
                Tampilkan Semua
              </button>
            )}
          </div>

          <div className="h-4 w-full rounded-full overflow-hidden bg-[#131D31] flex">
            <div
              className="bg-emerald-500 transition-all"
              style={{ width: `${(healthCounts.sehat / totalPctBase) * 100}%` }}
              title={`Sehat: ${healthCounts.sehat}`}
            />
            <div
              className="bg-orange-500 transition-all"
              style={{ width: `${(healthCounts.rawan / totalPctBase) * 100}%` }}
              title={`Rawan: ${healthCounts.rawan}`}
            />
            <div
              className="bg-rose-500 transition-all"
              style={{ width: `${(healthCounts.sakit / totalPctBase) * 100}%` }}
              title={`Sakit: ${healthCounts.sakit}`}
            />
          </div>

          <div className="space-y-2 text-xs">
            {[
              { key: 'normal' as const, label: 'Sehat', count: healthCounts.sehat, dot: 'bg-emerald-500' },
              { key: 'high' as const, label: 'Rawan', count: healthCounts.rawan, dot: 'bg-orange-500' },
              { key: 'critical' as const, label: 'Sakit', count: healthCounts.sakit, dot: 'bg-rose-500' },
            ].map((row) => (
              <button
                key={row.key}
                type="button"
                onClick={() => setStatusFilter((prev) => (prev === row.key ? 'all' : row.key))}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border transition cursor-pointer ${
                  statusFilter === row.key
                    ? 'bg-[#17243D] border-sky-400'
                    : 'bg-[#131D31] border-[#1E2942] hover:border-slate-600'
                }`}
              >
                <span className="flex items-center gap-2 font-semibold text-white">
                  <span className={`w-2.5 h-2.5 rounded-full ${row.dot}`} />
                  {row.label}
                </span>
                <span className="font-mono font-bold text-slate-200">
                  {row.count} blok ({((row.count / totalPctBase) * 100).toFixed(1)}%)
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-3">
          <div className="border-b border-[#1E2942] pb-3">
            <h3 className="text-sm font-bold text-white">Sebaran Faktor Hama, Penyakit &amp; Kendala</h3>
            <p className="text-[11px] text-[#8B9BB4]">
              Agregasi dari input Catatan Lapangan, Digitasi Kendala Peta, dan indeks vegetasi NDVI
            </p>
          </div>
          {issueBreakdown.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#8B9BB4]">
              Seluruh blok dalam kondisi sehat, belum ditemukan laporan serangan hama atau kendala aktif.
            </div>
          ) : (
            <div className="space-y-2.5 pt-1">
              {issueBreakdown.map((item) => {
                const maxCnt = Math.max(1, issueBreakdown[0].count);
                const pct = Math.round((item.count / maxCnt) * 100);
                return (
                  <div key={item.label} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-200 capitalize">{item.label}</span>
                      <span className="font-mono font-bold text-rose-300">{item.count} kejadian/blok</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#131D31] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-rose-500"
                        style={{ width: `${Math.max(10, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
        </div>
      )}

      {/* TAB 2: TABEL DIAGNOSA KESEHATAN & RENCANA PEMULIHAN PER BLOK (FULL-WIDTH) */}
      {healthTab === 'tabel' && (
      <div className="bg-[#0D1322] border border-[#1E2942] rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[#1E2942] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">Daftar Kesehatan &amp; Pemulihan Blok</h3>
            <p className="text-[11px] text-[#8B9BB4]">
              Klik baris blok untuk melompat langsung ke poligon blok di peta atas
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-300">{filteredBlocks.length} blok</span>
            <button
              type="button"
              disabled={filteredBlocks.length === 0}
              onClick={() =>
                exportRowsToCsv(
                  'monitoring-kesehatan-blok',
                  [
                    { key: 'blok', label: 'Blok' },
                    { key: 'afdeling', label: 'Afdeling' },
                    { key: 'luas_ha', label: 'Luas (Ha)' },
                    { key: 'status', label: 'Status Kesehatan' },
                    { key: 'penyakit', label: 'Penyakit Terdeteksi' },
                    { key: 'patogen', label: 'Patogen / Penyebab' },
                    { key: 'sumber', label: 'Sumber Deteksi' },
                    { key: 'ndvi', label: 'NDVI' },
                    { key: 'sm', label: 'Kelembaban Tanah' },
                    { key: 'pencegahan', label: 'Pencegahan Utama' },
                    { key: 'penyembuhan', label: 'Penyembuhan Utama' },
                  ],
                  filteredBlocks.map((d) => {
                    const res = blockDiseaseMap.get(d.featId);
                    return {
                      blok: d.blokName,
                      afdeling: d.afdelingName,
                      luas_ha: d.luasHa,
                      status:
                        d.healthDiagnosis.tier === 'critical'
                          ? 'Sakit'
                          : d.healthDiagnosis.tier === 'high'
                          ? 'Rawan'
                          : 'Sehat',
                      penyakit: res ? res.disease.nama : 'Sehat / Tidak terdeteksi',
                      patogen: res ? res.disease.patogen : '-',
                      sumber: res
                        ? res.source === 'laporan_lapangan'
                          ? 'Laporan Lapangan'
                          : 'Indikasi Prediktif'
                        : '-',
                      ndvi: d.ndvi.toFixed(2),
                      sm: d.soilMoisture.toFixed(2),
                      pencegahan: res ? res.disease.pencegahan[0] : 'Pertahankan pemantauan rutin',
                      penyembuhan: res ? res.disease.penyembuhan[0] : '-',
                    };
                  })
                )
              }
              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-bold text-emerald-300 cursor-pointer disabled:opacity-40"
            >
              Export CSV (Excel)
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#131D31] text-[#8B9BB4] text-[10px] font-bold uppercase border-b border-[#1E2942]">
                <th className="py-2.5 px-4">Blok &amp; Afdeling</th>
                <th className="py-2.5 px-4">Status Kesehatan</th>
                <th className="py-2.5 px-4">Penyakit &amp; Patogen</th>
                <th className="py-2.5 px-4">NDVI &amp; Kelembaban</th>
                <th className="py-2.5 px-4">Tindakan Pemulihan</th>
                <th className="py-2.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2942]">
              {filteredBlocks
                .slice(
                  (Math.min(healthPage, Math.max(1, Math.ceil(filteredBlocks.length / SUB_TABLE_PAGE_SIZE))) - 1) *
                    SUB_TABLE_PAGE_SIZE,
                  Math.min(healthPage, Math.max(1, Math.ceil(filteredBlocks.length / SUB_TABLE_PAGE_SIZE))) *
                    SUB_TABLE_PAGE_SIZE
                )
                .map((d) => {
                const hd = d.healthDiagnosis;
                const resolvedDis = blockDiseaseMap.get(d.featId);
                const label = hd.tier === 'critical' ? 'Sakit' : hd.tier === 'high' ? 'Rawan' : 'Sehat';
                const badgeCls =
                  hd.tier === 'critical'
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                    : hd.tier === 'high'
                    ? 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
                return (
                  <tr
                    key={d.featId}
                    onClick={() => props.onFocusFeatureOnMap(d.featId, d.layerId)}
                    className="hover:bg-[#131E33] cursor-pointer transition-colors"
                    title="Klik untuk mengarahkan peta ke blok ini"
                  >
                    <td className="py-3 px-4">
                      <div className="font-bold text-white">{d.blokName}</div>
                      <div className="text-[10.5px] text-[#8B9BB4]">
                        {d.afdelingName} · {d.luasHa} Ha
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${badgeCls}`}>
                        {label}
                      </span>
                    </td>
                    <td className="py-3 px-4 max-w-[230px]">
                      {resolvedDis ? (
                        <div className="space-y-0.5">
                          <div className="font-bold text-rose-300">{resolvedDis.disease.nama}</div>
                          <div className="text-[10px] text-slate-400 italic truncate" title={resolvedDis.disease.patogen}>
                            {resolvedDis.disease.patogen}
                          </div>
                          <span
                            className={`inline-block text-[9.5px] px-1.5 py-0.5 rounded font-semibold ${
                              resolvedDis.source === 'laporan_lapangan'
                                ? 'bg-purple-500/20 text-purple-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {resolvedDis.source === 'laporan_lapangan' ? 'Laporan Lapangan' : 'Indikasi Prediktif'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-emerald-400">Sehat / Tidak terdeteksi</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      <div className="text-emerald-400 font-bold">NDVI {d.ndvi.toFixed(2)}</div>
                      <div className="text-[10.5px] text-[#8B9BB4]">SM {d.soilMoisture.toFixed(2)}</div>
                    </td>
                    <td className="py-3 px-4 max-w-xs text-[#8B9BB4]">
                      {resolvedDis
                        ? resolvedDis.disease.penyembuhan[0]
                        : hd.actions[0] || hd.recommendations[0] || 'Pertahankan pemantauan rutin'}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      {resolvedDis && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setModalDiseaseBlock({
                              blokName: d.blokName,
                              afdelingName: d.afdelingName,
                              luasHa: d.luasHa,
                              featId: d.featId,
                              layerId: d.layerId,
                              resolved: resolvedDis,
                            });
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-[11px] font-semibold text-amber-300 cursor-pointer"
                        >
                          Panduan
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          props.onFocusFeatureOnMap(d.featId, d.layerId);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#131D31] hover:bg-emerald-500/20 border border-[#23334D] hover:border-emerald-400/50 text-[11px] font-semibold text-emerald-300 cursor-pointer"
                      >
                        Fokus Peta
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <CompactTablePager
          page={healthPage}
          totalItems={filteredBlocks.length}
          onPageChange={setHealthPage}
        />
      </div>
      )}

      {/* POP-UP MODAL PANDUAN PENCEGAHAN & PENYEMBUHAN PENYAKIT PER BLOK */}
      {modalDiseaseBlock && (
        <div
          className="fixed inset-0 z-[1300] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setModalDiseaseBlock(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Panduan Penyakit Blok"
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-[#0D1322] border border-[#23334D] shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-[#1E2942] flex items-start justify-between gap-3 bg-[#101829]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/35 text-[10px] font-bold text-sky-300">
                    {modalDiseaseBlock.resolved.disease.komoditasLabel} · {modalDiseaseBlock.resolved.disease.lembaga}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      modalDiseaseBlock.resolved.source === 'laporan_lapangan'
                        ? 'bg-purple-500/20 text-purple-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {modalDiseaseBlock.resolved.source === 'laporan_lapangan'
                      ? 'Laporan Lapangan'
                      : 'Indikasi Prediktif'}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mt-1">
                  {modalDiseaseBlock.resolved.disease.nama}
                </h3>
                <div className="text-[11px] text-amber-300/90 italic">
                  Patogen: {modalDiseaseBlock.resolved.disease.patogen}
                </div>
                <div className="text-[11px] text-[#8B9BB4] mt-0.5">
                  Lokasi: <strong className="text-white">{modalDiseaseBlock.blokName}</strong> ({modalDiseaseBlock.afdelingName} · {modalDiseaseBlock.luasHa} Ha)
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalDiseaseBlock(null)}
                className="w-8 h-8 rounded-lg bg-[#131D31] hover:bg-white/10 text-slate-300 hover:text-white font-bold cursor-pointer shrink-0"
                aria-label="Tutup panduan"
              >
                ✕
              </button>
            </div>

            <div className="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
              <div className="p-3 rounded-xl bg-[#131D31] border border-[#1E2942]">
                <div className="font-bold text-white mb-1">Gejala Kunci di Lapangan</div>
                <p className="text-slate-300 leading-relaxed">
                  {modalDiseaseBlock.resolved.disease.gejalaKunci}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-500/35 space-y-1.5">
                  <div className="font-bold text-emerald-300">Cara Pencegahan (Preventif)</div>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-200 leading-relaxed">
                    {modalDiseaseBlock.resolved.disease.pencegahan.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3.5 rounded-xl bg-amber-950/25 border border-amber-500/35 space-y-1.5">
                  <div className="font-bold text-amber-300">Cara Penyembuhan &amp; Pengendalian</div>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-200 leading-relaxed">
                    {modalDiseaseBlock.resolved.disease.penyembuhan.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            <div className="p-3.5 border-t border-[#1E2942] bg-[#0A1120] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  props.onFocusFeatureOnMap(modalDiseaseBlock.featId, modalDiseaseBlock.layerId);
                  setModalDiseaseBlock(null);
                }}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
              >
                Fokus ke Blok di Peta
              </button>
              <button
                type="button"
                onClick={() => setModalDiseaseBlock(null)}
                className="px-3.5 py-2 rounded-xl bg-[#131D31] hover:bg-[#1E2942] border border-[#23334D] text-slate-200 font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** 3. MONITORING PUPUK (Rencana vs Realisasi Dosis, Jenis Pupuk, & Status Hara) */
export function MonitoringPupukSection(props: SharedSubViewProps) {
  const { diagnoses } = useFilteredDiagnoses(props);
  const [pupukTab, setPupukTab] = useState<'grafik' | 'tabel'>('grafik');
  const [pupukPage, setPupukPage] = useState(1);

  const pupukLogs = useMemo(() => {
    return props.catatanList.filter((c) => {
      if ((c.kategori_aktivitas || '').toLowerCase() !== 'pemupukan') return false;
      if (props.selectedKebunId && c.kebun_id && Number(c.kebun_id) !== Number(props.selectedKebunId)) return false;
      if (props.selectedAfdelingId && c.afdeling_id && Number(c.afdeling_id) !== Number(props.selectedAfdelingId)) return false;
      if (props.periodeBulan && c.tanggal_aktivitas && !c.tanggal_aktivitas.startsWith(props.periodeBulan)) return false;
      return true;
    });
  }, [props.catatanList, props.selectedKebunId, props.selectedAfdelingId, props.periodeBulan]);

  const kpi = useMemo(() => {
    const realisasiKg = pupukLogs.reduce(
      (acc, c) => acc + (Number(c.dosis_kg) || Number(c.volume_hasil) || 0),
      0
    );
    const rencanaKg = pupukLogs.reduce(
      (acc, c) => acc + (Number(c.target_dosis_kg) || Number(c.dosis_kg) || Number(c.volume_hasil) || 0),
      0
    );
    const luasDipupuk = pupukLogs.reduce((acc, c) => acc + (Number(c.luas_dikerjakan_ha) || 0), 0);
    const defisitHaraBlocks = diagnoses.filter(
      (d) => d.statusHara === 'rendah' || d.statusHara === 'kritis'
    ).length;
    const capaianPct = rencanaKg > 0 ? Math.round((realisasiKg / rencanaKg) * 100) : pupukLogs.length > 0 ? 100 : 0;
    return { realisasiKg, rencanaKg, luasDipupuk, defisitHaraBlocks, capaianPct };
  }, [pupukLogs, diagnoses]);

  const byFertilizerType = useMemo(() => {
    const map = new Map<string, { realisasi: number; rencana: number; count: number }>();
    for (const c of pupukLogs) {
      const jenis = c.jenis_pupuk || c.nama_aktivitas || 'NPK Majemuk';
      const cur = map.get(jenis) || { realisasi: 0, rencana: 0, count: 0 };
      const real = Number(c.dosis_kg) || Number(c.volume_hasil) || 0;
      const plan = Number(c.target_dosis_kg) || real;
      cur.realisasi += real;
      cur.rencana += plan;
      cur.count += 1;
      map.set(jenis, cur);
    }
    return Array.from(map.entries()).map(([jenis, v]) => ({ jenis, ...v }));
  }, [pupukLogs]);

  const haraCounts = useMemo(() => {
    const counts = { optimal: 0, normal: 0, rendah: 0, kritis: 0 };
    for (const d of diagnoses) {
      counts[d.statusHara] = (counts[d.statusHara] || 0) + 1;
    }
    return counts;
  }, [diagnoses]);

  return (
    <div className="space-y-4 w-full">
      {/* BARIS ATAS: PETA (KIRI 8 KOL) SEJAJAR FILTER + 4 KPI PUPUK (KANAN 4 KOL) */}
      <div className={props.topLeftMap ? 'grid grid-cols-1 2xl:grid-cols-12 gap-3.5 sm:gap-4 items-start' : 'space-y-3.5'}>
        {props.topLeftMap}
        <div className={props.topLeftMap ? '2xl:col-span-4 min-w-0 space-y-3.5' : 'space-y-3.5'}>
          {props.filterBar}
          {/* 4 KPI Pupuk */}
          <div className="grid grid-cols-2 lg:grid-cols-4 2xl:grid-cols-2 gap-3">
        <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942]">
          <div className="text-xs font-semibold text-slate-300">Realisasi Pupuk</div>
          <div className="text-2xl font-black text-emerald-400 mt-1 font-mono">
            {kpi.realisasiKg.toLocaleString('id-ID')} <span className="text-xs text-slate-400">Kg</span>
          </div>
          <div className="text-[11px] text-[#8B9BB4] mt-1">
            Dari {pupukLogs.length} catatan aplikasi pupuk
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942]">
          <div className="text-xs font-semibold text-slate-300">Rencana Dosis</div>
          <div className="text-2xl font-black text-sky-300 mt-1 font-mono">
            {kpi.rencanaKg.toLocaleString('id-ID')} <span className="text-xs text-slate-400">Kg</span>
          </div>
          <div className="text-[11px] text-[#8B9BB4] mt-1">
            Capaian dosis: <strong className="text-white">{kpi.capaianPct}%</strong>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942]">
          <div className="text-xs font-semibold text-slate-300">Luas Area Terpupuk</div>
          <div className="text-2xl font-black text-white mt-1 font-mono">
            {kpi.luasDipupuk.toFixed(2)} <span className="text-xs text-slate-400">Ha</span>
          </div>
          <div className="text-[11px] text-[#8B9BB4] mt-1">Periode {props.periodeBulan || 'Berjalan'}</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942]">
          <div className="text-xs font-semibold text-amber-300">Blok Defisit Hara</div>
          <div className="text-2xl font-black text-amber-400 mt-1 font-mono">
            {kpi.defisitHaraBlocks} <span className="text-xs text-slate-400">blok</span>
          </div>
          <div className="text-[11px] text-[#8B9BB4] mt-1">
            Status hara Rendah / Kritis yang butuh koreksi
          </div>
        </div>
      </div>

      {/* Strip Ringkas Status Hara N-P-K (Menyamakan Keseimbangan Kolom Kanan dengan Produksi) */}
      <div className="p-3.5 rounded-2xl bg-[#0D1322] border border-[#1E2942] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <div className="font-bold text-white">Ringkasan Status Hara Tanah (N-P-K)</div>
          <div className="text-[11px] text-[#8B9BB4]">Sebaran evaluasi hara pada {diagnoses.length} blok aktif</div>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono">
          <div>
            <div className="text-[10px] text-[#8B9BB4] uppercase">Optimal</div>
            <div className="text-sm font-bold text-emerald-400">{haraCounts.optimal}</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8B9BB4] uppercase">Normal</div>
            <div className="text-sm font-bold text-sky-300">{haraCounts.normal}</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8B9BB4] uppercase">Rendah</div>
            <div className="text-sm font-bold text-amber-400">{haraCounts.rendah}</div>
          </div>
          <div>
            <div className="text-[10px] text-[#8B9BB4] uppercase">Kritis</div>
            <div className="text-sm font-bold text-rose-400">{haraCounts.kritis}</div>
          </div>
        </div>
      </div>
        </div>
      </div>

      {/* BARIS BAWAH FULL-WIDTH: 2 TAB ANALISIS & GRAFIK vs REKAM APLIKASI */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="inline-flex rounded-xl bg-[#0D1322] p-1 border border-[#1E2942] text-xs">
          <button
            type="button"
            onClick={() => setPupukTab('grafik')}
            className={`px-3.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
              pupukTab === 'grafik'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            Analisis &amp; Grafik Pupuk
          </button>
          <button
            type="button"
            onClick={() => setPupukTab('tabel')}
            className={`px-3.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
              pupukTab === 'tabel'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            Rekam Aplikasi Pupuk ({pupukLogs.length})
          </button>
        </div>
      </div>

      {/* TAB 1: Grafik Jenis Pupuk & Distribusi Status Hara */}
      {pupukTab === 'grafik' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-3">
          <div className="border-b border-[#1E2942] pb-3">
            <h3 className="text-sm font-bold text-white">Rencana vs Realisasi per Jenis Pupuk</h3>
            <p className="text-[11px] text-[#8B9BB4]">
              Diambil dari input kategori Pupuk pada menu Operasional &gt; Catatan Lapangan
            </p>
          </div>
          {byFertilizerType.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#8B9BB4]">
              Belum ada catatan pemupukan pada filter/periode ini. Input aplikasi pupuk di menu Operasional &gt; Catatan Lapangan.
            </div>
          ) : (
            <div className="space-y-3">
              {byFertilizerType.map((row) => {
                const maxV = Math.max(1, row.rencana, row.realisasi);
                return (
                  <div key={row.jenis} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{row.jenis}</span>
                      <span className="font-mono text-slate-300">
                        <strong className="text-emerald-400">{row.realisasi} Kg</strong> / Rencana {row.rencana} Kg
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#131D31] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${Math.min(100, Math.round((row.realisasi / maxV) * 100))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-3">
          <div className="border-b border-[#1E2942] pb-3">
            <h3 className="text-sm font-bold text-white">Sebaran Status Hara Tanah (N-P-K)</h3>
            <p className="text-[11px] text-[#8B9BB4]">Berdasarkan evaluasi tanah pada {diagnoses.length} blok</p>
          </div>
          <div className="space-y-2 text-xs">
            {[
              { label: 'Optimal', count: haraCounts.optimal, cls: 'text-emerald-400 bg-emerald-500' },
              { label: 'Normal / Cukup', count: haraCounts.normal, cls: 'text-sky-400 bg-sky-500' },
              { label: 'Rendah (Defisit)', count: haraCounts.rendah, cls: 'text-amber-400 bg-amber-500' },
              { label: 'Kritis', count: haraCounts.kritis, cls: 'text-rose-400 bg-rose-500' },
            ].map((h) => (
              <div
                key={h.label}
                className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942]"
              >
                <span className="flex items-center gap-2 font-semibold text-slate-200">
                  <span className={`w-2.5 h-2.5 rounded-full ${h.cls.split(' ')[1]}`} />
                  {h.label}
                </span>
                <span className={`font-mono font-bold ${h.cls.split(' ')[0]}`}>{h.count} blok</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      )}

      {/* TAB 2: Tabel Riwayat Aplikasi Pupuk & Prioritas Pemupukan Blok */}
      {pupukTab === 'tabel' && (
      <div className="bg-[#0D1322] border border-[#1E2942] rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[#1E2942] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">Rekam Aplikasi Pupuk Lapangan</h3>
            <p className="text-[11px] text-[#8B9BB4]">Detail dosis, jenis pupuk, luas aplikasi, dan status verifikasi</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-300">{pupukLogs.length} transaksi</span>
            <button
              type="button"
              disabled={pupukLogs.length === 0}
              onClick={() =>
                exportRowsToCsv(
                  'monitoring-pupuk-lapangan',
                  [
                    { key: 'tanggal', label: 'Tanggal' },
                    { key: 'blok', label: 'Blok' },
                    { key: 'afdeling_kebun', label: 'Afdeling / Kebun' },
                    { key: 'jenis_pupuk', label: 'Jenis Pupuk' },
                    { key: 'realisasi_kg', label: 'Realisasi (Kg)' },
                    { key: 'rencana_kg', label: 'Rencana (Kg)' },
                    { key: 'luas_ha', label: 'Luas (Ha)' },
                    { key: 'hk', label: 'Tenaga (HK)' },
                    { key: 'petugas', label: 'Petugas' },
                    { key: 'status', label: 'Status Verifikasi' },
                  ],
                  pupukLogs.map((item) => ({
                    tanggal: item.tanggal_aktivitas,
                    blok: item.nama_blok,
                    afdeling_kebun: item.nama_afdeling || item.nama_kebun || '-',
                    jenis_pupuk: item.jenis_pupuk || item.nama_aktivitas,
                    realisasi_kg: item.dosis_kg ?? item.volume_hasil ?? 0,
                    rencana_kg: item.target_dosis_kg ?? '',
                    luas_ha: item.luas_dikerjakan_ha ?? '',
                    hk: item.tenaga_kerja_hk ?? '',
                    petugas: item.nama_petugas || 'Mandor',
                    status: (item.status_verifikasi || 'menunggu_asisten').replace(/_/g, ' '),
                  }))
                )
              }
              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-bold text-emerald-300 cursor-pointer disabled:opacity-40"
            >
              Export CSV (Excel)
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#131D31] text-[#8B9BB4] text-[10px] font-bold uppercase border-b border-[#1E2942]">
                <th className="py-2.5 px-4">Tanggal &amp; Blok</th>
                <th className="py-2.5 px-4">Jenis Pupuk</th>
                <th className="py-2.5 px-4">Realisasi vs Rencana</th>
                <th className="py-2.5 px-4">Luas &amp; Tenaga</th>
                <th className="py-2.5 px-4">Petugas &amp; Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2942]">
              {pupukLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-[#8B9BB4]">
                    Belum ada riwayat pemupukan pada periode yang dipilih.
                  </td>
                </tr>
              ) : (
                pupukLogs
                  .slice(
                    (Math.min(pupukPage, Math.max(1, Math.ceil(pupukLogs.length / SUB_TABLE_PAGE_SIZE))) - 1) *
                      SUB_TABLE_PAGE_SIZE,
                    Math.min(pupukPage, Math.max(1, Math.ceil(pupukLogs.length / SUB_TABLE_PAGE_SIZE))) *
                      SUB_TABLE_PAGE_SIZE
                  )
                  .map((item) => {
                  const matchedBlock = diagnoses.find(
                    (d) =>
                      d.blokName.trim().toLowerCase() === (item.nama_blok || '').trim().toLowerCase()
                  );
                  return (
                    <tr
                      key={Number(item.id)}
                      onClick={() => {
                        if (matchedBlock) {
                          props.onFocusFeatureOnMap(matchedBlock.featId, matchedBlock.layerId);
                        }
                      }}
                      className={`hover:bg-[#131E33] transition-colors ${matchedBlock ? 'cursor-pointer' : ''}`}
                      title={matchedBlock ? 'Klik untuk mengarahkan peta ke blok ini' : undefined}
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-white flex items-center gap-2">
                          <span>{item.nama_blok}</span>
                          {matchedBlock && (
                            <span className="text-[10px] font-semibold text-emerald-400">
                              Fokus Peta
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] font-mono text-sky-300">
                          {item.tanggal_aktivitas} · {item.nama_afdeling || item.nama_kebun}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-purple-300">
                        {item.jenis_pupuk || item.nama_aktivitas}
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <span className="font-bold text-emerald-400">
                          {item.dosis_kg ?? item.volume_hasil ?? 0} Kg
                        </span>
                        {item.target_dosis_kg ? (
                          <span className="text-[#8B9BB4]"> / {item.target_dosis_kg} Kg</span>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-300">
                        {item.luas_dikerjakan_ha ? `${item.luas_dikerjakan_ha} Ha` : '-'}
                        {item.tenaga_kerja_hk ? ` · ${item.tenaga_kerja_hk} HK` : ''}
                      </td>
                      <td className="py-3 px-4 text-[#8B9BB4]">
                        {item.nama_petugas || 'Mandor'} ·{' '}
                        <span className="text-slate-300 capitalize">
                          {(item.status_verifikasi || 'menunggu_asisten').replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <CompactTablePager
          page={pupukPage}
          totalItems={pupukLogs.length}
          onPageChange={setPupukPage}
        />
      </div>
      )}
    </div>
  );
}

/** 4. MONITORING PEMELIHARAAN (Pangkas, Penyiangan, Sanitasi, Drainase, & Keterlambatan Rotasi) */
export function MonitoringPemeliharaanSection(props: SharedSubViewProps) {
  const { diagnoses } = useFilteredDiagnoses(props);
  const [rawatTab, setRawatTab] = useState<'grafik' | 'tabel'>('grafik');
  const [rawatPage, setRawatPage] = useState(1);

  const rawatLogs = useMemo(() => {
    return props.catatanList.filter((c) => {
      const kat = (c.kategori_aktivitas || '').toLowerCase();
      if (!['pemeliharaan', 'pangkas', 'penyiraman', 'pengolahan_tanah'].includes(kat)) return false;
      if (props.selectedKebunId && c.kebun_id && Number(c.kebun_id) !== Number(props.selectedKebunId)) return false;
      if (props.selectedAfdelingId && c.afdeling_id && Number(c.afdeling_id) !== Number(props.selectedAfdelingId)) return false;
      if (props.periodeBulan && c.tanggal_aktivitas && !c.tanggal_aktivitas.startsWith(props.periodeBulan)) return false;
      return true;
    });
  }, [props.catatanList, props.selectedKebunId, props.selectedAfdelingId, props.periodeBulan]);

  const rotationSummary = useMemo(() => {
    let onTime = 0;
    let delayed14 = 0;
    let critical30 = 0;
    for (const d of diagnoses) {
      if (d.hariSejakRawat > 30) critical30++;
      else if (d.hariSejakRawat > 14) delayed14++;
      else onTime++;
    }
    const totalLuas = rawatLogs.reduce((acc, c) => acc + (Number(c.luas_dikerjakan_ha) || 0), 0);
    const totalHk = rawatLogs.reduce((acc, c) => acc + (Number(c.tenaga_kerja_hk) || 0), 0);
    return { onTime, delayed14, critical30, totalLuas, totalHk };
  }, [diagnoses, rawatLogs]);

  const categoryBreakdown = useMemo(() => {
    const groups = [
      { key: 'pangkas', label: 'Pemangkasan / Kastrasi', count: 0, hk: 0 },
      { key: 'pemeliharaan', label: 'Penyiangan Gulma & Sanitasi', count: 0, hk: 0 },
      { key: 'pengolahan_tanah', label: 'Drainase, Parit & Rorak', count: 0, hk: 0 },
      { key: 'penyiraman', label: 'Penyiraman & Konservasi Air', count: 0, hk: 0 },
    ];
    for (const c of rawatLogs) {
      const g = groups.find((x) => x.key === c.kategori_aktivitas) || groups[1];
      g.count += 1;
      g.hk += Number(c.tenaga_kerja_hk) || 0;
    }
    return groups;
  }, [rawatLogs]);

  const sortedByDelay = useMemo(
    () => [...diagnoses].sort((a, b) => b.hariSejakRawat - a.hariSejakRawat),
    [diagnoses]
  );

  return (
    <div className="space-y-4 w-full">
      {/* BARIS ATAS: PETA (KIRI 8 KOL) SEJAJAR FILTER + 4 KPI PEMELIHARAAN (KANAN 4 KOL) */}
      <div className={props.topLeftMap ? 'grid grid-cols-1 2xl:grid-cols-12 gap-3.5 sm:gap-4 items-start' : 'space-y-3.5'}>
        {props.topLeftMap}
        <div className={props.topLeftMap ? '2xl:col-span-4 min-w-0 space-y-3.5' : 'space-y-3.5'}>
          {props.filterBar}
          {/* 4 KPI Pemeliharaan */}
          <div className="grid grid-cols-2 lg:grid-cols-4 2xl:grid-cols-2 gap-3">
        <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942]">
          <div className="text-xs font-semibold text-emerald-300">Rotasi Tepat Waktu (&le;14 Hari)</div>
          <div className="text-2xl font-black text-emerald-400 mt-1 font-mono">
            {rotationSummary.onTime} <span className="text-xs text-slate-400">blok</span>
          </div>
          <div className="text-[11px] text-[#8B9BB4] mt-1">Pemeliharaan rutin terjaga</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942]">
          <div className="text-xs font-semibold text-orange-300">Terlambat Rawat (15-30 Hari)</div>
          <div className="text-2xl font-black text-orange-400 mt-1 font-mono">
            {rotationSummary.delayed14} <span className="text-xs text-slate-400">blok</span>
          </div>
          <div className="text-[11px] text-[#8B9BB4] mt-1">Otomatis memicu status Rawan</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942]">
          <div className="text-xs font-semibold text-rose-300">Mangkir Rawat (&gt;30 Hari)</div>
          <div className="text-2xl font-black text-rose-400 mt-1 font-mono">
            {rotationSummary.critical30} <span className="text-xs text-slate-400">blok</span>
          </div>
          <div className="text-[11px] text-[#8B9BB4] mt-1">Otomatis memicu status Kritis / Sakit</div>
        </div>

        <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942]">
          <div className="text-xs font-semibold text-sky-300">Realisasi Rawat Bulan Ini</div>
          <div className="text-2xl font-black text-white mt-1 font-mono">
            {rotationSummary.totalLuas.toFixed(2)} <span className="text-xs text-slate-400">Ha</span>
          </div>
          <div className="text-[11px] text-[#8B9BB4] mt-1">
            {rawatLogs.length} kegiatan · {rotationSummary.totalHk} HK tenaga kerja
          </div>
        </div>
      </div>

      {/* Strip Ringkas Rekap Pekerjaan Pemeliharaan (Menyamakan Keseimbangan Kolom Kanan dengan Produksi) */}
      <div className="p-3.5 rounded-2xl bg-[#0D1322] border border-[#1E2942] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <div className="font-bold text-white">Ringkasan Pekerjaan Pemeliharaan</div>
          <div className="text-[11px] text-[#8B9BB4]">Total aktivitas perawatan tercatat periode berjalan</div>
        </div>
        <div className="flex flex-wrap items-center gap-4 font-mono">
          {categoryBreakdown.map((g) => (
            <div key={g.key}>
              <div className="text-[10px] text-[#8B9BB4] uppercase">{g.key.replace('_', ' ')}</div>
              <div className="text-sm font-bold text-sky-300">{g.count}x</div>
            </div>
          ))}
        </div>
      </div>
        </div>
      </div>

      {/* BARIS BAWAH FULL-WIDTH: 2 TAB ANALISIS & GRAFIK vs JADWAL ROTASI */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="inline-flex rounded-xl bg-[#0D1322] p-1 border border-[#1E2942] text-xs">
          <button
            type="button"
            onClick={() => setRawatTab('grafik')}
            className={`px-3.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
              rawatTab === 'grafik'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            Analisis &amp; Rekap Pemeliharaan
          </button>
          <button
            type="button"
            onClick={() => setRawatTab('tabel')}
            className={`px-3.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
              rawatTab === 'tabel'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                : 'text-slate-400 hover:text-white border border-transparent'
            }`}
          >
            Jadwal &amp; Keterlambatan Rotasi ({sortedByDelay.length})
          </button>
        </div>
      </div>

      {/* TAB 1: Distribusi Jenis Pemeliharaan */}
      {rawatTab === 'grafik' && (
      <div className="p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-3">
        <div className="border-b border-[#1E2942] pb-3">
          <h3 className="text-sm font-bold text-white">Rekap Jenis Pekerjaan Pemeliharaan</h3>
          <p className="text-[11px] text-[#8B9BB4]">Distribusi kegiatan pemeliharaan dan serapan Hari Kerja (HK)</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {categoryBreakdown.map((g) => (
            <div key={g.key} className="p-3.5 rounded-xl bg-[#131D31] border border-[#1E2942] space-y-1">
              <div className="font-semibold text-slate-200">{g.label}</div>
              <div className="text-xl font-black text-sky-300 font-mono">{g.count}x</div>
              <div className="text-[11px] text-[#8B9BB4] font-mono">Serapan: {g.hk} HK</div>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* TAB 2: Tabel Keterlambatan Rotasi Pemeliharaan per Blok */}
      {rawatTab === 'tabel' && (
      <div className="bg-[#0D1322] border border-[#1E2942] rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-[#1E2942] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">Jadwal &amp; Keterlambatan Rotasi per Blok</h3>
            <p className="text-[11px] text-[#8B9BB4]">Diurutkan dari blok yang paling lama belum dirawat</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-slate-300">{sortedByDelay.length} blok</span>
            <button
              type="button"
              disabled={sortedByDelay.length === 0}
              onClick={() =>
                exportRowsToCsv(
                  'monitoring-pemeliharaan-rotasi',
                  [
                    { key: 'blok', label: 'Blok' },
                    { key: 'afdeling', label: 'Afdeling' },
                    { key: 'luas_ha', label: 'Luas (Ha)' },
                    { key: 'hari_sejak_rawat', label: 'Hari Sejak Rawat' },
                    { key: 'aktivitas_terakhir', label: 'Aktivitas Terakhir' },
                    { key: 'tanggal_terakhir', label: 'Tanggal Terakhir' },
                    { key: 'status_rotasi', label: 'Status Rotasi' },
                  ],
                  sortedByDelay.map((d) => ({
                    blok: d.blokName,
                    afdeling: d.afdelingName,
                    luas_ha: d.luasHa,
                    hari_sejak_rawat: d.hariSejakRawat,
                    aktivitas_terakhir: d.aktivitasTerakhir || 'Belum tercatat',
                    tanggal_terakhir: d.tanggalAktivitasTerakhir || '-',
                    status_rotasi:
                      d.hariSejakRawat > 30
                        ? 'Kritis (>30 Hari)'
                        : d.hariSejakRawat > 14
                        ? 'Rawan (15-30 Hari)'
                        : 'Aman (<=14 Hari)',
                  }))
                )
              }
              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-bold text-emerald-300 cursor-pointer disabled:opacity-40"
            >
              Export CSV (Excel)
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#131D31] text-[#8B9BB4] text-[10px] font-bold uppercase border-b border-[#1E2942]">
                <th className="py-2.5 px-4">Blok &amp; Luas</th>
                <th className="py-2.5 px-4">Hari Sejak Rawat</th>
                <th className="py-2.5 px-4">Aktivitas Terakhir</th>
                <th className="py-2.5 px-4">Status Rotasi</th>
                <th className="py-2.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2942]">
              {sortedByDelay
                .slice(
                  (Math.min(rawatPage, Math.max(1, Math.ceil(sortedByDelay.length / SUB_TABLE_PAGE_SIZE))) - 1) *
                    SUB_TABLE_PAGE_SIZE,
                  Math.min(rawatPage, Math.max(1, Math.ceil(sortedByDelay.length / SUB_TABLE_PAGE_SIZE))) *
                    SUB_TABLE_PAGE_SIZE
                )
                .map((d) => {
                const statusBadge =
                  d.hariSejakRawat > 30
                    ? { text: 'Kritis (>30 Hari)', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' }
                    : d.hariSejakRawat > 14
                    ? { text: 'Rawan (15-30 Hari)', cls: 'bg-orange-500/20 text-orange-300 border-orange-500/40' }
                    : { text: 'Aman (<=14 Hari)', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' };
                return (
                  <tr
                    key={d.featId}
                    onClick={() => props.onFocusFeatureOnMap(d.featId, d.layerId)}
                    className="hover:bg-[#131E33] cursor-pointer transition-colors"
                    title="Klik untuk mengarahkan peta ke blok ini"
                  >
                    <td className="py-3 px-4">
                      <div className="font-bold text-white">{d.blokName}</div>
                      <div className="text-[10.5px] text-[#8B9BB4]">
                        {d.afdelingName} · {d.luasHa} Ha
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-white">{d.hariSejakRawat} hari</td>
                    <td className="py-3 px-4">
                      <div className="text-slate-200">{d.aktivitasTerakhir || 'Belum tercatat'}</div>
                      <div className="text-[10.5px] font-mono text-[#8B9BB4]">
                        {d.tanggalAktivitasTerakhir || '-'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${statusBadge.cls}`}>
                        {statusBadge.text}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => props.onFocusFeatureOnMap(d.featId, d.layerId)}
                        className="px-2.5 py-1 rounded-lg bg-[#131D31] hover:bg-emerald-500/20 border border-[#23334D] hover:border-emerald-400/50 text-[11px] font-semibold text-emerald-300 cursor-pointer"
                      >
                        Fokus Peta
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <CompactTablePager
          page={rawatPage}
          totalItems={sortedByDelay.length}
          onPageChange={setRawatPage}
        />
      </div>
      )}
    </div>
  );
}
