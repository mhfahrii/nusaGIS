import React from 'react';
import type { HakAksesFitur, Peran } from '@/types/auth';

export type MenuKey =
  | 'peta_monitoring'
  | 'hasil_analisa'
  | 'monitoring_kesehatan'
  | 'monitoring_pupuk'
  | 'monitoring_pemeliharaan'
  | 'monitoring_iklim'
  | 'catatan_harian'
  | 'data_makro'
  | 'data_perusahaan'
  | 'data_kebun'
  | 'master_aktivitas'
  | 'hak_sementara'
  | 'manajemen_pengguna'
  | 'create_account'
  | 'log_audit'
  | 'backup_riwayat';

/** Judul dan subjudul halaman portal (bahasa Indonesia operasional). */
export const PORTAL_PAGE_COPY: Record<
  MenuKey,
  { title: string; subtitle: string }
> = {
  peta_monitoring: {
    title: 'Monitoring Kebun',
    subtitle: 'Kode warna blok mencerminkan status lahan. Pilih blok pada peta untuk detail atribut.',
  },
  hasil_analisa: {
    title: 'Monitoring Produksi & Root Cause Analysis',
    subtitle: 'Grafik capaian produksi, tren siklus panen, analisis penyebab (RCA), dan rekomendasi tindakan blok.',
  },
  monitoring_kesehatan: {
    title: 'Monitoring Kesehatan Tanaman',
    subtitle: 'Sebaran status Sehat, Rawan, dan Sakit beserta pemantauan hama, penyakit, kendala, dan pemulihan blok.',
  },
  monitoring_pupuk: {
    title: 'Monitoring Pemupukan',
    subtitle: 'Evaluasi rencana vs realisasi dosis pupuk, komposisi jenis pupuk, dan cakupan aplikasi per blok.',
  },
  monitoring_pemeliharaan: {
    title: 'Monitoring Pemeliharaan Kebun',
    subtitle: 'Pantauan rotasi pangkas, penyiangan, sanitasi, drainase, serta deteksi blok yang terlambat dirawat.',
  },
  monitoring_iklim: {
    title: 'Monitoring Iklim & Radar Cuaca BMKG',
    subtitle: 'Peta cuaca interaktif, radar awan hujan & petir, suhu, angin, serta korelasi curah hujan dan kondisi tanah.',
  },
  catatan_harian: {
    title: 'Catatan Lapangan',
    subtitle: 'Input kegiatan produksi, pemupukan, pemeliharaan, kesehatan tanaman, dan kendala lapangan.',
  },
  data_makro: {
    title: 'Cuaca dan Tanah',
    subtitle: 'Input pengamatan curah hujan harian/bulanan, suhu, kelembaban, pH tanah, dan status hara.',
  },
  data_perusahaan: {
    title: 'Daftar perusahaan',
    subtitle: 'Entitas operasional PT RPN beserta kebun yang dikelola.',
  },
  data_kebun: {
    title: 'Data kebun',
    subtitle: 'Registrasi kebun, afdeling, dan unit blok.',
  },
  master_aktivitas: {
    title: 'Jenis pekerjaan',
    subtitle: 'Katalog kegiatan untuk entri catatan harian.',
  },
  hak_sementara: {
    title: 'Izin sementara',
    subtitle: 'Ajukan atau tinjau izin unggah berkas dan pengeditan data.',
  },
  manajemen_pengguna: {
    title: 'Kelola pengguna',
    subtitle: 'Kelola akun pengguna dan matriks hak akses.',
  },
  create_account: {
    title: 'Buat akun baru',
    subtitle: 'Daftarkan pengguna baru beserta ruang lingkup aksesnya.',
  },
  log_audit: {
    title: 'Riwayat aktivitas',
    subtitle: 'Jejak perubahan data, pelaku, dan waktu kejadian.',
  },
  backup_riwayat: {
    title: 'Cadangan data',
    subtitle: 'Ekspor cadangan data dan kelola arsip penghapusan.',
  },
};

export type JenisHakSementara = 'upload_layer' | 'edit_data';
export type StatusHakSementara = 'pending' | 'disetujui' | 'ditolak' | 'dicabut';

export interface PermintaanHakSementaraRecord {
  id: number;
  pengguna_id: number;
  nama_pengguna: string;
  email: string;
  foto_profil: string | null;
  peran: string;
  jenis_hak: JenisHakSementara;
  alasan: string | null;
  status: StatusHakSementara;
  dikonfirmasi_oleh: number | null;
  nama_konfirmator: string | null;
  dibuat_pada: string;
  diperbarui_pada: string;
}

export interface KaryawanItem {
  id: number;
  kode_karyawan: string;
  nama: string;
  email: string;
  peran: Peran;
  aktif: boolean;
  afdeling_id?: number | null;
  kebun_id?: number | null;
  afdeling_nama?: string | null;
  kebun_nama?: string | null;
  hak_akses: HakAksesFitur;
  foto_profil?: string | null;
  dibuat_pada: string | null;
}

export interface KebunRecord {
  id: number;
  kode_kebun: string;
  nama_kebun: string;
  perusahaan: string | null;
  wilayah: string | null;
  provinsi?: string | null;
  kabupaten_kota?: string | null;
  komoditas: string | null;
  keterangan: string | null;
  dibuat_pada: string | null;
}

export interface AfdelingRecord {
  id: number;
  kebun_id: number;
  kode_afdeling: string;
  nama_afdeling: string;
  keterangan: string | null;
  dibuat_pada: string | null;
}

export interface AuditLogRecord {
  id: number;
  aktivitas: string;
  keterangan: string | null;
  dibuat_pada: string;
  nama_pengguna: string;
  role: string;
}

export interface PermissionMeta {
  key: keyof HakAksesFitur;
  title: string;
  description: string;
  shortLabel: string;
}

export const PERMISSION_ITEMS: PermissionMeta[] = [
  {
    key: 'lihat_peta',
    title: 'Lihat peta dan statistik spasial',
    description: 'Mengakses peta produksi, filter wilayah dan kebun, serta grafik analisis atribut.',
    shortLabel: 'Lihat peta',
  },
  {
    key: 'upload_layer',
    title: 'Impor layer peta',
    description: 'Mengunggah shapefile, GeoJSON, GeoTIFF, atau arsip ZIP ke basis data spasial.',
    shortLabel: 'Impor layer',
  },
  {
    key: 'edit_data',
    title: 'Edit atribut, poligon, dan kebun',
    description: 'Mengubah nama layer, mengedit atribut poligon blok atau kebun, dan menambah petak.',
    shortLabel: 'Edit data',
  },
  {
    key: 'hapus_data',
    title: 'Hapus layer, wilayah, dan fitur',
    description: 'Memindahkan layer atau wilayah ke arsip sementara serta mengelola penghapusan permanen.',
    shortLabel: 'Hapus data',
  },
  {
    key: 'kelola_karyawan',
    title: 'Kelola akun dan hak akses',
    description: 'Mendaftarkan pengguna baru, mengatur hak akses, dan mengatur ulang kata sandi.',
    shortLabel: 'Kelola pengguna',
  },
];

export function resizeImageToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('File yang dipilih harus berupa gambar (JPG, PNG, atau WebP).'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Ukuran file gambar maksimal 10 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses gambar di browser.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Gagal memuat file gambar.'));
    reader.readAsDataURL(file);
  });
}

export function IconUsers({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function IconUserPlus({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="8.5" cy="7" r="4" />
      <line x1="20" y1="8" x2="20" y2="14" />
      <line x1="23" y1="11" x2="17" y2="11" />
    </svg>
  );
}

export function IconGlobeMap({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" />
      <line x1="8" y1="2" x2="8" y2="18" />
      <line x1="16" y1="6" x2="16" y2="22" />
    </svg>
  );
}

export function IconChartBar({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="18" y1="20" x2="18" y2="10" />
      <line x1="12" y1="20" x2="12" y2="4" />
      <line x1="6" y1="20" x2="6" y2="14" />
    </svg>
  );
}

export function IconBuilding({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
      <path d="M9 22v-4h6v4" />
      <path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" />
    </svg>
  );
}

export function IconCamera({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

export function IconLogoutExit({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

export function IconShieldKey({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <circle cx="12" cy="11" r="2" />
      <path d="M12 13v3" />
    </svg>
  );
}

export function IconHeartPulse({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19.5 12.572 12 20l-7.5-7.428A5 5 0 1 1 12 6.006a5 5 0 1 1 7.5 6.572" />
      <path d="M8 12h2l1.5-2.5 2 5L15 12h1.5" />
    </svg>
  );
}

export function IconSproutFlask({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 20h10" />
      <path d="M10 20c5.5-2.5.8-6.4 3-10" />
      <path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z" />
      <path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z" />
    </svg>
  );
}

export function IconMaintenanceTools({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
    </svg>
  );
}

export function IconCloudWeather({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
      <path d="m13 13-2 3.5h3L12 20" />
    </svg>
  );
}

export function IconSoilThermometer({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z" />
      <path d="M4 13h4" />
      <path d="M16 9h4" />
    </svg>
  );
}

export function formatTanggal(iso: string | null): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function formatWaktuLengkap(iso: string | null): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function classifyAuditBadge(aktivitas: string): {
  label: string;
  category: 'upload' | 'delete' | 'account' | 'kebun' | 'auth' | 'other';
  className: string;
} {
  const act = (aktivitas || '').toLowerCase();
  if (act.includes('upload') || act.includes('impor')) {
    return {
      label: 'Impor layer peta',
      category: 'upload',
      className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
    };
  }
  if (act.includes('hapus') || act.includes('delete') || act.includes('empty_trash')) {
    return {
      label: 'Penghapusan data',
      category: 'delete',
      className: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    };
  }
  if (act.includes('restore') || act.includes('pulih')) {
    return {
      label: 'Pemulihan data',
      category: 'other',
      className: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    };
  }
  if (act.includes('akun') || act.includes('pengguna') || act.includes('admin')) {
    return {
      label: 'Manajemen pengguna',
      category: 'account',
      className: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
    };
  }
  if (act.includes('kebun') || act.includes('afdeling') || act.includes('layer') || act.includes('blok')) {
    return {
      label: 'Data kebun dan layer',
      category: 'kebun',
      className: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    };
  }
  if (act.includes('login') || act.includes('logout')) {
    return {
      label: 'Sesi masuk',
      category: 'auth',
      className: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
    };
  }
  return {
    label: aktivitas.replace(/_/g, ' '),
    category: 'other',
    className: 'bg-[#12192B] text-slate-500 border-[#1E2942]',
  };
}
