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

  // Apakah akun mandor dikunci ke 1 afdeling tertentu
  const isAdmin = user?.peran === 'admin';
  const userCanVerifyAsisten = canVerifyAsisten(user?.peran);
  const userCanApproveKepala = canApproveKepalaKebun(user?.peran);
  const isMandorLocked = Boolean(user && user.peran !== 'admin' && user.afdeling_id);
  const lockedAfdelingId = isMandorLocked && user?.afdeling_id ? Number(user.afdeling_id) : null;
  const lockedKebunId = useMemo(() => {
    if (!lockedAfdelingId) return user?.kebun_id ? Number(user.kebun_id) : null;
    const afd = afdelingList.find((a) => Number(a.id) === lockedAfdelingId);
    return afd ? Number(afd.kebun_id) : user?.kebun_id ? Number(user.kebun_id) : null;
  }, [lockedAfdelingId, afdelingList, user]);

  // Data States
  const [catatanList, setCatatanList] = useState<CatatanAktivitasBlok[]>([]);
  const [kendalaList, setKendalaList] = useState<LaporanKendalaLapangan[]>([]);
  const [loadingLogs, setLoadingLogs] = useState<boolean>(true);

  // Form State: Catatan Harian Blok
  const [selectedKebunId, setSelectedKebunId] = useState<number | null>(lockedKebunId);
  const [selectedAfdelingId, setSelectedAfdelingId] = useState<number | null>(lockedAfdelingId);
  const [selectedBlokId, setSelectedBlokId] = useState<number | null>(null);
  const [blokSearch, setBlokSearch] = useState<string>('');
  const [selectedAktivitasId, setSelectedAktivitasId] = useState<number | null>(null);
  const [tanggalAktivitas, setTanggalAktivitas] = useState<string>(
    new Date().toISOString().slice(0, 10)
  );
  const [volumeHasil, setVolumeHasil] = useState<string>('');
  const [tenagaKerjaHk, setTenagaKerjaHk] = useState<string>('');
  const [pusinganPetik, setPusinganPetik] = useState<string>('');
  const [persenPeko, setPersenPeko] = useState<string>('');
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

  // Sinkronisasi default kebun & afdeling saat daftar selesai dimuat
  useEffect(() => {
    if (lockedKebunId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- default pilihan mengikuti daftar yang baru dimuat
      setSelectedKebunId(lockedKebunId);
    } else if (!selectedKebunId && kebunList.length > 0) {
      const gbg =
        kebunList.find((k) => k.nama_kebun.toLowerCase().includes('gamboeng')) ||
        kebunList.find((k) => k.nama_kebun.toLowerCase().includes('bakalan')) ||
        kebunList[0];
      setSelectedKebunId(Number(gbg.id));
    }
    if (lockedAfdelingId) {
      setSelectedAfdelingId(lockedAfdelingId);
    }
  }, [lockedKebunId, lockedAfdelingId, kebunList, selectedKebunId]);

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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- muat data saat panel dibuka
    fetchLogs();
  }, [fetchLogs]);

  // Filter Afdeling berdasarkan Kebun
  const availableAfdelings = useMemo(() => {
    if (lockedAfdelingId) {
      return afdelingList.filter((a) => Number(a.id) === lockedAfdelingId);
    }
    if (!selectedKebunId) return afdelingList;
    return afdelingList.filter((a) => Number(a.kebun_id) === Number(selectedKebunId));
  }, [afdelingList, selectedKebunId, lockedAfdelingId]);

  // Filter Blok berdasarkan Kebun, Afdeling, dan Pencarian Teks
  const availableBloks = useMemo(() => {
    return blokList
      .filter((b) => {
        if (lockedAfdelingId && Number(b.afdeling_id) !== lockedAfdelingId) return false;
        if (selectedKebunId && Number(b.kebun_id) !== Number(selectedKebunId)) return false;
        if (selectedAfdelingId && Number(b.afdeling_id) !== Number(selectedAfdelingId)) return false;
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
  }, [blokList, lockedAfdelingId, selectedKebunId, selectedAfdelingId, blokSearch]);

  // Auto-select blok pertama jika belum ada yang dipilih
  useEffect(() => {
    if (
      availableBloks.length > 0 &&
      (!selectedBlokId || !availableBloks.some((b) => Number(b.id) === Number(selectedBlokId)))
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- pilihan ikut daftar blok yang tersaring
      setSelectedBlokId(Number(availableBloks[0].id));
    } else if (availableBloks.length === 0) {
      setSelectedBlokId(null);
    }
  }, [availableBloks, selectedBlokId]);

  // Deteksi Komoditas Aktif dari Kebun/Blok terpilih untuk menyaring Master Aktivitas
  const activeKomoditas = useMemo(() => {
    const blk = blokList.find((b) => Number(b.id) === Number(selectedBlokId));
    if (blk?.komoditas) return blk.komoditas;
    const kbn = kebunList.find((k) => Number(k.id) === Number(selectedKebunId));
    return kbn?.komoditas || 'Teh';
  }, [blokList, selectedBlokId, kebunList, selectedKebunId]);

  const availableAktivitas = useMemo(() => {
    const activeOnly = masterAktivitasList.filter((a) => a.is_aktif);
    const matching = activeOnly.filter(
      (a) =>
        a.komoditas.toLowerCase() === activeKomoditas.toLowerCase() ||
        a.komoditas.toLowerCase() === 'umum'
    );
    return matching.length > 0 ? matching : activeOnly;
  }, [masterAktivitasList, activeKomoditas]);

  useEffect(() => {
    if (
      availableAktivitas.length > 0 &&
      (!selectedAktivitasId || !availableAktivitas.some((a) => Number(a.id) === Number(selectedAktivitasId)))
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- pilihan ikut katalog kegiatan aktif
      setSelectedAktivitasId(Number(availableAktivitas[0].id));
    }
  }, [availableAktivitas, selectedAktivitasId]);

  const currentAktivitasObj = useMemo(
    () => masterAktivitasList.find((a) => Number(a.id) === Number(selectedAktivitasId)),
    [masterAktivitasList, selectedAktivitasId]
  );

  // Submit Catatan Harian Blok
  const handleSubmitCatatan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBlokId) {
      setBanner({ type: 'error', text: 'Pilih Blok / Petak terlebih dahulu.' });
      return;
    }
    if (!selectedAktivitasId) {
      setBanner({ type: 'error', text: 'Pilih Jenis Aktivitas dari Master Data.' });
      return;
    }

    setSubmittingCatatan(true);
    try {
      const res = await fetch('/api/catatan-aktivitas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          blok_id: selectedBlokId,
          aktivitas_id: selectedAktivitasId,
          tanggal_aktivitas: tanggalAktivitas,
          volume_hasil: volumeHasil && !isNaN(Number(volumeHasil)) ? Number(volumeHasil) : 0,
          satuan: currentAktivitasObj?.satuan_hasil || 'Kg',
          tenaga_kerja_hk: tenagaKerjaHk && !isNaN(parseInt(tenagaKerjaHk, 10)) ? parseInt(tenagaKerjaHk, 10) : 0,
          pusingan_petik: pusinganPetik && !isNaN(parseInt(pusinganPetik, 10)) ? parseInt(pusinganPetik, 10) : null,
          persen_peko: persenPeko && !isNaN(Number(persenPeko)) ? Number(persenPeko) : null,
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
        text: json.message || 'Catatan harian berhasil disimpan dan tampil di Pop-up Peta GIS.',
      });
      setVolumeHasil('');
      setTenagaKerjaHk('');
      setPusinganPetik('');
      setPersenPeko('');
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
          kebun_id: selectedKebunId,
          afdeling_id: selectedAfdelingId,
          blok_id: selectedBlokId,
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
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            ✓ Disetujui Kepala Kebun
          </span>
        );
      case 'diverifikasi_asisten':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            ✓ Terverifikasi Asisten
          </span>
        );
      case 'selesai':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
            ✓ Selesai Ditindaklanjuti
          </span>
        );
      case 'ditolak':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
            ✕ Ditolak / Revisi
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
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

  return (
    <div className="space-y-5">
      {/* Banner Penugasan Afdeling Mandor (Jika Akun Terkunci Afdeling) */}
      {isMandorLocked && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5">
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px] uppercase border border-emerald-300">
              Wilayah Tugas Mandor
            </span>
            <span className="text-slate-700">
              Akun Anda ditugaskan khusus pada{' '}
              <strong className="text-emerald-800">{user?.afdeling_nama || 'Afdeling Tugas'}</strong>
              {user?.kebun_nama ? ` (${user.kebun_nama})` : ''}. Seluruh pilihan blok otomatis disesuaikan dengan afdeling Anda.
            </span>
          </div>
        </div>
      )}

      {/* Sub-Tab Navigation: Catatan Harian Blok vs Laporan Kendala Lapangan */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 bg-white border border-slate-200 p-2 rounded-2xl">
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setSubTab('catatan_harian')}
            className={`min-h-11 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between gap-2 border text-left ${
              subTab === 'catatan_harian'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 shadow-xs'
                : 'bg-white text-slate-600 border-transparent hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <span>Catatan harian blok</span>
            <span className="px-1.5 py-0.5 rounded bg-white text-[10px] font-mono text-emerald-600 shrink-0">
              {catatanList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('laporan_kendala')}
            className={`min-h-11 px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between gap-2 border text-left ${
              subTab === 'laporan_kendala'
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm'
                : 'bg-white text-slate-500 border-transparent hover:text-slate-900'
            }`}
          >
            <span>Laporan kendala</span>
            <span className="px-1.5 py-0.5 rounded bg-white text-[10px] font-mono text-amber-300 shrink-0">
              {kendalaList.length}
            </span>
          </button>
        </div>

        <div className="flex flex-col min-[420px]:flex-row min-[420px]:items-center gap-2 w-full sm:w-auto sm:pr-2">
          <span className="text-[11px] text-slate-500 shrink-0">Filter status</span>
          <select
            value={filterStatusVerif}
            onChange={(e) => setFilterStatusVerif(e.target.value)}
            className="w-full min-w-0 sm:w-auto bg-white border border-slate-200 rounded-xl px-3 py-2 min-h-11 text-xs text-slate-900 focus:outline-none focus:border-emerald-500"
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
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 self-start">
            <div className="border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Input catatan harian blok
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Data langsung memperbarui kolom Aktivitas Terakhir di Pop-up Peta GIS dan masuk antrean verifikasi Asisten Kebun.
              </p>
            </div>

            <form onSubmit={handleSubmitCatatan} className="space-y-3.5 text-xs">
              {/* Pilihan Kebun & Afdeling */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Unit Kebun
                  </label>
                  <select
                    disabled={isMandorLocked}
                    value={selectedKebunId || ''}
                    onChange={(e) => {
                      setSelectedKebunId(Number(e.target.value) || null);
                      setSelectedAfdelingId(null);
                      setSelectedBlokId(null);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 disabled:opacity-60"
                  >
                    {kebunList.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.nama_kebun} ({k.komoditas || 'Umum'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Afdeling
                  </label>
                  <select
                    disabled={isMandorLocked}
                    value={selectedAfdelingId || ''}
                    onChange={(e) => {
                      setSelectedAfdelingId(Number(e.target.value) || null);
                      setSelectedBlokId(null);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 disabled:opacity-60"
                  >
                    {!isMandorLocked && <option value="">Semua Afdeling</option>}
                    {availableAfdelings.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nama_afdeling}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Pencarian & Pemilihan Blok */}
              <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-slate-700">
                    Pilih Blok / Petak <span className="text-rose-400">*</span>
                  </label>
                  <span className="text-[10px] font-mono text-emerald-600">
                    {availableBloks.length} Blok Tersedia
                  </span>
                </div>
                <input
                  type="text"
                  value={blokSearch}
                  onChange={(e) => setBlokSearch(e.target.value)}
                  placeholder="Cari nama atau kode blok (misal: BLOK 01-1, GPA 2)..."
                  className="w-full px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                />
                <select
                  required
                  value={selectedBlokId || ''}
                  onChange={(e) => setSelectedBlokId(Number(e.target.value) || null)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-emerald-300/60 text-xs text-slate-900 font-semibold focus:outline-none"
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

              {/* Tanggal & Jenis Aktivitas dari Master Data */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Tanggal Pengerjaan <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggalAktivitas}
                    onChange={(e) => setTanggalAktivitas(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Jenis Aktivitas ({activeKomoditas}) <span className="text-rose-400">*</span>
                  </label>
                  <select
                    required
                    value={selectedAktivitasId || ''}
                    onChange={(e) => setSelectedAktivitasId(Number(e.target.value) || null)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 font-semibold"
                  >
                    {availableAktivitas.map((akt) => (
                      <option key={akt.id} value={akt.id}>
                        [{akt.komoditas}] {akt.nama_aktivitas}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Volume Hasil & Tenaga Kerja (HK) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Volume / Hasil ({currentAktivitasObj?.satuan_hasil || 'Kg'})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={volumeHasil}
                    onChange={(e) => setVolumeHasil(e.target.value)}
                    placeholder={`Contoh: 450 (${currentAktivitasObj?.satuan_hasil || 'Kg'})`}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 font-bold font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Tenaga Kerja (HK / Pemetik)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={tenagaKerjaHk}
                    onChange={(e) => setTenagaKerjaHk(e.target.value)}
                    placeholder="Contoh: 18 HK"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 font-mono"
                  />
                </div>
              </div>

              {/* Indikator Khusus Operasional (Pusingan Petik & % Peko) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Pusingan Petik (Hari ke-)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={pusinganPetik}
                    onChange={(e) => setPusinganPetik(e.target.value)}
                    placeholder="Contoh: 8 (Hari ke-8)"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Mutu Pucuk / % Peko (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={persenPeko}
                    onChange={(e) => setPersenPeko(e.target.value)}
                    placeholder="Contoh: 65.5%"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 font-mono"
                  />
                </div>
              </div>

              {/* Kondisi Tanaman & Status Risiko Blok */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Kondisi Vegetasi / Tanaman
                  </label>
                  <select
                    value={kondisiTanaman}
                    onChange={(e) => setKondisiTanaman(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                  >
                    <option value="sehat">Sehat / Vigor Optimal</option>
                    <option value="hama_ringan">Serangan Hama Ringan</option>
                    <option value="hama_berat">Serangan Hama Parah (Helopeltis/Cacar)</option>
                    <option value="kekeringan">Stres Air / Kekeringan</option>
                    <option value="tergenang">Genangan Air / Drainase Buruk</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Penanda Status Risiko Blok
                  </label>
                  <select
                    value={statusRisikoManual}
                    onChange={(e) => setStatusRisikoManual(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 font-semibold"
                  >
                    <option value="normal">🟢 Hijau (Aman / Optimal)</option>
                    <option value="waspada">🟡 Kuning (Waspada / Perlu Perhatian)</option>
                    <option value="rawan">🟠 Oranye (Rawan / Perlu Inspeksi)</option>
                    <option value="kritis">🔴 Merah (Kritis / Tindakan Cepat)</option>
                  </select>
                </div>
              </div>

              {/* Catatan Lapangan */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Catatan Harian Mandor
                </label>
                <textarea
                  rows={2}
                  value={catatanText}
                  onChange={(e) => setCatatanText(e.target.value)}
                  placeholder="Catatan kondisi cuaca, kendala pemetikan, atau dosis pupuk..."
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingCatatan}
                className="w-full py-2.5 px-4 rounded-xl bg-linear-to-r from-emerald-600 to-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-900/10 hover:opacity-95 transition-all cursor-pointer disabled:opacity-50"
              >
                {submittingCatatan ? 'Menyimpan & Menyinkronkan ke Peta...' : 'Simpan Catatan Harian Blok'}
              </button>
            </form>
          </div>

          {/* Kolom Kanan: Tabel Riwayat Catatan Harian & Alur Verifikasi Asisten -> Kepala Kebun */}
          <div className="lg:col-span-7 min-w-0 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Riwayat Catatan Harian &amp; Verifikasi Berjenjang
                </h3>
                <p className="text-[11px] text-slate-500">
                  Alur Opsi C: Langsung terbit di Pop-up Peta GIS · Diverifikasi Asisten Kebun → Disetujui Kepala Kebun
                </p>
              </div>
              <button
                type="button"
                onClick={fetchLogs}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-200 text-xs text-emerald-600 font-semibold cursor-pointer"
              >
                Segarkan
              </button>
            </div>

            <div className="overflow-x-auto overscroll-x-contain flex-1 max-w-full">
              <table className="w-full min-w-208 text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-white text-slate-500 text-[10px] font-semibold border-b border-slate-200">
                    <th className="py-3 px-3.5">Tanggal &amp; Blok</th>
                    <th className="py-3 px-3.5">Aktivitas &amp; Hasil</th>
                    <th className="py-3 px-3.5">Indikator Lapangan</th>
                    <th className="py-3 px-3.5">Status Verifikasi</th>
                    <th className="py-3 px-3.5 text-right">Aksi Persetujuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loadingLogs ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-500">
                        Memuat riwayat catatan aktivitas harian...
                      </td>
                    </tr>
                  ) : filteredCatatanList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-500">
                        Belum ada catatan aktivitas harian. Silakan isi form di samping kiri.
                      </td>
                    </tr>
                  ) : (
                    filteredCatatanList.map((item) => {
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
                        <tr key={numId} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-3.5">
                            <div className="font-bold text-slate-900">{item.nama_blok}</div>
                            <div className="text-[10px] text-emerald-600 font-mono">
                              {item.tanggal_aktivitas} · {item.nama_afdeling || item.nama_kebun}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Oleh: {item.nama_petugas || 'Mandor'}
                            </div>
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="font-semibold text-slate-800">{item.nama_aktivitas}</div>
                            <div className="text-[11px] font-mono text-emerald-700 font-bold">
                              {item.volume_hasil ? `${item.volume_hasil} ${item.satuan || 'Kg'}` : '-'}
                              {item.tenaga_kerja_hk ? ` · ${item.tenaga_kerja_hk} HK` : ''}
                            </div>
                            {item.catatan && (
                              <div className="text-[10px] text-slate-500 italic mt-0.5 max-w-47.5 truncate" title={item.catatan}>
                                &ldquo;{item.catatan}&rdquo;
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3.5 space-y-1">
                            <div className="text-[10.5px] text-slate-800 capitalize">
                              Kondisi: <strong className="text-slate-800">{(item.kondisi_tanaman || 'sehat').replace('_', ' ')}</strong>
                            </div>
                            {Boolean(item.pusingan_petik || item.persen_peko) && (
                              <div className="text-[10px] font-mono text-slate-500">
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
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200 text-[10px] font-bold cursor-pointer"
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
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold cursor-pointer transition-colors"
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
                                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/40 text-[10px] font-bold cursor-pointer"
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
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 text-[10px] font-bold cursor-pointer"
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
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-TAB 2: LAPOR KENDALA LAPANGAN FLEKSIBEL (DASHBOARD & DIGITASI PETA)
          ===================================================================== */}
      {subTab === 'laporan_kendala' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Kolom Kiri: Form Lapor Kendala Lapangan */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 self-start">
            <div className="border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Buat laporan kendala lapangan
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Gunakan formulir ini atau gambar area langsung melalui tombol <strong>Digitasi &amp; Lapor Kendala</strong> di Kontrol Peta GIS.
              </p>
            </div>

            <form onSubmit={handleSubmitKendala} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Kategori Kendala Lapangan <span className="text-rose-400">*</span>
                </label>
                <select
                  value={kategoriKendala}
                  onChange={(e) => setKategoriKendala(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                >
                  {KATEGORI_KENDALA_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Tingkat Urgensi <span className="text-rose-400">*</span>
                </label>
                <select
                  value={tingkatUrgensi}
                  onChange={(e) => setTingkatUrgensi(e.target.value as 'rendah' | 'sedang' | 'darurat')}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 font-semibold"
                >
                  <option value="rendah">Rendah (pemeliharaan rutin)</option>
                  <option value="sedang">Sedang (perlu penanganan segera)</option>
                  <option value="darurat">Darurat (prioritas utama)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Judul / Ringkasan Kendala <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={judulKendala}
                  onChange={(e) => setJudulKendala(e.target.value)}
                  placeholder="Contoh: Serangan Helopeltis Blok 04, Jalan Produksi Putus, Drainase Meluap..."
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Unit Kebun
                  </label>
                  <select
                    disabled={isMandorLocked}
                    value={selectedKebunId || ''}
                    onChange={(e) => setSelectedKebunId(Number(e.target.value) || null)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 disabled:opacity-60"
                  >
                    {kebunList.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.nama_kebun}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Blok Terkait
                  </label>
                  <select
                    value={selectedBlokId || ''}
                    onChange={(e) => setSelectedBlokId(Number(e.target.value) || null)}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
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
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Deskripsi Detail &amp; Kebutuhan Tindakan
                </label>
                <textarea
                  rows={3}
                  value={deskripsiKendala}
                  onChange={(e) => setDeskripsiKendala(e.target.value)}
                  placeholder="Jelaskan detail masalah di lapangan dan usulan penanganan..."
                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingKendala}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-white font-bold text-xs shadow-md shadow-amber-500/20 transition-all cursor-pointer disabled:opacity-50"
              >
                {submittingKendala ? 'Mengirim Laporan...' : 'Kirim Laporan ke Asisten & Kepala Kebun'}
              </button>
            </form>
          </div>

          {/* Kolom Kanan: Daftar Laporan Kendala & Konfirmasi Asisten -> Kepala Kebun */}
          <div className="lg:col-span-7 min-w-0 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Daftar Laporan Kendala Lapangan (Dashboard &amp; Digitasi Peta)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Hierarki Persetujuan: Laporan Mandor → Konfirmasi Asisten Kebun → Approve Kepala Kebun
                </p>
              </div>
              <button
                type="button"
                onClick={fetchLogs}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-200 text-xs text-emerald-600 font-semibold cursor-pointer"
              >
                Segarkan
              </button>
            </div>

            <div className="overflow-x-auto overscroll-x-contain flex-1 max-w-full">
              <table className="w-full min-w-3xl text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-white text-slate-500 text-[10px] font-semibold border-b border-slate-200">
                    <th className="py-3 px-3.5">Kendala &amp; Kategori</th>
                    <th className="py-3 px-3.5">Lokasi &amp; Geometri</th>
                    <th className="py-3 px-3.5">Urgensi</th>
                    <th className="py-3 px-3.5">Status Verifikasi</th>
                    <th className="py-3 px-3.5 text-right">Konfirmasi &amp; Approve</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loadingLogs ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-500">
                        Memuat daftar laporan kendala lapangan...
                      </td>
                    </tr>
                  ) : filteredKendalaList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12 text-center text-slate-500">
                        Belum ada laporan kendala lapangan.
                      </td>
                    </tr>
                  ) : (
                    filteredKendalaList.map((item) => {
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
                        <tr key={numId} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3 px-3.5">
                            <div className="font-bold text-slate-900">{item.judul_kendala}</div>
                            <div className="text-[10px] text-amber-300 font-semibold uppercase mt-0.5">
                              {item.kategori_kendala.replace(/_/g, ' ')}
                            </div>
                            {item.deskripsi && (
                              <div className="text-[10.5px] text-slate-500 mt-0.5 max-w-xs">
                                {item.deskripsi}
                              </div>
                            )}
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              Pelapor: {item.nama_pelapor || 'Mandor'}
                            </div>
                          </td>
                          <td className="py-3 px-3.5">
                            <div className="font-semibold text-slate-800">
                              {item.nama_blok || item.nama_afdeling || item.nama_kebun || 'Area Kebun'}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              {item.nama_kebun} {item.nama_afdeling ? `· ${item.nama_afdeling}` : ''}
                            </div>
                            {Boolean(item.koordinat_geojson) && (
                              <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-600 border border-emerald-300/30 text-[9.5px] font-mono">
                                Digitasi peta{item.luas_area_ha ? ` (${item.luas_area_ha} ha)` : ''}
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
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-600 border border-emerald-200 text-[10px] font-bold cursor-pointer"
                                >
                                  Konfirmasi Asisten
                                </button>
                              )}
                              {showApproveKepala && (
                                <button
                                  type="button"
                                  disabled={processingId === numId}
                                  onClick={() => handleVerifyKendala(numId, 'disetujui_kepala_kebun')}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] font-bold cursor-pointer transition-colors"
                                >
                                  Approve Kepala Kebun
                                </button>
                              )}
                              {showMarkDone && (
                                <button
                                  type="button"
                                  disabled={processingId === numId}
                                  onClick={() => handleVerifyKendala(numId, 'selesai')}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] cursor-pointer shadow-xs transition-colors"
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
                                  className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/40 text-[10px] font-bold cursor-pointer"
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
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 text-[10px] font-bold cursor-pointer"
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
