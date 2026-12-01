'use client';

import React, { useEffect, useRef, useState } from 'react';
import type L from 'leaflet';

interface BoundaryMiniMapProps {
  layerId: number;
  label?: string;
  onOpenMonitoring?: () => void;
}

/**
 * Mini-Peta Satelit Interaktif (Leaflet) untuk pratinjau poligon Batas Kebun di Dashboard
 * agar kebun dengan 1 poligon konsesi (Sragi, Cibeureum, Teluk Dalan) tidak tampil kosongan.
 */
export function BoundaryMiniMap({ layerId, label, onOpenMonitoring }: BoundaryMiniMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [loading, setLoading] = useState(true);
  const [centerText, setCenterText] = useState<string>('');
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!containerRef.current) return;
      setLoading(true);
      setErrorText(null);

      try {
        const [leafletMod, geoRes] = await Promise.all([
          import('leaflet'),
          fetch(`/api/gis/geojson?layer_id=${layerId}`, { cache: 'no-store' }),
        ]);

        if (cancelled || !containerRef.current) return;
        const Leaflet = leafletMod.default || leafletMod;

        if (!geoRes.ok) {
          setErrorText('Gagal memuat geometri batas kebun.');
          setLoading(false);
          return;
        }
        const geoJson = await geoRes.json();
        const features = geoJson?.features || [];
        if (!features.length) {
          setErrorText('Geometri batas kebun belum tersedia.');
          setLoading(false);
          return;
        }

        // Bersihkan instance lama jika ada
        if (mapRef.current) {
          mapRef.current.remove();
          mapRef.current = null;
        }

        const map = Leaflet.map(containerRef.current, {
          zoomControl: true,
          attributionControl: false,
          scrollWheelZoom: false,
          dragging: true,
        });
        mapRef.current = map;

        Leaflet.tileLayer('https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}', {
          maxZoom: 20,
        }).addTo(map);

        const polyLayer = Leaflet.geoJSON(geoJson, {
          style: {
            color: '#00D2FF',
            weight: 2.5,
            fillColor: '#10B981',
            fillOpacity: 0.28,
            dashArray: '6 4',
          },
        }).addTo(map);

        const bounds = polyLayer.getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [22, 22], maxZoom: 16 });
          const c = bounds.getCenter();
          setCenterText(`${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`);
        } else {
          map.setView([-6.9, 107.6], 11);
        }

        // Pastikan ukuran canvas presisi setelah transisi layout
        setTimeout(() => {
          if (!cancelled && mapRef.current) {
            mapRef.current.invalidateSize();
          }
        }, 120);

        setLoading(false);
      } catch {
        if (!cancelled) {
          setErrorText('Tidak dapat merender pratinjau peta.');
          setLoading(false);
        }
      }
    }

    initMap();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [layerId]);

  return (
    <div className="relative w-full h-full min-h-[250px] rounded-xl overflow-hidden border border-[#233554] bg-[#070E1A] shadow-lg">
      <div ref={containerRef} className="w-full h-full min-h-[250px] z-0" />

      {/* Badge Koordinat & Label di Kiri Atas */}
      <div className="absolute top-2.5 left-2.5 z-[450] flex items-center gap-2 pointer-events-none">
        <span className="px-2.5 py-1 rounded-lg bg-[#0A1120]/88 backdrop-blur-md border border-[#00D2FF]/40 text-xs font-bold text-white shadow-md">
          {label || 'Pratinjau Batas Kebun'}
        </span>
        {centerText && (
          <span className="hidden sm:inline px-2 py-1 rounded-lg bg-[#0A1120]/85 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-sky-300 tabular-nums shadow-md">
            {centerText}
          </span>
        )}
      </div>

      {/* Tombol Aksi Buka di Peta Monitoring di Kanan Bawah */}
      {onOpenMonitoring && (
        <button
          type="button"
          onClick={onOpenMonitoring}
          className="absolute bottom-2.5 right-2.5 z-[450] px-3 py-1.5 rounded-xl bg-emerald-600/95 hover:bg-emerald-500 text-white text-xs font-bold border border-emerald-400/50 shadow-lg backdrop-blur-md transition-colors cursor-pointer"
        >
          🗺️ Buka di Peta Monitoring →
        </button>
      )}

      {loading && (
        <div className="absolute inset-0 z-[500] flex items-center justify-center bg-[#070E1A]/80 backdrop-blur-xs text-xs font-semibold text-slate-300">
          Memuat pratinjau citra satelit &amp; poligon batas kebun...
        </div>
      )}

      {errorText && !loading && (
        <div className="absolute inset-0 z-[500] flex items-center justify-center bg-[#070E1A]/90 text-xs text-rose-300 px-4 text-center">
          {errorText}
        </div>
      )}
    </div>
  );
}
