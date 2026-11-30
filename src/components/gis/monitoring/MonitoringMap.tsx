'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import type * as LType from 'leaflet';
import {
  IconFullExtent,
  IconBasemap,
  IconFullscreen,
  IconLayers,
  IconClose,
  IconPencil,
  IconCheck,
  IconDownload,
  IconSearch,
} from '../GisIcons';
import { CreateParcelModal } from './CreateParcelModal';
import type { LayerPeta, LayerRaster, MonitoringStats } from '@/types/gis';
import { extractFeatureIntel } from '@/lib/gis/attributeExtractor';
import {
  analyzeBlockRiskAndRca,
  RISK_TIER_META,
  type BlockRiskDiagnosis,
  type RiskTier,
} from '@/lib/gis/rcaEngine';
import { findRpnEntity, formatPerusahaanForPopup } from '@/lib/gis/rpnEntities';
import {
  fetchBmkgAgroWeather,
  fetchLatestRainRadarTileUrl,
  formatCompassDirection,
  type LocationWeatherReport,
} from '@/lib/gis/bmkgWeather';
import {
  searchLocalData,
  searchPlaces,
  searchBigAdmin,
  mergePlaceResults,
  fetchBoundary,
  fetchWilayahBoundary,
  computeGeoJsonBbox,
  type LocalSearchResult,
  type PlaceSearchResult,
  type MapSearchResult,
} from '@/lib/geoSearch';

export interface CompanyLocationPin {
  kebunId: number;
  namaKebun: string;
  wilayah: string;
  layerCount: number;
  totalFitur: number;
  bbox: [number, number, number, number] | null;
  center: [number, number] | null;
}

interface MonitoringMapProps {
  layers: LayerPeta[];
  rasterLayers?: LayerRaster[];
  stats?: MonitoringStats | null;
  selectedPerusahaan?: string;
  companyLocations?: CompanyLocationPin[];
  onSelectCompanyLocation?: (kebunId: number) => void;
  onClearPerusahaan?: () => void;
  selectedWilayah?: string;
  selectedLayerId?: number | null;
  onSelectFeature?: (featureId: number | null, layerId?: number) => void;
  selectedFeatureId?: number | null;
  fitBoundsTarget?: [number, number, number, number] | null;
  onToggleLayerVisibility?: (id: number, visible: boolean) => void;
  onToggleRasterVisibility?: (id: number, visible: boolean) => void;
  onChangeRasterOpacity?: (id: number, opacity: number) => void;
  onFeatureCreated?: (newFeature: Record<string, unknown>, layerId: number) => void;
  onFeatureDeleted?: (featureId: number, layerId: number) => void;
  canEdit?: boolean;
  canDelete?: boolean;
  dataRevision?: number;
  statusFilter?: 'all' | 'ktg' | 'ks_gpa';
  selectedAfdelingId?: number | null;
  afdelingList?: { id: number; kebun_id?: number; nama_afdeling: string; kode_afdeling: string }[];
  onBlokFeaturesChange?: (items: MapBlokFeature[]) => void;
  focusFeatureRequest?: { featureId: number; nonce: number } | null;
}

/** Poligon yang sedang tampil di peta, dipakai sebagai sumber utama dropdown filter Blok. */
export interface MapBlokFeature {
  featureId: number;
  layerId: number;
  kebunId: number | null;
  name: string;
  afdelingName: string;
  luasHa: number;
  masterBlokId: number | null;
  isOuterBoundary?: boolean;
  diagnosis?: BlockRiskDiagnosis;
  properties?: Record<string, unknown>;
  layer?: LayerPeta;
}

import {
  BASEMAP_STYLES,
  calculatePolygonAreaHa,
  getFeatureRkapClassification,
  isFeatureMatchingAfdeling,
  type BasemapConfig,
  type LeafletBasemapKey,
  type RkapClassification,
} from './mapSymbology';

export {
  BASEMAP_STYLES,
  getFeatureRkapClassification,
  isFeatureMatchingAfdeling,
  type BasemapConfig,
  type LeafletBasemapKey,
  type RkapClassification,
};

function SearchResultRow({
  loc,
  onSelect,
  accent,
}: {
  loc: MapSearchResult;
  onSelect: (loc: MapSearchResult) => void;
  accent: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(loc)}
      className="w-full text-left px-3 py-2 hover:bg-slate-100 transition-colors flex items-start justify-between gap-2 cursor-pointer group border-b border-(--map-chrome-border)/50 last:border-b-0"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: accent }} />
          <span className="text-xs font-semibold text-(--map-text) group-hover:text-emerald-400 truncate transition-colors">
            {loc.name}
          </span>
        </div>
        {loc.description && (
          <div className="text-[10.5px] text-(--map-text-muted) pl-3 truncate leading-tight mt-0.5">{loc.description}</div>
        )}
      </div>
      <span className="shrink-0 text-[9px] font-semibold text-(--map-text-muted) bg-(--map-chrome-elevated) border border-(--map-chrome-border) px-1.5 py-0.5 rounded">
        {loc.badge}
      </span>
    </button>
  );
}

export function MonitoringMap({
  layers,
  rasterLayers = [],
  stats = null,
  selectedPerusahaan = '',
  companyLocations = [],
  onSelectCompanyLocation,
  onClearPerusahaan,
  selectedWilayah = '',
  onSelectFeature,
  selectedFeatureId,
  fitBoundsTarget,
  onToggleLayerVisibility,
  onToggleRasterVisibility,
  onChangeRasterOpacity,
  onFeatureCreated,
  onFeatureDeleted,
  canEdit = true,
  canDelete = true,
  dataRevision,
  statusFilter = 'all',
  selectedAfdelingId = null,
  afdelingList = [],
  onBlokFeaturesChange,
  focusFeatureRequest = null,
}: MonitoringMapProps) {
  const canDeleteRef = useRef<boolean>(canDelete);
  const canEditRef = useRef<boolean>(canEdit);
  useEffect(() => {
    canDeleteRef.current = canDelete;
    canEditRef.current = canEdit;
  }, [canDelete, canEdit]);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof LType | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const baseTileLayerRef = useRef<LType.TileLayer | null>(null);
  const hdDetailLayerRef = useRef<LType.TileLayer | null>(null);
  const geoJsonGroupRef = useRef<LType.LayerGroup | null>(null);
  const rasterGroupRef = useRef<LType.LayerGroup | null>(null);
  const drawGroupRef = useRef<LType.LayerGroup | null>(null);
  const searchGroupRef = useRef<LType.LayerGroup | null>(null);
  const wilayahGroupRef = useRef<LType.LayerGroup | null>(null);
  const companyPinsGroupRef = useRef<LType.LayerGroup | null>(null);
  const weatherPinsGroupRef = useRef<LType.LayerGroup | null>(null);
  const weatherRadarTileRef = useRef<LType.TileLayer | null>(null);
  const wilayahAbortRef = useRef<AbortController | null>(null);
  const [isCompanyCardCollapsed, setIsCompanyCardCollapsed] = useState(false);
  const [isWeatherRadarOn, setIsWeatherRadarOn] = useState(true);
  const [radarFrameTime, setRadarFrameTime] = useState<string | null>(null);
  const [loadingWeather, setLoadingWeather] = useState(false);
  const [inspectingWeatherPoint, setInspectingWeatherPoint] = useState(false);
  const [kebunWeatherCount, setKebunWeatherCount] = useState(0);
  const geojsonCacheRef = useRef<Map<number, GeoJSON.FeatureCollection>>(new Map());
  const initialAutoFitDoneRef = useRef<boolean>(false);
  const layersRef = useRef<LayerPeta[]>(layers);
  const selectedWilayahRef = useRef<string>(selectedWilayah);
  useEffect(() => {
    layersRef.current = layers;
  }, [layers]);
  useEffect(() => {
    selectedWilayahRef.current = selectedWilayah;
  }, [selectedWilayah]);

  const onFeatureDeletedRef = useRef(onFeatureDeleted);
  useEffect(() => {
    onFeatureDeletedRef.current = onFeatureDeleted;
  }, [onFeatureDeleted]);

  // UI states — Default ke Citra Satelit HD (Google 2x Retina) agar tidak pecah saat zoom dekat
  const [currentBasemap, setCurrentBasemap] = useState<LeafletBasemapKey>('google_sat');
  const currentBasemapRef = useRef<LeafletBasemapKey>('google_sat');
  useEffect(() => {
    currentBasemapRef.current = currentBasemap;
  }, [currentBasemap]);
  const [isBasemapMenuOpen, setIsBasemapMenuOpen] = useState(false);
  const [isLayersPanelOpen, setIsLayersPanelOpen] = useState(false);
  // Default Labels OFF agar peta bersih dan tidak penuh sesak bagi pemula
  const [showLabels, setShowLabels] = useState(true);
  const [isOutlineOnly, setIsOutlineOnly] = useState(false);
  // ArcGIS Thematic Symbology: Mode Pewarnaan Layer ('default' vs 'rkap') - Default 'rkap' agar tematik status langsung aktif
  const [symbologyMode, setSymbologyMode] = useState<'default' | 'rkap'>('rkap');
  // Legenda Risiko Produksi 4 Warna (Bisa Dibuka-Tutup & Diklik untuk Filter Warna Risiko)
  const [isLegendCollapsed, setIsLegendCollapsed] = useState<boolean>(true);
  const [selectedRiskFilter, setSelectedRiskFilter] = useState<RiskTier | 'all'>('all');
  const [mapReady, setMapReady] = useState(false);
  const [loadingLayers, setLoadingLayers] = useState(false);
  const [inspectingPixel, setInspectingPixel] = useState(false);

  // Digitizing / Drawing Tool States
  const [isDrawingMode, setIsDrawingMode] = useState(false);
  const [drawingPoints, setDrawingPoints] = useState<[number, number][]>([]); // [lat, lng]
  const [mouseLatLng, setMouseLatLng] = useState<[number, number] | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isToolbarOpen, setIsToolbarOpen] = useState(false);

  // Split Polygon Tool States (Potong 1 Poligon -> 2+ Blok via PostGIS ST_Split)
  const [isSplitMode, setIsSplitMode] = useState(false);
  const [splitTargetFeatureId, setSplitTargetFeatureId] = useState<number | null>(null);
  const [splitTargetName, setSplitTargetName] = useState<string>('');
  const [splitLinePoints, setSplitLinePoints] = useState<[number, number][]>([]);
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [splitPartNames, setSplitPartNames] = useState<[string, string]>(['', '']);
  const [splitLoading, setSplitLoading] = useState(false);
  const [splitError, setSplitError] = useState<string | null>(null);
  const renderedBlokMetaRef = useRef<Map<number, { name: string; layerId: number }>>(new Map());
  const isSplitModeRef = useRef(isSplitMode);
  const splitTargetFeatureIdRef = useRef(splitTargetFeatureId);
  useEffect(() => {
    isSplitModeRef.current = isSplitMode;
    splitTargetFeatureIdRef.current = splitTargetFeatureId;
  }, [isSplitMode, splitTargetFeatureId]);

  const handleCancelSplit = () => {
    setIsSplitMode(false);
    setSplitTargetFeatureId(null);
    setSplitTargetName('');
    setSplitLinePoints([]);
    setMouseLatLng(null);
    setIsSplitModalOpen(false);
    setSplitError(null);
  };

  const handleOpenSplitConfirm = () => {
    if (!splitTargetFeatureId || splitLinePoints.length < 2) return;
    const baseName = splitTargetName || `Blok #${splitTargetFeatureId}`;
    setSplitPartNames([`${baseName} - Bagian 1`, `${baseName} - Bagian 2`]);
    setSplitError(null);
    setIsSplitModalOpen(true);
  };

  const handleSubmitSplit = async () => {
    if (!splitTargetFeatureId || splitLinePoints.length < 2) return;
    setSplitLoading(true);
    setSplitError(null);
    try {
      const res = await fetch('/api/gis/features/split', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          feature_id: splitTargetFeatureId,
          line_coordinates: splitLinePoints.map(([lat, lng]) => [lng, lat]),
          part_names: splitPartNames.map((n) => n.trim()),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.status !== 'success') {
        setSplitError(json?.message || 'Gagal memotong poligon.');
        return;
      }
      const layerId = Number(json.data.layer_id);
      const firstNewId = Number(json.data.parts?.[0]?.id || 0);
      geojsonCacheRef.current.delete(layerId);
      handleCancelSplit();
      if (onFeatureCreated) {
        onFeatureCreated({ id: firstNewId }, layerId);
      }
    } catch {
      setSplitError('Terjadi kesalahan jaringan saat memotong poligon.');
    } finally {
      setSplitLoading(false);
    }
  };

  // Map Location Search States
  const [searchQuery, setSearchQuery] = useState('');
  const [localResults, setLocalResults] = useState<LocalSearchResult[]>([]);
  const [placeResults, setPlaceResults] = useState<PlaceSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingBoundary, setIsLoadingBoundary] = useState(false);
  const boundaryAbortRef = useRef<AbortController | null>(null);
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const [activeLocationPin, setActiveLocationPin] = useState<MapSearchResult | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  const onSelectFeatureRef = useRef(onSelectFeature);
  useEffect(() => {
    onSelectFeatureRef.current = onSelectFeature;
  }, [onSelectFeature]);

  const onBlokFeaturesChangeRef = useRef(onBlokFeaturesChange);
  useEffect(() => {
    onBlokFeaturesChangeRef.current = onBlokFeaturesChange;
  }, [onBlokFeaturesChange]);
  // Per poligon yang sedang dirender: fungsi zoom + buka popup, dipanggil dari filter Blok.
  const featureFocusersRef = useRef<Map<number, () => void>>(new Map());
  // Fokus yang diminta sebelum poligonnya selesai dirender, dijalankan di akhir render.
  const pendingFocusFeatureRef = useRef<number | null>(null);
  // Zoom ke afdeling hanya saat afdeling berganti, agar tidak menimpa zoom blok saat render ulang.
  const lastFittedAfdelingRef = useRef<number | null>(null);

  // Helper: Zoom ke bbox [west, south, east, north] -> Leaflet [[south, west], [north, east]]
  const zoomToBounds = useCallback((bounds: [number, number, number, number]) => {
    const map = mapRef.current;
    if (!map) return;
    try {
      const [w, s, e, n] = bounds;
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
        return;
      }
      map.stop();
      if (typeof map.flyToBounds === 'function') {
        map.flyToBounds(
          [
            [s, w],
            [n, e],
          ],
          {
            padding: [36, 36],
            maxZoom: 15,
            duration: 0.85,
            easeLinearity: 0.25,
          }
        );
      } else {
        map.fitBounds(
          [
            [s, w],
            [n, e],
          ],
          {
            padding: [36, 36],
            maxZoom: 15,
            animate: true,
          }
        );
      }
    } catch (err) {
      console.warn('Leaflet fitBounds warning:', err);
    }
  }, []);

  const buildPopupElementRef = useRef<
    (
      map: LType.Map,
      featureBounds: LType.LatLngBounds | null,
      clickLatLng: LType.LatLng,
      properties: Record<string, unknown>,
      layer: LayerPeta,
      featId: number
    ) => HTMLElement
  >(() => document.createElement('div'));

  // Helper: Membangun kartu popup fitur VEKTOR standar ArcGIS Pro / ArcGIS Enterprise
  const buildPopupElement = useCallback(
    (
      map: LType.Map,
      featureBounds: LType.LatLngBounds | null,
      clickLatLng: LType.LatLng,
      properties: Record<string, unknown>,
      layer: LayerPeta,
      featId: number
    ): HTMLElement => {
      // 0. Helper Validasi Nilai (Hilangkan jika kosong / null / tanda strip '-')
      const isValidValue = (val: unknown): boolean => {
        if (val === undefined || val === null) return false;
        const str = String(val).trim();
        if (
          str === '' ||
          str === '-' ||
          str === '--' ||
          str.toLowerCase() === 'null' ||
          str.toLowerCase() === 'none' ||
          str.toLowerCase() === 'undefined'
        ) {
          return false;
        }
        return true;
      };

      // 1. Ekstraksi Universal Multi-Kolom & Diagnosis Risiko + Root Cause Analysis (RCA)
      const intel = extractFeatureIntel(properties, {
        featId,
        layerName: layer.nama_layer,
        perusahaan: layer.perusahaan,
        namaKebun: layer.nama_kebun,
        wilayah: layer.wilayah,
        komoditas: layer.komoditas,
        isSingleBoundaryLayer: layer.jumlah_fitur === 1,
      });
      const diag = analyzeBlockRiskAndRca(featId, properties, {
        layerName: layer.nama_layer,
        perusahaan: layer.perusahaan,
        namaKebun: layer.nama_kebun,
        wilayah: layer.wilayah,
        komoditas: layer.komoditas,
      });

      const nameVal = intel.blokName;
      const luasUkurHa = intel.luasUkurHa;
      const luasBakuNum = intel.luasBakuHa;
      const selisihHa = intel.selisihHa;
      const selisihPct = intel.selisihPct;
      const statusLahan = intel.statusLahan;
      const varietas = intel.varietas;
      const mtFormatted = intel.mt
        ? intel.mtFormatted && intel.mtFormatted !== intel.mt
          ? `${intel.mtFormatted} (${intel.mt})`
          : intel.mt
        : '';
      const luasTanam = intel.luasTanamHa !== null ? `${intel.luasTanamHa.toFixed(2)} Ha` : '';
      const labelWilayah = intel.afdelingGroup || layer.wilayah || '';

      // 2. Filter Kolom Sampah Teknis KML / GIS (SymbolID, Clamped, Extruded, FolderPath, Derajat)
      const GARBAGE_KEYS = new Set([
        'symbolid',
        'altmode',
        'base',
        'clamped',
        'extruded',
        'snippet',
        'folderpath',
        'shape_leng',
        'shape_area',
        'area',
        'popupinfo',
        '_luas_geodesik_ha',
        '_bbox',
        'id',
        'layer_id',
        'created_at',
        'updated_at',
        'luas',
        'luas1',
        'luas_ha',
        'luas_baku',
        'name',
        'nama_unit',
        'nama_blok',
        'block',
        'label',
        'blok_id',
        'aktivitas_terakhir',
        'tanggal_aktivitas_terakhir',
        'kondisi_tanaman',
        'status_risiko_manual',
        'status_verifikasi_aktivitas',
        'petugas_terakhir',
        'kendala_aktif',
        'target_produksi_ton',
        'estimasi_panen_ton',
      ]);

      // 3. Susun baris atribut yang hanya BERISI DATA (Jika kosong, HILANGKAN row & nama barisnya)
      const extraAttributes: Array<{ label: string; value: string; highlight?: string }> = [];

      const rawPerusahaan =
        properties.perusahaan ||
        properties.Perusahaan ||
        properties.PERUSAHAAN ||
        properties.holding ||
        layer.perusahaan ||
        '';
      const popupPerusahaan = formatPerusahaanForPopup(String(rawPerusahaan || ''), {
        namaKebun: layer.nama_kebun,
        wilayah: layer.wilayah,
        layerName: layer.nama_layer,
        komoditas: layer.komoditas,
      });
      if (isValidValue(popupPerusahaan)) {
        extraAttributes.push({ label: 'Perusahaan', value: popupPerusahaan });
      }

      extraAttributes.push({ label: 'Komoditas', value: intel.commodity.label });

      if (isValidValue(intel.afdelingGroup)) {
        extraAttributes.push({ label: 'Afdeling / Klaster', value: String(intel.afdelingGroup) });
      }
      if (isValidValue(statusLahan)) {
        extraAttributes.push({ label: 'Status Lahan', value: statusLahan });
      }
      if (isValidValue(varietas)) {
        extraAttributes.push({ label: 'Varietas', value: varietas });
      }
      if (isValidValue(mtFormatted)) {
        extraAttributes.push({ label: 'Masa Tanam (MT)', value: mtFormatted });
      }
      if (isValidValue(luasTanam)) {
        extraAttributes.push({ label: 'Luas Tanam', value: luasTanam });
      }
      if (isValidValue(layer.wilayah) && layer.wilayah !== labelWilayah) {
        extraAttributes.push({ label: 'Wilayah', value: String(layer.wilayah) });
      }

      // Kolom Aktivitas Terakhir (diinput dari Catatan Harian Dashboard)
      const rawAktTerakhir = String(properties.aktivitas_terakhir || '').trim();
      const rawTglAkt = String(properties.tanggal_aktivitas_terakhir || '').trim();
      const rawVerifAkt = String(properties.status_verifikasi_aktivitas || '').trim();
      if (rawAktTerakhir) {
        const verifLabel =
          rawVerifAkt === 'disetujui_kepala_kebun'
            ? ' · Approved'
            : rawVerifAkt === 'diverifikasi_asisten'
            ? ' · Verified Asisten'
            : rawVerifAkt === 'menunggu_asisten'
            ? ' · Menunggu Verifikasi'
            : '';
        extraAttributes.push({
          label: 'Aktivitas Terakhir',
          value: `${rawAktTerakhir}${rawTglAkt ? ` (${rawTglAkt})` : ''}${verifLabel}`,
          highlight: '#10b981',
        });
      } else {
        extraAttributes.push({
          label: 'Aktivitas Terakhir',
          value: 'Belum ada catatan harian',
          highlight: '#94a3b8',
        });
      }

      const rawKendalaAktif = String(properties.kendala_aktif || '').trim();
      if (rawKendalaAktif) {
        extraAttributes.push({
          label: 'Kendala Lapangan',
          value: rawKendalaAktif,
          highlight: '#f59e0b',
        });
      }

      // Masukkan atribut kustom lain jika ada (yang bukan sampah dan punya nilai nyata)
      for (const [k, v] of Object.entries(properties)) {
        if (!k.startsWith('_') && !GARBAGE_KEYS.has(k.toLowerCase()) && isValidValue(v)) {
          const keyLower = k.toLowerCase();
          if (
            keyLower !== 'status' &&
            keyLower !== 'status_lahan' &&
            keyLower !== 'varietas' &&
            keyLower !== 'mt' &&
            keyLower !== 'luas_tanam' &&
            keyLower !== 'wilayah' &&
            keyLower !== 'afdeling' &&
            keyLower !== 'perusahaan' &&
            keyLower !== 'nama_kebun' &&
            keyLower !== 'komoditas'
          ) {
            extraAttributes.push({ label: k, value: String(v) });
          }
        }
      }

      // Header Badge: Status Risiko 4 Tingkat (Normal Hijau, Moderate Kuning, High Risk Oranye, Critical Merah Pekat)
      const headerBadgeText = `${diag.tierBadge}${statusLahan ? ` · ${statusLahan}` : ''}`;
      const statusBadgeColor = diag.color;

      // Kotak Informasi Tambahan Diagnosis Masalah Khusus Blok Berwarna Oranye (High Risk) & Merah Pekat (Critical)
      const isProblemBlock = diag.tier === 'high' || diag.tier === 'critical';
      const problemDiagnosisHtml = isProblemBlock
        ? `
        <div style="margin: 8px 12px 4px 12px; padding: 9px 10px; background: ${
          diag.tier === 'critical' ? '#450a0a95' : '#43140795'
        }; border: 1.5px solid ${diag.color}; border-radius: 8px;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 6px;">
            <span style="font-size: 10px; font-weight: 900; color: ${
              diag.tier === 'critical' ? '#fca5a5' : '#fdba74'
            }; text-transform: uppercase; letter-spacing: 0.04em;">
              Diagnosis masalah blok (${diag.tier === 'critical' ? 'kritis' : 'tinggi'})
            </span>
            <span style="font-size: 9.5px; font-weight: 800; color: #ffffff; background: ${diag.color}; padding: 1px 6px; border-radius: 4px; font-family: ui-monospace, monospace;">
              ${diag.perubahanProduksiPct}% vs Target
            </span>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 5px; margin-bottom: 7px;">
            <div style="background: #0d1322cc; border: 1px solid #1e2942; border-radius: 5px; padding: 4px 6px;">
              <div style="font-size: 8px; color: #94a3b8; text-transform: uppercase;">Yield Aktual</div>
              <div style="font-size: 11px; font-weight: 900; color: ${diag.color}; font-family: ui-monospace, monospace;">${diag.yieldTonPerHa} t/ha</div>
            </div>
            <div style="background: #0d1322cc; border: 1px solid #1e2942; border-radius: 5px; padding: 4px 6px;">
              <div style="font-size: 8px; color: #94a3b8; text-transform: uppercase;">Indeks NDVI</div>
              <div style="font-size: 11px; font-weight: 900; color: #facc15; font-family: ui-monospace, monospace;">${diag.ndvi.toFixed(2)}</div>
            </div>
            <div style="background: #0d1322cc; border: 1px solid #1e2942; border-radius: 5px; padding: 4px 6px;">
              <div style="font-size: 8px; color: #94a3b8; text-transform: uppercase;">Curah Hujan</div>
              <div style="font-size: 11px; font-weight: 900; color: #38bdf8; font-family: ui-monospace, monospace;">${diag.curahHujanMm} mm</div>
            </div>
          </div>

          <div style="font-size: 10px; color: #f8fafc; line-height: 1.35; margin-bottom: 6px;">
            <div style="font-weight: 800; color: ${
              diag.tier === 'critical' ? '#fecaca' : '#fed7aa'
            }; margin-bottom: 2px;">Masalah yang Dialami Blok:</div>
            <ul style="margin: 0; padding-left: 14px; color: #e2e8f0;">
              ${diag.problemBullets
                .slice(0, 3)
                .map((b) => `<li style="margin-bottom: 2px;">${b}</li>`)
                .join('')}
            </ul>
          </div>

          <div style="padding-top: 5px; border-top: 1px solid ${diag.color}50; font-size: 9.5px;">
            <div style="font-weight: 800; color: #6ee7b7; margin-bottom: 2px;">Akar Masalah (RCA) &amp; Rekomendasi Prioritas:</div>
            <div style="color: #cbd5e1; margin-bottom: 3px; font-family: ui-monospace, monospace; font-size: 9px;">
              • ${diag.rcaFactors[0].label}: <strong style="color:#ffffff;">${diag.rcaFactors[0].percentage}%</strong><br/>
              • ${diag.rcaFactors[1].label}: <strong style="color:#ffffff;">${diag.rcaFactors[1].percentage}%</strong>
            </div>
            <div style="color: #a7f3d0; font-weight: 600;">
              ✓ ${diag.recommendations[0]}
            </div>
          </div>
        </div>`
        : '';

      // Selisih Badge Styling
      let varianceBadge = '';
      if (selisihHa !== null && selisihPct !== null) {
        const isOptimal = Math.abs(selisihPct) <= 3.0;
        const varColor = isOptimal ? '#10B981' : selisihHa > 0 ? '#38bdf8' : '#F59E0B';
        const sign = selisihHa > 0 ? '+' : '';
        varianceBadge = `
          <div style="margin-top: 6px; padding: 4px 8px; background: ${varColor}15; border: 1px solid ${varColor}40; border-radius: 6px; display: flex; align-items: center; justify-content: space-between; font-size: 10px;">
            <span style="color: #8b9bb4;">Audit Selisih Ukur vs Baku:</span>
            <span style="font-weight: 800; color: ${varColor}; font-family: ui-monospace, monospace;">${sign}${selisihHa.toFixed(2)} Ha (${sign}${selisihPct}%)</span>
          </div>
        `;
      }

      // Estimasi Produksi & Panen Highlight Box
      const productionHtml =
        intel.estimasiPanenTon > 0
          ? `
          <div style="margin-top: 6px; padding: 6px 8px; background: #0f241f; border: 1px solid #10b98145; border-radius: 6px; display: grid; grid-template-columns: ${
            intel.estimasiOlahanTon !== null ? '1fr 1fr' : '1fr'
          }; gap: 8px;">
            <div>
              <div style="font-size: 8.5px; font-weight: 700; color: #6ee7b7; text-transform: uppercase;">Est. ${intel.commodity.yieldUnit}</div>
              <div style="font-size: 13px; font-weight: 900; color: #10b981; font-family: ui-monospace, monospace;">
                ${intel.estimasiPanenTon.toLocaleString('id-ID', { maximumFractionDigits: 1 })} Ton
              </div>
            </div>
            ${
              intel.estimasiOlahanTon !== null && intel.commodity.processedUnit
                ? `<div>
                    <div style="font-size: 8.5px; font-weight: 700; color: #7dd3fc; text-transform: uppercase;">${intel.commodity.processedLabel || 'Hasil Olahan'}</div>
                    <div style="font-size: 13px; font-weight: 900; color: #00d2ff; font-family: ui-monospace, monospace;">
                      ${intel.estimasiOlahanTon.toLocaleString('id-ID', { maximumFractionDigits: 2 })} Ton
                    </div>
                  </div>`
                : ''
            }
          </div>`
          : '';

      // Highlight Luas: Hanya render box Luas Baku jika datanya ada
      const hasLuasBaku = Boolean(luasBakuNum && luasBakuNum > 0);
      const kpiHighlightHtml = hasLuasBaku
        ? `
        <div style="padding: 9px 12px; background: #0a0e1a; border-bottom: 1px solid #1e2942;">
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            <div style="background: #0d1322; border: 1px solid #1e2942; border-radius: 6px; padding: 6px 8px;">
              <div style="font-size: 9px; font-weight: 700; color: #8b9bb4; text-transform: uppercase; letter-spacing: 0.03em;">Luas Ukur GIS</div>
              <div style="font-size: 15px; font-weight: 900; color: #00D2FF; margin-top: 1px; font-family: ui-monospace, monospace;">
                ${luasUkurHa > 0 ? `${luasUkurHa.toFixed(2)} Ha` : '-'}
              </div>
              <div style="font-size: 8.5px; color: #566680; margin-top: 1px;">${intel.luasUkurSource}</div>
            </div>
            <div style="background: #0d1322; border: 1px solid #1e2942; border-radius: 6px; padding: 6px 8px;">
              <div style="font-size: 9px; font-weight: 700; color: #8b9bb4; text-transform: uppercase; letter-spacing: 0.03em;">Luas Baku Dokumen</div>
              <div style="font-size: 15px; font-weight: 900; color: #f0f6fc; margin-top: 1px; font-family: ui-monospace, monospace;">
                ${luasBakuNum ? `${luasBakuNum.toFixed(2)} Ha` : '-'}
              </div>
              <div style="font-size: 8.5px; color: #566680; margin-top: 1px;">${intel.luasBakuSource || 'Legal Dokumen'}</div>
            </div>
          </div>
          ${varianceBadge}
          ${productionHtml}
        </div>`
        : `
        <div style="padding: 9px 12px; background: #0a0e1a; border-bottom: 1px solid #1e2942;">
          <div style="background: #0d1322; border: 1px solid #1e2942; border-radius: 6px; padding: 6px 10px; display: flex; align-items: center; justify-content: space-between;">
            <div>
              <div style="font-size: 9px; font-weight: 700; color: #8b9bb4; text-transform: uppercase; letter-spacing: 0.03em;">Luas Ukur GIS</div>
              <div style="font-size: 8.5px; color: #566680; margin-top: 1px;">${intel.luasUkurSource}</div>
            </div>
            <div style="font-size: 16px; font-weight: 900; color: #00D2FF; font-family: ui-monospace, monospace;">
              ${luasUkurHa > 0 ? `${luasUkurHa.toFixed(2)} Ha` : '-'}
            </div>
          </div>
          ${productionHtml}
        </div>`;

      // Tabel Atribut: Hanya tampil jika ada atribut yang memiliki nilai
      const tableContentHtml =
        extraAttributes.length > 0
          ? `
        <div data-view="read-table" style="max-height: 165px; overflow-y: auto;">
          <table style="width: 100%; border-collapse: collapse; font-size: 10.5px;">
            <tbody>
              ${extraAttributes
                .map(
                  (attr, idx) => `
                <tr style="background: ${idx % 2 === 0 ? '#0d1322' : '#12192b'}; border-bottom: 1px solid #1e2942;">
                  <td style="padding: 5px 10px; color: #8b9bb4; font-size: 10px; font-weight: 600; white-space: nowrap; width: 42%;">${attr.label}</td>
                  <td style="padding: 5px 10px; color: ${attr.highlight || '#f0f6fc'}; font-weight: 700; font-size: 11px; text-align: left;">${attr.value}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`
          : '';

      const safeInputAttr = (val: unknown) =>
        String(val ?? '')
          .replace(/&/g, '&amp;')
          .replace(/"/g, '&quot;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');

      const editFormHtml = `
        <div data-view="edit-form" style="display: none; padding: 10px 12px; background: #0a0e1a; border-top: 1px solid #1e2942; max-height: 225px; overflow-y: auto;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
            <span style="font-size: 10px; font-weight: 800; color: #00d2ff; text-transform: uppercase; letter-spacing: 0.04em;">Edit Nilai Atribut Blok</span>
            <span style="font-size: 9px; color: #8b9bb4;">Label &amp; Luas GIS Terkunci</span>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 7px;">
            <div style="grid-column: span 2;">
              <label style="display: block; font-size: 9.5px; color: #8b9bb4; margin-bottom: 2px;">Nama Blok / Petak</label>
              <input type="text" data-field="nama_blok" value="${safeInputAttr(nameVal)}" style="width: 100%; background: #12192b; border: 1px solid #1e2942; border-radius: 5px; padding: 4px 7px; color: #ffffff; font-size: 11px; font-weight: 700;" />
            </div>
            <div>
              <label style="display: block; font-size: 9.5px; color: #8b9bb4; margin-bottom: 2px;">Komoditas</label>
              <select data-field="komoditas" style="width: 100%; background: #12192b; border: 1px solid #1e2942; border-radius: 5px; padding: 4px 6px; color: #ffffff; font-size: 11px; font-weight: 700;">
                ${['Tebu', 'Teh', 'Kelapa Sawit', 'Karet', 'Kina', 'Kopi', 'Kakao']
                  .map(
                    (k) =>
                      `<option value="${k}" ${
                        intel.commodity.label.toLowerCase() === k.toLowerCase() ? 'selected' : ''
                      } style="background: #0d1322;">${k}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div>
              <label style="display: block; font-size: 9.5px; color: #8b9bb4; margin-bottom: 2px;">Luas Baku Dokumen (Ha)</label>
              <input type="number" step="0.01" data-field="luas_baku" value="${luasBakuNum ?? luasUkurHa.toFixed(2)}" style="width: 100%; background: #12192b; border: 1px solid #1e2942; border-radius: 5px; padding: 4px 7px; color: #ffffff; font-size: 11px; font-family: ui-monospace, monospace;" />
            </div>
            <div>
              <label style="display: block; font-size: 9.5px; color: #8b9bb4; margin-bottom: 2px;">Afdeling / Klaster</label>
              <input type="text" data-field="afdeling" value="${safeInputAttr(intel.afdelingGroup || '')}" style="width: 100%; background: #12192b; border: 1px solid #1e2942; border-radius: 5px; padding: 4px 7px; color: #ffffff; font-size: 11px;" />
            </div>
            <div>
              <label style="display: block; font-size: 9.5px; color: #8b9bb4; margin-bottom: 2px;">Status Lahan</label>
              <input type="text" data-field="status_lahan" value="${safeInputAttr(statusLahan)}" style="width: 100%; background: #12192b; border: 1px solid #1e2942; border-radius: 5px; padding: 4px 7px; color: #ffffff; font-size: 11px;" />
            </div>
            <div style="grid-column: span 2;">
              <label style="display: block; font-size: 9.5px; color: #8b9bb4; margin-bottom: 2px;">Target / Estimasi Produksi (Ton)</label>
              <input type="number" step="0.1" data-field="target_produksi_ton" value="${intel.estimasiPanenTon || ''}" style="width: 100%; background: #12192b; border: 1px solid #1e2942; border-radius: 5px; padding: 4px 7px; color: #10b981; font-size: 11px; font-weight: 700; font-family: ui-monospace, monospace;" />
            </div>
          </div>
          <div style="display: flex; align-items: center; justify-content: flex-end; gap: 6px; margin-top: 9px; padding-top: 8px; border-top: 1px solid #1e2942;">
            <button type="button" data-action="cancel-edit" style="color: #94a3b8; background: #12192b; border: 1px solid #1e2942; font-size: 10px; font-weight: 700; cursor: pointer; padding: 4px 9px; border-radius: 4px;">Batal</button>
            <button type="button" data-action="save-edit" style="color: #0a0e1a; background: #00d2ff; border: 1px solid #00d2ff; font-size: 10px; font-weight: 800; cursor: pointer; padding: 4px 10px; border-radius: 4px;">Simpan Perubahan</button>
          </div>
        </div>
      `;

      const wrapper = document.createElement('div');
      wrapper.style.cssText =
        'font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; font-size: 11px; color: #f0f6fc; background: #0d1322; border: 1px solid #1e2942; border-radius: 10px; overflow: hidden; width: min(350px, calc(100vw - 36px)); max-width: calc(100vw - 36px); max-height: min(500px, 70dvh); display: flex; flex-direction: column; box-shadow: 0 20px 45px -4px rgba(0, 0, 0, 0.8), 0 10px 20px -4px rgba(0, 0, 0, 0.5);';

      wrapper.innerHTML = `
        <!-- 1. ArcGIS Pro Header -->
        <div style="background: linear-gradient(180deg, #12192b 0%, #0d1322 100%); padding: 10px 12px; border-bottom: 1px solid #1e2942; flex-shrink: 0;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
            <div style="flex: 1; min-width: 0;">
              <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 3px;">
                <span style="display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: ${statusBadgeColor};"></span>
                <span style="font-size: 9px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; color: #00D2FF;">${layer.nama_layer}</span>
              </div>
              <h4 data-role="popup-title" style="margin: 0; font-size: 13px; font-weight: 800; color: #ffffff; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                ${String(nameVal)}
              </h4>
            </div>
            ${
              isValidValue(headerBadgeText)
                ? `<span data-role="popup-badge" style="background: ${statusBadgeColor}20; border: 1px solid ${statusBadgeColor}60; color: ${statusBadgeColor}; padding: 2px 7px; border-radius: 4px; font-size: 9.5px; font-weight: 800; white-space: nowrap;">
                     ${headerBadgeText}
                   </span>`
                : ''
            }
          </div>
        </div>

        <!-- 2. Dual KPI Highlight Card (Luas Ukur GIS vs Luas Baku) -->
        <div style="flex-shrink: 0;">
          ${kpiHighlightHtml}
        </div>

        <!-- 2B. Diagnosis Masalah & RCA (Tampil Otomatis untuk Blok Oranye High Risk & Merah Pekat Critical) -->
        <!-- 3. Clean Attribute Table & Inline Edit Form -->
        <div style="flex: 1; min-height: 0; overflow-y: auto;">
          ${problemDiagnosisHtml}
          ${tableContentHtml}
          ${editFormHtml}
        </div>

        <!-- 4. Modern Action Bar (Edit Value, Download & Kelola Data) -->
        <div style="background: #12192b; padding: 8px 12px; border-top: 1px solid #1e2942; display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-shrink: 0;">
          <div>
            ${
              canEditRef.current && featId
                ? `<button type="button" data-action="toggle-edit" style="color: #10b981; background: #064e3b80; border: 1px solid #10b98160; font-size: 10px; font-weight: 800; cursor: pointer; padding: 4px 9px; border-radius: 4px; display: inline-flex; align-items: center; gap: 4px;" title="Edit Nilai Informasi Blok (Label Terkunci)">
                    <span>✎ Edit Info</span>
                  </button>`
                : ''
            }
          </div>
          <div style="display: flex; align-items: center; gap: 6px;">
            <a href="/api/gis/export?feature_id=${featId}&format=geojson" target="_blank" download="${String(nameVal)}.geojson" style="color: #00d2ff; background: #0e3a5d; border: 1px solid #00b4d8; font-size: 10px; font-weight: 700; text-decoration: none; padding: 4px 8px; border-radius: 4px; display: inline-flex; align-items: center; gap: 4px;" title="Unduh GeoJSON">
              <span>GeoJSON</span>
            </a>
            <a href="/api/gis/export?feature_id=${featId}&format=kml" target="_blank" download="${String(nameVal)}.kml" style="color: #7dd3fc; background: #132238; border: 1px solid #1e2942; font-size: 10px; font-weight: 700; text-decoration: none; padding: 4px 8px; border-radius: 4px; display: inline-flex; align-items: center; gap: 4px;" title="Unduh KML Google Earth">
              <span>KML</span>
            </a>
            ${
              canDeleteRef.current
                ? `<button type="button" data-action="delete" style="color: #f87171; background: #450a0a; border: 1px solid #991b1b; font-size: 10px; font-weight: 700; cursor: pointer; padding: 4px 8px; border-radius: 4px; display: inline-flex; align-items: center; gap: 4px;" title="Hapus Lahan ini dari Database">
                    <span>Hapus</span>
                  </button>`
                : ''
            }
          </div>
        </div>
      `;

      // Handler Toggle Mode Inline Edit di Pop-up
      const toggleEditBtn = wrapper.querySelector('[data-action="toggle-edit"]') as HTMLButtonElement | null;
      const cancelEditBtn = wrapper.querySelector('[data-action="cancel-edit"]') as HTMLButtonElement | null;
      const saveEditBtn = wrapper.querySelector('[data-action="save-edit"]') as HTMLButtonElement | null;
      const readTableEl = wrapper.querySelector('[data-view="read-table"]') as HTMLElement | null;
      const editFormEl = wrapper.querySelector('[data-view="edit-form"]') as HTMLElement | null;

      if (toggleEditBtn && editFormEl && readTableEl) {
        toggleEditBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const isEditing = editFormEl.style.display !== 'none';
          editFormEl.style.display = isEditing ? 'none' : 'block';
          readTableEl.style.display = isEditing ? 'block' : 'none';
          toggleEditBtn.textContent = isEditing ? '✎ Edit Info' : '✕ Tutup Edit';
        });
      }

      if (cancelEditBtn && editFormEl && readTableEl && toggleEditBtn) {
        cancelEditBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          editFormEl.style.display = 'none';
          readTableEl.style.display = 'block';
          toggleEditBtn.textContent = '✎ Edit Info';
        });
      }

      if (saveEditBtn && featId) {
        saveEditBtn.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          const namaInput = (wrapper.querySelector('[data-field="nama_blok"]') as HTMLInputElement)?.value?.trim();
          const komoditasInput = (wrapper.querySelector('[data-field="komoditas"]') as HTMLSelectElement)?.value;
          const luasBakuInput = (wrapper.querySelector('[data-field="luas_baku"]') as HTMLInputElement)?.value;
          const afdelingInput = (wrapper.querySelector('[data-field="afdeling"]') as HTMLInputElement)?.value?.trim();
          const statusInput = (wrapper.querySelector('[data-field="status_lahan"]') as HTMLInputElement)?.value?.trim();
          const targetTonInput = (wrapper.querySelector('[data-field="target_produksi_ton"]') as HTMLInputElement)?.value;

          saveEditBtn.textContent = 'Menyimpan...';
          saveEditBtn.disabled = true;

          try {
            const res = await fetch('/api/gis/features', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                id: featId,
                nama_blok: namaInput,
                komoditas: komoditasInput,
                luas_baku: luasBakuInput,
                afdeling: afdelingInput,
                status_lahan: statusInput,
                target_produksi_ton: targetTonInput,
              }),
            });
            const json = await res.json();
            if (!res.ok) {
              alert(json.message || 'Gagal menyimpan perubahan.');
              saveEditBtn.textContent = 'Simpan Perubahan';
              saveEditBtn.disabled = false;
              return;
            }

            // Perbarui properties di memori & cache GeoJSON lalu render ulang popup secara instan
            if (json.data?.atribut) {
              Object.assign(properties, json.data.atribut);
            }
            const refreshedEl = buildPopupElementRef.current(map, featureBounds, clickLatLng, properties, layer, featId);
            wrapper.replaceWith(refreshedEl);
          } catch (err) {
            console.error('Inline edit error:', err);
            alert('Terjadi kesalahan jaringan saat menyimpan perubahan.');
            saveEditBtn.textContent = 'Simpan Perubahan';
            saveEditBtn.disabled = false;
          }
        });
      }

      const delBtn = wrapper.querySelector('[data-action="delete"]');
      if (delBtn && featId) {
        delBtn.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          const confirmDel = window.confirm(
            `Apakah Anda yakin ingin menghapus lahan "${nameVal}" ini dari database?`
          );
          if (!confirmDel) return;

          try {
            const res = await fetch(`/api/gis/features?id=${featId}`, { method: 'DELETE' });
            if (res.ok) {
              map.closePopup();
              geojsonCacheRef.current.delete(layer.id);
              if (onFeatureDeletedRef.current) {
                onFeatureDeletedRef.current(featId, layer.id);
              }
            } else {
              const errJson = await res.json();
              alert(errJson.message || 'Gagal menghapus lahan.');
            }
          } catch (delErr) {
            console.error('Delete error:', delErr);
            alert('Terjadi kesalahan koneksi saat menghapus lahan.');
          }
        });
      }

      return wrapper;
    },
    []
  );

  // Helper: Membangun kartu popup Cuaca & Suhu Agro-Meteorologi BMKG
  const buildWeatherPopupElement = useCallback(
    (
      titleName: string,
      subtitleWilayah: string,
      report: LocationWeatherReport
    ): HTMLElement => {
      const wrapper = document.createElement('div');
      wrapper.style.cssText =
        'font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; font-size: 11px; color: #f0f6fc; background: #0d1322; border: 1px solid #1e2942; border-radius: 10px; overflow: hidden; width: min(340px, calc(100vw - 36px)); max-width: calc(100vw - 36px); display: flex; flex-direction: column; box-shadow: 0 20px 45px -4px rgba(0, 0, 0, 0.85);';

      const safeTitle = titleName.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeSub = subtitleWilayah.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const compass = formatCompassDirection(report.windDirectionDeg);

      const forecastRowsHtml = report.dailyForecast
        .map(
          (day) => `
          <div style="background: #12192b; border: 1px solid #1e2942; border-radius: 7px; padding: 6px 8px; display: flex; flex-direction: column; justify-content: space-between; gap: 3px;">
            <div style="display: flex; align-items: center; justify-content: space-between;">
              <span style="font-size: 9.5px; font-weight: 800; color: #f0f6fc;">${day.dayName}</span>
              <span style="font-size: 9px; font-weight: 700; color: ${report.accentColor};">${day.conditionLabel}</span>
            </div>
            <div style="font-size: 9px; color: #8b9bb4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Kode cuaca ${day.weatherCode}</div>
            <div style="display: flex; align-items: baseline; justify-content: space-between; margin-top: 2px;">
              <span style="font-size: 11px; font-weight: 900; color: #00d2ff; font-family: ui-monospace, monospace;">${day.tempMaxC}°</span>
              <span style="font-size: 9.5px; color: #8b9bb4; font-family: ui-monospace, monospace;">${day.tempMinC}°C</span>
            </div>
            <div style="font-size: 8.5px; color: #38bdf8; font-family: ui-monospace, monospace;">
              Hujan ${day.precipitationProbPct}% · ${day.precipitationMm} mm
            </div>
          </div>`
        )
        .join('');

      wrapper.innerHTML = `
        <div style="background: linear-gradient(180deg, #12192b 0%, #0d1322 100%); padding: 10px 12px; border-bottom: 1px solid #1e2942; border-top: 2.5px solid ${report.accentColor};">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
            <div style="min-width: 0; flex: 1;">
              <div style="display: flex; align-items: center; gap: 5px; margin-bottom: 2px;">
                <span style="display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: ${report.accentColor};"></span>
                <span style="font-size: 9px; font-weight: 700; color: #00d2ff;">Monitoring cuaca BMKG</span>
              </div>
              <h4 style="margin: 0; font-size: 13px; font-weight: 800; color: #ffffff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${safeTitle}</h4>
              <div style="font-size: 10px; color: #8b9bb4; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${safeSub}</div>
            </div>
            <span style="background: ${report.accentColor}20; border: 1px solid ${report.accentColor}60; color: ${report.accentColor}; padding: 3px 8px; border-radius: 6px; font-size: 10px; font-weight: 800; white-space: nowrap;">
              ${report.conditionLabel}
            </span>
          </div>
        </div>

        <div style="padding: 10px 12px; background: #0a0e1a; border-bottom: 1px solid #1e2942;">
          <div style="display: flex; align-items: center; justify-content: space-between; background: #0d1322; border: 1px solid #1e2942; border-radius: 8px; padding: 8px 10px; margin-bottom: 8px;">
            <div>
              <div style="font-size: 9px; font-weight: 700; color: #8b9bb4; text-transform: uppercase;">Suhu Udara Aktual</div>
              <div style="font-size: 22px; font-weight: 900; color: #ffffff; font-family: ui-monospace, monospace; line-height: 1.15; margin-top: 2px;">
                ${report.temperatureC}°C
              </div>
              <div style="font-size: 9.5px; color: #8b9bb4; margin-top: 1px;">Terasa seperti ${report.apparentTempC}°C</div>
            </div>
            <div style="text-align: right;">
              <div style="width: 12px; height: 12px; border-radius: 50%; background: ${report.accentColor}; margin-left: auto;"></div>
              <div style="font-size: 9px; color: #566680; font-family: ui-monospace, monospace; margin-top: 6px;">
                ${report.lat.toFixed(4)}, ${report.lng.toFixed(4)}
              </div>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px;">
            <div style="background: #0d1322; border: 1px solid #1e2942; border-radius: 6px; padding: 6px 8px;">
              <div style="font-size: 8.5px; font-weight: 700; color: #8b9bb4; text-transform: uppercase;">Kelembapan</div>
              <div style="font-size: 13px; font-weight: 900; color: #00d2ff; font-family: ui-monospace, monospace; margin-top: 2px;">${report.humidityPct}%</div>
              <div style="font-size: 8px; color: #566680;">RH Udara</div>
            </div>
            <div style="background: #0d1322; border: 1px solid #1e2942; border-radius: 6px; padding: 6px 8px;">
              <div style="font-size: 8.5px; font-weight: 700; color: #8b9bb4; text-transform: uppercase;">Curah Hujan</div>
              <div style="font-size: 13px; font-weight: 900; color: #38bdf8; font-family: ui-monospace, monospace; margin-top: 2px;">${report.precipitationMm} mm</div>
              <div style="font-size: 8px; color: #566680;">Presipitasi</div>
            </div>
            <div style="background: #0d1322; border: 1px solid #1e2942; border-radius: 6px; padding: 6px 8px;">
              <div style="font-size: 8.5px; font-weight: 700; color: #8b9bb4; text-transform: uppercase;">Angin</div>
              <div style="font-size: 12.5px; font-weight: 900; color: #10b981; font-family: ui-monospace, monospace; margin-top: 2px;">${report.windSpeedKmh} km/j</div>
              <div style="font-size: 8px; color: #566680;">Arah ${compass}</div>
            </div>
          </div>

          <div style="margin-top: 8px; padding: 6px 8px; background: #0f241f; border: 1px solid #10b98140; border-radius: 6px; font-size: 10px; color: #a7f3d0; line-height: 1.35;">
            <strong style="color: #10b981;">Rekomendasi Kebun:</strong> ${report.agroAdvisory}
          </div>
        </div>

        <div style="padding: 9px 12px; background: #0d1322;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <span style="font-size: 9.5px; font-weight: 800; color: #8b9bb4; text-transform: uppercase; letter-spacing: 0.04em;">Prakiraan Cuaca 3 Hari</span>
            <span style="font-size: 9px; color: #566680; font-family: ui-monospace, monospace;">Update ${report.updatedAt} WIB</span>
          </div>
          <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px;">
            ${forecastRowsHtml}
          </div>
        </div>
      `;

      return wrapper;
    },
    []
  );

  // Helper: Membangun kartu popup inspeksi piksel RASTER
  const buildRasterPopupElement = useCallback(
    (
      raster: LayerRaster,
      pixelData: {
        primaryValue: number | null;
        values: number[];
        interpretation?: string;
        pixelX: number;
        pixelY: number;
      },
      clickLatLng: LType.LatLng
    ): HTMLElement => {
      const wrapper = document.createElement('div');
      wrapper.style.cssText =
        'font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; font-size: 11px; color: #0f172a; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 4px; overflow: hidden; width: min(320px, calc(100vw - 36px)); max-width: calc(100vw - 36px); box-shadow: 0 14px 35px -4px rgba(0, 0, 0, 0.4);';

      const val = pixelData.primaryValue;

      wrapper.innerHTML = `
        <div style="background: #064e3b; color: #ffffff; padding: 8px 12px; display: flex; align-items: center; justify-content: space-between;">
          <div style="display: flex; align-items: center; gap: 6px;">
            <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #34d399;"></span>
            <span style="font-weight: 700; font-size: 11px; letter-spacing: 0.5px; text-transform: uppercase;">Inspeksi Citra Raster</span>
          </div>
          <span style="font-size: 10px; background: rgba(255,255,255,0.2); padding: 1px 6px; border-radius: 4px; font-mono font-bold;">${raster.tipe_raster}</span>
        </div>

        <div style="padding: 10px 12px;">
          <h4 style="margin: 0 0 4px 0; font-size: 12px; font-weight: 700; color: #0f172a;">${raster.nama_layer}</h4>
          <p style="margin: 0 0 10px 0; color: #64748b; font-size: 10.5px;">
            Koordinat: ${clickLatLng.lat.toFixed(5)}, ${clickLatLng.lng.toFixed(5)} (Pixel [${pixelData.pixelX}, ${pixelData.pixelY}])
          </p>

          ${
            pixelData.interpretation
              ? `<div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 4px; padding: 6px 10px; color: #065f46; font-weight: 600; font-size: 11px; margin-bottom: 10px;">
                  ${pixelData.interpretation}
                </div>`
              : ''
          }

          <table style="width: 100%; border-collapse: collapse; font-size: 11px;">
            <tbody>
              <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 5px 8px; color: #475569; font-family: ui-monospace, monospace;">Nilai Utama</td>
                <td style="padding: 5px 8px; color: #0f172a; font-weight: 700;">${val !== null ? val : '-'}</td>
              </tr>
              <tr style="background: #ffffff; border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 5px 8px; color: #475569; font-family: ui-monospace, monospace;">Rentang Data</td>
                <td style="padding: 5px 8px; color: #0f172a;">${raster.min_val ?? '-'} s/d ${raster.max_val ?? '-'}</td>
              </tr>
              <tr style="background: #f8fafc; border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 5px 8px; color: #475569; font-family: ui-monospace, monospace;">Dimensi Citra</td>
                <td style="padding: 5px 8px; color: #0f172a;">${raster.width} &times; ${raster.height} px</td>
              </tr>
              <tr style="background: #ffffff;">
                <td style="padding: 5px 8px; color: #475569; font-family: ui-monospace, monospace;">Jumlah Band</td>
                <td style="padding: 5px 8px; color: #0f172a;">${raster.bands_count} Band</td>
              </tr>
            </tbody>
          </table>
        </div>
      `;

      return wrapper;
    },
    []
  );

  useEffect(() => {
    buildPopupElementRef.current = buildPopupElement;
  }, [buildPopupElement]);

  // 1. Inisialisasi Leaflet Map sekali saat mount (JANGAN pernah bergantung pada [layers] agar peta tidak hancur setiap filter berubah!)
  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    async function initLeaflet() {
      if (!mapContainerRef.current || mapRef.current) return;

      const L = (await import('leaflet')).default;
      if (cancelled || !mapContainerRef.current || mapRef.current) return;

      leafletRef.current = L;

      // Cari initial center gabungan dari seluruh layer yang aktif (Semua Perusahaan PT RPN)
      const initLayers = layersRef.current;
      let initCenter: [number, number] = [-2.5, 117.0];
      let initZoom = 5;
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity,
        foundBbox = false;
      for (const l of initLayers) {
        if (!l.bbox || l.bbox.length !== 4) continue;
        const [w, s, e, n] = l.bbox;
        if (
          Number.isFinite(w) &&
          Number.isFinite(s) &&
          Number.isFinite(e) &&
          Number.isFinite(n) &&
          Math.abs(w) <= 180 &&
          Math.abs(e) <= 180 &&
          Math.abs(s) <= 90 &&
          Math.abs(n) <= 90
        ) {
          minX = Math.min(minX, w);
          minY = Math.min(minY, s);
          maxX = Math.max(maxX, e);
          maxY = Math.max(maxY, n);
          foundBbox = true;
        }
      }
      if (foundBbox) {
        initCenter = [(minY + maxY) / 2, (minX + maxX) / 2];
        initZoom = 6;
      }

      const map = L.map(mapContainerRef.current, {
        center: initCenter,
        zoom: initZoom,
        minZoom: 2,
        maxZoom: 21,
        zoomControl: false,
        preferCanvas: false,
      });

      // Kontrol Zoom di kanan bawah
      L.control.zoom({ position: 'bottomright' }).addTo(map);

      // Kontrol Skala di kiri bawah sesuai referensi RPN
      L.control
        .scale({
          position: 'bottomleft',
          metric: true,
          imperial: true,
          maxWidth: 120,
        })
        .addTo(map);

      // Tile layer basemap awal: Citra Satelit HD (Google 2x Retina 512px) agar tajam sampai zoom 21
      const defaultStyle = BASEMAP_STYLES.google_sat;
      const baseTile = L.tileLayer(defaultStyle.url, {
        attribution: defaultStyle.attribution,
        maxNativeZoom: defaultStyle.maxNativeZoom,
        maxZoom: defaultStyle.maxZoom,
        subdomains: defaultStyle.subdomains || 'abc',
        keepBuffer: 4,
      }).addTo(map);
      baseTile.bringToBack();
      baseTileLayerRef.current = baseTile;

      // Group untuk layer raster
      const rasterGrp = L.layerGroup().addTo(map);
      rasterGroupRef.current = rasterGrp;

      // Group untuk outline batas administratif Filter Wilayah (di bawah vektor blok agar blok tetap interaktif)
      const wilayahGrp = L.layerGroup().addTo(map);
      wilayahGroupRef.current = wilayahGrp;

      // Group untuk layer GeoJSON vektor
      const geoGrp = L.layerGroup().addTo(map);
      geoJsonGroupRef.current = geoGrp;

      // Group untuk live drawing tool (Pensil Digitasi Lahan)
      const drawGrp = L.layerGroup().addTo(map);
      drawGroupRef.current = drawGrp;

      // Group untuk pin marker hasil pencarian lokasi
      const searchGrp = L.layerGroup().addTo(map);
      searchGroupRef.current = searchGrp;

      // Group untuk pin lokasi kebun milik Perusahaan / Puslit terpilih
      const companyPinsGrp = L.layerGroup().addTo(map);
      companyPinsGroupRef.current = companyPinsGrp;

      // Group untuk pin cuaca & suhu BMKG di setiap unit kebun
      const weatherPinsGrp = L.layerGroup().addTo(map);
      weatherPinsGroupRef.current = weatherPinsGrp;

      mapRef.current = map;
      setMapReady(true);

      // Resize observer
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize();
      });
      resizeObserver.observe(mapContainerRef.current);
    }

    initLeaflet();

    return () => {
      cancelled = true;
      wilayahAbortRef.current?.abort();
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      setMapReady(false);
    };
  }, []);

  // 2. Event Listener Map untuk Menggambar (Tool Pensil) dan Inspeksi Piksel
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (isDrawingMode || isSplitMode) {
      map.getContainer().style.cursor = 'crosshair';
    } else {
      map.getContainer().style.cursor = '';
    }

    const handleMapClick = async (e: LType.LeafletMouseEvent) => {
      if (isSplitMode) {
        if (splitTargetFeatureId) {
          setSplitLinePoints((prev) => [...prev, [e.latlng.lat, e.latlng.lng]]);
        }
        return;
      }
      // Jika mode gambar aktif: tambahkan titik koordinat baru
      if (isDrawingMode) {
        setDrawingPoints((prev) => [...prev, [e.latlng.lat, e.latlng.lng]]);
        return;
      }

      // Mode Normal: Periksa klik piksel citra raster jika melingkupi titik klik
      const visibleRasters = rasterLayers.filter((r) => r.terlihat && r.bbox);
      const clickedRaster = visibleRasters.find((r) => {
        if (!r.bbox) return false;
        const [minX, minY, maxX, maxY] = r.bbox;
        return (
          e.latlng.lng >= minX &&
          e.latlng.lng <= maxX &&
          e.latlng.lat >= minY &&
          e.latlng.lat <= maxY
        );
      });

      if (!clickedRaster) {
        if (currentBasemapRef.current === 'bmkg_weather') {
          const L = leafletRef.current;
          if (!L) return;
          try {
            setInspectingWeatherPoint(true);
            const report = await fetchBmkgAgroWeather(e.latlng.lat, e.latlng.lng);
            const popupEl = buildWeatherPopupElement(
              'Inspeksi Cuaca Titik Koordinat',
              `Lat ${e.latlng.lat.toFixed(4)}, Lng ${e.latlng.lng.toFixed(4)}`,
              report
            );
            L.popup({
              className: 'monitoring-leaflet-popup',
              maxWidth: 370,
              minWidth: 315,
              closeButton: true,
              autoPan: true,
              autoPanPaddingTopLeft: L.point(24, 72),
              autoPanPaddingBottomRight: L.point(24, 28),
              keepInView: true,
              offset: [0, -10],
            })
              .setLatLng(e.latlng)
              .setContent(popupEl)
              .openOn(map);
          } catch (wErr) {
            console.warn('Weather point inspection error:', wErr);
          } finally {
            setInspectingWeatherPoint(false);
          }
        }
        return;
      }

      try {
        setInspectingPixel(true);
        const res = await fetch(
          `/api/gis/rasters/${clickedRaster.id}/identify?lng=${e.latlng.lng}&lat=${e.latlng.lat}`
        );
        if (res.ok) {
          const json = await res.json();
          if (json.data && json.data.found) {
            const L = leafletRef.current;
            if (!L) return;

            const popupEl = buildRasterPopupElement(clickedRaster, json.data, e.latlng);
            L.popup({
              className: 'monitoring-leaflet-popup',
              maxWidth: 360,
              minWidth: 300,
              closeButton: true,
              autoPan: true,
              autoPanPaddingTopLeft: [60, 60],
              autoPanPaddingBottomRight: [60, 60],
              keepInView: false,
              offset: [0, -12],
            })
              .setLatLng(e.latlng)
              .setContent(popupEl)
              .openOn(map);
          }
        }
      } catch (err) {
        console.warn('Raster pixel inspection error:', err);
      } finally {
        setInspectingPixel(false);
      }
    };

    const handleMouseMove = (e: LType.LeafletMouseEvent) => {
      if (isDrawingMode || (isSplitMode && splitTargetFeatureId)) {
        setMouseLatLng([e.latlng.lat, e.latlng.lng]);
      }
    };

    const handleDblClick = (e: LType.LeafletMouseEvent) => {
      if (isSplitMode) {
        e.originalEvent.preventDefault();
        e.originalEvent.stopPropagation();
        if (splitTargetFeatureId && splitLinePoints.length >= 2) {
          const baseName = splitTargetName || `Blok #${splitTargetFeatureId}`;
          setSplitPartNames([`${baseName} - Bagian 1`, `${baseName} - Bagian 2`]);
          setSplitError(null);
          setIsSplitModalOpen(true);
        }
        return;
      }
      if (isDrawingMode) {
        e.originalEvent.preventDefault();
        e.originalEvent.stopPropagation();
        if (drawingPoints.length >= 3) {
          setIsCreateModalOpen(true);
        }
      }
    };

    map.on('click', handleMapClick);
    map.on('mousemove', handleMouseMove);
    map.on('dblclick', handleDblClick);

    return () => {
      map.off('click', handleMapClick);
      map.off('mousemove', handleMouseMove);
      map.off('dblclick', handleDblClick);
    };
  }, [
    isDrawingMode,
    drawingPoints,
    isSplitMode,
    splitTargetFeatureId,
    splitTargetName,
    splitLinePoints,
    rasterLayers,
    mapReady,
    buildRasterPopupElement,
    buildWeatherPopupElement,
  ]);

  // 3. Render Visualisasi Interaktif Mode Gambar (Pencil Digitize Preview) & Garis Potong Poligon
  useEffect(() => {
    const L = leafletRef.current;
    const group = drawGroupRef.current;
    if (!L || !group) return;

    group.clearLayers();

    if (isSplitMode && splitLinePoints.length > 0) {
      splitLinePoints.forEach((pt, idx) => {
        L.circleMarker(pt, {
          radius: idx === 0 ? 7 : 5,
          fillColor: '#f59e0b',
          color: '#ffffff',
          weight: 2,
          opacity: 1,
          fillOpacity: 0.95,
        }).addTo(group);
      });
      if (splitLinePoints.length >= 2) {
        L.polyline(splitLinePoints, {
          color: '#f97316',
          weight: 3.5,
          dashArray: '8, 5',
        }).addTo(group);
      }
      if (mouseLatLng) {
        L.polyline([splitLinePoints[splitLinePoints.length - 1], mouseLatLng], {
          color: '#fbbf24',
          weight: 2,
          dashArray: '4, 6',
        }).addTo(group);
      }
      return;
    }

    if (!isDrawingMode || drawingPoints.length === 0) return;

    // Gambar titik sudut (vertices)
    drawingPoints.forEach((pt, idx) => {
      const isFirst = idx === 0;
      const marker = L.circleMarker(pt, {
        radius: isFirst ? 7 : 5,
        fillColor: isFirst ? '#10b981' : '#00f5ff',
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.9,
      });

      if (isFirst) {
        marker.bindTooltip('Titik Awal (Klik untuk menutup poligon)', {
          permanent: false,
          direction: 'top',
        });
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          if (drawingPoints.length >= 3) {
            setIsCreateModalOpen(true);
          }
        });
      }

      marker.addTo(group);
    });

    // Gambar garis batas poligon yang sudah dibuat
    if (drawingPoints.length >= 2) {
      L.polyline(drawingPoints, {
        color: '#00f5ff',
        weight: 3,
        dashArray: '4, 4',
      }).addTo(group);
    }

    // Jika ada mouse position: gambar garis karet dinamis (rubberband) ke kursor
    if (mouseLatLng && drawingPoints.length > 0) {
      const lastPoint = drawingPoints[drawingPoints.length - 1];
      L.polyline([lastPoint, mouseLatLng], {
        color: '#34d399',
        weight: 2,
        dashArray: '3, 6',
      }).addTo(group);

      // Garis penutup ke titik pertama jika sudah >= 2 titik
      if (drawingPoints.length >= 2) {
        L.polyline([mouseLatLng, drawingPoints[0]], {
          color: '#f59e0b',
          weight: 1.5,
          dashArray: '2, 4',
        }).addTo(group);
      }
    }

    // Gambar poligon transparan jika >= 3 titik
    if (drawingPoints.length >= 3) {
      L.polygon(drawingPoints, {
        color: '#10b981',
        weight: 2.5,
        fillColor: '#10b981',
        fillOpacity: 0.25,
      }).addTo(group);
    }
  }, [isDrawingMode, drawingPoints, isSplitMode, splitLinePoints, mouseLatLng]);

  // 4B. Render pin penanda lokasi kebun/wilayah saat filter Perusahaan / Puslit aktif
  const onSelectCompanyLocationRef = useRef(onSelectCompanyLocation);
  useEffect(() => {
    onSelectCompanyLocationRef.current = onSelectCompanyLocation;
  }, [onSelectCompanyLocation]);

  useEffect(() => {
    const L = leafletRef.current;
    const group = companyPinsGroupRef.current;
    if (!L || !group || !mapReady) return;

    group.clearLayers();
    if (!selectedPerusahaan || companyLocations.length === 0) return;

    const entity = findRpnEntity(selectedPerusahaan);
    const pinColor = entity?.color || '#10b981';

    companyLocations.forEach((loc, idx) => {
      if (!loc.center) return;
      const [lat, lng] = loc.center;
      const safeName = loc.namaKebun.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const safeWil = loc.wilayah.replace(/</g, '&lt;').replace(/>/g, '&gt;');

      const icon = L.divIcon({
        className: 'rpn-company-pin',
        html: `<div style="display:inline-flex;align-items:center;gap:6px;background:rgba(13,19,34,0.95);border:1.5px solid ${pinColor};border-radius:9999px;padding:3px 9px 3px 4px;box-shadow:0 6px 18px rgba(0,0,0,0.65);white-space:nowrap;cursor:pointer;transform:translate(-50%,-100%);">
          <span style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:9999px;background:${pinColor};color:#0a0e1a;font-weight:800;font-size:10px;font-family:ui-monospace,monospace;">${idx + 1}</span>
          <span style="display:flex;flex-direction:column;line-height:1.15;">
            <span style="color:#f0f6fc;font-weight:700;font-size:10.5px;">${safeName}</span>
            <span style="color:#94a3b8;font-size:9px;">${safeWil}</span>
          </span>
        </div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([lat, lng], { icon, zIndexOffset: 600 });
      marker.on('click', () => {
        if (loc.bbox) {
          zoomToBounds(loc.bbox);
        }
        onSelectCompanyLocationRef.current?.(loc.kebunId);
      });
      marker.addTo(group);
    });
  }, [selectedPerusahaan, companyLocations, mapReady, zoomToBounds]);

  // 4C. Render Overlay Radar Awan Hujan & Pin Badge Suhu (°C) + Cuaca saat mode "Peta Cuaca & Suhu BMKG" dipilih
  useEffect(() => {
    const mapInstance = mapRef.current;
    const LInstance = leafletRef.current;
    if (!mapInstance || !LInstance || !mapReady) return;

    let cancelled = false;
    const controller = new AbortController();

    async function syncRadarOverlay(map: LType.Map, L: typeof LType) {
      if (weatherRadarTileRef.current) {
        map.removeLayer(weatherRadarTileRef.current);
        weatherRadarTileRef.current = null;
      }

      if (currentBasemap !== 'bmkg_weather' || !isWeatherRadarOn) {
        return;
      }

      const { tileUrl, frameTime } = await fetchLatestRainRadarTileUrl(controller.signal);
      if (cancelled || !tileUrl || !mapRef.current) return;

      setRadarFrameTime(frameTime);
      const radarTile = L.tileLayer(tileUrl, {
        opacity: 0.58,
        maxNativeZoom: 7,
        maxZoom: 21,
        zIndex: 250,
        attribution: 'Radar Curah Hujan &copy; RainViewer',
      }).addTo(map);
      weatherRadarTileRef.current = radarTile;
    }

    syncRadarOverlay(mapInstance, LInstance);

    return () => {
      cancelled = true;
      controller.abort();
      if (weatherRadarTileRef.current && mapRef.current) {
        mapRef.current.removeLayer(weatherRadarTileRef.current);
        weatherRadarTileRef.current = null;
      }
    };
  }, [currentBasemap, isWeatherRadarOn, mapReady]);

  useEffect(() => {
    const mapInstance = mapRef.current;
    const LInstance = leafletRef.current;
    const groupInstance = weatherPinsGroupRef.current;
    if (!mapInstance || !LInstance || !groupInstance || !mapReady) return;

    groupInstance.clearLayers();
    if (currentBasemap !== 'bmkg_weather') {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const kebunMap = new Map<
      string,
      {
        key: string;
        kebunId: number | null;
        namaKebun: string;
        wilayah: string;
        minX: number;
        minY: number;
        maxX: number;
        maxY: number;
      }
    >();

    for (const l of layers) {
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
      const kKey = l.kebun_id ? `kebun_${l.kebun_id}` : `layer_${l.id}`;
      const existing = kebunMap.get(kKey);
      if (existing) {
        existing.minX = Math.min(existing.minX, w);
        existing.minY = Math.min(existing.minY, s);
        existing.maxX = Math.max(existing.maxX, e);
        existing.maxY = Math.max(existing.maxY, n);
      } else {
        kebunMap.set(kKey, {
          key: kKey,
          kebunId: l.kebun_id ? Number(l.kebun_id) : null,
          namaKebun: l.nama_kebun || l.nama_layer,
          wilayah: l.wilayah || l.provinsi || 'Wilayah Perkebunan',
          minX: w,
          minY: s,
          maxX: e,
          maxY: n,
        });
      }
    }

    const targets = Array.from(kebunMap.values());
    if (targets.length === 0) return;

    async function loadKebunWeatherPins(
      map: LType.Map,
      L: typeof LType,
      group: LType.LayerGroup
    ) {
      setKebunWeatherCount(targets.length);
      setLoadingWeather(true);
      try {
        await Promise.all(
          targets.map(async (target) => {
            const centerLat = (target.minY + target.maxY) / 2;
            const centerLng = (target.minX + target.maxX) / 2;
            try {
              const report = await fetchBmkgAgroWeather(centerLat, centerLng, controller.signal);
              if (cancelled || !weatherPinsGroupRef.current) return;

              const safeKebun = target.namaKebun.replace(/</g, '&lt;').replace(/>/g, '&gt;');
              const safeCond = report.conditionLabel.replace(/</g, '&lt;').replace(/>/g, '&gt;');

              const icon = L.divIcon({
                className: 'bmkg-weather-pin',
                html: `<div style="display:inline-flex;align-items:center;gap:7px;background:rgba(13,19,34,0.95);border:1.5px solid ${report.accentColor};border-radius:9999px;padding:4px 11px 4px 7px;box-shadow:0 8px 22px rgba(0,0,0,0.75);white-space:nowrap;cursor:pointer;transform:translate(-50%,-115%);">
                  <span style="width:8px;height:8px;border-radius:50%;background:${report.accentColor};flex-shrink:0;"></span>
                  <span style="display:flex;flex-direction:column;line-height:1.15;">
                    <span style="display:flex;align-items:center;gap:5px;">
                      <span style="color:#ffffff;font-weight:900;font-size:12px;font-family:ui-monospace,monospace;">${report.temperatureC}°C</span>
                      <span style="color:#00d2ff;font-weight:800;font-size:10.5px;">${safeKebun}</span>
                    </span>
                    <span style="color:#94a3b8;font-size:9px;font-weight:600;">${safeCond} · RH ${report.humidityPct}% · Hujan ${report.precipitationMm} mm</span>
                  </span>
                </div>`,
                iconSize: [0, 0],
                iconAnchor: [0, 0],
              });

              const marker = L.marker([centerLat, centerLng], { icon, zIndexOffset: 750 });
              marker.on('click', (ev: LType.LeafletMouseEvent) => {
                L.DomEvent.stopPropagation(ev);
                zoomToBounds([target.minX, target.minY, target.maxX, target.maxY]);
                const popupEl = buildWeatherPopupElement(
                  target.namaKebun,
                  target.wilayah,
                  report
                );
                L.popup({
                  className: 'monitoring-leaflet-popup',
                  maxWidth: 370,
                  minWidth: 315,
                  closeButton: true,
                  autoPan: true,
                  autoPanPaddingTopLeft: L.point(24, 72),
                  autoPanPaddingBottomRight: L.point(24, 28),
                  keepInView: true,
                  offset: [0, -14],
                })
                  .setLatLng([centerLat, centerLng])
                  .setContent(popupEl)
                  .openOn(map);
              });

              marker.addTo(group);
            } catch {
              // Abaikan kegagalan 1 titik kebun agar titik lain tetap tampil
            }
          })
        );
      } finally {
        if (!cancelled) {
          setLoadingWeather(false);
        }
      }
    }

    loadKebunWeatherPins(mapInstance, LInstance, groupInstance);

    return () => {
      cancelled = true;
      controller.abort();
      setLoadingWeather(false);
    };
  }, [currentBasemap, layers, mapReady, buildWeatherPopupElement, zoomToBounds]);

  // 4. Render layer RASTER (GeoTIFF Overlay)
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    const group = rasterGroupRef.current;
    if (!map || !L || !group || !mapReady) return;

    group.clearLayers();

    for (const raster of rasterLayers) {
      if (!raster.terlihat || !raster.bbox) continue;

      const [minX, minY, maxX, maxY] = raster.bbox;
      const bounds: LType.LatLngBoundsExpression = [
        [minY, minX],
        [maxY, maxX],
      ];

      const overlayUrl = raster.preview_url || `/api/gis/rasters/${raster.id}/preview`;

      const imageOverlay = L.imageOverlay(overlayUrl, bounds, {
        opacity: raster.transparansi ?? 0.85,
        interactive: true,
        alt: raster.nama_layer,
      });

      imageOverlay.addTo(group);
    }
  }, [rasterLayers, mapReady]);

  // 5. Render layer VEKTOR GeoJSON
  useEffect(() => {
    const mapInstance = mapRef.current;
    const LInstance = leafletRef.current;
    const groupInstance = geoJsonGroupRef.current;
    if (!mapInstance || !LInstance || !groupInstance || !mapReady) return;

    let ignore = false;

    async function renderVectorLayers(
      map: LType.Map,
      L: typeof LType,
      group: LType.LayerGroup
    ) {
      setLoadingLayers(true);
      group.clearLayers();
      featureFocusersRef.current.clear();
      renderedBlokMetaRef.current.clear();
      const blokFeatures: MapBlokFeature[] = [];

      // Urutkan layer agar batas luar (1 poligon perimeter) dirender di BAWAH petak blok, sehingga outline & klik selalu rapi
      const visibleLayers = [...layers.filter((l) => l.terlihat)].sort((a, b) => {
        const aOuter = a.jumlah_fitur <= 1 ? 0 : 1;
        const bOuter = b.jumlah_fitur <= 1 ? 0 : 1;
        return aOuter - bOuter;
      });

      const combinedAfdelingBounds = L.latLngBounds([]);

      for (const layer of visibleLayers) {
        let geojsonData = geojsonCacheRef.current.get(layer.id);

        if (!geojsonData) {
          try {
            const res = await fetch(`/api/gis/geojson?layer_id=${layer.id}`);
            if (res.ok) {
              const json = await res.json();
              if (json.data && !ignore) {
                geojsonData = json.data as GeoJSON.FeatureCollection;
                geojsonCacheRef.current.set(layer.id, geojsonData);
              }
            }
          } catch (err) {
            console.error(`Gagal memuat GeoJSON layer ${layer.nama_layer}:`, err);
          }
        }

        if (ignore || !geojsonData) continue;

        const isOuterBoundaryLayer =
          layer.jumlah_fitur <= 1 ||
          (geojsonData.features?.length === 1 &&
            /batas|kebun|perimeter|konsesi|sarongge$/i.test(layer.nama_layer));

        // Styling outline rapi & presisi standar ArcGIS Pro
        let strokeColor = layer.warna || '#be185d';
        let strokeWidth = 2.2;

        const layerNameLower = layer.nama_layer.toLowerCase();
        if (isOuterBoundaryLayer) {
          strokeColor = '#f43f5e'; // Rose tegas untuk batas luar konsesi
          strokeWidth = 2.8;
        } else if (layerNameLower.includes('kebun')) {
          strokeColor = '#00d2ff';
          strokeWidth = 2.2;
        } else if (layerNameLower.includes('afdeling')) {
          strokeColor = '#65a30d';
          strokeWidth = 2.4;
        } else if (layerNameLower.includes('blok')) {
          strokeColor = '#10b981';
          strokeWidth = 2.0;
        }

        const defaultFillColor = strokeColor;

        const geoJsonLayer = L.geoJSON(geojsonData, {
          filter: (feature) => {
            if (
              selectedAfdelingId &&
              !isFeatureMatchingAfdeling(feature, selectedAfdelingId, afdelingList, layer.kebun_id)
            ) {
              return false;
            }
            const featId = Number(feature?.id || feature?.properties?._feature_id || 0);
            const rkap = getFeatureRkapClassification(featId, (feature?.properties || {}) as Record<string, unknown>);
            if (selectedRiskFilter !== 'all' && !isOuterBoundaryLayer && rkap.riskTier !== selectedRiskFilter) {
              return false;
            }
            if (!statusFilter || statusFilter === 'all') return true;
            if (statusFilter === 'ktg') return rkap.category === 'optimal';
            if (statusFilter === 'ks_gpa') return rkap.category === 'warning' || rkap.category === 'critical';
            return true;
          },
          style: (feature) => {
            const featId = Number(feature?.id || feature?.properties?._feature_id || 0);
            const isSelected = selectedFeatureId !== null && featId === selectedFeatureId;
            const geomType = feature?.geometry?.type || layer.tipe_geometri;
            const isLine = geomType === 'LineString' || geomType === 'MultiLineString';

            if (isSelected) {
              return {
                color: '#00f5ff',
                weight: 3.8,
                opacity: 1,
                dashArray: '7, 5',
                lineJoin: 'round',
                lineCap: 'round',
                className: 'selected-feature-pulse',
                fillColor: '#00f5ff',
                fillOpacity: isOutlineOnly ? 0.12 : 0.38,
              };
            }

            if (isLine) {
              return {
                color: layer.warna || '#f59e0b',
                weight: 3,
                opacity: 0.95,
                lineJoin: 'round',
                lineCap: 'round',
              };
            }

            // Layer Batas Luar (1 poligon konsesi): outline putus-putus rapi & transparan agar tidak menutupi blok di dalamnya
            if (isOuterBoundaryLayer) {
              return {
                color: '#f43f5e',
                weight: 2.8,
                opacity: 0.95,
                dashArray: '8, 5',
                lineJoin: 'round',
                lineCap: 'round',
                fillColor: '#f43f5e',
                fillOpacity: isOutlineOnly ? 0 : 0.06,
              };
            }

            // Mode Simbologi Tematik RKAP / Klaster Afdeling ala ArcGIS Pro (garis tajam, fill jernih)
            if (symbologyMode === 'rkap') {
              const rkap = getFeatureRkapClassification(featId, (feature?.properties || {}) as Record<string, unknown>);
              return {
                color: rkap.color,
                weight: isOutlineOnly ? 2.8 : selectedAfdelingId ? 3 : 2.4,
                opacity: 0.98,
                lineJoin: 'round',
                lineCap: 'round',
                fillColor: rkap.color,
                fillOpacity: isOutlineOnly ? 0 : 0.42,
              };
            }

            return {
              color: strokeColor,
              weight: strokeWidth,
              opacity: 0.98,
              lineJoin: 'round',
              lineCap: 'round',
              fillColor: defaultFillColor,
              fillOpacity: isOutlineOnly ? 0 : 0.38,
            };
          },
          pointToLayer: (feature, latlng) => {
            const featId = Number(feature?.id || feature?.properties?._feature_id || 0);
            const isSelected = selectedFeatureId !== null && featId === selectedFeatureId;
            let pColor = strokeColor;
            if (symbologyMode === 'rkap') {
              pColor = getFeatureRkapClassification(featId, (feature?.properties || {}) as Record<string, unknown>).color;
            }
            return L.circleMarker(latlng, {
              radius: isSelected ? 8 : 6,
              fillColor: isSelected ? '#00f5ff' : pColor,
              color: '#ffffff',
              weight: 2,
              opacity: 1,
              fillOpacity: 0.9,
            });
          },
          onEachFeature: (feature, featureLayer) => {
            const props = (feature.properties || {}) as Record<string, unknown>;
            const featId = Number(feature.id || props._feature_id || 0);

            // Hover effect: pertebal garis batas secara halus dan rapi
            const hoverIntel = extractFeatureIntel(props, {
              featId,
              layerName: layer.nama_layer,
              namaKebun: layer.nama_kebun,
            });
            const hoverRkap = !isOuterBoundaryLayer
              ? getFeatureRkapClassification(featId, props)
              : null;
            if (!isOuterBoundaryLayer && hoverRkap) {
              const hoverTip = [
                hoverIntel.shortName || hoverIntel.blokName,
                hoverIntel.luasUkurHa > 0
                  ? `${hoverIntel.luasUkurHa.toLocaleString('id-ID', { maximumFractionDigits: 2 })} ha`
                  : null,
                RISK_TIER_META[hoverRkap.riskTier].shortLabel,
              ]
                .filter(Boolean)
                .join(' · ');
              featureLayer.bindTooltip(hoverTip, {
                sticky: true,
                className: 'leaflet-gis-hover-tip',
                opacity: 0.98,
              });
            }

            featureLayer.on('mouseover', () => {
              if ('setStyle' in featureLayer && typeof featureLayer.setStyle === 'function') {
                (featureLayer as LType.Path).setStyle({
                  weight: 4,
                  opacity: 1,
                  fillOpacity: isOutlineOnly ? 0.08 : 0.55,
                });
              }
            });
            featureLayer.on('mouseout', () => {
              if ('resetStyle' in geoJsonLayer && typeof geoJsonLayer.resetStyle === 'function') {
                geoJsonLayer.resetStyle(featureLayer as LType.Path);
              }
            });

            // Label permanen (Nama Blok + Luas Ha) jika toggle Labels aktif dan bukan sedang di mode Cuaca BMKG (agar tidak bertumpuk dengan badge cuaca kebun)
            if (showLabels && currentBasemap !== 'bmkg_weather') {
              const labelIntel = extractFeatureIntel(props, {
                featId,
                layerName: layer.nama_layer,
                namaKebun: layer.nama_kebun,
                wilayah: layer.wilayah,
                isSingleBoundaryLayer: layer.jumlah_fitur === 1,
              });
              const hasRealName =
                !labelIntel.blokName.startsWith('Blok #') &&
                !labelIntel.blokName.startsWith('Petak ');
              const luasLabel =
                labelIntel.luasUkurHa > 0
                  ? `${labelIntel.luasUkurHa.toLocaleString('id-ID', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })} Ha`
                  : '';
              const labelText = hasRealName
                ? luasLabel
                  ? `${labelIntel.shortName} · ${luasLabel}`
                  : labelIntel.shortName
                : luasLabel;

              if (labelText) {
                featureLayer.bindTooltip(labelText, {
                  permanent: true,
                  direction: 'center',
                  className: 'leaflet-gis-label',
                });
              }
            }

            // Interaksi klik fitur: tampilkan popup RPN
            const getFeatureBounds = (): LType.LatLngBounds | null =>
              'getBounds' in featureLayer && typeof featureLayer.getBounds === 'function'
                ? (featureLayer as LType.Polygon | LType.Polyline).getBounds()
                : null;

            const geomType = feature.geometry?.type;
            if (featId && (geomType === 'Polygon' || geomType === 'MultiPolygon')) {
              const blokIntel = extractFeatureIntel(props, {
                featId,
                layerName: layer.nama_layer,
                namaKebun: layer.nama_kebun,
                wilayah: layer.wilayah,
                isSingleBoundaryLayer: layer.jumlah_fitur === 1,
              });
              const blokDiagnosis = analyzeBlockRiskAndRca(featId, props, {
                layerName: layer.nama_layer,
                perusahaan: layer.perusahaan,
                namaKebun: layer.nama_kebun,
                wilayah: layer.wilayah,
                komoditas: layer.komoditas,
              });
              blokFeatures.push({
                featureId: featId,
                layerId: layer.id,
                kebunId: layer.kebun_id ?? null,
                name: blokIntel.blokName,
                afdelingName: blokIntel.afdelingGroup || '',
                luasHa: blokIntel.luasUkurHa,
                masterBlokId: Number(props.blok_id) || null,
                isOuterBoundary: isOuterBoundaryLayer,
                diagnosis: blokDiagnosis,
                properties: props,
                layer,
              });
              renderedBlokMetaRef.current.set(featId, { name: blokIntel.blokName, layerId: layer.id });
              featureFocusersRef.current.set(featId, () => {
                const featBounds = getFeatureBounds();
                if (!featBounds || !featBounds.isValid()) return;
                map.stop();
                // Opsi A: Zoom proporsional ke poligon tanpa membuka popup mengambang yang menutupi outline
                map.fitBounds(featBounds, { padding: [90, 90], maxZoom: 17, animate: true });
              });
            }

            featureLayer.on('click', (e: LType.LeafletMouseEvent) => {
              L.DomEvent.stopPropagation(e);

              if (isSplitModeRef.current) {
                if (!splitTargetFeatureIdRef.current) {
                  if (featId && (geomType === 'Polygon' || geomType === 'MultiPolygon')) {
                    setSplitTargetFeatureId(featId);
                    setSplitTargetName(renderedBlokMetaRef.current.get(featId)?.name || `Blok #${featId}`);
                    onSelectFeatureRef.current?.(featId, layer.id);
                  }
                } else {
                  setSplitLinePoints((prev) => [...prev, [e.latlng.lat, e.latlng.lng]]);
                }
                return;
              }

              // Opsi A: Tampilkan detail blok di Panel Samping Kanan agar outline & lokasi peta 100% bersih tanpa terhalangi pop-up!
              if (featId && onSelectFeatureRef.current) {
                onSelectFeatureRef.current(featId, layer.id);
              }

              const featBounds = getFeatureBounds();
              const targetLatLng =
                featBounds && featBounds.isValid() ? featBounds.getCenter() : e.latlng;
              map.panTo(targetLatLng, { animate: true, duration: 0.3 });
            });
          },
        });

        geoJsonLayer.addTo(group);

        // Akumulasi bounds gabungan khusus fitur yang lolos filter Afdeling (tanpa kotak persegi L.rectangle yang menutupi peta!)
        if (selectedAfdelingId) {
          const afdBnds = geoJsonLayer.getBounds();
          if (afdBnds.isValid()) {
            combinedAfdelingBounds.extend(afdBnds);
          }
        }
      }

      if (ignore) return;

      onBlokFeaturesChangeRef.current?.(blokFeatures);

      // Arahkan peta 1 kali ke gabungan seluruh poligon Afdeling terpilih (zoom-out proporsional agar tidak terlalu dekat)
      if (!selectedAfdelingId) lastFittedAfdelingRef.current = null;
      if (
        selectedAfdelingId &&
        combinedAfdelingBounds.isValid() &&
        lastFittedAfdelingRef.current !== selectedAfdelingId
      ) {
        lastFittedAfdelingRef.current = selectedAfdelingId;
        map.stop();
        map.fitBounds(combinedAfdelingBounds, {
          padding: [110, 110],
          maxZoom: 15,
          animate: true,
        });
      }

      const pendingFocusId = pendingFocusFeatureRef.current;
      const pendingFocus = pendingFocusId !== null ? featureFocusersRef.current.get(pendingFocusId) : undefined;
      if (pendingFocus) {
        pendingFocusFeatureRef.current = null;
        pendingFocus();
      }

      // Auto-fit awal ke gabungan seluruh wilayah (Semua Perusahaan PT RPN) jika belum pernah auto-fit
      if (
        !initialAutoFitDoneRef.current &&
        !selectedAfdelingId &&
        !selectedWilayahRef.current &&
        (visibleLayers.length > 0 || rasterLayers.length > 0)
      ) {
        let minX = Infinity,
          minY = Infinity,
          maxX = -Infinity,
          maxY = -Infinity,
          foundUnion = false;

        for (const l of visibleLayers) {
          if (!l.bbox || l.bbox.length !== 4) continue;
          const [w, s, e, n] = l.bbox;
          if (
            Number.isFinite(w) &&
            Number.isFinite(s) &&
            Number.isFinite(e) &&
            Number.isFinite(n) &&
            Math.abs(w) <= 180 &&
            Math.abs(e) <= 180 &&
            Math.abs(s) <= 90 &&
            Math.abs(n) <= 90
          ) {
            minX = Math.min(minX, w);
            minY = Math.min(minY, s);
            maxX = Math.max(maxX, e);
            maxY = Math.max(maxY, n);
            foundUnion = true;
          }
        }
        for (const r of rasterLayers) {
          if (!r.terlihat || !r.bbox || r.bbox.length !== 4) continue;
          const [w, s, e, n] = r.bbox;
          if (
            Number.isFinite(w) &&
            Number.isFinite(s) &&
            Number.isFinite(e) &&
            Number.isFinite(n) &&
            Math.abs(w) <= 180 &&
            Math.abs(e) <= 180 &&
            Math.abs(s) <= 90 &&
            Math.abs(n) <= 90
          ) {
            minX = Math.min(minX, w);
            minY = Math.min(minY, s);
            maxX = Math.max(maxX, e);
            maxY = Math.max(maxY, n);
            foundUnion = true;
          }
        }

        if (foundUnion) {
          initialAutoFitDoneRef.current = true;
          zoomToBounds([minX, minY, maxX, maxY]);
        }
      }

      setLoadingLayers(false);
    }

    renderVectorLayers(mapInstance, LInstance, groupInstance);

    return () => {
      ignore = true;
    };
  }, [
    layers,
    rasterLayers,
    showLabels,
    currentBasemap,
    isOutlineOnly,
    symbologyMode,
    statusFilter,
    selectedRiskFilter,
    selectedAfdelingId,
    afdelingList,
    selectedFeatureId,
    mapReady,
    buildPopupElement,
    zoomToBounds,
    dataRevision,
  ]);

  // Bersihkan cache layer jika ada perubahan/penghapusan fitur dari luar
  useEffect(() => {
    geojsonCacheRef.current.clear();
  }, [dataRevision]);

  // 6. FitBounds target jika diperbarui dari luar
  useEffect(() => {
    if (fitBoundsTarget && mapReady) {
      zoomToBounds(fitBoundsTarget);
    }
  }, [fitBoundsTarget, mapReady, zoomToBounds]);

  // Blok dipilih dari filter: zoom + buka popup. Bila poligon belum dirender, ditunda ke akhir render layer.
  useEffect(() => {
    if (!focusFeatureRequest) return;
    const focus = featureFocusersRef.current.get(focusFeatureRequest.featureId);
    if (focus) {
      pendingFocusFeatureRef.current = null;
      focus();
    } else {
      pendingFocusFeatureRef.current = focusFeatureRequest.featureId;
    }
  }, [focusFeatureRequest]);

  // 7. Outline Batas Administratif & Auto-Navigation saat Filter Wilayah dipilih
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    const group = wilayahGroupRef.current;
    if (!map || !L || !group || !mapReady) return;

    wilayahAbortRef.current?.abort();
    group.clearLayers();

    const targetWilayah = selectedWilayah?.trim();
    if (!targetWilayah) {
      return;
    }

    const controller = new AbortController();
    wilayahAbortRef.current = controller;

    async function loadWilayahOutline() {
      setIsLoadingBoundary(true);
      try {
        const res = await fetchWilayahBoundary(targetWilayah, controller.signal);
        if (controller.signal.aborted || !res?.boundary) return;
        const activeGroup = wilayahGroupRef.current;
        const activeMap = mapRef.current;
        const activeL = leafletRef.current;
        if (!activeGroup || !activeMap || !activeL) return;

        activeGroup.clearLayers();

        // Outline batas wilayah rapi dengan sudut halus: halo putih tipis + garis putus-putus merah
        const halo = activeL.geoJSON(res.boundary as GeoJSON.GeoJsonObject, {
          interactive: false,
          style: {
            color: '#ffffff',
            weight: 4.5,
            opacity: 0.35,
            lineJoin: 'round',
            lineCap: 'round',
            fill: false,
          },
        });
        const outline = activeL.geoJSON(res.boundary as GeoJSON.GeoJsonObject, {
          interactive: false,
          style: {
            color: '#EF4444',
            weight: 2.5,
            opacity: 0.95,
            dashArray: '10 6',
            lineJoin: 'round',
            lineCap: 'round',
            fillColor: '#EF4444',
            fillOpacity: 0.04,
          },
        });
        halo.addTo(activeGroup);
        outline.addTo(activeGroup);

        // Jika wilayah belum memiliki layer ber-bbox di PostGIS, arahkan peta langsung ke batas administratif wilayah
        const hasLayerBbox = layersRef.current.some(
          (l) => Array.isArray(l.bbox) && l.bbox.length === 4
        );
        if (!hasLayerBbox) {
          const b = outline.getBounds();
          if (b.isValid()) {
            activeMap.stop();
            activeMap.fitBounds(b, { padding: [45, 45], maxZoom: 14, animate: true });
          } else if (res.bbox) {
            zoomToBounds(res.bbox);
          }
        }
      } catch {
        // ignore abort or network hiccup
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingBoundary(false);
        }
      }
    }

    loadWilayahOutline();

    return () => {
      controller.abort();
    };
  }, [selectedWilayah, mapReady, zoomToBounds]);

  // Handler Drawing Toolbar
  const handleUndoPoint = () => {
    setDrawingPoints((prev) => prev.slice(0, -1));
  };

  const handleCancelDrawing = () => {
    setIsDrawingMode(false);
    setDrawingPoints([]);
    setMouseLatLng(null);
  };

  const handleFinishDrawing = () => {
    if (drawingPoints.length >= 3) {
      setIsCreateModalOpen(true);
    }
  };

  // Konversi koordinat Leaflet [lat, lng] -> GeoJSON [lng, lat]
  const completedGeoJsonCoords = drawingPoints.map(
    (pt) => [Number(pt[1].toFixed(7)), Number(pt[0].toFixed(7))] as [number, number]
  );
  const calculatedAreaHa = calculatePolygonAreaHa(drawingPoints);

  // Ganti Basemap
  const handleSelectBasemap = (key: LeafletBasemapKey) => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map) return;

    setCurrentBasemap(key);
    setIsBasemapMenuOpen(false);

    if (baseTileLayerRef.current) {
      map.removeLayer(baseTileLayerRef.current);
      baseTileLayerRef.current = null;
    }
    if (hdDetailLayerRef.current) {
      map.removeLayer(hdDetailLayerRef.current);
      hdDetailLayerRef.current = null;
    }

    const selectedStyle = BASEMAP_STYLES[key];
    const newBase = L.tileLayer(selectedStyle.url, {
      attribution: selectedStyle.attribution,
      maxNativeZoom: selectedStyle.maxNativeZoom,
      maxZoom: selectedStyle.maxZoom,
      subdomains: selectedStyle.subdomains || 'abc',
      keepBuffer: 4,
    }).addTo(map);
    newBase.bringToBack();
    baseTileLayerRef.current = newBase;

    // Jika memilih Esri Satellite (yang terbatas di zoom 18), tambahkan Auto-HD Booster di zoom >= 18 agar tidak pecah
    if (key === 'satellite') {
      const hdBooster = L.tileLayer(BASEMAP_STYLES.google_sat.url, {
        minZoom: 18,
        maxNativeZoom: 20,
        maxZoom: 21,
        subdomains: BASEMAP_STYLES.google_sat.subdomains,
        keepBuffer: 4,
      }).addTo(map);
      hdDetailLayerRef.current = hdBooster;
    }
  };

  // Fullscreen toggle
  const toggleFullscreen = () => {
    if (!mapContainerRef.current) return;
    if (!document.fullscreenElement) {
      mapContainerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  // Pencarian bertahap: data internal (server) + alamat/wilayah (Photon + Esri + BIG Geoservices)
  const skipNextSearchRef = useRef(false);
  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }
    const q = searchQuery.trim();
    if (q.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      setIsSearchDropdownOpen(true);

      // Tahap 1 (~200ms): data internal PostGIS + Photon + Esri ArcGIS Geocoder
      const [local, places] = await Promise.allSettled([
        searchLocalData(q, controller.signal),
        searchPlaces(q, controller.signal),
      ]);
      if (controller.signal.aborted) return;

      const initialPlaces = places.status === 'fulfilled' ? places.value : [];
      setLocalResults(local.status === 'fulfilled' ? local.value : []);
      setPlaceResults(initialPlaces);
      setIsSearching(false);

      // Tahap 2 (progresif): Database resmi BIG (83.000+ Desa/Kelurahan & Kecamatan se-Indonesia)
      searchBigAdmin(q, controller.signal)
        .then((bigResults) => {
          if (controller.signal.aborted || bigResults.length === 0) return;
          setPlaceResults((prev) => mergePlaceResults([prev, bigResults]));
        })
        .catch(() => {});
    }, 320);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  // Click outside listener untuk menutup dropdown pencarian
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsSearchDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Pin penanda + popup "Buat Lahan di Sini"
  const addSearchPin = (loc: MapSearchResult, openPopup: boolean) => {
    const map = mapRef.current;
    const L = leafletRef.current;
    const group = searchGroupRef.current;
    if (!map || !L || !group) return;
    if (!Number.isFinite(loc.lat) || !Number.isFinite(loc.lng) || (loc.lat === 0 && loc.lng === 0)) {
      return;
    }

    const customIcon = L.divIcon({
      className: 'gis-search-pin-icon',
      html: `
        <div style="position: relative; width: 34px; height: 34px;">
          <div style="position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 32px; height: 32px; background: rgba(0, 210, 255, 0.35); border-radius: 50%; animation: ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
          <div style="position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: 16px; height: 16px; background: #00d2ff; border: 2.5px solid #ffffff; border-radius: 50%; box-shadow: 0 0 12px #00d2ff;"></div>
        </div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });

    const marker = L.marker([loc.lat, loc.lng], { icon: customIcon });
    const popupDiv = document.createElement('div');
    popupDiv.style.cssText =
      'background: #0d1322; color: #f0f6fc; padding: 12px; border-radius: 8px; border: 1px solid #00d2ff; min-width: 240px; font-family: ui-sans-serif, system-ui, sans-serif;';

    const header = document.createElement('div');
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:8px;';
    const badge = document.createElement('span');
    badge.style.cssText =
      'font-size:9px;font-weight:800;text-transform:uppercase;color:#00d2ff;background:#0e3a5d;padding:2px 6px;border-radius:4px;border:1px solid #00b4d8;';
    badge.textContent = loc.badge;
    const coords = document.createElement('span');
    coords.style.cssText = 'font-size:10px;color:#8b9bb4;font-family:monospace;font-variant-numeric:tabular-nums;';
    coords.textContent = `${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}`;
    header.append(badge, coords);

    const title = document.createElement('div');
    title.style.cssText = 'font-size:13px;font-weight:700;color:#ffffff;margin-bottom:3px;';
    title.textContent = loc.name;
    const desc = document.createElement('div');
    desc.style.cssText = 'font-size:11px;color:#8b9bb4;line-height:1.35;margin-bottom:12px;';
    desc.textContent = loc.description;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.cssText =
      'width:100%;background:#00d2ff;color:#0a0e1a;font-weight:800;font-size:11px;padding:7px 10px;border-radius:6px;border:none;cursor:pointer;';
    btn.textContent = '+ Buat Lahan di Sini';
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      map.closePopup();
      setIsDrawingMode(true);
      setDrawingPoints([]);
    });

    popupDiv.append(header, title, desc, btn);
    // autoPan: false agar tidak membatalkan animasi flyTo / fitBounds Leaflet di tengah jalan!
    marker.bindPopup(popupDiv, {
      className: 'monitoring-leaflet-popup',
      closeButton: true,
      autoPan: false,
      offset: [0, -8],
    });
    marker.addTo(group);
    if (openPopup) marker.openPopup();
  };

  const fitToBbox = (bbox: [number, number, number, number], maxZoom: number) => {
    const map = mapRef.current;
    if (!map) return;
    const [minLng, minLat, maxLng, maxLat] = bbox;
    map.stop();
    map.fitBounds(
      [
        [minLat, minLng],
        [maxLat, maxLng],
      ],
      { maxZoom, padding: [50, 50], animate: true }
    );
  };

  // Handler saat salah satu hasil pencarian dipilih
  const handleSelectLocation = async (loc: MapSearchResult) => {
    const map = mapRef.current;
    const L = leafletRef.current;
    const group = searchGroupRef.current;
    if (!map || !L || !group) return;

    boundaryAbortRef.current?.abort();
    skipNextSearchRef.current = true;
    setSearchQuery(loc.name);
    setActiveLocationPin(loc);
    setIsSearchDropdownOpen(false);
    group.clearLayers();
    map.closePopup();

    // A. Data internal: zoom ke lahan/layer/raster, nyalakan layer bila tersembunyi, pilih & highlight fiturnya
    if (loc.kind === 'feature' || loc.kind === 'layer' || loc.kind === 'raster') {
      if (loc.kind === 'raster' && loc.rasterId && loc.layerVisible === false) {
        onToggleRasterVisibility?.(loc.rasterId, true);
      } else if (loc.layerId && loc.layerVisible === false) {
        onToggleLayerVisibility?.(loc.layerId, true);
      }
      if (loc.bbox) fitToBbox(loc.bbox, loc.kind === 'feature' ? 18 : 17);
      if (loc.kind === 'feature' && loc.geometry) {
        const featOutline = L.geoJSON(loc.geometry, {
          interactive: false,
          style: {
            color: '#10b981',
            weight: 3.5,
            opacity: 1,
            dashArray: '6 4',
            fillColor: '#10b981',
            fillOpacity: 0.18,
          },
        });
        featOutline.addTo(group);
      }
      addSearchPin(loc, false);
      onSelectFeatureRef.current?.(loc.kind === 'feature' ? loc.featureId ?? null : null, loc.layerId);
      return;
    }

    // B. Koordinat GPS
    if (loc.kind === 'coordinate') {
      map.stop();
      map.setView([loc.lat, loc.lng], 17, { animate: true });
      addSearchPin(loc, true);
      return;
    }

    // C. Alamat / wilayah: arahkan ke wilayah & gambar outline batas zona (4-Tier Boundary Engine)
    if (loc.kind !== 'place') return;
    if (loc.bbox) {
      fitToBbox(loc.bbox, 16);
    } else if (loc.lat !== 0 || loc.lng !== 0) {
      map.stop();
      map.setView([loc.lat, loc.lng], 15, { animate: true });
    }

    const controller = new AbortController();
    boundaryAbortRef.current = controller;
    setIsLoadingBoundary(true);
    const boundary = await fetchBoundary(loc, controller.signal);
    if (controller.signal.aborted) return;
    setIsLoadingBoundary(false);

    let resolvedLoc: PlaceSearchResult = loc;
    if (boundary) {
      const computedBbox = computeGeoJsonBbox(boundary);
      if (computedBbox && (loc.lat === 0 && loc.lng === 0)) {
        resolvedLoc = {
          ...loc,
          lat: (computedBbox[1] + computedBbox[3]) / 2,
          lng: (computedBbox[0] + computedBbox[2]) / 2,
          bbox: computedBbox,
        };
        setActiveLocationPin(resolvedLoc);
      }

      // Outline batas wilayah ala Google Maps: halo putih + garis putus-putus merah tegas + isian tipis
      const halo = L.geoJSON(boundary as GeoJSON.GeoJsonObject, {
        interactive: false,
        style: { color: '#ffffff', weight: 5.5, opacity: 0.4, fill: false },
      });
      const outline = L.geoJSON(boundary as GeoJSON.GeoJsonObject, {
        interactive: false,
        style: {
          color: '#EF4444',
          weight: 3,
          opacity: 1,
          dashArray: '8 5',
          fillColor: '#EF4444',
          fillOpacity: 0.08,
        },
      });
      halo.addTo(group);
      outline.addTo(group);
      const b = outline.getBounds();
      if (b.isValid()) {
        map.stop();
        map.fitBounds(b, { padding: [45, 45], maxZoom: 16, animate: true });
      }
    }

    addSearchPin(resolvedLoc, false);
  };

  const handleClearLocation = () => {
    boundaryAbortRef.current?.abort();
    setIsLoadingBoundary(false);
    setActiveLocationPin(null);
    setSearchQuery('');
    setLocalResults([]);
    setPlaceResults([]);
    setIsSearchDropdownOpen(false);
    searchGroupRef.current?.clearLayers();
    mapRef.current?.closePopup();
  };

  const handleStartDrawAtLocation = () => {
    setIsDrawingMode(true);
    setDrawingPoints([]);
    mapRef.current?.closePopup();
  };

  const allSearchResults: MapSearchResult[] = [...localResults, ...placeResults];
  const selectedEntityInfo = selectedPerusahaan ? findRpnEntity(selectedPerusahaan) : null;
  const companyAccentColor = selectedEntityInfo?.color || '#10b981';
  const companyUniqueWilayah = Array.from(
    new Set(companyLocations.map((c) => c.wilayah).filter(Boolean))
  );
  const companyTotalLayersCount = companyLocations.reduce((s, c) => s + c.layerCount, 0);

  return (
    <div className="relative w-full h-full bg-slate-950 overflow-hidden">
      {/* Leaflet Map Viewport */}
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      {/* 1. MAP SEARCH & LOCATION LOCATOR BAR (Pencarian Lokasi Global & Regional Indonesia) */}
      <div
        ref={searchContainerRef}
        className={`${
          isToolbarOpen || isDrawingMode ? 'hidden sm:block' : 'block'
        } absolute top-2.5 sm:top-3 left-2.5 sm:left-3 right-28 sm:right-auto sm:w-56 md:w-64 z-1000 select-text max-w-full`}
      >
        <div className="relative flex items-center bg-(--map-chrome)/95 border border-(--map-chrome-border) focus-within:border-emerald-500/50 rounded-lg shadow-xl transition-all min-h-11 sm:min-h-0">
          <div className="pl-2.5 text-emerald-400">
            {isSearching ? (
              <svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
            ) : (
              <IconSearch className="w-3.5 h-3.5" />
            )}
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              const val = e.target.value;
              setSearchQuery(val);
              if (val.trim().length < 2) {
                setLocalResults([]);
                setPlaceResults([]);
                setIsSearching(false);
              }
            }}
            onFocus={() => {
              if (allSearchResults.length > 0) setIsSearchDropdownOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && allSearchResults.length > 0) {
                handleSelectLocation(allSearchResults[0]);
              } else if (e.key === 'Escape') {
                setIsSearchDropdownOpen(false);
              }
            }}
            placeholder="Cari Lokasi..."
            className="w-full bg-transparent text-(--map-text) placeholder-text-muted text-xs py-1.5 pl-2 pr-7 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={handleClearLocation}
              className="absolute right-2.5 p-1 text-(--map-text-muted) hover:text-status-danger rounded transition-colors cursor-pointer"
              title="Bersihkan pencarian dan batas wilayah"
            >
              <IconClose className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Dropdown hasil: data internal dulu, lalu wilayah/alamat */}
        {isSearchDropdownOpen && (
          <div className="mt-1.5 bg-(--map-chrome) border border-(--map-chrome-border) rounded-xl shadow-2xl overflow-hidden max-h-80 overflow-y-auto">
            {allSearchResults.length === 0 ? (
              <div className="p-4 text-center text-xs text-(--map-text-muted)">
                {isSearching
                  ? 'Mencari…'
                  : 'Tidak ditemukan. Coba tulis bertingkat, misalnya "Kabupaten Bogor, Dramaga".'}
              </div>
            ) : (
              <>
                {localResults.length > 0 && (
                  <div>
                    <div className="px-3 py-1.5 bg-(--map-chrome-elevated) border-b border-(--map-chrome-border) text-[10px] font-semibold text-(--map-text-muted) tabular-nums">
                      Data kebun Anda ({localResults.length})
                    </div>
                    {localResults.map((loc) => (
                      <SearchResultRow key={loc.id} loc={loc} onSelect={handleSelectLocation} accent="#10B981" />
                    ))}
                  </div>
                )}
                {placeResults.length > 0 && (
                  <div>
                    <div className="px-3 py-1.5 bg-(--map-chrome-elevated) border-y border-(--map-chrome-border) text-[10px] font-semibold text-(--map-text-muted) tabular-nums">
                      Wilayah &amp; alamat ({placeResults.length})
                    </div>
                    {placeResults.map((loc) => (
                      <SearchResultRow key={loc.id} loc={loc} onSelect={handleSelectLocation} accent="#10b981" />
                    ))}
                  </div>
                )}
                {isSearching && (
                  <div className="px-3 py-1.5 text-[10px] text-(--map-text-muted) border-t border-(--map-chrome-border)">Memperbarui hasil…</div>
                )}
              </>
            )}
          </div>
        )}

        {/* Active Location Banner with 1-Click "Buat Lahan di Sini" */}
        {activeLocationPin && !isDrawingMode && (
          <div className="mt-2 bg-emerald-50/95 border border-emerald-200 rounded-xl p-2.5 shadow-xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs animate-in fade-in slide-in-from-top-1">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] text-sky-600 font-semibold flex items-center gap-1">
                <span
                  className={`w-2 h-2 rounded-full bg-emerald-500 ${isLoadingBoundary ? 'animate-pulse' : ''}`}
                  aria-hidden="true"
                />
                <span>{isLoadingBoundary ? 'Memuat batas wilayah…' : 'Peta terarah ke:'}</span>
              </div>
              <div className="font-bold text-(--map-text) truncate text-xs">{activeLocationPin.name}</div>
              <div className="text-[10px] text-(--map-text-muted) truncate">{activeLocationPin.description}</div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleStartDrawAtLocation}
                className="bg-emerald-500 hover:bg-emerald-400 text-bg-ground font-extrabold px-3 py-1.5 rounded-lg text-xs transition-all shadow-md shadow-emerald-900/25 flex items-center gap-1 cursor-pointer"
                title="Mulai Digitasi Lahan di Lokasi Ini"
              >
                <IconPencil className="w-3.5 h-3.5" />
                <span>+ Digitasi Lahan</span>
              </button>
              <button
                type="button"
                onClick={handleClearLocation}
                className="p-1 text-sky-600 hover:text-slate-900 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                title="Hapus Pin Lokasi"
              >
                <IconClose className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Digitize Toolbar (Muncul saat Mode Gambar Lahan Aktif) */}
      {isDrawingMode && (
        <div className="absolute top-2.5 sm:top-4 left-2.5 right-2.5 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-1100 bg-(--map-chrome)/95 border border-emerald-500/50 rounded-xl shadow-2xl p-2 sm:p-2.5 flex flex-wrap items-center justify-between sm:justify-center gap-2 sm:gap-3 animate-in fade-in slide-in-from-top-3">
          <div className="flex items-center gap-2 sm:pr-3 sm:border-r border-(--map-chrome-border)">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <div className="flex items-center gap-1.5 text-xs font-bold text-(--map-text)">
              <IconPencil className="w-4 h-4 text-emerald-400" />
              <span>Tool Gambar Lahan</span>
            </div>
          </div>

          <div className="text-[11px] text-(--map-text-muted) flex items-center gap-2">
            <span>
              Titik: <strong className="text-emerald-400 font-mono tabular-nums">{drawingPoints.length}</strong>
            </span>
            {drawingPoints.length >= 3 && (
              <span className="bg-(--map-chrome-elevated) border border-(--map-chrome-border) px-2 py-0.5 rounded font-mono text-emerald-400 tabular-nums">
                Estimasi Luas: {calculatedAreaHa} Ha
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 pl-2 border-l border-(--map-chrome-border)">
            {drawingPoints.length > 0 && (
              <button
                type="button"
                onClick={handleUndoPoint}
                className="px-2.5 py-1 bg-(--map-chrome-elevated) hover:bg-white/10 border border-(--map-chrome-border) text-(--map-text-muted) hover:text-(--map-text) rounded text-xs transition-colors cursor-pointer nusa-focus"
                title="Hapus titik terakhir"
              >
                Undo Titik
              </button>
            )}
            <button
              type="button"
              onClick={handleCancelDrawing}
              className="px-2.5 py-1 bg-(--map-chrome-elevated) hover:bg-white/10 border border-(--map-chrome-border) text-(--map-text-muted) hover:text-status-danger rounded text-xs transition-colors cursor-pointer nusa-focus"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={drawingPoints.length < 3}
              onClick={handleFinishDrawing}
              className="px-3.5 py-1 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-bg-ground font-bold rounded text-xs transition-all shadow-md shadow-emerald-900/25 cursor-pointer flex items-center gap-1"
              title="Tutup poligon dan buka formulir data lahan"
            >
              <IconCheck className="w-3.5 h-3.5" />
              <span>Selesai &amp; Isi Info Lahan</span>
            </button>
          </div>
        </div>
      )}

      {/* Floating Split Polygon Toolbar (Muncul saat Mode Potong Poligon Aktif) */}
      {isSplitMode && (
        <div className="absolute top-2.5 sm:top-4 left-2.5 right-2.5 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-1100 bg-(--map-chrome)/95 border border-amber-500 rounded-xl shadow-2xl p-2 sm:p-2.5 flex flex-wrap items-center justify-between sm:justify-center gap-2 sm:gap-3 animate-in fade-in slide-in-from-top-3">
          <div className="flex items-center gap-2 sm:pr-3 sm:border-r border-(--map-chrome-border)">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-ping" />
            <span className="text-xs font-bold text-amber-300">Tool Potong Blok</span>
          </div>

          <div className="text-[11px] text-(--map-text-muted) flex items-center gap-2">
            {!splitTargetFeatureId ? (
              <span className="text-amber-200">Klik 1 poligon di peta yang akan dibelah</span>
            ) : (
              <>
                <span>
                  Target:{' '}
                  <strong className="text-(--map-text)">
                    {splitTargetName || `Blok #${splitTargetFeatureId}`}
                  </strong>
                </span>
                <span>
                  Titik garis: <strong className="text-amber-400 font-mono">{splitLinePoints.length}</strong>
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 pl-2 border-l border-(--map-chrome-border)">
            {splitLinePoints.length > 0 && (
              <button
                type="button"
                onClick={() => setSplitLinePoints((prev) => prev.slice(0, -1))}
                className="px-2.5 py-1 bg-(--map-chrome-elevated) hover:bg-white/10 border border-(--map-chrome-border) text-(--map-text-muted) hover:text-(--map-text) rounded text-xs transition-colors cursor-pointer nusa-focus"
              >
                Undo Titik
              </button>
            )}
            <button
              type="button"
              onClick={handleCancelSplit}
              className="px-2.5 py-1 bg-(--map-chrome-elevated) hover:bg-white/10 border border-(--map-chrome-border) text-(--map-text-muted) hover:text-status-danger rounded text-xs transition-colors cursor-pointer nusa-focus"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!splitTargetFeatureId || splitLinePoints.length < 2}
              onClick={handleOpenSplitConfirm}
              className="px-3.5 py-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-bg-ground font-bold rounded text-xs transition-all cursor-pointer flex items-center gap-1"
            >
              <IconCheck className="w-3.5 h-3.5" />
              <span>Potong Poligon</span>
            </button>
          </div>
        </div>
      )}

      {/* Top Right Quick Controls Toolbar (Buka / Tutup Collapsible) */}
      {!isToolbarOpen && !isDrawingMode && !isSplitMode ? (
        <div className="absolute top-2.5 sm:top-3 right-2.5 sm:right-3 z-1000">
          <button
            type="button"
            onClick={() => setIsToolbarOpen(true)}
            className="min-h-11 sm:min-h-0 flex items-center gap-1.5 sm:gap-2 bg-(--map-chrome)/95 hover:bg-(--map-chrome-elevated) border border-(--map-chrome-border) hover:border-emerald-500/50 text-(--map-text) px-3 sm:px-3 py-1.5 rounded-lg shadow-xl text-xs font-semibold transition-all cursor-pointer group"
            title="Buka Toolbar Kontrol Peta & Gambar Lahan"
          >
            <IconPencil className="w-3.5 h-3.5 text-emerald-400 group-hover:scale-110 transition-transform" />
            <span className="sm:hidden">Kontrol</span>
            <span className="hidden sm:inline">Kontrol Peta</span>
            <span className="hidden sm:inline text-[10px] text-emerald-700 bg-emerald-100 px-1.5 py-0.2 rounded font-mono">Buka ▾</span>
          </button>
        </div>
      ) : !isDrawingMode && !isSplitMode ? (
        <div className="absolute top-2.5 sm:top-3 left-2.5 right-2.5 sm:left-auto sm:right-3 z-1000 flex flex-wrap items-center justify-end gap-1.5 bg-(--map-chrome)/95 p-1.5 sm:p-1 rounded-xl border border-(--map-chrome-border) shadow-2xl animate-in fade-in zoom-in-95 duration-100">
          {/* Full Extent / Home */}
          <button
            type="button"
            onClick={() => {
              let minX = Infinity,
                minY = Infinity,
                maxX = -Infinity,
                maxY = -Infinity,
                foundUnion = false;
              for (const l of layers) {
                if (!l.bbox || l.bbox.length !== 4) continue;
                const [w, s, e, n] = l.bbox;
                if (
                  Number.isFinite(w) &&
                  Number.isFinite(s) &&
                  Number.isFinite(e) &&
                  Number.isFinite(n) &&
                  Math.abs(w) <= 180 &&
                  Math.abs(e) <= 180 &&
                  Math.abs(s) <= 90 &&
                  Math.abs(n) <= 90
                ) {
                  minX = Math.min(minX, w);
                  minY = Math.min(minY, s);
                  maxX = Math.max(maxX, e);
                  maxY = Math.max(maxY, n);
                  foundUnion = true;
                }
              }
              if (foundUnion) {
                zoomToBounds([minX, minY, maxX, maxY]);
              } else if (mapRef.current) {
                mapRef.current.setView([-2.5, 117.0], 5, { animate: true });
              }
            }}
            className="p-1.5 rounded-md hover:bg-(--map-chrome-elevated) text-(--map-text-muted) hover:text-emerald-400 transition-colors cursor-pointer"
            title="Zoom ke Seluruh Wilayah (Semua Perusahaan PT RPN)"
          >
            <IconFullExtent className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (isDrawingMode) {
                handleCancelDrawing();
              } else {
                setIsDrawingMode(true);
                setDrawingPoints([]);
              }
            }}
            className={`px-2.5 py-1 rounded-md text-[10px] font-bold border transition-all cursor-pointer flex items-center gap-1.5 nusa-focus ${
              isDrawingMode
                ? 'bg-emerald-500 border-emerald-500/35 text-bg-ground font-extrabold shadow-lg shadow-emerald-900/25'
                : 'bg-(--map-chrome-elevated) border-(--map-chrome-border) text-emerald-400 hover:bg-white/10 hover:border-emerald-400'
            }`}
            title="Klik untuk menggambar Digitasi Blok Baru atau Melaporkan Kendala Lapangan di Peta"
          >
            <IconPencil className="w-3.5 h-3.5" />
            <span>{isDrawingMode ? 'Mode Digitasi Aktif' : 'Digitasi & Lapor Kendala'}</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={() => {
                mapRef.current?.closePopup();
                setIsDrawingMode(false);
                setDrawingPoints([]);
                setIsSplitMode(true);
                setSplitLinePoints([]);
                const targetId = selectedFeatureId ?? null;
                setSplitTargetFeatureId(targetId);
                setSplitTargetName(
                  targetId ? renderedBlokMetaRef.current.get(targetId)?.name || `Blok #${targetId}` : ''
                );
              }}
              className="px-2.5 py-1 rounded-md text-[10px] font-bold border bg-(--map-chrome-elevated) border-(--map-chrome-border) text-amber-300 hover:bg-white/10 hover:border-amber-400 transition-all cursor-pointer flex items-center gap-1.5 nusa-focus"
              title="Belah 1 poligon menjadi 2 blok baru dengan menarik garis potong di peta"
            >
              <span>Potong Blok</span>
            </button>
          )}

          {/* Panel Manajemen Layer & Konten (Vektor & Raster) */}
          <button
            type="button"
            onClick={() => setIsLayersPanelOpen((prev) => !prev)}
            className={`p-1.5 rounded-md transition-colors cursor-pointer flex items-center gap-1 ${
              isLayersPanelOpen
                ? 'bg-slate-100 border border-emerald-500/50 text-emerald-400'
                : 'hover:bg-(--map-chrome-elevated) text-(--map-text-muted) hover:text-emerald-400'
            }`}
            title="Buka Panel Layer & Konten"
          >
            <IconLayers className="w-4 h-4" />
          </button>

          {/* ArcGIS Thematic Symbology Switch: Warna Layer Normal vs Kelas Status & Luas Shapefile */}
          <button
            type="button"
            onClick={() => setSymbologyMode((prev) => (prev === 'default' ? 'rkap' : 'default'))}
            className={`px-2 py-1 rounded-md text-[10px] font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
              symbologyMode === 'rkap'
                ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-400 shadow-md shadow-emerald-900/25'
                : 'bg-(--map-chrome-elevated) border-(--map-chrome-border) text-(--map-text-muted) hover:text-(--map-text)'
            }`}
            title="Alihkan mode pewarnaan: Warna Asli Layer vs Simbologi Tematik Status Lahan & Luas Blok (ArcGIS Standard)"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                symbologyMode === 'rkap' ? 'bg-status-success' : 'bg-text-secondary'
              }`}
            />
            <span>{symbologyMode === 'rkap' ? 'Tema: Status & Luas' : 'Tema: Normal'}</span>
          </button>

          {/* Outline Mode Toggle: Fill+Outline vs Outline Saja */}
          <button
            type="button"
            onClick={() => setIsOutlineOnly((prev) => !prev)}
            className={`px-2 py-1 rounded-md text-[10px] font-bold border transition-colors cursor-pointer flex items-center gap-1 ${
              isOutlineOnly
                ? 'bg-emerald-950/60 border-emerald-500/35 text-sky-600 shadow-xs'
                : 'bg-(--map-chrome-elevated) border-(--map-chrome-border) text-(--map-text-muted) hover:text-(--map-text)'
            }`}
            title="Alihkan antara mode Garis Batas Saja (Outline) dan Isian Berwarna (Fill + Outline) agar citra satelit tembus pandang"
          >
            <span
              className={`w-2 h-2 rounded-xs border ${
                isOutlineOnly ? 'border-sky-300 bg-transparent' : 'border-emerald-500/50 bg-emerald-500'
              }`}
            />
            <span>{isOutlineOnly ? 'Outline Saja' : 'Fill + Outline'}</span>
          </button>

          {/* Labels Toggle */}
          <button
            type="button"
            onClick={() => setShowLabels((prev) => !prev)}
            className={`px-2 py-1 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
              showLabels
                ? 'bg-slate-100 border-emerald-500/50 text-emerald-400'
                : 'bg-(--map-chrome-elevated) border-(--map-chrome-border) text-(--map-text-muted)'
            }`}
            title="Tampilkan / Sembunyikan Label Teks pada Peta"
          >
            Labels
          </button>

          {/* Basemap Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsBasemapMenuOpen((prev) => !prev)}
              className="p-1.5 rounded-md hover:bg-(--map-chrome-elevated) text-(--map-text-muted) hover:text-emerald-400 transition-colors flex items-center gap-1 cursor-pointer"
              title="Pilih Peta Dasar (Basemap)"
            >
              <IconBasemap className="w-4 h-4" />
            </button>

            {isBasemapMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-52 bg-(--map-chrome) border border-(--map-chrome-border) rounded-xl shadow-2xl p-1 z-1010 space-y-1">
                <div className="text-[10px] font-bold text-(--map-text-muted) px-2 py-1">
                  Peta Dasar (Basemap)
                </div>
                {(Object.keys(BASEMAP_STYLES) as LeafletBasemapKey[]).map((key) => {
                  const s = BASEMAP_STYLES[key];
                  const isActive = currentBasemap === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectBasemap(key)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs transition-colors flex items-center justify-between cursor-pointer ${
                        isActive
                          ? 'bg-slate-100 text-emerald-400 font-semibold'
                          : 'hover:bg-(--map-chrome-elevated) text-(--map-text-muted) hover:text-(--map-text)'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate font-medium">{s.name}</div>
                        <div className="text-[10px] text-(--map-text-muted) truncate">{s.description}</div>
                      </div>
                      {isActive && <span className="text-emerald-400 font-bold shrink-0">✓</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-1.5 rounded-md hover:bg-(--map-chrome-elevated) text-(--map-text-muted) hover:text-emerald-400 transition-colors cursor-pointer"
            title="Fullscreen Mode"
          >
            <IconFullscreen className="w-4 h-4" />
          </button>

          {/* Tombol Tutup Toolbar */}
          <button
            type="button"
            onClick={() => {
              setIsToolbarOpen(false);
              setIsBasemapMenuOpen(false);
            }}
            className="px-2 py-1 rounded-md hover:bg-(--map-chrome-elevated) text-(--map-text-muted) hover:text-status-danger transition-colors cursor-pointer border-l border-(--map-chrome-border) ml-0.5 flex items-center gap-1 text-[11px] font-semibold"
            title="Tutup Toolbar Kontrol"
            aria-label="Tutup Toolbar Kontrol"
          >
            <span>✕</span>
            <span className="hidden sm:inline">Tutup</span>
          </button>
        </div>
      ) : null}

      {/* Floating Layer & Contents Panel */}
      {isLayersPanelOpen && (
        <div className="absolute top-14 left-2.5 right-2.5 sm:left-auto sm:right-3 z-1000 sm:w-84 bg-(--map-chrome)/95 border border-(--map-chrome-border) rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[60dvh] sm:max-h-[75vh] animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="h-10 px-3.5 bg-(--map-chrome) border-b border-(--map-chrome-border) flex items-center justify-between">
            <div className="flex items-center gap-2">
              <IconLayers className="w-4 h-4 text-emerald-400" />
              <span className="text-xs font-bold text-(--map-text)">
                Manajemen Layer GIS
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsLayersPanelOpen(false)}
              className="p-1 rounded text-(--map-text-muted) hover:text-(--map-text) hover:bg-(--map-chrome-elevated) cursor-pointer"
            >
              <IconClose className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {/* Seksi Layer Vektor */}
            <div>
              <div className="text-[10px] font-bold text-(--map-text-muted) mb-2 flex items-center justify-between">
                <span>Daftar Peta ({layers.length})</span>
              </div>
              {layers.length === 0 ? (
                <div className="text-[11px] text-(--map-text-muted) py-2 text-center">Belum ada layer vektor</div>
              ) : (
                <div className="space-y-2">
                  {layers.map((l) => (
                    <div
                      key={l.id}
                      className="bg-(--map-chrome-elevated) border border-(--map-chrome-border) rounded-lg p-2.5 space-y-1.5 text-xs shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <input
                            type="checkbox"
                            checked={l.terlihat}
                            onChange={(e) => onToggleLayerVisibility?.(l.id, e.target.checked)}
                            className="rounded text-emerald-400 focus:ring-emerald-500 bg-(--map-canvas) border-(--map-chrome-border) cursor-pointer accent-emerald-500"
                          />
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: l.warna || '#00D2FF' }}
                          />
                          <span className="truncate text-(--map-text) font-semibold" title={l.nama_layer}>
                            {l.nama_layer}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[10px] font-mono text-(--map-text-muted) bg-(--map-canvas) border border-(--map-chrome-border) px-1.5 py-0.5 rounded tabular-nums">
                            {l.jumlah_fitur} fitur
                          </span>
                          {l.bbox && (
                            <button
                              type="button"
                              onClick={() => zoomToBounds(l.bbox!)}
                              className="p-1 text-(--map-text-muted) hover:text-emerald-400 hover:bg-white/10 rounded cursor-pointer nusa-focus"
                              title="Zoom ke Layer"
                            >
                              <IconFullExtent className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Export Baris Layer */}
                      <div className="flex items-center justify-between pt-1 border-t border-(--map-chrome-border) text-[10px]">
                        <span className="text-(--map-text-muted)">Ekspor Layer:</span>
                        <div className="flex items-center gap-1.5">
                          <a
                            href={`/api/gis/export?layer_id=${l.id}&format=geojson`}
                            target="_blank"
                            download={`${l.nama_layer}.geojson`}
                            className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30 font-semibold transition-colors flex items-center gap-1"
                          >
                            <IconDownload className="w-3 h-3" />
                            <span>GeoJSON</span>
                          </a>
                          <a
                            href={`/api/gis/export?layer_id=${l.id}&format=kml`}
                            target="_blank"
                            download={`${l.nama_layer}.kml`}
                            className="px-2 py-0.5 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 font-semibold transition-colors flex items-center gap-1"
                          >
                            <IconDownload className="w-3 h-3" />
                            <span>KML</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Seksi Layer Raster */}
            <div>
              <div className="text-[10px] font-bold text-status-warning mb-2 flex items-center justify-between">
                <span>Layer Raster ({rasterLayers.length})</span>
                <span className="text-[9px] bg-amber-950/80 text-amber-300 border border-amber-800/60 px-1.5 py-0.5 rounded font-mono">
                  GeoTIFF
                </span>
              </div>
              {rasterLayers.length === 0 ? (
                <div className="text-[11px] text-(--map-text-muted) py-2 text-center">
                  Belum ada layer raster GeoTIFF
                </div>
              ) : (
                <div className="space-y-2">
                  {rasterLayers.map((r) => (
                    <div
                      key={r.id}
                      className="bg-(--map-chrome-elevated) border border-(--map-chrome-border) rounded-lg p-2.5 space-y-2 shadow-xs"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <input
                            type="checkbox"
                            checked={r.terlihat}
                            onChange={(e) => onToggleRasterVisibility?.(r.id, e.target.checked)}
                            className="rounded text-amber-500 focus:ring-amber-500 bg-(--map-canvas) border-(--map-chrome-border) cursor-pointer"
                          />
                          <span className="truncate text-(--map-text) font-semibold" title={r.nama_layer}>
                            {r.nama_layer}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[9px] font-mono bg-emerald-950 text-emerald-300 border border-emerald-800 px-1.5 py-0.5 rounded">
                            {r.tipe_raster}
                          </span>
                          {r.bbox && (
                            <button
                              type="button"
                              onClick={() => zoomToBounds(r.bbox!)}
                              className="p-1 text-(--map-text-muted) hover:text-emerald-400 hover:bg-slate-100 rounded cursor-pointer"
                              title="Zoom ke Citra Raster"
                            >
                              <IconFullExtent className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Slider Opasitas Transparansi */}
                      <div className="flex items-center gap-2 text-[10px] text-(--map-text-muted) pt-1">
                        <span className="shrink-0">Opasitas:</span>
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.05"
                          value={r.transparansi ?? 0.85}
                          onChange={(e) => onChangeRasterOpacity?.(r.id, parseFloat(e.target.value))}
                          className="flex-1 accent-emerald-500 h-1 bg-(--map-canvas) rounded-lg cursor-pointer"
                        />
                        <span className="font-mono w-7 text-right tabular-nums text-(--map-text)">
                          {Math.round((r.transparansi ?? 0.85) * 100)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Kartu Ringkasan Sebaran Lokasi / Wilayah Perusahaan Terpilih */}
      {selectedPerusahaan && !isDrawingMode && (
        <div className="absolute bottom-9 left-2.5 sm:bottom-10 sm:left-3 z-990 w-[calc(100%-20px)] max-w-77.5 bg-(--map-chrome)/95 border border-(--map-chrome-border) rounded-xl shadow-2xl overflow-hidden text-xs">
          <div
            className="px-3 py-2 bg-(--map-chrome-elevated) border-b border-(--map-chrome-border) flex items-center justify-between gap-2"
            style={{ borderTopWidth: 2, borderTopColor: companyAccentColor }}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: companyAccentColor }}
                />
                <span className="font-bold text-(--map-text) truncate">
                  {selectedEntityInfo
                    ? `${selectedEntityInfo.code} · ${selectedEntityInfo.commodityLabel}`
                    : selectedPerusahaan}
                </span>
              </div>
              <div className="text-[10px] text-(--map-text-muted) truncate mt-0.5">
                {selectedEntityInfo ? `${selectedEntityInfo.fullName} (PT RPN)` : 'Lingkup PT RPN'}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsCompanyCardCollapsed((prev) => !prev)}
                aria-label={isCompanyCardCollapsed ? 'Perluas daftar lokasi' : 'Ringkas daftar lokasi'}
                className="px-1.5 py-0.5 rounded text-[10px] text-(--map-text-muted) hover:text-(--map-text) hover:bg-white/10 transition-colors cursor-pointer"
              >
                {isCompanyCardCollapsed ? 'Buka' : 'Tutup'}
              </button>
              {onClearPerusahaan && (
                <button
                  type="button"
                  onClick={onClearPerusahaan}
                  aria-label="Hapus filter perusahaan"
                  className="p-1 rounded text-(--map-text-muted) hover:text-status-danger hover:bg-white/10 transition-colors cursor-pointer"
                  title="Tampilkan semua perusahaan PT RPN"
                >
                  <IconClose className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Ringkasan Angka Wilayah & Lokasi */}
          <div className="grid grid-cols-3 divide-x divide-slate-200 bg-(--map-canvas)/80 border-b border-(--map-chrome-border) text-center py-1.5">
            <div className="px-1.5">
              <div className="text-sm font-black font-mono tabular-nums" style={{ color: companyAccentColor }}>
                {companyUniqueWilayah.length}
              </div>
              <div className="text-[9.5px] text-(--map-text-muted)">Wilayah</div>
            </div>
            <div className="px-1.5">
              <div className="text-sm font-black text-(--map-text) font-mono tabular-nums">
                {companyLocations.length}
              </div>
              <div className="text-[9.5px] text-(--map-text-muted)">Kebun / Lokasi</div>
            </div>
            <div className="px-1.5">
              <div className="text-sm font-black text-status-success font-mono tabular-nums">
                {stats?.total_luas_ha
                  ? `${Number(stats.total_luas_ha).toLocaleString('id-ID', { maximumFractionDigits: 1 })} Ha`
                  : `${companyTotalLayersCount} Lyr`}
              </div>
              <div className="text-[9.5px] text-(--map-text-muted)">
                {stats?.total_luas_ha ? 'Total Luas' : 'Layer SHP'}
              </div>
            </div>
          </div>

          {!isCompanyCardCollapsed && (
            <div className="max-h-36 overflow-y-auto p-2 space-y-1">
              {companyLocations.length === 0 ? (
                <div className="p-2 text-[11px] text-(--map-text-muted) leading-relaxed text-center">
                  Belum ada peta lokasi untuk <strong className="text-(--map-text)">{selectedPerusahaan}</strong>. Unggah folder SHP dari Drive melalui tombol <strong className="text-emerald-400">Upload Data</strong>.
                </div>
              ) : (
                companyLocations.map((loc, idx) => (
                  <button
                    key={loc.kebunId}
                    type="button"
                    onClick={() => {
                      if (loc.bbox) zoomToBounds(loc.bbox);
                      onSelectCompanyLocation?.(loc.kebunId);
                    }}
                    className="w-full text-left px-2 py-1.5 rounded-lg bg-(--map-chrome-elevated) hover:bg-white/10 border border-(--map-chrome-border) hover:border-emerald-500/50 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full text-[10px] font-extrabold font-mono flex items-center justify-center shrink-0 text-bg-ground"
                        style={{ backgroundColor: companyAccentColor }}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-(--map-text) text-[11px] truncate">
                          {loc.namaKebun}
                        </div>
                        <div className="text-[10px] text-(--map-text-muted) truncate">{loc.wilayah}</div>
                      </div>
                    </div>
                    <span className="text-[9.5px] font-mono text-emerald-400 shrink-0">
                      {loc.layerCount} SHP
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Legenda status blok — ringkas; klik item untuk filter warna */}
      {!isDrawingMode && !isSplitMode && currentBasemap !== 'bmkg_weather' && (
        <div
          className="absolute bottom-14 left-3 z-994 max-w-[calc(100%-5.5rem)] nusa-glass-control overflow-hidden text-xs"
          role="region"
          aria-label="Legenda warna status blok"
        >
          <button
            type="button"
            onClick={() => setIsLegendCollapsed((prev) => !prev)}
            className="w-full px-2.5 py-2 flex items-center gap-2 text-left hover:bg-slate-50 cursor-pointer nusa-focus min-h-10"
            aria-expanded={!isLegendCollapsed}
          >
            <span className="font-medium text-(--map-text) shrink-0">Legenda</span>
            <span className="flex items-center gap-1" aria-hidden>
              {(['normal', 'moderate', 'high', 'critical'] as RiskTier[]).map((tierKey) => (
                <span
                  key={tierKey}
                  className="w-3 h-3 rounded-sm border border-slate-300"
                  style={{ backgroundColor: RISK_TIER_META[tierKey].color }}
                />
              ))}
            </span>
            <span className="ml-auto text-slate-500 text-[10px]" aria-hidden>
              {isLegendCollapsed ? '▾' : '▴'}
            </span>
          </button>

          {!isLegendCollapsed && (
            <div className="px-2 pb-2 pt-0.5 border-t border-(--map-chrome-border)">
              <div className="grid grid-cols-2 gap-1">
                {(['normal', 'moderate', 'high', 'critical'] as RiskTier[]).map((tierKey) => {
                  const meta = RISK_TIER_META[tierKey];
                  const isSelected = selectedRiskFilter === tierKey;
                  return (
                    <button
                      key={tierKey}
                      type="button"
                      onClick={() =>
                        setSelectedRiskFilter((prev) => (prev === tierKey ? 'all' : tierKey))
                      }
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md cursor-pointer nusa-focus transition-colors ${
                        isSelected
                          ? 'bg-emerald-50 ring-1 ring-emerald-500/45'
                          : 'hover:bg-slate-50'
                      }`}
                      title={`Saring blok: ${meta.shortLabel}`}
                      aria-pressed={isSelected}
                    >
                      <span
                        className="w-3 h-3 rounded-sm shrink-0 border border-slate-300"
                        style={{ backgroundColor: meta.color }}
                        aria-hidden
                      />
                      <span className="text-(--map-text) font-medium truncate">{meta.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
              {selectedRiskFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setSelectedRiskFilter('all')}
                  className="mt-1.5 w-full py-1 text-[11px] text-emerald-700 hover:text-emerald-800 font-medium text-center cursor-pointer nusa-focus"
                >
                  Tampilkan semua
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Panel Kontrol & Switch Radar Hujan saat Mode "Peta Cuaca & Suhu BMKG" Aktif */}
      {currentBasemap === 'bmkg_weather' && !isDrawingMode && (
        <div className="absolute bottom-9 right-14 sm:bottom-10 sm:right-14 z-995 w-[calc(100%-70px)] max-w-75 bg-(--map-chrome)/95 border border-emerald-500/50 rounded-xl shadow-2xl overflow-hidden text-xs">
          <div className="px-3 py-2 bg-(--map-chrome-elevated) border-b border-(--map-chrome-border) flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-sm">⛅</span>
              <div className="min-w-0">
                <div className="font-extrabold text-(--map-text) text-[11px] truncate">
                  Peta Cuaca &amp; Suhu BMKG
                </div>
                <div className="text-[9.5px] text-emerald-400 truncate">
                  {kebunWeatherCount} Unit Kebun · Klik Peta Cek Cuaca
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleSelectBasemap('google_sat')}
              className="px-2 py-0.5 rounded bg-(--map-chrome) hover:bg-white/10 border border-(--map-chrome-border) text-[10px] font-semibold text-(--map-text-muted) hover:text-(--map-text) cursor-pointer shrink-0 nusa-focus"
              title="Kembali ke Citra Satelit HD"
            >
              Satelit
            </button>
          </div>

          <div className="p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2 bg-(--map-canvas) border border-(--map-chrome-border) rounded-lg px-2.5 py-1.5">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-(--map-text)">
                  Overlay Radar Awan Hujan
                </div>
                <div className="text-[9.5px] text-(--map-text-muted)">
                  {isWeatherRadarOn
                    ? `Aktif${radarFrameTime ? ` · Update ${radarFrameTime}` : ''}`
                    : 'Nonaktif (Poligon Jernih)'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={isWeatherRadarOn}
                onClick={() => setIsWeatherRadarOn((prev) => !prev)}
                className={`w-10 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center cursor-pointer ${
                  isWeatherRadarOn
                    ? 'bg-emerald-500 justify-end'
                    : 'bg-(--map-chrome-elevated) border border-(--map-chrome-border) justify-start'
                }`}
                title="Tampilkan atau sembunyikan lapisan warna radar hujan di atas peta"
              >
                <span
                  className={`w-4 h-4 rounded-full ${
                    isWeatherRadarOn ? 'bg-[#051320]' : 'bg-text-muted'
                  }`}
                />
              </button>
            </div>

            <div className="text-[10px] text-(--map-text-muted) leading-snug px-0.5">
              Klik <strong className="text-emerald-400">badge suhu (°C)</strong> di setiap kebun atau <strong className="text-(--map-text)">klik titik mana saja</strong> di peta untuk melihat suhu, kelembapan, angin, dan prakiraan 3 hari.
            </div>
          </div>
        </div>
      )}

      {/* Indikator Inspeksi / Sinkronisasi */}
      {loadingLayers && (
        <div className="absolute top-3 left-3 z-1000 bg-slate-900/90 border border-slate-800 text-emerald-300 px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-2 shadow-lg">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
          <span>Memuat peta blok kebun...</span>
        </div>
      )}

      {(loadingWeather || inspectingWeatherPoint) && (
        <div className="absolute top-12 left-3 z-1000 bg-(--map-chrome)/95 border border-emerald-500/50 text-emerald-400 px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-2 shadow-lg">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
          <span>
            {inspectingWeatherPoint
              ? 'Memuat data cuaca & suhu titik koordinat...'
              : 'Memuat data cuaca & suhu BMKG unit kebun...'}
          </span>
        </div>
      )}

      {inspectingPixel && (
        <div className="absolute top-12 left-3 z-1000 bg-slate-900/90 border border-amber-800 text-amber-300 px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-2 shadow-lg">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
          <span>Menginspeksi nilai piksel GeoTIFF...</span>
        </div>
      )}

      {/* Modal Pengisian Informasi Lahan Baru */}
      <CreateParcelModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setIsDrawingMode(false);
          setDrawingPoints([]);
          setMouseLatLng(null);
        }}
        coordinates={completedGeoJsonCoords}
        calculatedAreaHa={calculatedAreaHa}
        layers={layers}
        defaultLayerId={layers.find((l) => l.terlihat)?.id || layers[0]?.id}
        onSuccess={(newFeature, layerId) => {
          // Bersihkan cache layer dan refresh data
          geojsonCacheRef.current.delete(layerId);
          setIsDrawingMode(false);
          setDrawingPoints([]);
          setMouseLatLng(null);
          if (onFeatureCreated) {
            onFeatureCreated(newFeature, layerId);
          }
        }}
      />
      {/* Modal Penamaan Hasil Potong Poligon */}
      {isSplitModalOpen && (
        <div className="fixed inset-0 z-1300 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-(--map-chrome) border border-amber-500/50 rounded-2xl shadow-2xl max-w-md w-full p-5 text-(--map-text) space-y-4">
            <div>
              <h3 className="text-sm font-bold text-amber-300">Simpan Hasil Potong Poligon</h3>
              <p className="text-xs text-(--map-text-muted) mt-1">
                Beri nama untuk masing-masing blok baru. Poligon lama dipindahkan ke Tempat Sampah agar tetap aman.
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-(--map-text-muted) mb-1">Nama Blok Bagian 1</label>
                <input
                  type="text"
                  value={splitPartNames[0]}
                  onChange={(e) => setSplitPartNames([e.target.value, splitPartNames[1]])}
                  className="w-full bg-(--map-chrome-elevated) border border-(--map-chrome-border) focus:border-amber-400 rounded-lg px-3 py-2 text-xs text-(--map-text) focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-(--map-text-muted) mb-1">Nama Blok Bagian 2</label>
                <input
                  type="text"
                  value={splitPartNames[1]}
                  onChange={(e) => setSplitPartNames([splitPartNames[0], e.target.value])}
                  className="w-full bg-(--map-chrome-elevated) border border-(--map-chrome-border) focus:border-amber-400 rounded-lg px-3 py-2 text-xs text-(--map-text) focus:outline-none"
                />
              </div>
              {splitError && (
                <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/40 text-xs text-rose-300">
                  {splitError}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-(--map-chrome-border)">
              <button
                type="button"
                disabled={splitLoading}
                onClick={() => setIsSplitModalOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-(--map-chrome-elevated) border border-(--map-chrome-border) text-xs font-semibold text-(--map-text-muted) hover:text-(--map-text) cursor-pointer disabled:opacity-50"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={splitLoading}
                onClick={handleSubmitSplit}
                className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-bg-ground text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {splitLoading ? 'Memotong...' : 'Simpan & Potong'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
