'use client';

import React from 'react';
import { motion } from 'motion/react';
import { IconClose } from '../GisIcons';
import { formatCompassDirection, type LocationWeatherReport } from '@/lib/gis/bmkgWeather';

export interface ActiveBmkgWeatherCard {
  id: string;
  title: string;
  subtitle: string;
  report: LocationWeatherReport;
}

interface BmkgWeatherPopupProps {
  data: ActiveBmkgWeatherCard;
  onClose: () => void;
}

function getWorkAdvisory(report: LocationWeatherReport) {
  const isHeavyRain = report.precipitationMm >= 2;
  const isLightRain = report.precipitationMm > 0 && report.precipitationMm < 2;
  const isStrongWind = report.windSpeedKmh >= 20;
  const isHighHumidity = report.humidityPct >= 85;

  const sprayStatus =
    isHeavyRain || isStrongWind
      ? {
          badge: 'Tunda Semprot / Pupuk',
          tone: 'rose' as const,
          reason: isHeavyRain
            ? `Curah hujan ${report.precipitationMm} mm berisiko membilas pupuk & pestisida.`
            : `Angin ${report.windSpeedKmh} km/j terlalu kencang untuk penyemprotan.`,
        }
      : isLightRain
      ? {
          badge: 'Hati-hati (Gerimis)',
          tone: 'amber' as const,
          reason: 'Gerimis ringan terdeteksi, pantau radar awan sebelum aplikasi pupuk.',
        }
      : {
          badge: 'Layak Semprot & Pupuk',
          tone: 'emerald' as const,
          reason: 'Angin tenang dan tidak hujan, optimal untuk perawatan & pemupukan blok.',
        };

  const fungusStatus = isHighHumidity
    ? {
        badge: 'Waspada Jamur (RH Tinggi)',
        tone: 'amber' as const,
        reason: `Kelembapan ${report.humidityPct}% memicu jamur daun/akar, prioritaskan sanitasi kebun.`,
      }
    : {
        badge: 'Kelembapan Aman',
        tone: 'emerald' as const,
        reason: `Kelembapan ${report.humidityPct}% berada pada rentang normal agronomi.`,
      };

  return { sprayStatus, fungusStatus };
}

/**
 * Pop-up Cuaca & Agro-Meteorologi BMKG bergaya ArcGIS dengan animasi Motion.
 * Melayang rapi di sisi kanan peta sehingga tidak pernah terpotong toolbar,
 * tidak bergetar/bergeser, dan tidak menutupi blok kebun di tengah peta.
 */
export function BmkgWeatherPopup({ data, onClose }: BmkgWeatherPopupProps) {
  const { title, subtitle, report } = data;
  const compass = formatCompassDirection(report.windDirectionDeg);
  const { sprayStatus, fungusStatus } = getWorkAdvisory(report);

  const toneStyle = (tone: 'emerald' | 'amber' | 'rose') => {
    if (tone === 'rose') return 'bg-rose-500/15 border-rose-500/40 text-rose-200';
    if (tone === 'amber') return 'bg-amber-500/15 border-amber-500/40 text-amber-200';
    return 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200';
  };

  const badgeStyle = (tone: 'emerald' | 'amber' | 'rose') => {
    if (tone === 'rose') return 'bg-rose-600 text-white';
    if (tone === 'amber') return 'bg-amber-500 text-slate-950';
    return 'bg-emerald-600 text-white';
  };

  return (
    <motion.div
      role="dialog"
      aria-label={`Cuaca BMKG ${title}`}
      initial={{ opacity: 0, x: -32, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: -24, scale: 0.96 }}
      transition={{
        type: 'spring',
        visualDuration: 0.4,
        bounce: 0.14,
      }}
      className="absolute top-14 left-3 bottom-16 lg:bottom-16 z-[960] w-[360px] sm:w-[395px] max-w-[calc(100%-1.5rem)] max-h-[calc(100%-7.5rem)] flex flex-col rounded-2xl bg-[#0A1120]/95 backdrop-blur-xl border border-[#233554] shadow-[0_24px_64px_rgba(0,0,0,0.75)] overflow-hidden text-slate-100 pointer-events-auto will-change-transform"
    >
      {/* Header Cuaca */}
      <div className="px-4 py-3.5 bg-gradient-to-r from-[#0F1B33] to-[#0B1426] border-b border-[#1E2E4A] shrink-0">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 mb-1">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor: report.accentColor,
                  boxShadow: `0 0 10px ${report.accentColor}`,
                }}
              />
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                Agro-Meteorologi BMKG
              </span>
            </div>
            <h3 className="text-base font-extrabold text-white leading-snug break-words">
              {title}
            </h3>
            <p className="text-xs text-slate-300 mt-0.5 break-words">{subtitle}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/6 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
            title="Tutup Info Cuaca"
            aria-label="Tutup Info Cuaca"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>

        {/* Suhu Utama & Kondisi */}
        <div className="mt-3 flex items-center justify-between gap-3 pt-3 border-t border-white/10">
          <div className="flex items-center gap-3">
            <span className="text-3xl leading-none" aria-hidden="true">
              {report.conditionEmoji}
            </span>
            <div>
              <div className="text-2xl font-black text-white tabular-nums leading-none">
                {report.temperatureC}°C
              </div>
              <div className="text-xs text-slate-300 mt-1">
                Terasa seperti <strong className="text-white">{report.apparentTempC}°C</strong>
              </div>
            </div>
          </div>

          <div className="text-right">
            <span
              className="inline-block px-2.5 py-1 rounded-lg text-xs font-extrabold text-white"
              style={{ backgroundColor: report.accentColor }}
            >
              {report.conditionLabel}
            </span>
            <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
              Update {report.updatedAt} WIB
            </div>
          </div>
        </div>
      </div>

      {/* Body Scrollable */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 custom-scrollbar">
        {/* 3 Metrik Utama */}
        <div className="grid grid-cols-3 gap-2">
          <div className="p-2.5 rounded-xl bg-[#111C31] border border-[#223454]">
            <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wide">
              Kelembapan
            </div>
            <div className="text-lg font-black text-sky-300 tabular-nums mt-0.5">
              {report.humidityPct}%
            </div>
            <div className="text-[10.5px] text-slate-400">RH Udara</div>
          </div>

          <div className="p-2.5 rounded-xl bg-[#111C31] border border-[#223454]">
            <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wide">
              Curah Hujan
            </div>
            <div className="text-lg font-black text-emerald-400 tabular-nums mt-0.5">
              {report.precipitationMm} mm
            </div>
            <div className="text-[10.5px] text-slate-400">Presipitasi</div>
          </div>

          <div className="p-2.5 rounded-xl bg-[#111C31] border border-[#223454]">
            <div className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wide">
              Angin
            </div>
            <div className="text-lg font-black text-white tabular-nums mt-0.5">
              {report.windSpeedKmh}
              <span className="text-xs font-semibold text-slate-400 ml-0.5">km/j</span>
            </div>
            <div className="text-[10.5px] text-slate-400">Arah {compass}</div>
          </div>
        </div>

        {/* Status Layak Kerja Kebun (Agronomy Work Advisory) */}
        <div className="space-y-2">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
            Status Layak Kerja Lapangan
          </div>

          <div className={`p-2.5 rounded-xl border ${toneStyle(sprayStatus.tone)} space-y-1`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">Semprot &amp; Pemupukan</span>
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${badgeStyle(sprayStatus.tone)}`}>
                {sprayStatus.badge}
              </span>
            </div>
            <p className="text-xs leading-relaxed opacity-95">{sprayStatus.reason}</p>
          </div>

          <div className={`p-2.5 rounded-xl border ${toneStyle(fungusStatus.tone)} space-y-1`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">Risiko Jamur &amp; Penyakit</span>
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${badgeStyle(fungusStatus.tone)}`}>
                {fungusStatus.badge}
              </span>
            </div>
            <p className="text-xs leading-relaxed opacity-95">{fungusStatus.reason}</p>
          </div>
        </div>

        {/* Rekomendasi Kebun BMKG */}
        <div className="p-2.5 rounded-xl bg-emerald-950/35 border border-emerald-500/35 text-xs text-emerald-100 leading-relaxed">
          <strong className="text-emerald-300">Rekomendasi Kebun: </strong>
          {report.agroAdvisory}
        </div>

        {/* Prakiraan Cuaca 3 Hari */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300">
              Prakiraan Cuaca 3 Hari
            </span>
            <span className="text-[11px] text-slate-400">BMKG / Open-Meteo</span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {report.dailyForecast.slice(0, 3).map((day) => (
              <div
                key={day.date}
                className="p-2.5 rounded-xl bg-[#111C31] border border-[#223454] flex flex-col justify-between gap-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-white truncate">{day.dayName}</span>
                  <span className="text-sm leading-none shrink-0">{day.conditionEmoji}</span>
                </div>
                <div className="text-[11px] font-semibold text-sky-300 leading-tight line-clamp-2 min-h-[28px]">
                  {day.conditionLabel}
                </div>
                <div className="flex items-baseline justify-between pt-1 border-t border-white/10 tabular-nums">
                  <span className="text-sm font-black text-[#00D2FF]">{day.tempMaxC}°</span>
                  <span className="text-xs text-slate-400">{day.tempMinC}°C</span>
                </div>
                <div className="text-[10.5px] font-semibold text-sky-200 tabular-nums">
                  💧 {day.precipitationProbPct}% · {day.precipitationMm} mm
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
