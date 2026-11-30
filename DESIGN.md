# NusaGIS Monitoring — Arah visual

**Produk:** dashboard operasional GIS perkebunan (internal).  
**Audience:** staf kebun, GIS, admin data.  
**Dial:** ENERGY 2 / RHYTHM 2 / MOTION 1

## Identitas

- Tema peta produksi: Terang selaras portal dan workspace operasional NusaGIS (chrome putih bersih, border terdefinisi, teks kontras tinggi, aksen emerald).
- Kontras tinggi dan hierarki jelas pada portal: peta (fokus) > panel kontrol > tabel atribut & analitik.
- Satu aksen operasional: cyan `#00D2FF` / emerald `#10B981` untuk aksi utama (upload, simpan, fokus layer aktif).

## Palet

| Peran | Dark | Light |
|-------|------|-------|
| Latar kerja | `#0A0E1A` | `#F1F5F9` |
| Panel / chrome | `#0D1322` | `#FFFFFF` |
| Permukaan | `#12192B` | `#F8FAFC` |
| Border | `#1E2942` | `#CBD5E1` |
| Teks utama | `#F0F6FC` | `#0F172A` |
| Teks sekunder | `#8B9BB4` | `#475569` |
| Aksen (CTA) | `#00D2FF` | `#0284C7` |
| Sukses | `#10B981` | `#059669` |

## Tipografi

- UI: system sans (`ui-sans-serif`, sans-serif).
- Data spasial / CRS / koordinat / tabular metrics: monospace (`font-mono` / `tabular-nums`) untuk angka dan kode layer.

## Radius (sistem)

- `4px` — badge kecil, chip
- `8px` (`rounded-lg`) — input, tombol sekunder
- `12px` (`rounded-xl`) — kartu modal, section besar
- Hindari pill di semua elemen; pill hanya status binary jika perlu.

## Komponen

- Ikon: set `GisIcons` / SVG konsisten, hindari emoji sebagai ikon UI.
- Modal: overlay gelap solid, tanpa blur di banyak lapisan sekaligus.
- Fokus keyboard: class `nusa-focus` (ring cyan/emerald, offset 2px).
- Target sentuh minimum ~44px pada kontrol primer di sidebar dan upload.

## Copy

- Bahasa Indonesia operasional untuk seluruh label, judul, pesan error, dan bantuan singkat.
- Istilah teknis yang sudah umum di lapangan boleh tetap Latin: GIS, GeoJSON, shapefile, layer, PostGIS, username (jika merujuk field sistem).
- Hindari campuran bahasa Inggris percakapan di UI (`Login`, `Welcome back`, `Remember me`, `Dashboard` sebagai kata UI).
- Gunakan **analisis** (bukan *analisa*), **klik** atau **pilih** (hindari *ketuk* kecuali konteks sentuh eksplisit), **kata sandi** (bukan *password* di teks pengguna).
- Kalimat pendek, aktif, tanpa emoji dekoratif dan tanpa tanda pisah panjang Unicode (`—`) di teks UI; gunakan titik, koma, titik dua, atau tanda hubung ASCII.
- Form terstruktur dengan label jelas dan kolom wajib ditandai `*`.
- Nada: profesional, tenang, seperti SOP internal perkebunan, bukan marketing landing page.
