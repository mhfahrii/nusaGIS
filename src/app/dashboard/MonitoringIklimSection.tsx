'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type * as LType from 'leaflet';
import {
  fetchBmkgAgroWeather,
  fetchLatestRainRadarTileUrl,
  formatCompassDirection,
  type LocationWeatherReport,
  type WeatherIconKind,
} from '@/lib/gis/bmkgWeather';
import type { DataMakroKebun } from '@/types/perkebunan';
import type { LayerPeta } from '@/types/gis';
import { exportRowsToCsv } from '@/lib/exportCsv';
import type { KebunRecord } from './dashboardHelpers';

interface MonitoringIklimSectionProps {
  kebunList: KebunRecord[];
  layersList: LayerPeta[];
  selectedKebunId: number | null;
  periodeBulan: string;
  makroList: DataMakroKebun[];
  filterBar?: React.ReactNode;
}

type ClimateLayerKey = 'clouds' | 'humidity' | 'wind' | 'temp' | 'rain' | 'uv_pressure';

interface KebunWeatherStation {
  kebunId: number;
  namaKebun: string;
  lokasi: string;
  komoditas: string;
  lat: number;
  lng: number;
  fieldCondition?: string | null;
}

const CLIMATE_LAYERS: {
  key: ClimateLayerKey;
  label: string;
  unit: string;
  gradient: string;
  ticks: [string, string, string, string];
}[] = [
  {
    key: 'clouds',
    label: 'Awan',
    unit: '%',
    gradient: 'linear-gradient(90deg, #1E293B 0%, #64748B 40%, #CBD5E1 75%, #F8FAFC 100%)',
    ticks: ['0%', '35%', '70%', '100%'],
  },
  {
    key: 'humidity',
    label: 'Kelembaban',
    unit: '%',
    gradient: 'linear-gradient(90deg, #F59E0B 0%, #10B981 35%, #06B6D4 70%, #8B5CF6 100%)',
    ticks: ['30%', '55%', '80%', '100%'],
  },
  {
    key: 'wind',
    label: 'Angin',
    unit: 'km/j',
    gradient: 'linear-gradient(90deg, #38BDF8 0%, #10B981 35%, #FACC15 70%, #EF4444 100%)',
    ticks: ['0', '15', '30', '50+'],
  },
  {
    key: 'temp',
    label: 'Suhu',
    unit: '°C',
    gradient: 'linear-gradient(90deg, #2563EB 0%, #10B981 35%, #F59E0B 70%, #DC2626 100%)',
    ticks: ['16°', '24°', '30°', '38°C'],
  },
  {
    key: 'rain',
    label: 'Hujan',
    unit: 'mm',
    gradient: 'linear-gradient(90deg, #0EA5E9 0%, #10B981 35%, #FACC15 65%, #EF4444 85%, #C026D3 100%)',
    ticks: ['0', '5', '20', '50+ mm'],
  },
  {
    key: 'uv_pressure',
    label: 'UV & Tekanan',
    unit: 'UV',
    gradient: 'linear-gradient(90deg, #22C55E 0%, #EAB308 35%, #F97316 65%, #A855F7 100%)',
    ticks: ['UV 1', 'UV 4', 'UV 8', 'UV 11+'],
  },
];

function resolveKebunCoordinates(kebun: KebunRecord, layersList: LayerPeta[], idx: number): [number, number] {
  const matchingLayers = layersList.filter(
    (l) => Number(l.kebun_id) === Number(kebun.id) && l.bbox && l.bbox.length === 4
  );
  if (matchingLayers.length > 0 && matchingLayers[0].bbox) {
    const [w, s, e, n] = matchingLayers[0].bbox;
    if (Number.isFinite(w) && Number.isFinite(s) && Number.isFinite(e) && Number.isFinite(n)) {
      return [(s + n) / 2, (w + e) / 2];
    }
  }

  const hint = `${kebun.nama_kebun} ${kebun.kabupaten_kota || ''} ${kebun.wilayah || ''} ${kebun.provinsi || ''}`.toLowerCase();
  if (hint.includes('gamboeng') || hint.includes('bandung') || hint.includes('ciwidey')) return [-7.1438, 107.5162];
  if (hint.includes('pasuruan') || hint.includes('pakuncen') || hint.includes('bakalan')) return [-7.6453, 112.9075];
  if (hint.includes('bogor') || hint.includes('ciapus')) return [-6.5971, 106.806];
  if (hint.includes('cianjur') || hint.includes('puncak')) return [-6.8168, 107.1425];
  if (hint.includes('malang')) return [-7.9797, 112.6304];
  if (hint.includes('jember')) return [-8.1845, 113.6681];
  if (hint.includes('medan') || hint.includes('sumatera utara') || hint.includes('sei')) return [3.5952, 98.6722];
  if (hint.includes('sembawa') || hint.includes('sumatera selatan') || hint.includes('palembang')) return [-2.9275, 104.5364];

  const offsets = [
    [-7.14, 107.52],
    [-7.65, 112.9],
    [-6.6, 106.8],
    [-8.18, 113.67],
    [3.59, 98.67],
  ];
  const base = offsets[idx % offsets.length];
  return [base[0] + ((idx * 0.015) % 0.08), base[1] + ((idx * 0.015) % 0.08)];
}

function getSvgWeatherMarkup(kind: WeatherIconKind, size = 20): string {
  if (kind === 'thunderstorm') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M17.5 17H7a4.5 4.5 0 0 1-.8-8.93A6 6 0 0 1 17.8 9.5a3.75 3.75 0 0 1-.3 7.5Z" fill="#334155" stroke="#94A3B8" stroke-width="1.5"/>
      <path d="M13 11L9.5 16H13L11.5 22L16.5 15.5H13L14.5 11H13Z" fill="#FACC15" stroke="#FEF08A" stroke-width="0.9" stroke-linejoin="round"/>
    </svg>`;
  }
  if (kind === 'rain') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M17.5 15.5H6.8a4.3 4.3 0 0 1-.7-8.54A5.8 5.8 0 0 1 17.4 8.2a3.65 3.65 0 0 1 .1 7.3Z" fill="#1E3A5F" stroke="#38BDF8" stroke-width="1.5"/>
      <line x1="8.5" y1="18" x2="7.5" y2="21.5" stroke="#38BDF8" stroke-width="1.8" stroke-linecap="round"/>
      <line x1="12.5" y1="18" x2="11.5" y2="21.5" stroke="#38BDF8" stroke-width="1.8" stroke-linecap="round"/>
      <line x1="16.5" y1="18" x2="15.5" y2="21.5" stroke="#38BDF8" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`;
  }
  if (kind === 'clear') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="12" cy="12" r="4.5" fill="#F59E0B" stroke="#FDE68A" stroke-width="1.5"/>
      <path d="M12 2.5v2.5M12 19v2.5M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2.5 12H5M19 12h2.5M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77" stroke="#FBBF24" stroke-width="1.7" stroke-linecap="round"/>
    </svg>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M17.5 18H7a4.5 4.5 0 0 1-.8-8.93A6 6 0 0 1 17.8 10.5a3.75 3.75 0 0 1-.3 7.5Z" fill="#334155" stroke="#CBD5E1" stroke-width="1.5"/>
  </svg>`;
}

function getWindArrowSvg(deg: number, color: string, size = 20): string {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" style="transform:rotate(${deg}deg);" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 3L18 19L12 15.5L6 19L12 3Z" fill="${color}" stroke="#0A1120" stroke-width="1.2" stroke-linejoin="round"/>
  </svg>`;
}

function LayerRailIcon({ layerKey, className = 'w-4 h-4' }: { layerKey: ClimateLayerKey; className?: string }) {
  switch (layerKey) {
    case 'clouds':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
        </svg>
      );
    case 'humidity':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
        </svg>
      );
    case 'wind':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <path d="M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2" />
          <path d="M9.6 4.6A2 2 0 1 1 11 8H2" />
          <path d="M12.6 19.4A2 2 0 1 0 14 16H2" />
        </svg>
      );
    case 'temp':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z" />
        </svg>
      );
    case 'rain':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
          <path d="M8 19v2M12 19v2M16 19v2" />
        </svg>
      );
    case 'uv_pressure':
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      );
  }
}

function WeatherSvgIcon({ kind, className = 'w-5 h-5' }: { kind: WeatherIconKind; className?: string }) {
  if (kind === 'thunderstorm') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M17.5 17H7a4.5 4.5 0 0 1-.8-8.93A6 6 0 0 1 17.8 9.5a3.75 3.75 0 0 1-.3 7.5Z"
          fill="#334155"
          stroke="#94A3B8"
          strokeWidth={1.5}
        />
        <path
          d="M13 11L9.5 16H13L11.5 22L16.5 15.5H13L14.5 11H13Z"
          fill="#FACC15"
          stroke="#FEF08A"
          strokeWidth={0.9}
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'rain') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M17.5 15.5H6.8a4.3 4.3 0 0 1-.7-8.54A5.8 5.8 0 0 1 17.4 8.2a3.65 3.65 0 0 1 .1 7.3Z"
          fill="#1E3A5F"
          stroke="#38BDF8"
          strokeWidth={1.5}
        />
        <line x1="8.5" y1="18" x2="7.5" y2="21.5" stroke="#38BDF8" strokeWidth={1.8} strokeLinecap="round" />
        <line x1="12.5" y1="18" x2="11.5" y2="21.5" stroke="#38BDF8" strokeWidth={1.8} strokeLinecap="round" />
        <line x1="16.5" y1="18" x2="15.5" y2="21.5" stroke="#38BDF8" strokeWidth={1.8} strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'clear') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="4.5" fill="#F59E0B" stroke="#FDE68A" strokeWidth={1.5} />
        <path
          d="M12 2.5v2.5M12 19v2.5M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2.5 12H5M19 12h2.5M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77"
          stroke="#FBBF24"
          strokeWidth={1.7}
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M17.5 18H7a4.5 4.5 0 0 1-.8-8.93A6 6 0 0 1 17.8 10.5a3.75 3.75 0 0 1-.3 7.5Z"
        fill="#334155"
        stroke="#CBD5E1"
        strokeWidth={1.5}
      />
    </svg>
  );
}

function resolveDaySnapshot(report: LocationWeatherReport, dayIdx: number, fieldCondition?: string | null) {
  if (dayIdx === 0 || !report.dailyForecast[dayIdx]) {
    const kind: WeatherIconKind =
      fieldCondition === 'hujan_petir' || report.iconKind === 'thunderstorm'
        ? 'thunderstorm'
        : fieldCondition === 'hujan_lebat' ||
          fieldCondition === 'hujan_ringan' ||
          report.iconKind === 'rain' ||
          report.precipitationMm > 0.2
        ? 'rain'
        : report.iconKind === 'clear' && fieldCondition !== 'berawan'
        ? 'clear'
        : 'cloudy';

    return {
      dayName: 'Hari Ini (Live)',
      tempC: report.temperatureC,
      precipMm: report.precipitationMm,
      cloudPct: report.cloudCoverPct,
      humidityPct: report.humidityPct,
      windKmh: report.windSpeedKmh,
      windDeg: report.windDirectionDeg,
      uvIndex: report.dailyForecast[0]?.uvIndexMax ?? 6,
      pressureHpa: report.surfacePressureHpa,
      kind,
      label:
        kind === 'thunderstorm'
          ? 'Hujan Petir'
          : kind === 'rain'
          ? report.precipitationMm >= 5
            ? 'Hujan Deras'
            : 'Hujan Biasa'
          : kind === 'clear'
          ? 'Cerah'
          : report.conditionLabel || 'Berawan',
    };
  }

  const d = report.dailyForecast[dayIdx];
  const avgTemp = Number(((d.tempMaxC + d.tempMinC) / 2).toFixed(1));
  const estCloud = d.iconKind === 'clear' ? 15 : d.iconKind === 'cloudy' ? 68 : 92;
  const estRh = Math.min(98, Math.max(45, Math.round(report.humidityPct + (d.precipitationProbPct - 40) * 0.3)));
  return {
    dayName: d.dayName,
    tempC: avgTemp,
    precipMm: d.precipitationMm,
    cloudPct: estCloud,
    humidityPct: estRh,
    windKmh: d.windMaxKmh ?? report.windSpeedKmh,
    windDeg: (report.windDirectionDeg + dayIdx * 28) % 360,
    uvIndex: d.uvIndexMax ?? 6,
    pressureHpa: report.surfacePressureHpa,
    kind: d.iconKind,
    label: d.conditionLabel,
  };
}

function getLayerVisualForStation(layer: ClimateLayerKey, snap: ReturnType<typeof resolveDaySnapshot>) {
  switch (layer) {
    case 'temp': {
      const color = snap.tempC >= 33 ? '#EF4444' : snap.tempC >= 28 ? '#F59E0B' : snap.tempC >= 22 ? '#10B981' : '#3B82F6';
      return { color, radiusM: 32000, mainText: `${snap.tempC}°C`, subText: snap.tempC >= 32 ? 'Panas' : 'Sejuk' };
    }
    case 'clouds': {
      const color = snap.cloudPct >= 80 ? '#E2E8F0' : snap.cloudPct >= 45 ? '#94A3B8' : '#38BDF8';
      return { color, radiusM: 36000, mainText: `${snap.cloudPct}%`, subText: 'Awan' };
    }
    case 'humidity': {
      const color = snap.humidityPct >= 85 ? '#A855F7' : snap.humidityPct >= 70 ? '#06B6D4' : snap.humidityPct >= 50 ? '#10B981' : '#F59E0B';
      return { color, radiusM: 34000, mainText: `${snap.humidityPct}%`, subText: snap.humidityPct >= 85 ? 'Lembab' : 'RH' };
    }
    case 'wind': {
      const color = snap.windKmh >= 25 ? '#EF4444' : snap.windKmh >= 15 ? '#FACC15' : '#38BDF8';
      return { color, radiusM: 28000, mainText: `${snap.windKmh} km/j`, subText: formatCompassDirection(snap.windDeg) };
    }
    case 'uv_pressure': {
      const color = snap.uvIndex >= 9 ? '#A855F7' : snap.uvIndex >= 6 ? '#F97316' : snap.uvIndex >= 3 ? '#EAB308' : '#22C55E';
      return { color, radiusM: 30000, mainText: `UV ${snap.uvIndex}`, subText: `${snap.pressureHpa} hPa` };
    }
    case 'rain':
    default: {
      const color =
        snap.kind === 'thunderstorm' ? '#EF4444' : snap.kind === 'rain' ? '#0EA5E9' : snap.kind === 'clear' ? '#F59E0B' : '#64748B';
      return {
        color,
        radiusM: snap.kind === 'thunderstorm' ? 40000 : snap.kind === 'rain' ? 35000 : 22000,
        mainText: `${snap.tempC}°C`,
        subText: snap.kind === 'thunderstorm' ? 'PETIR' : snap.kind === 'rain' ? `${snap.precipMm}mm` : `${snap.cloudPct}%`,
      };
    }
  }
}

export default function MonitoringIklimSection({
  kebunList,
  layersList,
  selectedKebunId,
  periodeBulan,
  makroList,
  filterBar,
}: MonitoringIklimSectionProps) {
  const climateMapTopRef = useRef<HTMLDivElement | null>(null);
  const climateDetailsRef = useRef<HTMLDivElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const leafletRef = useRef<typeof LType | null>(null);
  const overlayGroupRef = useRef<LType.LayerGroup | null>(null);
  const markersGroupRef = useRef<LType.LayerGroup | null>(null);
  const radarTileRef = useRef<LType.TileLayer | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(true);
  const [isLayerRailOpen, setIsLayerRailOpen] = useState(true);
  const [activeLayer, setActiveLayer] = useState<ClimateLayerKey>('rain');
  const [showLabels, setShowLabels] = useState(true);
  const [isRadarOn, setIsRadarOn] = useState(true);
  const [radarOpacity, setRadarOpacity] = useState(0.68);
  const radarOpacityRef = useRef(0.68);
  const [radarFrameTime, setRadarFrameTime] = useState<string | null>(null);

  // Indeks hari terpilih dari kartu prakiraan 7 hari di bawah (0 = Hari Ini)
  const [forecastDayIndex, setForecastDayIndex] = useState(0);

  const [stationReports, setStationReports] = useState<Record<number, LocationWeatherReport>>({});
  const [customPointWeather, setCustomPointWeather] = useState<{
    title: string;
    subtitle: string;
    report: LocationWeatherReport;
  } | null>(null);
  const [activeStationId, setActiveStationId] = useState<number | null>(null);
  const [loadingStations, setLoadingStations] = useState(false);
  const [iklimDetailTab, setIklimDetailTab] = useState<'prakiraan' | 'ombrometer'>('prakiraan');
  const [makroPage, setMakroPage] = useState(1);
  const MAKRO_PAGE_SIZE = 8;

  const stations = useMemo<KebunWeatherStation[]>(() => {
    const targetKebun = selectedKebunId
      ? kebunList.filter((k) => Number(k.id) === Number(selectedKebunId))
      : kebunList;
    const list = targetKebun.length > 0 ? targetKebun : kebunList;
    return list.map((k, idx) => {
      const [lat, lng] = resolveKebunCoordinates(k, layersList, idx);
      const latestField = makroList.find((m) => Number(m.kebun_id) === Number(k.id));
      return {
        kebunId: Number(k.id),
        namaKebun: k.nama_kebun,
        lokasi: k.kabupaten_kota || k.wilayah || k.provinsi || 'Indonesia',
        komoditas: k.komoditas || 'Perkebunan',
        lat,
        lng,
        fieldCondition: latestField?.kondisi_cuaca || null,
      };
    });
  }, [kebunList, layersList, selectedKebunId, makroList]);

  const effectiveStation = useMemo<KebunWeatherStation | null>(() => {
    if (selectedKebunId) {
      return stations.find((s) => s.kebunId === Number(selectedKebunId)) || stations[0] || null;
    }
    if (activeStationId) {
      return stations.find((s) => s.kebunId === activeStationId) || stations[0] || null;
    }
    return stations[0] || null;
  }, [stations, selectedKebunId, activeStationId]);

  const activeWeatherView = useMemo(() => {
    if (customPointWeather) return customPointWeather;
    if (effectiveStation && stationReports[effectiveStation.kebunId]) {
      return {
        title: effectiveStation.namaKebun,
        subtitle: `${effectiveStation.lokasi} · ${effectiveStation.komoditas}`,
        report: stationReports[effectiveStation.kebunId],
        fieldCondition: effectiveStation.fieldCondition,
      };
    }
    return null;
  }, [customPointWeather, effectiveStation, stationReports]);

  const scopedMakroList = useMemo(() => {
    return makroList.filter((m) => {
      if (selectedKebunId && Number(m.kebun_id) !== Number(selectedKebunId)) return false;
      if (periodeBulan && m.periode_bulan && !m.periode_bulan.startsWith(periodeBulan)) return false;
      return true;
    });
  }, [makroList, selectedKebunId, periodeBulan]);

  const latestKebunMakro = useMemo(() => {
    const targetId = effectiveStation?.kebunId || selectedKebunId;
    if (targetId) {
      return makroList.find((m) => Number(m.kebun_id) === Number(targetId)) || makroList[0] || null;
    }
    return makroList[0] || null;
  }, [makroList, effectiveStation, selectedKebunId]);

  // 1. Inisialisasi Peta Iklim BMKG + ResizeObserver agar mulus saat ukuran layar berubah
  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    async function initClimateMap() {
      if (!mapContainerRef.current || mapRef.current) return;
      const L = await import('leaflet');
      if (cancelled || !mapContainerRef.current) return;
      leafletRef.current = L;

      const map = L.map(mapContainerRef.current, {
        center: [-7.25, 109.5],
        zoom: 7,
        zoomControl: false,
        attributionControl: true,
      });

      L.control.zoom({ position: 'topright' }).addTo(map);

      L.tileLayer('https://{s}.google.com/vt/lyrs=y&hl=id&x={x}&y={y}&z={z}&scale=2', {
        attribution: 'Meteorologi BMKG / Open-Meteo &amp; RainViewer Radar · Google Hybrid HD',
        maxNativeZoom: 20,
        maxZoom: 21,
        subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      }).addTo(map);

      const overlayGrp = L.layerGroup().addTo(map);
      overlayGroupRef.current = overlayGrp;
      const markersGrp = L.layerGroup().addTo(map);
      markersGroupRef.current = markersGrp;

      map.on('click', async (e: LType.LeafletMouseEvent) => {
        try {
          const rep = await fetchBmkgAgroWeather(e.latlng.lat, e.latlng.lng);
          setCustomPointWeather({
            title: `Koordinat (${e.latlng.lat.toFixed(3)}, ${e.latlng.lng.toFixed(3)})`,
            subtitle: 'Inspeksi Cuaca & Atmosfer Langsung dari Peta',
            report: rep,
          });
        } catch {
          // Abaikan gangguan koneksi sementara
        }
      });

      if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
        resizeObserver = new ResizeObserver(() => {
          map.invalidateSize();
        });
        resizeObserver.observe(mapContainerRef.current);
      }

      mapRef.current = map;
      setMapReady(true);
    }

    initClimateMap();
    return () => {
      cancelled = true;
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // 2. Muat data cuaca real-time seluruh stasiun kebun
  useEffect(() => {
    if (stations.length === 0) return;
    const controller = new AbortController();

    async function loadAllStations() {
      setLoadingStations(true);
      try {
        const entries = await Promise.all(
          stations.slice(0, 12).map(async (st) => {
            try {
              const rep = await fetchBmkgAgroWeather(st.lat, st.lng, controller.signal);
              return [st.kebunId, rep] as const;
            } catch {
              return null;
            }
          })
        );
        if (!controller.signal.aborted) {
          const next: Record<number, LocationWeatherReport> = {};
          for (const item of entries) {
            if (item) next[item[0]] = item[1];
          }
          setStationReports(next);
        }
      } finally {
        if (!controller.signal.aborted) setLoadingStations(false);
      }
    }

    loadAllStations();
    return () => controller.abort();
  }, [stations]);

  // 3. Sinkronkan Layer Radar Awan Hujan (RainViewer - aktif otomatis pada layer Hujan & Awan)
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L || !mapReady) return;
    const controller = new AbortController();

    async function syncRadar() {
      if (radarTileRef.current && map) {
        map.removeLayer(radarTileRef.current);
        radarTileRef.current = null;
      }
      const shouldShowRadar = isRadarOn && (activeLayer === 'rain' || activeLayer === 'clouds');
      if (!shouldShowRadar || !map || !L) return;

      const { tileUrl, frameTime } = await fetchLatestRainRadarTileUrl(controller.signal);
      if (controller.signal.aborted || !tileUrl || !mapRef.current) return;

      const radarLayer = L.tileLayer(tileUrl, {
        opacity: activeLayer === 'clouds' ? Math.max(0.35, radarOpacityRef.current * 0.7) : radarOpacityRef.current,
        maxNativeZoom: 7,
        maxZoom: 21,
        zIndex: 420,
      }).addTo(map);

      radarTileRef.current = radarLayer;
      setRadarFrameTime(frameTime);
    }

    syncRadar();
    return () => controller.abort();
  }, [isRadarOn, activeLayer, mapReady]);

  useEffect(() => {
    radarOpacityRef.current = radarOpacity;
    if (radarTileRef.current) {
      radarTileRef.current.setOpacity(radarOpacity);
    }
  }, [radarOpacity]);

  // 4. Render Overlay Atmosfer & Pin Stasiun Kebun sesuai Layer BMKG Aktif, Toggle Label, & Timeline Hari
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    const overlayGrp = overlayGroupRef.current;
    const markerGrp = markersGroupRef.current;
    if (!map || !L || !overlayGrp || !markerGrp || !mapReady) return;

    overlayGrp.clearLayers();
    markerGrp.clearLayers();
    const boundsPoints: [number, number][] = [];

    for (const st of stations) {
      boundsPoints.push([st.lat, st.lng]);
      const rep = stationReports[st.kebunId];
      if (!rep) continue;

      const snap = resolveDaySnapshot(rep, forecastDayIndex, st.fieldCondition);
      const vis = getLayerVisualForStation(activeLayer, snap);

      // Halo atmosfer warna layer di atas area kebun (bergaya kontur BMKG)
      L.circle([st.lat, st.lng], {
        radius: vis.radiusM,
        color: vis.color,
        weight: 1,
        opacity: 0.55,
        fillColor: vis.color,
        fillOpacity: activeLayer === 'rain' ? 0.16 : 0.24,
        interactive: false,
      }).addTo(overlayGrp);

      // Inner halo untuk kontras pusat kebun
      L.circle([st.lat, st.lng], {
        radius: vis.radiusM * 0.45,
        color: vis.color,
        weight: 0,
        fillColor: vis.color,
        fillOpacity: 0.28,
        interactive: false,
      }).addTo(overlayGrp);

      // Ikon visual sesuai layer aktif (Wind Arrow untuk Angin, SVG Petir/Hujan/Awan/Cerah untuk lainnya)
      const iconHtml =
        activeLayer === 'wind'
          ? getWindArrowSvg(snap.windDeg, vis.color, 20)
          : getSvgWeatherMarkup(snap.kind, 22);

      const html = showLabels
        ? `
          <div style="
            display:inline-flex;align-items:center;gap:6px;
            padding:5px 9px;border-radius:12px;
            background:rgba(10, 17, 32, 0.93);border:1.5px solid ${vis.color};
            box-shadow:0 8px 20px rgba(0,0,0,0.65);
            color:#fff;font-family:system-ui,sans-serif;white-space:nowrap;
          ">
            <span style="display:flex;align-items:center;justify-content:center;flex-shrink:0;">
              ${iconHtml}
            </span>
            <div style="line-height:1.15;">
              <div style="font-size:11px;font-weight:800;display:flex;align-items:center;gap:5px;">
                <span>${vis.mainText}</span>
                <span style="font-size:9.5px;font-weight:700;color:${vis.color};">${vis.subText}</span>
              </div>
              <div style="font-size:9.5px;color:#cbd5e1;max-width:125px;overflow:hidden;text-overflow:ellipsis;">
                ${st.namaKebun}
              </div>
            </div>
          </div>
        `
        : `
          <div style="
            width:30px;height:30px;border-radius:9999px;
            display:flex;align-items:center;justify-content:center;
            background:rgba(10, 17, 32, 0.9);border:1.5px solid ${vis.color};
            box-shadow:0 6px 14px rgba(0,0,0,0.6);
          " title="${st.namaKebun}: ${vis.mainText} (${vis.subText})">
            ${iconHtml}
          </div>
        `;

      const icon = L.divIcon({
        className: 'nusa-climate-pin',
        html,
        iconSize: showLabels ? [150, 42] : [30, 30],
        iconAnchor: showLabels ? [75, 21] : [15, 15],
      });

      const marker = L.marker([st.lat, st.lng], { icon });
      marker.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        setCustomPointWeather(null);
        setActiveStationId(st.kebunId);
        map.flyTo([st.lat, st.lng], Math.max(map.getZoom(), 11), { duration: 0.7 });
      });
      marker.addTo(markerGrp);
    }

    if (boundsPoints.length === 1) {
      map.flyTo(boundsPoints[0], 11, { duration: 0.6 });
    } else if (boundsPoints.length > 1 && forecastDayIndex === 0) {
      const bounds = L.latLngBounds(boundsPoints);
      map.fitBounds(bounds.pad(0.28), { maxZoom: 10 });
    }
  }, [stations, stationReports, mapReady, activeLayer, showLabels, forecastDayIndex]);

  const activeReport = activeWeatherView?.report || null;
  const activeSnap = activeReport
    ? resolveDaySnapshot(
        activeReport,
        forecastDayIndex,
        'fieldCondition' in (activeWeatherView || {})
          ? (activeWeatherView as { fieldCondition?: string | null }).fieldCondition
          : null
      )
    : null;

  const activeLayerMeta = CLIMATE_LAYERS.find((l) => l.key === activeLayer) || CLIMATE_LAYERS[4];

  const agroEvaluation = useMemo(() => {
    if (!activeSnap) return null;
    const isThunder = activeSnap.kind === 'thunderstorm';
    const isRain = activeSnap.kind === 'rain' || activeSnap.precipMm >= 1;
    const isWindy = activeSnap.windKmh >= 20;
    const isHumid = activeSnap.humidityPct >= 85;

    return {
      lightningSafety: isThunder
        ? {
            status: 'Bahaya Petir Aktif',
            tone: 'bg-rose-500/15 border-rose-500/40 text-rose-300',
            desc: 'Terdapat aktivitas petir konvektif. Hentikan pemetikan area terbuka dan penerbangan drone.',
          }
        : {
            status: 'Aman dari Petir',
            tone: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
            desc: 'Tidak terdeteksi badai petir pada koordinat kebun untuk waktu terpilih.',
          },
      sprayAndFertilizer:
        isThunder || isRain || isWindy
          ? {
              status: 'Tunda Pupuk & Semprot',
              tone: 'bg-amber-500/15 border-amber-500/40 text-amber-300',
              desc: isRain
                ? `Presipitasi ${activeSnap.precipMm} mm berpotensi mencuci dosis pupuk & pestisida.`
                : `Kecepatan angin ${activeSnap.windKmh} km/j melebihi ambang aman semprot.`,
            }
          : {
              status: 'Optimal Aplikasi',
              tone: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
              desc: `Angin ${activeSnap.windKmh} km/j stabil & tanpa hujan, efektif untuk pemupukan.`,
            },
      fungalRisk: isHumid
        ? {
            status: 'Risiko Jamur Tinggi',
            tone: 'bg-orange-500/15 border-orange-500/40 text-orange-300',
            desc: `Kelembaban udara ${activeSnap.humidityPct}% & awan ${activeSnap.cloudPct}% memicu jamur daun (Blister Blight).`,
          }
        : {
            status: 'Kelembaban Terkendali',
            tone: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
            desc: `Kelembaban udara ${activeSnap.humidityPct}% berada dalam zona normal agronomi.`,
          },
    };
  }, [activeSnap]);

  const makroTotalPages = Math.max(1, Math.ceil(scopedMakroList.length / MAKRO_PAGE_SIZE));
  const safeMakroPage = Math.min(makroPage, makroTotalPages);
  const pagedMakroList = scopedMakroList.slice(
    (safeMakroPage - 1) * MAKRO_PAGE_SIZE,
    safeMakroPage * MAKRO_PAGE_SIZE
  );

  const handleExportIklimCsv = () => {
    exportRowsToCsv(
      'monitoring-iklim-tanah',
      [
        { key: 'waktu', label: 'Waktu/Periode' },
        { key: 'kebun', label: 'Kebun' },
        { key: 'afdeling_blok', label: 'Afdeling / Blok' },
        { key: 'curah_hujan_mm', label: 'Curah Hujan (mm)' },
        { key: 'hari_hujan', label: 'Hari Hujan' },
        { key: 'suhu_c', label: 'Suhu Rata-rata (C)' },
        { key: 'rh_pct', label: 'Kelembaban Udara (%)' },
        { key: 'ph_tanah', label: 'pH Tanah' },
        { key: 'status_hara', label: 'Status Hara' },
        { key: 'kelembaban_tanah', label: 'Kelembaban Tanah (m3/m3)' },
        { key: 'ndvi', label: 'NDVI' },
      ],
      scopedMakroList.map((m) => ({
        waktu: m.tipe_periode === 'harian' && m.tanggal_pengamatan ? m.tanggal_pengamatan : m.periode_bulan,
        kebun: m.nama_kebun || '-',
        afdeling_blok: m.nama_blok || m.nama_afdeling || 'Tingkat Kebun',
        curah_hujan_mm: m.curah_hujan_mm,
        hari_hujan: m.hari_hujan ?? '',
        suhu_c: m.suhu_rata_c ?? '',
        rh_pct: m.kelembaban_udara_pct ?? '',
        ph_tanah: m.ph_tanah ?? '',
        status_hara: m.status_hara,
        kelembaban_tanah: m.kelembaban_tanah,
        ndvi: m.ndvi_rata_rata,
      }))
    );
  };

  return (
    <div className="w-full px-3 sm:px-4 lg:px-5 py-3 sm:py-3.5 space-y-4">
      {/* BARIS ATAS FULL-WIDTH SEPERTI GAMBAR REFERENSI: PETA IKLIM + PANEL STASIUN METEOROLOGI */}
      <div
        ref={climateMapTopRef}
        className="w-full h-[340px] sm:h-[400px] lg:h-[450px] xl:h-[490px] flex flex-col lg:flex-row rounded-2xl border border-[#1E2942] bg-[#060D14] overflow-hidden shadow-lg"
      >
        <div className="flex-1 min-w-0 min-h-[220px] flex flex-col relative">
          <div className="relative flex-1 w-full bg-[#070D19]">
            <div ref={mapContainerRef} className="w-full h-full z-0" />

            {/* KONTROL FLOATING ATAS-KANAN (TOGGLE LABEL & RADAR) AGAR KANVAS PETA TETAP FULL-SIZE */}
            <div className="absolute top-3 right-14 z-[500] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowLabels((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold backdrop-blur-md shadow-xl cursor-pointer transition ${
                  showLabels
                    ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                    : 'bg-[#0A1120]/90 border-slate-500/35 text-slate-300 hover:text-white'
                }`}
                title="Aktifkan atau nonaktifkan label nama & metrik pada pin stasiun"
              >
                Label: {showLabels ? 'Aktif' : 'Nonaktif'}
              </button>

              {(activeLayer === 'rain' || activeLayer === 'clouds') && (
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#0A1120]/90 backdrop-blur-md border border-slate-500/35 shadow-xl">
                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isRadarOn}
                      onChange={(e) => setIsRadarOn(e.target.checked)}
                      className="accent-sky-400 cursor-pointer"
                    />
                    <span className="font-semibold text-slate-200 text-[11px]">
                      Radar{radarFrameTime ? ` (${radarFrameTime})` : ''}
                    </span>
                  </label>
                  {isRadarOn && (
                    <input
                      type="range"
                      min={20}
                      max={95}
                      value={Math.round(radarOpacity * 100)}
                      onChange={(e) => setRadarOpacity(Number(e.target.value) / 100)}
                      className="w-16 accent-sky-400 cursor-pointer"
                      aria-label="Opasitas radar awan"
                    />
                  )}
                </div>
              )}
            </div>

            {/* VERTICAL LAYER RAIL GAYA BMKG DI SISI KIRI PETA (BISA DITUTUP/DIBUKA AGAR TIDAK MENGHALANGI PETA) */}
            <div className="absolute left-3 top-3 z-[500]">
              {isLayerRailOpen ? (
                <div
                  className="flex flex-col gap-1 p-1.5 rounded-2xl bg-[#0A1120]/92 backdrop-blur-md border border-slate-500/35 shadow-2xl"
                  role="toolbar"
                  aria-label="Layer peta meteorologi BMKG"
                >
                  <div className="flex items-center justify-between gap-2 px-2 py-1 border-b border-slate-700/60 mb-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                      Layer BMKG
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsLayerRailOpen(false)}
                      className="w-5 h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer text-xs font-bold"
                      title="Tutup panel layer agar peta lebih luas"
                      aria-label="Tutup panel layer BMKG"
                    >
                      ✕
                    </button>
                  </div>
                  {CLIMATE_LAYERS.map((layer) => {
                    const isActive = activeLayer === layer.key;
                    return (
                      <button
                        key={layer.key}
                        type="button"
                        onClick={() => setActiveLayer(layer.key)}
                        title={layer.label}
                        className={`group relative flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                          isActive
                            ? 'bg-sky-500/25 text-sky-300 border border-sky-400/60 shadow-sm'
                            : 'text-slate-300 hover:text-white hover:bg-white/10 border border-transparent'
                        }`}
                      >
                        <LayerRailIcon layerKey={layer.key} className="w-4 h-4 shrink-0" />
                        <span className="text-[11px] font-semibold whitespace-nowrap pr-1">{layer.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsLayerRailOpen(true)}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0A1120]/92 hover:bg-[#131D31] backdrop-blur-md border border-sky-400/45 text-sky-300 text-xs font-bold shadow-xl cursor-pointer transition"
                  title="Buka pilihan layer cuaca BMKG"
                  aria-label="Buka panel layer BMKG"
                >
                  <LayerRailIcon layerKey={activeLayer} className="w-4 h-4 shrink-0" />
                  <span>Layer: {activeLayerMeta.label}</span>
                </button>
              )}
            </div>

            {loadingStations && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[500] px-3 py-1.5 rounded-lg bg-[#0A1120]/90 border border-sky-500/40 text-[11px] text-sky-300 font-semibold">
                Memuat telemetri cuaca kebun...
              </div>
            )}

            {/* SKALA WARNA RINGKAS DI KIRI BAWAH */}
            <div className="absolute bottom-3 left-3 z-[500] px-3 py-2 rounded-xl bg-[#0A1120]/90 backdrop-blur-md border border-slate-500/35 shadow-xl min-w-[185px]">
              <div className="flex items-center justify-between text-[10px] text-slate-300 font-semibold mb-1">
                <span>Skala {activeLayerMeta.label}</span>
                <span className="text-slate-400 font-mono">{activeLayerMeta.unit}</span>
              </div>
              <div className="h-2 w-full rounded-full" style={{ background: activeLayerMeta.gradient }} />
              <div className="flex items-center justify-between text-[9.5px] font-mono text-slate-400 mt-1">
                {activeLayerMeta.ticks.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Tombol Strip Buka Panel Kanan Saat Dilipat */}
        {!isRightPanelOpen && (
          <div className="hidden lg:flex w-11 bg-[#0A1120] border-l border-[#1E2942] flex-col items-center py-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsRightPanelOpen(true);
                setTimeout(() => mapRef.current?.invalidateSize(), 150);
              }}
              className="min-w-9 min-h-9 px-1.5 flex items-center justify-center rounded-lg bg-[#131D31] border border-[#23334D] hover:border-sky-400 text-[11px] font-semibold text-sky-300 cursor-pointer"
              title="Buka Panel Stasiun Meteorologi"
            >
              Iklim
            </button>
          </div>
        )}

        {/* Panel Kanan: Stasiun Kebun Aktif, Status Petir, Semprot & pH Tanah */}
        {isRightPanelOpen && (
          <div className="w-full lg:w-[340px] shrink-0 bg-[#0A1120] border-t lg:border-t-0 lg:border-l border-[#1E2942] p-4 flex flex-col justify-between space-y-3.5 overflow-y-auto">
            {activeWeatherView && activeReport && activeSnap ? (
              <>
                <div className="space-y-3">
                  <div className="border-b border-[#1E2942] pb-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-bold uppercase tracking-wider text-sky-300">
                        Stasiun Meteorologi Aktif
                      </div>
                      <h3 className="text-sm font-bold text-white mt-0.5 truncate">{activeWeatherView.title}</h3>
                      <p className="text-[11px] text-[#8B9BB4] truncate">{activeWeatherView.subtitle}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-1 rounded-lg bg-[#131D31] border border-[#23334D] text-[10.5px] font-bold text-white">
                        {activeSnap.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsRightPanelOpen(false);
                          setTimeout(() => mapRef.current?.invalidateSize(), 150);
                        }}
                        className="hidden lg:inline-flex p-1.5 rounded-lg bg-[#131D31] hover:bg-[#1E2942] text-slate-300 hover:text-white cursor-pointer text-xs font-bold"
                        title="Lipat Panel Iklim"
                        aria-label="Lipat Panel Iklim"
                      >
                        &gt;
                      </button>
                    </div>
                  </div>

                  {/* Suhu Utama & Ikon Cuaca */}
                  <div className="p-3.5 rounded-xl bg-[#131D31] border border-[#1E2942] flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <WeatherSvgIcon kind={activeSnap.kind} className="w-10 h-10 shrink-0" />
                      <div>
                        <div className="text-2xl font-black text-white font-mono leading-none">
                          {activeSnap.tempC}°C
                        </div>
                        <div className="text-[11px] text-[#8B9BB4] mt-1">
                          {activeSnap.dayName} · Update {activeReport.updatedAt} WIB
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4 Metrik Atmosfer Terukur */}
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-xl bg-[#101829] border border-[#1E2942]">
                      <div className="text-[10.5px] text-[#8B9BB4]">Tutupan Awan</div>
                      <div className="text-base font-black text-slate-100 font-mono mt-0.5">
                        {activeSnap.cloudPct}%
                      </div>
                      <div className="text-[10px] text-[#8B9BB4]">
                        {activeSnap.cloudPct >= 75 ? 'Mendung Tebal' : activeSnap.cloudPct >= 35 ? 'Berawan' : 'Cerah'}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#101829] border border-[#1E2942]">
                      <div className="text-[10.5px] text-[#8B9BB4]">Presipitasi</div>
                      <div className="text-base font-black text-sky-300 font-mono mt-0.5">
                        {activeSnap.precipMm} mm
                      </div>
                      <div className="text-[10px] text-[#8B9BB4]">
                        Bulanan: {latestKebunMakro ? `${latestKebunMakro.curah_hujan_mm} mm` : '-'}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#101829] border border-[#1E2942]">
                      <div className="text-[10.5px] text-[#8B9BB4]">Kelembaban (RH)</div>
                      <div className="text-base font-black text-emerald-400 font-mono mt-0.5">
                        {activeSnap.humidityPct}%
                      </div>
                      <div className="text-[10px] text-[#8B9BB4]">
                        UV {activeSnap.uvIndex} · SM {latestKebunMakro ? latestKebunMakro.kelembaban_tanah : '0.28'}
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#101829] border border-[#1E2942]">
                      <div className="text-[10.5px] text-[#8B9BB4]">Angin &amp; Tekanan</div>
                      <div className="text-base font-black text-white font-mono mt-0.5">
                        {activeSnap.windKmh} km/j
                      </div>
                      <div className="text-[10px] text-[#8B9BB4]">
                        {formatCompassDirection(activeSnap.windDeg)} · {activeSnap.pressureHpa} hPa
                      </div>
                    </div>
                  </div>

                  {/* Ringkasan Singkat Petir, Kelayakan Semprot & pH Tanah Kebun */}
                  {agroEvaluation && (
                    <div className="p-2.5 rounded-xl bg-[#101829] border border-[#1E2942] space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#8B9BB4]">Status Petir</span>
                        <span className="font-bold text-white">{agroEvaluation.lightningSafety.status}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[#8B9BB4]">Semprot &amp; Pupuk</span>
                        <span className="font-bold text-emerald-300">{agroEvaluation.sprayAndFertilizer.status}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                        <span className="text-[#8B9BB4]">pH &amp; Hara Kebun</span>
                        <span className="font-mono font-bold text-sky-300">
                          {latestKebunMakro?.ph_tanah ? `pH ${latestKebunMakro.ph_tanah} · ` : ''}
                          {(latestKebunMakro?.status_hara || 'normal').toUpperCase()}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Pilihan Cepat Stasiun Kebun */}
                <div className="pt-2 border-t border-[#1E2942]">
                  <label className="block text-[10.5px] font-semibold text-[#8B9BB4] mb-1.5">
                    Pilih Stasiun Unit Kebun
                  </label>
                  <select
                    value={effectiveStation?.kebunId || ''}
                    onChange={(e) => {
                      const id = Number(e.target.value) || null;
                      setCustomPointWeather(null);
                      setActiveStationId(id);
                      const st = stations.find((s) => s.kebunId === id);
                      if (st && mapRef.current) {
                        mapRef.current.flyTo([st.lat, st.lng], 12, { duration: 0.7 });
                      }
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-[#131D31] border border-[#23334D] text-xs text-white font-semibold"
                  >
                    {stations.map((s) => (
                      <option key={s.kebunId} value={s.kebunId}>
                        {s.namaKebun} ({s.lokasi})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : (
              <div className="my-auto text-center text-xs text-[#8B9BB4] py-12">
                Memuat parameter atmosfer &amp; cuaca stasiun kebun...
              </div>
            )}
          </div>
        )}
      </div>

      {/* FILTER 1 BARIS PENUH + 3 INDIKATOR KELAYAKAN OPERASIONAL + 2 TAB PEMBAHASAN */}
      <div ref={climateDetailsRef} className="portal-workspace w-full space-y-4">
        {filterBar}

        {agroEvaluation && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
            <div className={`p-3.5 rounded-2xl border ${agroEvaluation.lightningSafety.tone} space-y-1`}>
              <div className="font-bold text-white flex items-center justify-between">
                <span>Keselamatan Petir Lapangan</span>
                <span className="font-mono text-[11px]">{agroEvaluation.lightningSafety.status}</span>
              </div>
              <p className="text-[11px] opacity-90 leading-relaxed">{agroEvaluation.lightningSafety.desc}</p>
            </div>

            <div className={`p-3.5 rounded-2xl border ${agroEvaluation.sprayAndFertilizer.tone} space-y-1`}>
              <div className="font-bold text-white flex items-center justify-between">
                <span>Kelayakan Pupuk &amp; Semprot</span>
                <span className="font-mono text-[11px]">{agroEvaluation.sprayAndFertilizer.status}</span>
              </div>
              <p className="text-[11px] opacity-90 leading-relaxed">{agroEvaluation.sprayAndFertilizer.desc}</p>
            </div>

            <div className={`p-3.5 rounded-2xl border ${agroEvaluation.fungalRisk.tone} space-y-1`}>
              <div className="font-bold text-white flex items-center justify-between">
                <span>Risiko Kelembaban &amp; Jamur</span>
                <span className="font-mono text-[11px]">{agroEvaluation.fungalRisk.status}</span>
              </div>
              <p className="text-[11px] opacity-90 leading-relaxed">{agroEvaluation.fungalRisk.desc}</p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-[#0D1322] p-1 border border-[#1E2942] text-xs">
            <button
              type="button"
              onClick={() => setIklimDetailTab('prakiraan')}
              className={`px-3.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                iklimDetailTab === 'prakiraan'
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              Analisis &amp; Prakiraan 7 Hari
            </button>
            <button
              type="button"
              onClick={() => setIklimDetailTab('ombrometer')}
              className={`px-3.5 py-1.5 rounded-lg font-bold transition cursor-pointer ${
                iklimDetailTab === 'ombrometer'
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              Rekam Ombrometer &amp; Tanah ({scopedMakroList.length})
            </button>
          </div>
          <span className="text-[11px] text-[#8B9BB4]">
            Klik kartu hari atau baris kebun untuk langsung menyinkronkan peta di atas
          </span>
        </div>

        {iklimDetailTab === 'prakiraan' && activeReport && activeReport.dailyForecast.length > 0 && (
          <div className="p-5 rounded-2xl bg-[#0D1322] border border-[#1E2942] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2942] pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Prakiraan Cuaca, Hujan &amp; Petir 7 Hari Ke Depan</h3>
                <p className="text-[11px] text-[#8B9BB4]">
                  Klik kartu hari di bawah untuk melihat simulasi kondisi hari tersebut di peta atas
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
              {activeReport.dailyForecast.map((day, idx) => {
                const isSelectedDay = forecastDayIndex === idx;
                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => {
                      setForecastDayIndex(idx);
                      climateMapTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className={`text-left p-3 rounded-xl border flex flex-col justify-between space-y-2 cursor-pointer transition ${
                      isSelectedDay
                        ? 'bg-sky-500/20 border-sky-400 ring-1 ring-sky-400/50'
                        : day.iconKind === 'thunderstorm'
                        ? 'bg-rose-950/25 border-rose-500/40 hover:border-rose-400'
                        : day.iconKind === 'rain'
                        ? 'bg-sky-950/25 border-sky-500/35 hover:border-sky-400'
                        : 'bg-[#131D31] border-[#1E2942] hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-bold text-white">{day.dayName}</span>
                      <WeatherSvgIcon kind={day.iconKind} className="w-5 h-5" />
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-300 truncate" title={day.conditionLabel}>
                        {day.conditionLabel}
                      </div>
                      <div className="font-mono font-bold text-white mt-0.5">
                        {day.tempMinC}° - {day.tempMaxC}°C
                      </div>
                    </div>

                    <div className="pt-1.5 border-t border-white/10 font-mono text-[10.5px] space-y-0.5">
                      <div className="text-sky-300 font-semibold">
                        Hujan: {day.precipitationMm} mm ({day.precipitationProbPct}%)
                      </div>
                      <div className="text-[#8B9BB4]">
                        Angin {day.windMaxKmh ?? '-'} km/j · UV {day.uvIndexMax ?? '-'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: KORELASI DATA PENGAMATAN STASIUN KEBUN (CUACA & TANAH) */}
        {iklimDetailTab === 'ombrometer' && (
          <div className="bg-[#0D1322] border border-[#1E2942] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#1E2942] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">
                Rekam Pengamatan Ombrometer &amp; Kondisi Tanah Kebun
              </h3>
              <p className="text-[11px] text-[#8B9BB4]">
                Klik baris kebun untuk mengarahkan peta iklim langsung ke lokasi stasiun kebun tersebut
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-slate-300">{scopedMakroList.length} pencatatan</span>
              <button
                type="button"
                disabled={scopedMakroList.length === 0}
                onClick={handleExportIklimCsv}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[11px] font-bold text-emerald-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Export CSV (Excel)
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#131D31] text-[#8B9BB4] text-[10px] font-bold uppercase border-b border-[#1E2942]">
                  <th className="py-2.5 px-4">Waktu &amp; Kebun</th>
                  <th className="py-2.5 px-4">Curah Hujan &amp; Hari Hujan</th>
                  <th className="py-2.5 px-4">Suhu &amp; RH Udara</th>
                  <th className="py-2.5 px-4">pH Tanah &amp; Status Hara</th>
                  <th className="py-2.5 px-4">Kelembaban Tanah &amp; NDVI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E2942]">
                {pagedMakroList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#8B9BB4]">
                      Belum ada pencatatan ombrometer &amp; tanah pada periode ini.
                    </td>
                  </tr>
                ) : (
                  pagedMakroList.map((m) => (
                    <tr
                      key={Number(m.id)}
                      onClick={() => {
                        const st = stations.find((s) => s.kebunId === Number(m.kebun_id));
                        if (st) {
                          setCustomPointWeather(null);
                          setActiveStationId(st.kebunId);
                          if (mapRef.current) {
                            mapRef.current.flyTo([st.lat, st.lng], 12, { duration: 0.7 });
                          }
                          climateMapTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                      }}
                      className="hover:bg-[#131E33] cursor-pointer transition-colors"
                      title="Klik untuk mengarahkan Peta Iklim ke kebun ini"
                    >
                      <td className="py-3 px-4">
                        <div className="font-bold text-white flex items-center gap-2">
                          <span>{m.nama_kebun}</span>
                          <span className="text-[10px] font-semibold text-sky-400">Fokus Peta</span>
                        </div>
                        <div className="text-[10.5px] font-mono text-sky-300">
                          {m.tipe_periode === 'harian' && m.tanggal_pengamatan
                            ? m.tanggal_pengamatan
                            : m.periode_bulan}
                          {m.nama_blok ? ` · ${m.nama_blok}` : m.nama_afdeling ? ` · ${m.nama_afdeling}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono">
                        <span className="font-bold text-sky-300">{m.curah_hujan_mm} mm</span>
                        {m.hari_hujan !== null && m.hari_hujan !== undefined ? (
                          <span className="text-[#8B9BB4]"> · {m.hari_hujan} HH</span>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-200">
                        {m.suhu_rata_c ? `${m.suhu_rata_c}°C` : '-'}
                        {m.kelembaban_udara_pct ? ` · RH ${m.kelembaban_udara_pct}%` : ''}
                      </td>
                      <td className="py-3 px-4 font-mono">
                        {m.ph_tanah ? (
                          <span className="font-bold text-emerald-400 mr-2">pH {m.ph_tanah}</span>
                        ) : null}
                        <span className="uppercase text-[10.5px] font-bold text-slate-200">
                          Hara {m.status_hara}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-[#8B9BB4]">
                        SM {m.kelembaban_tanah} m³/m³ · NDVI {m.ndvi_rata_rata}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {makroTotalPages > 1 && (
            <div className="px-4 py-2.5 border-t border-[#1E2942] flex items-center justify-between text-xs text-slate-300 bg-[#0A1120]">
              <span className="font-mono text-[11px] text-[#8B9BB4]">
                Hal. {safeMakroPage} / {makroTotalPages} ({scopedMakroList.length} baris)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safeMakroPage <= 1}
                  onClick={() => setMakroPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg bg-[#131D31] hover:bg-[#1E2942] border border-[#23334D] text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                >
                  &larr; Prev
                </button>
                <button
                  type="button"
                  disabled={safeMakroPage >= makroTotalPages}
                  onClick={() => setMakroPage((p) => Math.min(makroTotalPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg bg-[#131D31] hover:bg-[#1E2942] border border-[#23334D] text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Next &rarr;
                </button>
              </div>
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
