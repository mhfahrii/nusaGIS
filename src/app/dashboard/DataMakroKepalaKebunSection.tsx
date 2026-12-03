'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type { DataMakroKebun, StatusHaraTanah, StatusVerifikasiLaporan } from '@/types/perkebunan';
import { canApproveKepalaKebun, canVerifyAsisten, type PenggunaPublik } from '@/types/auth';
import type { AfdelingRecord, KebunRecord } from './dashboardHelpers';
import { HistoryFilterBar, HistoryPagination, useHistoryFilter } from './historyFilter';
import { exportRowsToCsv } from '@/lib/exportCsv';

interface BlokItem {
  id: number;
  kebun_id: number;
  afdeling_id: number | null;
  kode_blok: string;
  nama_blok: string;
}

interface DataMakroKepalaKebunSectionProps {
  user?: PenggunaPublik | null;
  kebunList: KebunRecord[];
  afdelingList: AfdelingRecord[];
  blokList: BlokItem[];
  onRefreshMaster: () => Promise<void>;
  setBanner: (b: { type: 'success' | 'error'; text: string }) => void;
}

const KONDISI_CUACA_OPTIONS = [
  { value: 'cerah', label: 'Cerah / Berawan Optimal' },
  { value: 'berawan', label: 'Berawan Tebal / Lembab' },
  { value: 'hujan_ringan', label: 'Hujan Ringan / Gerimis' },
  { value: 'hujan_lebat', label: 'Hujan Deras' },
  { value: 'hujan_petir', label: 'Hujan Petir / Angin Kencang' },
] as const;

export default function DataMakroKepalaKebunSection({
  user,
  kebunList,
  afdelingList,
  blokList,
  onRefreshMaster,
  setBanner,
}: DataMakroKepalaKebunSectionProps) {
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
  const isScopeLocked = Boolean(lockedKebunId || lockedAfdelingId);

  const [makroList, setMakroList] = useState<DataMakroKebun[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [filterStatusVerif, setFilterStatusVerif] = useState<string>('all');

  // Form State
  const [tipePeriode, setTipePeriode] = useState<'harian' | 'bulanan'>('harian');
  const [tanggalPengamatan, setTanggalPengamatan] = useState<string>('');
  const [periodeBulan, setPeriodeBulan] = useState<string>('');

  useEffect(() => {
    const t = setTimeout(() => {
      const iso = new Date().toISOString();
      setTanggalPengamatan((prev) => prev || iso.slice(0, 10));
      setPeriodeBulan((prev) => prev || iso.slice(0, 7));
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const [selectedKebunId, setSelectedKebunId] = useState<number | null>(null);
  const [selectedAfdelingId, setSelectedAfdelingId] = useState<number | null>(null);
  const [selectedBlokId, setSelectedBlokId] = useState<number | null>(null);

  const [curahHujanMm, setCurahHujanMm] = useState<string>('12');
  const [hariHujan, setHariHujan] = useState<string>('1');
  const [suhuRataC, setSuhuRataC] = useState<string>('24.5');
  const [kelembabanUdaraPct, setKelembabanUdaraPct] = useState<string>('82');
  const [kondisiCuaca, setKondisiCuaca] = useState<string>('berawan');
  const [phTanah, setPhTanah] = useState<string>('5.4');
  const [statusHara, setStatusHara] = useState<StatusHaraTanah>('normal');
  const [kelembabanTanah, setKelembabanTanah] = useState<string>('0.28');
  const [ndviRataRata, setNdviRataRata] = useState<string>('0.71');
  const [catatanLab, setCatatanLab] = useState<string>('');

  // Modal Tolak & Revisi
  const [rejectTarget, setRejectTarget] = useState<{ id: number; title: string } | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [reviseTarget, setReviseTarget] = useState<{ id: number; title: string; reason: string } | null>(null);
  const [reviseText, setReviseText] = useState<string>('');

  const effectiveKebunId = useMemo(() => {
    if (lockedKebunId) return lockedKebunId;
    if (selectedKebunId && kebunList.some((k) => Number(k.id) === Number(selectedKebunId))) {
      return selectedKebunId;
    }
    return kebunList[0]?.id ? Number(kebunList[0].id) : null;
  }, [lockedKebunId, selectedKebunId, kebunList]);

  const effectiveAfdelingId = lockedAfdelingId ?? selectedAfdelingId;

  const fetchMakro = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/data-makro', { cache: 'no-store' });
      if (res.ok) {
        const j = await res.json();
        setMakroList(j.data || []);
      }
    } catch (err) {
      console.error('Failed to load cuaca & tanah data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchMakro();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchMakro]);

  const filteredAfdeling = useMemo(() => {
    if (lockedAfdelingId) return afdelingList.filter((a) => Number(a.id) === lockedAfdelingId);
    if (!effectiveKebunId) return [];
    return afdelingList.filter((a) => Number(a.kebun_id) === Number(effectiveKebunId));
  }, [afdelingList, effectiveKebunId, lockedAfdelingId]);

  const filteredBlok = useMemo(() => {
    if (!effectiveKebunId) return [];
    return blokList.filter(
      (b) =>
        Number(b.kebun_id) === Number(effectiveKebunId) &&
        (!effectiveAfdelingId || Number(b.afdeling_id) === Number(effectiveAfdelingId))
    );
  }, [blokList, effectiveKebunId, effectiveAfdelingId]);

  const filteredMakroList = useMemo(() => {
    if (filterStatusVerif === 'all') return makroList;
    return makroList.filter(
      (m) => (m.status_verifikasi || 'disetujui_kepala_kebun') === filterStatusVerif
    );
  }, [makroList, filterStatusVerif]);

  const getMakroDate = useCallback(
    (m: DataMakroKebun) => m.tanggal_pengamatan || m.periode_bulan || m.dibuat_pada,
    []
  );
  const makroHistory = useHistoryFilter(filteredMakroList, getMakroDate, 10);

  const handleSwitchMode = (mode: 'harian' | 'bulanan') => {
    setTipePeriode(mode);
    if (mode === 'harian') {
      setCurahHujanMm('12');
      setHariHujan('1');
    } else {
      setCurahHujanMm('165');
      setHariHujan('14');
    }
  };

  const handleSelectHara = (val: StatusHaraTanah) => {
    setStatusHara(val);
    if (val === 'optimal') {
      setNdviRataRata('0.78');
      setKelembabanTanah('0.32');
    } else if (val === 'normal') {
      setNdviRataRata('0.71');
      setKelembabanTanah('0.28');
    } else if (val === 'rendah') {
      setNdviRataRata('0.62');
      setKelembabanTanah('0.24');
    } else if (val === 'kritis') {
      setNdviRataRata('0.51');
      setKelembabanTanah('0.19');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveKebunId) {
      setBanner({ type: 'error', text: 'Pilih Unit Kebun terlebih dahulu.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/data-makro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kebun_id: effectiveKebunId,
          afdeling_id: effectiveAfdelingId,
          blok_id: selectedBlokId,
          tipe_periode: tipePeriode,
          tanggal_pengamatan: tipePeriode === 'harian' ? tanggalPengamatan : null,
          periode_bulan: tipePeriode === 'harian' ? tanggalPengamatan.slice(0, 7) : periodeBulan,
          curah_hujan_mm: Number(curahHujanMm) || 0,
          hari_hujan: hariHujan !== '' ? Number(hariHujan) : null,
          suhu_rata_c: suhuRataC !== '' ? Number(suhuRataC) : null,
          kelembaban_udara_pct: kelembabanUdaraPct !== '' ? Number(kelembabanUdaraPct) : null,
          kondisi_cuaca: kondisiCuaca,
          ph_tanah: phTanah !== '' ? Number(phTanah) : null,
          status_hara: statusHara,
          ndvi_rata_rata: ndviRataRata !== '' ? Number(ndviRataRata) : 0.71,
          kelembaban_tanah: kelembabanTanah !== '' ? Number(kelembabanTanah) : 0.28,
          catatan_lab: catatanLab.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Gagal menyimpan data cuaca & tanah.');

      setBanner({
        type: 'success',
        text: json.message || 'Data Cuaca & Tanah berhasil disimpan.',
      });
      setCatatanLab('');
      await Promise.all([fetchMakro(), onRefreshMaster()]);
    } catch (err: unknown) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data cuaca & tanah.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (
    id: number,
    nextStatus: StatusVerifikasiLaporan,
    extra?: { catatan_verifikasi?: string; catatan_lab?: string }
  ) => {
    setProcessingId(id);
    try {
      const res = await fetch('/api/data-makro', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          status_verifikasi: nextStatus,
          ...(extra?.catatan_verifikasi ? { catatan_verifikasi: extra.catatan_verifikasi } : {}),
          ...(extra?.catatan_lab ? { catatan_lab: extra.catatan_lab } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Gagal memperbarui status verifikasi.');
      setBanner({ type: 'success', text: json.message });
      await Promise.all([fetchMakro(), onRefreshMaster()]);
    } catch (err: unknown) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal memperbarui status verifikasi.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  const renderVerificationBadge = (status?: StatusVerifikasiLaporan) => {
    switch (status) {
      case 'disetujui_kepala_kebun':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
            Disetujui Kebun
          </span>
        );
      case 'diverifikasi_asisten':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-300 border border-sky-500/30">
            Terverifikasi Asisten
          </span>
        );
      case 'ditolak':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30">
            Ditolak / Revisi
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
            Menunggu Asisten
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      {isScopeLocked && (
        <div className="p-3 rounded-xl bg-emerald-950/35 border border-emerald-500/35 text-xs text-slate-200 flex items-center justify-between gap-2">
          <span>
            Wilayah input terkunci pada{' '}
            <strong className="text-emerald-400">
              {user?.afdeling_nama || user?.kebun_nama || 'Unit Tugas Anda'}
            </strong>
            . Data yang Anda kirim akan diverifikasi secara berjenjang oleh Asisten dan Kepala Kebun.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Kolom Kiri: Form Input Cuaca & Tanah */}
        <div className="lg:col-span-5 bg-[#101726] border border-[#1E2942] rounded-2xl p-5 space-y-4 self-start">
          <div className="border-b border-[#1E2942] pb-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Input Pengamatan Cuaca &amp; Tanah</h3>
              <div className="inline-flex rounded-lg bg-[#0D1322] p-0.5 border border-[#1E2942] text-[11px]">
                <button
                  type="button"
                  onClick={() => handleSwitchMode('harian')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${
                    tipePeriode === 'harian'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Harian
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMode('bulanan')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer transition ${
                    tipePeriode === 'bulanan'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Rekap Bulanan
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#8B9BB4] leading-relaxed">
              Catat curah hujan, suhu, kelembaban, pH tanah, dan status hara untuk menyuplai Monitoring Iklim dan diagnosis blok.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
            {/* Cakupan Wilayah */}
            <div className="p-3 rounded-xl bg-[#0D1322] border border-[#1E2942] space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Unit Kebun <span className="text-rose-400">*</span>
                </label>
                <select
                  required
                  disabled={Boolean(lockedKebunId)}
                  value={effectiveKebunId || ''}
                  onChange={(e) => {
                    setSelectedKebunId(Number(e.target.value) || null);
                    setSelectedAfdelingId(null);
                    setSelectedBlokId(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-[#131D31] border border-[#1E2942] text-xs text-white font-semibold disabled:opacity-60"
                >
                  {kebunList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama_kebun} ({k.komoditas || 'Perkebunan'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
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
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#131D31] border border-[#1E2942] text-xs text-white disabled:opacity-60"
                  >
                    {!lockedAfdelingId && <option value="">Seluruh Kebun</option>}
                    {filteredAfdeling.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nama_afdeling}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                    Blok Spesifik (Opsional)
                  </label>
                  <select
                    value={selectedBlokId || ''}
                    onChange={(e) => setSelectedBlokId(Number(e.target.value) || null)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#131D31] border border-[#1E2942] text-xs text-white"
                  >
                    <option value="">Seluruh Blok</option>
                    {filteredBlok.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nama_blok}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Waktu & Kondisi Cuaca */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  {tipePeriode === 'harian' ? 'Tanggal Pengamatan' : 'Periode Bulan'} <span className="text-rose-400">*</span>
                </label>
                {tipePeriode === 'harian' ? (
                  <input
                    type="date"
                    required
                    value={tanggalPengamatan}
                    onChange={(e) => setTanggalPengamatan(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                  />
                ) : (
                  <input
                    type="month"
                    required
                    value={periodeBulan}
                    onChange={(e) => setPeriodeBulan(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                  />
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Kondisi Cuaca Dominan
                </label>
                <select
                  value={kondisiCuaca}
                  onChange={(e) => setKondisiCuaca(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white"
                >
                  {KONDISI_CUACA_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Curah Hujan & Hari Hujan */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Curah Hujan (mm) <span className="text-rose-400">*</span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="2000"
                  required
                  value={curahHujanMm}
                  onChange={(e) => setCurahHujanMm(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-sky-300 font-bold font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Hari Hujan (HH)
                </label>
                <input
                  type="number"
                  min="0"
                  max={tipePeriode === 'harian' ? 1 : 31}
                  value={hariHujan}
                  onChange={(e) => setHariHujan(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                />
              </div>
            </div>

            {/* Suhu & Kelembaban Udara */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Suhu Udara (°C)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="5"
                  max="48"
                  value={suhuRataC}
                  onChange={(e) => setSuhuRataC(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Kelembaban Udara / RH (%)
                </label>
                <input
                  type="number"
                  step="1"
                  min="15"
                  max="100"
                  value={kelembabanUdaraPct}
                  onChange={(e) => setKelembabanUdaraPct(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                />
              </div>
            </div>

            {/* Parameter Tanah: pH Tanah, Status Hara, Kelembaban Tanah, NDVI */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  pH Tanah
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="3.0"
                  max="9.5"
                  value={phTanah}
                  onChange={(e) => setPhTanah(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-emerald-400 font-bold font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Status Hara Tanah (N-P-K)
                </label>
                <select
                  value={statusHara}
                  onChange={(e) => handleSelectHara(e.target.value as StatusHaraTanah)}
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-semibold"
                >
                  <option value="optimal">Optimal (Tinggi)</option>
                  <option value="normal">Normal (Cukup)</option>
                  <option value="rendah">Rendah (Defisit Ringan)</option>
                  <option value="kritis">Kritis (Defisit Berat)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  Kelembaban Tanah (m³/m³)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.05"
                  max="0.90"
                  value={kelembabanTanah}
                  onChange={(e) => setKelembabanTanah(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-amber-300 font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                  NDVI Vegetasi (Opsional)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.10"
                  max="0.99"
                  value={ndviRataRata}
                  onChange={(e) => setNdviRataRata(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#8B9BB4] mb-1">
                Catatan Lapangan / Uji Tanah (Opsional)
              </label>
              <textarea
                rows={2}
                value={catatanLab}
                onChange={(e) => setCatatanLab(e.target.value)}
                placeholder="Catatan kondisi tanah, drainase setelah hujan, atau hasil pengukuran pH..."
                className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Menyimpan Data Cuaca & Tanah...' : 'Simpan Data Cuaca & Tanah'}
            </button>
          </form>
        </div>

        {/* Kolom Kanan: Tabel Riwayat & Verifikasi Berjenjang */}
        <div className="lg:col-span-7 bg-[#101726] border border-[#1E2942] rounded-2xl overflow-hidden flex flex-col">
          <div className="p-4 border-b border-[#1E2942] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">Riwayat Pengamatan Cuaca &amp; Tanah</h3>
              <p className="text-[11px] text-[#8B9BB4]">
                Alur verifikasi: Inputer/Mandor -&gt; Asisten Kebun -&gt; Kepala Kebun
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={filterStatusVerif}
                onChange={(e) => setFilterStatusVerif(e.target.value)}
                className="bg-[#131D31] border border-[#1E2942] rounded-lg px-2.5 py-1.5 text-xs text-white"
              >
                <option value="all">Semua Status</option>
                <option value="menunggu_asisten">Menunggu Asisten</option>
                <option value="diverifikasi_asisten">Terverifikasi Asisten</option>
                <option value="disetujui_kepala_kebun">Disetujui Kebun</option>
                <option value="ditolak">Ditolak / Revisi</option>
              </select>
              <button
                type="button"
                disabled={makroHistory.filtered.length === 0}
                onClick={() =>
                  exportRowsToCsv(
                    'operasional-cuaca-tanah',
                    [
                      { key: 'waktu', label: 'Tanggal / Periode' },
                      { key: 'tipe', label: 'Tipe Periode' },
                      { key: 'kebun', label: 'Kebun' },
                      { key: 'afdeling_blok', label: 'Afdeling / Blok' },
                      { key: 'curah_hujan_mm', label: 'Curah Hujan (mm)' },
                      { key: 'hari_hujan', label: 'Hari Hujan' },
                      { key: 'suhu_c', label: 'Suhu (C)' },
                      { key: 'rh_pct', label: 'RH Udara (%)' },
                      { key: 'cuaca', label: 'Kondisi Cuaca' },
                      { key: 'ph_tanah', label: 'pH Tanah' },
                      { key: 'status_hara', label: 'Status Hara' },
                      { key: 'kelembaban_tanah', label: 'Kelembaban Tanah' },
                      { key: 'ndvi', label: 'NDVI' },
                      { key: 'penginput', label: 'Penginput' },
                      { key: 'status', label: 'Status Verifikasi' },
                    ],
                    makroHistory.filtered.map((item) => ({
                      waktu:
                        item.tipe_periode === 'harian' && item.tanggal_pengamatan
                          ? item.tanggal_pengamatan
                          : item.periode_bulan,
                      tipe: item.tipe_periode || 'bulanan',
                      kebun: item.nama_kebun || '-',
                      afdeling_blok: item.nama_blok || item.nama_afdeling || 'Umum Kebun',
                      curah_hujan_mm: item.curah_hujan_mm,
                      hari_hujan: item.hari_hujan ?? '',
                      suhu_c: item.suhu_rata_c ?? '',
                      rh_pct: item.kelembaban_udara_pct ?? '',
                      cuaca: (item.kondisi_cuaca || '').replace(/_/g, ' '),
                      ph_tanah: item.ph_tanah ?? '',
                      status_hara: item.status_hara,
                      kelembaban_tanah: item.kelembaban_tanah,
                      ndvi: item.ndvi_rata_rata,
                      penginput: item.nama_penginput || 'Petugas',
                      status: (item.status_verifikasi || 'menunggu_asisten').replace(/_/g, ' '),
                    }))
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs text-emerald-300 font-bold cursor-pointer disabled:opacity-40"
              >
                Export CSV
              </button>
              <button
                type="button"
                onClick={fetchMakro}
                className="px-3 py-1.5 rounded-lg bg-[#131D31] hover:bg-[#1E2942] text-xs text-sky-300 font-semibold cursor-pointer"
              >
                Segarkan
              </button>
            </div>
          </div>

          <HistoryFilterBar ctrl={makroHistory} />

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#131D31] text-[#8B9BB4] text-[10px] font-bold uppercase border-b border-[#1E2942]">
                  <th className="py-3 px-3.5">Waktu &amp; Lokasi</th>
                  <th className="py-3 px-3.5">Iklim &amp; Hujan</th>
                  <th className="py-3 px-3.5">Tanah &amp; Hara</th>
                  <th className="py-3 px-3.5">Verifikasi</th>
                  <th className="py-3 px-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2942]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-[#8B9BB4]">
                      Memuat data cuaca &amp; tanah...
                    </td>
                  </tr>
                ) : makroHistory.paged.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-[#8B9BB4]">
                      {makroHistory.isFiltering
                        ? 'Tidak ada data cuaca & tanah pada filter tanggal/hari/bulan/tahun tersebut.'
                        : 'Belum ada data cuaca & tanah tercatat pada filter ini.'}
                    </td>
                  </tr>
                ) : (
                  makroHistory.paged.map((item) => {
                    const numId = Number(item.id);
                    const st = item.status_verifikasi || 'disetujui_kepala_kebun';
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
                          <div className="font-bold text-white">{item.nama_kebun}</div>
                          <div className="text-[10.5px] text-sky-300 font-mono">
                            {item.tipe_periode === 'harian' && item.tanggal_pengamatan
                              ? item.tanggal_pengamatan
                              : item.periode_bulan}
                            {item.nama_blok
                              ? ` · ${item.nama_blok}`
                              : item.nama_afdeling
                              ? ` · ${item.nama_afdeling}`
                              : ' · Umum'}
                          </div>
                          <div className="text-[10px] text-[#8B9BB4]">
                            Oleh: {item.nama_penginput || 'Petugas'}
                          </div>
                        </td>

                        <td className="py-3 px-3.5 font-mono space-y-0.5">
                          <div className="font-bold text-sky-300">
                            {item.curah_hujan_mm} mm
                            {item.hari_hujan !== null && item.hari_hujan !== undefined
                              ? ` (${item.hari_hujan} HH)`
                              : ''}
                          </div>
                          <div className="text-[10.5px] text-slate-300">
                            {item.suhu_rata_c ? `${item.suhu_rata_c}°C` : '-'}
                            {item.kelembaban_udara_pct ? ` · RH ${item.kelembaban_udara_pct}%` : ''}
                          </div>
                          {item.kondisi_cuaca && (
                            <div className="text-[10px] text-[#8B9BB4] capitalize">
                              {item.kondisi_cuaca.replace(/_/g, ' ')}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3.5 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                item.status_hara === 'kritis'
                                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                  : item.status_hara === 'rendah'
                                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              }`}
                            >
                              Hara {item.status_hara}
                            </span>
                            {item.ph_tanah && (
                              <span className="font-mono text-[11px] font-bold text-emerald-300">
                                pH {item.ph_tanah}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono text-[#8B9BB4]">
                            SM {item.kelembaban_tanah} · NDVI {item.ndvi_rata_rata}
                          </div>
                        </td>

                        <td className="py-3 px-3.5 space-y-1">
                          <div>{renderVerificationBadge(st)}</div>
                          {st === 'ditolak' && item.catatan_verifikasi && (
                            <div className="text-[10px] text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded px-2 py-1 max-w-[170px]">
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
                                onClick={() => handleVerify(numId, 'diverifikasi_asisten')}
                                className="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/40 text-[10px] font-bold cursor-pointer"
                              >
                                Verifikasi
                              </button>
                            )}
                            {showApproveKepala && (
                              <button
                                type="button"
                                disabled={processingId === numId}
                                onClick={() => handleVerify(numId, 'disetujui_kepala_kebun')}
                                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/40 text-[10px] font-bold cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {showReject && (
                              <button
                                type="button"
                                disabled={processingId === numId}
                                onClick={() => {
                                  setRejectReason('');
                                  setRejectTarget({
                                    id: numId,
                                    title: `${item.nama_kebun} (${item.tanggal_pengamatan || item.periode_bulan})`,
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
                                  setReviseText(item.catatan_lab || '');
                                  setReviseTarget({
                                    id: numId,
                                    title: `${item.nama_kebun} (${item.tanggal_pengamatan || item.periode_bulan})`,
                                    reason: item.catatan_verifikasi || 'Perlu perbaikan data',
                                  });
                                }}
                                className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 text-[10px] font-bold cursor-pointer"
                              >
                                Revisi
                              </button>
                            )}
                            {!showVerifAsisten && !showApproveKepala && !showReject && !showRevise && (
                              <span className="text-[10px] text-[#566680]">
                                {st === 'disetujui_kepala_kebun' ? 'Aktif' : 'Diproses'}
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
          <HistoryPagination ctrl={makroHistory} />
        </div>
      </div>

      {/* Modal Tolak */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!rejectReason.trim()) return;
              const t = rejectTarget;
              const r = rejectReason.trim();
              setRejectTarget(null);
              setRejectReason('');
              await handleVerify(t.id, 'ditolak', { catatan_verifikasi: r });
            }}
            className="w-full max-w-md bg-[#0D1322] border border-rose-500/40 rounded-2xl p-5 space-y-4"
          >
            <div>
              <h4 className="text-sm font-bold text-rose-400">Tolak Data Cuaca &amp; Tanah</h4>
              <p className="text-[11px] text-[#8B9BB4] mt-0.5">{rejectTarget.title}</p>
            </div>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Tuliskan alasan penolakan agar dapat direvisi..."
              className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-3 py-1.5 rounded-lg bg-[#131D31] text-xs text-slate-300 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-rose-500 text-xs font-bold text-white cursor-pointer"
              >
                Tolak
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Revisi */}
      {reviseTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const t = reviseTarget;
              const txt = reviseText.trim();
              setReviseTarget(null);
              setReviseText('');
              await handleVerify(t.id, 'menunggu_asisten', { catatan_lab: txt || undefined });
            }}
            className="w-full max-w-md bg-[#0D1322] border border-amber-500/40 rounded-2xl p-5 space-y-4"
          >
            <div>
              <h4 className="text-sm font-bold text-amber-300">Revisi Data Cuaca &amp; Tanah</h4>
              <p className="text-[11px] text-[#8B9BB4] mt-0.5">{reviseTarget.title}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300">
              Catatan Penolakan: {reviseTarget.reason}
            </div>
            <textarea
              rows={3}
              value={reviseText}
              onChange={(e) => setReviseText(e.target.value)}
              placeholder="Perbarui catatan pengamatan Anda..."
              className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] text-xs text-white resize-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviseTarget(null)}
                className="px-3 py-1.5 rounded-lg bg-[#131D31] text-xs text-slate-300 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-amber-500 text-xs font-bold text-slate-950 cursor-pointer"
              >
                Kirim Ulang
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
