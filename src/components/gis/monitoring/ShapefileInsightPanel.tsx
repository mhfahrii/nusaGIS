'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { LayerPeta } from '@/types/gis';
import {
  extractFeatureIntel,
  formatMasaTanam,
  type CommodityProfile,
} from '@/lib/gis/attributeExtractor';
import { isFeatureMatchingAfdeling } from './MonitoringMap';
import { BoundaryMiniMap } from './BoundaryMiniMap';

type InsightTab = 'luas' | 'afdeling' | 'status' | 'varietas';

interface BlokRecord {
  id: number;
  layerId: number;
  layerName: string;
  name: string;
  shortName: string;
  afdelingGroup: string;
  afdelingColor: string;
  luasUkur: number;
  luasUkurSource: string;
  luasBaku: number | null;
  selisihHa: number | null;
  selisihPct: number | null;
  auditStatus: 'sesuai' | 'lebih' | 'kurang' | null;
  kelilingKm: number;
  status: string;
  tanaman: string;
  varietas: string;
  mt: string;
  luasTanam: number | null;
  commodity: CommodityProfile;
  estimasiPanenTon: number;
  estimasiOlahanTon: number | null;
  bbox: [number, number, number, number] | null;
}

interface ShapefileInsightPanelProps {
  layers: LayerPeta[];
  selectedLayerId: number | null;
  selectedFeatureId: number | null;
  onSelectFeature: (id: number | null) => void;
  onZoomToFeature?: (bbox: [number, number, number, number]) => void;
  selectedAfdelingId?: number | null;
  afdelingList?: { id: number; nama_afdeling: string; kode_afdeling: string }[];
  dataRevision?: number;
  onOpenMonitoring?: () => void;
}

const STATUS_COLORS = ['#10b981', '#10B981', '#F59E0B', '#A78BFA', '#F472B6', '#38BDF8'];

function geometryBbox(geom: GeoJSON.Geometry | null): [number, number, number, number] | null {
  if (!geom) return null;
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  const walk = (c: unknown): void => {
    if (Array.isArray(c) && typeof c[0] === 'number') {
      const [x, y] = c as number[];
      w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
    } else if (Array.isArray(c)) c.forEach(walk);
  };
  if ('coordinates' in geom) walk(geom.coordinates);
  return Number.isFinite(w) ? [w, s, e, n] : null;
}

/** Hitung keliling kasar (km) dari koordinat poligon WGS84 sebagai fallback jika Shape_Leng kosong */
function computeApproxPerimeterKm(geom: GeoJSON.Geometry | null): number {
  if (!geom || !('coordinates' in geom)) return 0;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const haversineKm = (a: number[], b: number[]) => {
    const R = 6371;
    const dLat = toRad(b[1] - a[1]);
    const dLon = toRad(b[0] - a[0]);
    const lat1 = toRad(a[1]);
    const lat2 = toRad(b[1]);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  };
  const ringLen = (ring: number[][]) => {
    let sum = 0;
    for (let i = 1; i < ring.length; i++) {
      sum += haversineKm(ring[i - 1], ring[i]);
    }
    return sum;
  };
  if (geom.type === 'Polygon') {
    return ringLen(geom.coordinates[0] || []);
  }
  if (geom.type === 'MultiPolygon') {
    return geom.coordinates.reduce((acc, poly) => acc + ringLen(poly[0] || []), 0);
  }
  return 0;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const r = v / mag;
  const step = r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10;
  return step * mag;
}

const fmt = (v: number, d = 2) =>
  v.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });

export function ShapefileInsightPanel({
  layers,
  selectedLayerId,
  selectedFeatureId,
  onSelectFeature,
  onZoomToFeature,
  selectedAfdelingId = null,
  afdelingList = [],
  dataRevision,
  onOpenMonitoring,
}: ShapefileInsightPanelProps) {
  const [tab, setTab] = useState<InsightTab>('luas');
  const [records, setRecords] = useState<BlokRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [hoverId, setHoverId] = useState<number | null>(null);
  const [activeSliceKey, setActiveSliceKey] = useState<string | null>(null);

  const targetLayers = useMemo(() => {
    if (selectedLayerId) {
      const found = layers.find((l) => l.id === selectedLayerId);
      if (found) return [found];
    }
    return layers.filter((l) => l.terlihat);
  }, [layers, selectedLayerId]);

  const targetLayerKey = useMemo(
    () => targetLayers.map((l) => l.id).join(','),
    [targetLayers]
  );

  // Ambil fitur poligon + jalankan Mesin Ekstraksi Multi-Kolom Universal
  useEffect(() => {
    let ignore = false;
    async function load() {
      if (targetLayers.length === 0) {
        setRecords([]);
        return;
      }
      setLoading(true);
      const all: BlokRecord[] = [];
      for (const layer of targetLayers) {
        try {
          const res = await fetch(`/api/gis/geojson?layer_id=${layer.id}`);
          if (!res.ok) continue;
          const json = await res.json();
          const fc = json.data as GeoJSON.FeatureCollection | undefined;
          const polyFeatures = (fc?.features || []).filter(
            (f) => f.geometry?.type === 'Polygon' || f.geometry?.type === 'MultiPolygon'
          );
          const isSingle = targetLayers.length === 1 && polyFeatures.length === 1;

          for (const f of polyFeatures) {
            if (
              selectedAfdelingId &&
              !isFeatureMatchingAfdeling(f, selectedAfdelingId, afdelingList, layer.kebun_id)
            ) {
              continue;
            }
            const p = (f.properties || {}) as Record<string, unknown>;
            const featId = Number(f.id ?? p._feature_id ?? 0);
            const approxPerim = computeApproxPerimeterKm(f.geometry);
            const intel = extractFeatureIntel(p, {
              featId,
              geomKelilingKm: approxPerim,
              layerName: layer.nama_layer,
              perusahaan: layer.perusahaan,
              namaKebun: layer.nama_kebun,
              wilayah: layer.wilayah,
              komoditas: layer.komoditas,
              isSingleBoundaryLayer: isSingle,
            });

            const afdLabel = intel.afdelingGroup || (isSingle ? 'Batas Konsesi' : 'Lainnya / Non-Blok');
            const effectiveStatus =
              intel.statusLahan ||
              (intel.afdelingGroup ? `Klaster ${intel.afdelingGroup}` : isSingle ? 'Batas Konsesi Kebun' : 'Areal Kebun');

            all.push({
              id: featId,
              layerId: layer.id,
              layerName: layer.nama_layer,
              name: intel.blokName,
              shortName: intel.shortName,
              afdelingGroup: afdLabel,
              afdelingColor: intel.afdelingColor,
              luasUkur: intel.luasUkurHa,
              luasUkurSource: intel.luasUkurSource,
              luasBaku: intel.luasBakuHa,
              selisihHa: intel.selisihHa,
              selisihPct: intel.selisihPct,
              auditStatus: intel.auditStatus,
              kelilingKm: intel.kelilingKm,
              status: effectiveStatus,
              tanaman: intel.tanaman || intel.commodity.shortLabel,
              varietas: intel.varietas,
              mt: intel.mt,
              luasTanam: intel.luasTanamHa,
              commodity: intel.commodity,
              estimasiPanenTon: intel.estimasiPanenTon,
              estimasiOlahanTon: intel.estimasiOlahanTon,
              bbox: geometryBbox(f.geometry),
            });
          }
        } catch (err) {
          console.error('Gagal memuat atribut shapefile:', err);
        }
      }

      // Urutkan sesuai nama blok alami (A1, A2, ..., GPA 1, GPA 2, ...)
      all.sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }));
      if (!ignore) {
        setRecords(all);
        setLoading(false);
      }
    }
    load();
    return () => {
      ignore = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetLayerKey, selectedAfdelingId, afdelingList, dataRevision]);

  const selectBlok = (r: BlokRecord) => {
    onSelectFeature(r.id);
    if (r.bbox && onZoomToFeature) onZoomToFeature(r.bbox);
  };

  // Ringkasan statistik lengkap
  const summary = useMemo(() => {
    const totalUkur = records.reduce((s, r) => s + r.luasUkur, 0);
    const withBaku = records.filter((r) => r.luasBaku !== null);
    const totalBaku = withBaku.reduce((s, r) => s + (r.luasBaku || 0), 0);
    const totalPanen = records.reduce((s, r) => s + r.estimasiPanenTon, 0);
    const totalOlahan = records.reduce((s, r) => s + (r.estimasiOlahanTon || 0), 0);
    const hasOlahan = records.some((r) => r.estimasiOlahanTon !== null);
    const sorted = [...records].sort((a, b) => b.luasUkur - a.luasUkur);
    const primaryCommodity = records[0]?.commodity || null;

    // Grup Status
    const statusMap = new Map<string, { luas: number; items: BlokRecord[] }>();
    for (const r of records) {
      const g = statusMap.get(r.status) || { luas: 0, items: [] };
      g.luas += r.luasUkur;
      g.items.push(r);
      statusMap.set(r.status, g);
    }
    const statusGroups = [...statusMap.entries()]
      .map(([status, g], i) => ({ status, ...g, color: STATUS_COLORS[i % STATUS_COLORS.length] }))
      .sort((a, b) => b.luas - a.luas);

    // Grup Afdeling
    const afdMap = new Map<
      string,
      { luasUkur: number; luasBaku: number; panen: number; color: string; items: BlokRecord[] }
    >();
    for (const r of records) {
      const g = afdMap.get(r.afdelingGroup) || {
        luasUkur: 0,
        luasBaku: 0,
        panen: 0,
        color: r.afdelingColor,
        items: [],
      };
      g.luasUkur += r.luasUkur;
      g.luasBaku += r.luasBaku || 0;
      g.panen += r.estimasiPanenTon;
      g.items.push(r);
      afdMap.set(r.afdelingGroup, g);
    }
    const afdelingGroups = [...afdMap.entries()]
      .map(([name, g]) => ({ name, ...g }))
      .sort((a, b) => a.name.localeCompare(b.name, 'id'));

    const fields = [
      { label: 'Nama / Kode Blok', filled: records.filter((r) => !r.name.startsWith('Blok #') && !r.name.startsWith('Petak ')).length },
      { label: 'Luas Ukur GIS', filled: records.filter((r) => r.luasUkur > 0).length },
      { label: 'Luas Baku Legal', filled: withBaku.length },
      { label: 'Afdeling / Klaster', filled: records.filter((r) => r.afdelingGroup !== 'Lainnya / Non-Blok').length },
      { label: 'Varietas / MT', filled: records.filter((r) => Boolean(r.varietas || r.mt)).length },
    ];

    return {
      totalUkur,
      totalBaku,
      hasBaku: withBaku.length > 0,
      totalPanen,
      totalOlahan,
      hasOlahan,
      primaryCommodity,
      largest: sorted[0],
      smallest: sorted[sorted.length - 1],
      avg: records.length ? totalUkur / records.length : 0,
      statusGroups,
      afdelingGroups,
      fields,
      planted: records.filter((r) => r.varietas || r.mt || r.luasTanam !== null),
    };
  }, [records]);

  const isSingleBoundary = records.length === 1;

  const tabs: { id: InsightTab; label: string }[] = [
    { id: 'luas', label: 'Profil Luas Blok (Ha)' },
    { id: 'afdeling', label: 'Rekap Afdeling & Produksi' },
    { id: 'status', label: 'Status Pengelolaan Areal' },
    { id: 'varietas', label: 'Varietas, MT & Panen' },
  ];

  // ===== Grafik batang Luas Ukur vs Luas Baku =====
  const svgW = 640, svgH = 150, mL = 40, mR = 12, mT = 14, mB = 26;
  const plotW = svgW - mL - mR, plotH = svgH - mT - mB, zeroY = mT + plotH;
  const yMax = niceMax(
    Math.max(...records.map((r) => Math.max(r.luasUkur, r.luasBaku || 0)), 0.5)
  );
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => yMax * f);
  const groupW = records.length ? plotW / records.length : plotW;
  const barW = Math.min(18, groupW * (summary.hasBaku ? 0.34 : 0.52));

  const renderSingleBoundaryView = () => {
    const r = records[0];
    const efektifHa = Number((r.luasUkur * r.commodity.effectivePlantableRatio).toFixed(2));
    const kelilingM = Math.round(r.kelilingKm * 1000);

    return (
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3.5 p-3.5 min-h-0 overflow-y-auto">
        {/* Kiri: Mini-Peta Satelit Interaktif menampilkan poligon batas kebun */}
        <div className="lg:col-span-6 min-h-[260px] flex flex-col">
          <BoundaryMiniMap
            layerId={r.layerId}
            label={r.name}
            onOpenMonitoring={onOpenMonitoring}
          />
        </div>

        {/* Kanan: Ringkasan Konsesi & Estimasi Produksi (Padat & Informatif) */}
        <div className="lg:col-span-6 flex flex-col gap-2.5 justify-between">
          <div className="p-3.5 rounded-xl bg-[#12192B] border border-[#1E2942]">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[#00D2FF]">
                Batas Konsesi Kebun
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {r.commodity.shortLabel}
              </span>
            </div>
            <h4 className="text-base font-extrabold text-white leading-snug">{r.name}</h4>

            <div className="grid grid-cols-3 gap-2.5 pt-3 mt-3 border-t border-[#1E2942]">
              <div>
                <div className="text-xs text-slate-300">Luas Konsesi</div>
                <div className="text-lg font-black text-white tabular-nums mt-0.5">
                  {fmt(r.luasUkur)} Ha
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-300">Keliling Batas</div>
                <div className="text-lg font-black text-[#00D2FF] tabular-nums mt-0.5">
                  {fmt(r.kelilingKm)} km
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-300">Areal Efektif</div>
                <div className="text-lg font-black text-emerald-400 tabular-nums mt-0.5">
                  {fmt(efektifHa)} Ha
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <StatCard
              label={`Est. ${r.commodity.yieldUnit}`}
              value={`${fmt(r.estimasiPanenTon, 1)} Ton`}
              note={`${r.commodity.yieldPerHa} Ton/Ha`}
              emerald
            />
            {r.estimasiOlahanTon !== null && r.commodity.processedUnit ? (
              <StatCard
                label={r.commodity.processedLabel || 'Proyeksi Olahan'}
                value={`${fmt(r.estimasiOlahanTon, 2)} Ton`}
                note={r.commodity.processedUnit}
              />
            ) : (
              <StatCard
                label="Non-Tanam (15%)"
                value={`${fmt(r.luasUkur - efektifHa)} Ha`}
                note="Jalan & buffer"
              />
            )}
            <StatCard
              label="Rasio Keliling"
              value={r.luasUkur > 0 ? `${fmt(kelilingM / r.luasUkur, 0)} m/Ha` : '-'}
              note="PostGIS"
            />
          </div>
        </div>
      </div>
    );
  };

  const renderBody = () => {
    if (loading) {
      return (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
          Memuat dan mengekstrak atribut layer dari PostGIS…
        </div>
      );
    }
    if (records.length === 0) {
      return (
        <div className="flex-1 flex items-center justify-center text-xs text-slate-500 text-center px-6">
          Belum ada layer poligon yang aktif pada filter ini. Unggah shapefile atau ubah filter untuk melihat analisis atributnya.
        </div>
      );
    }

    if (isSingleBoundary) {
      return renderSingleBoundaryView();
    }

    if (tab === 'luas') {
      const selisih = summary.totalUkur - summary.totalBaku;
      const selisihPct = summary.totalBaku > 0 ? (selisih / summary.totalBaku) * 100 : 0;
      const denseMode = records.length > 14;

      return (
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-3 p-3 min-h-0 overflow-y-auto md:overflow-hidden">
          <div className="md:col-span-8 bg-[#12192B] border border-[#1E2942] rounded-xl p-2.5 flex flex-col min-h-47.5 md:min-h-0">
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] px-1 mb-1">
              <span className="font-bold text-white">
                Luas per Blok ({records.length} poligon)
              </span>
              <div className="flex items-center gap-3 text-[10px]">
                <span className="flex items-center gap-1 text-slate-500">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
                  Luas Ukur GIS
                </span>
                {summary.hasBaku && (
                  <span className="flex items-center gap-1 text-slate-500">
                    <span className="w-2.5 h-2.5 rounded-sm bg-status-warning" />
                    Luas Baku Dokumen
                  </span>
                )}
              </div>
            </div>
            <div className="flex-1 min-h-0 relative">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="w-full h-full"
                preserveAspectRatio="xMidYMid meet"
              >
                {ticks.map((v, i) => {
                  const y = zeroY - (v / yMax) * plotH;
                  return (
                    <g key={i}>
                      <line
                        x1={mL}
                        x2={svgW - mR}
                        y1={y}
                        y2={y}
                        stroke="#1E2942"
                        strokeDasharray={i === 0 ? undefined : '2 3'}
                      />
                      <text
                        x={mL - 6}
                        y={y + 3}
                        textAnchor="end"
                        fill="#94a3b8"
                        fontSize="9"
                        fontFamily="ui-monospace, monospace"
                      >
                        {v.toFixed(v < 1 && v > 0 ? 2 : 1)}
                      </text>
                    </g>
                  );
                })}
                <line x1={mL} x2={mL} y1={mT} y2={zeroY} stroke="#2C3B59" />
                {records.map((r, i) => {
                  const cx = mL + groupW * i + groupW / 2;
                  const isSel = r.id === selectedFeatureId;
                  const isHover = r.id === hoverId;
                  const hU = (r.luasUkur / yMax) * plotH;
                  const hB = ((r.luasBaku || 0) / yMax) * plotH;
                  const xU = summary.hasBaku ? cx - barW - 0.8 : cx - barW / 2;
                  const showTopVal = !denseMode || isSel || isHover || i % 2 === 0;
                  return (
                    <g
                      key={`${r.layerId}-${r.id}`}
                      className="cursor-pointer"
                      onClick={() => selectBlok(r)}
                      onMouseEnter={() => setHoverId(r.id)}
                      onMouseLeave={() => setHoverId(null)}
                    >
                      <rect
                        x={mL + groupW * i}
                        y={mT}
                        width={groupW}
                        height={plotH}
                        fill={isSel || isHover ? '#19233A' : 'transparent'}
                      />
                      <rect
                        x={xU}
                        y={zeroY - hU}
                        width={barW}
                        height={hU}
                        rx={2}
                        fill="#10b981"
                        opacity={isSel ? 1 : 0.85}
                        stroke={isSel ? '#FFFFFF' : 'none'}
                      />
                      {summary.hasBaku && r.luasBaku !== null && (
                        <rect
                          x={cx + 0.8}
                          y={zeroY - hB}
                          width={barW}
                          height={hB}
                          rx={2}
                          fill="#F59E0B"
                          opacity={isSel ? 1 : 0.8}
                        />
                      )}
                      {showTopVal && (
                        <text
                          x={cx}
                          y={zeroY - Math.max(hU, hB) - 3}
                          textAnchor="middle"
                          fill="#F0F6FC"
                          fontSize={denseMode ? '7' : '8.5'}
                          fontFamily="ui-monospace, monospace"
                        >
                          {fmt(r.luasUkur, denseMode ? 1 : 2)}
                        </text>
                      )}
                      <text
                        x={cx}
                        y={zeroY + 12}
                        textAnchor="middle"
                        fill={isSel ? '#10b981' : '#94a3b8'}
                        fontSize={denseMode ? '7' : '8.5'}
                        fontWeight={isSel ? 700 : 400}
                      >
                        {denseMode ? r.shortName.slice(0, 6) : r.shortName}
                      </text>
                    </g>
                  );
                })}
              </svg>
              {hoverId !== null &&
                (() => {
                  const r = records.find((x) => x.id === hoverId);
                  if (!r) return null;
                  return (
                    <div className="absolute top-0 right-1 bg-[#0D1322] border border-emerald-500/40 rounded-md px-2.5 py-1.5 text-[10px] space-y-0.5 pointer-events-none shadow-xl z-10">
                      <div className="font-bold text-white flex items-center gap-1.5">
                        <span>{r.name}</span>
                        <span className="text-[9px] text-slate-500 font-normal">
                          · {r.afdelingGroup}
                        </span>
                      </div>
                      <div className="text-emerald-400 tabular-nums">
                        Luas ukur: {fmt(r.luasUkur)} Ha
                      </div>
                      {r.luasBaku !== null && (
                        <div className="text-status-warning tabular-nums">
                          Luas baku: {fmt(r.luasBaku)} Ha{' '}
                          {r.selisihPct !== null
                            ? `(${r.selisihPct >= 0 ? '+' : ''}${fmt(r.selisihPct, 1)}%)`
                            : ''}
                        </div>
                      )}
                      <div className="text-status-success tabular-nums">
                        Est. panen: {fmt(r.estimasiPanenTon, 1)} {r.commodity.yieldUnit}
                      </div>
                      <div className="text-slate-500">Klik untuk zoom ke blok</div>
                    </div>
                  );
                })()}
            </div>
          </div>

          <div className="md:col-span-4 grid grid-cols-2 gap-2 content-start md:overflow-y-auto">
            <StatCard label="Total Luas Ukur" value={`${fmt(summary.totalUkur)} Ha`} accent />
            {summary.hasBaku ? (
              <StatCard
                label="Audit Luas Baku"
                value={`${fmt(summary.totalBaku)} Ha`}
                note={`Selisih ${selisih >= 0 ? '+' : ''}${fmt(selisih)} Ha (${selisihPct >= 0 ? '+' : ''}${fmt(selisihPct, 1)}%)`}
              />
            ) : (
              <StatCard label="Jumlah Blok" value={`${records.length}`} note="Poligon aktif" />
            )}
            <StatCard
              label="Est. Hasil Panen"
              value={`${fmt(summary.totalPanen, 1)} T`}
              note={summary.primaryCommodity?.yieldUnit || 'Ton Hasil'}
              emerald
            />
            {summary.hasOlahan && summary.primaryCommodity?.processedUnit ? (
              <StatCard
                label={summary.primaryCommodity.processedLabel || 'Hasil Olahan'}
                value={`${fmt(summary.totalOlahan, 2)} T`}
                note={summary.primaryCommodity.processedUnit}
              />
            ) : (
              <StatCard
                label="Rata-rata / Blok"
                value={`${fmt(summary.avg)} Ha`}
                note={`${records.length} blok`}
              />
            )}
            <StatCard
              label="Blok Terluas"
              value={`${fmt(summary.largest?.luasUkur || 0)} Ha`}
              note={summary.largest?.name}
            />
            <StatCard
              label="Blok Terkecil"
              value={`${fmt(summary.smallest?.luasUkur || 0)} Ha`}
              note={summary.smallest?.name}
            />
          </div>
        </div>
      );
    }

    if (tab === 'afdeling') {
      const slices = summary.afdelingGroups.map((g) => ({
        key: g.name,
        label: g.name,
        value: g.luasUkur,
        extra: `Est. ${fmt(g.panen, 0)} Ton`,
        count: g.items.length,
        color: g.color,
      }));
      return (
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-3 p-3 min-h-0 overflow-y-auto md:overflow-hidden">
          <div className="md:col-span-5 bg-[#12192B] border border-[#1E2942] rounded-xl p-3.5 flex flex-col gap-3 md:overflow-y-auto">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">Proporsi Luas per Afdeling</span>
              <span className="text-xs font-semibold text-emerald-400">
                {summary.afdelingGroups.length} Klaster
              </span>
            </div>
            <InteractiveDonutChart
              slices={slices}
              total={summary.totalUkur}
              unit="Ha"
              activeKey={activeSliceKey}
              onSelectKey={(k) => setActiveSliceKey((prev) => (prev === k ? null : k))}
            />
          </div>

          <div
            className={`md:col-span-7 grid grid-cols-1 ${
              summary.afdelingGroups.length > 1 ? 'sm:grid-cols-2' : ''
            } gap-2.5 md:overflow-y-auto content-start`}
          >
            {summary.afdelingGroups
              .filter((g) => !activeSliceKey || g.name === activeSliceKey)
              .map((g) => (
                <div
                  key={g.name}
                  className="bg-[#12192B] border border-[#1E2942] rounded-xl p-3 transition-all"
                  style={{ borderTopColor: g.color, borderTopWidth: 3 }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-white truncate">{g.name}</span>
                    <span className="text-xs font-bold text-emerald-400 tabular-nums">
                      {fmt(g.luasUkur)} Ha · {fmt(g.panen, 1)} T
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {g.items.map((r) => (
                      <button
                        key={`${r.layerId}-${r.id}`}
                        type="button"
                        onClick={() => selectBlok(r)}
                        className={`px-2 py-1 rounded-lg text-xs border transition-colors cursor-pointer tabular-nums ${
                          r.id === selectedFeatureId
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-bold'
                            : 'bg-[#0D1322] border-[#1E2942] text-slate-300 hover:text-white hover:border-[#00D2FF]/50'
                        }`}
                        title={`${r.name} · ${fmt(r.luasUkur)} Ha. Klik untuk sorot.`}
                      >
                        {r.shortName} · {fmt(r.luasUkur)} Ha
                      </button>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </div>
      );
    }

    if (tab === 'status') {
      const slices = summary.statusGroups.map((g) => ({
        key: g.status,
        label: g.status,
        value: g.luas,
        extra: `${g.items.length} blok`,
        count: g.items.length,
        color: g.color,
      }));
      return (
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-3 p-3 min-h-0 overflow-y-auto md:overflow-hidden">
          <div className="md:col-span-5 bg-[#12192B] border border-[#1E2942] rounded-xl p-3.5 flex flex-col gap-3 md:overflow-y-auto">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-white">Proporsi Status Pengelolaan Areal</span>
              <span className="text-xs text-slate-400">{summary.statusGroups.length} Status</span>
            </div>
            <InteractiveDonutChart
              slices={slices}
              total={summary.totalUkur}
              unit="Ha"
              activeKey={activeSliceKey}
              onSelectKey={(k) => setActiveSliceKey((prev) => (prev === k ? null : k))}
            />
          </div>

          <div
            className={`md:col-span-7 grid grid-cols-1 ${
              summary.statusGroups.length > 1 ? 'sm:grid-cols-2' : ''
            } gap-2.5 md:overflow-y-auto content-start`}
          >
            {summary.statusGroups
              .filter((g) => !activeSliceKey || g.status === activeSliceKey)
              .map((g) => (
                <div
                  key={g.status}
                  className="bg-[#12192B] border border-[#1E2942] rounded-xl p-3 transition-all"
                  style={{ borderTopColor: g.color, borderTopWidth: 3 }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-white truncate" title={g.status}>
                      {g.status}
                    </span>
                    <span className="text-xs font-bold text-sky-300 tabular-nums">
                      {fmt(g.luas)} Ha
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {g.items.map((r) => (
                      <button
                        key={`${r.layerId}-${r.id}`}
                        type="button"
                        onClick={() => selectBlok(r)}
                        className={`px-2 py-1 rounded-lg text-xs border transition-colors cursor-pointer tabular-nums ${
                          r.id === selectedFeatureId
                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-bold'
                            : 'bg-[#0D1322] border-[#1E2942] text-slate-300 hover:text-white hover:border-[#00D2FF]/50'
                        }`}
                        title={`${r.name}. Klik untuk sorot.`}
                      >
                        {r.shortName} · {fmt(r.luasUkur)} Ha
                      </button>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </div>
      );
    }

    // tab === 'varietas' (Varietas, MT, Audit & Estimasi Panen)
    return (
      <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-3 p-3 min-h-0 overflow-y-auto md:overflow-hidden">
        <div className="md:col-span-4 flex flex-col gap-2 md:overflow-y-auto">
          <div className="bg-linear-to-br from-[#0F241F] to-[#0E3A5D]/70 border border-status-success/50 rounded-xl p-2.5">
            <div className="text-[10px] text-[#6EE7B7] font-semibold">
              Proyeksi Total Produksi ({summary.primaryCommodity?.shortLabel || 'Kebun'})
            </div>
            <div className="text-lg font-black text-white font-mono tabular-nums mt-0.5">
              {fmt(summary.totalPanen, 1)}{' '}
              <span className="text-[10px] font-semibold text-[#6EE7B7]">
                {summary.primaryCommodity?.yieldUnit}
              </span>
            </div>
            {summary.hasOlahan && summary.primaryCommodity?.processedUnit && (
              <div className="text-[10px] text-[#7DD3FC] font-mono tabular-nums mt-0.5">
                {summary.primaryCommodity.processedLabel}:{' '}
                <strong className="text-emerald-400">
                  {fmt(summary.totalOlahan, 2)} {summary.primaryCommodity.processedUnit}
                </strong>
              </div>
            )}
            {summary.planted.length > 0 && (
              <div className="mt-1.5 pt-1.5 border-t border-status-success/20 space-y-0.5">
                {summary.planted.slice(0, 3).map((r) => (
                  <div key={r.id} className="text-[10px] text-white">
                    {r.name}: <span className="text-emerald-400 font-bold">{r.varietas || '-'}</span>
                    {r.mt && <> · MT {formatMasaTanam(r.mt)}</>}
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="bg-[#12192B] border border-[#1E2942] rounded-xl p-2.5 space-y-1.5">
            <div className="text-[10px] font-bold text-slate-500">Kelengkapan Ekstraksi Atribut</div>
            {summary.fields.map((f) => {
              const pct = records.length ? (f.filled / records.length) * 100 : 0;
              return (
                <div key={f.label} className="text-[10px]">
                  <div className="flex justify-between text-slate-500">
                    <span>{f.label}</span>
                    <span className="tabular-nums text-white">
                      {f.filled}/{records.length}
                    </span>
                  </div>
                  <div className="h-1 bg-[#0D1322] rounded mt-0.5">
                    <div
                      className="h-1 rounded"
                      style={{
                        width: `${pct}%`,
                        background: pct >= 80 ? '#10B981' : pct >= 40 ? '#F59E0B' : '#64748B',
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="md:col-span-8 bg-[#12192B] border border-[#1E2942] rounded-xl overflow-x-auto md:overflow-auto min-h-40 md:min-h-0">
          <table className="w-full text-[10.5px]">
            <thead className="sticky top-0 bg-[#0D1322] text-slate-500">
              <tr>
                {[
                  'Blok',
                  'Afdeling',
                  'Komoditas / Varietas',
                  'Luas Ukur',
                  'Luas Baku & Audit',
                  'Est. Panen',
                ].map((h) => (
                  <th
                    key={h}
                    className="text-left font-semibold px-2.5 py-1.5 border-b border-[#1E2942] whitespace-nowrap"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr
                  key={`${r.layerId}-${r.id}`}
                  onClick={() => selectBlok(r)}
                  className={`cursor-pointer border-b border-[#1E2942] ${
                    r.id === selectedFeatureId ? 'bg-emerald-500/15' : 'hover:bg-[#19233A]'
                  }`}
                >
                  <td className="px-2.5 py-1 text-white font-semibold whitespace-nowrap">
                    {r.name}
                  </td>
                  <td className="px-2.5 py-1 whitespace-nowrap">
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-medium"
                      style={{ color: r.afdelingColor }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ background: r.afdelingColor }}
                      />
                      {r.afdelingGroup}
                    </span>
                  </td>
                  <td className="px-2.5 py-1 whitespace-nowrap">
                    {r.varietas ? (
                      <span className="text-emerald-400 font-bold">
                        {r.varietas}
                        {r.mt ? ` · MT ${r.mt}` : ''}
                      </span>
                    ) : (
                      <span className="text-slate-500">{r.tanaman}</span>
                    )}
                  </td>
                  <td className="px-2.5 py-1 tabular-nums font-mono text-white whitespace-nowrap">
                    {fmt(r.luasUkur)} Ha
                  </td>
                  <td className="px-2.5 py-1 tabular-nums font-mono whitespace-nowrap">
                    {r.luasBaku !== null ? (
                      <span>
                        <span className="text-[#CBD5E1]">{fmt(r.luasBaku)} Ha</span>
                        {r.selisihPct !== null && (
                          <span
                            className={`ml-1 text-[9.5px] font-bold ${
                              r.auditStatus === 'sesuai'
                                ? 'text-status-success'
                                : r.auditStatus === 'lebih'
                                ? 'text-emerald-400'
                                : 'text-status-warning'
                            }`}
                          >
                            ({r.selisihPct >= 0 ? '+' : ''}
                            {fmt(r.selisihPct, 1)}%)
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-slate-500">-</span>
                    )}
                  </td>
                  <td className="px-2.5 py-1 tabular-nums font-mono text-status-success font-bold whitespace-nowrap">
                    {fmt(r.estimasiPanenTon, 1)} T
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {renderBody()}
      {!isSingleBoundary && (
        <div className="min-h-10 lg:h-9 px-3 sm:px-4 py-1 lg:py-0 bg-[#0D1322] border-t border-[#1E2942] flex items-center justify-between shrink-0 overflow-x-auto">
          <div className="flex items-center gap-1.5">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`min-h-8 lg:min-h-0 px-3 py-1 rounded text-[11px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                  tab === t.id
                    ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 font-bold'
                    : 'text-slate-500 hover:text-white hover:bg-[#19233A]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="text-[10px] text-slate-500 font-mono hidden lg:block">
            Ekstraksi Multi-Kolom · {records.length} poligon · {fmt(summary.totalUkur)} Ha · Est.{' '}
            {fmt(summary.totalPanen, 0)} Ton
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  note,
  accent,
  emerald,
}: {
  label: string;
  value: string;
  note?: string;
  accent?: boolean;
  emerald?: boolean;
}) {
  return (
    <div
      className={`rounded-xl p-2 border ${
        accent
          ? 'bg-emerald-500/15 border-[#00B4D8]'
          : emerald
          ? 'bg-[#0F241F] border-status-success/50'
          : 'bg-[#12192B] border-[#1E2942]'
      }`}
    >
      <div
        className={`text-[9.5px] font-semibold ${
          accent ? 'text-[#7DD3FC]' : emerald ? 'text-[#6EE7B7]' : 'text-slate-500'
        }`}
      >
        {label}
      </div>
      <div
        className={`text-sm font-black tabular-nums leading-tight ${
          emerald ? 'text-status-success' : 'text-white'
        }`}
      >
        {value}
      </div>
      {note && (
        <div className="text-[11px] text-slate-400 truncate" title={note}>
          {note}
        </div>
      )}
    </div>
  );
}

interface DonutSlice {
  key: string;
  label: string;
  value: number;
  extra?: string;
  count: number;
  color: string;
}

/** Grafik Donut / Pie Interaktif bergaya ArcGIS: hover memunculkan detail, klik menyorot/memfilter data terkait */
function InteractiveDonutChart({
  slices,
  total,
  unit,
  activeKey,
  onSelectKey,
}: {
  slices: DonutSlice[];
  total: number;
  unit: string;
  activeKey: string | null;
  onSelectKey: (key: string) => void;
}) {
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const focusedKey = hoverKey || activeKey;
  const focusedSlice = slices.find((s) => s.key === focusedKey) || null;

  const r = 52;
  const circ = 2 * Math.PI * r;
  const computedSlices = slices.reduce<
    (typeof slices[number] & { dash: number; offset: number })[]
  >((acc, s) => {
    const frac = total > 0 ? s.value / total : 0;
    const dash = frac * circ;
    const prev = acc[acc.length - 1];
    const offset = prev ? prev.offset + prev.dash : 0;
    acc.push({ ...s, dash, offset });
    return acc;
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
          <svg viewBox="0 0 132 132" className="w-32 h-32 -rotate-90">
            <circle cx="66" cy="66" r={r} fill="none" stroke="#1E2942" strokeWidth="18" />
            {computedSlices.map((s) => {
              const isHighlighted = !focusedKey || focusedKey === s.key;
              return (
                <circle
                  key={s.key}
                  cx="66"
                  cy="66"
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={focusedKey === s.key ? 21 : 18}
                  strokeDasharray={`${Math.max(s.dash - 1.5, 0)} ${circ}`}
                  strokeDashoffset={-s.offset}
                  opacity={isHighlighted ? 1 : 0.35}
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoverKey(s.key)}
                  onMouseLeave={() => setHoverKey(null)}
                  onClick={() => onSelectKey(s.key)}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2 pointer-events-none">
            {focusedSlice ? (
              <>
                <span className="text-base font-black text-white tabular-nums leading-none">
                  {total > 0 ? `${((focusedSlice.value / total) * 100).toFixed(1)}%` : '0%'}
                </span>
                <span className="text-[11px] font-semibold text-emerald-300 tabular-nums mt-0.5">
                  {fmt(focusedSlice.value)} {unit}
                </span>
              </>
            ) : (
              <>
                <span className="text-base font-black text-white tabular-nums leading-none">
                  {fmt(total, 1)}
                </span>
                <span className="text-[11px] text-slate-400 mt-0.5">Total {unit}</span>
              </>
            )}
          </div>
        </div>

        {/* Legenda Interaktif */}
        <div className="flex-1 min-w-0 space-y-1.5">
          {slices.map((s) => {
            const pct = total > 0 ? (s.value / total) * 100 : 0;
            const isSelected = activeKey === s.key;
            return (
              <button
                key={s.key}
                type="button"
                onMouseEnter={() => setHoverKey(s.key)}
                onMouseLeave={() => setHoverKey(null)}
                onClick={() => onSelectKey(s.key)}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  isSelected
                    ? 'bg-emerald-500/15 border-emerald-400/50'
                    : 'bg-[#0D1322] border-[#1E2942] hover:border-[#00D2FF]/50'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />
                  <span className="text-xs font-semibold text-white truncate">{s.label}</span>
                </span>
                <span className="text-xs font-bold text-slate-200 tabular-nums shrink-0">
                  {fmt(pct, 1)}%
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {focusedSlice && (
        <div className="px-3 py-2 rounded-lg bg-[#0D1322] border border-[#00D2FF]/35 flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-white truncate">{focusedSlice.label}</span>
          <span className="text-emerald-300 font-semibold tabular-nums shrink-0">
            {fmt(focusedSlice.value)} {unit} ({focusedSlice.count} blok)
            {focusedSlice.extra ? ` · ${focusedSlice.extra}` : ''}
          </span>
        </div>
      )}
    </div>
  );
}
