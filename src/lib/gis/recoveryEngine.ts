/**
 * Mesin Pemulihan Bertahap Blok Perkebunan (Progressive Recovery & RCA Action Engine)
 *
 * Prinsip Kerja (Real-Life Agronomy):
 * 1. Perubahan warna/tingkat risiko blok TIDAK instan dari Kritis langsung ke Aman.
 *    Urutan naik tingkat wajib bertahap: Kritis (Merah) -> Rawan (Oranye) -> Waspada (Kuning) -> Aman (Hijau).
 * 2. Perubahan hanya terjadi setelah catatan aktivitas mandor DIVERIFIKASI (Asisten Kebun) atau DISETUJUI (Kepala Kebun / Admin).
 * 3. Setiap tingkat risiko memiliki daftar Masalah RCA Prioritas (misal: Air, Hara/Pupuk, Hama/Penyakit, atau Perawatan Rutin).
 *    - Jika baru 1 dari 2 masalah selesai: status warna BELUM berubah, hanya progres pemulihan yang bertambah (1/2).
 *    - Setelah SEMUA masalah prioritas pada tahap tersebut selesai & terverifikasi: barulah status naik 1 tingkat!
 * 4. Jika mandor melaporkan kondisi memburuk (hama berat / penanda kritis) atau blok dibiarkan > 10 / > 14 / > 18 hari tanpa perawatan terverifikasi,
 *    status dapat turun kembali (regresi alami).
 */

import type { RiskTier } from './rcaEngine';

export type RcaIssueKey = 'air' | 'hara' | 'hama' | 'perawatan';

export interface RecoveryChecklistItem {
  key: RcaIssueKey;
  label: string;
  requiredAction: string;
  solved: boolean;
  solvedByActivity?: string;
  solvedAt?: string;
}

export interface RecoveryProgressState {
  currentTier: RiskTier;
  nextTier: RiskTier | null;
  checklist: RecoveryChecklistItem[];
  solvedCount: number;
  totalRequired: number;
  lastPromotedAt?: string;
  lastPromotionNote?: string;
}

const TIER_ORDER: RiskTier[] = ['critical', 'high', 'moderate', 'normal'];

export function getNextTier(tier: RiskTier): RiskTier | null {
  const idx = TIER_ORDER.indexOf(tier);
  if (idx < 0 || idx >= TIER_ORDER.length - 1) return null;
  return TIER_ORDER[idx + 1];
}

export function getTierLabelId(tier: RiskTier): string {
  switch (tier) {
    case 'critical':
      return 'Kritis (Merah)';
    case 'high':
      return 'Rawan (Oranye)';
    case 'moderate':
      return 'Waspada (Kuning)';
    case 'normal':
      return 'Aman (Hijau)';
  }
}

/**
 * Mengklasifikasikan suatu aktivitas mandor (kategori + nama aktivitas + catatan)
 * ke dalam jenis masalah RCA apa saja yang diselesaikannya.
 */
export function classifyActivitySolvedIssues(
  kategori: string,
  namaAktivitas: string,
  catatan?: string | null
): RcaIssueKey[] {
  const text = `${kategori || ''} ${namaAktivitas || ''} ${catatan || ''}`.toLowerCase();
  const solved = new Set<RcaIssueKey>();

  // 1. Masalah Air / Irigasi / Drainase
  if (
    kategori === 'penyiraman' ||
    /siram|penyiraman|irigasi|air|drainase|rorak|saluran|kekeringan/i.test(text)
  ) {
    solved.add('air');
  }

  // 2. Masalah Hara / Pemupukan
  if (
    kategori === 'pemupukan' ||
    /pupuk|pemupukan|npk|urea|phonska|za\b|mop|kieserite|kompos|hara/i.test(text)
  ) {
    solved.add('hara');
  }

  // 3. Masalah Hama / Penyakit
  if (
    kategori === 'hama_penyakit' ||
    /hama|penyakit|semprot|helopeltis|cacar|fungisida|insektisida|pestisida/i.test(text)
  ) {
    solved.add('hama');
  }

  // 4. Perawatan / Rotasi / Panen / Pangkas / Sanitasi
  if (
    kategori === 'pemeliharaan' ||
    kategori === 'panen' ||
    kategori === 'pangkas' ||
    kategori === 'pengolahan_tanah' ||
    /rawat|pemeliharaan|gulma|weeding|bumbun|pangkas|petik|panen|tebang|sanitasi|klentek|kepras|gulud|inspeksi/i.test(
      text
    )
  ) {
    solved.add('perawatan');
  }

  // Fallback: jika aktivitas valid tapi tidak cocok spesifik, anggap sebagai perawatan rutin
  if (solved.size === 0) {
    solved.add('perawatan');
  }

  return Array.from(solved);
}

/**
 * Menentukan daftar checklist masalah RCA prioritas yang WAJIB diselesaikan pada blok saat ini
 * agar bisa naik 1 tingkat ke tahap berikutnya.
 */
export function buildChecklistForTier(
  tier: RiskTier,
  atribut: Record<string, unknown>
): RecoveryChecklistItem[] {
  if (tier === 'normal') {
    return [];
  }

  const items: RecoveryChecklistItem[] = [];
  const curahHujan = Number(atribut.curah_hujan_mm);
  const soilMoisture = Number(atribut.soil_moisture);
  const statusHara = String(atribut.status_hara || 'normal').toLowerCase();
  const kondisi = String(atribut.kondisi_tanaman || 'sehat').toLowerCase();

  const hasWaterIssue =
    (Number.isFinite(curahHujan) && curahHujan > 0 && curahHujan < 110) ||
    (Number.isFinite(soilMoisture) && soilMoisture > 0 && soilMoisture < 0.24) ||
    kondisi === 'kekeringan' ||
    kondisi === 'tergenang';

  const hasNutrientIssue = statusHara === 'kritis' || statusHara === 'rendah';
  const hasPestIssue = kondisi === 'hama_berat' || kondisi === 'hama_ringan';

  if (tier === 'critical') {
    // Tahap Kritis: wajib selesaikan semua akar masalah RCA yang aktif (Air, Hara, Hama)
    if (hasWaterIssue) {
      items.push({
        key: 'air',
        label: 'Defisit Air / Kekeringan',
        requiredAction: 'Penyiraman, Irigasi, atau Perbaikan Rorak/Drainase',
        solved: false,
      });
    }
    if (hasNutrientIssue) {
      items.push({
        key: 'hara',
        label: 'Defisit Hara & Penurunan Produktivitas',
        requiredAction: 'Pemupukan Korektif (NPK / ZA / Phonska / Urea)',
        solved: false,
      });
    }
    if (hasPestIssue) {
      items.push({
        key: 'hama',
        label: 'Serangan Hama / Penyakit',
        requiredAction: 'Pengendalian Hama/Penyakit & Sanitasi',
        solved: false,
      });
    }
    // Jika Kritis murni karena keterlambatan rotasi tanpa defisit air/hara/hama
    if (items.length === 0) {
      items.push({
        key: 'perawatan',
        label: 'Keterlambatan Rotasi Perawatan',
        requiredAction: 'Pemeliharaan Rutin / Pembersihan / Panen',
        solved: false,
      });
    }
  } else if (tier === 'high') {
    // Tahap Rawan: butuh perawatan lanjutan (jika masih ada masalah hara/hama atau perawatan rutin)
    if (hasPestIssue) {
      items.push({
        key: 'hama',
        label: 'Pemulihan Sisa Hama / Gulma',
        requiredAction: 'Pengendalian Hama / Sanitasi Gulma',
        solved: false,
      });
    }
    if (hasWaterIssue) {
      items.push({
        key: 'air',
        label: 'Stabilisasi Kelembaban Tanah',
        requiredAction: 'Penyiraman Susulan / Pemeliharaan Saluran Air',
        solved: false,
      });
    }
    // Minimal selalu ada 1 tindakan perawatan lanjutan di tahap Rawan -> Waspada
    if (items.length === 0) {
      items.push({
        key: 'perawatan',
        label: 'Pemeliharaan Lanjutan & Evaluasi Vigor',
        requiredAction: 'Pemeliharaan Rutin / Penyiangan / Pemupukan Susulan',
        solved: false,
      });
    }
  } else if (tier === 'moderate') {
    // Tahap Waspada -> Aman: butuh 1 tindakan pemeliharaan rutin / panen / inspeksi yang terverifikasi sehat
    items.push({
      key: 'perawatan',
      label: 'Pemeliharaan Rutin & Verifikasi Pulih',
      requiredAction: 'Pemeliharaan Rutin / Panen / Sanitasi Kebun (Kondisi Sehat)',
      solved: false,
    });
  }

  return items;
}

/**
 * Menentukan tier awal suatu blok dari atribut geospasialnya sebelum progres pemulihan.
 */
export function inferCurrentTierFromAtribut(atribut: Record<string, unknown>): RiskTier {
  const explicitTier = String(atribut.recovery_tier || '').toLowerCase();
  if (
    explicitTier === 'critical' ||
    explicitTier === 'high' ||
    explicitTier === 'moderate' ||
    explicitTier === 'normal'
  ) {
    return explicitTier as RiskTier;
  }

  const capaian = Number(atribut.capaian_produksi_pct);
  const ndvi = Number(atribut.ndvi);
  const hariRawat = Number(atribut.hari_sejak_rawat);
  const risikoManual = String(atribut.status_risiko_manual || '').toLowerCase();
  const kondisi = String(atribut.kondisi_tanaman || 'sehat').toLowerCase();
  const statusHara = String(atribut.status_hara || 'normal').toLowerCase();
  const kendalaAktif = String(atribut.kendala_aktif || '').trim();

  if (
    risikoManual === 'kritis' ||
    kondisi === 'hama_berat' ||
    (Number.isFinite(capaian) && capaian > 0 && capaian < 55) ||
    (Number.isFinite(ndvi) && ndvi > 0 && ndvi < 0.55) ||
    (Number.isFinite(hariRawat) && hariRawat >= 18) ||
    Boolean(kendalaAktif && /darurat|kritis/i.test(kendalaAktif))
  ) {
    return 'critical';
  }
  if (
    risikoManual === 'tinggi' ||
    risikoManual === 'rawan' ||
    kondisi === 'kekeringan' ||
    kondisi === 'tergenang' ||
    (Number.isFinite(capaian) && capaian > 0 && capaian < 70) ||
    (Number.isFinite(ndvi) && ndvi > 0 && ndvi < 0.65) ||
    (Number.isFinite(hariRawat) && hariRawat > 14) ||
    statusHara === 'kritis'
  ) {
    return 'high';
  }
  if (
    risikoManual === 'waspada' ||
    kondisi === 'hama_ringan' ||
    (Number.isFinite(capaian) && capaian > 0 && capaian < 85) ||
    (Number.isFinite(ndvi) && ndvi > 0 && ndvi < 0.75) ||
    (Number.isFinite(hariRawat) && hariRawat >= 10) ||
    statusHara === 'rendah'
  ) {
    return 'moderate';
  }
  return 'normal';
}

/**
 * Memproses 1 catatan aktivitas yang BARU SAJA DIVERIFIKASI / DISETUJUI terhadap atribut blok,
 * menghasilkan patch atribut JSONB baru untuk `public.fitur_peta`.
 *
 * Aturan:
 * - Jika laporan menyatakan kondisi memburuk (`hama_berat` atau penanda `kritis`), blok langsung regresi ke Kritis.
 * - Jika laporan menyatakan `rawan` / `kekeringan` / `tergenang` pada blok yang sedang Aman/Waspada, blok turun ke Rawan.
 * - Jika blok sedang dalam proses pemulihan (Kritis / Rawan / Waspada):
 *   1. Cocokkan jenis aktivitas dengan checklist masalah RCA yang belum selesai.
 *   2. Jika belum semua masalah selesai -> warna/tier TETAP, hanya checklist yang diperbarui.
 *   3. Jika SEMUA masalah pada tahap ini sudah selesai -> naik 1 tingkat saja (Kritis -> Rawan -> Waspada -> Aman),
 *      perbaiki angka indikator secara bertahap, lalu buat checklist baru untuk tahap berikutnya!
 */
export function applyVerifiedActivityToAtribut(
  existingAtribut: Record<string, unknown>,
  activity: {
    kategori: string;
    namaAktivitas: string;
    tanggal: string;
    kondisiTanaman: string;
    statusRisikoManual: string;
    catatan?: string | null;
  }
): {
  updatedAtribut: Record<string, unknown>;
  promoted: boolean;
  fromTier: RiskTier;
  toTier: RiskTier;
  progressSummary: string;
} {
  const nextAtribut: Record<string, unknown> = { ...existingAtribut };
  const fromTier = inferCurrentTierFromAtribut(nextAtribut);

  // Hitung hari_sejak_rawat menjadi 0 karena baru saja dilakukan aktivitas terverifikasi
  const parsedDate = Date.parse(activity.tanggal);
  const daysDiff = !Number.isNaN(parsedDate)
    ? Math.max(0, Math.round((Date.now() - parsedDate) / 86400000))
    : 0;
  nextAtribut.hari_sejak_rawat = daysDiff;

  const risikoManual = String(activity.statusRisikoManual || '').toLowerCase();
  const kondisi = String(activity.kondisiTanaman || 'sehat').toLowerCase();

  // 1. Cek Regresi (jika mandor melaporkan kondisi memburuk / kritis)
  if (risikoManual === 'kritis' || kondisi === 'hama_berat') {
    const newChecklist = buildChecklistForTier('critical', {
      ...nextAtribut,
      kondisi_tanaman: kondisi,
      status_risiko_manual: risikoManual,
    });
    nextAtribut.recovery_tier = 'critical';
    nextAtribut.recovery_checklist = newChecklist;
    nextAtribut.recovery_last_note = `Status turun ke Kritis karena laporan kondisi "${kondisi}" (${activity.tanggal}).`;
    return {
      updatedAtribut: nextAtribut,
      promoted: false,
      fromTier,
      toTier: 'critical',
      progressSummary: `Blok berstatus Kritis (0/${newChecklist.length} masalah selesai).`,
    };
  }

  // Jika blok sedang Aman/Waspada tapi mandor lapor rawan
  if (
    (fromTier === 'normal' || fromTier === 'moderate') &&
    (risikoManual === 'rawan' || risikoManual === 'tinggi')
  ) {
    const newChecklist = buildChecklistForTier('high', {
      ...nextAtribut,
      kondisi_tanaman: kondisi,
      status_risiko_manual: risikoManual,
    });
    nextAtribut.recovery_tier = 'high';
    nextAtribut.recovery_checklist = newChecklist;
    nextAtribut.recovery_last_note = `Status turun ke Rawan berdasarkan penanda lapangan (${activity.tanggal}).`;
    return {
      updatedAtribut: nextAtribut,
      promoted: false,
      fromTier,
      toTier: 'high',
      progressSummary: `Blok berstatus Rawan (0/${newChecklist.length} tindakan lanjutan selesai).`,
    };
  }

  // Jika sudah Aman (Hijau), pertahankan Aman
  if (fromTier === 'normal') {
    nextAtribut.recovery_tier = 'normal';
    nextAtribut.recovery_checklist = [];
    nextAtribut.recovery_last_note = `Kondisi Aman terjaga melalui aktivitas "${activity.namaAktivitas}" (${activity.tanggal}).`;
    return {
      updatedAtribut: nextAtribut,
      promoted: false,
      fromTier: 'normal',
      toTier: 'normal',
      progressSummary: 'Blok dalam kondisi Aman (Optimal).',
    };
  }

  // 2. Ambil atau inisialisasi checklist masalah RCA untuk tier saat ini
  let checklist: RecoveryChecklistItem[] = Array.isArray(nextAtribut.recovery_checklist)
    ? (nextAtribut.recovery_checklist as RecoveryChecklistItem[]).map((c) => ({ ...c }))
    : [];

  if (checklist.length === 0) {
    checklist = buildChecklistForTier(fromTier, nextAtribut);
  }

  // 3. Tandai item checklist yang terselesaikan oleh aktivitas terverifikasi ini
  const solvedKeys = classifyActivitySolvedIssues(
    activity.kategori,
    activity.namaAktivitas,
    activity.catatan
  );

  const newlySolvedLabels: string[] = [];
  for (const item of checklist) {
    if (!item.solved) {
      // Pada tahap high/moderate, item 'perawatan' bisa diselesaikan oleh tindakan agronomi apa saja yang terverifikasi
      const matchesDirectly = solvedKeys.includes(item.key);
      const matchesGeneralCare =
        item.key === 'perawatan' &&
        (solvedKeys.includes('perawatan') ||
          solvedKeys.includes('hara') ||
          solvedKeys.includes('air') ||
          solvedKeys.includes('hama'));

      if (matchesDirectly || matchesGeneralCare) {
        item.solved = true;
        item.solvedByActivity = activity.namaAktivitas;
        item.solvedAt = activity.tanggal;
        newlySolvedLabels.push(item.label);
      }
    }
  }

  const solvedCount = checklist.filter((c) => c.solved).length;
  const totalRequired = checklist.length;

  // 4. Cek apakah SEMUA masalah pada tahap ini telah terselesaikan
  if (totalRequired > 0 && solvedCount >= totalRequired) {
    const targetTier = getNextTier(fromTier) || 'normal';

    // Naikkan metrik agronomi secara BERTAHAP & REALISTIS sesuai tier baru
    if (targetTier === 'high') {
      // Kritis -> Rawan: stres berkurang, tapi belum pulih penuh
      const prevCapaian = Number(nextAtribut.capaian_produksi_pct) || 52;
      const prevNdvi = Number(nextAtribut.ndvi) || 0.51;
      const prevMoist = Number(nextAtribut.soil_moisture) || 0.19;
      const prevRain = Number(nextAtribut.curah_hujan_mm) || 78;

      nextAtribut.capaian_produksi_pct = Math.max(64, Math.min(68, prevCapaian + 12));
      nextAtribut.ndvi = Number(Math.max(0.61, Math.min(0.64, prevNdvi + 0.1)).toFixed(2));
      nextAtribut.soil_moisture = Number(Math.max(0.24, prevMoist + 0.05).toFixed(2));
      nextAtribut.curah_hujan_mm = Math.max(115, prevRain);
      if (String(nextAtribut.status_hara || '').toLowerCase() === 'kritis') {
        nextAtribut.status_hara = 'rendah';
      }
      nextAtribut.indikasi_masalah =
        'Tahap pemulihan dari Kritis ke Rawan: masalah utama telah ditangani, butuh perawatan lanjutan agar stabil.';
    } else if (targetTier === 'moderate') {
      // Rawan -> Waspada: vegetasi dan produksi mulai pulih
      const prevCapaian = Number(nextAtribut.capaian_produksi_pct) || 64;
      const prevNdvi = Number(nextAtribut.ndvi) || 0.62;
      const prevMoist = Number(nextAtribut.soil_moisture) || 0.24;

      nextAtribut.capaian_produksi_pct = Math.max(78, Math.min(82, prevCapaian + 14));
      nextAtribut.ndvi = Number(Math.max(0.71, Math.min(0.74, prevNdvi + 0.09)).toFixed(2));
      nextAtribut.soil_moisture = Number(Math.max(0.27, prevMoist + 0.03).toFixed(2));
      if (String(nextAtribut.status_hara || '').toLowerCase() === 'rendah') {
        nextAtribut.status_hara = 'normal';
      }
      nextAtribut.indikasi_masalah =
        'Tahap pemulihan menuju Aman: kondisi tanaman membaik, lanjutkan rotasi perawatan rutin.';
    } else if (targetTier === 'normal') {
      // Waspada -> Aman: pulih sempurna
      nextAtribut.capaian_produksi_pct = 92;
      nextAtribut.ndvi = 0.79;
      nextAtribut.soil_moisture = 0.3;
      nextAtribut.status_hara = 'optimal';
      nextAtribut.indikasi_masalah =
        'Blok telah pulih ke kondisi Aman (Optimal) melalui rangkaian perawatan terverifikasi.';
    }

    const nextChecklist = buildChecklistForTier(targetTier, nextAtribut);
    nextAtribut.recovery_tier = targetTier;
    nextAtribut.recovery_checklist = nextChecklist;
    nextAtribut.recovery_last_promoted_at = activity.tanggal;
    nextAtribut.recovery_last_note = `Naik tingkat dari ${getTierLabelId(fromTier)} ke ${getTierLabelId(targetTier)} setelah semua masalah tahap sebelumnya teratasi (${activity.tanggal}).`;

    return {
      updatedAtribut: nextAtribut,
      promoted: true,
      fromTier,
      toTier: targetTier,
      progressSummary: `Semua masalah (${solvedCount}/${totalRequired}) teratasi! Status blok naik bertahap: ${getTierLabelId(fromTier)} -> ${getTierLabelId(targetTier)}.`,
    };
  }

  // Belum semua masalah selesai -> warna TETAP pada fromTier, simpan progres checklist
  nextAtribut.recovery_tier = fromTier;
  nextAtribut.recovery_checklist = checklist;
  const remainingLabels = checklist.filter((c) => !c.solved).map((c) => c.label);
  nextAtribut.recovery_last_note =
    newlySolvedLabels.length > 0
      ? `Progres pemulihan (${solvedCount}/${totalRequired}): ${newlySolvedLabels.join(', ')} selesai. Tersisa: ${remainingLabels.join(', ')}.`
      : `Aktivitas "${activity.namaAktivitas}" tercatat. Progres pemulihan (${solvedCount}/${totalRequired}), tersisa: ${remainingLabels.join(', ')}.`;

  return {
    updatedAtribut: nextAtribut,
    promoted: false,
    fromTier,
    toTier: fromTier,
    progressSummary: `Progres pemulihan tahap ${getTierLabelId(fromTier)}: ${solvedCount}/${totalRequired} masalah selesai (warna tetap sampai semua masalah teratasi).`,
  };
}
