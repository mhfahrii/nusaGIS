'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AuthProvider, useAuth } from '@/components/AuthProvider';
import { IconTree } from '@/components/icons';
import {
  IconCheck,
  IconClose,
  IconEye,
  IconEyeOff,
  IconPencil,
  IconRefresh,
  IconSearch,
  IconTrash,
} from '@/components/gis/GisIcons';
import SettingsModal from '@/components/gis/monitoring/SettingsModal';
import { getMonthWib } from '@/lib/dateWib';
import { MonitoringBottomPanel } from '@/components/gis/monitoring/MonitoringBottomPanel';
import {
  RPN_ENTITIES,
  RPN_ENTITY_OPTIONS,
  matchPerusahaanFilter,
  normalizePerusahaanName,
} from '@/lib/gis/rpnEntities';
import {
  PROVINSI_INDONESIA,
  matchWilayahFilter,
  resolveLokasiLabel,
} from '@/lib/gis/wilayah';
import {
  DAFTAR_PERAN,
  DEFAULT_HAK_AKSES_ADMIN,
  DEFAULT_HAK_AKSES_KARYAWAN,
  PERAN_LABELS,
  getDefaultHakAksesByPeran,
  getPeranBadgeClass,
  getPeranLabel,
  hasPermission,
  isAsistenOrAbove,
  isKepalaKebunOrAdmin,
  normalizeHakAkses,
  type HakAksesFitur,
  type Peran,
} from '@/types/auth';
import type { LayerPeta, MonitoringStats } from '@/types/gis';
import type {
  CatatanAktivitasBlok,
  DataMakroKebun,
  LaporanKendalaLapangan,
  MasterAktivitas,
} from '@/types/perkebunan';
import MasterAktivitasSection from './MasterAktivitasSection';
import CatatanHarianSection from './CatatanHarianSection';
import DataMakroKepalaKebunSection from './DataMakroKepalaKebunSection';
import ExecutiveRcaSection from './ExecutiveRcaSection';
import { MonitoringGlobalFilterBar } from './MonitoringGlobalFilterBar';
import {
  MonitoringKesehatanSection,
  MonitoringPemeliharaanSection,
  MonitoringPupukSection,
  ProduksiLapanganRecapStrip,
} from './MonitoringSubViews';
import MonitoringIklimSection from './MonitoringIklimSection';
import { MonitoringDashboard, type SharedPortalFilters } from '@/components/gis/monitoring/MonitoringDashboard';
import { PortalNav } from './PortalNav';
import { PortalTopBar } from '@/components/portal/PortalTopBar';
import {
  PERMISSION_ITEMS,
  PORTAL_PAGE_COPY,
  classifyAuditBadge,
  formatTanggal,
  formatWaktuLengkap,
  resizeImageToAvatarDataUrl,
  IconUserPlus,
  IconCamera,
  IconLogoutExit,
  type AfdelingRecord,
  type AuditLogRecord,
  type JenisHakSementara,
  type KaryawanItem,
  type KebunRecord,
  type MenuKey,
  type PermintaanHakSementaraRecord,
} from './dashboardHelpers';

function DashboardContent() {
  const { user, logout, refreshUser } = useAuth();
  const [activeMenu, setActiveMenu] = useState<MenuKey>('peta_monitoring');
  const [monitoringNavOpen, setMonitoringNavOpen] = useState(true);
  const [operasionalNavOpen, setOperasionalNavOpen] = useState(true);
  const [dataMenuOpen, setDataMenuOpen] = useState(false);
  const [adminNavOpen, setAdminNavOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [headerKebunId, setHeaderKebunId] = useState<number | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [uploadingSelfPhoto, setUploadingSelfPhoto] = useState<boolean>(false);

  const selfPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const createPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const editPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const subMapAnchorRef = useRef<HTMLDivElement | null>(null);
  const subDetailsAnchorRef = useRef<HTMLDivElement | null>(null);
  const [subMapFocusRequest, setSubMapFocusRequest] = useState<{
    featureId: number;
    layerId?: number | null;
    nonce: number;
  } | null>(null);

  // Master Data States
  const [karyawanList, setKaryawanList] = useState<KaryawanItem[]>([]);
  const [kebunList, setKebunList] = useState<KebunRecord[]>([]);
  const [afdelingList, setAfdelingList] = useState<AfdelingRecord[]>([]);
  const [blokList, setBlokList] = useState<
    {
      id: number;
      kebun_id: number;
      afdeling_id: number | null;
      kode_blok: string;
      nama_blok: string;
      komoditas: string | null;
      tahun_tanam: number | null;
      aktivitas_terakhir: string | null;
      tanggal_aktivitas_terakhir: string | null;
      nama_afdeling?: string | null;
    }[]
  >([]);
  const [layersList, setLayersList] = useState<LayerPeta[]>([]);
  const [masterAktivitasList, setMasterAktivitasList] = useState<MasterAktivitas[]>([]);
  const [makroList, setMakroList] = useState<DataMakroKebun[]>([]);
  const [catatanGlobalList, setCatatanGlobalList] = useState<CatatanAktivitasBlok[]>([]);
  const [kendalaGlobalList, setKendalaGlobalList] = useState<LaporanKendalaLapangan[]>([]);
  const [analisaPeriodeBulan, setAnalisaPeriodeBulan] = useState<string>('');

  useEffect(() => {
    const t = setTimeout(() => {
      setAnalisaPeriodeBulan((prev) => prev || getMonthWib());
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const [analisaFeatures, setAnalisaFeatures] = useState<
    { id: number; layer_id: number; kebun_id?: number | null; atribut: Record<string, unknown> }[]
  >([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [stats, setStats] = useState<MonitoringStats | null>(null);
  const [loadingData, setLoadingData] = useState<boolean>(true);
  const [isDesktopNavExpanded, setIsDesktopNavExpanded] = useState<boolean>(false);

  // Filter State bersama (sinkron 2 arah antara Peta Monitoring dan Dashboard Statistik)
  const [analisaPerusahaan, setAnalisaPerusahaan] = useState<string>('');
  const [analisaWilayah, setAnalisaWilayah] = useState<string>('');
  const [analisaKebunId, setAnalisaKebunId] = useState<number | null>(null);
  const [analisaAfdelingId, setAnalisaAfdelingId] = useState<number | null>(null);
  const [analisaLayerId, setAnalisaLayerId] = useState<number | null>(null);
  const [analisaFeatureId, setAnalisaFeatureId] = useState<number | null>(null);
  const [produksiDetailTab, setProduksiDetailTab] = useState<'rca' | 'atribut'>('rca');
  const [activeDiseaseMapLabel, setActiveDiseaseMapLabel] = useState<string | null>(null);

  const sharedPortalFilters = useMemo<SharedPortalFilters>(
    () => ({
      perusahaan: analisaPerusahaan,
      wilayah: analisaWilayah,
      kebunId: analisaKebunId,
      afdelingId: analisaAfdelingId,
      layerId: analisaLayerId,
      featureId: analisaFeatureId,
    }),
    [analisaPerusahaan, analisaWilayah, analisaKebunId, analisaAfdelingId, analisaLayerId, analisaFeatureId]
  );

  const handleSharedFiltersChange = useCallback((next: SharedPortalFilters) => {
    setAnalisaPerusahaan(next.perusahaan);
    setAnalisaWilayah(next.wilayah);
    setAnalisaKebunId(next.kebunId);
    setAnalisaAfdelingId(next.afdelingId);
    setAnalisaLayerId(next.layerId);
    setAnalisaFeatureId(next.featureId);
  }, []);

  const handleFocusFeatureInSubMap = useCallback(
    (featureId: number, layerId?: number | null) => {
      if (layerId) setAnalisaLayerId(layerId);
      setAnalisaFeatureId(featureId);
      setSubMapFocusRequest({
        featureId,
        layerId: layerId ?? analisaLayerId,
        nonce: Date.now(),
      });
      subMapAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [analisaLayerId]
  );

  const isGisSubMonitoring =
    activeMenu === 'hasil_analisa' ||
    activeMenu === 'monitoring_kesehatan' ||
    activeMenu === 'monitoring_pupuk' ||
    activeMenu === 'monitoring_pemeliharaan';

  // State Menu Data Kebun & Afdeling
  const [expandedKebunId, setExpandedKebunId] = useState<number | null>(null);
  const [kebunSearch, setKebunSearch] = useState<string>('');
  const [kebunPerusahaanFilter, setKebunPerusahaanFilter] = useState<string>('');
  const [showAddKebunModal, setShowAddKebunModal] = useState<boolean>(false);
  const [editingKebun, setEditingKebun] = useState<KebunRecord | null>(null);
  const [formKodeKebun, setFormKodeKebun] = useState<string>('');
  const [formNamaKebun, setFormNamaKebun] = useState<string>('');
  const [formPerusahaanKebun, setFormPerusahaanKebun] = useState<string>(RPN_ENTITY_OPTIONS[0]);
  const [formProvinsiKebun, setFormProvinsiKebun] = useState<string>('Jawa Timur');
  const [formKabupatenKebun, setFormKabupatenKebun] = useState<string>('');
  const [formKomoditasKebun, setFormKomoditasKebun] = useState<string>('');
  const [savingKebun, setSavingKebun] = useState<boolean>(false);

  // Form Tambah Afdeling per Kebun
  const [newAfdKode, setNewAfdKode] = useState<string>('');
  const [newAfdNama, setNewAfdNama] = useState<string>('');
  const [newAfdKeterangan, setNewAfdKeterangan] = useState<string>('');
  const [savingAfd, setSavingAfd] = useState<boolean>(false);

  // Form Tambah Blok per Kebun (afdeling opsional untuk kebun tanpa afdeling)
  const [newBlokAfdelingId, setNewBlokAfdelingId] = useState<string>('');
  const [newBlokKode, setNewBlokKode] = useState<string>('');
  const [newBlokNama, setNewBlokNama] = useState<string>('');
  const [newBlokKomoditas, setNewBlokKomoditas] = useState<string>('');
  const [newBlokTahunTanam, setNewBlokTahunTanam] = useState<string>('');
  const [newBlokAktivitas, setNewBlokAktivitas] = useState<string>('');
  const [newBlokTanggalAktivitas, setNewBlokTanggalAktivitas] = useState<string>('');
  const [savingBlok, setSavingBlok] = useState<boolean>(false);

  // State Menu Manajemen Pengguna
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<'all' | Peran>('all');

  // State Form Create Account
  const [newNama, setNewNama] = useState<string>('');
  const [newEmail, setNewEmail] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [showNewPassword, setShowNewPassword] = useState<boolean>(false);
  const [newPeran, setNewPeran] = useState<Peran>('pengguna');
  const [newAktif, setNewAktif] = useState<boolean>(true);
  const [newFotoProfil, setNewFotoProfil] = useState<string | null>(null);
  const [newAfdelingId, setNewAfdelingId] = useState<string>('');
  const [newHakAkses, setNewHakAkses] = useState<HakAksesFitur>({
    ...DEFAULT_HAK_AKSES_KARYAWAN,
  });
  const [creating, setCreating] = useState<boolean>(false);

  // State Modal Edit Pengguna
  const [editTarget, setEditTarget] = useState<KaryawanItem | null>(null);
  const [editNama, setEditNama] = useState<string>('');
  const [editEmail, setEditEmail] = useState<string>('');
  const [editAfdelingId, setEditAfdelingId] = useState<string>('');
  const [editPeran, setEditPeran] = useState<Peran>('pengguna');
  const [editAktif, setEditAktif] = useState<boolean>(true);
  const [editPassword, setEditPassword] = useState<string>('');
  const [showEditPassword, setShowEditPassword] = useState<boolean>(false);
  const [editFotoProfil, setEditFotoProfil] = useState<string | null>(null);
  const [editHakAkses, setEditHakAkses] = useState<HakAksesFitur>({
    ...DEFAULT_HAK_AKSES_KARYAWAN,
  });
  const [savingEdit, setSavingEdit] = useState<boolean>(false);
  const [deleteTarget, setDeleteTarget] = useState<KaryawanItem | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  // State Filter Log Audit
  const [auditSearch, setAuditSearch] = useState<string>('');
  const [auditCategory, setAuditCategory] = useState<string>('all');

  // State Permintaan Hak Sementara (Karyawan & Admin)
  const [hakSementaraList, setHakSementaraList] = useState<PermintaanHakSementaraRecord[]>([]);
  const [selectedJenisHak, setSelectedJenisHak] = useState<JenisHakSementara>('upload_layer');
  const [alasanHakSementara, setAlasanHakSementara] = useState<string>('');
  const [submittingHakSementara, setSubmittingHakSementara] = useState<boolean>(false);
  const [processingHakId, setProcessingHakId] = useState<number | null>(null);
  const [isGisUploadOpen, setIsGisUploadOpen] = useState<boolean>(false);

  const isAdminRole = user?.peran === 'admin';
  const canManage = useMemo(() => hasPermission(user, 'kelola_karyawan'), [user]);
  const canViewMap = useMemo(() => hasPermission(user, 'lihat_peta'), [user]);
  const canUploadLayer = useMemo(() => hasPermission(user, 'upload_layer'), [user]);
  const canEditData = useMemo(() => hasPermission(user, 'edit_data'), [user]);
  const canDeleteData = useMemo(() => hasPermission(user, 'hapus_data'), [user]);
  const canAccessBackup = useMemo(() => canManage || canDeleteData, [canManage, canDeleteData]);

  const canSeeHasilAnalisa = useMemo(
    () => canViewMap || isAsistenOrAbove(user?.peran),
    [canViewMap, user]
  );
  const canSeeDataMakro = Boolean(user);
  const canSeeDataKebun = useMemo(() => isKepalaKebunOrAdmin(user?.peran), [user]);
  const canSeeDataPerusahaan = isAdminRole;
  const canSeeMasterAktivitas = isAdminRole;
  const canSeeHakSementara = user?.peran !== 'kepala_kebun';

  useEffect(() => {
    const monMenus: MenuKey[] = [
      'peta_monitoring',
      'hasil_analisa',
      'monitoring_kesehatan',
      'monitoring_pupuk',
      'monitoring_pemeliharaan',
      'monitoring_iklim',
    ];
    const opsMenus: MenuKey[] = ['catatan_harian', 'data_makro'];
    const dataMenus: MenuKey[] = [
      'data_perusahaan',
      'data_kebun',
      'master_aktivitas',
      'hak_sementara',
    ];
    const adminMenus: MenuKey[] = [
      'manajemen_pengguna',
      'create_account',
      'log_audit',
      'backup_riwayat',
    ];
    // eslint-disable-next-line react-hooks/set-state-in-effect -- buka grup menu yang sedang aktif
    if (monMenus.includes(activeMenu)) setMonitoringNavOpen(true);
    if (opsMenus.includes(activeMenu)) setOperasionalNavOpen(true);
    if (dataMenus.includes(activeMenu)) setDataMenuOpen(true);
    if (adminMenus.includes(activeMenu)) setAdminNavOpen(true);
  }, [activeMenu]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && mobileNavOpen) {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileNavOpen]);

  // Pastikan user tidak pernah mendarat di menu yang tidak sesuai perannya
  useEffect(() => {
    if (!user) return;
    let redirectMenu: MenuKey | null = null;
    if (
      (activeMenu === 'hasil_analisa' ||
        activeMenu === 'monitoring_kesehatan' ||
        activeMenu === 'monitoring_pupuk' ||
        activeMenu === 'monitoring_pemeliharaan' ||
        activeMenu === 'monitoring_iklim') &&
      !canSeeHasilAnalisa
    ) {
      redirectMenu = 'catatan_harian';
    } else if (activeMenu === 'data_makro' && !canSeeDataMakro) {
      redirectMenu = 'catatan_harian';
    } else if (activeMenu === 'data_kebun' && !canSeeDataKebun) {
      redirectMenu = 'catatan_harian';
    } else if (activeMenu === 'data_perusahaan' && !canSeeDataPerusahaan) {
      redirectMenu = 'catatan_harian';
    } else if (activeMenu === 'master_aktivitas' && !canSeeMasterAktivitas) {
      redirectMenu = 'catatan_harian';
    } else if (activeMenu === 'hak_sementara' && !canSeeHakSementara) {
      redirectMenu = 'hasil_analisa';
    } else if (
      (activeMenu === 'manajemen_pengguna' || activeMenu === 'create_account' || activeMenu === 'log_audit') &&
      !canManage
    ) {
      redirectMenu = 'catatan_harian';
    }
    if (!redirectMenu) return;
    const t = setTimeout(() => setActiveMenu(redirectMenu), 0);
    return () => clearTimeout(t);
  }, [
    user,
    activeMenu,
    canSeeHasilAnalisa,
    canSeeDataMakro,
    canSeeDataKebun,
    canSeeDataPerusahaan,
    canSeeMasterAktivitas,
    canSeeHakSementara,
    canManage,
  ]);

  const pendingHakCount = useMemo(
    () => hakSementaraList.filter((item) => item.status === 'pending').length,
    [hakSementaraList]
  );
  const fetchAllData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [karRes, kbnRes, afdRes, blkRes, lyrRes, hisRes, stRes, hakRes, aktRes, mkrRes, catRes, kenRes] =
        await Promise.all([
          fetch('/api/karyawan', { cache: 'no-store' }),
          fetch('/api/kebun', { cache: 'no-store' }),
          fetch('/api/afdeling', { cache: 'no-store' }),
          fetch('/api/blok', { cache: 'no-store' }),
          fetch('/api/gis/layers', { cache: 'no-store' }),
          fetch('/api/gis/history', { cache: 'no-store' }),
          fetch('/api/stats', { cache: 'no-store' }),
          fetch('/api/hak-sementara', { cache: 'no-store' }),
          fetch('/api/master-aktivitas?semua=true', { cache: 'no-store' }),
          fetch('/api/data-makro', { cache: 'no-store' }),
          fetch('/api/catatan-aktivitas?limit=250', { cache: 'no-store' }),
          fetch('/api/laporan-kendala', { cache: 'no-store' }),
        ]);

      if (karRes.ok) {
        const j = await karRes.json();
        setKaryawanList(j.data || []);
      }
      if (kbnRes.ok) {
        const j = await kbnRes.json();
        const kRows: KebunRecord[] = (j.data || []).map((k: KebunRecord) => ({
          ...k,
          id: Number(k.id),
        }));
        setKebunList(kRows);
        setExpandedKebunId((prev) => (prev === null && kRows.length > 0 ? kRows[0].id : prev));
      }
      if (afdRes.ok) {
        const j = await afdRes.json();
        setAfdelingList(
          (j.data || []).map((a: AfdelingRecord) => ({
            ...a,
            id: Number(a.id),
            kebun_id: Number(a.kebun_id),
          }))
        );
      }
      if (blkRes.ok) {
        const j = await blkRes.json();
        setBlokList(
          (j.data || []).map((b: Record<string, unknown>) => ({
            id: Number(b.id),
            kebun_id: Number(b.kebun_id),
            afdeling_id: b.afdeling_id ? Number(b.afdeling_id) : null,
            kode_blok: String(b.kode_blok || ''),
            nama_blok: String(b.nama_blok || ''),
            komoditas: b.komoditas ? String(b.komoditas) : null,
            tahun_tanam: b.tahun_tanam ? Number(b.tahun_tanam) : null,
            aktivitas_terakhir: b.aktivitas_terakhir ? String(b.aktivitas_terakhir) : null,
            tanggal_aktivitas_terakhir: b.tanggal_aktivitas_terakhir ? String(b.tanggal_aktivitas_terakhir) : null,
            nama_afdeling: b.nama_afdeling ? String(b.nama_afdeling) : null,
          }))
        );
      }
      if (lyrRes.ok) {
        const j = await lyrRes.json();
        const lRows: LayerPeta[] = j.data || [];
        setLayersList(lRows);
        setAnalisaLayerId((prev) => (prev === null && lRows.length > 0 ? lRows[0].id : prev));
      }
      if (hisRes.ok) {
        const j = await hisRes.json();
        setAuditLogs(j.data?.activity_logs || []);
      }
      if (stRes.ok) {
        const j = await stRes.json();
        setStats(j.data || null);
      }
      if (hakRes.ok) {
        const j = await hakRes.json();
        setHakSementaraList(j.data || []);
      }
      if (aktRes && aktRes.ok) {
        const j = await aktRes.json();
        setMasterAktivitasList(j.data || []);
      }
      if (mkrRes && mkrRes.ok) {
        const j = await mkrRes.json();
        setMakroList(j.data || []);
      }
      if (catRes && catRes.ok) {
        const j = await catRes.json();
        setCatatanGlobalList(j.data || []);
      }
      if (kenRes && kenRes.ok) {
        const j = await kenRes.json();
        setKendalaGlobalList(j.data || []);
      }
    } catch {
      setBanner({
        type: 'error',
        text: 'Gagal memuat sebagian data dari server database.',
      });
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAllData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchAllData]);

  // Perbarui statistik KPI Hasil & Analisa saat filter berubah
  useEffect(() => {
    let ignore = false;
    async function loadFilteredStats() {
      try {
        const params: string[] = [];
        if (analisaKebunId) params.push(`kebun_id=${analisaKebunId}`);
        else {
          if (analisaPerusahaan) params.push(`perusahaan=${encodeURIComponent(analisaPerusahaan)}`);
          if (analisaWilayah) params.push(`wilayah=${encodeURIComponent(analisaWilayah)}`);
        }
        if (analisaLayerId) params.push(`layer_id=${analisaLayerId}`);
        const q = params.length > 0 ? `?${params.join('&')}` : '';
        const res = await fetch(`/api/stats${q}`, { cache: 'no-store' });
        if (!ignore && res.ok) {
          const j = await res.json();
          setStats(j.data || null);
        }
        const matchingLayers = layersList.filter((l) => {
          const k = kebunList.find((item) => item.id === Number(l.kebun_id));
          if (analisaPerusahaan && !matchPerusahaanFilter(l.perusahaan || k?.perusahaan, analisaPerusahaan)) {
            return false;
          }
          if (
            analisaWilayah &&
            !matchWilayahFilter(
              l.wilayah || k?.wilayah,
              analisaWilayah,
              l.provinsi || k?.provinsi,
              l.kabupaten_kota || k?.kabupaten_kota
            )
          ) {
            return false;
          }
          if (analisaKebunId && Number(l.kebun_id) !== analisaKebunId) {
            return false;
          }
          return true;
        });
        const targetLayer =
          (analisaLayerId && matchingLayers.some((l) => l.id === analisaLayerId) ? analisaLayerId : null) ||
          matchingLayers[0]?.id ||
          layersList[0]?.id;
        if (targetLayer) {
          const fRes = await fetch(`/api/gis/features?layer_id=${targetLayer}&limit=200`, {
            cache: 'no-store',
          });
          if (!ignore && fRes.ok) {
            const fj = await fRes.json();
            const fRows = (fj.data || []).map((row: Record<string, unknown>) => ({
              id: Number(row.id),
              layer_id: Number(row.layer_id || targetLayer),
              kebun_id: analisaKebunId,
              atribut: row,
            }));
            setAnalisaFeatures(fRows);
          }
        }
      } catch {
        // Abaikan kegagalan sementara
      }
    }
    loadFilteredStats();
    return () => {
      ignore = true;
    };
  }, [analisaPerusahaan, analisaWilayah, analisaKebunId, analisaLayerId, layersList, kebunList]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), 5000);
    return () => clearTimeout(t);
  }, [banner]);

  // Daftar opsi Lokasi singkat & bersih (Bandung, Pasuruan, Cianjur, dll.) untuk filter Dashboard
  const analisaLokasiOptions = useMemo(() => {
    const set = new Set<string>();
    const sourceKebun = analisaPerusahaan
      ? kebunList.filter((k) => matchPerusahaanFilter(k.perusahaan, analisaPerusahaan))
      : kebunList;
    for (const k of sourceKebun) {
      const loc = resolveLokasiLabel(k.kabupaten_kota, k.wilayah, k.provinsi);
      if (loc) set.add(loc);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [kebunList, analisaPerusahaan]);

  // Filter Layers untuk Hasil & Analisa
  const filteredAnalisaKebun = useMemo(() => {
    return kebunList.filter((k) => {
      if (analisaPerusahaan && !matchPerusahaanFilter(k.perusahaan, analisaPerusahaan)) return false;
      if (analisaWilayah && !matchWilayahFilter(k.wilayah, analisaWilayah, k.provinsi, k.kabupaten_kota)) {
        return false;
      }
      return true;
    });
  }, [kebunList, analisaPerusahaan, analisaWilayah]);

  const filteredAnalisaLayers = useMemo(() => {
    return layersList.filter((l) => {
      const k = kebunList.find((item) => item.id === Number(l.kebun_id));
      if (analisaPerusahaan && !matchPerusahaanFilter(l.perusahaan || k?.perusahaan, analisaPerusahaan)) {
        return false;
      }
      if (
        analisaWilayah &&
        !matchWilayahFilter(
          l.wilayah || k?.wilayah,
          analisaWilayah,
          l.provinsi || k?.provinsi,
          l.kabupaten_kota || k?.kabupaten_kota
        )
      ) {
        return false;
      }
      if (analisaKebunId && Number(l.kebun_id) !== analisaKebunId) {
        return false;
      }
      return true;
    });
  }, [layersList, kebunList, analisaPerusahaan, analisaWilayah, analisaKebunId]);

  const effectiveAnalisaAfdeling = useMemo(() => {
    const base = analisaKebunId
      ? afdelingList.filter((a) => a.kebun_id === analisaKebunId)
      : afdelingList;
    const merged = [...base];
    const breakdown = stats?.afdeling_breakdown || [];
    const targetKbn =
      analisaKebunId ||
      (analisaLayerId
        ? Number(layersList.find((l) => l.id === analisaLayerId)?.kebun_id || 0)
        : 0);

    breakdown.forEach((b, idx) => {
      const exists = merged.some(
        (a) =>
          (!targetKbn || Number(a.kebun_id) === targetKbn) &&
          a.nama_afdeling.trim().toLowerCase() === b.name.trim().toLowerCase()
      );
      if (!exists) {
        merged.push({
          id: -(idx + 1),
          kebun_id: targetKbn,
          kode_afdeling: `${b.count} blok · ${b.luas_ukur_ha} Ha`,
          nama_afdeling: b.name,
          keterangan: 'Klaster otomatis shapefile (.dbf)',
          dibuat_pada: null,
        });
      }
    });
    return merged;
  }, [afdelingList, analisaKebunId, analisaLayerId, layersList, stats]);

  // Ringkasan Data Perusahaan (PT RPN Group)
  const perusahaanSummaries = useMemo(() => {
    return RPN_ENTITIES.map((ent) => {
      const unitKebun = kebunList.filter((k) => matchPerusahaanFilter(k.perusahaan, ent.label));
      const unitLayers = layersList.filter((l) => {
        const k = kebunList.find((item) => item.id === Number(l.kebun_id));
        return matchPerusahaanFilter(l.perusahaan || k?.perusahaan, ent.label);
      });
      const unitAfdeling = afdelingList.filter((a) =>
        unitKebun.some((k) => k.id === a.kebun_id)
      );
      const provinsiSet = new Set(
        unitKebun.map((k) => (k.provinsi || k.wilayah || '').trim()).filter(Boolean)
      );
      const totalFitur = unitLayers.reduce((acc, l) => acc + (Number(l.jumlah_fitur) || 0), 0);

      return {
        ...ent,
        kebunItems: unitKebun,
        kebunCount: unitKebun.length,
        layerCount: unitLayers.length,
        afdelingCount: unitAfdeling.length,
        provinsiList: Array.from(provinsiSet),
        totalFitur,
      };
    });
  }, [kebunList, layersList, afdelingList]);

  // Filter Data Kebun
  const filteredKebunRecords = useMemo(() => {
    return kebunList.filter((k) => {
      if (kebunPerusahaanFilter && !matchPerusahaanFilter(k.perusahaan, kebunPerusahaanFilter)) {
        return false;
      }
      if (!kebunSearch.trim()) return true;
      const q = kebunSearch.toLowerCase();
      return (
        k.nama_kebun.toLowerCase().includes(q) ||
        k.kode_kebun.toLowerCase().includes(q) ||
        (k.wilayah || '').toLowerCase().includes(q) ||
        (k.provinsi || '').toLowerCase().includes(q) ||
        (k.kabupaten_kota || '').toLowerCase().includes(q) ||
        (k.komoditas || '').toLowerCase().includes(q)
      );
    });
  }, [kebunList, kebunPerusahaanFilter, kebunSearch]);

  // Filter Manajemen Pengguna
  const filteredKaryawan = useMemo(() => {
    return karyawanList.filter((item) => {
      if (roleFilter !== 'all' && item.peran !== roleFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        item.nama.toLowerCase().includes(q) ||
        item.email.toLowerCase().includes(q) ||
        item.kode_karyawan.toLowerCase().includes(q) ||
        String(item.id).includes(q)
      );
    });
  }, [karyawanList, roleFilter, searchQuery]);

  // Filter Log Audit
  const filteredAuditLogs = useMemo(() => {
    return auditLogs.filter((log) => {
      const badge = classifyAuditBadge(log.aktivitas);
      if (auditCategory !== 'all' && badge.category !== auditCategory) return false;
      if (!auditSearch.trim()) return true;
      const q = auditSearch.toLowerCase();
      return (
        log.aktivitas.toLowerCase().includes(q) ||
        (log.keterangan || '').toLowerCase().includes(q) ||
        log.nama_pengguna.toLowerCase().includes(q) ||
        log.role.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditCategory, auditSearch]);

  const statsSummary = useMemo(() => {
    const total = karyawanList.length;
    const totalAdmin = karyawanList.filter((k) => k.peran === 'admin').length;
    const totalStaff = karyawanList.filter((k) => k.peran !== 'admin').length;
    const totalAktif = karyawanList.filter((k) => k.aktif).length;
    return { total, totalAdmin, totalStaff, totalAktif };
  }, [karyawanList]);

  // Handler Upload Foto Profil Sendiri
  const handleSelfPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user || uploadingSelfPhoto) return;

    setUploadingSelfPhoto(true);
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file);
      const res = await fetch('/api/karyawan', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: user.id,
          foto_profil: dataUrl,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({
          type: 'error',
          text: json?.message || 'Gagal menyimpan foto profil.',
        });
        return;
      }
      await refreshUser();
      await fetchAllData();
      setBanner({
        type: 'success',
        text: 'Foto profil berhasil diperbarui.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: (err as Error).message || 'Gagal memproses gambar.',
      });
    } finally {
      setUploadingSelfPhoto(false);
    }
  };

  // Handlers Data Kebun & Afdeling
  const openCreateKebunModal = () => {
    setEditingKebun(null);
    setFormKodeKebun(`KBN-${Date.now().toString().slice(-4)}`);
    setFormNamaKebun('');
    setFormPerusahaanKebun(RPN_ENTITY_OPTIONS[0]);
    setFormProvinsiKebun('Jawa Timur');
    setFormKabupatenKebun('');
    setFormKomoditasKebun('Tebu');
    setShowAddKebunModal(true);
  };

  const openEditKebunModal = (k: KebunRecord) => {
    setEditingKebun(k);
    setFormKodeKebun(k.kode_kebun);
    setFormNamaKebun(k.nama_kebun);
    setFormPerusahaanKebun(normalizePerusahaanName(k.perusahaan) || RPN_ENTITY_OPTIONS[0]);
    setFormProvinsiKebun(k.provinsi || 'Jawa Timur');
    setFormKabupatenKebun(k.kabupaten_kota || '');
    setFormKomoditasKebun(k.komoditas || '');
    setShowAddKebunModal(true);
  };

  const handleSaveKebun = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!formNamaKebun.trim() || !formKodeKebun.trim()) {
      setBanner({ type: 'error', text: 'Kode Kebun dan Nama Kebun wajib diisi.' });
      return;
    }
    setSavingKebun(true);
    try {
      const fullWilayah = formKabupatenKebun.trim()
        ? `${formKabupatenKebun.trim()}, ${formProvinsiKebun}`
        : formProvinsiKebun;

      const method = editingKebun ? 'PATCH' : 'POST';
      const payload = editingKebun
        ? {
            id: editingKebun.id,
            kode_kebun: formKodeKebun.trim(),
            nama_kebun: formNamaKebun.trim(),
            perusahaan: formPerusahaanKebun,
            provinsi: formProvinsiKebun,
            kabupaten_kota: formKabupatenKebun.trim() || null,
            wilayah: fullWilayah,
            komoditas: formKomoditasKebun.trim() || null,
          }
        : {
            kode_kebun: formKodeKebun.trim(),
            nama_kebun: formNamaKebun.trim(),
            perusahaan: formPerusahaanKebun,
            provinsi: formProvinsiKebun,
            kabupaten_kota: formKabupatenKebun.trim() || null,
            wilayah: fullWilayah,
            komoditas: formKomoditasKebun.trim() || null,
          };

      const res = await fetch('/api/kebun', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({ type: 'error', text: json?.message || 'Gagal menyimpan data kebun.' });
        setSavingKebun(false);
        return;
      }
      setBanner({
        type: 'success',
        text: editingKebun
          ? `Data kebun "${formNamaKebun}" berhasil diperbarui.`
          : `Unit kebun "${formNamaKebun}" berhasil ditambahkan.`,
      });
      setShowAddKebunModal(false);
      await fetchAllData();
    } catch {
      setBanner({ type: 'error', text: 'Gagal menghubungi server saat menyimpan kebun.' });
    } finally {
      setSavingKebun(false);
    }
  };

  const handleDeleteKebun = async (k: KebunRecord) => {
    if (!window.confirm(`Hapus unit kebun "${k.nama_kebun}" (${k.kode_kebun})?`)) return;
    try {
      const res = await fetch(`/api/kebun?id=${k.id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({ type: 'error', text: json?.message || 'Gagal menghapus kebun.' });
        return;
      }
      setBanner({ type: 'success', text: `Kebun "${k.nama_kebun}" berhasil dihapus.` });
      await fetchAllData();
    } catch {
      setBanner({ type: 'error', text: 'Gagal menghapus data kebun.' });
    }
  };

  const handleAddAfdeling = async (e: React.FormEvent<HTMLFormElement>, kebunId: number) => {
    e.preventDefault();
    if (!newAfdNama.trim()) {
      setBanner({ type: 'error', text: 'Nama Afdeling wajib diisi.' });
      return;
    }
    const kode =
      newAfdKode.trim() ||
      `AFD-${newAfdNama.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'A'}-${Date.now().toString().slice(-3)}`;

    setSavingAfd(true);
    try {
      const res = await fetch('/api/afdeling', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kebun_id: kebunId,
          kode_afdeling: kode,
          nama_afdeling: newAfdNama.trim(),
          keterangan: newAfdKeterangan.trim() || null,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({ type: 'error', text: json?.message || 'Gagal menambahkan afdeling.' });
        setSavingAfd(false);
        return;
      }
      setNewAfdKode('');
      setNewAfdNama('');
      setNewAfdKeterangan('');
      setBanner({
        type: 'success',
        text: `Afdeling "${newAfdNama.trim()}" berhasil ditambahkan ke kebun.`,
      });
      await fetchAllData();
    } catch {
      setBanner({ type: 'error', text: 'Gagal menambahkan afdeling.' });
    } finally {
      setSavingAfd(false);
    }
  };

  const handleDeleteAfdeling = async (afd: AfdelingRecord) => {
    if (!window.confirm(`Hapus "${afd.nama_afdeling}" (${afd.kode_afdeling})?`)) return;
    try {
      const res = await fetch(`/api/afdeling?id=${afd.id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({ type: 'error', text: json?.message || 'Gagal menghapus afdeling.' });
        return;
      }
      setBanner({ type: 'success', text: `Afdeling "${afd.nama_afdeling}" berhasil dihapus.` });
      await fetchAllData();
    } catch {
      setBanner({ type: 'error', text: 'Gagal menghapus afdeling.' });
    }
  };

  const handleAddBlok = async (e: React.FormEvent<HTMLFormElement>, kebunId: number) => {
    e.preventDefault();
    if (!newBlokKode.trim() || !newBlokNama.trim()) {
      setBanner({ type: 'error', text: 'Kode Blok dan Nama Blok wajib diisi.' });
      return;
    }
    setSavingBlok(true);
    try {
      const res = await fetch('/api/blok', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kebun_id: kebunId,
          afdeling_id: newBlokAfdelingId ? Number(newBlokAfdelingId) : null,
          kode_blok: newBlokKode.trim(),
          nama_blok: newBlokNama.trim(),
          komoditas: newBlokKomoditas.trim() || null,
          tahun_tanam: newBlokTahunTanam.trim() ? Number(newBlokTahunTanam) : null,
          aktivitas_terakhir: newBlokAktivitas.trim() || null,
          tanggal_aktivitas_terakhir: newBlokTanggalAktivitas.trim() || null,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({ type: 'error', text: json?.message || 'Gagal menambahkan blok.' });
        return;
      }
      setNewBlokKode('');
      setNewBlokNama('');
      setNewBlokKomoditas('');
      setNewBlokTahunTanam('');
      setNewBlokAktivitas('');
      setNewBlokTanggalAktivitas('');
      setBanner({ type: 'success', text: `Blok "${newBlokNama.trim()}" berhasil ditambahkan.` });
      await fetchAllData();
    } catch {
      setBanner({ type: 'error', text: 'Gagal menambahkan blok.' });
    } finally {
      setSavingBlok(false);
    }
  };

  const handleDeleteBlok = async (blok: { id: number; nama_blok: string; kode_blok: string }) => {
    if (!window.confirm(`Hapus blok "${blok.nama_blok}" (${blok.kode_blok})?`)) return;
    try {
      const res = await fetch(`/api/blok?id=${blok.id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({ type: 'error', text: json?.message || 'Gagal menghapus blok.' });
        return;
      }
      setBanner({ type: 'success', text: `Blok "${blok.nama_blok}" berhasil dihapus.` });
      await fetchAllData();
    } catch {
      setBanner({ type: 'error', text: 'Gagal menghapus blok.' });
    }
  };

  // Handlers Manajemen Pengguna & Create Account
  const handleSelectNewRole = (role: Peran) => {
    setNewPeran(role);
    setNewHakAkses(getDefaultHakAksesByPeran(role));
  };

  const handleCreateAccount = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBanner(null);

    if (!newNama.trim() || !newPassword) {
      setBanner({
        type: 'error',
        text: 'Nama / Username dan Password wajib diisi.',
      });
      return;
    }

    const effectiveIdOrUsername = newEmail.trim() || newNama.trim();

    setCreating(true);
    try {
      const res = await fetch('/api/karyawan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nama: newNama.trim(),
          email: effectiveIdOrUsername,
          password: newPassword,
          peran: newPeran,
          aktif: newAktif,
          afdeling_id: newAfdelingId ? Number(newAfdelingId) : null,
          foto_profil: newFotoProfil,
          hak_akses: newHakAkses,
        }),
      });
      const json = await res.json().catch(() => null);

      if (!res.ok) {
        setBanner({
          type: 'error',
          text: json?.message || 'Gagal membuat akun baru.',
        });
        setCreating(false);
        return;
      }

      setBanner({
        type: 'success',
        text: json?.message || `Akun "${newNama.trim()}" berhasil dibuat di database.`,
      });
      setNewNama('');
      setNewEmail('');
      setNewAfdelingId('');
      setNewPassword('');
      setNewPeran('pengguna');
      setNewAktif(true);
      setNewFotoProfil(null);
      setNewHakAkses({ ...DEFAULT_HAK_AKSES_KARYAWAN });
      await fetchAllData();
      setActiveMenu('manajemen_pengguna');
    } catch {
      setBanner({
        type: 'error',
        text: 'Kesalahan jaringan saat menyimpan akun ke database.',
      });
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (item: KaryawanItem) => {
    setEditTarget(item);
    setEditNama(item.nama);
    setEditEmail(item.email);
    setEditAfdelingId(item.afdeling_id ? String(item.afdeling_id) : '');
    setEditPeran(item.peran);
    setEditAktif(item.aktif);
    setEditPassword('');
    setShowEditPassword(false);
    setEditFotoProfil(item.foto_profil ?? null);
    setEditHakAkses(normalizeHakAkses(item.hak_akses, item.peran));
  };

  const handleSaveEdit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    setBanner(null);

    try {
      const res = await fetch('/api/karyawan', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editTarget.id,
          nama: editNama.trim(),
          email: editEmail.trim(),
          afdeling_id: editAfdelingId ? Number(editAfdelingId) : null,
          peran: editPeran,
          aktif: editAktif,
          foto_profil: editFotoProfil,
          hak_akses: editHakAkses,
          password: editPassword.trim() ? editPassword : '',
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({
          type: 'error',
          text: json?.message || 'Gagal menyimpan perubahan akun.',
        });
        setSavingEdit(false);
        return;
      }

      setBanner({
        type: 'success',
        text: json?.message || `Perubahan akun "${editNama}" berhasil disimpan.`,
      });
      if (editTarget.id === user?.id) {
        await refreshUser();
      }
      setEditTarget(null);
      await fetchAllData();
    } catch {
      setBanner({
        type: 'error',
        text: 'Gagal terhubung ke server saat memperbarui akun.',
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleStatus = async (item: KaryawanItem) => {
    if (!canManage) return;
    try {
      const res = await fetch('/api/karyawan', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          aktif: !item.aktif,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({
          type: 'error',
          text: json?.message || 'Gagal mengubah status akun.',
        });
        return;
      }
      setBanner({
        type: 'success',
        text: `Status akun "${item.nama}" diubah menjadi ${!item.aktif ? 'Aktif' : 'Nonaktif'}.`,
      });
      await fetchAllData();
    } catch {
      setBanner({
        type: 'error',
        text: 'Gagal mengubah status akun.',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/karyawan?id=${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({
          type: 'error',
          text: json?.message || 'Gagal menghapus akun pengguna.',
        });
        setDeleting(false);
        return;
      }
      setBanner({
        type: 'success',
        text: json?.message || `Akun "${deleteTarget.nama}" berhasil dihapus dari database.`,
      });
      setDeleteTarget(null);
      await fetchAllData();
    } catch {
      setBanner({
        type: 'error',
        text: 'Gagal menghapus akun pengguna.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleRequestHakSementara = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmittingHakSementara(true);
    setBanner(null);
    try {
      const res = await fetch('/api/hak-sementara', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jenis_hak: selectedJenisHak,
          alasan: alasanHakSementara.trim() || null,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({
          type: 'error',
          text: json?.message || json?.pesan || 'Gagal mengirim permintaan hak akses sementara.',
        });
        setSubmittingHakSementara(false);
        return;
      }
      setAlasanHakSementara('');
      setBanner({
        type: 'success',
        text:
          json?.message ||
          json?.pesan ||
          'Permintaan hak sementara berhasil dikirim. Menunggu validasi Administrator.',
      });
      await fetchAllData();
    } catch {
      setBanner({
        type: 'error',
        text: 'Gagal menghubungi server saat mengirim permintaan hak sementara.',
      });
    } finally {
      setSubmittingHakSementara(false);
    }
  };

  const handleConfirmHakSementara = async (
    id: number,
    action: 'setujui' | 'tolak' | 'cabut'
  ) => {
    setProcessingHakId(id);
    setBanner(null);
    try {
      const res = await fetch('/api/hak-sementara', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setBanner({
          type: 'error',
          text: json?.message || json?.pesan || 'Gagal memproses konfirmasi hak sementara.',
        });
        setProcessingHakId(null);
        return;
      }
      setBanner({
        type: 'success',
        text: json?.message || json?.pesan || 'Status hak sementara berhasil diperbarui.',
      });
      await refreshUser();
      await fetchAllData();
    } catch {
      setBanner({
        type: 'error',
        text: 'Gagal menghubungi server saat memproses hak sementara.',
      });
    } finally {
      setProcessingHakId(null);
    }
  };

  return (
    <div className="h-dvh w-full overflow-hidden flex flex-col lg:flex-row font-sans antialiased bg-[#060D17] text-slate-100">
      <input
        ref={selfPhotoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleSelfPhotoChange}
        className="hidden"
      />
      {/* Desktop Sidebar Auto-Expand dengan Motion Spring (~1 detik, ramping 54px -> 216px, Overlay tanpa reflow peta) */}
      <div className="hidden lg:block lg:w-[54px] shrink-0 relative z-1200">
        <motion.aside
          onMouseEnter={() => setIsDesktopNavExpanded(true)}
          onMouseLeave={() => setIsDesktopNavExpanded(false)}
          initial={false}
          animate={{
            width: isDesktopNavExpanded ? 216 : 54,
            boxShadow: isDesktopNavExpanded
              ? '14px 0 36px rgba(0, 0, 0, 0.7)'
              : '0px 0 0px rgba(0, 0, 0, 0)',
          }}
          transition={{
            type: 'spring',
            visualDuration: 0.95,
            bounce: 0.08,
          }}
          className="fixed lg:absolute inset-y-0 left-0 bg-[#08121C]/95 backdrop-blur-xl border-r border-slate-700/40 flex flex-col justify-between select-none text-slate-200 overflow-hidden will-change-[width]"
        >
          <div className="min-h-0 flex flex-col">
            <div className="h-[52px] px-2.5 border-b border-white/10 flex items-center overflow-hidden shrink-0">
              <div className="flex items-center">
                <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shrink-0 shadow-md shadow-emerald-950/50">
                  <IconTree className="w-4 h-4" />
                </div>
                <motion.div
                  initial={false}
                  animate={{
                    opacity: isDesktopNavExpanded ? 1 : 0,
                    x: isDesktopNavExpanded ? 0 : -10,
                    width: isDesktopNavExpanded ? 142 : 0,
                    marginLeft: isDesktopNavExpanded ? 10 : 0,
                  }}
                  transition={{
                    type: 'spring',
                    visualDuration: 0.9,
                    bounce: 0.06,
                  }}
                  className={`min-w-0 overflow-hidden whitespace-nowrap ${
                    isDesktopNavExpanded ? '' : 'pointer-events-none'
                  }`}
                >
                  <p className="font-bold text-white text-sm tracking-tight truncate leading-tight">NusaGIS</p>
                  <p className="text-[10px] text-slate-400 leading-tight truncate">Monitoring perkebunan</p>
                </motion.div>
              </div>
            </div>

            <PortalNav
              activeMenu={activeMenu}
              setActiveMenu={setActiveMenu}
              canManage={canManage}
              canAccessBackup={canAccessBackup}
              pendingHakCount={pendingHakCount}
              monitoringNavOpen={monitoringNavOpen}
              setMonitoringNavOpen={setMonitoringNavOpen}
              operasionalNavOpen={operasionalNavOpen}
              setOperasionalNavOpen={setOperasionalNavOpen}
              dataMenuOpen={dataMenuOpen}
              setDataMenuOpen={setDataMenuOpen}
              adminNavOpen={adminNavOpen}
              setAdminNavOpen={setAdminNavOpen}
              canSeeHasilAnalisa={canSeeHasilAnalisa}
              canSeeDataMakro={canSeeDataMakro}
              canSeeDataKebun={canSeeDataKebun}
              canSeeDataPerusahaan={canSeeDataPerusahaan}
              canSeeMasterAktivitas={canSeeMasterAktivitas}
              canSeeHakSementara={canSeeHakSementara}
              collapsed={!isDesktopNavExpanded}
            />
          </div>

          <div className="p-2 border-t border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => logout()}
              title={!isDesktopNavExpanded ? 'Keluar' : undefined}
              className="group/logout w-full h-10 flex items-center rounded-lg text-sm font-medium text-slate-400 hover:text-white hover:bg-white/6 cursor-pointer nusa-focus px-2 transition-colors duration-200"
            >
              <span className="w-7 h-7 flex items-center justify-center shrink-0 text-slate-400 group-hover/logout:text-white transition-colors duration-200">
                <IconLogoutExit className="w-4 h-4" />
              </span>
              <motion.span
                initial={false}
                animate={{
                  opacity: isDesktopNavExpanded ? 1 : 0,
                  x: isDesktopNavExpanded ? 0 : -10,
                  width: isDesktopNavExpanded ? 'auto' : 0,
                  marginLeft: isDesktopNavExpanded ? 10 : 0,
                }}
                transition={{
                  type: 'spring',
                  visualDuration: 0.9,
                  bounce: 0.06,
                }}
                className={`min-w-0 overflow-hidden whitespace-nowrap text-left text-[13.5px] font-semibold leading-snug ${
                  isDesktopNavExpanded ? 'flex-1' : 'pointer-events-none'
                }`}
              >
                Keluar
              </motion.span>
            </button>
          </div>
        </motion.aside>
      </div>

      {/* Mobile Drawer Backdrop & Drawer (< lg) */}
      {mobileNavOpen && (
        <div
          role="presentation"
          className="fixed inset-0 z-1240 bg-black/60 lg:hidden transition-opacity"
          onClick={() => setMobileNavOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-1250 w-full sm:w-72 sm:max-w-[85vw] bg-bg-nav border-r border-border-subtle flex flex-col justify-between select-none text-slate-200 transition-transform duration-200 ease-in-out lg:hidden shadow-2xl ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
        }`}
        aria-label="Navigasi seluler"
      >
        <div className="min-h-0 flex flex-col">
          <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shrink-0">
                <IconTree className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-white text-sm tracking-tight">NusaGIS</p>
                <p className="text-[10px] text-slate-400 leading-snug">Monitoring perkebunan</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer nusa-focus min-w-9 min-h-9 flex items-center justify-center"
              title="Tutup menu navigasi"
              aria-label="Tutup menu navigasi"
            >
              <IconClose className="w-4 h-4" />
            </button>
          </div>

          <PortalNav
            activeMenu={activeMenu}
            setActiveMenu={setActiveMenu}
            canManage={canManage}
            canAccessBackup={canAccessBackup}
            pendingHakCount={pendingHakCount}
            monitoringNavOpen={monitoringNavOpen}
            setMonitoringNavOpen={setMonitoringNavOpen}
            operasionalNavOpen={operasionalNavOpen}
            setOperasionalNavOpen={setOperasionalNavOpen}
            dataMenuOpen={dataMenuOpen}
            setDataMenuOpen={setDataMenuOpen}
            adminNavOpen={adminNavOpen}
            setAdminNavOpen={setAdminNavOpen}
            onNavigate={() => setMobileNavOpen(false)}
            canSeeHasilAnalisa={canSeeHasilAnalisa}
            canSeeDataMakro={canSeeDataMakro}
            canSeeDataKebun={canSeeDataKebun}
            canSeeDataPerusahaan={canSeeDataPerusahaan}
            canSeeMasterAktivitas={canSeeMasterAktivitas}
            canSeeHakSementara={canSeeHakSementara}
          />
        </div>

        <div className="p-3 border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => logout()}
            className="w-full py-2.5 px-3 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-white/5 flex items-center justify-center gap-2 cursor-pointer nusa-focus"
          >
            <IconLogoutExit className="w-4 h-4" />
            Keluar
          </button>
        </div>
      </aside>

      <main
        className={`flex-1 min-w-0 min-h-0 flex flex-col ${
          activeMenu === 'peta_monitoring'
            ? 'overflow-hidden bg-[#060D14] nusa-map-dark-glass'
            : 'overflow-x-hidden overflow-y-auto bg-[#070E1A]'
        }`}
      >
        <PortalTopBar
          title={PORTAL_PAGE_COPY[activeMenu].title}
          subtitle={PORTAL_PAGE_COPY[activeMenu].subtitle || undefined}
          user={user}
          kebunList={
            user && user.peran !== 'admin' && (user.afdeling_id || user.kebun_id)
              ? []
              : kebunList.map((k) => ({ id: k.id, nama_kebun: k.nama_kebun }))
          }
          selectedKebunId={headerKebunId}
          onSelectKebun={setHeaderKebunId}
          notificationCount={pendingHakCount}
          onNotificationClick={() => setActiveMenu('hak_sementara')}
          onAvatarClick={() => selfPhotoInputRef.current?.click()}
          variant="map"
          onToggleMobileNav={() => setMobileNavOpen((prev) => !prev)}
          onOpenUpload={activeMenu === 'peta_monitoring' && canUploadLayer ? () => setIsGisUploadOpen(true) : undefined}
          onOpenMap={activeMenu !== 'peta_monitoring' ? () => setActiveMenu('peta_monitoring') : undefined}
        />

        {activeMenu === 'peta_monitoring' ? (
          <div className="portal-map-shell nusa-map-dark-glass flex-1 min-h-0 flex flex-col overflow-hidden">
            <MonitoringDashboard
              embedded
              isUploadModalOpen={isGisUploadOpen}
              onUploadModalOpenChange={setIsGisUploadOpen}
              onOpenAnalisa={() => setActiveMenu('hasil_analisa')}
              onOpenHakAkses={() => setActiveMenu(canManage ? 'manajemen_pengguna' : 'hak_sementara')}
              sharedFilters={sharedPortalFilters}
              onSharedFiltersChange={handleSharedFiltersChange}
            />
          </div>
        ) : activeMenu === 'monitoring_iklim' ? (
          <MonitoringIklimSection
            kebunList={kebunList}
            layersList={layersList}
            selectedKebunId={analisaKebunId}
            periodeBulan={analisaPeriodeBulan}
            makroList={makroList}
            filterBar={
              <MonitoringGlobalFilterBar
                perusahaan={analisaPerusahaan}
                onChangePerusahaan={(val) => {
                  setAnalisaPerusahaan(val);
                  setAnalisaWilayah('');
                  setAnalisaKebunId(null);
                  setAnalisaAfdelingId(null);
                  const matching = layersList.filter((l) => {
                    const k = kebunList.find((item) => item.id === Number(l.kebun_id));
                    return !val || matchPerusahaanFilter(l.perusahaan || k?.perusahaan, val);
                  });
                  setAnalisaLayerId(matching[0]?.id ?? null);
                }}
                wilayah={analisaWilayah}
                onChangeWilayah={(val) => {
                  setAnalisaWilayah(val);
                  setAnalisaKebunId(null);
                  setAnalisaAfdelingId(null);
                  const matching = layersList.filter((l) => {
                    const k = kebunList.find((item) => item.id === Number(l.kebun_id));
                    if (
                      analisaPerusahaan &&
                      !matchPerusahaanFilter(l.perusahaan || k?.perusahaan, analisaPerusahaan)
                    ) {
                      return false;
                    }
                    return (
                      !val ||
                      matchWilayahFilter(
                        l.wilayah || k?.wilayah,
                        val,
                        l.provinsi || k?.provinsi,
                        l.kabupaten_kota || k?.kabupaten_kota
                      )
                    );
                  });
                  setAnalisaLayerId(matching[0]?.id ?? null);
                }}
                lokasiOptions={analisaLokasiOptions}
                kebunId={analisaKebunId}
                onChangeKebunId={(nextKbn) => {
                  setAnalisaKebunId(nextKbn);
                  setAnalisaAfdelingId(null);
                  const matching = layersList.filter((l) =>
                    nextKbn ? Number(l.kebun_id) === nextKbn : true
                  );
                  setAnalisaLayerId(matching[0]?.id ?? null);
                }}
                filteredKebunList={filteredAnalisaKebun}
                afdelingId={analisaAfdelingId}
                onChangeAfdelingId={setAnalisaAfdelingId}
                afdelingOptions={effectiveAnalisaAfdeling}
                layerId={analisaLayerId}
                onChangeLayerId={(id) => {
                  setAnalisaLayerId(id);
                  setAnalisaFeatureId(null);
                }}
                filteredLayers={filteredAnalisaLayers}
                allKebunList={kebunList}
                periodeBulan={analisaPeriodeBulan}
                onChangePeriodeBulan={setAnalisaPeriodeBulan}
                onReset={() => {
                  setAnalisaPerusahaan('');
                  setAnalisaWilayah('');
                  setAnalisaKebunId(null);
                  setAnalisaAfdelingId(null);
                  setAnalisaFeatureId(null);
                  setAnalisaLayerId(layersList[0]?.id ?? null);
                }}
                onOpenMap={() => setActiveMenu('peta_monitoring')}
                isLockedScope={Boolean(user && user.peran !== 'admin' && (user.afdeling_id || user.kebun_id))}
              />
            }
          />
        ) : (
          <div className="w-full">
            {!isGisSubMonitoring && (
              <div className="px-4 sm:px-5 py-1 flex flex-wrap items-center justify-end gap-2 shrink-0">
                {activeMenu === 'data_kebun' && canEditData && (
                  <button
                    type="button"
                    onClick={openCreateKebunModal}
                    className="min-h-11 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500/200 text-white text-sm font-medium shadow-sm cursor-pointer"
                  >
                    + Tambah kebun
                  </button>
                )}
                {activeMenu === 'manajemen_pengguna' && canManage && (
                  <button
                    type="button"
                    onClick={() => setActiveMenu('create_account')}
                    className="min-h-11 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500/200 text-white text-sm font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <IconUserPlus className="w-4 h-4" />
                    Buat akun
                  </button>
                )}
              </div>
            )}

            <div
              ref={subDetailsAnchorRef}
              className={
                isGisSubMonitoring
                  ? 'portal-workspace px-3 sm:px-4 lg:px-5 py-3 sm:py-3.5 space-y-4 w-full'
                  : 'portal-workspace p-3.5 sm:px-5 sm:pb-6 space-y-5 max-w-7xl w-full mx-auto'
              }
            >
          {banner && (
            <div
              role="alert"
              className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-3 ${
                banner.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
              }`}
            >
              <span>{banner.text}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="p-1 rounded hover:bg-black/20 text-current cursor-pointer"
                aria-label="Tutup pesan"
              >
                <IconClose className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* 4 SUB-MENU MONITORING GIS: BARIS ATAS (PETA 8 KOL + FILTER & KPI 4 KOL), BARIS BAWAH FULL-WIDTH 2 TAB */}
          {isGisSubMonitoring &&
            (() => {
              const subMapNode = canViewMap ? (
                <div ref={subMapAnchorRef} className="w-full min-w-0 2xl:col-span-8">
                  <div className="relative w-full h-[300px] sm:h-[360px] lg:h-[420px] 2xl:h-[520px] rounded-2xl border border-[#1E2942] bg-[#060D14] nusa-map-dark-glass flex flex-col overflow-hidden shadow-lg">
                    <MonitoringDashboard
                      key={`sub-mon-${activeMenu}`}
                      embedded
                      isUploadModalOpen={isGisUploadOpen}
                      onUploadModalOpenChange={setIsGisUploadOpen}
                      onOpenAnalisa={() => subDetailsAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                      onOpenHakAkses={() => setActiveMenu(canManage ? 'manajemen_pengguna' : 'hak_sementara')}
                      sharedFilters={sharedPortalFilters}
                      onSharedFiltersChange={handleSharedFiltersChange}
                      initialMapLayer={activeMenu === 'monitoring_kesehatan' ? 'kesehatan' : 'produktivitas'}
                      externalFocusRequest={subMapFocusRequest}
                      monitoringMode={
                        activeMenu === 'monitoring_kesehatan'
                          ? 'kesehatan'
                          : activeMenu === 'monitoring_pupuk'
                          ? 'pupuk'
                          : activeMenu === 'monitoring_pemeliharaan'
                          ? 'pemeliharaan'
                          : 'produksi'
                      }
                      catatanList={catatanGlobalList}
                      kendalaList={kendalaGlobalList}
                    />
                    {activeMenu === 'monitoring_kesehatan' && activeDiseaseMapLabel && (
                      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-[995] px-3.5 py-1.5 rounded-full bg-[#140E24]/92 border border-rose-400/55 text-[11px] font-bold text-rose-200 shadow-xl backdrop-blur-md flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-rose-400" />
                        <span>Sebaran Penyakit: {activeDiseaseMapLabel}</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : null;

              const subFilterNode = (
                <MonitoringGlobalFilterBar
                  perusahaan={analisaPerusahaan}
                  onChangePerusahaan={(val) => {
                    setAnalisaPerusahaan(val);
                    setAnalisaWilayah('');
                    setAnalisaKebunId(null);
                    setAnalisaAfdelingId(null);
                    const matching = layersList.filter((l) => {
                      const k = kebunList.find((item) => item.id === Number(l.kebun_id));
                      return !val || matchPerusahaanFilter(l.perusahaan || k?.perusahaan, val);
                    });
                    setAnalisaLayerId(matching[0]?.id ?? null);
                  }}
                  wilayah={analisaWilayah}
                  onChangeWilayah={(val) => {
                    setAnalisaWilayah(val);
                    setAnalisaKebunId(null);
                    setAnalisaAfdelingId(null);
                    const matching = layersList.filter((l) => {
                      const k = kebunList.find((item) => item.id === Number(l.kebun_id));
                      if (
                        analisaPerusahaan &&
                        !matchPerusahaanFilter(l.perusahaan || k?.perusahaan, analisaPerusahaan)
                      ) {
                        return false;
                      }
                      return (
                        !val ||
                        matchWilayahFilter(
                          l.wilayah || k?.wilayah,
                          val,
                          l.provinsi || k?.provinsi,
                          l.kabupaten_kota || k?.kabupaten_kota
                        )
                      );
                    });
                    setAnalisaLayerId(matching[0]?.id ?? null);
                  }}
                  lokasiOptions={analisaLokasiOptions}
                  kebunId={analisaKebunId}
                  onChangeKebunId={(nextKbn) => {
                    setAnalisaKebunId(nextKbn);
                    setAnalisaAfdelingId(null);
                    const matching = layersList.filter((l) =>
                      nextKbn ? Number(l.kebun_id) === nextKbn : true
                    );
                    setAnalisaLayerId(matching[0]?.id ?? null);
                  }}
                  filteredKebunList={filteredAnalisaKebun}
                  afdelingId={analisaAfdelingId}
                  onChangeAfdelingId={setAnalisaAfdelingId}
                  afdelingOptions={effectiveAnalisaAfdeling}
                  layerId={analisaLayerId}
                  onChangeLayerId={(id) => {
                    setAnalisaLayerId(id);
                    setAnalisaFeatureId(null);
                  }}
                  filteredLayers={filteredAnalisaLayers}
                  allKebunList={kebunList}
                  periodeBulan={analisaPeriodeBulan}
                  onChangePeriodeBulan={setAnalisaPeriodeBulan}
                  onReset={() => {
                    setAnalisaPerusahaan('');
                    setAnalisaWilayah('');
                    setAnalisaKebunId(null);
                    setAnalisaAfdelingId(null);
                    setAnalisaFeatureId(null);
                    setAnalisaLayerId(layersList[0]?.id ?? null);
                  }}
                  onOpenMap={() =>
                    subMapAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  isLockedScope={Boolean(user && user.peran !== 'admin' && (user.afdeling_id || user.kebun_id))}
                  compactRightColumn
                />
              );

              if (activeMenu === 'hasil_analisa') {
                return (
                  <div className="space-y-4 w-full">
                    {/* BARIS ATAS PRODUKSI: PETA (8 KOL) SEJAJAR FILTER + 4 KPI + REALISASI PANEN (4 KOL) */}
                    <div className={subMapNode ? 'grid grid-cols-1 2xl:grid-cols-12 gap-3.5 sm:gap-4 items-start' : 'space-y-3.5'}>
                      {subMapNode}
                      <div className={subMapNode ? '2xl:col-span-4 min-w-0 space-y-3.5' : 'space-y-3.5'}>
                        {subFilterNode}
                        <div className="grid grid-cols-2 lg:grid-cols-4 2xl:grid-cols-2 gap-3">
                          <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942] shadow-xs hover:border-[#00D2FF]/40 transition-all">
                            <div className="text-[11px] text-[#8B9BB4] font-semibold">Luas Ukur GIS (PostGIS)</div>
                            <div className="text-xl sm:text-2xl font-black text-[#00D2FF] mt-1 font-mono">
                              {(stats?.total_luas_ha || 0).toLocaleString('id-ID', {
                                maximumFractionDigits: 2,
                              })}{' '}
                              Ha
                            </div>
                            <div className="text-[10px] text-[#8B9BB4] mt-1 font-mono">
                              {stats?.total_fitur || 0} Poligon Blok Aktif
                            </div>
                          </div>

                          <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942] shadow-xs hover:border-[#00D2FF]/40 transition-all">
                            <div className="text-[11px] text-[#8B9BB4] font-semibold">Luas Baku Dokumen</div>
                            <div className="text-xl sm:text-2xl font-black text-white mt-1 font-mono">
                              {(stats?.total_luas_baku_ha || stats?.total_luas_ha || 0).toLocaleString(
                                'id-ID',
                                { maximumFractionDigits: 2 }
                              )}{' '}
                              Ha
                            </div>
                            <div className="text-[10px] text-[#8B9BB4] mt-1">
                              Komoditas: <span className="text-emerald-400 font-semibold">{stats?.komoditas || 'Perkebunan'}</span>
                            </div>
                          </div>

                          <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942] shadow-xs hover:border-[#00D2FF]/40 transition-all">
                            <div className="text-[11px] text-[#8B9BB4] font-semibold">
                              Estimasi Hasil Panen ({stats?.commodity_profile?.yieldUnit || 'Ton'})
                            </div>
                            <div className="text-xl sm:text-2xl font-black text-emerald-400 mt-1 font-mono">
                              {(stats?.estimasi_panen_ton || 0).toLocaleString('id-ID', {
                                maximumFractionDigits: 1,
                              })}{' '}
                              Ton
                            </div>
                            <div className="text-[10px] text-[#8B9BB4] mt-1">
                              Standar Produktivitas {stats?.commodity_profile?.yieldPerHa || '-'} Ton/Ha
                            </div>
                          </div>

                          <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942] shadow-xs hover:border-[#00D2FF]/40 transition-all">
                            <div className="text-[11px] text-[#8B9BB4] font-semibold">
                              {stats?.commodity_profile?.processedLabel || 'Proyeksi Hasil Olahan'}
                            </div>
                            <div className="text-xl sm:text-2xl font-black text-amber-400 mt-1 font-mono">
                              {(stats?.estimasi_olahan_ton || 0).toLocaleString('id-ID', {
                                maximumFractionDigits: 2,
                              })}{' '}
                              Ton
                            </div>
                            <div className="text-[10px] text-[#8B9BB4] mt-1">
                              Total {stats?.total_kebun || kebunList.length} Kebun · {stats?.total_layer || layersList.length} Layer
                            </div>
                          </div>
                        </div>

                        <ProduksiLapanganRecapStrip
                          catatanList={catatanGlobalList}
                          selectedKebunId={analisaKebunId}
                          selectedAfdelingId={analisaAfdelingId}
                          periodeBulan={analisaPeriodeBulan}
                        />
                      </div>
                    </div>

                    {/* BARIS BAWAH FULL-WIDTH: 2 TAB ANALISIS RCA vs DIAGRAM & TABEL ATRIBUT */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="inline-flex rounded-xl bg-[#0D1322] p-1 border border-[#1E2942] text-xs">
                        <button
                          type="button"
                          onClick={() => setProduksiDetailTab('rca')}
                          className={`px-3.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                            produksiDetailTab === 'rca'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'text-slate-400 hover:text-white border border-transparent'
                          }`}
                        >
                          Analisis RCA &amp; Prioritas Blok
                        </button>
                        <button
                          type="button"
                          onClick={() => setProduksiDetailTab('atribut')}
                          className={`px-3.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                            produksiDetailTab === 'atribut'
                              ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                              : 'text-slate-400 hover:text-white border border-transparent'
                          }`}
                        >
                          Diagram Visualisasi &amp; Tabel Atribut
                        </button>
                      </div>
                      <span className="text-[11px] text-[#8B9BB4]">
                        Klik baris blok di bawah untuk langsung mengarahkan peta di atas
                      </span>
                    </div>

                    {produksiDetailTab === 'rca' ? (
                      <ExecutiveRcaSection
                        features={analisaFeatures}
                        kebunList={kebunList}
                        selectedKebunId={analisaKebunId}
                        makroList={makroList}
                        onFocusFeatureOnMap={handleFocusFeatureInSubMap}
                      />
                    ) : !canViewMap ? (
                      <div className="p-8 rounded-2xl bg-[#0D1322] border border-[#1E2942] text-center space-y-3">
                        <div className="text-sm font-bold text-white">
                          Akses Lihat Peta &amp; Statistik Spasial Belum Diaktifkan
                        </div>
                        <p className="text-xs text-[#8B9BB4] max-w-md mx-auto leading-relaxed">
                          Akun Anda belum memiliki izin <strong className="text-emerald-400">Lihat Peta &amp; Statistik Spasial</strong>. Hubungi Administrator untuk mengaktifkan hak akses ini.
                        </p>
                      </div>
                    ) : (
                      <MonitoringBottomPanel
                        embedded={true}
                        isOpen={true}
                        layers={filteredAnalisaLayers}
                        selectedLayerId={analisaLayerId}
                        onSelectLayer={(id) => setAnalisaLayerId(id)}
                        selectedFeatureId={analisaFeatureId}
                        onSelectFeature={(id) => {
                          if (id) handleFocusFeatureInSubMap(id, analisaLayerId);
                          else setAnalisaFeatureId(null);
                        }}
                        selectedKebunId={analisaKebunId}
                        selectedAfdelingId={analisaAfdelingId}
                        kebunList={kebunList}
                        afdelingList={effectiveAnalisaAfdeling}
                        stats={stats}
                        onFeatureDeleted={canDeleteData ? () => fetchAllData() : undefined}
                        onOpenMonitoring={() =>
                          subMapAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        }
                      />
                    )}
                  </div>
                );
              }

              if (activeMenu === 'monitoring_kesehatan') {
                return (
                  <MonitoringKesehatanSection
                    features={analisaFeatures}
                    kebunList={kebunList}
                    afdelingList={effectiveAnalisaAfdeling}
                    selectedKebunId={analisaKebunId}
                    selectedAfdelingId={analisaAfdelingId}
                    periodeBulan={analisaPeriodeBulan}
                    catatanList={catatanGlobalList}
                    kendalaList={kendalaGlobalList}
                    makroList={makroList}
                    onFocusFeatureOnMap={handleFocusFeatureInSubMap}
                    onHighlightDiseaseBlocks={(_ids, label) => setActiveDiseaseMapLabel(label)}
                    topLeftMap={subMapNode}
                    filterBar={subFilterNode}
                  />
                );
              }

              if (activeMenu === 'monitoring_pupuk') {
                return (
                  <MonitoringPupukSection
                    features={analisaFeatures}
                    kebunList={kebunList}
                    afdelingList={effectiveAnalisaAfdeling}
                    selectedKebunId={analisaKebunId}
                    selectedAfdelingId={analisaAfdelingId}
                    periodeBulan={analisaPeriodeBulan}
                    catatanList={catatanGlobalList}
                    kendalaList={kendalaGlobalList}
                    makroList={makroList}
                    onFocusFeatureOnMap={handleFocusFeatureInSubMap}
                    onHighlightDiseaseBlocks={(_ids, label) => setActiveDiseaseMapLabel(label)}
                    topLeftMap={subMapNode}
                    filterBar={subFilterNode}
                  />
                );
              }

              if (activeMenu === 'monitoring_pemeliharaan') {
                return (
                  <MonitoringPemeliharaanSection
                    features={analisaFeatures}
                    kebunList={kebunList}
                    afdelingList={effectiveAnalisaAfdeling}
                    selectedKebunId={analisaKebunId}
                    selectedAfdelingId={analisaAfdelingId}
                    periodeBulan={analisaPeriodeBulan}
                    catatanList={catatanGlobalList}
                    kendalaList={kendalaGlobalList}
                    makroList={makroList}
                    onFocusFeatureOnMap={handleFocusFeatureInSubMap}
                    onHighlightDiseaseBlocks={(_ids, label) => setActiveDiseaseMapLabel(label)}
                    topLeftMap={subMapNode}
                    filterBar={subFilterNode}
                  />
                );
              }

              return null;
            })()}

          {/* VIEW 2: DATA PERUSAHAAN (TERPISAH DARI DATA KEBUN) */}
          {activeMenu === 'data_perusahaan' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {perusahaanSummaries.map((ent) => (
                  <div
                    key={ent.code}
                    className="p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] hover:border-[#00D2FF]/40 transition-all flex flex-col justify-between space-y-4 shadow-sm"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-xs text-white shrink-0 shadow-md"
                            style={{ backgroundColor: ent.color }}
                          >
                            {ent.code}
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-white">{ent.label}</h3>
                            <p className="text-[11px] text-[#8B9BB4]">
                              {ent.fullName} · Komoditas:{' '}
                              <span className="text-slate-200 font-semibold">{ent.commodityLabel}</span>
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-[#12192B] border border-[#1E2942] text-[10px] font-mono text-[#00D2FF]">
                          {ent.kebunCount} Unit Kebun
                        </span>
                      </div>

                      <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2.5 pt-1">
                        <div className="p-2.5 rounded-xl bg-[#131D31] border border-[#1E2942]">
                          <div className="text-[10px] text-[#8B9BB4]">Wilayah Provinsi</div>
                          <div className="text-sm font-bold text-white font-mono mt-0.5">
                            {ent.provinsiList.length || 0}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#131D31] border border-[#1E2942]">
                          <div className="text-[10px] text-[#8B9BB4]">Layer GIS</div>
                          <div className="text-sm font-bold text-[#00D2FF] font-mono mt-0.5">
                            {ent.layerCount} SHP
                          </div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[#131D31] border border-[#1E2942]">
                          <div className="text-[10px] text-[#8B9BB4]">Poligon Blok</div>
                          <div className="text-sm font-bold text-emerald-400 font-mono mt-0.5">
                            {ent.totalFitur}
                          </div>
                        </div>
                      </div>

                      {/* Daftar Kebun di bawah Perusahaan ini */}
                      <div className="space-y-1.5 pt-1">
                        <div className="text-[11px] font-semibold text-[#8B9BB4]">
                          Unit Kebun di bawah {ent.code}:
                        </div>
                        {ent.kebunItems.length === 0 ? (
                          <div className="p-2.5 rounded-xl bg-[#131D31] border border-[#1E2942] text-[11px] text-[#8B9BB4] italic">
                            Belum ada unit kebun yang terdaftar pada {ent.code}.
                          </div>
                        ) : (
                          <div className="space-y-1.5">
                            {ent.kebunItems.map((k) => (
                              <div
                                key={k.id}
                                className="px-3 py-2 rounded-xl bg-[#131D31] border border-[#1E2942] flex items-center justify-between text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-bold text-white">{k.nama_kebun}</span>
                                  <span className="text-[10px] text-[#8B9BB4] ml-2">
                                    ({k.wilayah || k.provinsi || '-'})
                                  </span>
                                </div>
                                <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                                  {k.komoditas || ent.commodityLabel}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#1E2942] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setKebunPerusahaanFilter(ent.label);
                          setActiveMenu('data_kebun');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#131D31] hover:bg-[#1E2942] border border-[#1E2942] text-[11px] font-semibold text-[#00D2FF] transition-colors cursor-pointer"
                      >
                        Kelola Kebun &amp; Afdeling ({ent.kebunCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAnalisaPerusahaan(ent.label);
                          setAnalisaKebunId(null);
                          setActiveMenu('hasil_analisa');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/200/25 border border-emerald-500/30 text-[11px] font-bold text-emerald-400 transition-colors cursor-pointer"
                      >
                        Lihat Diagram Analisa
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* VIEW 3: DATA KEBUN & DATA AFDELING SETIAP KEBUN */}
          {activeMenu === 'data_kebun' && (
            <div className="space-y-4">
              {/* Filter Bar Data Kebun */}
              <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                <div className="relative flex-1 max-w-md">
                  <IconSearch className="w-4 h-4 text-[#8B9BB4] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={kebunSearch}
                    onChange={(e) => setKebunSearch(e.target.value)}
                    placeholder="Cari nama kebun, kode kebun, provinsi, kabupaten, atau komoditas..."
                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder:text-[#566680] focus:outline-none transition-colors"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={kebunPerusahaanFilter}
                    onChange={(e) => setKebunPerusahaanFilter(e.target.value)}
                    className="bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer transition-colors"
                  >
                    <option value="" className="bg-[#12192B]">Semua Perusahaan</option>
                    {RPN_ENTITY_OPTIONS.map((p) => (
                      <option key={p} value={p} className="bg-[#12192B]">
                        {p}
                      </option>
                    ))}
                  </select>
                  {kebunPerusahaanFilter && (
                    <button
                      type="button"
                      onClick={() => setKebunPerusahaanFilter('')}
                      className="px-2.5 py-2 rounded-xl bg-[#12192B] hover:bg-[#1E2942] border border-[#1E2942] text-xs text-[#8B9BB4] hover:text-white cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* Daftar Kartu Unit Kebun + Data Afdeling di dalamnya */}
              {filteredKebunRecords.length === 0 ? (
                <div className="p-10 rounded-2xl bg-[#0D1322] border border-[#1E2942] text-center text-xs text-[#8B9BB4]">
                  Tidak ada data unit kebun yang ditemukan.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {filteredKebunRecords.map((k) => {
                    const isExpanded = expandedKebunId === k.id;
                    const kebunAfdelings = afdelingList.filter((a) => a.kebun_id === k.id);
                    const kebunLayers = layersList.filter((l) => Number(l.kebun_id) === k.id);
                    const totalPoligon = kebunLayers.reduce(
                      (acc, l) => acc + (Number(l.jumlah_fitur) || 0),
                      0
                    );

                    return (
                      <div
                        key={k.id}
                        className="rounded-2xl bg-[#0D1322] border border-[#1E2942] hover:border-[#00D2FF]/30 transition-all overflow-hidden shadow-xs"
                      >
                        {/* Header Baris Kebun */}
                        <div
                          onClick={() => setExpandedKebunId(isExpanded ? null : k.id)}
                          className="p-4 hover:bg-[#12192B]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer transition-colors"
                        >
                          <div className="flex items-start sm:items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 font-extrabold text-xs flex items-center justify-center shrink-0 font-mono">
                              #{k.id}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h3 className="text-sm font-bold text-white">{k.nama_kebun}</h3>
                                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#12192B] border border-[#1E2942] text-[#00D2FF]">
                                  {k.kode_kebun}
                                </span>
                                {k.komoditas && (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 border border-emerald-500/40 text-emerald-400">
                                    {k.komoditas}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-[#8B9BB4] mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span>
                                  Perusahaan:{' '}
                                  <strong className="text-slate-200">
                                    {k.perusahaan || 'PT RPN'}
                                  </strong>
                                </span>
                                <span>·</span>
                                <span>
                                  Provinsi:{' '}
                                  <strong className="text-emerald-400">
                                    {k.provinsi || k.wilayah || '-'}
                                  </strong>
                                </span>
                                {k.kabupaten_kota && (
                                  <>
                                    <span>·</span>
                                    <span>
                                      Kab/Kota:{' '}
                                      <strong className="text-slate-200">{k.kabupaten_kota}</strong>
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div
                            className="flex items-center gap-2 shrink-0"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => setExpandedKebunId(isExpanded ? null : k.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#12192B] hover:bg-[#1E2942] border border-[#1E2942] text-xs font-semibold text-[#00D2FF] cursor-pointer"
                            >
                              {kebunAfdelings.length} Afdeling · {kebunLayers.length} Layer ({totalPoligon} Blok)
                            </button>

                            {canEditData && (
                              <button
                                type="button"
                                onClick={() => openEditKebunModal(k)}
                                className="p-1.5 rounded-lg bg-[#12192B] hover:bg-[#1E2942] border border-[#1E2942] text-[#8B9BB4] hover:text-[#00D2FF] cursor-pointer"
                                title="Edit Data Kebun"
                              >
                                <IconPencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canDeleteData && (
                              <button
                                type="button"
                                onClick={() => handleDeleteKebun(k)}
                                className="p-1.5 rounded-lg bg-[#12192B] hover:bg-rose-500/200/20 border border-[#1E2942] text-[#8B9BB4] hover:text-rose-400 cursor-pointer"
                                title="Hapus Unit Kebun"
                              >
                                <IconTrash className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Bagian Dalam: Data Afdeling Setiap Kebun */}
                        {isExpanded && (
                          <div className="p-4 bg-[#12192B] border-t border-[#1E2942] space-y-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <h4 className="text-xs font-bold text-[#00D2FF]">
                                  Daftar Afdeling pada {k.nama_kebun}
                                </h4>
                                <p className="text-[11px] text-[#8B9BB4]">
                                  Data afdeling yang terdaftar di database untuk unit kebun ini.
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setAnalisaKebunId(k.id);
                                  setAnalisaLayerId(kebunLayers[0]?.id ?? null);
                                  setActiveMenu('hasil_analisa');
                                }}
                                className="px-3 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-bold text-[#00D2FF] cursor-pointer"
                              >
                                Buka Analisa Kebun Ini
                              </button>
                            </div>

                            {kebunAfdelings.length === 0 ? (
                              <div className="p-3 rounded-xl bg-[#0D1322] border border-[#1E2942] text-xs text-[#8B9BB4]">
                                Belum ada afdeling di tabel database untuk {k.nama_kebun}. Anda dapat menambahkan afdeling di bawah ini.
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {kebunAfdelings.map((afd) => (
                                  <div
                                    key={afd.id}
                                    className="p-3 rounded-xl bg-[#0D1322] border border-[#1E2942] flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold text-white truncate">
                                        {afd.nama_afdeling}
                                      </div>
                                      <div className="text-[10px] font-mono text-[#00D2FF] mt-0.5">
                                        Kode: {afd.kode_afdeling}
                                      </div>
                                      {afd.keterangan && (
                                        <div className="text-[10px] text-[#8B9BB4] truncate mt-0.5">
                                          {afd.keterangan}
                                        </div>
                                      )}
                                    </div>
                                    {canDeleteData && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteAfdeling(afd)}
                                        className="p-1.5 rounded-lg bg-[#12192B] hover:bg-rose-500/200/20 border border-[#1E2942] text-[#8B9BB4] hover:text-rose-400 shrink-0 cursor-pointer"
                                        title={`Hapus ${afd.nama_afdeling}`}
                                      >
                                        <IconTrash className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Form Tambah Afdeling ke Kebun Ini */}
                            {canEditData && (
                              <form
                                onSubmit={(e) => handleAddAfdeling(e, k.id)}
                                className="p-3.5 rounded-xl bg-[#0D1322] border border-[#1E2942] grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end"
                              >
                                <div>
                                  <label className="block text-[10px] font-semibold text-[#8B9BB4] mb-1">
                                    Nama Afdeling Baru *
                                  </label>
                                  <input
                                    type="text"
                                    value={newAfdNama}
                                    onChange={(e) => setNewAfdNama(e.target.value)}
                                    placeholder="Contoh: Afdeling I / Rayon A"
                                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                                    required
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-semibold text-[#8B9BB4] mb-1">
                                    Kode Afdeling (Opsional)
                                  </label>
                                  <input
                                    type="text"
                                    value={newAfdKode}
                                    onChange={(e) => setNewAfdKode(e.target.value)}
                                    placeholder="Otomatis jika kosong"
                                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-semibold text-[#8B9BB4] mb-1">
                                    Keterangan
                                  </label>
                                  <input
                                    type="text"
                                    value={newAfdKeterangan}
                                    onChange={(e) => setNewAfdKeterangan(e.target.value)}
                                    placeholder="Keterangan afdeling"
                                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                                  />
                                </div>
                                <button
                                  type="submit"
                                  disabled={savingAfd}
                                  className="px-3 py-1.5 rounded-lg bg-status-success hover:bg-[#059669] text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                                >
                                  {savingAfd ? 'Menyimpan...' : '+ Tambah Afdeling'}
                                </button>
                              </form>
                            )}

                            {/* Daftar Master Blok pada Kebun Ini (mendukung dengan atau tanpa Afdeling) */}
                            {(() => {
                              const kebunBloks = blokList.filter((b) => b.kebun_id === k.id);
                              return (
                                <div className="pt-3 border-t border-[#1E2942] space-y-3">
                                  <div>
                                    <h4 className="text-xs font-bold text-emerald-400">
                                      Daftar Blok pada {k.nama_kebun} ({kebunBloks.length})
                                    </h4>
                                    <p className="text-[11px] text-[#8B9BB4]">
                                      Kelola blok di bawah afdeling atau langsung di bawah kebun (tanpa afdeling).
                                    </p>
                                  </div>

                                  {kebunBloks.length === 0 ? (
                                    <div className="p-3 rounded-xl bg-[#0D1322] border border-[#1E2942] text-xs text-[#8B9BB4]">
                                      Belum ada master blok di database untuk {k.nama_kebun}.
                                    </div>
                                  ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                      {kebunBloks.map((blk) => (
                                        <div
                                          key={blk.id}
                                          className="p-3 rounded-xl bg-[#0D1322] border border-[#1E2942] flex items-start justify-between gap-2"
                                        >
                                          <div className="min-w-0 space-y-0.5">
                                            <div className="text-xs font-bold text-white truncate">
                                              {blk.nama_blok}
                                            </div>
                                            <div className="text-[10px] font-mono text-emerald-400">
                                              Kode: {blk.kode_blok} · {blk.nama_afdeling || 'Tanpa Afdeling'}
                                            </div>
                                            {(blk.komoditas || blk.tahun_tanam) && (
                                              <div className="text-[10px] text-[#8B9BB4] truncate">
                                                {[blk.komoditas, blk.tahun_tanam ? `Tanam ${blk.tahun_tanam}` : '']
                                                  .filter(Boolean)
                                                  .join(' · ')}
                                              </div>
                                            )}
                                            {(blk.aktivitas_terakhir || blk.tanggal_aktivitas_terakhir) && (
                                              <div className="text-[10px] text-[#00D2FF] truncate">
                                                Aktivitas: {blk.aktivitas_terakhir || '-'}
                                                {blk.tanggal_aktivitas_terakhir ? ` (${blk.tanggal_aktivitas_terakhir})` : ''}
                                              </div>
                                            )}
                                          </div>
                                          {canDeleteData && (
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteBlok(blk)}
                                              className="p-1.5 rounded-lg bg-[#12192B] hover:bg-rose-500/200/20 border border-[#1E2942] text-[#8B9BB4] hover:text-rose-400 shrink-0 cursor-pointer"
                                              title={`Hapus ${blk.nama_blok}`}
                                            >
                                              <IconTrash className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                  {canEditData && (
                                    <form
                                      onSubmit={(e) => handleAddBlok(e, k.id)}
                                      className="p-3.5 rounded-xl bg-[#0D1322] border border-[#1E2942] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end"
                                    >
                                      <div>
                                        <label className="block text-[10px] font-semibold text-[#8B9BB4] mb-1">
                                          Afdeling (Opsional)
                                        </label>
                                        <select
                                          value={newBlokAfdelingId}
                                          onChange={(e) => setNewBlokAfdelingId(e.target.value)}
                                          className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                                        >
                                          <option value="">(Tanpa Afdeling - Langsung di Kebun)</option>
                                          {kebunAfdelings.map((afd) => (
                                            <option key={afd.id} value={String(afd.id)}>
                                              {afd.nama_afdeling}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-semibold text-[#8B9BB4] mb-1">
                                          Kode Blok *
                                        </label>
                                        <input
                                          type="text"
                                          value={newBlokKode}
                                          onChange={(e) => setNewBlokKode(e.target.value)}
                                          placeholder="Contoh: B03"
                                          className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                                          required
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-semibold text-[#8B9BB4] mb-1">
                                          Nama Blok *
                                        </label>
                                        <input
                                          type="text"
                                          value={newBlokNama}
                                          onChange={(e) => setNewBlokNama(e.target.value)}
                                          placeholder="Contoh: Blok B03"
                                          className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                                          required
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-semibold text-[#8B9BB4] mb-1">
                                          Komoditas
                                        </label>
                                        <input
                                          type="text"
                                          value={newBlokKomoditas}
                                          onChange={(e) => setNewBlokKomoditas(e.target.value)}
                                          placeholder={k.komoditas || 'Contoh: Teh / Sawit / Tebu'}
                                          className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-semibold text-[#8B9BB4] mb-1">
                                          Tahun Tanam
                                        </label>
                                        <input
                                          type="number"
                                          min={1900}
                                          max={2100}
                                          value={newBlokTahunTanam}
                                          onChange={(e) => setNewBlokTahunTanam(e.target.value)}
                                          placeholder="Contoh: 2021"
                                          className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-semibold text-[#8B9BB4] mb-1">
                                          Aktivitas Terakhir
                                        </label>
                                        <input
                                          type="text"
                                          value={newBlokAktivitas}
                                          onChange={(e) => setNewBlokAktivitas(e.target.value)}
                                          placeholder="Contoh: Pemupukan NPK / Petik"
                                          className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                                        />
                                      </div>
                                      <div>
                                        <label className="block text-[10px] font-semibold text-[#8B9BB4] mb-1">
                                          Tanggal Aktivitas Terakhir
                                        </label>
                                        <input
                                          type="date"
                                          value={newBlokTanggalAktivitas}
                                          onChange={(e) => setNewBlokTanggalAktivitas(e.target.value)}
                                          className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none"
                                        />
                                      </div>
                                      <button
                                        type="submit"
                                        disabled={savingBlok}
                                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500/200 text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                                      >
                                        {savingBlok ? 'Menyimpan...' : '+ Tambah Blok'}
                                      </button>
                                    </form>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* VIEW: CATATAN HARIAN BLOK & LAPORAN KENDALA LAPANGAN */}
          {activeMenu === 'catatan_harian' && (
            <CatatanHarianSection
              user={user}
              kebunList={kebunList}
              afdelingList={afdelingList}
              blokList={blokList}
              masterAktivitasList={masterAktivitasList}
              onRefreshMaster={fetchAllData}
              setBanner={setBanner}
            />
          )}

          {/* VIEW: INPUT CUACA & TANAH (OPERASIONAL SEMUA PERAN) */}
          {activeMenu === 'data_makro' && (
            <DataMakroKepalaKebunSection
              user={user}
              kebunList={kebunList}
              afdelingList={afdelingList}
              blokList={blokList}
              onRefreshMaster={fetchAllData}
              setBanner={setBanner}
            />
          )}

          {/* VIEW: MASTER DATA AKTIVITAS (LINTAS KOMODITAS PT RPN) */}
          {activeMenu === 'master_aktivitas' && (
            <MasterAktivitasSection
              aktivitasList={masterAktivitasList}
              loading={loadingData}
              canEdit={canEditData}
              onRefresh={fetchAllData}
              setBanner={setBanner}
            />
          )}

          {/* VIEW 3B: HAK SEMENTARA (PENGAJUAN KARYAWAN & VALIDASI ADMIN) */}
          {activeMenu === 'hak_sementara' && (
            <div className="space-y-5">
              {/* Form Pengajuan Hak Sementara (Untuk Karyawan / Staff) */}
              {!canManage && (
                <form
                  onSubmit={handleRequestHakSementara}
                  className="p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-4"
                >
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Ajukan Permintaan Hak Akses Sementara kepada Admin
                    </h3>
                    <p className="text-[11px] text-[#8B9BB4] mt-0.5">
                      Pilih salah satu jenis izin di bawah. Setelah disetujui admin, fitur terkait aktif di peta produksi dan dashboard monitoring.
                    </p>
                  </div>

                  {/* 2 Pilihan Jenis Hak Sementara */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div
                      onClick={() => setSelectedJenisHak('upload_layer')}
                      className={`p-4 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                        selectedJenisHak === 'upload_layer'
                          ? 'bg-emerald-500/15 border-emerald-500/40 shadow-md shadow-emerald-900/10'
                          : 'bg-[#12192B] border-[#1E2942] hover:border-[#283858]'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-white">
                            1. Hak Upload Data GIS (Upload Layer)
                          </span>
                          {canUploadLayer && (
                            <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                              Sudah Aktif
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#8B9BB4] leading-relaxed">
                          Membuka tombol <strong className="text-[#00D2FF]">+ Upload Data</strong> di halaman peta untuk mengunggah arsip ZIP Shapefile (.shp), GeoJSON, atau GeoTIFF baru.
                        </p>
                      </div>
                      <input
                        type="radio"
                        name="jenis_hak"
                        checked={selectedJenisHak === 'upload_layer'}
                        onChange={() => setSelectedJenisHak('upload_layer')}
                        className="mt-1 accent-emerald-600"
                      />
                    </div>

                    <div
                      onClick={() => setSelectedJenisHak('edit_data')}
                      className={`p-4 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                        selectedJenisHak === 'edit_data'
                          ? 'bg-emerald-500/15 border-emerald-500/40 shadow-md shadow-emerald-900/10'
                          : 'bg-[#12192B] border-[#1E2942] hover:border-[#283858]'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-white">
                            2. Hak Edit Data, Poligon &amp; Kebun (Edit Data)
                          </span>
                          {canEditData && (
                            <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                              Sudah Aktif
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#8B9BB4] leading-relaxed">
                          Membuka fitur <strong className="text-[#00D2FF]">Ganti Nama Layer</strong>, <strong className="text-[#00D2FF]">Digitasi Petak Baru</strong> di peta, serta <strong className="text-[#00D2FF]">Tambah/Edit Kebun &amp; Afdeling</strong>.
                        </p>
                      </div>
                      <input
                        type="radio"
                        name="jenis_hak"
                        checked={selectedJenisHak === 'edit_data'}
                        onChange={() => setSelectedJenisHak('edit_data')}
                        className="mt-1 accent-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
                    <div className="flex-1">
                      <label className="block text-xs font-semibold text-slate-200 mb-1">
                        Alasan / Keperluan Pengajuan (Opsional)
                      </label>
                      <input
                        type="text"
                        value={alasanHakSementara}
                        onChange={(e) => setAlasanHakSementara(e.target.value)}
                        placeholder="Contoh: Perlu upload data shapefile kebun baru atau revisi nama layer..."
                        className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-[#8B9BB4] focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submittingHakSementara}
                      className="px-5 py-2.5 rounded-xl bg-linear-to-r from-emerald-600 to-emerald-500 hover:opacity-95 text-white font-extrabold text-xs shadow-lg shadow-emerald-900/10 transition-all cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {submittingHakSementara
                        ? 'Mengirim Permintaan...'
                        : `Minta ${
                            selectedJenisHak === 'upload_layer'
                              ? 'Hak Upload Data GIS'
                              : 'Hak Edit Data & Layer'
                          }`}
                    </button>
                  </div>
                </form>
              )}

              {/* Tabel Daftar Permintaan Hak Sementara */}
              <div className="p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-3.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      {canManage
                        ? 'Daftar Permintaan Hak Akses Sementara Karyawan'
                        : 'Riwayat Pengajuan Hak Sementara Anda'}
                    </h3>
                    <p className="text-[11px] text-[#8B9BB4]">
                      {canManage
                        ? 'Klik "Setujui & Aktifkan" untuk membuka akses karyawan, atau "Cabut Hak" untuk mengembalikan batasan semula.'
                        : 'Status pengajuan Anda akan otomatis berubah menjadi Disetujui & Aktif setelah dikonfirmasi Admin.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {pendingHakCount > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold">
                        {pendingHakCount} Menunggu Konfirmasi
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => fetchAllData()}
                      className="px-3 py-1.5 rounded-xl bg-[#12192B] hover:bg-[#1E2942] border border-[#1E2942] text-xs text-[#8B9BB4] hover:text-white flex items-center gap-1.5 cursor-pointer"
                    >
                      <IconRefresh className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto overscroll-x-contain max-w-full rounded-xl border border-[#1E2942]">
                  <table className="w-full min-w-4xl text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#12192B] text-[#8B9BB4] border-b border-[#1E2942] text-[11px]">
                        <th className="py-3 px-4 font-bold">Waktu Pengajuan</th>
                        <th className="py-3 px-4 font-bold">Nama Karyawan</th>
                        <th className="py-3 px-4 font-bold">Jenis Hak Diminta</th>
                        <th className="py-3 px-4 font-bold">Alasan / Keperluan</th>
                        <th className="py-3 px-4 font-bold">Status</th>
                        {canManage && <th className="py-3 px-4 font-bold text-right">Konfirmasi Admin</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2942]">
                      {hakSementaraList.length === 0 ? (
                        <tr>
                          <td colSpan={canManage ? 6 : 5} className="py-10 text-center text-[#8B9BB4]">
                            Belum ada pengajuan hak akses sementara.
                          </td>
                        </tr>
                      ) : (
                        hakSementaraList.map((item) => {
                          const isUpload = item.jenis_hak === 'upload_layer';
                          const isBusy = processingHakId === item.id;
                          return (
                            <tr key={item.id} className="hover:bg-[#12192B]/70 transition-colors">
                              <td className="py-3 px-4 font-mono text-[11px] text-[#8B9BB4] whitespace-nowrap">
                                {formatWaktuLengkap(item.dibuat_pada)}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-bold text-white">{item.nama_pengguna}</div>
                                <div className="text-[10px] font-mono text-[#8B9BB4]">
                                  ID: {item.email}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${
                                    isUpload
                                      ? 'bg-emerald-500/15 text-[#00D2FF] border-emerald-500/35'
                                      : 'bg-purple-500/15 text-purple-300 border-purple-500/40'
                                  }`}
                                >
                                  {isUpload ? 'Hak Upload Data GIS' : 'Hak Edit Data & Layer'}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-slate-200">
                                {item.alasan || <span className="text-[#8B9BB4] italic">Tidak ada catatan</span>}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                {item.status === 'pending' && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/40">
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                                    <span>Menunggu konfirmasi</span>
                                  </span>
                                )}
                                {item.status === 'disetujui' && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/40">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                                    <span>Disetujui &amp; Aktif</span>
                                  </span>
                                )}
                                {item.status === 'ditolak' && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/40">
                                    <span>Ditolak</span>
                                  </span>
                                )}
                                {item.status === 'dicabut' && (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#12192B]0/20 text-slate-300 border border-slate-500/40">
                                    <span>Dicabut Kembali</span>
                                  </span>
                                )}
                              </td>
                              {canManage && (
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    {item.status === 'pending' && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleConfirmHakSementara(item.id, 'setujui')}
                                          className="px-3 py-1.5 rounded-lg bg-status-success hover:bg-[#059669] text-white font-extrabold text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                                        >
                                          Setujui &amp; Aktifkan
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => handleConfirmHakSementara(item.id, 'tolak')}
                                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/200/30 border border-rose-500/40 text-rose-300 font-bold text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                                        >
                                          Tolak
                                        </button>
                                      </>
                                    )}
                                    {item.status === 'disetujui' && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleConfirmHakSementara(item.id, 'cabut')}
                                        className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/200/30 border border-amber-500/40 text-amber-300 font-bold text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                                      >
                                        Cabut Hak Sementara
                                      </button>
                                    )}
                                    {(item.status === 'ditolak' || item.status === 'dicabut') && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleConfirmHakSementara(item.id, 'setujui')}
                                        className="px-2.5 py-1.5 rounded-lg bg-[#12192B] hover:bg-[#1E2942] border border-[#1E2942] text-[#00D2FF] font-semibold text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                                      >
                                        Aktifkan Kembali
                                      </button>
                                    )}
                                  </div>
                                </td>
                              )}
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

          {/* VIEW 4: MANAJEMEN PENGGUNA */}
          {activeMenu === 'manajemen_pengguna' && canManage && (
            <div className="space-y-5">
              {pendingHakCount > 0 && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-amber-300">
                      Terdapat {pendingHakCount} Permintaan Hak Sementara Karyawan Menunggu Konfirmasi Anda
                    </div>
                    <p className="text-[11px] text-amber-200/80">
                      Karyawan mengajukan izin sementara untuk Upload Data GIS atau Edit Data &amp; Layer.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveMenu('hak_sementara')}
                    className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-white font-extrabold text-xs transition-colors cursor-pointer shrink-0"
                  >
                    Buka Konfirmasi Hak Sementara ({pendingHakCount})
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="p-4 rounded-xl bg-[#0D1322] border border-[#1E2942]">
                  <div className="text-[11px] text-[#8B9BB4] font-semibold">Total Pengguna</div>
                  <div className="text-2xl font-extrabold text-white mt-1 font-mono">
                    {statsSummary.total}
                  </div>
                  <div className="text-[10px] text-[#00D2FF] mt-1">Tersimpan di Database</div>
                </div>
                <div className="p-4 rounded-xl bg-[#0D1322] border border-[#1E2942]">
                  <div className="text-[11px] text-[#8B9BB4] font-semibold">Role Administrator</div>
                  <div className="text-2xl font-extrabold text-[#00D2FF] mt-1 font-mono">
                    {statsSummary.totalAdmin}
                  </div>
                  <div className="text-[10px] text-[#8B9BB4] mt-1">Akses Penuh Sistem</div>
                </div>
                <div className="p-4 rounded-xl bg-[#0D1322] border border-[#1E2942]">
                  <div className="text-[11px] text-[#8B9BB4] font-semibold">Role Karyawan / Staff</div>
                  <div className="text-2xl font-extrabold text-emerald-400 mt-1 font-mono">
                    {statsSummary.totalStaff}
                  </div>
                  <div className="text-[10px] text-[#8B9BB4] mt-1">Akses Sesuai Konfigurasi</div>
                </div>
                <div className="p-4 rounded-xl bg-[#0D1322] border border-[#1E2942]">
                  <div className="text-[11px] text-[#8B9BB4] font-semibold">Status Akun Aktif</div>
                  <div className="text-2xl font-extrabold text-emerald-400 mt-1 font-mono">
                    {statsSummary.totalAktif}
                  </div>
                  <div className="text-[10px] text-[#8B9BB4] mt-1">Dapat masuk ke sistem</div>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1 max-w-md">
                    <IconSearch className="w-4 h-4 text-[#8B9BB4] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama, kode karyawan (EMP-0001), atau nama pengguna…"
                      className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder:text-[#8B9BB4] focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={roleFilter}
                      onChange={(e) => setRoleFilter(e.target.value as 'all' | Peran)}
                      className="bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      <option value="all" className="bg-[#12192B]">Semua Peran</option>
                      {DAFTAR_PERAN.map((r) => (
                        <option key={r} value={r} className="bg-[#12192B]">
                          {PERAN_LABELS[r]}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => fetchAllData()}
                      className="px-3 py-2 rounded-xl bg-[#12192B] hover:bg-[#1E2942] border border-[#1E2942] text-xs text-[#8B9BB4] hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                      title="Muat ulang dari database"
                    >
                      <IconRefresh className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                      <span className="hidden sm:inline">Muat ulang</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto overscroll-x-contain max-w-full rounded-xl border border-[#1E2942]">
                  <table className="w-full min-w-5xl text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#12192B] text-[#8B9BB4] border-b border-[#1E2942] text-[11px]">
                        <th className="py-3 px-4 font-bold">ID &amp; Nama Pengguna</th>
                        <th className="py-3 px-4 font-bold">Nama pengguna</th>
                        <th className="py-3 px-4 font-bold">Peran</th>
                        <th className="py-3 px-4 font-bold">Hak akses fitur</th>
                        <th className="py-3 px-4 font-bold">Status</th>
                        {canManage && <th className="py-3 px-4 font-bold text-right">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2942] bg-[#0D1322]">
                      {loadingData ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-[#8B9BB4]">
                            Memuat data pengguna dari database...
                          </td>
                        </tr>
                      ) : filteredKaryawan.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-[#8B9BB4]">
                            Tidak ada pengguna yang cocok dengan pencarian.
                          </td>
                        </tr>
                      ) : (
                        filteredKaryawan.map((item) => {
                          const isCurrentUser = item.id === user?.id;
                          const perms = normalizeHakAkses(item.hak_akses, item.peran);

                          return (
                            <tr key={item.id} className="hover:bg-[#12192B]/70 transition-colors">
                              <td className="py-3.5 px-4">
                                <div className="flex items-center gap-3">
                                  <div className="w-9 h-9 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-[#00D2FF] font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                                    {item.foto_profil ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={item.foto_profil}
                                        alt={item.nama}
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <span>{item.nama.substring(0, 2).toUpperCase()}</span>
                                    )}
                                  </div>
                                  <div>
                                    <div className="font-bold text-white flex items-center gap-1.5">
                                      <span>{item.nama}</span>
                                      {isCurrentUser && (
                                        <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-emerald-500/15 text-[#00D2FF] border border-emerald-500/40">
                                          Anda
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] font-mono text-[#8B9BB4] mt-0.5">
                                      ID: <span className="text-[#00D2FF]">{item.kode_karyawan}</span> (#{item.id}) · Dibuat {formatTanggal(item.dibuat_pada)}
                                    </div>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3.5 px-4 font-mono text-xs text-slate-200">
                                {item.email}
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="space-y-1">
                                  <span
                                    className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide border ${getPeranBadgeClass(
                                      item.peran
                                    )}`}
                                  >
                                    {getPeranLabel(item.peran)}
                                  </span>
                                  {item.afdeling_nama && (
                                    <div className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                                      <span>{item.afdeling_nama}</span>
                                      {item.kebun_nama && (
                                        <span className="text-[#8B9BB4]">({item.kebun_nama})</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="flex flex-wrap gap-1 max-w-xs">
                                  {PERMISSION_ITEMS.map((p) => {
                                    const enabled = perms[p.key];
                                    return (
                                      <span
                                        key={p.key}
                                        className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                                          enabled
                                            ? 'bg-[#12192B] text-white border-emerald-500/35'
                                            : 'bg-[#12192B] text-[#8B9BB4] border-[#1E2942] line-through'
                                        }`}
                                        title={`${p.title}: ${enabled ? 'Diizinkan' : 'Tidak Diizinkan'}`}
                                      >
                                        {p.shortLabel}
                                      </span>
                                    );
                                  })}
                                </div>
                              </td>

                              <td className="py-3.5 px-4">
                                <button
                                  type="button"
                                  disabled={!canManage || isCurrentUser}
                                  onClick={() => handleToggleStatus(item)}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border transition-colors ${
                                    item.aktif
                                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                                      : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                                  } ${
                                    canManage && !isCurrentUser
                                      ? 'cursor-pointer hover:opacity-85'
                                      : 'cursor-default'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      item.aktif ? 'bg-emerald-400' : 'bg-rose-400'
                                    }`}
                                  />
                                  <span>{item.aktif ? 'Aktif' : 'Nonaktif'}</span>
                                </button>
                              </td>

                              {canManage && (
                                <td className="py-3.5 px-4 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(item)}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#12192B] hover:bg-[#1E2942] border border-[#1E2942] hover:border-emerald-500/40 text-[#00D2FF] text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                    >
                                      <IconPencil className="w-3 h-3" />
                                      <span>Edit Akses</span>
                                    </button>
                                    {!isCurrentUser && (
                                      <button
                                        type="button"
                                        onClick={() => setDeleteTarget(item)}
                                        className="p-1.5 rounded-lg bg-[#12192B] hover:bg-rose-500/200/20 border border-[#1E2942] hover:border-rose-500/40 text-[#8B9BB4] hover:text-rose-400 transition-colors cursor-pointer"
                                        title={`Hapus akun ${item.nama}`}
                                      >
                                        <IconTrash className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              )}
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

          {/* VIEW 5: CREATE ACCOUNT */}
          {activeMenu === 'create_account' && canManage && (
            <form
              onSubmit={handleCreateAccount}
              className="grid grid-cols-1 lg:grid-cols-12 gap-5"
              noValidate
            >
              {/* Kolom Kiri: Data Utama Akun */}
              <div className="lg:col-span-5 p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-4.5 h-fit shadow-sm">
                <div className="border-b border-[#1E2942] pb-3">
                  <h2 className="text-base font-extrabold text-white">Buat Akun Pengguna Baru</h2>
                  <p className="text-xs text-[#8B9BB4] mt-0.5">
                    Bebas menggunakan ID atau Username apa saja tanpa wajib format Google/Gmail.
                  </p>
                </div>

                {/* Upload Foto Profil */}
                <div className="p-3.5 rounded-xl bg-[#10192A] border border-[#1E2942] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-13 h-13 rounded-full bg-linear-to-tr from-emerald-500/20 to-sky-500/20 border-2 border-emerald-400/50 text-[#00D2FF] font-extrabold text-base flex items-center justify-center overflow-hidden shrink-0 shadow-md">
                      {newFotoProfil ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={newFotoProfil}
                          alt="Preview Foto Profil"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{newNama ? newNama.substring(0, 2).toUpperCase() : 'FP'}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white">Foto Profil (Opsional)</div>
                      <div className="text-xs text-[#8B9BB4] mt-0.5">Format JPG, PNG, atau WebP</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={createPhotoInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const dataUrl = await resizeImageToAvatarDataUrl(file);
                          setNewFotoProfil(dataUrl);
                        } catch (err) {
                          setBanner({ type: 'error', text: (err as Error).message });
                        }
                      }}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => createPhotoInputRef.current?.click()}
                      className="px-3 py-2 rounded-xl bg-[#1A263D] hover:bg-[#233554] border border-[#2A3C5E] text-xs font-bold text-[#00D2FF] flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <IconCamera className="w-4 h-4" />
                      <span>Upload</span>
                    </button>
                    {newFotoProfil && (
                      <button
                        type="button"
                        onClick={() => setNewFotoProfil(null)}
                        className="p-2 rounded-xl bg-[#1A263D] hover:bg-rose-500/200/20 border border-[#2A3C5E] text-[#8B9BB4] hover:text-rose-400 cursor-pointer transition-colors"
                        title="Hapus foto"
                      >
                        <IconTrash className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-200 uppercase tracking-wide mb-1.5">
                    Nama / Username Pengguna <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={newNama}
                    onChange={(e) => setNewNama(e.target.value)}
                    placeholder="Contoh: karyawan, budi_santoso, atau nama bebas"
                    style={{ colorScheme: 'dark' }}
                    className="w-full bg-[#10192A] border border-[#23334D] focus:border-[#00D2FF] focus:ring-1 focus:ring-[#00D2FF]/40 rounded-xl px-3.5 py-2.5 text-sm font-medium text-white placeholder:text-[#566680] focus:outline-none transition-all"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-200 uppercase tracking-wide mb-1.5">
                    ID / Email Masuk
                  </label>
                  <input
                    type="text"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="Contoh: karyawan123, EMP-02, atau ID bebas"
                    style={{ colorScheme: 'dark' }}
                    className="w-full bg-[#10192A] border border-[#23334D] focus:border-[#00D2FF] focus:ring-1 focus:ring-[#00D2FF]/40 rounded-xl px-3.5 py-2.5 text-sm font-medium text-white placeholder:text-[#566680] focus:outline-none transition-all"
                  />
                  <p className="text-xs text-[#8B9BB4] mt-1">
                    Bebas menggunakan ID atau username apa saja untuk login.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-200 uppercase tracking-wide mb-1.5">
                    Password Akun <span className="text-rose-400">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Minimal 4 karakter"
                      style={{ colorScheme: 'dark' }}
                      className="w-full bg-[#10192A] border border-[#23334D] focus:border-[#00D2FF] focus:ring-1 focus:ring-[#00D2FF]/40 rounded-xl pl-3.5 pr-11 py-2.5 text-sm font-medium text-white placeholder:text-[#566680] focus:outline-none transition-all"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((p) => !p)}
                      className="absolute right-3 p-1 text-[#8B9BB4] hover:text-white cursor-pointer"
                    >
                      {showNewPassword ? (
                        <IconEye className="w-4 h-4" />
                      ) : (
                        <IconEyeOff className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-slate-200 uppercase tracking-wide mb-1.5">
                      Pilih Role
                    </label>
                    <select
                      value={newPeran}
                      onChange={(e) => handleSelectNewRole(e.target.value as Peran)}
                      style={{ colorScheme: 'dark' }}
                      className="w-full bg-[#10192A] border border-[#23334D] focus:border-[#00D2FF] focus:ring-1 focus:ring-[#00D2FF]/40 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none cursor-pointer transition-all"
                    >
                      {DAFTAR_PERAN.map((r) => (
                        <option key={r} value={r} className="bg-[#10192A] text-white">
                          {PERAN_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-200 uppercase tracking-wide mb-1.5">
                      Status Akun
                    </label>
                    <select
                      value={newAktif ? 'aktif' : 'nonaktif'}
                      onChange={(e) => setNewAktif(e.target.value === 'aktif')}
                      style={{ colorScheme: 'dark' }}
                      className="w-full bg-[#10192A] border border-[#23334D] focus:border-[#00D2FF] focus:ring-1 focus:ring-[#00D2FF]/40 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white focus:outline-none cursor-pointer transition-all"
                    >
                      <option value="aktif" className="bg-[#10192A] text-white">Aktif (Dapat Masuk)</option>
                      <option value="nonaktif" className="bg-[#10192A] text-white">Nonaktif</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2">
                  <label className="block text-xs font-bold text-slate-200 uppercase tracking-wide mb-1.5">
                    Penugasan Wilayah Afdeling (Khusus Mandor Lapangan)
                  </label>
                  <select
                    value={newAfdelingId}
                    onChange={(e) => setNewAfdelingId(e.target.value)}
                    style={{ colorScheme: 'dark' }}
                    className="w-full bg-[#10192A] border border-[#23334D] focus:border-[#00D2FF] focus:ring-1 focus:ring-[#00D2FF]/40 rounded-xl px-3.5 py-2.5 text-sm font-medium text-white focus:outline-none cursor-pointer transition-all"
                  >
                    <option value="" className="bg-[#10192A] text-white">-- Akses Bebas / Lintas Unit (Bukan Mandor Khusus) --</option>
                    {afdelingList.map((afd) => {
                      const kbn = kebunList.find((k) => k.id === afd.kebun_id);
                      return (
                        <option key={afd.id} value={afd.id} className="bg-[#10192A] text-white">
                          {afd.nama_afdeling} ({kbn?.nama_kebun || 'Kebun ID ' + afd.kebun_id})
                        </option>
                      );
                    })}
                  </select>
                  <p className="text-xs text-[#8B9BB4] mt-1.5">
                    Jika akun mandor dikunci ke 1 afdeling, peta GIS otomatis zoom dan membatasi data hanya pada afdeling tersebut.
                  </p>
                </div>
              </div>

              {/* Kolom Kanan: Pengaturan Hak Akses Fitur GIS */}
              <div className="lg:col-span-7 p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] flex flex-col justify-between space-y-5 shadow-sm">
                <div className="space-y-4">
                  <div className="border-b border-[#1E2942] pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-extrabold text-white">Pengaturan Hak Akses Fitur GIS</h2>
                      <p className="text-xs text-[#8B9BB4] mt-0.5">
                        Otomatis menyesuaikan Role ({getPeranLabel(newPeran)}), atau sesuaikan manual.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setNewHakAkses({ ...DEFAULT_HAK_AKSES_ADMIN })}
                        className="px-3 py-1.5 rounded-xl bg-[#1A263D] hover:bg-[#233554] border border-[#2A3C5E] text-xs font-bold text-[#00D2FF] cursor-pointer transition-colors"
                      >
                        Aktifkan Semua
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewHakAkses({ ...DEFAULT_HAK_AKSES_KARYAWAN })}
                        className="px-3 py-1.5 rounded-xl bg-[#1A263D] hover:bg-[#233554] border border-[#2A3C5E] text-xs font-bold text-[#8B9BB4] hover:text-white cursor-pointer transition-colors"
                      >
                        Default Staff
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {PERMISSION_ITEMS.map((perm) => {
                      const checked = newHakAkses[perm.key];
                      return (
                        <div
                          key={perm.key}
                          onClick={() =>
                            setNewHakAkses((prev) => ({
                              ...prev,
                              [perm.key]: !prev[perm.key],
                            }))
                          }
                          className="p-4 rounded-xl bg-[#10192A] border border-[#1E2942] hover:border-[#00D2FF]/40 transition-all flex items-center justify-between gap-4 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white">{perm.title}</div>
                            <div className="text-xs text-[#8B9BB4] mt-0.5 leading-relaxed">
                              {perm.description}
                            </div>
                          </div>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={checked}
                            onClick={(e) => {
                              e.stopPropagation();
                              setNewHakAkses((prev) => ({
                                ...prev,
                                [perm.key]: !prev[perm.key],
                              }));
                            }}
                            className={`w-12 h-6.5 rounded-full p-0.5 transition-colors duration-200 shrink-0 flex items-center cursor-pointer ${
                              checked
                                ? 'bg-emerald-500 shadow-sm shadow-emerald-500/50 justify-end'
                                : 'bg-[#1E2942] justify-start'
                            }`}
                          >
                            <span className="w-5.5 h-5.5 rounded-full bg-white shadow-md transition-transform" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#1E2942] flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveMenu('manajemen_pengguna')}
                    className="px-5 py-2.5 rounded-xl bg-[#1A263D] hover:bg-[#233554] border border-[#2A3C5E] text-xs font-bold text-[#8B9BB4] hover:text-white transition-colors cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={creating || !canManage}
                    className="px-6 py-2.5 rounded-xl bg-linear-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-extrabold text-sm shadow-lg shadow-emerald-950/60 flex items-center gap-2 cursor-pointer transition-all disabled:opacity-50"
                  >
                    <IconCheck className="w-4 h-4" />
                    <span>{creating ? 'Menyimpan ke Database...' : 'Simpan & Buat Akun'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* VIEW 6: LOG AUDIT AKTIVITAS SISTEM */}
          {activeMenu === 'log_audit' && canManage && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#0D1322] border border-[#1E2942] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <IconSearch className="w-4 h-4 text-[#8B9BB4] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Cari nama pengguna, aktivitas (upload, hapus, login), atau keterangan..."
                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder:text-[#8B9BB4] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={auditCategory}
                    onChange={(e) => setAuditCategory(e.target.value)}
                    className="bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    <option value="all" className="bg-[#12192B]">Semua Jenis Aktivitas</option>
                    <option value="upload" className="bg-[#12192B]">Upload Data GIS</option>
                    <option value="delete" className="bg-[#12192B]">Penghapusan Data</option>
                    <option value="kebun" className="bg-[#12192B]">Data Kebun &amp; Layer</option>
                    <option value="account" className="bg-[#12192B]">Manajemen Pengguna</option>
                    <option value="auth" className="bg-[#12192B]">Masuk dan sesi</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => fetchAllData()}
                    className="px-3 py-2 rounded-xl bg-[#12192B] hover:bg-[#1E2942] border border-[#1E2942] text-xs text-[#8B9BB4] hover:text-white flex items-center gap-1.5 cursor-pointer"
                  >
                    <IconRefresh className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                    <span>Refresh</span>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-[#0D1322] border border-[#1E2942] overflow-hidden min-w-0">
                <div className="overflow-x-auto overscroll-x-contain max-w-full">
                  <table className="w-full min-w-176 text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#12192B] text-[#8B9BB4] border-b border-[#1E2942] text-[11px]">
                        <th className="py-3 px-4 font-bold">Waktu Kejadian</th>
                        <th className="py-3 px-4 font-bold">Pelaku (Admin / Karyawan)</th>
                        <th className="py-3 px-4 font-bold">Kategori Aktivitas</th>
                        <th className="py-3 px-4 font-bold">Rincian Kegiatan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2942]">
                      {filteredAuditLogs.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-10 text-center text-[#8B9BB4]">
                            Belum ada catatan log audit yang cocok dengan filter.
                          </td>
                        </tr>
                      ) : (
                        filteredAuditLogs.map((log) => {
                          const badge = classifyAuditBadge(log.aktivitas);
                          return (
                            <tr key={log.id} className="hover:bg-[#12192B]/70 transition-colors">
                              <td className="py-3 px-4 font-mono text-[11px] text-[#8B9BB4] whitespace-nowrap">
                                {formatWaktuLengkap(log.dibuat_pada)}
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-white">{log.nama_pengguna}</span>
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                                      log.role === 'admin'
                                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35'
                                        : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                    }`}
                                  >
                                    {log.role === 'admin' ? 'Admin' : 'Karyawan'}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-md text-[10px] font-bold border ${badge.className}`}
                                >
                                  {badge.label}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-slate-200">
                                {log.keterangan || `Melakukan aktivitas ${log.aktivitas}`}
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

          {/* VIEW 7: BACKUP & RIWAYAT */}
          {activeMenu === 'backup_riwayat' && canAccessBackup && (
            <SettingsModal
              isOpen={true}
              embedded={true}
              initialTab="backup"
              onDataChanged={() => fetchAllData()}
            />
          )}
        </div>
          </div>
        )}
      </main>

      {/* MODAL TAMBAH / EDIT UNIT KEBUN */}
      <AnimatePresence>
        {showAddKebunModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="portal-workspace fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: 'spring', visualDuration: 0.38, bounce: 0.14 }}
              className="w-full max-w-lg max-h-[92dvh] bg-[#0D1322] border border-[#1E2942] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-y-auto text-white"
            >
            <div className="px-5 py-4 bg-[#12192B] border-b border-[#1E2942] flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                {editingKebun ? `Edit Data Kebun: ${editingKebun.nama_kebun}` : 'Tambah Unit Kebun Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddKebunModal(false)}
                className="p-1.5 rounded-lg bg-[#12192B] hover:bg-[#1E2942] text-[#8B9BB4] hover:text-white cursor-pointer"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveKebun} className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Nama Unit Kebun *
                  </label>
                  <input
                    type="text"
                    value={formNamaKebun}
                    onChange={(e) => setFormNamaKebun(e.target.value)}
                    placeholder="Contoh: Kebun Bakalan"
                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Kode Kebun *
                  </label>
                  <input
                    type="text"
                    value={formKodeKebun}
                    onChange={(e) => setFormKodeKebun(e.target.value)}
                    placeholder="Contoh: KBN-BKL-01"
                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Perusahaan / Puslit Induk
                  </label>
                  <select
                    value={formPerusahaanKebun}
                    onChange={(e) => setFormPerusahaanKebun(e.target.value)}
                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  >
                    {RPN_ENTITY_OPTIONS.map((p) => (
                      <option key={p} value={p} className="bg-[#12192B]">
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Komoditas Kebun
                  </label>
                  <input
                    type="text"
                    value={formKomoditasKebun}
                    onChange={(e) => setFormKomoditasKebun(e.target.value)}
                    placeholder="Contoh: Tebu, Teh, Kelapa Sawit"
                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Provinsi *
                  </label>
                  <select
                    value={formProvinsiKebun}
                    onChange={(e) => setFormProvinsiKebun(e.target.value)}
                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  >
                    {PROVINSI_INDONESIA.map((prov) => (
                      <option key={prov} value={prov} className="bg-[#12192B]">
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Lokasi (Kabupaten / Kota)
                  </label>
                  <input
                    type="text"
                    value={formKabupatenKebun}
                    onChange={(e) => setFormKabupatenKebun(e.target.value)}
                    placeholder="Contoh: Kabupaten Asahan / Pasuruan"
                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#1E2942] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowAddKebunModal(false)}
                  className="px-4 py-2 rounded-xl bg-[#12192B] hover:bg-[#1E2942] text-xs font-semibold text-[#8B9BB4] hover:text-white cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingKebun}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500/200 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingKebun ? 'Menyimpan...' : 'Simpan Data Kebun'}
                </button>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL EDIT AKUN & HAK AKSES */}
      <AnimatePresence>
        {editTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="portal-workspace fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: 'spring', visualDuration: 0.38, bounce: 0.14 }}
              className="w-full max-w-2xl max-h-[92dvh] bg-[#0D1322] border border-[#1E2942] rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-y-auto text-white"
            >
            <div className="px-5 py-4 bg-[#12192B] border-b border-[#1E2942] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Edit Akun &amp; Hak Akses: {editTarget.nama} ({editTarget.kode_karyawan})
                </h3>
                <p className="text-[11px] text-[#8B9BB4]">
                  Perubahan langsung diperbarui pada tabel <code className="text-[#00D2FF]">pengguna</code> di database.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1.5 rounded-lg bg-[#12192B] hover:bg-[#1E2942] text-[#8B9BB4] hover:text-white cursor-pointer"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4 max-h-[82dvh] overflow-y-auto">
              <div className="p-3 rounded-xl bg-[#12192B] border border-[#1E2942] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-[#00D2FF] font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                    {editFotoProfil ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={editFotoProfil}
                        alt={editNama}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{editNama ? editNama.substring(0, 2).toUpperCase() : 'FA'}</span>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-white">Foto Profil Akun</div>
                    <div className="text-[10px] text-[#8B9BB4]">
                      Ditampilkan pada tombol profil header &amp; daftar pengguna
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={editPhotoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const dataUrl = await resizeImageToAvatarDataUrl(file);
                        setEditFotoProfil(dataUrl);
                      } catch (err) {
                        setBanner({ type: 'error', text: (err as Error).message });
                      }
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => editPhotoInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-lg bg-[#0D1322] hover:bg-[#1E2942] border border-[#1E2942] hover:border-emerald-500/40 text-[11px] font-semibold text-[#00D2FF] flex items-center gap-1 cursor-pointer"
                  >
                    <IconCamera className="w-3.5 h-3.5" />
                    <span>Ganti Foto</span>
                  </button>
                  {editFotoProfil && (
                    <button
                      type="button"
                      onClick={() => setEditFotoProfil(null)}
                      className="p-1.5 rounded-lg bg-[#0D1322] hover:bg-rose-500/200/20 border border-[#1E2942] text-[#8B9BB4] hover:text-rose-400 cursor-pointer"
                      title="Hapus foto profil"
                    >
                      <IconTrash className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Nama / Username Pengguna
                  </label>
                  <input
                    type="text"
                    value={editNama}
                    onChange={(e) => setEditNama(e.target.value)}
                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Nama pengguna untuk masuk
                  </label>
                  <input
                    type="text"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Role Akun
                  </label>
                  <select
                    value={editPeran}
                    onChange={(e) => {
                      const nextRole = e.target.value as Peran;
                      setEditPeran(nextRole);
                      setEditHakAkses(getDefaultHakAksesByPeran(nextRole));
                    }}
                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                  >
                    {DAFTAR_PERAN.map((r) => (
                      <option key={r} value={r} className="bg-[#12192B]">
                        {PERAN_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Penugasan Afdeling (Khusus Mandor)
                  </label>
                  <select
                    value={editAfdelingId}
                    onChange={(e) => setEditAfdelingId(e.target.value)}
                    className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-[#12192B]">-- Akses Bebas / Lintas Unit --</option>
                    {afdelingList.map((afd) => {
                      const kbn = kebunList.find((k) => k.id === afd.kebun_id);
                      return (
                        <option key={afd.id} value={afd.id} className="bg-[#12192B]">
                          {afd.nama_afdeling} ({kbn?.nama_kebun || 'Kebun ID ' + afd.kebun_id})
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-200 mb-1">
                    Reset Password (Opsional)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showEditPassword ? 'text' : 'password'}
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                      placeholder="Kosongkan jika tidak diubah"
                      className="w-full bg-[#12192B] border border-[#1E2942] focus:border-[#00D2FF] rounded-xl pl-3 pr-9 py-2 text-xs text-white placeholder:text-[#8B9BB4] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowEditPassword((p) => !p)}
                      className="absolute right-2.5 text-[#8B9BB4] hover:text-white cursor-pointer"
                    >
                      {showEditPassword ? (
                        <IconEye className="w-4 h-4" />
                      ) : (
                        <IconEyeOff className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="text-xs font-bold text-white">Hak Akses Fitur GIS</div>
                <div className="divide-y divide-[#1E2942] rounded-xl border border-[#1E2942] bg-[#12192B]">
                  {PERMISSION_ITEMS.map((perm) => {
                    const checked = editHakAkses[perm.key];
                    return (
                      <div
                        key={perm.key}
                        onClick={() =>
                          setEditHakAkses((prev) => ({
                            ...prev,
                            [perm.key]: !prev[perm.key],
                          }))
                        }
                        className="p-3 flex items-center justify-between gap-3 hover:bg-[#12192B]/70 cursor-pointer"
                      >
                        <div>
                          <div className="text-xs font-semibold text-white">{perm.title}</div>
                          <div className="text-[10px] text-[#8B9BB4]">{perm.description}</div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditHakAkses((prev) => ({
                              ...prev,
                              [perm.key]: !prev[perm.key],
                            }));
                          }}
                          className={`w-10 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center cursor-pointer ${
                            checked
                              ? 'bg-emerald-600 justify-end'
                              : 'bg-[#12192B] border border-[#1E2942] justify-start'
                          }`}
                        >
                          <span
                            className={`w-4 h-4 rounded-full ${
                              checked ? 'bg-emerald-600' : 'bg-slate-400'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-[#1E2942] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-xl bg-[#12192B] hover:bg-[#1E2942] text-xs font-semibold text-[#8B9BB4] hover:text-white cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500/200 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL KONFIRMASI HAPUS AKUN */}
      <AnimatePresence>
        {deleteTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="portal-workspace fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: 'spring', visualDuration: 0.38, bounce: 0.14 }}
              className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-[#0D1322] border border-[#1E2942] rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 space-y-4"
            >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-400 flex items-center justify-center shrink-0">
                <IconTrash className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Hapus Akun Pengguna?</h3>
                <p className="text-xs text-[#8B9BB4] mt-1 leading-relaxed">
                  Anda akan menghapus akun <strong className="text-white">{deleteTarget.nama}</strong> ({deleteTarget.email}) dengan ID{' '}
                  <strong className="text-[#00D2FF]">{deleteTarget.kode_karyawan}</strong> dari database.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-[#12192B] hover:bg-[#1E2942] text-xs font-semibold text-[#8B9BB4] hover:text-white cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500/200 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus Akun'}
              </button>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function DashboardManagementPage() {
  return (
    <AuthProvider>
      <DashboardContent />
    </AuthProvider>
  );
}
