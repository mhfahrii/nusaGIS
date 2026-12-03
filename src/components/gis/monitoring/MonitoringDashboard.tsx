'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AnimatePresence } from 'motion/react';
import Link from 'next/link';
import { useAuth } from '@/components/AuthProvider';
import { hasPermission } from '@/types/auth';
import { MonitoringHeader } from './MonitoringHeader';
import { MonitoringSidebar } from './MonitoringSidebar';
import { MonitoringRightPanel, type MonitoringContextMode } from './MonitoringRightPanel';
import type { CatatanAktivitasBlok, LaporanKendalaLapangan } from '@/types/perkebunan';
import { BlockDetailPopup } from './BlockDetailPopup';
import { MonitoringMap, type CompanyLocationPin, type MapBlokFeature } from './MonitoringMap';
import type { DropdownOption } from './CustomFilterDropdown';
import { GisUploadModal } from './GisUploadModal';
import SettingsModal from './SettingsModal';
import { IconFilter } from '../GisIcons';
import { IconMap, IconDashboard } from '@/components/icons';
import { DEFAULT_PERUSAHAAN, matchPerusahaanFilter } from '@/lib/gis/rpnEntities';
import { matchWilayahFilter } from '@/lib/gis/wilayah';
import type { LayerPeta, LayerRaster, MonitoringStats } from '@/types/gis';
import type { RiskTier } from '@/lib/gis/rcaEngine';

interface KebunItem {
  id: number;
  kode_kebun: string;
  nama_kebun: string;
  perusahaan?: string | null;
  wilayah: string | null;
  provinsi?: string | null;
  kabupaten_kota?: string | null;
}

interface AfdelingItem {
  id: number;
  kebun_id: number;
  kode_afdeling: string;
  nama_afdeling: string;
}

// BIGINT dari PostgreSQL tiba sebagai string, jadi selalu dibandingkan lewat Number().
interface MasterBlokItem {
  id: number | string;
  kebun_id: number | string;
  afdeling_id: number | string | null;
  kode_blok: string;
  nama_blok: string;
}

/** "Blok A-01", "a01", "A 01" dianggap blok yang sama saat mencocokkan poligon dengan master data. */
function normBlokName(s: string): string {
  return s.toLowerCase().replace(/^blok\s*/, '').replace(/[^a-z0-9]/g, '');
}

function normText(s?: string | null): string {
  return (s || '').trim().toLowerCase();
}

function computeUnionBbox(layerList: LayerPeta[]): [number, number, number, number] | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;

  for (const l of layerList) {
    if (!l.bbox || l.bbox.length !== 4) continue;
    const [w, s, e, n] = l.bbox;
    if (
      !Number.isFinite(w) ||
      !Number.isFinite(s) ||
      !Number.isFinite(e) ||
      !Number.isFinite(n) ||
      Math.abs(w) > 180 ||
      Math.abs(e) > 180 ||
      Math.abs(s) > 90 ||
      Math.abs(n) > 90
    ) {
      continue;
    }
    minX = Math.min(minX, w);
    minY = Math.min(minY, s);
    maxX = Math.max(maxX, e);
    maxY = Math.max(maxY, n);
    found = true;
  }

  return found ? [minX, minY, maxX, maxY] : null;
}

export interface SharedPortalFilters {
  perusahaan: string;
  wilayah: string;
  kebunId: number | null;
  afdelingId: number | null;
  layerId: number | null;
  featureId: number | null;
}

export interface MonitoringDashboardProps {
  /** Ditanam di portal satu halaman (sidebar navigasi utama di luar komponen ini) */
  embedded?: boolean;
  onOpenAnalisa?: () => void;
  onOpenHakAkses?: () => void;
  isUploadModalOpen?: boolean;
  onUploadModalOpenChange?: (open: boolean) => void;
  sharedFilters?: SharedPortalFilters;
  onSharedFiltersChange?: (next: SharedPortalFilters) => void;
  /** Layer tematik awal saat dibuka dari sub-menu Monitoring tertentu */
  initialMapLayer?: 'produktivitas' | 'kesehatan';
  /** Permintaan fokus/zoom poligon dari tabel pembahasan di bawah peta */
  externalFocusRequest?: { featureId: number; layerId?: number | null; nonce: number } | null;
  /** Mode konteks sidebar kanan agar isi tiap sub-monitoring spesifik */
  monitoringMode?: MonitoringContextMode;
  catatanList?: CatatanAktivitasBlok[];
  kendalaList?: LaporanKendalaLapangan[];
}

export function MonitoringDashboard({
  embedded = false,
  onOpenAnalisa,
  onOpenHakAkses,
  isUploadModalOpen: isUploadModalOpenProp,
  onUploadModalOpenChange,
  sharedFilters,
  onSharedFiltersChange,
  initialMapLayer = 'produktivitas',
  externalFocusRequest = null,
  monitoringMode = 'overview',
  catatanList = [],
  kendalaList = [],
}: MonitoringDashboardProps = {}) {
  const { user, loading: authLoading } = useAuth();
  const shellHeight = embedded ? 'h-full min-h-0' : 'h-dvh';
  const isMandorLocked = Boolean(user && user.peran !== 'admin' && (user.afdeling_id || user.kebun_id));
  const lockedAfdelingId = isMandorLocked && user?.afdeling_id ? Number(user.afdeling_id) : null;
  const canViewMap = hasPermission(user, 'lihat_peta');
  const canUpload = hasPermission(user, 'upload_layer');
  const canEdit = isMandorLocked ? true : hasPermission(user, 'edit_data');
  // Sesuai keputusan keamanan: Tombol Hapus Layer & Hapus Blok disembunyikan total untuk akun Mandor
  const canDelete = isMandorLocked ? false : hasPermission(user, 'hapus_data');

  // Panel toggles (desktop floating filter starts collapsed so map is maximally wide)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(true);
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'filter' | 'kpi'>('none');
  const [internalUploadModalOpen, setInternalUploadModalOpen] = useState(false);
  const isUploadModalOpen = isUploadModalOpenProp !== undefined ? isUploadModalOpenProp : internalUploadModalOpen;
  const setIsUploadModalOpen = (open: boolean) => {
    if (onUploadModalOpenChange) onUploadModalOpenChange(open);
    setInternalUploadModalOpen(open);
  };
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [deletedCount, setDeletedCount] = useState<number>(0);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Time & Period state
  const selectedYear = '2026';
  const selectedMonth = 'November';

  // Master lists
  const [kebunList, setKebunList] = useState<KebunItem[]>([]);
  const [afdelingList, setAfdelingList] = useState<AfdelingItem[]>([]);
  const [rawLayers, setRawLayers] = useState<LayerPeta[]>([]);
  const [rasterLayers, setRasterLayers] = useState<LayerRaster[]>([]);
  const [stats, setStats] = useState<MonitoringStats | null>(null);

  // Filter states (diinisialisasi dari sharedFilters agar nyangkut 2 arah dengan Dashboard Statistik)
  const [selectedPerusahaan, setSelectedPerusahaan] = useState(sharedFilters?.perusahaan ?? '');
  const [selectedWilayah, setSelectedWilayah] = useState(sharedFilters?.wilayah ?? '');
  const [selectedKebunId, setSelectedKebunId] = useState<number | null>(sharedFilters?.kebunId ?? null);
  const [selectedAfdelingId, setSelectedAfdelingId] = useState<number | null>(sharedFilters?.afdelingId ?? null);

  // Active map and selection states
  const [selectedLayerId, setSelectedLayerId] = useState<number | null>(sharedFilters?.layerId ?? null);
  const [selectedFeatureId, setSelectedFeatureId] = useState<number | null>(sharedFilters?.featureId ?? null);

  // Sinkronkan setiap perubahan filter peta ke parent portal (Dashboard Statistik)
  useEffect(() => {
    onSharedFiltersChange?.({
      perusahaan: selectedPerusahaan,
      wilayah: selectedWilayah,
      kebunId: selectedKebunId,
      afdelingId: selectedAfdelingId,
      layerId: selectedLayerId,
      featureId: selectedFeatureId,
    });
  }, [
    selectedPerusahaan,
    selectedWilayah,
    selectedKebunId,
    selectedAfdelingId,
    selectedLayerId,
    selectedFeatureId,
    onSharedFiltersChange,
  ]);
  const [fitBoundsTarget, setFitBoundsTarget] = useState<[number, number, number, number] | null>(null);
  const [dataRevision, setDataRevision] = useState(0);

  // Layer Tematik Aktif (Produktivitas = utama | Kesehatan), Status Terpilih (Legenda & Sidebar Kanan), & 2 Filter Status Independen
  const [activeMapLayer, setActiveMapLayer] = useState<'produktivitas' | 'kesehatan'>(initialMapLayer);
  const [selectedRiskFilter, setSelectedRiskFilter] = useState<RiskTier | 'all'>('all');
  const [filterProdStatus, setFilterProdStatus] = useState<string>('');
  const [filterHealthStatus, setFilterHealthStatus] = useState<string>('');

  // Filter Blok: poligon yang tampil di peta (utama) + master blok database (pelengkap)
  const [mapBlokFeatures, setMapBlokFeatures] = useState<MapBlokFeature[]>([]);
  const [masterBlokList, setMasterBlokList] = useState<MasterBlokItem[]>([]);
  const [selectedMasterBlokId, setSelectedMasterBlokId] = useState<number | null>(null);
  const [focusFeatureRequest, setFocusFeatureRequest] = useState<{ featureId: number; nonce: number } | null>(null);

  // Sinkronkan layer awal saat berpindah antar sub-menu Monitoring (misal Produksi -> Kesehatan)
  useEffect(() => {
    const t = setTimeout(() => {
      setActiveMapLayer(initialMapLayer);
      setSelectedRiskFilter('all');
    }, 0);
    return () => clearTimeout(t);
  }, [initialMapLayer]);

  // Sinkronkan permintaan zoom/fokus poligon dari klik blok di pembahasan bawah peta
  useEffect(() => {
    if (!externalFocusRequest) return;
    const t = setTimeout(() => {
      if (externalFocusRequest.layerId) {
        setSelectedLayerId(externalFocusRequest.layerId);
      }
      setSelectedFeatureId(externalFocusRequest.featureId);
      setFocusFeatureRequest({
        featureId: externalFocusRequest.featureId,
        nonce: externalFocusRequest.nonce,
      });
    }, 0);
    return () => clearTimeout(t);
  }, [externalFocusRequest]);

  // Sinkronkan perubahan filter dari MonitoringGlobalFilterBar (di bawah peta) ke state peta
  useEffect(() => {
    if (!sharedFilters) return;
    const t = setTimeout(() => {
      setSelectedPerusahaan((prev) => (prev !== sharedFilters.perusahaan ? sharedFilters.perusahaan : prev));
      setSelectedWilayah((prev) => (prev !== sharedFilters.wilayah ? sharedFilters.wilayah : prev));
      setSelectedKebunId((prev) => (prev !== sharedFilters.kebunId ? sharedFilters.kebunId : prev));
      setSelectedAfdelingId((prev) => (prev !== sharedFilters.afdelingId ? sharedFilters.afdelingId : prev));
      if (sharedFilters.layerId !== null) {
        setSelectedLayerId((prev) => (prev !== sharedFilters.layerId ? sharedFilters.layerId : prev));
      }
    }, 0);
    return () => clearTimeout(t);
  }, [sharedFilters]);

  useEffect(() => {
    if (!selectedKebunId) return;
    const controller = new AbortController();
    fetch(`/api/blok?kebun_id=${selectedKebunId}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) setMasterBlokList(json.data || []);
      })
      .catch((err) => {
        if ((err as Error)?.name !== 'AbortError') console.error('Failed to load master blok:', err);
      });
    return () => controller.abort();
  }, [selectedKebunId, dataRevision]);

  // 1. Refresh seluruh master data (kebun, afdeling, layers, rasters, stats, history) setelah mutasi data
  const refreshStatsAndLayers = useCallback(async () => {
    try {
      const params: string[] = [];
      if (selectedKebunId) params.push(`kebun_id=${selectedKebunId}`);
      else {
        if (selectedWilayah) params.push(`wilayah=${encodeURIComponent(selectedWilayah)}`);
        if (selectedPerusahaan) params.push(`perusahaan=${encodeURIComponent(selectedPerusahaan)}`);
      }
      if (selectedLayerId) params.push(`layer_id=${selectedLayerId}`);
      const statsQuery = params.length > 0 ? `?${params.join('&')}` : '';

      const [kRes, aRes, lRes, rRes, sRes, hRes] = await Promise.all([
        fetch('/api/kebun'),
        fetch('/api/afdeling'),
        fetch('/api/gis/layers'),
        fetch('/api/gis/rasters'),
        fetch(`/api/stats${statsQuery}`),
        fetch('/api/gis/history'),
      ]);
      if (kRes.ok) {
        const kj = await kRes.json();
        setKebunList(kj.data || []);
      }
      if (aRes.ok) {
        const aj = await aRes.json();
        setAfdelingList(aj.data || []);
      }
      if (lRes.ok) {
        const lj = await lRes.json();
        setRawLayers(lj.data || []);
      }
      if (rRes.ok) {
        const rj = await rRes.json();
        setRasterLayers(rj.data || []);
      }
      if (sRes.ok) {
        const sj = await sRes.json();
        setStats(sj.data || null);
      }
      if (hRes.ok) {
        const hj = await hRes.json();
        if (hj.status === 'success' && hj.data?.counts) {
          setDeletedCount(hj.data.counts.total_deleted || 0);
        }
      }
    } catch (err) {
      console.error('Failed to refresh layers and stats:', err);
    }
  }, [selectedPerusahaan, selectedWilayah, selectedKebunId, selectedLayerId]);

  // Reaktif perbarui statistik KPI saat filter Perusahaan, Wilayah, Kebun, atau Layer berubah (dengan AbortController standar ArcGIS Web SDK)
  useEffect(() => {
    const controller = new AbortController();
    async function updateStats() {
      try {
        const params: string[] = [];
        if (selectedKebunId) params.push(`kebun_id=${selectedKebunId}`);
        else {
          if (selectedWilayah) params.push(`wilayah=${encodeURIComponent(selectedWilayah)}`);
          if (selectedPerusahaan) params.push(`perusahaan=${encodeURIComponent(selectedPerusahaan)}`);
        }
        if (selectedLayerId) params.push(`layer_id=${selectedLayerId}`);
        const statsQuery = params.length > 0 ? `?${params.join('&')}` : '';
        const sRes = await fetch(`/api/stats${statsQuery}`, {
          signal: controller.signal,
        });
        if (sRes.ok && !controller.signal.aborted) {
          const sj = await sRes.json();
          if (!controller.signal.aborted) {
            setStats(sj.data || null);
          }
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        console.error('Failed to update stats:', err);
      }
    }
    updateStats();
    return () => {
      controller.abort();
    };
  }, [selectedPerusahaan, selectedWilayah, selectedKebunId, selectedLayerId]);

  // Inisialisasi master data 1x saat mount (tanpa duplikasi /api/stats dan tanpa reload saat filter kebun berganti)
  useEffect(() => {
    const controller = new AbortController();
    async function loadMasterData() {
      try {
        const [kRes, aRes, lRes, rRes, hRes] = await Promise.all([
          fetch('/api/kebun', { signal: controller.signal }),
          fetch('/api/afdeling', { signal: controller.signal }),
          fetch('/api/gis/layers', { signal: controller.signal }),
          fetch('/api/gis/rasters', { signal: controller.signal }),
          fetch('/api/gis/history', { signal: controller.signal }),
        ]);

        if (!controller.signal.aborted) {
          if (kRes.ok) {
            const kj = await kRes.json();
            setKebunList(kj.data || []);
          }
          if (aRes.ok) {
            const aj = await aRes.json();
            setAfdelingList(aj.data || []);
          }
          if (lRes.ok) {
            const lj = await lRes.json();
            const data: LayerPeta[] = lj.data || [];
            setRawLayers(data);
            setSelectedLayerId((prev) => {
              if (prev) return prev;
              const urlParams =
                typeof window !== 'undefined'
                  ? new URLSearchParams(window.location.search)
                  : null;
              const paramLayerId = urlParams?.get('layer_id')
                ? Number(urlParams.get('layer_id'))
                : null;
              const paramKebunId = urlParams?.get('kebun_id')
                ? Number(urlParams.get('kebun_id'))
                : null;

              const explicitLayer =
                (paramLayerId && data.find((l) => l.id === paramLayerId)) ||
                (paramKebunId && data.find((l) => l.kebun_id === paramKebunId));

              if (explicitLayer) {
                if (explicitLayer.bbox) {
                  setFitBoundsTarget([...explicitLayer.bbox]);
                }
                return explicitLayer.id;
              }

              const visiblePool = data.filter((l) => l.terlihat);
              const unionBbox = computeUnionBbox(visiblePool.length > 0 ? visiblePool : data);
              if (unionBbox) {
                setFitBoundsTarget([...unionBbox]);
              }
              return null;
            });
          }
          if (rRes.ok) {
            const rj = await rRes.json();
            setRasterLayers(rj.data || []);
          }
          if (hRes.ok) {
            const hj = await hRes.json();
            if (hj.status === 'success' && hj.data?.counts) {
              setDeletedCount(hj.data.counts.total_deleted || 0);
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        console.error('Failed to load master dashboard data:', err);
      }
    }

    loadMasterData();
    return () => {
      controller.abort();
    };
  }, []);

  // Helper: cocokkan layer terhadap filter hirarki (cek langsung kolom layer & master kebunList agar tidak pernah terlewat meski kebunList baru dibuat)
  const filterLayersByCriteria = useCallback(
    (
      layersToFilter: LayerPeta[],
      criteria: {
        perusahaan?: string;
        wilayah?: string;
        kebunId?: number | null;
        afdelingId?: number | null;
        blokId?: number | null;
      }
    ) => {
      const kebunById = new Map<number, KebunItem>();
      for (const k of kebunList) {
        kebunById.set(Number(k.id), k);
      }

      const targetPerusahaan = normText(criteria.perusahaan);
      const targetWilayah = normText(criteria.wilayah);

      // Jika Afdeling dipilih, identifikasi Kebun induk dari Afdeling tersebut agar layer kebun/wilayah lain (misal Bandung) TIDAK ikut tampil!
      const matchedAfd =
        criteria.afdelingId && criteria.afdelingId > 0
          ? afdelingList.find((a) => Number(a.id) === Number(criteria.afdelingId))
          : undefined;
      const afdParentKebunId = matchedAfd?.kebun_id ? Number(matchedAfd.kebun_id) : null;

      return layersToFilter.filter((l) => {
        const matchKebun = l.kebun_id ? kebunById.get(Number(l.kebun_id)) : undefined;

        // Filter Perusahaan
        if (targetPerusahaan) {
          const layerPerusahaan = l.perusahaan || matchKebun?.perusahaan || DEFAULT_PERUSAHAAN;
          if (!matchPerusahaanFilter(layerPerusahaan, criteria.perusahaan || '')) {
            return false;
          }
        }

        // Filter Lokasi (Kota/Kabupaten)
        if (targetWilayah) {
          const matchLokasi = matchWilayahFilter(
            l.wilayah || matchKebun?.wilayah,
            criteria.wilayah,
            l.provinsi || matchKebun?.provinsi,
            l.kabupaten_kota || matchKebun?.kabupaten_kota
          );
          if (!matchLokasi) {
            return false;
          }
        }

        // Filter Kebun
        if (criteria.kebunId && Number(l.kebun_id) !== Number(criteria.kebunId)) {
          return false;
        }

        // Filter Afdeling:
        // Wajib cocok dengan kebun induk milik Afdeling terpilih (cegah Afdeling Bakalan mengarah ke Kebun Sarongge/Bandung)
        if (afdParentKebunId && Number(l.kebun_id) !== afdParentKebunId) {
          return false;
        }

        return true;
      });
    },
    [kebunList, afdelingList]
  );

  // Kebun yang dikunci khusus untuk akun Mandor / Karyawan yang ditugaskan ke kebun/afdeling tertentu
  const lockedKebunId = useMemo<number | null>(() => {
    if (!isMandorLocked) return null;
    if (lockedAfdelingId && afdelingList.length > 0) {
      const targetAfd = afdelingList.find((a) => Number(a.id) === lockedAfdelingId);
      if (targetAfd) return Number(targetAfd.kebun_id);
    }
    return user?.kebun_id ? Number(user.kebun_id) : null;
  }, [isMandorLocked, lockedAfdelingId, afdelingList, user?.kebun_id]);

  // 2. Filter layers based on cascading filter (ketat ke lockedKebunId untuk akun Mandor/Karyawan)
  const displayedLayers = useMemo(() => {
    if (isMandorLocked && lockedKebunId) {
      return rawLayers.filter((l) => Number(l.kebun_id) === lockedKebunId);
    }
    return filterLayersByCriteria(rawLayers, {
      perusahaan: selectedPerusahaan,
      wilayah: selectedWilayah,
      kebunId: selectedKebunId,
      afdelingId: selectedAfdelingId,
    });
  }, [
    isMandorLocked,
    lockedKebunId,
    filterLayersByCriteria,
    rawLayers,
    selectedPerusahaan,
    selectedWilayah,
    selectedKebunId,
    selectedAfdelingId,
  ]);

  // 2B. Gabungkan daftar Afdeling DB dengan klaster Afdeling otomatis hasil ekstraksi DBF (misal Afdeling A, B, C, Kebun Rakyat pada Kebun Sarongge)
  const effectiveAfdelingList = useMemo<AfdelingItem[]>(() => {
    const merged: AfdelingItem[] = [...afdelingList];
    const breakdown = stats?.afdeling_breakdown || [];
    if (breakdown.length === 0) return merged;

    const targetKebunId =
      selectedKebunId ||
      displayedLayers.find((l) => l.kebun_id)?.kebun_id ||
      kebunList[0]?.id ||
      0;

    let virtualId = -1;
    for (const item of breakdown) {
      const exists = merged.some(
        (a) =>
          (!targetKebunId || a.kebun_id === targetKebunId) &&
          a.nama_afdeling.trim().toLowerCase() === item.name.trim().toLowerCase()
      );
      if (!exists) {
        merged.push({
          id: virtualId--,
          kebun_id: targetKebunId,
          kode_afdeling: `${item.count} blok · ${item.luas_ukur_ha} Ha`,
          nama_afdeling: item.name,
        });
      }
    }
    return merged;
  }, [afdelingList, stats?.afdeling_breakdown, selectedKebunId, displayedLayers, kebunList]);

  // Daftar lokasi/kebun yang dimiliki Perusahaan / Puslit terpilih untuk pin & kartu peta
  // Disembunyikan total untuk akun Mandor/Karyawan terkunci agar tidak melihat kebun lain
  const companyLocations = useMemo<CompanyLocationPin[]>(() => {
    if (isMandorLocked || !selectedPerusahaan) return [];
    const matchingKebun = kebunList.filter((k) =>
      matchPerusahaanFilter(k.perusahaan, selectedPerusahaan)
    );
    const matchingLayers = filterLayersByCriteria(rawLayers, { perusahaan: selectedPerusahaan });

    const byKebunId = new Map<number, CompanyLocationPin>();
    for (const k of matchingKebun) {
      const kLayers = matchingLayers.filter((l) => Number(l.kebun_id) === Number(k.id));
      const unionBox = computeUnionBbox(kLayers);
      const center: [number, number] | null = unionBox
        ? [(unionBox[1] + unionBox[3]) / 2, (unionBox[0] + unionBox[2]) / 2]
        : null;
      byKebunId.set(Number(k.id), {
        kebunId: Number(k.id),
        namaKebun: k.nama_kebun,
        wilayah: k.wilayah || kLayers[0]?.wilayah || 'Wilayah Operasional',
        layerCount: kLayers.length,
        totalFitur: kLayers.reduce((s, l) => s + Number(l.jumlah_fitur || 0), 0),
        bbox: unionBox,
        center,
      });
    }

    // Sertakan juga layer yang belum terikat di kebunList jika ada
    for (const l of matchingLayers) {
      const kId = Number(l.kebun_id || -l.id);
      if (!byKebunId.has(kId)) {
        const unionBox = computeUnionBbox([l]);
        const center: [number, number] | null = unionBox
          ? [(unionBox[1] + unionBox[3]) / 2, (unionBox[0] + unionBox[2]) / 2]
          : null;
        byKebunId.set(kId, {
          kebunId: kId,
          namaKebun: l.nama_kebun || l.nama_layer,
          wilayah: l.wilayah || 'Wilayah Operasional',
          layerCount: 1,
          totalFitur: Number(l.jumlah_fitur || 0),
          bbox: unionBox,
          center,
        });
      }
    }

    return Array.from(byKebunId.values());
  }, [isMandorLocked, selectedPerusahaan, kebunList, rawLayers, filterLayersByCriteria]);

  // Handler Perusahaan (cascading reset + zoom mencakup seluruh sebaran lokasi PT tersebut)
  const handleSelectPerusahaan = useCallback(
    (perusahaanVal: string) => {
      setSelectedPerusahaan(perusahaanVal);
      setSelectedWilayah('');
      setSelectedKebunId(null);
      setSelectedAfdelingId(null);
      setSelectedFeatureId(null);
      setSelectedMasterBlokId(null);
      setFocusFeatureRequest(null);

      const matching = filterLayersByCriteria(rawLayers, { perusahaan: perusahaanVal });
      const visible = matching.filter((l) => l.terlihat);
      const targetPool = visible.length > 0 ? visible : matching;
      // Jika PT memiliki lebih dari 1 layer/kebun, biarkan selectedLayerId = null agar semua kebun dianalisis & ditampilkan bersama
      setSelectedLayerId(targetPool.length === 1 ? targetPool[0].id : null);
      const bbox = computeUnionBbox(targetPool);
      if (bbox) {
        setFitBoundsTarget([...bbox]);
      }
    },
    [filterLayersByCriteria, rawLayers]
  );

  // Handler Wilayah (cascading reset + sinkron layer aktif + arahkan peta ke lokasi wilayah)
  const handleSelectWilayah = useCallback(
    (wilayahVal: string) => {
      setSelectedWilayah(wilayahVal);
      setSelectedKebunId(null);
      setSelectedAfdelingId(null);
      setSelectedFeatureId(null);
      setSelectedMasterBlokId(null);
      setFocusFeatureRequest(null);

      const matching = filterLayersByCriteria(rawLayers, {
        perusahaan: selectedPerusahaan,
        wilayah: wilayahVal,
      });
      const visible = matching.filter((l) => l.terlihat);
      const targetPool = visible.length > 0 ? visible : matching;

      setSelectedLayerId(targetPool[0]?.id ?? null);

      const bbox = computeUnionBbox(targetPool);
      if (bbox) {
        setFitBoundsTarget([...bbox]);
      } else if (!wilayahVal) {
        const fallbackBbox = computeUnionBbox(rawLayers);
        if (fallbackBbox) {
          setFitBoundsTarget([...fallbackBbox]);
        }
      }
    },
    [filterLayersByCriteria, rawLayers, selectedPerusahaan]
  );

  // Handler Kebun (cascading reset + zoom gabungan seluruh layer kebun)
  const handleSelectKebun = useCallback(
    (id: number | null) => {
      setSelectedKebunId(id);
      setSelectedAfdelingId(null);
      setSelectedFeatureId(null);
      setSelectedMasterBlokId(null);
      setFocusFeatureRequest(null);

      const matching = filterLayersByCriteria(rawLayers, {
        perusahaan: selectedPerusahaan,
        wilayah: selectedWilayah,
        kebunId: id,
      });
      const visible = matching.filter((l) => l.terlihat);
      const targetPool = visible.length > 0 ? visible : matching;

      if (targetPool.length > 0) {
        setSelectedLayerId(targetPool[0].id);
      } else if (id) {
        setSelectedLayerId(null);
      }

      const bbox = computeUnionBbox(targetPool);
      if (bbox) {
        setFitBoundsTarget([...bbox]);
      }
    },
    [filterLayersByCriteria, rawLayers, selectedPerusahaan, selectedWilayah]
  );

  // Handler Afdeling (pastikan fokus ke kebun induk milik afdeling + sinkron layer aktif & peta)
  const handleSelectAfdeling = useCallback(
    (id: number | null) => {
      setSelectedAfdelingId(id);
      setSelectedFeatureId(null);
      setSelectedMasterBlokId(null);
      setFocusFeatureRequest(null);

      if (id) {
        const afd = effectiveAfdelingList.find((a) => Number(a.id) === Number(id));
        const targetKebun = afd?.kebun_id ? Number(afd.kebun_id) : selectedKebunId;
        if (targetKebun && targetKebun !== selectedKebunId) {
          setSelectedKebunId(targetKebun);
        }
        const matching = filterLayersByCriteria(rawLayers, {
          perusahaan: selectedPerusahaan,
          wilayah: selectedWilayah,
          kebunId: targetKebun || null,
          afdelingId: id,
        });
        const visible = matching.filter((l) => l.terlihat);
        const targetPool = visible.length > 0 ? visible : matching;
        if (targetPool.length > 0) {
          setSelectedLayerId(targetPool[0].id);
          if (!targetPool[0].terlihat) {
            setRawLayers((prev) =>
              prev.map((l) => (l.id === targetPool[0].id ? { ...l, terlihat: true } : l))
            );
          }
          const bbox = computeUnionBbox(targetPool);
          if (bbox) setFitBoundsTarget([...bbox]);
        }
      } else {
        const matching = filterLayersByCriteria(rawLayers, {
          perusahaan: selectedPerusahaan,
          wilayah: selectedWilayah,
          kebunId: selectedKebunId,
        });
        const visible = matching.filter((l) => l.terlihat);
        const targetPool = visible.length > 0 ? visible : matching;
        if (targetPool.length > 0) {
          setSelectedLayerId(targetPool[0].id);
          const bbox = computeUnionBbox(targetPool);
          if (bbox) setFitBoundsTarget([...bbox]);
        }
      }
    },
    [
      effectiveAfdelingList,
      filterLayersByCriteria,
      rawLayers,
      selectedPerusahaan,
      selectedWilayah,
      selectedKebunId,
    ]
  );

  // Opsi filter Blok: poligon di peta lebih dulu (bisa di-zoom), lalu master blok DB yang belum punya poligon.
  const blokOptions = useMemo<DropdownOption<string>[]>(() => {
    if (!selectedKebunId) return [];
    const isVirtualAfdeling = selectedAfdelingId !== null && selectedAfdelingId < 0;
    const masterInScope = masterBlokList.filter(
      (b) =>
        Number(b.kebun_id) === selectedKebunId &&
        (!selectedAfdelingId || isVirtualAfdeling || Number(b.afdeling_id) === selectedAfdelingId)
    );

    const matchedMasterIds = new Set<number>();
    const kebunMapFeatures = mapBlokFeatures.filter((f) => Number(f.kebunId) === selectedKebunId);
    const hasNonOuterFeatures = kebunMapFeatures.some((f) => !f.isOuterBoundary);
    const polygonOptions = kebunMapFeatures
      .filter((f) => !hasNonOuterFeatures || !f.isOuterBoundary)
      .map((f) => {
        const target = normBlokName(f.name);
        const master = masterInScope.find(
          (b) =>
            Number(b.id) === f.masterBlokId ||
            normBlokName(b.kode_blok) === target ||
            normBlokName(b.nama_blok) === target
        );
        if (master) matchedMasterIds.add(Number(master.id));
        const luas = f.luasHa > 0 ? `${f.luasHa.toLocaleString('id-ID', { maximumFractionDigits: 2 })} Ha` : '';
        return {
          value: `f:${f.featureId}`,
          label: master?.nama_blok || f.name,
          sublabel: [f.afdelingName, luas, master ? `Kode ${master.kode_blok}` : ''].filter(Boolean).join(' · '),
        };
      });

    // Afdeling virtual (klaster DBF) tidak punya relasi ke master DB, jadi hanya blok berpoligon yang tampil.
    const masterOnlyOptions = isVirtualAfdeling
      ? []
      : masterInScope
          .filter((b) => !matchedMasterIds.has(Number(b.id)))
          .map((b) => ({
            value: `b:${b.id}`,
            label: b.nama_blok,
            sublabel: `Kode ${b.kode_blok} · belum ada poligon di peta`,
          }));

    return [...polygonOptions, ...masterOnlyOptions].sort((a, b) =>
      a.label.localeCompare(b.label, 'id', { numeric: true })
    );
  }, [selectedKebunId, selectedAfdelingId, masterBlokList, mapBlokFeatures]);

  // Klik poligon di peta juga ikut terpilih di dropdown karena nilainya diturunkan dari selectedFeatureId.
  const selectedBlokValue =
    selectedFeatureId && blokOptions.some((o) => o.value === `f:${selectedFeatureId}`)
      ? `f:${selectedFeatureId}`
      : selectedMasterBlokId && blokOptions.some((o) => o.value === `b:${selectedMasterBlokId}`)
        ? `b:${selectedMasterBlokId}`
        : null;

  const handleSelectBlok = useCallback(
    (value: string | null) => {
      setSelectedMasterBlokId(null);
      if (!value) {
        setSelectedFeatureId(null);
        return;
      }
      const [kind, rawId] = value.split(':');
      const id = Number(rawId);
      if (kind === 'b') {
        setSelectedFeatureId(null);
        setSelectedMasterBlokId(id);
        return;
      }
      const feat = mapBlokFeatures.find((f) => f.featureId === id);
      if (!feat) return;
      setSelectedLayerId(feat.layerId);
      setSelectedFeatureId(id);
      setIsRightPanelOpen(true);
      setFocusFeatureRequest({ featureId: id, nonce: Date.now() });
      setMobileDrawer('kpi');
    },
    [mapBlokFeatures]
  );

  // Reset filters (Jika Mandor dikunci ke 1 afdeling, tetap pertahankan kebun & afdeling penugasannya)
  const handleResetFilters = () => {
    setFilterProdStatus('');
    setFilterHealthStatus('');
    setSelectedRiskFilter('all');
    if (isMandorLocked && lockedAfdelingId) {
      setSelectedFeatureId(null);
      setSelectedMasterBlokId(null);
      setFocusFeatureRequest(null);
      return;
    }
    setSelectedPerusahaan('');
    setSelectedWilayah('');
    setSelectedKebunId(null);
    setSelectedAfdelingId(null);
    setSelectedFeatureId(null);
    setSelectedMasterBlokId(null);
    setFocusFeatureRequest(null);
    setSelectedLayerId(null);
    const visible = rawLayers.filter((l) => l.terlihat);
    const pool = visible.length > 0 ? visible : rawLayers;
    const bbox = computeUnionBbox(pool);
    if (bbox) {
      setFitBoundsTarget([...bbox]);
    }
  };

  // Auto-Lock & Auto-Zoom Proporsional untuk akun Mandor/Karyawan yang ditugaskan pada 1 Kebun/Afdeling
  // Tidak mengaktifkan filter Perusahaan atau Lokasi agar tidak memunculkan pin kebun lain atau outline batas kabupaten
  useEffect(() => {
    if (!isMandorLocked || !lockedKebunId || kebunList.length === 0) {
      return;
    }
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (selectedPerusahaan !== '') setSelectedPerusahaan('');
      if (selectedWilayah !== '') setSelectedWilayah('');
      if (selectedKebunId !== lockedKebunId) setSelectedKebunId(lockedKebunId);
      if (lockedAfdelingId && selectedAfdelingId !== lockedAfdelingId) {
        setSelectedAfdelingId(lockedAfdelingId);
      }
      const kLayers = rawLayers.filter((l) => Number(l.kebun_id) === lockedKebunId);
      const bbox = computeUnionBbox(kLayers);
      if (bbox && !fitBoundsTarget) {
        setFitBoundsTarget(bbox);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    isMandorLocked,
    lockedKebunId,
    lockedAfdelingId,
    kebunList.length,
    rawLayers,
    selectedPerusahaan,
    selectedWilayah,
    selectedKebunId,
    selectedAfdelingId,
    fitBoundsTarget,
  ]);

  // Toggle layer visibility
  const handleToggleLayerVisibility = async (layerId: number, visible: boolean) => {
    setRawLayers((prev) =>
      prev.map((l) => (l.id === layerId ? { ...l, terlihat: visible } : l))
    );
    if (!canEdit) return;
    try {
      await fetch('/api/gis/layers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: layerId, terlihat: visible }),
      });
    } catch (err) {
      console.error('Toggle visibility error:', err);
    }
  };

  // Toggle raster visibility
  const handleToggleRasterVisibility = async (rasterId: number, visible: boolean) => {
    setRasterLayers((prev) =>
      prev.map((r) => (r.id === rasterId ? { ...r, terlihat: visible } : r))
    );
    if (!canEdit) return;
    try {
      await fetch('/api/gis/rasters', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: rasterId, terlihat: visible }),
      });
    } catch (err) {
      console.error('Toggle raster visibility error:', err);
    }
  };

  // Change raster opacity
  const handleChangeRasterOpacity = async (rasterId: number, opacity: number) => {
    setRasterLayers((prev) =>
      prev.map((r) => (r.id === rasterId ? { ...r, transparansi: opacity } : r))
    );
    if (!canEdit) return;
    try {
      await fetch('/api/gis/rasters', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: rasterId, transparansi: opacity }),
      });
    } catch (err) {
      console.error('Change raster opacity error:', err);
    }
  };

  // Rename layer handler
  const handleRenameLayer = async (layerId: number, newName: string) => {
    try {
      const res = await fetch('/api/gis/layers', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: layerId, nama_layer: newName }),
      });
      if (res.ok) {
        setRawLayers((prev) =>
          prev.map((l) => (l.id === layerId ? { ...l, nama_layer: newName } : l))
        );
      }
    } catch (err) {
      console.error('Failed to rename layer:', err);
    }
  };

  // Hapus 1 file/layer tertentu (dengan cascade update jika wilayah ikut terhapus)
  const handleDeleteLayer = async (layerId: number, layerName: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/gis/layers?id=${layerId}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (res.ok && json.status === 'success') {
        setRawLayers((prev) => prev.filter((l) => l.id !== layerId));
        if (selectedLayerId === layerId) {
          setSelectedLayerId(null);
        }

        // Jika backend menandai bahwa wilayah ikut terhapus karena ini file terakhir
        if (json.data?.wilayahDeleted && json.data?.wilayah) {
          const wName = json.data.wilayah.trim().toLowerCase();
          setKebunList((prev) =>
            prev.filter((k) => (k.wilayah || '').trim().toLowerCase() !== wName)
          );
          if (selectedWilayah.trim().toLowerCase() === wName) {
            setSelectedWilayah('');
            setSelectedKebunId(null);
            setSelectedAfdelingId(null);
          }
        } else if (json.data?.kebunDeleted && json.data?.deletedKebunId) {
          setKebunList((prev) => prev.filter((k) => k.id !== json.data.deletedKebunId));
          if (selectedKebunId === json.data.deletedKebunId) {
            setSelectedKebunId(null);
            setSelectedAfdelingId(null);
          }
        }

        refreshStatsAndLayers();
        setToast({ type: 'success', message: `Layer "${layerName}" berhasil dihapus.` });
        return true;
      } else {
        setToast({
          type: 'error',
          message: json.detail || json.message || `Gagal menghapus layer "${layerName}".`,
        });
        return false;
      }
    } catch (err) {
      console.error('Delete layer error:', err);
      setToast({ type: 'error', message: `Terjadi kesalahan saat menghapus layer "${layerName}".` });
      return false;
    }
  };

  // Hapus seluruh data pada satu wilayah
  const handleDeleteWilayah = async (wilayahName: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/gis/layers?wilayah=${encodeURIComponent(wilayahName)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (res.ok && json.status === 'success') {
        const deletedLayerIds: number[] = json.data?.deletedLayerIds || [];
        const deletedKebunIds: number[] = json.data?.deletedKebunIds || [];
        const wName = wilayahName.trim().toLowerCase();

        setRawLayers((prev) =>
          prev.filter(
            (l) =>
              !deletedLayerIds.includes(l.id) &&
              !matchWilayahFilter(l.wilayah, wilayahName, l.provinsi, l.kabupaten_kota)
          )
        );
        setKebunList((prev) =>
          prev.filter(
            (k) =>
              !deletedKebunIds.includes(k.id) &&
              !matchWilayahFilter(k.wilayah, wilayahName, k.provinsi, k.kabupaten_kota)
          )
        );

        if (selectedWilayah.trim().toLowerCase() === wName) {
          setSelectedWilayah('');
          setSelectedKebunId(null);
          setSelectedAfdelingId(null);
        }
        if (selectedLayerId && deletedLayerIds.includes(selectedLayerId)) {
          setSelectedLayerId(null);
        }
        refreshStatsAndLayers();
        setToast({ type: 'success', message: `Data wilayah "${wilayahName}" berhasil dihapus.` });
        return true;
      } else {
        setToast({
          type: 'error',
          message: json.detail || json.message || `Gagal menghapus data wilayah "${wilayahName}".`,
        });
        return false;
      }
    } catch (err) {
      console.error('Delete wilayah error:', err);
      setToast({
        type: 'error',
        message: `Terjadi kesalahan saat menghapus data wilayah "${wilayahName}".`,
      });
      return false;
    }
  };

  // Upload success handler
  const handleUploadSuccess = (
    newLayers: LayerPeta[],
    bbox: [number, number, number, number] | null
  ) => {
    setRawLayers((prev) => [...prev, ...newLayers]);
    if (newLayers.length > 0) {
      setSelectedLayerId(newLayers[0].id);
    }
    if (bbox) {
      setFitBoundsTarget(bbox);
    }
    // Refresh stats from database
    refreshStatsAndLayers();
  };

  // Handler when a new parcel/feature is digitized via Pencil Tool
  const handleFeatureCreated = (newFeature: Record<string, unknown>, layerId: number) => {
    setDataRevision((prev) => prev + 1);
    refreshStatsAndLayers();
    if (newFeature && typeof newFeature.id === 'number') {
      setSelectedFeatureId(newFeature.id);
    }
    setSelectedLayerId(layerId);
  };

  // Handler when a parcel/feature is deleted
  const handleFeatureDeleted = () => {
    setSelectedFeatureId(null);
    setDataRevision((prev) => prev + 1);
    refreshStatsAndLayers();
  };

  const activeFilterCount =
    (selectedPerusahaan ? 1 : 0) +
    (selectedWilayah ? 1 : 0) +
    (selectedKebunId ? 1 : 0) +
    (selectedAfdelingId ? 1 : 0) +
    (selectedBlokValue ? 1 : 0);

  if (!authLoading && user && !canViewMap) {
    return (
      <div
        className={`${shellHeight} w-full overflow-hidden flex flex-col bg-(--map-shell) text-(--map-text) font-sans antialiased select-none`}
      >
        {!embedded && (
          <MonitoringHeader
            kebunList={kebunList}
            selectedKebunId={selectedKebunId}
            onOpenUpload={() => {
              if (canUpload) setIsUploadModalOpen(true);
            }}
            embedded={embedded}
          />
        )}
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-(--map-chrome) border border-(--map-chrome-border) rounded-2xl p-6 text-center shadow-2xl space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <IconMap className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-text-primary">
                Akses Lihat Peta Belum Diaktifkan
              </h2>
              <p className="text-xs text-text-secondary leading-relaxed">
                Akun Anda ({user.nama}) saat ini tidak memiliki hak akses <strong className="text-emerald-400">Lihat Peta &amp; Statistik Spasial</strong>. Hubungi Administrator untuk mengaktifkan izin akses peta pada akun Anda.
              </p>
            </div>
            <div className="pt-2 flex items-center justify-center gap-3">
              {onOpenHakAkses ? (
                <button
                  type="button"
                  onClick={onOpenHakAkses}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors shadow-md shadow-emerald-900/30 cursor-pointer"
                >
                  Ajukan / Kelola Hak Akses
                </button>
              ) : (
                <Link
                  href="/dashboard"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors shadow-md shadow-emerald-900/30"
                >
                  Buka Halaman Profil &amp; Hak Akses
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`${shellHeight} w-full overflow-hidden flex flex-col bg-(--map-shell) text-(--map-text) font-sans antialiased select-none`}
    >
      {/* 1. TOP HEADER (hanya tampil jika standalone; saat embedded di portal, PortalTopBar menggantikannya) */}
      {!embedded && (
        <MonitoringHeader
          kebunList={kebunList}
          selectedKebunId={selectedKebunId}
          onOpenUpload={() => {
            if (canUpload) setIsUploadModalOpen(true);
          }}
          embedded={embedded}
        />
      )}

      {/* 2. MAIN WORKSPACE BODY */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Left Filter Sidebar */}
        <MonitoringSidebar
          isOpen={isSidebarOpen}
          onToggle={() => setIsSidebarOpen((prev) => !prev)}
          isMobileOpen={mobileDrawer === 'filter'}
          onCloseMobile={() => setMobileDrawer('none')}
          kebunList={
            isMandorLocked && lockedKebunId
              ? kebunList.filter((k) => Number(k.id) === lockedKebunId)
              : kebunList
          }
          afdelingList={
            isMandorLocked && lockedAfdelingId
              ? effectiveAfdelingList.filter((a) => Number(a.id) === lockedAfdelingId)
              : isMandorLocked && lockedKebunId
              ? effectiveAfdelingList.filter((a) => Number(a.kebun_id) === lockedKebunId)
              : effectiveAfdelingList
          }
          selectedPerusahaan={selectedPerusahaan}
          onSelectPerusahaan={handleSelectPerusahaan}
          selectedWilayah={selectedWilayah}
          onSelectWilayah={handleSelectWilayah}
          selectedKebunId={selectedKebunId}
          onSelectKebun={handleSelectKebun}
          selectedAfdelingId={selectedAfdelingId}
          onSelectAfdeling={handleSelectAfdeling}
          blokOptions={blokOptions}
          selectedBlokValue={selectedBlokValue}
          onSelectBlok={handleSelectBlok}
          filterProdStatus={filterProdStatus}
          onSelectFilterProdStatus={setFilterProdStatus}
          filterHealthStatus={filterHealthStatus}
          onSelectFilterHealthStatus={setFilterHealthStatus}
          onResetFilters={handleResetFilters}
          layers={displayedLayers}
          allLayers={isMandorLocked && lockedKebunId ? displayedLayers : rawLayers}
          selectedLayerId={selectedLayerId}
          onSelectLayer={(id) => setSelectedLayerId(id)}
          onToggleLayerVisibility={handleToggleLayerVisibility}
          onZoomToLayer={(bbox) => {
            setFitBoundsTarget([...bbox]);
            setMobileDrawer('none');
          }}
          onRenameLayer={canEdit ? handleRenameLayer : undefined}
          onDeleteLayer={canDelete ? handleDeleteLayer : undefined}
          onDeleteWilayah={canDelete ? handleDeleteWilayah : undefined}
          onOpenSettings={() => {
            setMobileDrawer('none');
            setIsSettingsModalOpen(true);
          }}
          deletedCount={deletedCount}
          isMandorLocked={isMandorLocked}
          lockedAfdelingName={user?.afdeling_nama || undefined}
        />

        {/* Center: Main Map View + Collapsible Bottom Panel */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 relative overflow-hidden">
          {/* Main Map Viewport */}
          <div className="flex-1 min-h-0 relative">
            <MonitoringMap
              layers={displayedLayers}
              rasterLayers={rasterLayers}
              stats={stats}
              selectedPerusahaan={selectedPerusahaan}
              companyLocations={companyLocations}
              onSelectCompanyLocation={(kebunId) => {
                if (kebunId > 0) handleSelectKebun(kebunId);
              }}
              onClearPerusahaan={() => handleSelectPerusahaan('')}
              selectedWilayah={isMandorLocked || selectedKebunId ? '' : selectedWilayah}
              selectedLayerId={selectedLayerId}
              selectedKebunId={selectedKebunId}
              selectedMasterBlokId={selectedMasterBlokId}
              activeMapLayer={activeMapLayer}
              onChangeActiveMapLayer={setActiveMapLayer}
              selectedRiskFilter={selectedRiskFilter}
              onChangeSelectedRiskFilter={setSelectedRiskFilter}
              filterProdStatus={filterProdStatus}
              filterHealthStatus={filterHealthStatus}
              statusFilter="all"
              selectedAfdelingId={selectedAfdelingId}
              afdelingList={effectiveAfdelingList}
              onSelectFeature={(featId, layerId) => {
                setSelectedFeatureId(featId);
                if (layerId) setSelectedLayerId(layerId);
              }}
              selectedFeatureId={selectedFeatureId}
              onBlokFeaturesChange={setMapBlokFeatures}
              focusFeatureRequest={focusFeatureRequest}
              fitBoundsTarget={fitBoundsTarget}
              onToggleLayerVisibility={handleToggleLayerVisibility}
              onToggleRasterVisibility={handleToggleRasterVisibility}
              onChangeRasterOpacity={handleChangeRasterOpacity}
              onFeatureCreated={canEdit ? handleFeatureCreated : undefined}
              onFeatureDeleted={canDelete ? handleFeatureDeleted : undefined}
              canEdit={canEdit}
              canDelete={canDelete}
              dataRevision={dataRevision}
            />

            {/* Pop-up Detail Blok Floating di sisi kanan peta (tidak menghalangi poligon peta) */}
            <AnimatePresence mode="wait">
              {selectedFeatureId && (() => {
                const activeFeat = mapBlokFeatures.find((f) => f.featureId === selectedFeatureId);
                if (!activeFeat) return null;
                const kodeKebunMap: Record<number, string> = {};
                for (const k of kebunList) {
                  kodeKebunMap[Number(k.id)] = k.kode_kebun;
                }
                return (
                  <BlockDetailPopup
                    key={`${activeFeat.featureId}-${activeMapLayer}`}
                    selectedBlokFeature={activeFeat}
                    activeDiagnosis={activeFeat.diagnosis || null}
                    defaultTab={activeMapLayer}
                    kodeKebunMap={kodeKebunMap}
                    onClose={() => {
                      setSelectedFeatureId(null);
                      setSelectedMasterBlokId(null);
                    }}
                    onFeatureUpdated={() => {
                      setDataRevision((prev) => prev + 1);
                      refreshStatsAndLayers();
                    }}
                    onFeatureDeleted={canDelete ? handleFeatureDeleted : undefined}
                    isAdmin={user?.peran === 'admin'}
                    canAddDiagnosis={user?.peran === 'admin' || user?.peran === 'kepala_kebun'}
                    canEdit={canEdit}
                    canDelete={canDelete}
                  />
                );
              })()}
            </AnimatePresence>
          </div>
        </div>

        {/* Right Information & KPI Panel */}
        <MonitoringRightPanel
          isOpen={isRightPanelOpen}
          onToggle={() => setIsRightPanelOpen((prev) => !prev)}
          isMobileOpen={mobileDrawer === 'kpi'}
          onCloseMobile={() => setMobileDrawer('none')}
          stats={stats}
          periodMonth={selectedMonth}
          periodYear={selectedYear}
          monitoringMode={monitoringMode}
          catatanList={catatanList}
          kendalaList={kendalaList}
          activeKebunName={kebunList.find((k) => k.id === selectedKebunId)?.nama_kebun}
          activeAfdelingName={effectiveAfdelingList.find((a) => a.id === selectedAfdelingId)?.nama_afdeling}
          activeBlokName={blokOptions.find((b) => b.value === selectedBlokValue)?.label}
          selectedBlokFeature={
            selectedFeatureId
              ? mapBlokFeatures.find((f) => f.featureId === selectedFeatureId) || null
              : null
          }
          onClearSelectedBlok={() => {
            setSelectedFeatureId(null);
            setSelectedMasterBlokId(null);
          }}
          onFeatureUpdated={() => {
            setDataRevision((prev) => prev + 1);
            refreshStatsAndLayers();
          }}
          onFeatureDeleted={canDelete ? handleFeatureDeleted : undefined}
          isAdmin={user?.peran === 'admin'}
          canEdit={canEdit}
          canDelete={canDelete}
          activeDiagnosis={
            selectedFeatureId
              ? mapBlokFeatures.find((f) => f.featureId === selectedFeatureId)?.diagnosis || null
              : null
          }
          activeMapLayer={activeMapLayer}
          onChangeActiveMapLayer={setActiveMapLayer}
          selectedRiskFilter={selectedRiskFilter}
          onChangeSelectedRiskFilter={setSelectedRiskFilter}
          mapBlokFeatures={mapBlokFeatures}
          onSelectBlockFromSidebar={(featureId, layerId, layerType) => {
            setActiveMapLayer(layerType);
            setSelectedFeatureId(featureId);
            if (layerId) setSelectedLayerId(layerId);
            setFocusFeatureRequest({ featureId, nonce: Date.now() });
          }}
          riskSummary={mapBlokFeatures.reduce(
            (acc, f) => {
              if (!f.isOuterBoundary && f.diagnosis) {
                const tierKey =
                  activeMapLayer === 'kesehatan'
                    ? f.diagnosis.healthDiagnosis.tier
                    : f.diagnosis.productivityDiagnosis.tier;
                acc[tierKey] = (acc[tierKey] || 0) + 1;
              }
              return acc;
            },
            { normal: 0, moderate: 0, high: 0, critical: 0 }
          )}
          onOpenAnalisa={onOpenAnalisa}
        />
      </div>

      {/* Mobile & Tablet Bottom Navigation Bar (< lg) */}
      <nav
        aria-label="Navigasi Mobile GIS"
        className="lg:hidden shrink-0 nusa-dark-glass-panel border-t border-slate-400/20 grid grid-cols-3 pb-[env(safe-area-inset-bottom)] z-1160"
      >
        <button
          type="button"
          onClick={() => setMobileDrawer('none')}
          className={`min-h-14 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
            mobileDrawer === 'none'
              ? 'text-emerald-700 bg-emerald-50'
              : 'text-slate-500 active:bg-slate-100'
          }`}
        >
          <IconMap className="w-5 h-5" />
          <span>Peta</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileDrawer((prev) => (prev === 'filter' ? 'none' : 'filter'))}
          className={`min-h-14 relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
            mobileDrawer === 'filter'
              ? 'text-emerald-700 bg-emerald-50'
              : 'text-slate-500 active:bg-slate-100'
          }`}
        >
          <div className="relative">
            <IconFilter className="w-5 h-5" />
            {activeFilterCount > 0 && (
              <span className="absolute -top-1.5 -right-2 min-w-4 h-4 px-1 rounded-full bg-emerald-500 text-(--map-canvas) text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </div>
          <span>Filter</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileDrawer((prev) => (prev === 'kpi' ? 'none' : 'kpi'))}
          className={`min-h-14 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer ${
            mobileDrawer === 'kpi'
              ? 'text-emerald-700 bg-emerald-50'
              : 'text-slate-500 active:bg-slate-100'
          }`}
        >
          <IconDashboard className="w-5 h-5" />
          <span>Ringkasan</span>
        </button>
      </nav>

      {/* 3. UPLOAD & DATA MAPPING MODAL */}
      <GisUploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        onUploadSuccess={handleUploadSuccess}
      />

      {/* 4. SETTINGS, BACKUP & TRASH RECYCLE BIN MODAL */}
      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        onDataChanged={() => {
          setDataRevision((prev) => prev + 1);
          refreshStatsAndLayers();
        }}
      />

      {/* Toast Feedback Banner */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-4 left-4 right-4 sm:left-auto z-1500 sm:max-w-sm rounded-xl px-4 py-2.5 text-xs font-medium shadow-xl flex items-center justify-between gap-3 border ${
            toast.type === 'error'
              ? 'bg-rose-950/90 border-rose-500/50 text-rose-100'
              : 'bg-emerald-950/90 border-emerald-500/50 text-emerald-100'
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 rounded text-white/70 hover:text-white cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
