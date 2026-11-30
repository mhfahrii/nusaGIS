'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type { DataMakroKebun, StatusHaraTanah } from '@/types/perkebunan';
import type { AfdelingRecord, KebunRecord } from './dashboardHelpers';

interface BlokItem {
  id: number;
  kebun_id: number;
  afdeling_id: number | null;
  kode_blok: string;
  nama_blok: string;
}

interface DataMakroKepalaKebunSectionProps {
  kebunList: KebunRecord[];
  afdelingList: AfdelingRecord[];
  blokList: BlokItem[];
  onRefreshMaster: () => Promise<void>;
  setBanner: (b: { type: 'success' | 'error'; text: string }) => void;
}

function labelStatusHara(status: StatusHaraTanah | string): string {
  if (status === 'optimal') return 'Optimal';
  if (status === 'normal') return 'Normal';
  if (status === 'rendah') return 'Rendah';
  if (status === 'kritis') return 'Kritis';
  return status;
}

function kelasStatusHara(status: StatusHaraTanah | string): string {
  if (status === 'kritis') return 'bg-rose-500/20 text-rose-300 border-rose-500/40';
  if (status === 'rendah') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-emerald-50 text-emerald-800 border-emerald-200';
}

export default function DataMakroKepalaKebunSection({
  kebunList,
  afdelingList,
  blokList,
  onRefreshMaster,
  setBanner,
}: DataMakroKepalaKebunSectionProps) {
  const [makroList, setMakroList] = useState<DataMakroKebun[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Form State (Opsi A: Kombinasi Praktis Kepala Kebun)
  const [selectedKebunId, setSelectedKebunId] = useState<number | null>(
    kebunList[0]?.id ? Number(kebunList[0].id) : null
  );
  const [selectedAfdelingId, setSelectedAfdelingId] = useState<number | null>(null);
  const [selectedBlokId, setSelectedBlokId] = useState<number | null>(null);
  const [periodeBulan, setPeriodeBulan] = useState<string>('2026-11');
  const [curahHujanMm, setCurahHujanMm] = useState<string>('145');
  const [statusHara, setStatusHara] = useState<StatusHaraTanah>('normal');
  const [ndviRataRata, setNdviRataRata] = useState<string>('0.71');
  const [kelembabanTanah, setKelembabanTanah] = useState<string>('0.28');
  const [catatanLab, setCatatanLab] = useState<string>('');

  useEffect(() => {
    if (!selectedKebunId && kebunList.length > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- pilih kebun pertama setelah daftar tersedia
      setSelectedKebunId(Number(kebunList[0].id));
    }
  }, [kebunList, selectedKebunId]);

  const fetchMakro = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/data-makro', { cache: 'no-store' });
      if (res.ok) {
        const j = await res.json();
        setMakroList(j.data || []);
      }
    } catch (err) {
      console.error('Failed to load macro data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- muat data makro saat panel dibuka
    fetchMakro();
  }, [fetchMakro]);

  const filteredAfdeling = useMemo(() => {
    if (!selectedKebunId) return [];
    return afdelingList.filter((a) => Number(a.kebun_id) === Number(selectedKebunId));
  }, [afdelingList, selectedKebunId]);

  const filteredBlok = useMemo(() => {
    if (!selectedKebunId) return [];
    return blokList.filter(
      (b) =>
        Number(b.kebun_id) === Number(selectedKebunId) &&
        (!selectedAfdelingId || Number(b.afdeling_id) === Number(selectedAfdelingId))
    );
  }, [blokList, selectedKebunId, selectedAfdelingId]);

  // Otomatis sesuaikan default NDVI & Soil Moisture saat Kepala Kebun memilih Status Hara (tetap bebas diedit)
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
    if (!selectedKebunId) {
      setBanner({ type: 'error', text: 'Pilih Unit Kebun terlebih dahulu.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/data-makro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kebun_id: selectedKebunId,
          afdeling_id: selectedAfdelingId,
          blok_id: selectedBlokId,
          periode_bulan: periodeBulan,
          curah_hujan_mm: Number(curahHujanMm),
          status_hara: statusHara,
          ndvi_rata_rata: Number(ndviRataRata),
          kelembaban_tanah: Number(kelembabanTanah),
          catatan_lab: catatanLab.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Gagal menyimpan data makro.');

      setBanner({
        type: 'success',
        text:
          json.message ||
          'Data Makro Iklim & Hara berhasil disimpan dan disinkronkan ke Root Cause Analysis (RCA).',
      });
      setCatatanLab('');
      await Promise.all([fetchMakro(), onRefreshMaster()]);
    } catch (err: unknown) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data makro.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Form Input Data Makro & Iklim (Kepala Kebun) */}
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4 self-start">
        <div className="border-b border-slate-200 pb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Input data makro iklim, hara, dan indeks vegetasi
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
            Input data stasiun ombrometer (curah hujan), kategori status hara laboratorium (N, P, K), dan indeks vegetasi (NDVI) untuk cakupan 1 Unit Kebun atau diagnosis Blok spesifik.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          {/* Cakupan Wilayah: Unit Kebun + Opsional Afdeling/Blok Spesifik */}
          <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
            <div className="text-[11px] font-bold text-emerald-600">
              1. Cakupan Wilayah (Kebun Umum atau Blok Spesifik)
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                Unit Kebun <span className="text-rose-400">*</span>
              </label>
              <select
                required
                value={selectedKebunId || ''}
                onChange={(e) => {
                  setSelectedKebunId(Number(e.target.value) || null);
                  setSelectedAfdelingId(null);
                  setSelectedBlokId(null);
                }}
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs text-slate-900 font-semibold"
              >
                {kebunList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.nama_kebun} ({k.komoditas || 'Perkebunan'})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Afdeling (Opsional)
                </label>
                <select
                  value={selectedAfdelingId || ''}
                  onChange={(e) => {
                    setSelectedAfdelingId(Number(e.target.value) || null);
                    setSelectedBlokId(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-900"
                >
                  <option value="">-- Seluruh Kebun --</option>
                  {filteredAfdeling.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nama_afdeling}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Blok Spesifik (Opsional)
                </label>
                <select
                  value={selectedBlokId || ''}
                  onChange={(e) => setSelectedBlokId(Number(e.target.value) || null)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-900"
                >
                  <option value="">-- Seluruh Blok --</option>
                  {filteredBlok.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nama_blok}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Periode Bulan Pengamatan
              </label>
              <input
                type="month"
                value={periodeBulan}
                onChange={(e) => setPeriodeBulan(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Curah Hujan 30 Hari (mm) <span className="text-rose-400">*</span>
              </label>
              <input
                type="number"
                step="1"
                min="0"
                max="1000"
                required
                value={curahHujanMm}
                onChange={(e) => setCurahHujanMm(e.target.value)}
                placeholder="Contoh: 145 mm"
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-emerald-600 font-bold font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Kategori Status Hara Tanah &amp; Daun (N, P, K) <span className="text-rose-400">*</span>
            </label>
            <select
              value={statusHara}
              onChange={(e) => handleSelectHara(e.target.value as StatusHaraTanah)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 font-semibold"
            >
              <option value="optimal">Optimal (hara N-P-K sangat cukup)</option>
              <option value="normal">Normal (sesuai standar agronomi)</option>
              <option value="rendah">Rendah (perlu pemupukan korektif N dan K)</option>
              <option value="kritis">Kritis (defisit hara berat)</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Indeks Vegetasi (NDVI: 0.10 – 0.95)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.1"
                max="0.99"
                value={ndviRataRata}
                onChange={(e) => setNdviRataRata(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 font-bold font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Soil Moisture (Kelembaban m³/m³)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.05"
                max="0.90"
                value={kelembabanTanah}
                onChange={(e) => setKelembabanTanah(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-amber-800 font-bold font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Catatan Hasil Uji Laboratorium / Evaluasi Kepala Kebun (Opsional)
            </label>
            <textarea
              rows={2}
              value={catatanLab}
              onChange={(e) => setCatatanLab(e.target.value)}
              placeholder="Contoh: Hasil analisis daun menunjukkan defisiensi Kalium pada blok lereng timur..."
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-linear-to-r from-emerald-600 to-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-900/10 hover:opacity-95 transition-all cursor-pointer disabled:opacity-50"
          >
            {submitting
              ? 'Menyimpan & Memperbarui RCA...'
              : 'Simpan Data Makro & Sinkronkan ke Analisis RCA'}
          </button>
        </form>
      </div>

      {/* Riwayat data makro: kartu di ponsel, tabel di layar lebar */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col min-w-0">
        <div className="p-4 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">
              Riwayat iklim, hara, dan NDVI
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              Data ini dipakai langsung pada analisis akar masalah.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchMakro}
            className="self-start shrink-0 min-h-11 px-3 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-200 text-xs text-emerald-600 font-semibold cursor-pointer"
          >
            Segarkan
          </button>
        </div>

        <div className="md:hidden divide-y divide-slate-200">
          {loading ? (
            <p className="py-12 px-4 text-center text-xs text-slate-500">Memuat data makro kebun...</p>
          ) : makroList.length === 0 ? (
            <p className="py-12 px-4 text-center text-xs text-slate-500">Belum ada data makro tercatat.</p>
          ) : (
            makroList.map((item) => {
              const cakupan = item.nama_blok
                ? `Blok ${item.nama_blok}`
                : item.nama_afdeling
                  ? item.nama_afdeling
                  : 'Seluruh kebun';
              return (
                <article key={Number(item.id)} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900">{item.nama_kebun}</h4>
                      <p className="text-[11px] text-emerald-700 font-mono mt-0.5">
                        {item.periode_bulan} · {cakupan}
                      </p>
                    </div>
                    <span className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold border ${kelasStatusHara(item.status_hara)}`}>
                      {labelStatusHara(item.status_hara)}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2">
                      <dt className="text-[10px] text-slate-500">Curah hujan</dt>
                      <dd className="font-mono font-bold text-sky-600 mt-0.5">{item.curah_hujan_mm} mm</dd>
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2">
                      <dt className="text-[10px] text-slate-500">NDVI</dt>
                      <dd className="font-mono font-bold text-emerald-700 mt-0.5">{item.ndvi_rata_rata}</dd>
                    </div>
                    <div className="col-span-2 rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2">
                      <dt className="text-[10px] text-slate-500">Kelembaban tanah</dt>
                      <dd className="font-mono text-slate-700 mt-0.5">{item.kelembaban_tanah} m³/m³</dd>
                    </div>
                  </dl>
                  {item.catatan_lab ? (
                    <p className="text-[11px] text-slate-500 leading-relaxed">{item.catatan_lab}</p>
                  ) : null}
                </article>
              );
            })
          )}
        </div>

        <div className="hidden md:block overflow-x-auto flex-1">
          <table className="w-full min-w-3xl text-left border-collapse text-xs">
            <thead>
              <tr className="bg-white text-slate-500 text-[10px] font-semibold border-b border-slate-200">
                <th className="py-3 px-4">Periode dan cakupan</th>
                <th className="py-3 px-4 whitespace-nowrap">Curah hujan</th>
                <th className="py-3 px-4 whitespace-nowrap">Status hara</th>
                <th className="py-3 px-4 whitespace-nowrap">NDVI dan kelembaban</th>
                <th className="py-3 px-4">Catatan laboratorium</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    Memuat data makro kebun...
                  </td>
                </tr>
              ) : makroList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-500">
                    Belum ada data makro tercatat.
                  </td>
                </tr>
              ) : (
                makroList.map((item) => (
                  <tr key={Number(item.id)} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 whitespace-nowrap">{item.nama_kebun}</div>
                      <div className="text-[10px] text-emerald-600 font-mono whitespace-nowrap">
                        {item.periode_bulan}
                        {item.nama_blok ? ` · Blok ${item.nama_blok}` : item.nama_afdeling ? ` · ${item.nama_afdeling}` : ' · Seluruh kebun'}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold text-sky-600 whitespace-nowrap">
                      {item.curah_hujan_mm} mm
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${kelasStatusHara(item.status_hara)}`}>
                        {labelStatusHara(item.status_hara)}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap">
                      <span className="text-emerald-700 font-bold">NDVI {item.ndvi_rata_rata}</span>
                      <span className="text-slate-500"> · {item.kelembaban_tanah} m³/m³</span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 max-w-xs">
                      {item.catatan_lab || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
