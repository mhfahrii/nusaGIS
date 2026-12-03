'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import { IconClose } from '../GisIcons';
import type { MapBlokFeature } from './MonitoringMap';
import { extractFeatureIntel } from '@/lib/gis/attributeExtractor';
import { formatPerusahaanForPopup } from '@/lib/gis/rpnEntities';
import { RISK_TIER_META, type BlockRiskDiagnosis, type ThreeTierStatus } from '@/lib/gis/rcaEngine';
import { resolveBlockDisease } from '@/lib/gis/diseaseCatalog';

interface MasterDiagnosaItem {
  id: number;
  kategori: 'produktivitas' | 'kesehatan';
  kode_diagnosa: string;
  judul_masalah: string;
  indikasi_masalah: string;
  rekomendasi_prioritas: string;
  tindakan_action_pemulihan: string;
  komoditas: string;
}

interface StoredDiagnosaItem {
  id: number;
  fitur_id: number;
  kategori: 'produktivitas' | 'kesehatan';
  status_risiko: ThreeTierStatus;
  sumber_diagnosa: string;
  indikasi_masalah: string;
  rekomendasi: string;
  action_pemulihan: string;
  dibuat_oleh_nama: string | null;
  dibuat_pada: string;
  kode_diagnosa?: string | null;
  judul_masalah?: string | null;
}

interface BlockDetailPopupProps {
  selectedBlokFeature: MapBlokFeature;
  activeDiagnosis?: BlockRiskDiagnosis | null;
  defaultTab?: 'info' | 'produktivitas' | 'kesehatan';
  kodeKebunMap?: Record<number, string>;
  onClose: () => void;
  onFeatureUpdated?: () => void;
  onFeatureDeleted?: (featureId: number, layerId: number) => void;
  isAdmin?: boolean;
  canAddDiagnosis?: boolean;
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
 * Pop-up Detail Blok bergaya ArcGIS dengan 3 Tab Wajib (Informasi, Produktivitas, Kesehatan)
 * untuk SEMUA blok (Aman, Rawan, Kritis), lengkap dengan transparansi sumber diagnosa
 * dan form "+ Tambah Diagnosa" berbasis Master Data (Admin & Kepala Kebun).
 */
export function BlockDetailPopup({
  selectedBlokFeature,
  activeDiagnosis,
  defaultTab = 'produktivitas',
  kodeKebunMap,
  onClose,
  onFeatureUpdated,
  onFeatureDeleted,
  isAdmin = false,
  canAddDiagnosis = false,
  canEdit = false,
  canDelete = false,
}: BlockDetailPopupProps) {
  const [activeTab, setActiveTab] = useState<'info' | 'produktivitas' | 'kesehatan'>(defaultTab);
  const [isEditing, setIsEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editNamaBlok, setEditNamaBlok] = useState('');
  const [editKomoditas, setEditKomoditas] = useState('Teh');
  const [editLuasBaku, setEditLuasBaku] = useState('');
  const [editAfdeling, setEditAfdeling] = useState('');
  const [editStatusLahan, setEditStatusLahan] = useState('');
  const [editTargetTon, setEditTargetTon] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // State Master Data & Riwayat Diagnosa Blok (dari PostgreSQL)
  const [masterList, setMasterList] = useState<MasterDiagnosaItem[]>([]);
  const [storedDiagnoses, setStoredDiagnoses] = useState<StoredDiagnosaItem[]>([]);
  const [showAddDiagForm, setShowAddDiagForm] = useState(false);
  const [savingDiag, setSavingDiag] = useState(false);
  const [diagKategori, setDiagKategori] = useState<'produktivitas' | 'kesehatan'>('produktivitas');
  const [diagStatus, setDiagStatus] = useState<ThreeTierStatus>('high');
  const [diagMasterId, setDiagMasterId] = useState<string>('');
  const [diagIndikasi, setDiagIndikasi] = useState('');
  const [diagRekomendasi, setDiagRekomendasi] = useState('');
  const [diagAction, setDiagAction] = useState('');
  const [diagSaveMaster, setDiagSaveMaster] = useState(false);

  const featId = selectedBlokFeature.featureId;

  const loadDiagnosaData = useCallback(async () => {
    try {
      const [mRes, dRes] = await Promise.all([
        fetch('/api/diagnosa/master', { cache: 'no-store' }),
        fetch(`/api/diagnosa/blok?fitur_id=${featId}`, { cache: 'no-store' }),
      ]);
      if (mRes.ok) {
        const mj = await mRes.json();
        setMasterList(mj.data || []);
      }
      if (dRes.ok) {
        const dj = await dRes.json();
        setStoredDiagnoses(dj.data || []);
      }
    } catch {
      // Abaikan kegagalan jaringan sementara
    }
  }, [featId]);

  // BlockDetailPopup di-mount dengan key={`${featId}-${activeMapLayer}`}, jadi state otomatis reset saat blok/layer berubah
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [mRes, dRes] = await Promise.all([
          fetch('/api/diagnosa/master', { cache: 'no-store' }),
          fetch(`/api/diagnosa/blok?fitur_id=${featId}`, { cache: 'no-store' }),
        ]);
        if (cancelled) return;
        if (mRes.ok) {
          const mj = await mRes.json();
          if (!cancelled) setMasterList(mj.data || []);
        }
        if (dRes.ok) {
          const dj = await dRes.json();
          if (!cancelled) setStoredDiagnoses(dj.data || []);
        }
      } catch {
        // Abaikan kegagalan jaringan sementara
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [featId]);

  const props = (selectedBlokFeature.properties || {}) as Record<string, unknown>;
  const layer = selectedBlokFeature.layer;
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
  if (isValidVal(displayPerusahaan)) rows.push({ label: 'Perusahaan / Puslit', value: displayPerusahaan });
  if (isValidVal(layer?.nama_kebun)) rows.push({ label: 'Unit Kebun', value: String(layer?.nama_kebun) });
  rows.push({ label: 'Komoditas', value: intel.commodity.label });
  if (isValidVal(intel.afdelingGroup)) rows.push({ label: 'Afdeling', value: String(intel.afdelingGroup) });
  if (isValidVal(layer?.wilayah)) rows.push({ label: 'Lokasi / Wilayah', value: String(layer?.wilayah) });
  if (isValidVal(intel.statusLahan)) rows.push({ label: 'Status Lahan', value: intel.statusLahan });
  if (isValidVal(intel.varietas)) rows.push({ label: 'Varietas', value: intel.varietas });
  if (isValidVal(intel.mtFormatted)) rows.push({ label: 'Masa Tanam', value: intel.mtFormatted });

  const rawAkt = String(props.aktivitas_terakhir || '').trim();
  const rawTgl = String(props.tanggal_aktivitas_terakhir || '').trim();
  const rawCatatan = String(props.catatan_terakhir || '').trim();
  if (rawAkt) {
    rows.push({
      label: 'Aktivitas Terakhir',
      value: `${rawAkt}${rawTgl ? ` (${rawTgl})` : ''}`,
      accent: '#34D399',
    });
    rows.push({ label: 'Catatan Harian', value: rawCatatan || '-', accent: rawCatatan ? '#F1F5F9' : '#94A3B8' });
  } else {
    rows.push({ label: 'Aktivitas Terakhir', value: 'Belum ada catatan harian', accent: '#94A3B8' });
  }

  const rawKendala = String(props.kendala_aktif || '').trim();
  if (rawKendala) rows.push({ label: 'Kendala Lapangan', value: rawKendala, accent: '#FBBF24' });
  if (isValidVal(props.Lat ?? props.lat)) rows.push({ label: 'Latitude', value: String(props.Lat ?? props.lat) });
  if (isValidVal(props.Long ?? props.long)) rows.push({ label: 'Longitude', value: String(props.Long ?? props.long) });

  const openAddDiagnosis = (kat: 'produktivitas' | 'kesehatan') => {
    setDiagKategori(kat);
    setDiagStatus('high');
    setDiagMasterId('');
    setDiagIndikasi('');
    setDiagRekomendasi('');
    setDiagAction('');
    setDiagSaveMaster(false);
    setShowAddDiagForm(true);
  };

  const handleSelectMasterTemplate = (val: string) => {
    setDiagMasterId(val);
    const tpl = masterList.find((m) => String(m.id) === val);
    if (tpl) {
      setDiagIndikasi(tpl.indikasi_masalah);
      setDiagRekomendasi(tpl.rekomendasi_prioritas);
      setDiagAction(tpl.tindakan_action_pemulihan);
    }
  };

  const handleSaveDiagnosis = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingDiag(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/diagnosa/blok', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fitur_id: featId,
          layer_id: selectedBlokFeature.layerId,
          kebun_id: layer?.kebun_id || null,
          kategori: diagKategori,
          status_risiko: diagStatus,
          master_diagnosa_id: diagMasterId ? Number(diagMasterId) : null,
          indikasi_masalah: diagIndikasi,
          rekomendasi: diagRekomendasi,
          action_pemulihan: diagAction,
          save_to_master: diagSaveMaster && !diagMasterId,
          komoditas: intel.commodity.label,
        }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({ type: 'error', text: j?.message || 'Gagal menyimpan diagnosa.' });
        return;
      }
      setShowAddDiagForm(false);
      setFeedback({ type: 'success', text: 'Diagnosa blok berhasil disimpan & tercatat ke database.' });
      await loadDiagnosaData();
    } catch {
      setFeedback({ type: 'error', text: 'Terjadi kesalahan jaringan saat menyimpan diagnosa.' });
    } finally {
      setSavingDiag(false);
    }
  };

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

  const prodDiag = diag?.productivityDiagnosis;
  const healthDiag = diag?.healthDiagnosis;
  const storedProd = storedDiagnoses.filter((d) => d.kategori === 'produktivitas');
  const storedHealth = storedDiagnoses.filter((d) => d.kategori === 'kesehatan');

  const renderCategoryDiagnosisTab = (kat: 'produktivitas' | 'kesehatan') => {
    const catDiag = kat === 'produktivitas' ? prodDiag : healthDiag;
    const historyList = kat === 'produktivitas' ? storedProd : storedHealth;
    const actionLabel = kat === 'produktivitas' ? 'Action Plan Produktivitas' : 'Tahap Pemulihan Kesehatan';

    const resolvedDisease =
      kat === 'kesehatan' && diag && healthDiag
        ? resolveBlockDisease({
            featId: selectedBlokFeature.featureId,
            blokName: selectedBlokFeature.name,
            healthTier: healthDiag.tier,
            ndvi: diag.ndvi,
            soilMoisture: diag.soilMoisture,
            komoditasHint: intel.commodity.label,
            perusahaanHint: displayPerusahaan,
            namaKebunHint: layer?.nama_kebun,
          })
        : null;

    return (
      <div className="space-y-3">
        {/* Kartu Penyakit Komoditas + Cara Pencegahan & Penyembuhan (Khusus Tab Kesehatan) */}
        {kat === 'kesehatan' && resolvedDisease && (
          <div className="p-3.5 rounded-xl bg-[#141024] border border-rose-500/40 space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-bold">
                    {resolvedDisease.disease.komoditasLabel} · {resolvedDisease.disease.lembaga}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                    {resolvedDisease.source === 'laporan_lapangan' ? 'Laporan Lapangan' : 'Indikasi Prediktif'}
                  </span>
                </div>
                <div className="text-sm font-extrabold text-rose-300 mt-1">
                  {resolvedDisease.disease.nama}
                </div>
                <div className="text-[11px] text-amber-200/90 italic">
                  Patogen: {resolvedDisease.disease.patogen}
                </div>
              </div>
            </div>

            <div className="text-[11.5px] text-slate-200 leading-relaxed">
              <strong className="text-white">Gejala:</strong> {resolvedDisease.disease.gejalaKunci}
            </div>

            <div className="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-500/30 space-y-1">
              <div className="font-bold text-emerald-300 text-[11px]">Cara Pencegahan (Preventif):</div>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-200 leading-snug">
                {resolvedDisease.disease.pencegahan.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </div>

            <div className="p-2.5 rounded-lg bg-amber-950/30 border border-amber-500/30 space-y-1">
              <div className="font-bold text-amber-300 text-[11px]">Cara Penyembuhan &amp; Pengendalian:</div>
              <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-200 leading-snug">
                {resolvedDisease.disease.penyembuhan.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {/* Status Utama + Sumber Diagnosa Transparan */}
        {catDiag && (
          <div className="p-3.5 rounded-xl bg-[#111C31] border border-[#223454] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                Status {kat === 'produktivitas' ? 'Produktivitas' : 'Kesehatan Tanaman'}
              </span>
              <span
                className="px-2.5 py-0.5 rounded-full text-xs font-extrabold text-white"
                style={{ backgroundColor: catDiag.color }}
              >
                {catDiag.tierBadge}
              </span>
            </div>

            <p className="text-[13px] text-slate-100 leading-relaxed font-medium">{catDiag.summary}</p>

            {/* Badge Sumber Diagnosa */}
            <div className="px-2.5 py-1.5 rounded-lg bg-[#0A1120] border border-[#1E2E4A] text-[11px] text-sky-300 leading-snug">
              <strong className="text-slate-300">Sumber Diagnosa: </strong>
              {catDiag.sourceLabel}
            </div>

            {/* Indikasi Masalah / Kondisi */}
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="text-xs font-bold text-amber-300">Indikasi &amp; Analisis:</div>
              <ul className="space-y-1 text-xs text-slate-200 list-disc pl-4 leading-relaxed">
                {catDiag.indications.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            {/* Rekomendasi Prioritas */}
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="text-xs font-bold text-emerald-300">Rekomendasi Prioritas:</div>
              {catDiag.recommendations.map((rec, i) => (
                <div key={i} className="text-xs text-emerald-100 leading-relaxed">
                  ✓ {rec}
                </div>
              ))}
            </div>

            {/* Action Plan / Tahap Pemulihan */}
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <div className="text-xs font-bold text-[#00D2FF]">{actionLabel}:</div>
              <div className="space-y-1.5">
                {catDiag.actions.map((act, i) => (
                  <div
                    key={i}
                    className="px-2.5 py-1.5 rounded-lg bg-sky-500/10 border border-sky-400/25 text-xs text-sky-100 font-medium"
                  >
                    → {act}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tombol + Tambah Diagnosa (Khusus Admin & Kepala Kebun) */}
        {canAddDiagnosis && !showAddDiagForm && (
          <button
            type="button"
            onClick={() => openAddDiagnosis(kat)}
            className="w-full py-2.5 px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/45 text-emerald-300 text-xs font-extrabold transition-colors cursor-pointer"
          >
            + Tambah Diagnosa {kat === 'produktivitas' ? 'Produktivitas & Action' : 'Kesehatan & Pemulihan'}
          </button>
        )}

        {/* Form Tambah Diagnosa Berbasis Master Data */}
        {showAddDiagForm && diagKategori === kat && (
          <form
            onSubmit={handleSaveDiagnosis}
            className="p-3.5 rounded-xl bg-[#0E172A] border border-emerald-500/45 space-y-2.5 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-extrabold text-emerald-300">
                Tambah Diagnosa {kat === 'produktivitas' ? 'Produktivitas' : 'Kesehatan'}
              </span>
              <button
                type="button"
                onClick={() => setShowAddDiagForm(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                Batal
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                Pilih dari Master Data (Opsional)
              </label>
              <select
                value={diagMasterId}
                onChange={(e) => handleSelectMasterTemplate(e.target.value)}
                style={{ colorScheme: 'dark' }}
                className="w-full px-2.5 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-xs text-white"
              >
                <option value="">-- Ketik Manual / Pilih Template Master --</option>
                {masterList
                  .filter((m) => m.kategori === kat)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      [{m.kode_diagnosa}] {m.judul_masalah}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Status Blok</label>
              <select
                value={diagStatus}
                onChange={(e) => setDiagStatus(e.target.value as ThreeTierStatus)}
                style={{ colorScheme: 'dark' }}
                className="w-full px-2.5 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-xs text-white"
              >
                <option value="normal">🟢 Aman</option>
                <option value="high">🟠 Rawan</option>
                <option value="critical">🔴 Kritis</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Indikasi Masalah *</label>
              <textarea
                required
                rows={2}
                value={diagIndikasi}
                onChange={(e) => setDiagIndikasi(e.target.value)}
                placeholder="Jelaskan temuan masalah di blok..."
                className="w-full px-2.5 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Rekomendasi Prioritas *</label>
              <textarea
                required
                rows={2}
                value={diagRekomendasi}
                onChange={(e) => setDiagRekomendasi(e.target.value)}
                placeholder="Rekomendasi penanganan..."
                className="w-full px-2.5 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">{actionLabel} *</label>
              <input
                required
                type="text"
                value={diagAction}
                onChange={(e) => setDiagAction(e.target.value)}
                placeholder="Contoh: Pemupukan korektif NPK + Sanitasi gulma"
                className="w-full px-2.5 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-xs text-white"
              />
            </div>

            {!diagMasterId && (
              <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={diagSaveMaster}
                  onChange={(e) => setDiagSaveMaster(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span>Simpan juga sebagai template baru di Master Data Diagnosa</span>
              </label>
            )}

            <button
              type="submit"
              disabled={savingDiag}
              className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {savingDiag ? 'Menyimpan...' : 'Simpan Diagnosa Blok'}
            </button>
          </form>
        )}

        {/* Riwayat Diagnosa Tercatat di Database */}
        {historyList.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Catatan Diagnosa Tercatat ({historyList.length})
            </div>
            {historyList.map((item) => {
              const stMeta = RISK_TIER_META[item.status_risiko] || RISK_TIER_META.normal;
              return (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-[#0E172A] border border-[#223454] space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sky-300">{item.sumber_diagnosa}</span>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold text-white"
                      style={{ backgroundColor: stMeta.color }}
                    >
                      {stMeta.shortLabel}
                    </span>
                  </div>
                  <p className="text-slate-100 leading-relaxed">{item.indikasi_masalah}</p>
                  <p className="text-emerald-200 text-[11.5px]">✓ {item.rekomendasi}</p>
                  <div className="text-[11px] text-[#00D2FF] font-semibold">→ {item.action_pemulihan}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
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
      className="absolute top-14 right-3 bottom-14 lg:bottom-3 z-[950] w-[370px] sm:w-[415px] max-w-[calc(100%-1.5rem)] flex flex-col rounded-2xl bg-[#0A1120]/94 backdrop-blur-xl border border-[#233554] shadow-[0_24px_64px_rgba(0,0,0,0.72)] overflow-hidden text-slate-100 pointer-events-auto will-change-transform"
    >
      {/* Header Pop-up */}
      <div className="px-4 py-3 bg-gradient-to-r from-[#0F1B33] to-[#0B1426] border-b border-[#1E2E4A] shrink-0">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor: prodDiag?.color || diag?.color || '#10B981',
                  boxShadow: `0 0 10px ${prodDiag?.color || diag?.color || '#10B981'}`,
                }}
              />
              {prodDiag && (
                <span
                  className="px-2 py-0.5 rounded-full text-[11px] font-extrabold text-white"
                  style={{ backgroundColor: prodDiag.color }}
                >
                  Produktivitas: {prodDiag.tierBadge}
                </span>
              )}
              {isValidVal(layer?.nama_kebun) && (
                <span className="text-xs font-semibold text-sky-300">{layer?.nama_kebun}</span>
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

        {/* 3 Tab Wajib untuk SEMUA Blok: Informasi | Produktivitas | Kesehatan */}
        <div className="mt-3 grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#070D19] border border-[#1E2E4A]">
          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'info'
                ? 'bg-[#182844] text-white border border-[#00D2FF]/40 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Informasi
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('produktivitas')}
            className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'produktivitas'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: prodDiag?.color || '#10B981' }}
            />
            <span>Produktivitas</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('kesehatan')}
            className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'kesehatan'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: healthDiag?.color || '#10B981' }}
            />
            <span>Kesehatan</span>
          </button>
        </div>
      </div>

      {/* Body Scrollable */}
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

        {activeTab === 'info' && (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-[#111C31] border border-[#223454]">
                <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                  Luas Ukur Peta
                </div>
                <div className="text-xl font-black text-emerald-400 tabular-nums mt-1">
                  {intel.luasUkurHa > 0 ? `${intel.luasUkurHa.toFixed(2)} Ha` : '-'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#111C31] border border-emerald-500/25">
                <div className="text-[11px] font-bold text-emerald-300 uppercase tracking-wider">
                  Est. {intel.commodity.yieldUnit}
                </div>
                <div className="text-xl font-black text-emerald-400 tabular-nums mt-1">
                  {intel.estimasiPanenTon.toLocaleString('id-ID', { maximumFractionDigits: 1 })} Ton
                </div>
              </div>
            </div>

            {!isEditing ? (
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
                    className="w-full px-3 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-sm text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Komoditas</label>
                    <select
                      value={editKomoditas}
                      onChange={(e) => setEditKomoditas(e.target.value)}
                      style={{ colorScheme: 'dark' }}
                      className="w-full px-3 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-sm text-white"
                    >
                      {['Teh', 'Tebu', 'Kelapa Sawit', 'Karet', 'Kina', 'Kopi', 'Kakao'].map((k) => (
                        <option key={k} value={k}>{k}</option>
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
                      className="w-full px-3 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-sm text-white"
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
                      className="w-full px-3 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-300 mb-1">Status Lahan</label>
                    <input
                      type="text"
                      value={editStatusLahan}
                      onChange={(e) => setEditStatusLahan(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-sm text-white"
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
                    className="w-full px-3 py-2 rounded-lg bg-[#142038] border border-[#283B5E] text-sm text-emerald-300 font-bold"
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
            )}
          </>
        )}

        {activeTab === 'produktivitas' && renderCategoryDiagnosisTab('produktivitas')}
        {activeTab === 'kesehatan' && renderCategoryDiagnosisTab('kesehatan')}
      </div>

      {/* Footer Action Bar */}
      <div className="px-4 py-2.5 bg-[#0C1425] border-t border-[#1E2E4A] flex flex-wrap items-center justify-between gap-2 shrink-0">
        {canEdit && !isEditing && activeTab === 'info' && (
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
