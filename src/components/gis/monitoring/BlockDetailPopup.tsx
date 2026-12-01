'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { IconClose } from '../GisIcons';
import type { MapBlokFeature } from './MonitoringMap';
import { extractFeatureIntel } from '@/lib/gis/attributeExtractor';
import { formatPerusahaanForPopup } from '@/lib/gis/rpnEntities';
import { RISK_TIER_META, type BlockRiskDiagnosis } from '@/lib/gis/rcaEngine';

interface BlockDetailPopupProps {
  selectedBlokFeature: MapBlokFeature;
  activeDiagnosis?: BlockRiskDiagnosis | null;
  kodeKebunMap?: Record<number, string>;
  onClose: () => void;
  onFeatureUpdated?: () => void;
  onFeatureDeleted?: (featureId: number, layerId: number) => void;
  isAdmin?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
}

function isValidVal(val: unknown): boolean {
  if (val === undefined || val === null) return false;
  const s = String(val).trim();
  return (
    s !== '' &&
    s !== '-' &&
    s !== '--' &&
    s.toLowerCase() !== 'null' &&
    s.toLowerCase() !== 'none' &&
    s.toLowerCase() !== 'undefined'
  );
}

/**
 * Pop-up Detail Blok bergaya ArcGIS yang melayang di sisi kanan peta (tidak menghalangi poligon peta).
 * Menampilkan kode standar lengkap tanpa terpotong (...) dan tanpa label "BLOK" yang redundan.
 */
export function BlockDetailPopup({
  selectedBlokFeature,
  activeDiagnosis,
  kodeKebunMap,
  onClose,
  onFeatureUpdated,
  onFeatureDeleted,
  isAdmin = false,
  canEdit = false,
  canDelete = false,
}: BlockDetailPopupProps) {
  const [activeTab, setActiveTab] = useState<'info' | 'rca'>('info');
  const [isEditing, setIsEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editNamaBlok, setEditNamaBlok] = useState('');
  const [editKomoditas, setEditKomoditas] = useState('Teh');
  const [editLuasBaku, setEditLuasBaku] = useState('');
  const [editAfdeling, setEditAfdeling] = useState('');
  const [editStatusLahan, setEditStatusLahan] = useState('');
  const [editTargetTon, setEditTargetTon] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    setIsEditing(false);
    setFeedback(null);
    setActiveTab('info');
  }, [selectedBlokFeature.featureId]);

  const props = (selectedBlokFeature.properties || {}) as Record<string, unknown>;
  const layer = selectedBlokFeature.layer;
  const featId = selectedBlokFeature.featureId;
  const diag = selectedBlokFeature.diagnosis || activeDiagnosis;

  const intel = extractFeatureIntel(props, {
    featId,
    layerName: layer?.nama_layer,
    perusahaan: layer?.perusahaan,
    namaKebun: layer?.nama_kebun,
    wilayah: layer?.wilayah,
    komoditas: layer?.komoditas,
    isSingleBoundaryLayer: layer?.jumlah_fitur === 1,
  });

  // Kode lengkap panjang dan jelas (prioritaskan Kode_Kebun lengkap dari atribut, lalu kode_blok / kode_kebun DB)
  const dbKodeKebun = layer?.kebun_id && kodeKebunMap ? kodeKebunMap[Number(layer.kebun_id)] : '';
  const rawKodeLengkap = String(
    props.Kode_Kebun ||
      props.kode_kebun ||
      props.KODE_KEBUN ||
      props.kode_blok ||
      props.KODE_BLOK ||
      ''
  ).trim();

  const fullCodeTitle = rawKodeLengkap
    ? rawKodeLengkap
    : dbKodeKebun
    ? `${dbKodeKebun}-${intel.blokName.replace(/^blok\s*/i, '').replace(/\s+/g, '-')}`
    : intel.blokName.replace(/^blok\s*/i, '').trim() || layer?.nama_kebun || `UNIT-${featId}`;

  const rawPerusahaan =
    props.perusahaan || props.Perusahaan || props.PERUSAHAAN || props.holding || layer?.perusahaan || '';
  const displayPerusahaan = formatPerusahaanForPopup(String(rawPerusahaan || ''), {
    namaKebun: layer?.nama_kebun,
    wilayah: layer?.wilayah,
    layerName: layer?.nama_layer,
    komoditas: layer?.komoditas,
  });

  const rows: Array<{ label: string; value: string; accent?: string }> = [];
  if (isValidVal(displayPerusahaan)) {
    rows.push({ label: 'Perusahaan / Puslit', value: displayPerusahaan });
  }
  if (isValidVal(layer?.nama_kebun)) {
    rows.push({ label: 'Unit Kebun', value: String(layer?.nama_kebun) });
  }
  rows.push({ label: 'Komoditas', value: intel.commodity.label });
  if (isValidVal(intel.afdelingGroup)) {
    rows.push({ label: 'Afdeling', value: String(intel.afdelingGroup) });
  }
  if (isValidVal(layer?.wilayah)) {
    rows.push({ label: 'Lokasi / Wilayah', value: String(layer?.wilayah) });
  }
  if (isValidVal(intel.statusLahan)) {
    rows.push({ label: 'Status Lahan', value: intel.statusLahan });
  }
  if (isValidVal(intel.varietas)) {
    rows.push({ label: 'Varietas', value: intel.varietas });
  }
  if (isValidVal(intel.mtFormatted)) {
    rows.push({ label: 'Masa Tanam', value: intel.mtFormatted });
  }

  const rawAkt = String(props.aktivitas_terakhir || '').trim();
  const rawTgl = String(props.tanggal_aktivitas_terakhir || '').trim();
  const rawVerif = String(props.status_verifikasi_aktivitas || '').trim();
  const rawPetugas = String(props.petugas_terakhir || '').trim();
  const rawCatatan = String(props.catatan_terakhir || '').trim();
  if (rawAkt) {
    const verifText =
      rawVerif === 'disetujui_kepala_kebun'
        ? ' · Disetujui Kepala Kebun'
        : rawVerif === 'diverifikasi_asisten'
        ? ' · Terverifikasi Asisten'
        : rawVerif === 'ditolak'
        ? ' · Ditolak (Perlu Revisi)'
        : rawVerif === 'menunggu_asisten'
        ? ' · Menunggu Asisten'
        : '';
    rows.push({
      label: 'Aktivitas Terakhir',
      value: `${rawAkt}${rawTgl ? ` (${rawTgl})` : ''}${verifText}`,
      accent: rawVerif === 'ditolak' ? '#F87171' : '#34D399',
    });
    rows.push({
      label: 'Catatan Harian',
      value: rawCatatan || '-',
      accent: rawCatatan ? '#F1F5F9' : '#94A3B8',
    });
    if (rawPetugas) {
      rows.push({ label: 'Petugas Lapangan', value: rawPetugas });
    }
  } else {
    rows.push({ label: 'Aktivitas Terakhir', value: 'Belum ada catatan harian', accent: '#94A3B8' });
    rows.push({ label: 'Catatan Harian', value: '-', accent: '#94A3B8' });
  }

  const rawKendala = String(props.kendala_aktif || '').trim();
  if (rawKendala) {
    rows.push({ label: 'Kendala Lapangan', value: rawKendala, accent: '#FBBF24' });
  }

  if (isValidVal(props.Lat ?? props.lat)) {
    rows.push({ label: 'Latitude', value: String(props.Lat ?? props.lat) });
  }
  if (isValidVal(props.Long ?? props.long)) {
    rows.push({ label: 'Longitude', value: String(props.Long ?? props.long) });
  }

  const isProblemBlock = Boolean(diag && (diag.tier === 'high' || diag.tier === 'critical'));
  const hasRcaSection = Boolean(
    isProblemBlock || (diag?.recoveryProgress && diag.recoveryProgress.totalRequired > 0)
  );

  const startEdit = () => {
    setEditNamaBlok(intel.blokName);
    setEditKomoditas(intel.commodity.label);
    setEditLuasBaku(intel.luasBakuHa !== null ? String(intel.luasBakuHa) : String(intel.luasUkurHa));
    setEditAfdeling(intel.afdelingGroup || '');
    setEditStatusLahan(intel.statusLahan || '');
    setEditTargetTon(intel.estimasiPanenTon > 0 ? String(intel.estimasiPanenTon) : '');
    setActiveTab('info');
    setIsEditing(true);
  };

  const handleSaveInlineEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEdit(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/gis/features', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: featId,
          nama_blok: editNamaBlok.trim(),
          komoditas: editKomoditas,
          luas_baku: editLuasBaku,
          afdeling: editAfdeling.trim(),
          status_lahan: editStatusLahan.trim(),
          target_produksi_ton: editTargetTon,
        }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({ type: 'error', text: j?.message || 'Gagal menyimpan perubahan.' });
        return;
      }
      setIsEditing(false);
      setFeedback({ type: 'success', text: 'Perubahan informasi berhasil disimpan.' });
      onFeatureUpdated?.();
    } catch {
      setFeedback({ type: 'error', text: 'Terjadi kesalahan koneksi saat menyimpan.' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteBlock = async () => {
    if (!window.confirm(`Apakah Anda yakin ingin menghapus data "${fullCodeTitle}"?`)) return;
    setFeedback(null);
    try {
      const res = await fetch(`/api/gis/features?id=${featId}`, { method: 'DELETE' });
      if (res.ok) {
        onFeatureDeleted?.(featId, selectedBlokFeature.layerId);
        onClose();
      } else {
        const j = await res.json().catch(() => null);
        setFeedback({ type: 'error', text: j?.message || 'Gagal menghapus data.' });
      }
    } catch {
      setFeedback({ type: 'error', text: 'Terjadi kesalahan jaringan saat menghapus.' });
    }
  };

  return (
    <motion.div
      role="dialog"
      aria-label={`Detail ${fullCodeTitle}`}
      initial={{ opacity: 0, x: 32, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 24, scale: 0.96 }}
      transition={{
        type: 'spring',
        visualDuration: 0.4,
        bounce: 0.14,
      }}
      className="absolute top-14 right-3 bottom-14 lg:bottom-3 z-[950] w-[370px] sm:w-[410px] max-w-[calc(100%-1.5rem)] flex flex-col rounded-2xl bg-[#0A1120]/94 backdrop-blur-xl border border-[#233554] shadow-[0_24px_64px_rgba(0,0,0,0.72)] overflow-hidden text-slate-100 pointer-events-auto will-change-transform"
    >
      {/* Header Pop-up: Kode Lengkap Besar & Jelas (Tanpa Terpotong ... dan Tanpa Label "BLOK") */}
      <div className="px-4 py-3.5 bg-gradient-to-r from-[#0F1B33] to-[#0B1426] border-b border-[#1E2E4A] shrink-0">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 shadow-sm"
                style={{
                  backgroundColor: diag?.color || '#10B981',
                  boxShadow: `0 0 10px ${diag?.color || '#10B981'}`,
                }}
              />
              {diag && (
                <span
                  className="px-2.5 py-0.5 rounded-full text-xs font-extrabold text-white tracking-wide"
                  style={{ backgroundColor: diag.color }}
                >
                  {diag.tierBadge}
                </span>
              )}
              {isValidVal(layer?.nama_kebun) && (
                <span className="text-xs font-semibold text-sky-300">
                  {layer?.nama_kebun}
                </span>
              )}
            </div>

            <h3 className="text-[15px] sm:text-base font-extrabold text-white tracking-wide leading-snug break-all select-text">
              {fullCodeTitle}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/6 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
            title="Tutup Pop-up"
            aria-label="Tutup Pop-up"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigasi Interaktif di dalam Pop-up bila ada Diagnosa / Pemulihan */}
        {hasRcaSection && (
          <div className="mt-3 grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#070D19] border border-[#1E2E4A]">
            <button
              type="button"
              onClick={() => setActiveTab('info')}
              className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'info'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              Informasi &amp; Atribut
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rca')}
              className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                activeTab === 'rca'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-amber-300 hover:text-white hover:bg-white/5'
              }`}
            >
              <span>Diagnosa &amp; Pemulihan</span>
            </button>
          </div>
        )}
      </div>

      {/* Body Pop-up Scrollable */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5 custom-scrollbar">
        {feedback && (
          <div
            role="alert"
            className={`px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
              feedback.type === 'error'
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-current opacity-80 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* KPI Cards Utama: Luas & Estimasi Produksi */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-xl bg-[#111C31] border border-[#223454]">
            <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
              Luas Ukur Peta
            </div>
            <div className="text-xl font-black text-emerald-400 tabular-nums mt-1">
              {intel.luasUkurHa > 0 ? `${intel.luasUkurHa.toFixed(2)} Ha` : '-'}
            </div>
          </div>

          {intel.luasBakuHa !== null && intel.luasBakuHa > 0 ? (
            <div className="p-3 rounded-xl bg-[#111C31] border border-[#223454]">
              <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                Luas Baku Dokumen
              </div>
              <div className="text-xl font-black text-white tabular-nums mt-1">
                {intel.luasBakuHa.toFixed(2)} Ha
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-[#111C31] border border-emerald-500/25">
              <div className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
                Est. {intel.commodity.yieldUnit}
              </div>
              <div className="text-xl font-black text-emerald-400 tabular-nums mt-1">
                {intel.estimasiPanenTon.toLocaleString('id-ID', { maximumFractionDigits: 1 })} Ton
              </div>
            </div>
          )}
        </div>

        {/* Perbandingan Luas & Estimasi Olahan jika ada Luas Baku */}
        {intel.luasBakuHa !== null && intel.luasBakuHa > 0 && activeTab === 'info' && (
          <div className="p-3 rounded-xl bg-[#111C31] border border-[#223454] space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-200 uppercase tracking-wider text-[11px]">
                Perbandingan Luas
              </span>
              {intel.estimasiPanenTon > 0 && (
                <span className="font-bold text-emerald-400 tabular-nums">
                  Est. {intel.estimasiPanenTon.toLocaleString('id-ID', { maximumFractionDigits: 1 })} Ton
                </span>
              )}
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="w-16 text-slate-300 shrink-0">Ukur GIS</span>
                <div className="flex-1 h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-400"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (intel.luasUkurHa / Math.max(intel.luasUkurHa, intel.luasBakuHa, 0.01)) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
                <span className="font-bold text-white w-16 text-right shrink-0 tabular-nums">
                  {intel.luasUkurHa.toFixed(2)} Ha
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="w-16 text-slate-300 shrink-0">Dokumen</span>
                <div className="flex-1 h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-400"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (intel.luasBakuHa / Math.max(intel.luasUkurHa, intel.luasBakuHa, 0.01)) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
                <span className="font-bold text-white w-16 text-right shrink-0 tabular-nums">
                  {intel.luasBakuHa.toFixed(2)} Ha
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Konten Tab 1: Informasi & Atribut / Inline Edit */}
        {activeTab === 'info' ? (
          !isEditing ? (
            <div className="rounded-xl border border-[#223454] overflow-hidden bg-[#0E172A]">
              <table className="w-full text-left border-collapse text-[13px]">
                <tbody className="divide-y divide-[#1D2D49]">
                  {rows.map((r, idx) => (
                    <tr key={r.label} className={idx % 2 === 0 ? 'bg-[#0E172A]' : 'bg-[#121D33]'}>
                      <td className="py-2.5 px-3 text-slate-300 font-semibold w-[38%] align-top">
                        {r.label}
                      </td>
                      <td
                        className="py-2.5 px-3 font-semibold align-top break-words whitespace-normal leading-snug"
                        style={{ color: r.accent || '#F8FAFC' }}
                      >
                        {r.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <form
              onSubmit={handleSaveInlineEdit}
              className="space-y-3 p-3.5 rounded-xl bg-[#0E172A] border border-emerald-500/40 text-xs"
            >
              <div className="flex items-center justify-between text-xs font-bold text-emerald-400">
                <span>Edit Informasi Petak</span>
                <span className="text-slate-400 font-normal">Luas Peta Terkunci</span>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Nama / Kode Petak</label>
                <input
                  type="text"
                  value={editNamaBlok}
                  onChange={(e) => setEditNamaBlok(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-sm text-white focus:outline-none focus:border-[#00D2FF]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Komoditas</label>
                  <select
                    value={editKomoditas}
                    onChange={(e) => setEditKomoditas(e.target.value)}
                    style={{ colorScheme: 'dark' }}
                    className="w-full px-3 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-sm text-white focus:outline-none focus:border-[#00D2FF]"
                  >
                    {['Teh', 'Tebu', 'Kelapa Sawit', 'Karet', 'Kina', 'Kopi', 'Kakao'].map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Luas Baku (Ha)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editLuasBaku}
                    onChange={(e) => setEditLuasBaku(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-sm text-white focus:outline-none focus:border-[#00D2FF]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Afdeling</label>
                  <input
                    type="text"
                    value={editAfdeling}
                    onChange={(e) => setEditAfdeling(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-sm text-white focus:outline-none focus:border-[#00D2FF]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Status Lahan</label>
                  <input
                    type="text"
                    value={editStatusLahan}
                    onChange={(e) => setEditStatusLahan(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-sm text-white focus:outline-none focus:border-[#00D2FF]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Target Produksi (Ton)</label>
                <input
                  type="number"
                  step="0.1"
                  value={editTargetTon}
                  onChange={(e) => setEditTargetTon(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-sm text-emerald-300 font-bold focus:outline-none focus:border-[#00D2FF]"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#142038] border border-[#283B5E] text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          )
        ) : (
          /* Konten Tab 2: Diagnosa Masalah & Progres Pemulihan */
          <div className="space-y-3">
            {isProblemBlock && diag && (
              <div
                className="p-3.5 rounded-xl space-y-2.5"
                style={{
                  backgroundColor: diag.tier === 'critical' ? '#450a0a99' : '#43140799',
                  border: `1px solid ${diag.color}`,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-white uppercase tracking-wide">
                    Indikasi Masalah ({diag.tier === 'critical' ? 'Kritis' : 'Rawan'})
                  </span>
                  <span
                    className="px-2 py-0.5 rounded-md text-xs font-bold text-white whitespace-nowrap shrink-0 tabular-nums"
                    style={{ backgroundColor: diag.color }}
                  >
                    {diag.perubahanProduksiPct}% vs Target
                  </span>
                </div>
                <ul className="space-y-1.5 text-[13px] text-slate-100 list-disc pl-4 leading-relaxed">
                  {diag.problemBullets.slice(0, 3).map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
                <div className="pt-2 border-t border-white/15 space-y-1.5">
                  <div className="text-xs font-bold text-emerald-300">Rekomendasi Prioritas:</div>
                  {diag.recommendations.slice(0, 2).map((rec, i) => (
                    <div key={i} className="text-[13px] text-emerald-100 leading-relaxed">
                      ✓ {rec}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {diag?.recoveryProgress && diag.recoveryProgress.totalRequired > 0 && (
              <div className="p-3.5 rounded-xl bg-sky-950/40 border border-sky-400/35 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-sky-300 uppercase tracking-wide">
                    Tahap Pemulihan ({diag.recoveryProgress.solvedCount}/{diag.recoveryProgress.totalRequired})
                  </span>
                  {diag.recoveryProgress.nextTier && (
                    <span
                      className="px-2 py-0.5 rounded-md text-xs font-bold text-white whitespace-nowrap shrink-0"
                      style={{ backgroundColor: RISK_TIER_META[diag.recoveryProgress.nextTier].color }}
                    >
                      Target: {RISK_TIER_META[diag.recoveryProgress.nextTier].shortLabel}
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  {diag.recoveryProgress.checklist.map((item) => (
                    <div
                      key={item.key}
                      className={`p-2.5 rounded-lg border text-xs leading-relaxed ${
                        item.solved
                          ? 'bg-emerald-950/45 border-emerald-500/40 text-emerald-200'
                          : 'bg-white/[0.05] border-white/12 text-slate-100'
                      }`}
                    >
                      <div className="font-bold flex items-center gap-2 text-[13px]">
                        <span>{item.solved ? '✓' : '○'}</span>
                        <span className={item.solved ? 'line-through opacity-80' : ''}>{item.label}</span>
                      </div>
                      <div className="text-xs text-slate-300 pl-5 mt-1">
                        {item.solved
                          ? `Teratasi: ${item.solvedByActivity || 'Terverifikasi'}`
                          : `Tindakan wajib: ${item.requiredAction}`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Action Bar */}
      <div className="px-4 py-2.5 bg-[#0C1425] border-t border-[#1E2E4A] flex flex-wrap items-center justify-between gap-2 shrink-0">
        {canEdit && !isEditing && (
          <button
            type="button"
            onClick={startEdit}
            className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-bold transition-colors cursor-pointer"
          >
            ✎ Edit Info
          </button>
        )}

        <div className="flex items-center gap-1.5 ml-auto">
          {isAdmin && (
            <>
              <a
                href={`/api/gis/export?feature_id=${featId}&format=geojson`}
                target="_blank"
                download={`${fullCodeTitle}.geojson`}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold transition-colors"
              >
                GeoJSON
              </a>
              <a
                href={`/api/gis/export?feature_id=${featId}&format=kml`}
                target="_blank"
                download={`${fullCodeTitle}.kml`}
                className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-bold transition-colors"
              >
                KML
              </a>
            </>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={handleDeleteBlock}
              className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-bold transition-colors cursor-pointer"
            >
              Hapus
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}
