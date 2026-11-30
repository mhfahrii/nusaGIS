'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { IconChevronRight, IconClose } from '../GisIcons';
import type { MonitoringStats } from '@/types/gis';
import type { MapBlokFeature } from './MonitoringMap';
import { extractFeatureIntel } from '@/lib/gis/attributeExtractor';
import { formatPerusahaanForPopup } from '@/lib/gis/rpnEntities';
import { RISK_TIER_META, type BlockRiskDiagnosis, type RiskTier } from '@/lib/gis/rcaEngine';

interface MonitoringRightPanelProps {
  isOpen: boolean;
  onToggle: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  stats: MonitoringStats | null;
  periodMonth: string;
  periodYear: string;
  activeKebunName?: string;
  activeAfdelingName?: string;
  activeBlokName?: string;
  selectedBlokFeature?: MapBlokFeature | null;
  onClearSelectedBlok?: () => void;
  onFeatureUpdated?: () => void;
  onFeatureDeleted?: (featureId: number, layerId: number) => void;
  isAdmin?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  activeDiagnosis?: BlockRiskDiagnosis | null;
  riskSummary?: Record<RiskTier, number>;
  onOpenAnalisa?: () => void;
}

const fmt = (val: number | undefined | null, digits = 2) =>
  Number(val || 0).toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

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

export function MonitoringRightPanel({
  isOpen,
  onToggle,
  isMobileOpen = false,
  onCloseMobile,
  stats,
  periodMonth,
  periodYear,
  activeKebunName,
  activeAfdelingName,
  activeBlokName,
  selectedBlokFeature = null,
  onClearSelectedBlok,
  onFeatureUpdated,
  onFeatureDeleted,
  isAdmin = false,
  canEdit = false,
  canDelete = false,
  activeDiagnosis,
  riskSummary,
  onOpenAnalisa,
}: MonitoringRightPanelProps) {
  // Inline Edit State untuk Detail Blok di Panel Kanan
  const [isEditing, setIsEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editNamaBlok, setEditNamaBlok] = useState('');
  const [editKomoditas, setEditKomoditas] = useState('Teh');
  const [editLuasBaku, setEditLuasBaku] = useState('');
  const [editAfdeling, setEditAfdeling] = useState('');
  const [editStatusLahan, setEditStatusLahan] = useState('');
  const [editTargetTon, setEditTargetTon] = useState('');
  const [panelFeedback, setPanelFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Reset edit mode ketika user mengklik blok lain
  useEffect(() => {
    setIsEditing(false);
  }, [selectedBlokFeature?.featureId]);

  if (!isOpen && !isMobileOpen) {
    return (
      <div className="hidden lg:flex w-11 bg-(--map-chrome) border-l border-(--map-chrome-border) flex-col items-center py-3 select-none shrink-0 z-20">
        <button
          type="button"
          onClick={onToggle}
          className="min-w-10 min-h-10 flex items-center justify-center rounded-lg bg-(--map-chrome-elevated) border border-(--map-chrome-border) text-slate-400 hover:text-emerald-400 hover:border-emerald-500/40 transition-colors cursor-pointer nusa-focus"
          title="Buka Panel Ringkasan Kebun"
          aria-label="Buka Panel Ringkasan Kebun"
        >
          <span className="text-xs font-semibold text-emerald-400">Info</span>
        </button>
      </div>
    );
  }

  const luasUkurHa = stats?.total_luas_ha ?? 0;
  const luasBakuHa = stats?.total_luas_baku_ha;
  const totalBlok = stats?.total_fitur || stats?.total_blok || 0;
  const isSingleBoundary = Boolean(stats?.is_single_boundary);

  const ksGpaLuas = stats?.ks_gpa_luas_ha ?? 0;
  const ksGpaCount = stats?.ks_gpa_count ?? 0;
  const ktgLuas = stats?.ktg_luas_ha ?? 0;
  const ktgCount = stats?.ktg_count ?? 0;

  const ksGpaPct = luasUkurHa > 0 ? Math.round((ksGpaLuas / luasUkurHa) * 1000) / 10 : 0;
  const ktgPct = luasUkurHa > 0 ? Math.round((ktgLuas / luasUkurHa) * 1000) / 10 : 0;

  const selisihHa = stats?.selisih_luas_ha;
  const selisihPct = stats?.selisih_luas_pct;
  const auditStatus = stats?.audit_status;

  const cp = stats?.commodity_profile;
  const estPanenTon = stats?.estimasi_panen_ton ?? 0;
  const estOlahanTon = stats?.estimasi_olahan_ton;
  const afdBreakdown = stats?.afdeling_breakdown || [];

  const auditColor = useMemo(() => {
    if (selisihPct !== undefined && Math.abs(selisihPct) < 1) return '#94A3B8';
    if (auditStatus === 'sesuai') return '#10B981';
    if (auditStatus === 'lebih') return '#38BDF8';
    return '#F59E0B';
  }, [auditStatus, selisihPct]);
  const auditLabel = useMemo(() => {
    if (selisihPct !== undefined && Math.abs(selisihPct) < 1) return 'Selisih kecil: masih dalam batas wajar';
    if (auditStatus === 'sesuai') return 'Sesuai dokumen';
    if (auditStatus === 'lebih') return 'Luas fisik lebih besar';
    return 'Luas fisik lebih kecil';
  }, [auditStatus, selisihPct]);

  const [openSections, setOpenSections] = useState({
    ringkasan: true,
    kesehatan: true,
    luas: true,
    produksi: true,
    afdeling: false,
  });

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((s) => ({ ...s, [key]: !s[key] }));
  };

  const perluPantau =
    (riskSummary?.moderate ?? 0) + (riskSummary?.high ?? 0) + (riskSummary?.critical ?? 0);

  // Siapkan data detail blok jika ada blok yang sedang dipilih di peta (Opsi A)
  const renderSelectedBlokDetail = () => {
    if (!selectedBlokFeature) return null;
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

    // Header Kode Standar RPN di sebelah titik warna (ganti KODE_KEBUN_GAMBUNG menjadi RPN-PPTK-15-KBN48-AFD3-...)
    const kodeRpnHeader = String(
      props.Kode_Kebun ||
        props.kode_kebun ||
        props.KODE_KEBUN ||
        props.kode_blok ||
        props.KODE_BLOK ||
        layer?.nama_kebun ||
        'Blok Kebun'
    ).trim();

    const rawPerusahaan =
      props.perusahaan || props.Perusahaan || props.PERUSAHAAN || props.holding || layer?.perusahaan || '';
    const displayPerusahaan = formatPerusahaanForPopup(String(rawPerusahaan || ''), {
      namaKebun: layer?.nama_kebun,
      wilayah: layer?.wilayah,
      layerName: layer?.nama_layer,
      komoditas: layer?.komoditas,
    });

    // Susun baris atribut bersih: HAPUS redundansi (Kode_Kebun, Puslit, Lokasi) & kolom teknis (OID_, DBF, dll)
    const rows: Array<{ label: string; value: string; accent?: string }> = [];
    if (isValidVal(displayPerusahaan)) {
      rows.push({ label: 'Perusahaan', value: displayPerusahaan });
    }
    rows.push({ label: 'Komoditas', value: intel.commodity.label });
    if (isValidVal(intel.afdelingGroup)) {
      rows.push({ label: 'Afdeling', value: String(intel.afdelingGroup) });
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
    if (isValidVal(layer?.wilayah)) {
      rows.push({ label: 'Wilayah', value: String(layer?.wilayah) });
    }

    // Kolom Aktivitas Terakhir (hasil input dari Dashboard Catatan Harian Mandor)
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
        accent: rawVerif === 'ditolak' ? '#F87171' : '#10B981',
      });
      rows.push({
        label: 'Catatan Harian',
        value: rawCatatan || '-',
        accent: rawCatatan ? '#E2E8F0' : '#8B9BB4',
      });
      if (rawPetugas) {
        rows.push({
          label: 'Petugas Lapangan',
          value: rawPetugas,
        });
      }
    } else {
      rows.push({
        label: 'Aktivitas Terakhir',
        value: 'Belum ada catatan harian',
        accent: '#94A3B8',
      });
      rows.push({
        label: 'Catatan Harian',
        value: '-',
        accent: '#8B9BB4',
      });
    }

    const rawKendala = String(props.kendala_aktif || '').trim();
    if (rawKendala) {
      rows.push({ label: 'Kendala Lapangan', value: rawKendala, accent: '#F59E0B' });
    }

    // Pertahankan koordinat Lat & Long jika ada di data (sesuai arahan atasan)
    if (isValidVal(props.Lat ?? props.lat)) {
      rows.push({ label: 'Lat', value: String(props.Lat ?? props.lat) });
    }
    if (isValidVal(props.Long ?? props.long)) {
      rows.push({ label: 'Long', value: String(props.Long ?? props.long) });
    }

    const startEdit = () => {
      setEditNamaBlok(intel.blokName);
      setEditKomoditas(intel.commodity.label);
      setEditLuasBaku(intel.luasBakuHa !== null ? String(intel.luasBakuHa) : String(intel.luasUkurHa));
      setEditAfdeling(intel.afdelingGroup || '');
      setEditStatusLahan(intel.statusLahan || '');
      setEditTargetTon(intel.estimasiPanenTon > 0 ? String(intel.estimasiPanenTon) : '');
      setIsEditing(true);
    };

    const handleSaveInlineEdit = async (e: React.FormEvent) => {
      e.preventDefault();
      setSavingEdit(true);
      setPanelFeedback(null);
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
          setPanelFeedback({ type: 'error', text: j?.message || 'Gagal menyimpan perubahan blok.' });
          return;
        }
        setIsEditing(false);
        setPanelFeedback({ type: 'success', text: 'Perubahan data blok berhasil disimpan.' });
        onFeatureUpdated?.();
      } catch {
        setPanelFeedback({ type: 'error', text: 'Terjadi kesalahan koneksi saat menyimpan data.' });
      } finally {
        setSavingEdit(false);
      }
    };

    const handleDeleteBlock = async () => {
      if (!window.confirm(`Apakah Anda yakin ingin menghapus blok "${intel.blokName}"?`)) return;
      setPanelFeedback(null);
      try {
        const res = await fetch(`/api/gis/features?id=${featId}`, { method: 'DELETE' });
        if (res.ok) {
          onFeatureDeleted?.(featId, selectedBlokFeature.layerId);
          onClearSelectedBlok?.();
        } else {
          const j = await res.json().catch(() => null);
          setPanelFeedback({ type: 'error', text: j?.message || 'Gagal menghapus blok.' });
        }
      } catch {
        setPanelFeedback({ type: 'error', text: 'Terjadi kesalahan jaringan saat menghapus blok.' });
      }
    };

    const isProblemBlock = diag && (diag.tier === 'high' || diag.tier === 'critical');

    return (
      <div className="space-y-3 animate-in fade-in duration-150">
        {/* Header Kartu Detail Blok */}
        <div className="p-3 bg-(--map-chrome-elevated) border border-emerald-500/30 rounded-xl space-y-2.5 shadow-md">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: diag?.color || '#10B981' }}
                />
                <span
                  className="text-[10px] font-bold tracking-wide text-emerald-700 dark:text-emerald-400 font-mono truncate"
                  title={kodeRpnHeader}
                >
                  {kodeRpnHeader}
                </span>
              </div>
              <h3 className="text-sm font-extrabold text-(--map-text) leading-snug truncate" title={intel.blokName}>
                {intel.blokName}
              </h3>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {diag && (
                <span
                  className="px-2 py-0.5 rounded text-[9.5px] font-extrabold text-white"
                  style={{ backgroundColor: diag.color }}
                >
                  {diag.tierBadge}
                </span>
              )}
              {onClearSelectedBlok && (
                <button
                  type="button"
                  onClick={onClearSelectedBlok}
                  className="p-1 rounded-md bg-(--map-chrome) hover:bg-white/10 text-(--map-text-muted) hover:text-(--map-text) transition-colors cursor-pointer nusa-focus"
                  title="Tutup Detail Blok & Kembali ke Ringkasan Kebun"
                  aria-label="Tutup Detail Blok"
                >
                  <IconClose className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Luas & Estimasi Produksi Blok */}
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2 rounded-lg bg-(--map-canvas) border border-(--map-chrome-border)">
              <div className="text-[9px] font-bold text-(--map-text-muted) uppercase">Luas Ukur Peta</div>
              <div className="text-base font-black text-emerald-700 dark:text-emerald-400 font-mono mt-0.5">
                {intel.luasUkurHa > 0 ? `${intel.luasUkurHa.toFixed(2)} Ha` : '-'}
              </div>
            </div>
            {intel.luasBakuHa !== null && intel.luasBakuHa > 0 ? (
              <div className="p-2 rounded-lg bg-(--map-canvas) border border-(--map-chrome-border)">
                <div className="text-[9px] font-bold text-(--map-text-muted) uppercase">Luas Baku Dokumen</div>
                <div className="text-base font-black text-(--map-text) font-mono mt-0.5">
                  {intel.luasBakuHa.toFixed(2)} Ha
                </div>
              </div>
            ) : (
              <div className="p-2 rounded-lg bg-(--map-canvas) border border-(--map-chrome-border)">
                <div className="text-[9px] font-bold text-(--map-text-muted) uppercase">Est. {intel.commodity.yieldUnit}</div>
                <div className="text-base font-black text-emerald-700 dark:text-emerald-400 font-mono mt-0.5">
                  {intel.estimasiPanenTon.toLocaleString('id-ID', { maximumFractionDigits: 1 })} Ton
                </div>
              </div>
            )}
          </div>

          {intel.luasBakuHa !== null && intel.luasBakuHa > 0 && intel.estimasiPanenTon > 0 && (
            <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 grid grid-cols-2 gap-2">
              <div>
                <div className="text-[8.5px] font-bold text-emerald-300 uppercase">
                  Est. {intel.commodity.yieldUnit}
                </div>
                <div className="text-sm font-black text-emerald-400 font-mono">
                  {intel.estimasiPanenTon.toLocaleString('id-ID', { maximumFractionDigits: 1 })} Ton
                </div>
              </div>
              {intel.estimasiOlahanTon !== null && intel.commodity.processedUnit && (
                <div>
                  <div className="text-[8.5px] font-bold text-sky-300 uppercase">
                    {intel.commodity.processedLabel || 'Hasil Olahan'}
                  </div>
                  <div className="text-sm font-black text-emerald-400 font-mono">
                    {intel.estimasiOlahanTon.toLocaleString('id-ID', { maximumFractionDigits: 2 })} Ton
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Diagnosis Masalah Blok (Khusus Oranye High Risk & Merah Pekat Critical) */}
          {isProblemBlock && diag && (
            <div
              className="p-2.5 rounded-lg space-y-2"
              style={{
                backgroundColor: diag.tier === 'critical' ? '#450a0a80' : '#43140780',
                border: `1px solid ${diag.color}`,
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-extrabold text-white uppercase">
                  ⚠️ Masalah Blok ({diag.tier === 'critical' ? 'Kritis' : 'Rawan'})
                </span>
                <span
                  className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold text-(--map-text)"
                  style={{ backgroundColor: diag.color }}
                >
                  {diag.perubahanProduksiPct}% vs Target
                </span>
              </div>
              <ul className="space-y-1 text-[10.5px] text-[#F1F5F9] list-disc pl-3.5 leading-snug">
                {diag.problemBullets.slice(0, 3).map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
              <div className="pt-1.5 border-t border-white/10 space-y-1">
                <div className="text-[9.5px] font-bold text-emerald-300">Rekomendasi Prioritas:</div>
                {diag.recommendations.slice(0, 2).map((rec, i) => (
                  <div key={i} className="text-[10px] text-emerald-100 leading-snug">
                    ✓ {rec}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Progres Pemulihan Bertahap (Kritis -> Rawan -> Waspada -> Aman) */}
          {diag?.recoveryProgress && diag.recoveryProgress.totalRequired > 0 && (
            <div className="p-2.5 rounded-lg bg-white border border-sky-200 space-y-2 shadow-xs">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] font-extrabold text-sky-700 uppercase">
                  Tahap Pemulihan ({diag.recoveryProgress.solvedCount}/{diag.recoveryProgress.totalRequired})
                </span>
                {diag.recoveryProgress.nextTier && (
                  <span
                    className="px-1.5 py-0.5 rounded text-[9px] font-bold text-white"
                    style={{ backgroundColor: RISK_TIER_META[diag.recoveryProgress.nextTier].color }}
                  >
                    Target: {RISK_TIER_META[diag.recoveryProgress.nextTier].shortLabel}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                {diag.recoveryProgress.checklist.map((item) => (
                  <div
                    key={item.key}
                    className={`p-1.5 rounded-md border text-[10px] leading-snug ${
                      item.solved
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-slate-50 border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="font-bold flex items-center gap-1.5">
                      <span>{item.solved ? '✓' : '○'}</span>
                      <span className={item.solved ? 'line-through opacity-80' : ''}>{item.label}</span>
                    </div>
                    <div className="text-[9.5px] text-slate-500 pl-4 mt-0.5">
                      {item.solved
                        ? `Teratasi: ${item.solvedByActivity || 'Terverifikasi'}`
                        : `Tindakan wajib: ${item.requiredAction}`}
                    </div>
                  </div>
                ))}
              </div>

              {diag.recoveryProgress.lastPromotionNote && (
                <div className="text-[9.5px] text-sky-800 bg-sky-50 border border-sky-200 rounded px-2 py-1 leading-snug">
                  {diag.recoveryProgress.lastPromotionNote}
                </div>
              )}
              <div className="text-[9px] text-slate-500 leading-snug">
                Status warna naik 1 tingkat setelah seluruh tindakan di atas dicatat &amp; diverifikasi Asisten/Kepala Kebun.
              </div>
            </div>
          )}

          {/* Tabel Atribut Bersih atau Mode Inline Edit */}
          {!isEditing ? (
            <div className="rounded-lg border border-(--map-chrome-border) overflow-hidden">
              <table className="w-full text-left border-collapse text-[11px]">
                <tbody className="divide-y divide-border-subtle">
                  {rows.map((r, idx) => (
                    <tr key={r.label} className={idx % 2 === 0 ? 'bg-(--map-chrome)' : 'bg-(--map-chrome-elevated)'}>
                      <td className="py-1.5 px-2.5 text-(--map-text-muted) font-semibold w-[42%] align-top">
                        {r.label}
                      </td>
                      <td
                        className="py-1.5 px-2.5 font-bold align-top wrap-break-word"
                        style={{ color: r.accent || '#0f172a' }}
                      >
                        {r.value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <form onSubmit={handleSaveInlineEdit} className="space-y-2 p-2.5 rounded-lg bg-(--map-canvas) border border-emerald-500/40/40 text-xs">
              <div className="flex items-center justify-between text-[10px] font-bold text-emerald-400">
                <span>Edit Informasi Blok</span>
                <span className="text-(--map-text-muted) font-normal">Luas Peta Terkunci</span>
              </div>
              <div>
                <label className="block text-[10px] text-(--map-text-muted) mb-0.5">Nama Blok / Petak</label>
                <input
                  type="text"
                  value={editNamaBlok}
                  onChange={(e) => setEditNamaBlok(e.target.value)}
                  className="w-full px-2 py-1 rounded bg-(--map-chrome-elevated) border border-(--map-chrome-border) text-xs text-(--map-text)"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-(--map-text-muted) mb-0.5">Komoditas</label>
                  <select
                    value={editKomoditas}
                    onChange={(e) => setEditKomoditas(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-(--map-chrome-elevated) border border-(--map-chrome-border) text-xs text-(--map-text)"
                  >
                    {['Teh', 'Tebu', 'Kelapa Sawit', 'Karet', 'Kina', 'Kopi', 'Kakao'].map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-(--map-text-muted) mb-0.5">Luas Baku (Ha)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editLuasBaku}
                    onChange={(e) => setEditLuasBaku(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-(--map-chrome-elevated) border border-(--map-chrome-border) text-xs text-(--map-text) font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-(--map-text-muted) mb-0.5">Afdeling</label>
                  <input
                    type="text"
                    value={editAfdeling}
                    onChange={(e) => setEditAfdeling(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-(--map-chrome-elevated) border border-(--map-chrome-border) text-xs text-(--map-text)"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-(--map-text-muted) mb-0.5">Status Lahan</label>
                  <input
                    type="text"
                    value={editStatusLahan}
                    onChange={(e) => setEditStatusLahan(e.target.value)}
                    className="w-full px-2 py-1 rounded bg-(--map-chrome-elevated) border border-(--map-chrome-border) text-xs text-(--map-text)"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] text-(--map-text-muted) mb-0.5">Target Produksi (Ton)</label>
                <input
                  type="number"
                  step="0.1"
                  value={editTargetTon}
                  onChange={(e) => setEditTargetTon(e.target.value)}
                  className="w-full px-2 py-1 rounded bg-(--map-chrome-elevated) border border-(--map-chrome-border) text-xs text-emerald-400 font-mono font-bold"
                />
              </div>
              <div className="flex items-center justify-end gap-1.5 pt-1.5">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-2.5 py-1 rounded bg-(--map-chrome-elevated) border border-(--map-chrome-border) text-[10px] text-(--map-text-muted) hover:text-(--map-text) cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? 'Menyimpan...' : 'Simpan'}
                </button>
              </div>
            </form>
          )}

          {/* Action Bar: Edit Info + (GeoJSON, KML & Hapus KHUSUS ADMIN) */}
          <div className="pt-2 border-t border-(--map-chrome-border) flex flex-wrap items-center justify-between gap-1.5">
            {canEdit && !isEditing && (
              <button
                type="button"
                onClick={startEdit}
                className="px-2.5 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-400 text-[10.5px] font-bold cursor-pointer"
              >
                ✎ Edit Info
              </button>
            )}

            <div className="flex items-center gap-1.5 ml-auto">
              {/* Tombol GeoJSON & KML khusus untuk ADMIN saja */}
              {isAdmin && (
                <>
                  <a
                    href={`/api/gis/export?feature_id=${featId}&format=geojson`}
                    target="_blank"
                    download={`${intel.blokName}.geojson`}
                    className="px-2 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold transition-colors"
                  >
                    GeoJSON
                  </a>
                  <a
                    href={`/api/gis/export?feature_id=${featId}&format=kml`}
                    target="_blank"
                    download={`${intel.blokName}.kml`}
                    className="px-2 py-1 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-[10px] font-bold transition-colors"
                  >
                    KML
                  </a>
                </>
              )}
              {canDelete && (
                <button
                  type="button"
                  onClick={handleDeleteBlock}
                  className="px-2 py-1 rounded-md bg-rose-950 hover:bg-rose-900 border border-rose-800 text-rose-300 text-[10px] font-bold cursor-pointer"
                >
                  Hapus
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-1190 bg-black/60 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {!isOpen && (
        <div className="hidden lg:flex w-10 bg-(--map-chrome) border-l border-(--map-chrome-border) flex-col items-center py-3 select-none shrink-0 z-20">
          <button
            type="button"
            onClick={onToggle}
            className="p-2 rounded-lg bg-(--map-chrome-elevated) border border-(--map-chrome-border) hover:border-emerald-500/40 text-(--map-text-muted) hover:text-emerald-400 transition-colors shadow-md cursor-pointer"
            title="Buka Panel Ringkasan Kebun"
            aria-label="Buka Panel Ringkasan Kebun"
          >
            <span className="text-[10px] font-bold text-emerald-400">Info</span>
          </button>
        </div>
      )}

      <aside
        className={`${
          isMobileOpen
            ? 'fixed inset-y-0 right-0 z-1200 flex w-[88vw] max-w-87.5 shadow-2xl'
            : 'hidden'
        } ${
          isOpen ? 'lg:static lg:z-20 lg:flex lg:w-72 xl:w-80 lg:shadow-none' : 'lg:hidden'
        } nusa-map-chrome border-l border-(--map-chrome-border) flex-col select-none shrink-0 h-full overflow-hidden text-(--map-text) bg-(--map-chrome)`}
      >
        <div className="min-h-12 px-4 py-2.5 border-b border-(--map-chrome-border) flex items-center justify-between shrink-0 bg-(--map-chrome)">
          <div>
            <div className="text-sm font-semibold text-(--map-text)">
              {selectedBlokFeature ? 'Detail blok' : `${periodMonth} ${periodYear}`}
            </div>
            <div className="text-xs text-slate-400">
              {selectedBlokFeature
                ? 'Tutup untuk kembali ke ringkasan'
                : 'Ringkasan kebun & produksi'}
            </div>
          </div>

          <button
            type="button"
            onClick={onToggle}
            className="hidden lg:inline-flex p-1 rounded text-(--map-text-muted) hover:text-(--map-text) hover:bg-(--map-chrome-elevated) transition-colors cursor-pointer"
            title="Sembunyikan Panel Informasi"
            aria-label="Sembunyikan Panel Informasi"
          >
            <IconChevronRight className="w-3.5 h-3.5" />
          </button>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden min-w-10 min-h-10 flex items-center justify-center rounded-lg text-(--map-text-muted) hover:text-(--map-text) hover:bg-(--map-chrome-elevated) transition-colors cursor-pointer"
              title="Tutup Panel Informasi"
              aria-label="Tutup Panel Informasi"
            >
              <IconClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* 2. Body Panel */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar text-sm">
          {panelFeedback && (
            <div
              role="alert"
              className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 animate-in fade-in duration-150 ${
                panelFeedback.type === 'error'
                  ? 'bg-rose-950/80 border-rose-500/40 text-rose-100'
                  : 'bg-emerald-950/80 border-emerald-500/40 text-emerald-100'
              }`}
            >
              <span>{panelFeedback.text}</span>
              <button
                type="button"
                onClick={() => setPanelFeedback(null)}
                className="text-white/70 hover:text-white cursor-pointer p-0.5"
                aria-label="Tutup pesan"
              >
                ✕
              </button>
            </div>
          )}
          {/* OPSI A: Jika ada blok diklik di peta, tampilkan Detail Blok Lengkap di sini (tidak menutupi peta!) */}
          {selectedBlokFeature ? (
            <>
              {renderSelectedBlokDetail()}

              {/* Root Cause Analysis (5 Faktor %) untuk blok terpilih */}
              {activeDiagnosis && (
                <div className="p-3 bg-(--map-chrome-elevated) border border-(--map-chrome-border) rounded-xl space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    Analisis Faktor Penyebab (RCA)
                  </div>
                  <div className="space-y-1.5">
                    {activeDiagnosis.rcaFactors.map((f) => (
                      <div key={f.key} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-slate-600 truncate pr-2">{f.label}</span>
                          <span className="font-mono font-bold text-(--map-text) shrink-0">{f.percentage}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-(--map-canvas) rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${f.percentage}%`, backgroundColor: f.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  {onOpenAnalisa ? (
                    <button
                      type="button"
                      onClick={onOpenAnalisa}
                      className="block w-full text-center py-1.5 mt-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[10px] font-bold transition-colors cursor-pointer"
                    >
                      Lihat Analisis &amp; Tren →
                    </button>
                  ) : (
                    <Link
                      href="/dashboard"
                      className="block w-full text-center py-1.5 mt-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[10px] font-bold transition-colors"
                    >
                      Lihat Analisis &amp; Tren di Dashboard →
                    </Link>
                  )}
                </div>
              )}
            </>
          ) : (
            /* Ringkasan Umum Kebun (Saat belum ada blok yang diklik) */
            <>
              {/* CARD A: Ringkasan Wilayah & Komoditas */}
              <section className="rounded-xl border border-(--map-chrome-border) bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('ringkasan')}
                  className="w-full flex items-center justify-between px-4 py-3 text-left cursor-pointer hover:bg-slate-50 min-h-11"
                  aria-expanded={openSections.ringkasan}
                >
                  <span className="text-sm font-semibold text-(--map-text)">Ringkasan unit kebun</span>
                  <span className="text-xs text-slate-400">{openSections.ringkasan ? '−' : '+'}</span>
                </button>
                {openSections.ringkasan && (
                  <div className="px-4 pb-4 space-y-3 border-t border-(--map-chrome-border)">
                    <div className="grid grid-cols-2 gap-3 pt-3">
                      <div>
                        <p className="text-xs text-slate-400">Kebun</p>
                        <p className="text-lg font-semibold text-(--map-text) tabular-nums mt-0.5 truncate">
                          {activeKebunName || stats?.total_kebun || '-'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">Total blok</p>
                        <p className="text-lg font-semibold text-(--map-text) tabular-nums mt-0.5">
                          {totalBlok} <span className="text-xs font-normal text-slate-400">petak</span>
                        </p>
                      </div>
                    </div>
                    <div className="space-y-2 text-sm">
                      {activeBlokName && (
                        <p className="flex justify-between gap-2">
                          <span className="text-slate-400">Blok aktif</span>
                          <span className="font-medium text-emerald-400 truncate">{activeBlokName}</span>
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* Distribusi Risiko Blok */}
              {riskSummary &&
                riskSummary.normal + riskSummary.moderate + riskSummary.high + riskSummary.critical > 0 && (
                  <section className="rounded-xl border border-(--map-chrome-border) bg-white overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleSection('kesehatan')}
                      className="w-full flex items-center justify-between px-4 py-3 min-h-11 hover:bg-slate-50 cursor-pointer"
                      aria-expanded={openSections.kesehatan}
                    >
                      <span className="text-sm font-semibold">Status kesehatan blok</span>
                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                          riskSummary.high + riskSummary.critical > 0
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : perluPantau > 0
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {riskSummary.high + riskSummary.critical > 0
                          ? `${riskSummary.high + riskSummary.critical} Rawan & Kritis`
                          : perluPantau > 0
                          ? `${perluPantau} Waspada`
                          : 'Semua Aman'}
                      </span>
                    </button>
                    {openSections.kesehatan && (
                      <div className="px-4 pb-4 grid grid-cols-2 gap-2 border-t border-(--map-chrome-border) pt-3">
                        {(['normal', 'moderate', 'high', 'critical'] as RiskTier[]).map((t) => {
                          const m = RISK_TIER_META[t];
                          return (
                            <div
                              key={t}
                              className="px-3 py-2 rounded-lg bg-slate-50 border border-(--map-chrome-border) flex items-center justify-between gap-2"
                            >
                              <span className="flex items-center gap-2 text-sm text-slate-700">
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: m.color }}
                                  aria-hidden
                                />
                                {m.shortLabel}
                              </span>
                              <span className="text-sm font-semibold tabular-nums text-(--map-text)">
                                {riskSummary[t] || 0}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                )}

              {/* CARD B: Rekapitulasi Luas Lahan */}
              <section className="rounded-xl border border-(--map-chrome-border) bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleSection('luas')}
                  className="w-full px-4 py-3 text-left min-h-11 hover:bg-slate-50 cursor-pointer flex justify-between items-center"
                  aria-expanded={openSections.luas}
                >
                  <span className="text-sm font-semibold">
                    {isSingleBoundary ? 'Luas konsesi kebun' : 'Luas wilayah kelola'}
                  </span>
                  <span className="text-xs text-slate-400">{openSections.luas ? '−' : '+'}</span>
                </button>
                {openSections.luas && (
                <div className="px-4 pb-4 space-y-3 border-t border-(--map-chrome-border) pt-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-slate-400">Luas ukur peta</p>
                    <p className="text-2xl font-semibold text-(--map-text) tabular-nums leading-none mt-1">
                      {fmt(luasUkurHa)}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">hektar</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-400">
                      {luasBakuHa ? 'Luas baku' : isSingleBoundary ? 'Areal efektif' : 'Jumlah blok'}
                    </p>
                    <p className="text-2xl font-semibold text-(--map-text) tabular-nums leading-none mt-1">
                      {luasBakuHa
                        ? fmt(luasBakuHa)
                        : isSingleBoundary
                        ? fmt(stats?.potensi_tanam_efektif_ha)
                        : totalBlok}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {luasBakuHa ? 'dari dokumen' : isSingleBoundary ? 'potensi tanam' : 'petak terdata'}
                    </p>
                  </div>
                </div>

                {selisihHa !== undefined && selisihPct !== undefined && (
                  <div
                    className="p-3 rounded-lg border flex items-center justify-between gap-3 text-sm"
                    style={{
                      background: `${auditColor}14`,
                      borderColor: `${auditColor}50`,
                    }}
                  >
                    <div>
                      <p className="text-slate-700 font-medium">Selisih luas</p>
                      <p className="text-xs mt-0.5" style={{ color: auditColor }}>
                        {auditLabel}
                      </p>
                    </div>
                    <div className="text-right tabular-nums font-semibold" style={{ color: auditColor }}>
                      <p>
                        {selisihHa >= 0 ? '+' : ''}
                        {fmt(selisihHa)} ha
                      </p>
                      <p className="text-xs font-medium">
                        ({selisihPct >= 0 ? '+' : ''}
                        {fmt(selisihPct, 1)}%)
                      </p>
                    </div>
                  </div>
                )}
                </div>
                )}
              </section>

              {/* CARD C: Estimasi Produksi & Panen */}
              {estPanenTon > 0 && cp && (
                <div className="p-3 bg-linear-to-br from-emerald-50 to-white border border-emerald-200 rounded-xl space-y-2 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-status-success" />
                      <span>Estimasi Produksi</span>
                    </span>
                    <span className="text-[9.5px] font-mono text-status-success bg-status-success/15 px-1.5 py-0.5 rounded border border-emerald-200">
                      {cp.yieldPerHa} Ton/Ha
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-status-success/20">
                    <div>
                      <div className="text-[11px] text-[#94A3B8] font-medium">Est. Hasil Panen</div>
                      <div className="text-lg font-black text-status-success font-stat leading-tight mt-0.5">
                        {fmt(estPanenTon, 1)}
                      </div>
                      <div className="text-[10px] text-emerald-700">{cp.yieldUnit}</div>
                    </div>
                    {estOlahanTon !== null && estOlahanTon !== undefined && cp.processedUnit && (
                      <div>
                        <div className="text-[11px] text-[#94A3B8] font-medium">
                          {cp.processedLabel || 'Hasil Olahan'}
                        </div>
                        <div className="text-lg font-black text-emerald-400 font-stat leading-tight mt-0.5">
                          {fmt(estOlahanTon, 2)}
                        </div>
                        <div className="text-[10px] text-sky-700">{cp.processedUnit}</div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* CARD D: Rekapitulasi Afdeling */}
              {afdBreakdown.length > 0 && !isSingleBoundary && (
                <div className="p-3 bg-(--map-chrome-elevated) border border-(--map-chrome-border) rounded-xl space-y-2 shadow-xs">
                  <div className="flex items-center justify-between text-xs font-bold text-(--map-text)">
                    <span>Pembagian Afdeling</span>
                    <span className="text-[9.5px] font-mono text-emerald-700 font-semibold">{afdBreakdown.length} Grup</span>
                  </div>

                  <div className="h-2 w-full bg-(--map-canvas) rounded-full overflow-hidden flex border border-(--map-chrome-border)">
                    {afdBreakdown.map((a) => (
                      <div
                        key={a.name}
                        style={{
                          width: `${luasUkurHa > 0 ? (a.luas_ukur_ha / luasUkurHa) * 100 : 0}%`,
                          background: a.color,
                        }}
                      />
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-0.5 text-[10.5px]">
                    {afdBreakdown.map((a) => (
                      <div key={a.name} className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1.5 text-slate-700 min-w-0">
                          <span className="w-2 h-2 rounded-xs shrink-0" style={{ background: a.color }} />
                          <span className="truncate font-medium">{a.name}</span>
                          <span className="text-[9.5px] text-[#64748B] shrink-0">({a.count})</span>
                        </span>
                        <span className="font-mono font-bold text-(--map-text) tabular-nums shrink-0">
                          {fmt(a.luas_ukur_ha)} Ha
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* CARD E: Status Pengelolaan Areal */}
              {(ksGpaCount > 0 || ktgCount > 0) && (
                <div className="p-3 bg-(--map-chrome-elevated) border border-(--map-chrome-border) rounded-xl space-y-2 shadow-xs">
                  <div className="text-xs font-bold text-(--map-text)">Status Pengelolaan Areal</div>
                  <div className="h-2 w-full bg-(--map-canvas) rounded-full overflow-hidden flex border border-(--map-chrome-border)">
                    <div style={{ width: `${ksGpaPct}%` }} className="bg-sky-400 h-full" />
                    <div style={{ width: `${ktgPct}%` }} className="bg-status-success h-full" />
                  </div>
                  <div className="space-y-1.5 pt-0.5 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-(--map-text-muted)">
                        <span className="w-2 h-2 rounded-xs bg-sky-400" />
                        <span>KS GPA 2023 ({ksGpaCount} blok)</span>
                      </span>
                      <span className="font-mono font-bold text-(--map-text)">
                        {fmt(ksGpaLuas)} Ha ({ksGpaPct}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-(--map-text-muted)">
                        <span className="w-2 h-2 rounded-xs bg-status-success" />
                        <span>KTG ({ktgCount} blok)</span>
                      </span>
                      <span className="font-mono font-bold text-(--map-text)">
                        {fmt(ktgLuas)} Ha ({ktgPct}%)
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </aside>
    </>
  );
}
