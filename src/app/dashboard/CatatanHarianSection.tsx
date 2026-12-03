'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type {
  MasterAktivitas,
  CatatanAktivitasBlok,
  LaporanKendalaLapangan,
  StatusVerifikasiLaporan,
} from '@/types/perkebunan';
import { canApproveKepalaKebun, canVerifyAsisten, type PenggunaPublik } from '@/types/auth';
import type { AfdelingRecord, KebunRecord } from './dashboardHelpers';
import { KATEGORI_KENDALA_OPTIONS } from '@/components/gis/monitoring/CreateParcelModal';
import { HistoryFilterBar, HistoryPagination, useHistoryFilter } from './historyFilter';
import { exportRowsToCsv } from '@/lib/exportCsv';
import { getTodayWib } from '@/lib/dateWib';
import {
  COMMODITY_DISEASE_GROUPS,
  PLANT_DISEASE_CATALOG,
  resolveCommodityKeysFromHint,
} from '@/lib/gis/diseaseCatalog';

interface BlokSimple {
  id: number;
  kebun_id: number;
  afdeling_id: number | null;
  kode_blok: string;
  nama_blok: string;
  komoditas: string | null;
  aktivitas_terakhir?: string | null;
  tanggal_aktivitas_terakhir?: string | null;
}

interface CatatanHarianSectionProps {
  user: PenggunaPublik | null;
  kebunList: KebunRecord[];
  afdelingList: AfdelingRecord[];
  blokList: BlokSimple[];
  masterAktivitasList: MasterAktivitas[];
  onRefreshMaster: () => Promise<void>;
  setBanner: (b: { type: 'success' | 'error'; text: string }) => void;
}

export default function CatatanHarianSection({
  user,
  kebunList,
  afdelingList,
  blokList,
  masterAktivitasList,
  onRefreshMaster,
  setBanner,
}: CatatanHarianSectionProps) {
  const [subTab, setSubTab] = useState<'catatan_harian' | 'laporan_kendala'>('catatan_harian');

  const isAdmin = user?.peran === 'admin';
  const userCanVerifyAsisten = canVerifyAsisten(user?.peran);
  const userCanApproveKepala = canApproveKepalaKebun(user?.peran);
  const isAfdelingLocked = Boolean(user && user.peran !== 'admin' && user.afdeling_id);
  const lockedAfdelingId = isAfdelingLocked && user?.afdeling_id ? Number(user.afdeling_id) : null;
  const lockedKebunId = useMemo(() => {
    if (!lockedAfdelingId) return user && user.peran !== 'admin' && user.kebun_id ? Number(user.kebun_id) : null;
    const afd = afdelingList.find((a) => Number(a.id) === lockedAfdelingId);
    return afd ? Number(afd.kebun_id) : user?.kebun_id ? Number(user.kebun_id) : null;
  }, [lockedAfdelingId, afdelingList, user]);
  const isMandorLocked = Boolean(lockedKebunId || lockedAfdelingId);

  // Data States
  const [catatanList, setCatatanList] = useState<CatatanAktivitasBlok[]>([]);
  const [kendalaList, setKendalaList] = useState<LaporanKendalaLapangan[]>([]);
  const [loadingLogs, setLoadingLogs] = useState<boolean>(true);

  // Form State: Catatan Harian Blok
  const [selectedKebunId, setSelectedKebunId] = useState<number | null>(null);
  const [selectedAfdelingId, setSelectedAfdelingId] = useState<number | null>(null);
  const [selectedBlokId, setSelectedBlokId] = useState<number | null>(null);
  const [blokSearch, setBlokSearch] = useState<string>('');
  const [kategoriFilter, setKategoriFilter] = useState<'all' | 'panen' | 'pemupukan' | 'pemeliharaan' | 'hama_penyakit'>('all');
  const [selectedAktivitasId, setSelectedAktivitasId] = useState<number | null>(null);
  const [tanggalAktivitas, setTanggalAktivitas] = useState<string>('');

  useEffect(() => {
    const t = setTimeout(() => {
      setTanggalAktivitas((prev) => prev || getTodayWib());
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const [volumeHasil, setVolumeHasil] = useState<string>('');
  const [tenagaKerjaHk, setTenagaKerjaHk] = useState<string>('');
  const [pusinganPetik, setPusinganPetik] = useState<string>('');
  const [persenPeko, setPersenPeko] = useState<string>('');
  const [jenisPupuk, setJenisPupuk] = useState<string>('NPK 15-15-15');
  const [dosisKg, setDosisKg] = useState<string>('');
  const [targetDosisKg, setTargetDosisKg] = useState<string>('');
  const [luasDikerjakanHa, setLuasDikerjakanHa] = useState<string>('');
  const [jenisHamaPenyakit, setJenisHamaPenyakit] = useState<string>('Helopeltis');
  const [tingkatSerangan, setTingkatSerangan] = useState<string>('ringan');
  const [kondisiTanaman, setKondisiTanaman] = useState<string>('sehat');
  const [statusRisikoManual, setStatusRisikoManual] = useState<string>('normal');
  const [catatanText, setCatatanText] = useState<string>('');
  const [submittingCatatan, setSubmittingCatatan] = useState<boolean>(false);

  // Form State: Lapor Kendala Lapangan
  const [judulKendala, setJudulKendala] = useState<string>('');
  const [kategoriKendala, setKategoriKendala] = useState<string>('jalan_akses');
  const [tingkatUrgensi, setTingkatUrgensi] = useState<'rendah' | 'sedang' | 'darurat'>('sedang');
  const [deskripsiKendala, setDeskripsiKendala] = useState<string>('');
  const [submittingKendala, setSubmittingKendala] = useState<boolean>(false);

  // Filter Riwayat
  const [filterStatusVerif, setFilterStatusVerif] = useState<string>('all');
  const [processingId, setProcessingId] = useState<number | null>(null);

  // Modal Penolakan (Asisten / Kepala Kebun) & Revisi (Mandor / Asisten)
  const [rejectModal, setRejectModal] = useState<{
    type: 'catatan' | 'kendala';
    id: number;
    title: string;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [reviseModal, setReviseModal] = useState<{
    type: 'catatan' | 'kendala';
    id: number;
    title: string;
    reason: string;
  } | null>(null);
  const [reviseText, setReviseText] = useState<string>('');

  const effectiveKebunId = useMemo(() => {
    if (lockedKebunId) return lockedKebunId;
    if (selectedKebunId && kebunList.some((k) => Number(k.id) === Number(selectedKebunId))) {
      return selectedKebunId;
    }
    if (kebunList.length > 0) {
      const def =
        kebunList.find((k) => k.nama_kebun.toLowerCase().includes('gamboeng')) ||
        kebunList.find((k) => k.nama_kebun.toLowerCase().includes('bakalan')) ||
        kebunList[0];
      return Number(def.id);
    }
    return null;
  }, [lockedKebunId, selectedKebunId, kebunList]);

  const effectiveAfdelingId = lockedAfdelingId ?? selectedAfdelingId;

  const fetchLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const [cRes, kRes] = await Promise.all([
        fetch('/api/catatan-aktivitas', { cache: 'no-store' }),
        fetch('/api/laporan-kendala', { cache: 'no-store' }),
      ]);
      if (cRes.ok) {
        const cj = await cRes.json();
        setCatatanList(cj.data || []);
      }
      if (kRes.ok) {
        const kj = await kRes.json();
        setKendalaList(kj.data || []);
      }
    } catch (err) {
      console.error('Failed to fetch catatan & kendala:', err);
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchLogs();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchLogs]);

  // Filter Afdeling berdasarkan Kebun
  const availableAfdelings = useMemo(() => {
    if (lockedAfdelingId) {
      return afdelingList.filter((a) => Number(a.id) === lockedAfdelingId);
    }
    if (!effectiveKebunId) return afdelingList;
    return afdelingList.filter((a) => Number(a.kebun_id) === Number(effectiveKebunId));
  }, [afdelingList, effectiveKebunId, lockedAfdelingId]);

  // Filter Blok berdasarkan Kebun, Afdeling, dan Pencarian Teks
  const availableBloks = useMemo(() => {
    return blokList
      .filter((b) => {
        if (lockedAfdelingId && Number(b.afdeling_id) !== lockedAfdelingId) return false;
        if (effectiveKebunId && Number(b.kebun_id) !== Number(effectiveKebunId)) return false;
        if (effectiveAfdelingId && Number(b.afdeling_id) !== Number(effectiveAfdelingId)) return false;
        if (blokSearch.trim()) {
          const q = blokSearch.trim().toLowerCase();
          return (
            b.nama_blok.toLowerCase().includes(q) ||
            b.kode_blok.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.nama_blok.localeCompare(b.nama_blok, 'id', { numeric: true }));
  }, [blokList, lockedAfdelingId, effectiveKebunId, effectiveAfdelingId, blokSearch]);

  const effectiveBlokId = useMemo(() => {
    if (selectedBlokId && availableBloks.some((b) => Number(b.id) === Number(selectedBlokId))) {
      return selectedBlokId;
    }
    return availableBloks.length > 0 ? Number(availableBloks[0].id) : null;
  }, [availableBloks, selectedBlokId]);

  // Deteksi Komoditas Aktif dari Kebun/Blok terpilih untuk menyaring Master Aktivitas
  const activeKomoditas = useMemo(() => {
    const blk = blokList.find((b) => Number(b.id) === Number(effectiveBlokId));
    if (blk?.komoditas) return blk.komoditas;
    const kbn = kebunList.find((k) => Number(k.id) === Number(effectiveKebunId));
    return kbn?.komoditas || 'Teh';
  }, [blokList, effectiveBlokId, kebunList, effectiveKebunId]);

  const availableAktivitas = useMemo(() => {
    const activeOnly = masterAktivitasList.filter((a) => a.is_aktif);
    const byKomoditas = activeOnly.filter(
      (a) =>
        a.komoditas.toLowerCase() === activeKomoditas.toLowerCase() ||
        a.komoditas.toLowerCase() === 'umum'
    );
    const pool = byKomoditas.length > 0 ? byKomoditas : activeOnly;
    if (kategoriFilter === 'all') return pool;
    const byKat = pool.filter((a) => {
      if (kategoriFilter === 'pemeliharaan') {
        return ['pemeliharaan', 'pangkas', 'penyiraman', 'pengolahan_tanah'].includes(a.kategori);
      }
      return a.kategori === kategoriFilter;
    });
    return byKat.length > 0 ? byKat : pool;
  }, [masterAktivitasList, activeKomoditas, kategoriFilter]);

  const effectiveAktivitasId = useMemo(() => {
    if (selectedAktivitasId && availableAktivitas.some((a) => Number(a.id) === Number(selectedAktivitasId))) {
      return selectedAktivitasId;
    }
    return availableAktivitas.length > 0 ? Number(availableAktivitas[0].id) : null;
  }, [availableAktivitas, selectedAktivitasId]);

  const currentAktivitasObj = useMemo(
    () => masterAktivitasList.find((a) => Number(a.id) === Number(effectiveAktivitasId)),
    [masterAktivitasList, effectiveAktivitasId]
  );

  const activeKategoriGroup = useMemo<'panen' | 'pemupukan' | 'hama_penyakit' | 'pemeliharaan'>(() => {
    const kat = (currentAktivitasObj?.kategori || '').toLowerCase();
    if (kat === 'panen') return 'panen';
    if (kat === 'pemupukan') return 'pemupukan';
    if (kat === 'hama_penyakit') return 'hama_penyakit';
    return 'pemeliharaan';
  }, [currentAktivitasObj]);

  // Submit Catatan Harian Blok
  const handleSubmitCatatan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveBlokId) {
      setBanner({ type: 'error', text: 'Pilih Blok / Petak terlebih dahulu.' });
      return;
    }
    if (!effectiveAktivitasId) {
      setBanner({ type: 'error', text: 'Pilih Jenis Aktivitas dari Master Data.' });
      return;
    }

    setSubmittingCatatan(true);
    try {
      const res = await fetch('/api/catatan-aktivitas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blok_id: effectiveBlokId,
          aktivitas_id: effectiveAktivitasId,
          tanggal_aktivitas: tanggalAktivitas,
          volume_hasil: volumeHasil && !isNaN(Number(volumeHasil)) ? Number(volumeHasil) : 0,
          satuan: currentAktivitasObj?.satuan_hasil || 'Kg',
          tenaga_kerja_hk: tenagaKerjaHk && !isNaN(parseInt(tenagaKerjaHk, 10)) ? parseInt(tenagaKerjaHk, 10) : 0,
          pusingan_petik:
            activeKategoriGroup === 'panen' && pusinganPetik && !isNaN(parseInt(pusinganPetik, 10))
              ? parseInt(pusinganPetik, 10)
              : null,
          persen_peko:
            activeKategoriGroup === 'panen' && persenPeko && !isNaN(Number(persenPeko))
              ? Number(persenPeko)
              : null,
          jenis_pupuk: activeKategoriGroup === 'pemupukan' ? jenisPupuk : null,
          dosis_kg:
            activeKategoriGroup === 'pemupukan' && dosisKg && !isNaN(Number(dosisKg))
              ? Number(dosisKg)
              : null,
          target_dosis_kg:
            activeKategoriGroup === 'pemupukan' && targetDosisKg && !isNaN(Number(targetDosisKg))
              ? Number(targetDosisKg)
              : null,
          luas_dikerjakan_ha:
            luasDikerjakanHa && !isNaN(Number(luasDikerjakanHa)) ? Number(luasDikerjakanHa) : null,
          jenis_hama_penyakit: activeKategoriGroup === 'hama_penyakit' ? jenisHamaPenyakit : null,
          tingkat_serangan: activeKategoriGroup === 'hama_penyakit' ? tingkatSerangan : null,
          kondisi_tanaman: kondisiTanaman,
          status_risiko_manual: statusRisikoManual,
          catatan: catatanText.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || json.detail || 'Gagal menyimpan catatan harian.');
      }

      setBanner({
        type: 'success',
        text: json.message || 'Catatan lapangan berhasil disimpan.',
      });
      setVolumeHasil('');
      setTenagaKerjaHk('');
      setPusinganPetik('');
      setPersenPeko('');
      setDosisKg('');
      setTargetDosisKg('');
      setLuasDikerjakanHa('');
      setCatatanText('');
      await Promise.all([fetchLogs(), onRefreshMaster()]);
    } catch (err: unknown) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan catatan.',
      });
    } finally {
      setSubmittingCatatan(false);
    }
  };

  // Submit Laporan Kendala Lapangan dari Dashboard
  const handleSubmitKendala = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!judulKendala.trim()) {
      setBanner({ type: 'error', text: 'Judul kendala lapangan wajib diisi.' });
      return;
    }

    setSubmittingKendala(true);
    try {
      const res = await fetch('/api/laporan-kendala', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kebun_id: effectiveKebunId,
          afdeling_id: effectiveAfdelingId,
          blok_id: effectiveBlokId,
          judul_kendala: judulKendala.trim(),
          kategori_kendala: kategoriKendala,
          tingkat_urgensi: tingkatUrgensi,
          deskripsi: deskripsiKendala.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Gagal mengirim laporan kendala.');

      setBanner({
        type: 'success',
        text: json.message || 'Laporan kendala berhasil dikirim ke Asisten Kebun & Kepala Kebun.',
      });
      setJudulKendala('');
      setDeskripsiKendala('');
      await fetchLogs();
    } catch (err: unknown) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mengirim laporan kendala.',
      });
    } finally {
      setSubmittingKendala(false);
    }
  };

  // Handler Verifikasi Berjenjang (Asisten Kebun -> Kepala Kebun), Tolak, & Revisi
  const handleVerifyCatatan = async (
    id: number,
    nextStatus: StatusVerifikasiLaporan,
    options?: { catatan_verifikasi?: string; catatan?: string }
  ) => {
    setProcessingId(id);
    try {
      const res = await fetch('/api/catatan-aktivitas', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          status_verifikasi: nextStatus,
          ...(options?.catatan_verifikasi ? { catatan_verifikasi: options.catatan_verifikasi } : {}),
          ...(options?.catatan ? { catatan: options.catatan } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Gagal memverifikasi catatan.');
      setBanner({ type: 'success', text: json.message });
      await fetchLogs();
    } catch (err: unknown) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memverifikasi catatan.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleVerifyKendala = async (
    id: number,
    nextStatus: StatusVerifikasiLaporan,
    options?: { catatan_tindak_lanjut?: string; deskripsi?: string }
  ) => {
    setProcessingId(id);
    try {
      const res = await fetch('/api/laporan-kendala', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          status_verifikasi: nextStatus,
          ...(options?.catatan_tindak_lanjut ? { catatan_tindak_lanjut: options.catatan_tindak_lanjut } : {}),
          ...(options?.deskripsi ? { deskripsi: options.deskripsi } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Gagal memperbarui status kendala.');
      setBanner({ type: 'success', text: json.message });
      await fetchLogs();
    } catch (err: unknown) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memperbarui status kendala.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModal) return;
    const reason = rejectReason.trim();
    if (!reason) {
      setBanner({ type: 'error', text: 'Alasan penolakan wajib diisi agar bisa direvisi.' });
      return;
    }
    const target = rejectModal;
    setRejectModal(null);
    setRejectReason('');
    if (target.type === 'catatan') {
      await handleVerifyCatatan(target.id, 'ditolak', { catatan_verifikasi: reason });
    } else {
      await handleVerifyKendala(target.id, 'ditolak', { catatan_tindak_lanjut: reason });
    }
  };

  const handleConfirmRevise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviseModal) return;
    const target = reviseModal;
    const updatedNote = reviseText.trim();
    setReviseModal(null);
    setReviseText('');
    if (target.type === 'catatan') {
      await handleVerifyCatatan(target.id, 'menunggu_asisten', {
        catatan: updatedNote || undefined,
      });
    } else {
      await handleVerifyKendala(target.id, 'menunggu_asisten', {
        deskripsi: updatedNote || undefined,
      });
    }
  };

  const renderVerificationBadge = (status?: StatusVerifikasiLaporan) => {
    switch (status) {
      case 'disetujui_kepala_kebun':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            ✓ Disetujui Kepala Kebun
          </span>
        );
      case 'diverifikasi_asisten':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#00D2FF]/15 text-[#00D2FF] border border-[#00D2FF]/30">
            ✓ Terverifikasi Asisten
          </span>
        );
      case 'selesai':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
            ✓ Selesai Ditindaklanjuti
          </span>
        );
      case 'ditolak':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
            ✕ Ditolak / Revisi
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
            ⏳ Menunggu Verifikasi Asisten
          </span>
        );
    }
  };

  const filteredCatatanList = useMemo(() => {
    if (filterStatusVerif === 'all') return catatanList;
    return catatanList.filter((c) => (c.status_verifikasi || 'menunggu_asisten') === filterStatusVerif);
  }, [catatanList, filterStatusVerif]);

  const filteredKendalaList = useMemo(() => {
    if (filterStatusVerif === 'all') return kendalaList;
    return kendalaList.filter((k) => k.status_verifikasi === filterStatusVerif);
  }, [kendalaList, filterStatusVerif]);

  const getCatatanDate = useCallback((c: CatatanAktivitasBlok) => c.tanggal_aktivitas || c.dibuat_pada, []);
  const getKendalaDate = useCallback((k: LaporanKendalaLapangan) => k.dibuat_pada, []);

  const catatanHistory = useHistoryFilter(filteredCatatanList, getCatatanDate, 10);
  const kendalaHistory = useHistoryFilter(filteredKendalaList, getKendalaDate, 10);

  return (
    <div className="space-y-5">
      {/* Banner Penugasan Afdeling Mandor (Jika Akun Terkunci Afdeling) */}
      {isMandorLocked && (
        <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold text-[10px] uppercase border border-emerald-500/30">
              Wilayah Tugas Mandor
            </span>
            <span className="text-[#E2E8F0]">
              Akun Anda ditugaskan khusus pada{' '}
              <strong className="text-emerald-400">{user?.afdeling_nama || 'Afdeling Tugas'}</strong>
              {user?.kebun_nama ? ` (${user.kebun_nama})` : ''}. Seluruh pilihan blok otomatis disesuaikan dengan afdeling Anda.
            </span>
          </div>
        </div>
      )}

      {/* Sub-Tab Navigation: Catatan Harian Blok vs Laporan Kendala Lapangan */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#101726] border border-[#1E2942] p-2 rounded-2xl">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('catatan_harian')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 border ${
              subTab === 'catatan_harian'
                ? 'bg-[#00D2FF]/20 text-[#00D2FF] border-[#00D2FF]/50 shadow-sm'
                : 'bg-[#131D31] text-[#8B9BB4] border-transparent hover:text-white'
            }`}
          >
            <span>📋 Catatan Harian Blok (Panen &amp; Perlakuan)</span>
            <span className="px-1.5 py-0.2 rounded bg-[#0D1322] text-[10px] font-mono text-[#00D2FF]">
              {catatanList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('laporan_kendala')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2 border ${
              subTab === 'laporan_kendala'
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm'
                : 'bg-[#131D31] text-[#8B9BB4] border-transparent hover:text-white'
            }`}
          >
            <span>⚠️ Lapor Kendala Lapangan (Terintegrasi Digitasi Peta)</span>
            <span className="px-1.5 py-0.2 rounded bg-[#0D1322] text-[10px] font-mono text-amber-300">
              {kendalaList.length}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 pr-2">
          <span className="text-[11px] text-[#8B9BB4]">Filter Status:</span>
          <select
            value={filterStatusVerif}
            onChange={(e) => setFilterStatusVerif(e.target.value)}
            className="bg-[#131D31] border border-[#1E2942] rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#00D2FF]"
          >
            <option value="all">Semua Status Verifikasi</option>
            <option value="menunggu_asisten">Menunggu Verifikasi Asisten</option>
            <option value="diverifikasi_asisten">Terverifikasi Asisten</option>
            <option value="disetujui_kepala_kebun">Disetujui Kepala Kebun</option>
            <option value="selesai">Selesai Ditindaklanjuti</option>
            <option value="ditolak">Ditolak / Revisi</option>
          </select>
        </div>
      </div>

      {/* =====================================================================
          SUB-TAB 1: FORM & RIWAYAT CATATAN HARIAN BLOK (MANDOR -> ASISTEN -> KEPALA KEBUN)
          ===================================================================== */}
      {subTab === 'catatan_harian' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Kolom Kiri: Form Input Catatan Harian */}
          <div className="lg:col-span-5 bg-[#101726] border border-[#1E2942] rounded-2xl p-5 space-y-4 self-start">
            <div className="border-b border-[#1E2942] pb-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#00D2FF] bg-[#00D2FF]/10 px-2 py-0.5 rounded border border-[#00D2FF]/30">
                  Form Operasional Mandor
                </span>
                <span className="text-[10px] text-emerald-400 font-semibold">
                  Sinkron Otomatis ke Pop-up Peta
                </span>
              </div>
              <h3 className="text-sm font-bold text-white mt-1.5">
                Input Catatan Harian Blok / Petak
              </h3>
              <p className="text-[11px] text-[#8B9BB4] mt-0.5">
                Data langsung memperbarui kolom Aktivitas Terakhir di Pop-up Peta GIS dan masuk antrean verifikasi Asisten Kebun.
              </p>
            </div>

            <form onSubmit={handleSubmitCatatan} className="space-y-3.5 text-xs">
              {/* Pilihan Kebun & Afdeling */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                    Unit Kebun
                  </label>
                  <select
                    disabled={Boolean(lockedKebunId)}
                    value={effectiveKebunId || ''}
                    onChange={(e) => {
                      setSelectedKebunId(Number(e.target.value) || null);
                      setSelectedAfdelingId(null);
                      setSelectedBlokId(null);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white disabled:opacity-60"
                  >
                    {kebunList.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.nama_kebun} ({k.komoditas || 'Umum'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                    Afdeling
                  </label>
                  <select
                    disabled={Boolean(lockedAfdelingId)}
                    value={effectiveAfdelingId || ''}
                    onChange={(e) => {
                      setSelectedAfdelingId(Number(e.target.value) || null);
                      setSelectedBlokId(null);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white disabled:opacity-60"
                  >
                    {!lockedAfdelingId && <option value="">Semua Afdeling</option>}
                    {availableAfdelings.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nama_afdeling}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Pencarian & Pemilihan Blok */}
              <div className="p-3 rounded-xl bg-[#0D1322] border border-[#1E2942] space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-white">
                    Pilih Blok / Petak <span className="text-rose-400">*</span>
                  </label>
                  <span className="text-[10px] font-mono text-[#00D2FF]">
                    {availableBloks.length} Blok Tersedia
                  </span>
                </div>
                <input
                  type="text"
                  value={blokSearch}
                  onChange={(e) => setBlokSearch(e.target.value)}
                  placeholder="Cari nama atau kode blok (misal: BLOK 01-1, GPA 2)..."
                  className="w-full px-3 py-1.5 rounded-lg bg-[#131D31] border border-[#1E2942] text-xs text-white placeholder-[#566680] focus:outline-none focus:border-[#00D2FF]"
                />
                <select
                  required
                  value={effectiveBlokId || ''}
                  onChange={(e) => setSelectedBlokId(Number(e.target.value) || null)}
                  className="w-full px-3 py-2 rounded-lg bg-[#131D31] border border-[#00D2FF]/50 text-xs text-white font-semibold focus:outline-none"
                >
                  {availableBloks.length === 0 ? (
                    <option value="">-- Tidak ada blok yang cocok --</option>
                  ) : (
                    availableBloks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nama_blok} ({b.kode_blok})
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Filter Cepat Kategori Pekerjaan */}
              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1.5">
                  Kategori Kegiatan (Menyesuaikan Form &amp; Monitoring)
                </label>
                <div className="grid grid-cols-5 gap-1 bg-[#0D1322] p-1 rounded-xl border border-[#1E2942] text-[10.5px]">
                  {[
                    { id: 'all', label: 'Semua' },
                    { id: 'panen', label: 'Produksi' },
                    { id: 'pemupukan', label: 'Pupuk' },
                    { id: 'pemeliharaan', label: 'Rawat' },
                    { id: 'hama_penyakit', label: 'Kesehatan' },
                  ].map((kat) => (
                    <button
                      key={kat.id}
                      type="button"
                      onClick={() => {
                        setKategoriFilter(kat.id as typeof kategoriFilter);
                        setSelectedAktivitasId(null);
                      }}
                      className={`py-1.5 px-1 rounded-lg font-semibold transition cursor-pointer truncate ${
                        kategoriFilter === kat.id
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-[#8B9BB4] hover:text-white'
                      }`}
                    >
                      {kat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tanggal & Jenis Aktivitas dari Master Data */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                    Tanggal Pengerjaan <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggalAktivitas}
                    onChange={(e) => setTanggalAktivitas(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                    Jenis Aktivitas ({activeKomoditas}) <span className="text-rose-400">*</span>
                  </label>
                  <select
                    required
                    value={effectiveAktivitasId || ''}
                    onChange={(e) => setSelectedAktivitasId(Number(e.target.value) || null)}
                    className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-semibold"
                  >
                    {availableAktivitas.map((akt) => (
                      <option key={akt.id} value={akt.id}>
                        [{akt.komoditas}] {akt.nama_aktivitas}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* KOLOM DINAMIS BERDASARKAN KATEGORI AKTIVITAS */}
              {activeKategoriGroup === 'panen' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Volume Panen ({currentAktivitasObj?.satuan_hasil || 'Kg'})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={volumeHasil}
                        onChange={(e) => setVolumeHasil(e.target.value)}
                        placeholder={`Contoh: 450 (${currentAktivitasObj?.satuan_hasil || 'Kg'})`}
                        className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-emerald-400 font-bold font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Tenaga Kerja (HK / Pemetik)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={tenagaKerjaHk}
                        onChange={(e) => setTenagaKerjaHk(e.target.value)}
                        placeholder="Contoh: 18 HK"
                        className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Pusingan Petik (Hari ke-)
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="60"
                        value={pusinganPetik}
                        onChange={(e) => setPusinganPetik(e.target.value)}
                        placeholder="Contoh: 8"
                        className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Mutu Pucuk / % Peko (%)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="100"
                        value={persenPeko}
                        onChange={(e) => setPersenPeko(e.target.value)}
                        placeholder="Contoh: 65.5"
                        className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                </>
              )}

              {activeKategoriGroup === 'pemupukan' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Jenis Pupuk
                      </label>
                      <select
                        value={jenisPupuk}
                        onChange={(e) => setJenisPupuk(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-semibold"
                      >
                        <option value="NPK 15-15-15">NPK 15-15-15</option>
                        <option value="Urea">Urea (N)</option>
                        <option value="ZA">ZA (Amonium Sulfat)</option>
                        <option value="KCl / MOP">KCl / MOP (Kalium)</option>
                        <option value="TSP / SP-36">TSP / SP-36 (Fosfat)</option>
                        <option value="Dolomit">Dolomit / Kapur Pertanian</option>
                        <option value="Pupuk Organik">Pupuk Organik / Kompos</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Luas Dipupuk (Ha)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={luasDikerjakanHa}
                        onChange={(e) => setLuasDikerjakanHa(e.target.value)}
                        placeholder="Contoh: 4.5 Ha"
                        className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Realisasi (Kg)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={dosisKg}
                        onChange={(e) => setDosisKg(e.target.value)}
                        placeholder="350 Kg"
                        className="w-full px-2.5 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-emerald-400 font-bold font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Rencana (Kg)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={targetDosisKg}
                        onChange={(e) => setTargetDosisKg(e.target.value)}
                        placeholder="400 Kg"
                        className="w-full px-2.5 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-sky-300 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Tenaga (HK)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={tenagaKerjaHk}
                        onChange={(e) => setTenagaKerjaHk(e.target.value)}
                        placeholder="8 HK"
                        className="w-full px-2.5 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                </>
              )}

              {activeKategoriGroup === 'pemeliharaan' && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                      Luas Dikerjakan (Ha)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={luasDikerjakanHa}
                      onChange={(e) => setLuasDikerjakanHa(e.target.value)}
                      placeholder="3.2 Ha"
                      className="w-full px-2.5 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-emerald-400 font-bold font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                      Volume ({currentAktivitasObj?.satuan_hasil || 'Unit'})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={volumeHasil}
                      onChange={(e) => setVolumeHasil(e.target.value)}
                      placeholder="Opsional"
                      className="w-full px-2.5 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                      Tenaga Kerja (HK)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={tenagaKerjaHk}
                      onChange={(e) => setTenagaKerjaHk(e.target.value)}
                      placeholder="12 HK"
                      className="w-full px-2.5 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                    />
                  </div>
                </div>
              )}

              {activeKategoriGroup === 'hama_penyakit' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Jenis Hama / Penyakit
                      </label>
                      <select
                        value={jenisHamaPenyakit}
                        onChange={(e) => setJenisHamaPenyakit(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-semibold"
                      >
                        {(() => {
                          const activeKbn = kebunList.find((k) => Number(k.id) === Number(selectedKebunId));
                          const preferred = resolveCommodityKeysFromHint(
                            activeKbn?.komoditas,
                            activeKbn?.perusahaan,
                            activeKbn?.nama_kebun
                          );
                          const orderedGroups = [...COMMODITY_DISEASE_GROUPS].sort((a, b) => {
                            const ia = preferred.indexOf(a.key);
                            const ib = preferred.indexOf(b.key);
                            return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
                          });
                          return orderedGroups.map((grp) => (
                            <optgroup key={grp.key} label={`Penyakit ${grp.groupLabel}`}>
                              {PLANT_DISEASE_CATALOG.filter((d) => d.komoditas === grp.key).map((d) => (
                                <option key={d.id} value={d.nama}>
                                  {d.nama} ({d.patogen})
                                </option>
                              ))}
                            </optgroup>
                          ));
                        })()}
                        <optgroup label="Hama & Gangguan Umum">
                          <option value="Helopeltis">Helopeltis spp.</option>
                          <option value="Ulat Jengkal / Penggulung">Ulat Jengkal / Penggulung</option>
                          <option value="Penggerek Batang">Penggerek Batang</option>
                          <option value="Gulma Invasif">Gulma Invasif</option>
                        </optgroup>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Tingkat Serangan
                      </label>
                      <select
                        value={tingkatSerangan}
                        onChange={(e) => setTingkatSerangan(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-semibold"
                      >
                        <option value="ringan">Ringan (&lt; 15% Populasi)</option>
                        <option value="sedang">Sedang / Rawan (15% - 35%)</option>
                        <option value="berat">Berat / Sakit (&gt; 35%)</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Luas Ditangani (Ha)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={luasDikerjakanHa}
                        onChange={(e) => setLuasDikerjakanHa(e.target.value)}
                        placeholder="Contoh: 1.8 Ha"
                        className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-amber-300 font-bold font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                        Tenaga Kerja (HK)
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={tenagaKerjaHk}
                        onChange={(e) => setTenagaKerjaHk(e.target.value)}
                        placeholder="6 HK"
                        className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Kondisi Kesehatan & Status Produktivitas Blok (Murni 3 Tingkat) */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                    Kondisi Kesehatan Blok
                  </label>
                  <select
                    value={kondisiTanaman}
                    onChange={(e) => setKondisiTanaman(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white"
                  >
                    <option value="sehat">Sehat (Vigor Optimal)</option>
                    <option value="hama_ringan">Rawan (Gejala Hama Ringan)</option>
                    <option value="kekeringan">Rawan (Stres Air / Kekeringan)</option>
                    <option value="tergenang">Rawan (Genangan / Drainase)</option>
                    <option value="hama_berat">Sakit (Serangan Hama / Penyakit Berat)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                    Status Produktivitas Blok
                  </label>
                  <select
                    value={statusRisikoManual}
                    onChange={(e) => setStatusRisikoManual(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-semibold"
                  >
                    <option value="normal">Aman (Optimal)</option>
                    <option value="rawan">Rawan (Perlu Perhatian)</option>
                    <option value="kritis">Kritis (Tindakan Cepat)</option>
                  </select>
                </div>
              </div>

              {/* Catatan Lapangan */}
              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Catatan Lapangan
                </label>
                <textarea
                  rows={2}
                  value={catatanText}
                  onChange={(e) => setCatatanText(e.target.value)}
                  placeholder="Catatan tambahan pelaksanaan di blok..."
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingCatatan}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition cursor-pointer disabled:opacity-50"
              >
                {submittingCatatan ? 'Menyimpan & Menyinkronkan ke Peta...' : 'Simpan Catatan Lapangan'}
              </button>
            </form>
          </div>

          {/* Kolom Kanan: Tabel Riwayat Catatan Harian & Alur Verifikasi Asisten -> Kepala Kebun */}
          <div className="lg:col-span-7 bg-[#101726] border border-[#1E2942] rounded-2xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-[#1E2942] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Riwayat Catatan Harian &amp; Verifikasi Berjenjang
                </h3>
                <p className="text-[11px] text-[#8B9BB4]">
                  Alur Opsi C: Langsung terbit di Pop-up Peta GIS · Diverifikasi Asisten Kebun → Disetujui Kepala Kebun
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={catatanHistory.filtered.length === 0}
                  onClick={() =>
                    exportRowsToCsv(
                      'operasional-catatan-lapangan',
                      [
                        { key: 'tanggal', label: 'Tanggal' },
                        { key: 'kebun', label: 'Kebun' },
                        { key: 'afdeling', label: 'Afdeling' },
                        { key: 'blok', label: 'Blok' },
                        { key: 'kategori', label: 'Kategori' },
                        { key: 'aktivitas', label: 'Aktivitas' },
                        { key: 'volume', label: 'Volume Hasil' },
                        { key: 'satuan', label: 'Satuan' },
                        { key: 'hk', label: 'Tenaga Kerja (HK)' },
                        { key: 'luas_ha', label: 'Luas (Ha)' },
                        { key: 'kondisi', label: 'Kondisi Tanaman' },
                        { key: 'pupuk', label: 'Jenis & Dosis Pupuk' },
                        { key: 'petugas', label: 'Petugas' },
                        { key: 'status', label: 'Status Verifikasi' },
                        { key: 'catatan', label: 'Catatan' },
                      ],
                      catatanHistory.filtered.map((item) => ({
                        tanggal: item.tanggal_aktivitas,
                        kebun: item.nama_kebun || '-',
                        afdeling: item.nama_afdeling || '-',
                        blok: item.nama_blok,
                        kategori: item.kategori_aktivitas || '-',
                        aktivitas: item.nama_aktivitas,
                        volume: item.volume_hasil ?? '',
                        satuan: item.satuan || '',
                        hk: item.tenaga_kerja_hk ?? '',
                        luas_ha: item.luas_dikerjakan_ha ?? '',
                        kondisi: (item.kondisi_tanaman || 'sehat').replace(/_/g, ' '),
                        pupuk: item.jenis_pupuk ? `${item.jenis_pupuk} (${item.dosis_kg || 0} Kg)` : '',
                        petugas: item.nama_petugas || 'Mandor',
                        status: (item.status_verifikasi || 'menunggu_asisten').replace(/_/g, ' '),
                        catatan: item.catatan || '',
                      }))
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs text-emerald-300 font-bold cursor-pointer disabled:opacity-40"
                >
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={fetchLogs}
                  className="px-3 py-1.5 rounded-lg bg-[#131D31] hover:bg-[#1E2942] text-xs text-[#00D2FF] font-semibold cursor-pointer"
                >
                  Segarkan
                </button>
              </div>
            </div>

            <HistoryFilterBar ctrl={catatanHistory} />

            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#131D31] text-[#8B9BB4] text-[10px] font-bold uppercase border-b border-[#1E2942]">
                    <th className="py-3 px-3.5">Tanggal &amp; Blok</th>
                    <th className="py-3 px-3.5">Aktivitas &amp; Hasil</th>
                    <th className="py-3 px-3.5">Indikator Lapangan</th>
                    <th className="py-3 px-3.5">Status Verifikasi</th>
                    <th className="py-3 px-3.5 text-right">Aksi Persetujuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2942]">
                  {loadingLogs ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-[#8B9BB4]">
                        Memuat riwayat catatan aktivitas harian...
                      </td>
                    </tr>
                  ) : catatanHistory.paged.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-[#8B9BB4]">
                        {catatanHistory.isFiltering
                          ? 'Tidak ada catatan pada filter tanggal/hari/bulan/tahun tersebut.'
                          : 'Belum ada catatan aktivitas harian. Silakan isi form di samping kiri.'}
                      </td>
                    </tr>
                  ) : (
                    catatanHistory.paged.map((item) => {
                      const numId = Number(item.id);
                      const st = item.status_verifikasi || 'menunggu_asisten';
                      const isOwnRecord = Boolean(
                        user && item.pengguna_id !== null && Number(item.pengguna_id) === Number(user.id)
                      );
                      const canActOnRow = !isOwnRecord || isAdmin;
                      const showVerifAsisten =
                        userCanVerifyAsisten && canActOnRow && st === 'menunggu_asisten';
                      const showApproveKepala =
                        userCanApproveKepala &&
                        canActOnRow &&
                        (st === 'diverifikasi_asisten' || (isAdmin && st === 'menunggu_asisten'));
                      const showReject =
                        canActOnRow &&
                        ((userCanVerifyAsisten && st === 'menunggu_asisten') ||
                          (userCanApproveKepala && st === 'diverifikasi_asisten') ||
                          (isAdmin && (st === 'menunggu_asisten' || st === 'diverifikasi_asisten')));
                      const showRevise =
                        st === 'ditolak' && (isOwnRecord || userCanVerifyAsisten || isAdmin);

                      return (
                        <tr key={numId} className="hover:bg-[#131E33] transition-colors">
                          <td className="py-3 px-3.5">
                            <div className="font-bold text-white">{item.nama_blok}</div>
                            <div className="text-[10px] text-[#00D2FF] font-mono">
                              {item.tanggal_aktivitas} · {item.nama_afdeling || item.nama_kebun}
                            </div>
                            <div className="text-[10px] text-[#8B9BB4]">
                              Oleh: {item.nama_petugas || 'Mandor'}
                            </div>
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="font-semibold text-[#E2E8F0]">{item.nama_aktivitas}</div>
                            <div className="text-[11px] font-mono text-emerald-400 font-bold">
                              {item.volume_hasil ? `${item.volume_hasil} ${item.satuan || 'Kg'}` : '-'}
                              {item.tenaga_kerja_hk ? ` · ${item.tenaga_kerja_hk} HK` : ''}
                            </div>
                            {item.catatan && (
                              <div className="text-[10px] text-[#8B9BB4] italic mt-0.5 max-w-[190px] truncate" title={item.catatan}>
                                &ldquo;{item.catatan}&rdquo;
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3.5 space-y-1">
                            <div className="text-[10.5px] text-[#E2E8F0] capitalize">
                              Kondisi: <strong className="text-white">{(item.kondisi_tanaman || 'sehat').replace('_', ' ')}</strong>
                            </div>
                            {item.jenis_pupuk && (
                              <div className="text-[10px] font-mono text-purple-300">
                                {item.jenis_pupuk}: {item.dosis_kg || 0} Kg
                                {item.target_dosis_kg ? ` / Rencana ${item.target_dosis_kg} Kg` : ''}
                              </div>
                            )}
                            {item.jenis_hama_penyakit && (
                              <div className="text-[10px] font-mono text-rose-300">
                                {item.jenis_hama_penyakit} ({item.tingkat_serangan || 'ringan'})
                              </div>
                            )}
                            {Boolean(item.luas_dikerjakan_ha) && (
                              <div className="text-[10px] font-mono text-sky-300">
                                Luas: {item.luas_dikerjakan_ha} Ha
                              </div>
                            )}
                            {Boolean(item.pusingan_petik || item.persen_peko) && (
                              <div className="text-[10px] font-mono text-[#8B9BB4]">
                                {item.pusingan_petik ? `Pusingan H-${item.pusingan_petik}` : ''}
                                {item.pusingan_petik && item.persen_peko ? ' · ' : ''}
                                {item.persen_peko ? `Peko ${item.persen_peko}%` : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3.5 space-y-1">
                            <div>{renderVerificationBadge(st)}</div>
                            {st === 'ditolak' && item.catatan_verifikasi && (
                              <div className="text-[10px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded px-2 py-1 max-w-[180px]">
                                Alasan: {item.catatan_verifikasi}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {showVerifAsisten && (
                                <button
                                  type="button"
                                  disabled={processingId === numId}
                                  onClick={() => handleVerifyCatatan(numId, 'diverifikasi_asisten')}
                                  className="px-2.5 py-1 rounded-lg bg-[#00D2FF]/15 hover:bg-[#00D2FF]/25 text-[#00D2FF] border border-[#00D2FF]/40 text-[10px] font-bold cursor-pointer"
                                  title="Konfirmasi Verifikasi tingkat Asisten Kebun"
                                >
                                  Verifikasi Asisten
                                </button>
                              )}
                              {showApproveKepala && (
                                <button
                                  type="button"
                                  disabled={processingId === numId}
                                  onClick={() => handleVerifyCatatan(numId, 'disetujui_kepala_kebun')}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/200/25 text-emerald-400 border border-emerald-500/40 text-[10px] font-bold cursor-pointer"
                                  title="Setujui (Approve) tingkat Kepala Kebun"
                                >
                                  Approve Kebun
                                </button>
                              )}
                              {showReject && (
                                <button
                                  type="button"
                                  disabled={processingId === numId}
                                  onClick={() => {
                                    setRejectReason('');
                                    setRejectModal({
                                      type: 'catatan',
                                      id: numId,
                                      title: `${item.nama_blok} - ${item.nama_aktivitas}`,
                                    });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/200/25 text-rose-400 border border-rose-500/40 text-[10px] font-bold cursor-pointer"
                                  title="Tolak laporan ini untuk direvisi"
                                >
                                  Tolak
                                </button>
                              )}
                              {showRevise && (
                                <button
                                  type="button"
                                  disabled={processingId === numId}
                                  onClick={() => {
                                    setReviseText(item.catatan || '');
                                    setReviseModal({
                                      type: 'catatan',
                                      id: numId,
                                      title: `${item.nama_blok} - ${item.nama_aktivitas}`,
                                      reason: item.catatan_verifikasi || 'Perlu perbaikan data',
                                    });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/200/25 text-amber-300 border border-amber-500/40 text-[10px] font-bold cursor-pointer"
                                  title="Perbaiki catatan dan kirim ulang ke Asisten Kebun"
                                >
                                  Revisi &amp; Kirim Ulang
                                </button>
                              )}
                              {!showVerifAsisten && !showApproveKepala && !showReject && !showRevise && (
                                <span className="text-[10px] text-[#566680] italic">
                                  {st === 'disetujui_kepala_kebun'
                                    ? 'Final'
                                    : st === 'menunggu_asisten'
                                    ? 'Menunggu Asisten'
                                    : st === 'diverifikasi_asisten'
                                    ? 'Menunggu Kepala Kebun'
                                    : '-'}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <HistoryPagination ctrl={catatanHistory} />
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 2: LAPOR KENDALA LAPANGAN FLEKSIBEL (DASHBOARD & DIGITASI PETA)
          ===================================================================== */}
      {subTab === 'laporan_kendala' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Kolom Kiri: Form Lapor Kendala Lapangan */}
          <div className="lg:col-span-5 bg-[#101726] border border-[#1E2942] rounded-2xl p-5 space-y-4 self-start">
            <div className="border-b border-[#1E2942] pb-3">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded border border-amber-500/30">
                Pelaporan Masalah &amp; Insiden Kebun
              </span>
              <h3 className="text-sm font-bold text-white mt-1.5">
                Buat Laporan Kendala Lapangan
              </h3>
              <p className="text-[11px] text-[#8B9BB4] mt-0.5">
                Gunakan formulir ini atau gambar area langsung melalui tombol <strong>Digitasi &amp; Lapor Kendala</strong> di Kontrol Peta GIS.
              </p>
            </div>

            <form onSubmit={handleSubmitKendala} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Kategori Kendala Lapangan <span className="text-rose-400">*</span>
                </label>
                <select
                  value={kategoriKendala}
                  onChange={(e) => setKategoriKendala(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white"
                >
                  {KATEGORI_KENDALA_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Tingkat Urgensi <span className="text-rose-400">*</span>
                </label>
                <select
                  value={tingkatUrgensi}
                  onChange={(e) => setTingkatUrgensi(e.target.value as 'rendah' | 'sedang' | 'darurat')}
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-semibold"
                >
                  <option value="rendah">🟢 Rendah (Pemeliharaan Rutin)</option>
                  <option value="sedang">🟡 Sedang (Perlu Penanganan Segera)</option>
                  <option value="darurat">🔴 Darurat / Kritis (Prioritas Utama)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Judul / Ringkasan Kendala <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={judulKendala}
                  onChange={(e) => setJudulKendala(e.target.value)}
                  placeholder="Contoh: Serangan Helopeltis Blok 04, Jalan Produksi Putus, Drainase Meluap..."
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                    Unit Kebun
                  </label>
                  <select
                    disabled={Boolean(lockedKebunId)}
                    value={effectiveKebunId || ''}
                    onChange={(e) => setSelectedKebunId(Number(e.target.value) || null)}
                    className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white disabled:opacity-60"
                  >
                    {kebunList.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.nama_kebun}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                    Blok Terkait
                  </label>
                  <select
                    value={effectiveBlokId || ''}
                    onChange={(e) => setSelectedBlokId(Number(e.target.value) || null)}
                    className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white"
                  >
                    <option value="">-- Umum / Area Afdeling --</option>
                    {availableBloks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nama_blok}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Deskripsi Detail &amp; Kebutuhan Tindakan
                </label>
                <textarea
                  rows={3}
                  value={deskripsiKendala}
                  onChange={(e) => setDeskripsiKendala(e.target.value)}
                  placeholder="Jelaskan detail masalah di lapangan dan usulan penanganan..."
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingKendala}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0A0E1A] font-bold text-xs shadow-md shadow-amber-500/20 transition-all cursor-pointer disabled:opacity-50"
              >
                {submittingKendala ? 'Mengirim Laporan...' : 'Kirim Laporan ke Asisten & Kepala Kebun'}
              </button>
            </form>
          </div>

          {/* Kolom Kanan: Daftar Laporan Kendala & Konfirmasi Asisten -> Kepala Kebun */}
          <div className="lg:col-span-7 bg-[#101726] border border-[#1E2942] rounded-2xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-[#1E2942] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Daftar Laporan Kendala Lapangan (Dashboard &amp; Digitasi Peta)
                </h3>
                <p className="text-[11px] text-[#8B9BB4]">
                  Hierarki Persetujuan: Laporan Mandor → Konfirmasi Asisten Kebun → Approve Kepala Kebun
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={kendalaHistory.filtered.length === 0}
                  onClick={() =>
                    exportRowsToCsv(
                      'operasional-laporan-kendala',
                      [
                        { key: 'tanggal', label: 'Tanggal Lapor' },
                        { key: 'judul', label: 'Judul Kendala' },
                        { key: 'kategori', label: 'Kategori' },
                        { key: 'kebun', label: 'Kebun' },
                        { key: 'afdeling', label: 'Afdeling' },
                        { key: 'blok', label: 'Blok' },
                        { key: 'urgensi', label: 'Urgensi' },
                        { key: 'luas_ha', label: 'Luas Area (Ha)' },
                        { key: 'pelapor', label: 'Pelapor' },
                        { key: 'status', label: 'Status Verifikasi' },
                        { key: 'deskripsi', label: 'Deskripsi' },
                      ],
                      kendalaHistory.filtered.map((item) => ({
                        tanggal: (item.dibuat_pada || '').slice(0, 10),
                        judul: item.judul_kendala,
                        kategori: item.kategori_kendala,
                        kebun: item.nama_kebun || '-',
                        afdeling: item.nama_afdeling || '-',
                        blok: item.nama_blok || '-',
                        urgensi: item.tingkat_urgensi,
                        luas_ha: item.luas_area_ha ?? '',
                        pelapor: item.nama_pelapor || 'Mandor',
                        status: (item.status_verifikasi || '').replace(/_/g, ' '),
                        deskripsi: item.deskripsi || '',
                      }))
                    )
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs text-emerald-300 font-bold cursor-pointer disabled:opacity-40"
                >
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={fetchLogs}
                  className="px-3 py-1.5 rounded-lg bg-[#131D31] hover:bg-[#1E2942] text-xs text-[#00D2FF] font-semibold cursor-pointer"
                >
                  Segarkan
                </button>
              </div>
            </div>

            <HistoryFilterBar ctrl={kendalaHistory} />

            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#131D31] text-[#8B9BB4] text-[10px] font-bold uppercase border-b border-[#1E2942]">
                    <th className="py-3 px-3.5">Kendala &amp; Kategori</th>
                    <th className="py-3 px-3.5">Lokasi &amp; Geometri</th>
                    <th className="py-3 px-3.5">Urgensi</th>
                    <th className="py-3 px-3.5">Status Verifikasi</th>
                    <th className="py-3 px-3.5 text-right">Konfirmasi &amp; Approve</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E2942]">
                  {loadingLogs ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-[#8B9BB4]">
                        Memuat daftar laporan kendala lapangan...
                      </td>
                    </tr>
                  ) : kendalaHistory.paged.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-[#8B9BB4]">
                        {kendalaHistory.isFiltering
                          ? 'Tidak ada laporan kendala pada filter tanggal/hari/bulan/tahun tersebut.'
                          : 'Belum ada laporan kendala lapangan.'}
                      </td>
                    </tr>
                  ) : (
                    kendalaHistory.paged.map((item) => {
                      const numId = Number(item.id);
                      const st = item.status_verifikasi;
                      const isOwnRecord = Boolean(
                        user && item.pelapor_id !== null && Number(item.pelapor_id) === Number(user.id)
                      );
                      const canActOnRow = !isOwnRecord || isAdmin;
                      const showVerifAsisten =
                        userCanVerifyAsisten && canActOnRow && st === 'menunggu_asisten';
                      const showApproveKepala =
                        userCanApproveKepala &&
                        canActOnRow &&
                        (st === 'diverifikasi_asisten' || (isAdmin && st === 'menunggu_asisten'));
                      const showMarkDone =
                        userCanApproveKepala && canActOnRow && st === 'disetujui_kepala_kebun';
                      const showReject =
                        canActOnRow &&
                        ((userCanVerifyAsisten && st === 'menunggu_asisten') ||
                          (userCanApproveKepala && st === 'diverifikasi_asisten') ||
                          (isAdmin && (st === 'menunggu_asisten' || st === 'diverifikasi_asisten')));
                      const showRevise =
                        st === 'ditolak' && (isOwnRecord || userCanVerifyAsisten || isAdmin);

                      return (
                        <tr key={numId} className="hover:bg-[#131E33] transition-colors">
                          <td className="py-3 px-3.5">
                            <div className="font-bold text-white">{item.judul_kendala}</div>
                            <div className="text-[10px] text-amber-300 font-semibold uppercase mt-0.5">
                              {item.kategori_kendala.replace(/_/g, ' ')}
                            </div>
                            {item.deskripsi && (
                              <div className="text-[10.5px] text-[#8B9BB4] mt-0.5 max-w-xs">
                                {item.deskripsi}
                              </div>
                            )}
                            <div className="text-[10px] text-[#566680] mt-0.5">
                              Pelapor: {item.nama_pelapor || 'Mandor'}
                            </div>
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="font-semibold text-[#E2E8F0]">
                              {item.nama_blok || item.nama_afdeling || item.nama_kebun || 'Area Kebun'}
                            </div>
                            <div className="text-[10px] text-[#8B9BB4]">
                              {item.nama_kebun} {item.nama_afdeling ? `· ${item.nama_afdeling}` : ''}
                            </div>
                            {Boolean(item.koordinat_geojson) && (
                              <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-[#00D2FF]/15 text-[#00D2FF] border border-[#00D2FF]/30 text-[9.5px] font-mono">
                                📍 Digitasi Peta {item.luas_area_ha ? `(${item.luas_area_ha} Ha)` : ''}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3.5">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                item.tingkat_urgensi === 'darurat'
                                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                  : item.tingkat_urgensi === 'sedang'
                                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              }`}
                            >
                              {item.tingkat_urgensi}
                            </span>
                          </td>
                          <td className="py-3 px-3.5 space-y-1">
                            <div>{renderVerificationBadge(st)}</div>
                            {st === 'ditolak' && item.catatan_tindak_lanjut && (
                              <div className="text-[10px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded px-2 py-1 max-w-[180px]">
                                Alasan: {item.catatan_tindak_lanjut}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3.5 text-right">
                            <div className="flex flex-wrap items-center justify-end gap-1.5">
                              {showVerifAsisten && (
                                <button
                                  type="button"
                                  disabled={processingId === numId}
                                  onClick={() => handleVerifyKendala(numId, 'diverifikasi_asisten')}
                                  className="px-2.5 py-1 rounded-lg bg-[#00D2FF]/15 hover:bg-[#00D2FF]/25 text-[#00D2FF] border border-[#00D2FF]/40 text-[10px] font-bold cursor-pointer"
                                >
                                  Konfirmasi Asisten
                                </button>
                              )}
                              {showApproveKepala && (
                                <button
                                  type="button"
                                  disabled={processingId === numId}
                                  onClick={() => handleVerifyKendala(numId, 'disetujui_kepala_kebun')}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/200/25 text-emerald-400 border border-emerald-500/40 text-[10px] font-bold cursor-pointer"
                                >
                                  Approve Kepala Kebun
                                </button>
                              )}
                              {showMarkDone && (
                                <button
                                  type="button"
                                  disabled={processingId === numId}
                                  onClick={() => handleVerifyKendala(numId, 'selesai')}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold cursor-pointer"
                                >
                                  Tandai Selesai
                                </button>
                              )}
                              {showReject && (
                                <button
                                  type="button"
                                  disabled={processingId === numId}
                                  onClick={() => {
                                    setRejectReason('');
                                    setRejectModal({
                                      type: 'kendala',
                                      id: numId,
                                      title: item.judul_kendala,
                                    });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/200/25 text-rose-400 border border-rose-500/40 text-[10px] font-bold cursor-pointer"
                                >
                                  Tolak
                                </button>
                              )}
                              {showRevise && (
                                <button
                                  type="button"
                                  disabled={processingId === numId}
                                  onClick={() => {
                                    setReviseText(item.deskripsi || '');
                                    setReviseModal({
                                      type: 'kendala',
                                      id: numId,
                                      title: item.judul_kendala,
                                      reason: item.catatan_tindak_lanjut || 'Perlu perbaikan data',
                                    });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/200/25 text-amber-300 border border-amber-500/40 text-[10px] font-bold cursor-pointer"
                                >
                                  Revisi &amp; Kirim Ulang
                                </button>
                              )}
                              {!showVerifAsisten &&
                                !showApproveKepala &&
                                !showMarkDone &&
                                !showReject &&
                                !showRevise && (
                                  <span className="text-[10px] text-[#566680] italic">
                                    {st === 'selesai'
                                      ? 'Selesai'
                                      : st === 'disetujui_kepala_kebun'
                                      ? 'Disetujui'
                                      : st === 'menunggu_asisten'
                                      ? 'Menunggu Asisten'
                                      : st === 'diverifikasi_asisten'
                                      ? 'Menunggu Kepala Kebun'
                                      : '-'}
                                  </span>
                                )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <HistoryPagination ctrl={kendalaHistory} />
          </div>
        </div>
      )}

      {/* Modal Tolak Laporan (Asisten Kebun / Kepala Kebun / Admin) */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReject}
            className="w-full max-w-md bg-[#0D1322] border border-rose-500/40 rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="border-b border-[#1E2942] pb-3">
              <h4 className="text-sm font-bold text-rose-400">Tolak Laporan untuk Revisi</h4>
              <p className="text-[11px] text-[#8B9BB4] mt-0.5 truncate">{rejectModal.title}</p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#E2E8F0] mb-1.5">
                Alasan Penolakan / Catatan Perbaikan <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Contoh: Volume hasil tidak sesuai dengan luas blok, mohon dicek kembali..."
                className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] focus:border-rose-400 text-xs text-white resize-none focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="px-3.5 py-2 rounded-xl bg-[#131D31] hover:bg-[#1E2942] text-xs font-semibold text-[#8B9BB4] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-xs font-bold text-white cursor-pointer"
              >
                Tolak Laporan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Revisi & Kirim Ulang (Mandor / Asisten) */}
      {reviseModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmRevise}
            className="w-full max-w-md bg-[#0D1322] border border-amber-500/40 rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="border-b border-[#1E2942] pb-3">
              <h4 className="text-sm font-bold text-amber-300">Revisi &amp; Kirim Ulang Laporan</h4>
              <p className="text-[11px] text-[#8B9BB4] mt-0.5 truncate">{reviseModal.title}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300">
              <span className="font-bold">Catatan Penolakan:</span> {reviseModal.reason}
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#E2E8F0] mb-1.5">
                Perbaikan Catatan / Keterangan Lapangan
              </label>
              <textarea
                rows={3}
                value={reviseText}
                onChange={(e) => setReviseText(e.target.value)}
                placeholder="Tuliskan perbaikan keterangan laporan Anda..."
                className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] focus:border-amber-400 text-xs text-white resize-none focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReviseModal(null)}
                className="px-3.5 py-2 rounded-xl bg-[#131D31] hover:bg-[#1E2942] text-xs font-semibold text-[#8B9BB4] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-bold text-[#0A0E1A] cursor-pointer"
              >
                Kirim Ulang ke Asisten
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
