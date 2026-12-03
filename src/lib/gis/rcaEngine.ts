/**
 * Mesin Analisis Risiko 4 Tingkat (Hijau, Kuning, Oranye, Merah Pekat),
 * Diagnosis Masalah Blok, Rumus Pembobotan 5 Faktor Root Cause Analysis (RCA - Normalisasi 100%),
 * dan Mesin Rekomendasi Tindakan Otomatis (Prescriptive Agronomy Engine).
 */

import { extractFeatureIntel, parseNumericHa } from './attributeExtractor';
import {
  buildChecklistForTier,
  getNextTier,
  type RecoveryChecklistItem,
  type RecoveryProgressState,
} from './recoveryEngine';

export type RiskTier = 'normal' | 'moderate' | 'high' | 'critical';
export type ThreeTierStatus = 'normal' | 'high' | 'critical';

export interface CategoryDiagnosis {
  tier: ThreeTierStatus;
  tierBadge: 'Aman' | 'Rawan' | 'Kritis';
  color: string;
  sourceLabel: string;
  summary: string;
  indications: string[];
  recommendations: string[];
  actions: string[];
}

export interface RcaFactor {
  key: 'air' | 'hara' | 'vegetasi' | 'rotasi' | 'umur';
  label: string;
  percentage: number;
  color: string;
  detail: string;
}

export interface BlockRiskDiagnosis {
  featId: number;
  blokName: string;
  afdelingName: string;
  komoditas: string;
  luasHa: number;
  umurTanamanTahun: number;
  tier: RiskTier;
  tierLabel: string;
  tierBadge: string;
  color: string;
  produksiAktualTon: number;
  targetProduksiTon: number;
  yieldTonPerHa: number;
  targetYieldTonPerHa: number;
  capaianPct: number;
  perubahanProduksiPct: number;
  ndvi: number;
  evi: number;
  curahHujanMm: number;
  curahHujanDiffPct: number;
  soilMoisture: number;
  statusHara: 'optimal' | 'normal' | 'rendah' | 'kritis';
  hariSejakRawat: number;
  aktivitasTerakhir: string;
  tanggalAktivitasTerakhir: string;
  problemSummary: string;
  problemBullets: string[];
  rcaFactors: RcaFactor[];
  recommendations: string[];
  recoveryProgress?: RecoveryProgressState;
  productivityDiagnosis: CategoryDiagnosis;
  healthDiagnosis: CategoryDiagnosis;
}

export const RISK_TIER_META: Record<
  RiskTier,
  {
    label: string;
    shortLabel: string;
    badge: string;
    color: string;
    bgHex: string;
    rangeText: string;
    rangeDetail?: string;
  }
> = {
  normal: {
    label: 'Aman (Optimal)',
    shortLabel: 'Aman',
    badge: 'Aman',
    color: '#10B981',
    bgHex: '#064E3B',
    rangeText: 'Aman (≥ 0.75 / ≥ 85%)',
    rangeDetail: 'Vegetasi & capaian dalam batas aman',
  },
  moderate: {
    label: 'Waspada (Risiko Ringan)',
    shortLabel: 'Waspada',
    badge: 'Waspada',
    color: '#EAB308',
    bgHex: '#713F12',
    rangeText: 'Waspada (0.65 - 0.74 / 70 - 84%)',
    rangeDetail: 'Perlu perhatian rutin di lapangan',
  },
  high: {
    label: 'Rawan (Perlu Perhatian)',
    shortLabel: 'Rawan',
    badge: 'Rawan',
    color: '#F97316',
    bgHex: '#7C2D12',
    rangeText: 'Rawan (0.55 - 0.64 / 55 - 69%)',
    rangeDetail: 'Segera evaluasi tindakan perbaikan',
  },
  critical: {
    label: 'Kritis (Tindakan Cepat)',
    shortLabel: 'Kritis',
    badge: 'Kritis',
    color: '#EF4444',
    bgHex: '#7F1D1D',
    rangeText: 'Kritis (< 0.55 / < 55%)',
    rangeDetail: 'Prioritas penanganan tertinggi',
  },
};

/**
 * Menganalisis 1 fitur poligon blok secara menyeluruh untuk menentukan:
 * - Tingkat Risiko 4 Warna (Normal, Moderate, High, Critical)
 * - Indikasi Masalah & Diagnosis Lengkap (untuk Pop-up Peta Oranye/Merah & Tabel Top Blok)
 * - Rumus Pembobotan 5 Faktor Root Cause Analysis (Dinormalisasi menjadi 100%)
 * - Checklist Rekomendasi Tindakan Otomatis
 */
export function analyzeBlockRiskAndRca(
  featId: number,
  props: Record<string, unknown>,
  ctx: {
    layerName?: string | null;
    perusahaan?: string | null;
    namaKebun?: string | null;
    wilayah?: string | null;
    komoditas?: string | null;
    macroCurahHujanMm?: number | null;
    macroStatusHara?: string | null;
    macroNdvi?: number | null;
    macroSoilMoisture?: number | null;
  } = {}
): BlockRiskDiagnosis {
  const intel = extractFeatureIntel(props, {
    featId,
    layerName: ctx.layerName,
    perusahaan: ctx.perusahaan,
    namaKebun: ctx.namaKebun,
    wilayah: ctx.wilayah,
    komoditas: ctx.komoditas,
  });

  const luasHa = Math.max(0.1, intel.luasUkurHa || 1.5);
  const targetYieldTonPerHa = intel.commodity.yieldPerHa > 0 ? intel.commodity.yieldPerHa : 25.4;
  const targetProduksiTon =
    intel.estimasiPanenTon > 0
      ? intel.estimasiPanenTon
      : Number((luasHa * targetYieldTonPerHa).toFixed(2));

  // Tahun Tanam & Umur Tanaman
  const rawTt = parseNumericHa(props.tahun_tanam ?? props.TT ?? props.tt);
  const tahunTanam = rawTt && rawTt >= 1970 && rawTt <= 2026 ? Math.round(rawTt) : 2017;
  const umurTanamanTahun = Math.max(1, 2026 - tahunTanam);

  // Interval Hari Sejak Aktivitas / Petik Terakhir (prioritaskan tanggal terverifikasi)
  const tglAktStr = String(props.tanggal_aktivitas_terakhir || '').trim();
  const verifAktStr = String(props.status_verifikasi_aktivitas || '').toLowerCase();
  const isVerifiedAkt = verifAktStr === 'diverifikasi_asisten' || verifAktStr === 'disetujui_kepala_kebun';
  let hariSejakRawat: number | null = null;
  if (isVerifiedAkt && tglAktStr) {
    const parsedDate = Date.parse(tglAktStr);
    if (!Number.isNaN(parsedDate)) {
      hariSejakRawat = Math.max(0, Math.round((Date.now() - parsedDate) / 86400000));
    }
  }
  if (hariSejakRawat === null) {
    hariSejakRawat = parseNumericHa(props.hari_sejak_rawat) ?? null;
  }
  if (hariSejakRawat === null && tglAktStr) {
    const parsedDate = Date.parse(tglAktStr);
    if (!Number.isNaN(parsedDate)) {
      hariSejakRawat = Math.max(0, Math.round((Date.now() - parsedDate) / 86400000));
    }
  }
  if (hariSejakRawat === null) {
    hariSejakRawat = 6;
  }

  // Status Manual Mandor & Kondisi Tanaman
  const risikoManual = String(props.status_risiko_manual || '').toLowerCase();
  const kondisiTanaman = String(props.kondisi_tanaman || 'sehat').toLowerCase();
  const kendalaAktif = String(props.kendala_aktif || '').trim();

  // Parameter Makro & Iklim (dari atribut blok atau fallback ke input Kepala Kebun)
  const curahHujanMm =
    parseNumericHa(props.curah_hujan_mm) ??
    (typeof ctx.macroCurahHujanMm === 'number' ? ctx.macroCurahHujanMm : 145);
  const curahHujanNormal = 150;
  const curahHujanDiffPct = Math.round(((curahHujanMm - curahHujanNormal) / curahHujanNormal) * 100);

  const rawHara = String(props.status_hara || ctx.macroStatusHara || 'normal').toLowerCase();
  const statusHara: 'optimal' | 'normal' | 'rendah' | 'kritis' =
    rawHara === 'kritis'
      ? 'kritis'
      : rawHara === 'rendah'
      ? 'rendah'
      : rawHara === 'optimal'
      ? 'optimal'
      : 'normal';

  const ndvi =
    parseNumericHa(props.ndvi) ??
    (typeof ctx.macroNdvi === 'number'
      ? ctx.macroNdvi
      : risikoManual === 'kritis' || kondisiTanaman === 'hama_berat'
      ? 0.51
      : risikoManual === 'tinggi' || kondisiTanaman === 'kekeringan'
      ? 0.59
      : risikoManual === 'waspada' || kondisiTanaman === 'hama_ringan'
      ? 0.68
      : 0.76);
  const evi = Number(Math.max(0.35, ndvi - 0.04).toFixed(2));

  const soilMoisture =
    parseNumericHa(props.soil_moisture) ??
    (typeof ctx.macroSoilMoisture === 'number'
      ? ctx.macroSoilMoisture
      : curahHujanMm < 100
      ? 0.22
      : 0.29);

  // Capaian Produksi (%)
  const explicitCapaian = parseNumericHa(props.capaian_produksi_pct);
  const capaianPct =
    explicitCapaian !== null
      ? explicitCapaian
      : risikoManual === 'kritis'
      ? 52
      : risikoManual === 'tinggi' || risikoManual === 'rawan'
      ? 64
      : risikoManual === 'waspada'
      ? 78
      : 96;

  const produksiAktualTon = Number(((targetProduksiTon * capaianPct) / 100).toFixed(2));
  const yieldTonPerHa = Number((produksiAktualTon / luasHa).toFixed(1));
  const perubahanProduksiPct = Number((capaianPct - 100).toFixed(1));

  // Penentuan Tingkat Risiko 4 Warna (Aman / Waspada / Rawan / Kritis)
  // Menghormati status pemulihan bertahap (`recovery_tier`) + aturan penurunan alami (decay) jika tidak dirawat
  const explicitRecoveryTier = String(props.recovery_tier || '').toLowerCase();
  const hasRecoveryTier =
    explicitRecoveryTier === 'critical' ||
    explicitRecoveryTier === 'high' ||
    explicitRecoveryTier === 'moderate' ||
    explicitRecoveryTier === 'normal';

  let tier: RiskTier = 'normal';
  if (hasRecoveryTier) {
    tier = explicitRecoveryTier as RiskTier;
    // Penurunan alami (decay) jika blok tidak mendapat perawatan terverifikasi melebihi batas hari
    if (hariSejakRawat >= 18 || Boolean(kendalaAktif && /darurat|kritis/i.test(kendalaAktif))) {
      tier = 'critical';
    } else if (hariSejakRawat > 14 && (tier === 'normal' || tier === 'moderate')) {
      tier = 'high';
    } else if (hariSejakRawat >= 10 && tier === 'normal') {
      tier = 'moderate';
    }
  } else if (
    risikoManual === 'kritis' ||
    kondisiTanaman === 'hama_berat' ||
    capaianPct < 55 ||
    ndvi < 0.55 ||
    hariSejakRawat >= 18 ||
    Boolean(kendalaAktif && /darurat|kritis/i.test(kendalaAktif))
  ) {
    tier = 'critical';
  } else if (
    risikoManual === 'tinggi' ||
    risikoManual === 'rawan' ||
    kondisiTanaman === 'kekeringan' ||
    kondisiTanaman === 'tergenang' ||
    capaianPct < 70 ||
    ndvi < 0.65 ||
    hariSejakRawat > 14 ||
    statusHara === 'kritis'
  ) {
    tier = 'high';
  } else if (
    risikoManual === 'waspada' ||
    kondisiTanaman === 'hama_ringan' ||
    capaianPct < 85 ||
    ndvi < 0.75 ||
    hariSejakRawat >= 10 ||
    statusHara === 'rendah'
  ) {
    tier = 'moderate';
  } else {
    tier = 'normal';
  }

  // =========================================================================
  // RUMUS PEMBOBOTAN 5 FAKTOR ROOT CAUSE ANALYSIS (DINORMALISASI MENJADI 100%)
  // =========================================================================
  // 1. Faktor Defisit Air & Curah Hujan
  let scoreAir = 10;
  if (curahHujanMm < 90 || soilMoisture < 0.22 || kondisiTanaman === 'kekeringan') scoreAir = 46;
  else if (curahHujanMm < 120 || soilMoisture < 0.26 || kondisiTanaman === 'tergenang') scoreAir = 32;
  else if (curahHujanMm < 140) scoreAir = 18;

  // 2. Faktor Status Hara (N, P, K) & Pemupukan
  let scoreHara = 10;
  if (statusHara === 'kritis') scoreHara = 38;
  else if (statusHara === 'rendah') scoreHara = 30;
  else if (statusHara === 'normal') scoreHara = 16;

  // 3. Faktor Status Vegetasi (NDVI) & Serangan Hama/Penyakit
  let scoreVegetasi = 10;
  if (kondisiTanaman === 'hama_berat' || ndvi < 0.55) scoreVegetasi = 42;
  else if (kondisiTanaman === 'hama_ringan' || ndvi < 0.65) scoreVegetasi = 26;
  else if (ndvi < 0.74) scoreVegetasi = 16;

  // 4. Faktor Rotasi Panen / Keterlambatan Pusingan Petik & Perawatan
  let scoreRotasi = 8;
  if (hariSejakRawat > 14) scoreRotasi = 28;
  else if (hariSejakRawat >= 10) scoreRotasi = 18;

  // 5. Faktor Umur Tanaman (Vigor Alami)
  let scoreUmur = 8;
  if (umurTanamanTahun >= 20) scoreUmur = 22;
  else if (umurTanamanTahun >= 12) scoreUmur = 14;
  else scoreUmur = 10;

  const rawTotal = scoreAir + scoreHara + scoreVegetasi + scoreRotasi + scoreUmur;
  const pctAir = Math.round((scoreAir / rawTotal) * 100);
  const pctHara = Math.round((scoreHara / rawTotal) * 100);
  const pctVegetasi = Math.round((scoreVegetasi / rawTotal) * 100);
  const pctRotasi = Math.round((scoreRotasi / rawTotal) * 100);
  const pctUmur = Math.max(1, 100 - (pctAir + pctHara + pctVegetasi + pctRotasi));

  const rcaFactors: RcaFactor[] = [
    {
      key: 'air' as const,
      label: 'Defisit air (curah hujan & kelembaban rendah)',
      percentage: pctAir,
      color: '#EF4444',
      detail: `Curah hujan ${curahHujanMm} mm (${curahHujanDiffPct}% vs normal), Soil Moisture ${soilMoisture.toFixed(2)} m³/m³`,
    },
    {
      key: 'hara' as const,
      label: 'Status hara (N, K) rendah / jadwal pupuk',
      percentage: pctHara,
      color: '#F59E0B',
      detail: `Status hara laboratorium: ${statusHara.toUpperCase()}`,
    },
    {
      key: 'vegetasi' as const,
      label: 'Status vegetasi (NDVI menurun & gangguan hama)',
      percentage: pctVegetasi,
      color: '#EAB308',
      detail: `Indeks NDVI ${ndvi.toFixed(2)} (EVI ${evi.toFixed(2)}), Kondisi: ${kondisiTanaman.replace('_', ' ')}`,
    },
    {
      key: 'rotasi' as const,
      label: 'Interval rotasi panen / pusingan petik',
      percentage: pctRotasi,
      color: '#10B981',
      detail: `Interval ${hariSejakRawat} hari sejak aktivitas perawatan/panen terakhir`,
    },
    {
      key: 'umur' as const,
      label: `Faktor tren vigor & umur tanaman (${umurTanamanTahun} thn)`,
      percentage: pctUmur,
      color: '#34D399',
      detail: `Tahun tanam ${tahunTanam} (${umurTanamanTahun} tahun)`,
    },
  ].sort((a, b) => b.percentage - a.percentage);

  // =========================================================================
  // DIAGNOSIS MASALAH SPESIFIK BERDASARKAN WARNA BLOK (UNTUK POP-UP & TABEL)
  // =========================================================================
  const problemBullets: string[] = [];
  if (perubahanProduksiPct < -10) {
    problemBullets.push(
      `Penurunan produktivitas ${perubahanProduksiPct}% di bawah target (${yieldTonPerHa} vs ${targetYieldTonPerHa} ton/ha).`
    );
  }
  if (hariSejakRawat > 14) {
    problemBullets.push(
      `Keterlambatan rotasi petik/perawatan: sudah ${hariSejakRawat} hari belum dilakukan tindakan (batas normal ≤ 14 hari).`
    );
  } else if (hariSejakRawat >= 10) {
    problemBullets.push(`Rotasi petik memasuki hari ke-${hariSejakRawat} (mendekati batas maksimum 14 hari).`);
  }
  if (curahHujanMm < 110 || kondisiTanaman === 'kekeringan') {
    problemBullets.push(
      `Defisit pasokan air: curah hujan ${curahHujanMm} mm (${curahHujanDiffPct}%) dan kelembaban tanah rendah (${soilMoisture.toFixed(2)} m³/m³).`
    );
  }
  if (statusHara === 'kritis' || statusHara === 'rendah') {
    problemBullets.push(`Defisit unsur hara makro (N, K) berstatus ${statusHara.toUpperCase()} berdasarkan evaluasi kebun.`);
  }
  if (kondisiTanaman === 'hama_berat') {
    problemBullets.push('Serangan hama/penyakit intensitas berat (Helopeltis / Cacar Daun) menurunkan kerapatan tajuk.');
  } else if (kondisiTanaman === 'hama_ringan') {
    problemBullets.push('Indikasi awal gangguan hama ringan dan pertumbuhan gulma pada piringan tanaman.');
  }
  if (kendalaAktif) {
    problemBullets.push(`Laporan Kendala Aktif: ${kendalaAktif}.`);
  }
  if (problemBullets.length === 0) {
    problemBullets.push('Kondisi agronomi blok stabil, vigor tanaman sehat, dan capaian panen sesuai rencana kerja.');
  }

  const problemSummary =
    String(props.indikasi_masalah || '').trim() ||
    (tier === 'critical'
      ? 'Stres vegetasi, defisit air, indikasi hara rendah & keterlambatan rotasi.'
      : tier === 'high'
      ? 'Penurunan vigor tanaman, kelembaban tanah rendah, efisiensi hara menurun.'
      : tier === 'moderate'
      ? 'Vegetasi sedang, rotasi perawatan mendekati batas pusingan.'
      : 'Pertumbuhan vegetasi dan capaian produksi optimal.');

  // =========================================================================
  // MESIN REKOMENDASI TINDAKAN OTOMATIS (RULE-BASED AGRONOMY ENGINE)
  // =========================================================================
  const recommendations: string[] = [];
  if (tier === 'critical' || tier === 'high') {
    recommendations.push('Lakukan inspeksi lapangan prioritas dan verifikasi fisik kondisi tanaman bersama Asisten Kebun.');
  }
  if (scoreAir >= 25) {
    recommendations.push('Evaluasi dan perbaiki manajemen air (pembersihan rorak, saluran drainase, atau suplai irigasi).');
  }
  if (scoreHara >= 20) {
    recommendations.push('Lakukan pemupukan korektif (utama N dan K / NPK) sesuai dosis rekomendasi hasil analisis tanah & daun.');
  }
  if (kondisiTanaman === 'hama_berat' || kondisiTanaman === 'hama_ringan') {
    recommendations.push('Jadwalkan penyemprotan pengendalian hama/penyakit terfokus (Helopeltis / Cacar Daun) dan sanitasi gulma.');
  }
  if (hariSejakRawat > 12) {
    recommendations.push(`Tambahkan alokasi tenaga kerja (HK) untuk segera menuntaskan rotasi petik/panen (tercatat H-${hariSejakRawat}).`);
  }
  recommendations.push('Monitoring ulang indeks vegetasi (NDVI) dan evaluasi realisasi produksi dalam 1 bulan.');

  // Normalisasi ke 3 status utama sesuai arahan atasan (Aman, Rawan, Kritis - tanpa Waspada)
  const normalizedTier: ThreeTierStatus =
    tier === 'critical' ? 'critical' : tier === 'high' || tier === 'moderate' ? 'high' : 'normal';
  void normalizedTier;

  // =========================================================================
  // DIAGNOSA TERPISAH 1: KESEHATAN TANAMAN (NDVI, Hama/Penyakit, Hara, Iklim/Air)
  // =========================================================================
  const healthIndications: string[] = [];
  const healthRecommendations: string[] = [];
  const healthRecoveryActions: string[] = [];

  if (kondisiTanaman === 'hama_berat') {
    healthIndications.push('Serangan hama/penyakit intensitas berat (Helopeltis / Cacar Daun / busuk akar).');
    healthRecommendations.push('Lakukan pengendalian hama terpadu (PHT) & penyemprotan selektif segera.');
    healthRecoveryActions.push('Aplikasi PHT / Penyemprotan Terarah & Isolasi Area Terinfeksi');
  } else if (kondisiTanaman === 'hama_ringan') {
    healthIndications.push('Indikasi awal hama ringan / pertumbuhan gulma pada piringan tanaman.');
    healthRecommendations.push('Lakukan penyiangan gulma & pengamatan ambang kendali hama.');
    healthRecoveryActions.push('Penyiangan Gulma & Sanitasi Piringan Blok');
  }
  if (ndvi < 0.6) {
    healthIndications.push(`Indeks vegetasi (NDVI ${ndvi.toFixed(2)}) rendah, menunjukkan stres berat pada tajuk daun.`);
    healthRecommendations.push('Inspeksi fisik daun & uji pH/hara tanah cepat bersama Asisten Kebun.');
    healthRecoveryActions.push('Inspeksi Fisik Lapangan & Pemulihan Vigor Tajuk');
  } else if (ndvi < 0.7) {
    healthIndications.push(`Indeks vegetasi (NDVI ${ndvi.toFixed(2)}) mulai menurun di bawah standar sehat (≥ 0.70).`);
    healthRecommendations.push('Pantau perkembangan vigor daun dan pastikan kecukupan air serta hara.');
    healthRecoveryActions.push('Pemantauan Vigor Daun & Pemupukan Daun/Hara Mikro');
  }
  if (curahHujanMm < 100 || kondisiTanaman === 'kekeringan') {
    healthIndications.push(`Defisit air: curah hujan ${curahHujanMm} mm & kelembapan tanah ${soilMoisture.toFixed(2)} m³/m³.`);
    healthRecommendations.push('Aktifkan penyiraman/irigasi blok dan lakukan pemulsaan tanah.');
    healthRecoveryActions.push('Penyiraman Darurat / Perbaikan Saluran Irigasi & Pemulsaan');
  }
  if (statusHara === 'kritis' || statusHara === 'rendah') {
    healthIndications.push(`Uji hara laboratorium N-P-K berstatus ${statusHara.toUpperCase()}.`);
    healthRecommendations.push('Berikan pemupukan korektif N-P-K sesuai dosis laboratorium.');
    healthRecoveryActions.push('Pemupukan Korektif N-P-K Sesuai Dosis Rekomendasi Lab');
  }
  if (kendalaAktif) {
    healthIndications.push(`Laporan kendala lapangan: ${kendalaAktif}.`);
  }

  let healthTier: ThreeTierStatus = 'normal';
  if (kondisiTanaman === 'hama_berat' || ndvi < 0.58 || statusHara === 'kritis') {
    healthTier = 'critical';
  } else if (
    kondisiTanaman === 'hama_ringan' ||
    kondisiTanaman === 'kekeringan' ||
    ndvi < 0.7 ||
    statusHara === 'rendah' ||
    curahHujanMm < 100 ||
    Boolean(kendalaAktif)
  ) {
    healthTier = 'high';
  }

  if (healthIndications.length === 0) {
    healthIndications.push(
      `Vegetasi sehat (NDVI ${ndvi.toFixed(2)}), hara ${statusHara.toUpperCase()}, tidak ada laporan hama/stres air.`
    );
    healthRecommendations.push('Pertahankan pemeliharaan rutin, sanitasi gulma, dan pengamatan hama berkala.');
    healthRecoveryActions.push('Pemeliharaan Preventif & Sanitasi Rutin Blok');
  }

  // =========================================================================
  // DIAGNOSA TERPISAH 2: PRODUKTIVITAS (UTAMA - Capaian Yield, Rotasi Rawat, & Faktor Kesehatan)
  // Prinsip: "Aman = sehat & produktivitas bagus; sehat belum tentu produktivitasnya bagus."
  // Degradasi otomatis: Jika kebun tidak diurus (>14 hari Rawan, >30 hari Kritis).
  // =========================================================================
  const prodIndications: string[] = [];
  const prodRecommendations: string[] = [];
  const prodActions: string[] = [];

  if (capaianPct < 70) {
    prodIndications.push(
      `Capaian produksi kritis (${capaianPct}% dari target RKAP: ${yieldTonPerHa} vs ${targetYieldTonPerHa} ton/ha).`
    );
    prodRecommendations.push('Audit menyeluruh kehilangan panen, populasi tegakan, dan evaluasi dosis pupuk.');
    prodActions.push('Audit Kehilangan Panen + Pemupukan Korektif & Penambahan HK');
  } else if (capaianPct < 85) {
    prodIndications.push(
      `Produktivitas di bawah target (${capaianPct}% dari target RKAP: ${yieldTonPerHa} vs ${targetYieldTonPerHa} ton/ha).`
    );
    prodRecommendations.push('Evaluasi pusingan petik/panen dan jadwalkan pemupukan susulan.');
    prodActions.push('Evaluasi Pusingan Panen & Pemupukan Susulan Berimbang');
  }

  if (hariSejakRawat > 30) {
    prodIndications.push(
      `Degradasi otomatis: blok tidak dirawat selama ${hariSejakRawat} hari (>30 hari tanpa catatan lapangan).`
    );
    prodRecommendations.push('Segera turunkan tim perawatan darurat dan input laporan harian untuk pemulihan.');
    prodActions.push('Penanganan Darurat Blok Terbengkalai & Normalisasi Rotasi');
  } else if (hariSejakRawat > 14) {
    prodIndications.push(
      `Keterlambatan rotasi perawatan: sudah ${hariSejakRawat} hari sejak aktivitas terakhir (batas normal ≤14 hari).`
    );
    prodRecommendations.push('Tambahkan alokasi HK untuk menuntaskan rotasi rawat/petik blok.');
    prodActions.push('Normalisasi Jadwal Perawatan & Tambahan Tenaga Kerja (HK)');
  }

  if (healthTier !== 'normal') {
    prodIndications.push(
      `Faktor kesehatan tanaman berstatus ${healthTier === 'critical' ? 'KRITIS' : 'RAWAN'} turut menekan potensi hasil panen.`
    );
    prodRecommendations.push('Selesaikan tahap pemulihan kesehatan tanaman agar tonase kembali optimal.');
    prodActions.push('Tindak Lanjut Pemulihan Kesehatan Tanaman Terintegrasi');
  }

  let prodTier: ThreeTierStatus = 'normal';
  if (capaianPct < 70 || hariSejakRawat > 30 || healthTier === 'critical') {
    prodTier = 'critical';
  } else if (capaianPct < 85 || hariSejakRawat > 14 || healthTier === 'high') {
    prodTier = 'high';
  }

  if (prodIndications.length === 0) {
    prodIndications.push(
      `Produktivitas optimal (${capaianPct}% target RKAP, ${yieldTonPerHa} ton/ha) dengan tanaman sehat & rotasi terawat (H-${hariSejakRawat}).`
    );
    prodRecommendations.push('Pertahankan jadwal panen, dosis pemupukan standar, dan pelaporan rutin mandor.');
    prodActions.push('Jaga Rotasi Panen & Pemeliharaan Standar RKAP');
  }

  const healthMeta = RISK_TIER_META[healthTier];
  const prodMeta = RISK_TIER_META[prodTier];

  const sourceParts: string[] = ['Kalkulasi Sistem'];
  if (props.aktivitas_terakhir) sourceParts.push('Catatan Lapangan');
  if (ctx.macroCurahHujanMm || ctx.macroStatusHara) sourceParts.push('Data Makro Iklim/Hara');
  sourceParts.push('Data Spasial & NDVI');
  const transparentSource = sourceParts.join(' + ');

  const productivityDiagnosis: CategoryDiagnosis = {
    tier: prodTier,
    tierBadge: prodTier === 'critical' ? 'Kritis' : prodTier === 'high' ? 'Rawan' : 'Aman',
    color: prodMeta.color,
    sourceLabel: transparentSource,
    summary:
      prodTier === 'normal'
        ? `Produktivitas Aman (${capaianPct}% target RKAP) dan kondisi vegetasi sehat.`
        : prodTier === 'high'
        ? healthTier === 'normal'
          ? `Tanaman sehat, namun Produktivitas Rawan (${capaianPct}% target RKAP) perlu tindakan peningkatan hasil.`
          : `Produktivitas Rawan (${capaianPct}% target RKAP) dipengaruhi gangguan rotasi/kesehatan.`
        : `Produktivitas Kritis (${capaianPct}% target RKAP) membutuhkan action plan prioritas segera.`,
    indications: prodIndications,
    recommendations: prodRecommendations,
    actions: prodActions,
  };

  const healthDiagnosis: CategoryDiagnosis = {
    tier: healthTier,
    tierBadge: healthTier === 'critical' ? 'Kritis' : healthTier === 'high' ? 'Rawan' : 'Aman',
    color: healthMeta.color,
    sourceLabel: transparentSource,
    summary:
      healthTier === 'normal'
        ? prodTier === 'normal'
          ? `Kesehatan tanaman Aman (NDVI ${ndvi.toFixed(2)}) dan produktivitas blok terjaga optimal.`
          : `Kesehatan tanaman fisik Aman (NDVI ${ndvi.toFixed(2)}), namun produktivitas blok masih ${prodMeta.shortLabel}.`
        : healthTier === 'high'
        ? `Kesehatan tanaman Rawan (NDVI ${ndvi.toFixed(2)}), perlu pemulihan bertahap di lapangan.`
        : `Kesehatan tanaman Kritis (NDVI ${ndvi.toFixed(2)}), wajib isolasi dan pemulihan intensif.`,
    indications: healthIndications,
    recommendations: healthRecommendations,
    actions: healthRecoveryActions,
  };

  // Bangun status progres pemulihan bertahap untuk blok non-Aman (Kritis / Rawan)
  let recoveryProgress: RecoveryProgressState | undefined;
  if (normalizedTier !== 'normal') {
    const storedChecklist = Array.isArray(props.recovery_checklist)
      ? (props.recovery_checklist as RecoveryChecklistItem[])
      : [];
    const activeChecklist =
      storedChecklist.length > 0 && hasRecoveryTier && explicitRecoveryTier === normalizedTier
        ? storedChecklist
        : buildChecklistForTier(normalizedTier, {
            ...props,
            curah_hujan_mm: curahHujanMm,
            soil_moisture: soilMoisture,
            status_hara: statusHara,
            kondisi_tanaman: kondisiTanaman,
          });
    const solvedCount = activeChecklist.filter((c) => c.solved).length;
    recoveryProgress = {
      currentTier: normalizedTier,
      nextTier: getNextTier(normalizedTier),
      checklist: activeChecklist,
      solvedCount,
      totalRequired: activeChecklist.length,
      lastPromotedAt:
        typeof props.recovery_last_promoted_at === 'string' ? props.recovery_last_promoted_at : undefined,
      lastPromotionNote:
        typeof props.recovery_last_note === 'string' ? props.recovery_last_note : undefined,
    };
  }

  return {
    featId,
    blokName: intel.blokName,
    afdelingName: intel.afdelingGroup || 'Afdeling Utama',
    komoditas: intel.commodity.label,
    luasHa,
    umurTanamanTahun,
    tier: prodTier,
    tierLabel: prodMeta.label,
    tierBadge: prodMeta.badge,
    color: prodMeta.color,
    produksiAktualTon,
    targetProduksiTon,
    yieldTonPerHa,
    targetYieldTonPerHa,
    capaianPct,
    perubahanProduksiPct,
    ndvi: Number(ndvi.toFixed(2)),
    evi,
    curahHujanMm,
    curahHujanDiffPct,
    soilMoisture: Number(soilMoisture.toFixed(2)),
    statusHara,
    hariSejakRawat,
    aktivitasTerakhir: String(props.aktivitas_terakhir || 'Pemeliharaan Rutin'),
    tanggalAktivitasTerakhir: tglAktStr || '2026-11-20',
    problemSummary,
    problemBullets,
    rcaFactors,
    recommendations: recommendations.slice(0, 4),
    recoveryProgress,
    productivityDiagnosis,
    healthDiagnosis,
  };
}
