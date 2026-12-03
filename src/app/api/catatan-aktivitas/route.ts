import { NextResponse, type NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { catatAktivitas, requireUser, safeErrorDetail } from '@/lib/auth/guard';
import { canApproveKepalaKebun, canVerifyAsisten, isKepalaKebunOrAdmin } from '@/types/auth';
import { applyVerifiedActivityToAtribut } from '@/lib/gis/recoveryEngine';
import { getTodayWib } from '@/lib/dateWib';
import type { CatatanAktivitasBlok, StatusVerifikasiLaporan } from '@/types/perkebunan';

const VALID_VERIFICATION_STATUSES: StatusVerifikasiLaporan[] = [
  'menunggu_asisten',
  'diverifikasi_asisten',
  'disetujui_kepala_kebun',
  'ditolak',
  'selesai',
];

/**
 * Helper: Terapkan progres pemulihan bertahap (Progressive Recovery & RCA) pada fitur_peta
 * HANYA ketika catatan harian sudah diverifikasi Asisten atau disetujui Kepala Kebun / Admin.
 * Mencegah double-counting untuk catatan yang sama melalui `recovery_processed_note_ids`.
 */
async function syncVerifiedRecoveryToFeatures(params: {
  noteId: number;
  blokId: number;
  kebunId: number;
  namaBlok: string;
  kodeBlok: string;
  kategori: string;
  namaAktivitas: string;
  tanggal: string;
  kondisiTanaman: string;
  statusRisikoManual: string;
  catatan: string | null;
  statusVerifikasi: StatusVerifikasiLaporan;
}): Promise<string | null> {
  const featRes = await query<{ id: number; atribut: Record<string, unknown> }>(
    `SELECT f.id, f.atribut
     FROM public.fitur_peta f
     JOIN public.layer_peta l ON l.id = f.layer_id
     WHERE l.kebun_id = $1
       AND (
         (f.atribut->>'blok_id')::int = $2
         OR LOWER(TRIM(COALESCE(f.atribut->>'Name', f.atribut->>'nama_blok', f.atribut->>'nama_unit', f.atribut->>'block', ''))) = LOWER(TRIM($3))
         OR LOWER(TRIM(COALESCE(f.atribut->>'kode_blok', f.atribut->>'Kode_Kebun', ''))) = LOWER(TRIM($4))
       );`,
    [params.kebunId, params.blokId, params.namaBlok, params.kodeBlok]
  );

  let latestSummary: string | null = null;

  for (const feat of featRes.rows) {
    const existingAttr = (feat.atribut && typeof feat.atribut === 'object' ? feat.atribut : {}) as Record<
      string,
      unknown
    >;
    const processedIds: number[] = Array.isArray(existingAttr.recovery_processed_note_ids)
      ? (existingAttr.recovery_processed_note_ids as unknown[]).map((n) => Number(n)).filter(Number.isFinite)
      : [];

    if (processedIds.includes(params.noteId)) {
      // Catatan ini sudah diproses pada tahap verifikasi sebelumnya (misal saat Asisten verifikasi -> sekarang Kepala Kebun approve)
      await query(
        `UPDATE public.fitur_peta
         SET atribut = atribut || jsonb_build_object('status_verifikasi_aktivitas', $1::text)
         WHERE id = $2;`,
        [params.statusVerifikasi, feat.id]
      );
      continue;
    }

    const result = applyVerifiedActivityToAtribut(existingAttr, {
      kategori: params.kategori,
      namaAktivitas: params.namaAktivitas,
      tanggal: params.tanggal,
      kondisiTanaman: params.kondisiTanaman,
      statusRisikoManual: params.statusRisikoManual,
      catatan: params.catatan,
    });

    const nextProcessed = [...processedIds, params.noteId].slice(-50);
    const mergedAtribut: Record<string, unknown> = {
      ...result.updatedAtribut,
      blok_id: params.blokId,
      kondisi_tanaman: params.kondisiTanaman,
      status_risiko_manual: params.statusRisikoManual,
      status_verifikasi_aktivitas: params.statusVerifikasi,
      recovery_processed_note_ids: nextProcessed,
    };

    await query(
      `UPDATE public.fitur_peta
       SET atribut = $1::jsonb
       WHERE id = $2;`,
      [JSON.stringify(mergedAtribut), feat.id]
    );

    latestSummary = result.progressSummary;
  }

  return latestSummary;
}

// GET /api/catatan-aktivitas - Mengambil daftar catatan harian lapangan (terfilter otomatis jika akun mandor afdeling)
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const blokId = searchParams.get('blok_id');
    const afdelingIdParam = searchParams.get('afdeling_id');
    const kebunIdParam = searchParams.get('kebun_id');
    const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '100', 10), 1), 300);

    const conditions: string[] = [];
    const params: unknown[] = [];

    // Jika user ditugaskan di 1 afdeling/kebun tertentu dan bukan Admin, batasi ke penugasannya
    const assignedAfdId = auth.user.peran !== 'admin' && auth.user.afdeling_id ? Number(auth.user.afdeling_id) : null;
    const assignedKebunId =
      auth.user.peran !== 'admin' && !assignedAfdId && auth.user.kebun_id ? Number(auth.user.kebun_id) : null;

    if (blokId) {
      params.push(Number(blokId));
      conditions.push(`c.blok_id = $${params.length}`);
    }
    if (assignedAfdId) {
      params.push(assignedAfdId);
      conditions.push(`b.afdeling_id = $${params.length}`);
    } else if (afdelingIdParam) {
      params.push(Number(afdelingIdParam));
      conditions.push(`b.afdeling_id = $${params.length}`);
    }
    if (assignedKebunId) {
      params.push(assignedKebunId);
      conditions.push(`b.kebun_id = $${params.length}`);
    } else if (kebunIdParam) {
      params.push(Number(kebunIdParam));
      conditions.push(`b.kebun_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(limit);

    const sql = `
      SELECT
        c.id,
        c.blok_id,
        c.aktivitas_id,
        c.pengguna_id,
        TO_CHAR(c.tanggal_aktivitas, 'YYYY-MM-DD') AS tanggal_aktivitas,
        c.volume_hasil::float AS volume_hasil,
        c.satuan,
        c.tenaga_kerja_hk,
        c.pusingan_petik,
        c.persen_peko::float AS persen_peko,
        c.jenis_pupuk,
        c.dosis_kg::float AS dosis_kg,
        c.target_dosis_kg::float AS target_dosis_kg,
        c.luas_dikerjakan_ha::float AS luas_dikerjakan_ha,
        c.jenis_hama_penyakit,
        c.tingkat_serangan,
        c.kondisi_tanaman,
        c.status_risiko_manual,
        c.catatan,
        COALESCE(c.status_verifikasi, 'menunggu_asisten') AS status_verifikasi,
        c.diverifikasi_oleh,
        c.disetujui_oleh,
        c.catatan_verifikasi,
        c.dibuat_pada,
        m.nama_aktivitas,
        m.kode_aktivitas,
        m.kategori AS kategori_aktivitas,
        m.komoditas,
        b.nama_blok,
        b.kode_blok,
        b.kebun_id,
        b.afdeling_id,
        a.nama_afdeling,
        k.nama_kebun,
        u.nama AS nama_petugas,
        uv.nama AS nama_verifikator,
        ua.nama AS nama_approver
      FROM public.catatan_aktivitas_blok c
      JOIN public.master_aktivitas m ON c.aktivitas_id = m.id
      JOIN public.blok b ON c.blok_id = b.id
      LEFT JOIN public.afdeling a ON b.afdeling_id = a.id
      LEFT JOIN public.kebun k ON b.kebun_id = k.id
      LEFT JOIN public.pengguna u ON c.pengguna_id = u.id
      LEFT JOIN public.pengguna uv ON c.diverifikasi_oleh = uv.id
      LEFT JOIN public.pengguna ua ON c.disetujui_oleh = ua.id
      ${whereClause}
      ORDER BY c.tanggal_aktivitas DESC, c.id DESC
      LIMIT $${params.length};
    `;

    const res = await query<CatatanAktivitasBlok>(sql, params);

    return NextResponse.json({
      status: 'success',
      total: res.rows.length,
      data: res.rows,
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: 'error',
        message: 'Gagal memuat riwayat catatan aktivitas harian.',
        detail: safeErrorDetail(err),
      },
      { status: 500 }
    );
  }
}

// POST /api/catatan-aktivitas - Mandor / Karyawan menginput catatan harian blok (Opsi C: Langsung update popup & risiko + antrean verifikasi)
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.response) return auth.response;

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ status: 'error', message: 'Payload JSON tidak valid.' }, { status: 400 });
    }

    const blokId = Number(body.blok_id);
    const aktivitasId = Number(body.aktivitas_id);
    const tanggal =
      typeof body.tanggal_aktivitas === 'string' && body.tanggal_aktivitas.trim()
        ? body.tanggal_aktivitas.trim()
        : getTodayWib();

    // Parsing angka yang aman (jika kosong, tidak valid, atau NaN, fallback ke 0 atau null sehingga tidak meledak di Postgres)
    const rawVol = Number(body.volume_hasil);
    const volumeHasil = Number.isFinite(rawVol) ? Math.max(0, rawVol) : 0;

    const satuan = typeof body.satuan === 'string' && body.satuan.trim() ? body.satuan.trim() : 'Kg';

    const rawHk = parseInt(String(body.tenaga_kerja_hk ?? ''), 10);
    const tenagaKerjaHk = Number.isSafeInteger(rawHk) ? Math.max(0, rawHk) : 0;

    const rawPusingan = parseInt(String(body.pusingan_petik ?? ''), 10);
    const pusinganPetik = Number.isSafeInteger(rawPusingan) && rawPusingan > 0 ? rawPusingan : null;

    const rawPeko = Number(body.persen_peko);
    const persenPeko = Number.isFinite(rawPeko) && rawPeko >= 0 ? rawPeko : null;

    const jenisPupuk =
      typeof body.jenis_pupuk === 'string' && body.jenis_pupuk.trim() ? body.jenis_pupuk.trim() : null;
    const rawDosis = Number(body.dosis_kg);
    const dosisKg = Number.isFinite(rawDosis) && rawDosis > 0 ? rawDosis : null;
    const rawTargetDosis = Number(body.target_dosis_kg);
    const targetDosisKg = Number.isFinite(rawTargetDosis) && rawTargetDosis > 0 ? rawTargetDosis : null;
    const rawLuas = Number(body.luas_dikerjakan_ha);
    const luasDikerjakanHa = Number.isFinite(rawLuas) && rawLuas > 0 ? rawLuas : null;
    const jenisHamaPenyakit =
      typeof body.jenis_hama_penyakit === 'string' && body.jenis_hama_penyakit.trim()
        ? body.jenis_hama_penyakit.trim()
        : null;
    const tingkatSerangan =
      typeof body.tingkat_serangan === 'string' && body.tingkat_serangan.trim()
        ? body.tingkat_serangan.trim()
        : null;

    const kondisiTanaman = typeof body.kondisi_tanaman === 'string' ? body.kondisi_tanaman : 'sehat';
    const rawRisiko = typeof body.status_risiko_manual === 'string' ? body.status_risiko_manual.toLowerCase() : 'normal';
    const statusRisikoManual = rawRisiko === 'waspada' ? 'rawan' : rawRisiko;
    const catatan = typeof body.catatan === 'string' && body.catatan.trim() ? body.catatan.trim() : null;

    if (!Number.isSafeInteger(blokId) || blokId <= 0) {
      return NextResponse.json({ status: 'error', message: 'Pilih Blok / Petak tujuan terlebih dahulu.' }, { status: 400 });
    }
    if (!Number.isSafeInteger(aktivitasId) || aktivitasId <= 0) {
      return NextResponse.json({ status: 'error', message: 'Pilih Jenis Aktivitas dari Master Data.' }, { status: 400 });
    }

    // Validasi blok & hak akses afdeling mandor
    const blokRes = await query<{
      id: number;
      kebun_id: number;
      afdeling_id: number | null;
      nama_blok: string;
      kode_blok: string;
    }>('SELECT id, kebun_id, afdeling_id, nama_blok, kode_blok FROM public.blok WHERE id = $1;', [blokId]);

    if (blokRes.rows.length === 0) {
      return NextResponse.json({ status: 'error', message: 'Data blok tidak ditemukan.' }, { status: 404 });
    }
    const blok = blokRes.rows[0];

    if (auth.user.peran !== 'admin' && auth.user.afdeling_id && Number(blok.afdeling_id) !== Number(auth.user.afdeling_id)) {
      return NextResponse.json(
        { status: 'error', message: 'Anda hanya dapat menginput catatan harian untuk blok di dalam afdeling penugasan Anda.' },
        { status: 403 }
      );
    }

    const aktRes = await query<{ id: number; nama_aktivitas: string; satuan_hasil: string; kategori: string }>(
      'SELECT id, nama_aktivitas, satuan_hasil, kategori FROM public.master_aktivitas WHERE id = $1;',
      [aktivitasId]
    );
    if (aktRes.rows.length === 0) {
      return NextResponse.json({ status: 'error', message: 'Master aktivitas tidak ditemukan.' }, { status: 404 });
    }
    const akt = aktRes.rows[0];
    const effectiveSatuan = satuan || akt.satuan_hasil || 'Kg';

    // Insert catatan harian sesuai level jabatan penginput
    const initialVerif: StatusVerifikasiLaporan = isKepalaKebunOrAdmin(auth.user.peran)
      ? 'disetujui_kepala_kebun'
      : auth.user.peran === 'asisten'
      ? 'diverifikasi_asisten'
      : 'menunggu_asisten';

    const effectiveVolume = volumeHasil > 0 ? volumeHasil : dosisKg ?? luasDikerjakanHa ?? 0;

    const insRes = await query<CatatanAktivitasBlok>(
      `INSERT INTO public.catatan_aktivitas_blok (
         blok_id, aktivitas_id, pengguna_id, tanggal_aktivitas, volume_hasil, satuan,
         tenaga_kerja_hk, pusingan_petik, persen_peko,
         jenis_pupuk, dosis_kg, target_dosis_kg, luas_dikerjakan_ha, jenis_hama_penyakit, tingkat_serangan,
         kondisi_tanaman, status_risiko_manual, catatan, status_verifikasi,
         diverifikasi_oleh, disetujui_oleh
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
       RETURNING *;`,
      [
        blokId,
        aktivitasId,
        auth.user.id,
        tanggal,
        effectiveVolume,
        effectiveSatuan,
        tenagaKerjaHk,
        pusinganPetik,
        persenPeko,
        jenisPupuk,
        dosisKg,
        targetDosisKg,
        luasDikerjakanHa,
        jenisHamaPenyakit,
        tingkatSerangan,
        kondisiTanaman,
        statusRisikoManual,
        catatan,
        initialVerif,
        initialVerif === 'diverifikasi_asisten' ? auth.user.id : null,
        initialVerif === 'disetujui_kepala_kebun' ? auth.user.id : null,
      ]
    );

    const insertedNote = insRes.rows[0];

    // Format ringkasan aktivitas terakhir untuk tampil di Pop-up Peta GIS
    const detailLabel = jenisPupuk
      ? ` · ${jenisPupuk}${dosisKg ? ` ${dosisKg} Kg` : ''}`
      : jenisHamaPenyakit
      ? ` · ${jenisHamaPenyakit}`
      : '';
    const volText =
      effectiveVolume > 0
        ? ` (${effectiveVolume} ${effectiveSatuan}${tenagaKerjaHk > 0 ? `, ${tenagaKerjaHk} HK` : ''})`
        : tenagaKerjaHk > 0
        ? ` (${tenagaKerjaHk} HK)`
        : '';
    const ringkasanAktivitas = `${akt.nama_aktivitas}${detailLabel}${volText}`;

    // 1. Update tabel master public.blok
    await query(
      `UPDATE public.blok
       SET aktivitas_terakhir = $1,
           tanggal_aktivitas_terakhir = $2
       WHERE id = $3;`,
      [ringkasanAktivitas, tanggal, blokId]
    );

    // 2. Sinkronkan info tampilan aktivitas ke public.fitur_peta (tanpa mengubah warna risiko sebelum diverifikasi!)
    let recoverySummary: string | null = null;
    try {
      await query(
        `UPDATE public.fitur_peta f
         SET atribut = f.atribut || jsonb_build_object(
           'blok_id', $1::int,
           'aktivitas_terakhir', $2::text,
           'tanggal_aktivitas_terakhir', $3::text,
           'status_verifikasi_aktivitas', $4::text,
           'petugas_terakhir', $5::text,
           'catatan_terakhir', COALESCE($9::text, '')
         )
         FROM public.layer_peta l
         WHERE f.layer_id = l.id
           AND l.kebun_id = $6
           AND (
             (f.atribut->>'blok_id')::int = $1
             OR LOWER(TRIM(COALESCE(f.atribut->>'Name', f.atribut->>'nama_blok', f.atribut->>'nama_unit', f.atribut->>'block', ''))) = LOWER(TRIM($7))
             OR LOWER(TRIM(COALESCE(f.atribut->>'kode_blok', f.atribut->>'Kode_Kebun', ''))) = LOWER(TRIM($8))
           );`,
        [
          blokId,
          ringkasanAktivitas,
          tanggal,
          initialVerif,
          auth.user.nama,
          blok.kebun_id,
          blok.nama_blok,
          blok.kode_blok,
          catatan,
        ]
      );

      await query(
        `UPDATE public.fitur_digitasi
         SET atribut = atribut || jsonb_build_object(
           'blok_id', $1::int,
           'aktivitas_terakhir', $2::text,
           'tanggal_aktivitas_terakhir', $3::text,
           'status_verifikasi_aktivitas', $4::text,
           'petugas_terakhir', $5::text
         )
         WHERE is_deleted = FALSE
           AND tipe_digitasi IN ('blok_baru', 'potong_blok')
           AND kebun_id = $6
           AND (blok_id = $1 OR LOWER(TRIM(COALESCE(nama_fitur, ''))) = LOWER(TRIM($7)));`,
        [blokId, ringkasanAktivitas, tanggal, initialVerif, auth.user.nama, blok.kebun_id, blok.nama_blok]
      ).catch(() => null);

      // Jika input langsung diverifikasi/disetujui (Asisten / Kepala Kebun / Admin), jalankan evaluasi pemulihan
      if (initialVerif === 'disetujui_kepala_kebun' || initialVerif === 'diverifikasi_asisten') {
        recoverySummary = await syncVerifiedRecoveryToFeatures({
          noteId: Number(insertedNote.id),
          blokId,
          kebunId: Number(blok.kebun_id),
          namaBlok: blok.nama_blok,
          kodeBlok: blok.kode_blok,
          kategori: akt.kategori || '',
          namaAktivitas: akt.nama_aktivitas,
          tanggal,
          kondisiTanaman,
          statusRisikoManual,
          catatan,
          statusVerifikasi: initialVerif,
        });
      }
    } catch (syncErr) {
      console.warn('Sinkronisasi atribut GIS fitur_peta dilewati:', syncErr);
    }

    try {
      await catatAktivitas(
        auth.user.id,
        'input_catatan_harian',
        `Mencatat aktivitas "${ringkasanAktivitas}" pada ${blok.nama_blok} tanggal ${tanggal}.`
      );
    } catch (logErr) {
      console.warn('Gagal mencatat log aktivitas:', logErr);
    }

    return NextResponse.json(
      {
        status: 'success',
        message: recoverySummary
          ? `Catatan harian untuk "${blok.nama_blok}" tersimpan & terverifikasi. ${recoverySummary}`
          : `Catatan harian untuk "${blok.nama_blok}" berhasil disimpan (Menunggu Verifikasi Asisten Kebun sebelum status warna blok berubah).`,
        data: insertedNote,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('ERROR POST /api/catatan-aktivitas:', err);
    return NextResponse.json(
      {
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal menyimpan catatan aktivitas harian.',
        detail: safeErrorDetail(err),
      },
      { status: 500 }
    );
  }
}

// PATCH /api/catatan-aktivitas - Verifikasi Asisten Kebun -> Persetujuan Kepala Kebun
export async function PATCH(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.response) return auth.response;

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ status: 'error', message: 'Payload JSON tidak valid.' }, { status: 400 });
    }

    const id = Number(body.id);
    const nextStatus = body.status_verifikasi as StatusVerifikasiLaporan;
    const catatanVerifikasi = typeof body.catatan_verifikasi === 'string' ? body.catatan_verifikasi.trim() : null;

    if (!Number.isSafeInteger(id) || id <= 0) {
      return NextResponse.json({ status: 'error', message: 'ID catatan tidak valid.' }, { status: 400 });
    }
    if (!VALID_VERIFICATION_STATUSES.includes(nextStatus)) {
      return NextResponse.json({ status: 'error', message: 'Status verifikasi tidak valid.' }, { status: 400 });
    }

    // Ambil data catatan saat ini untuk validasi RBAC, urutan berjenjang, dan anti self-approval
    const existingRes = await query<{
      id: number;
      blok_id: number;
      pengguna_id: number | null;
      status_verifikasi: StatusVerifikasiLaporan;
    }>(
      'SELECT id, blok_id, pengguna_id, COALESCE(status_verifikasi, \'menunggu_asisten\') AS status_verifikasi FROM public.catatan_aktivitas_blok WHERE id = $1;',
      [id]
    );

    if (existingRes.rows.length === 0) {
      return NextResponse.json({ status: 'error', message: 'Catatan aktivitas tidak ditemukan.' }, { status: 404 });
    }

    const existing = existingRes.rows[0];
    const userPeran = auth.user.peran;
    const isAdmin = userPeran === 'admin';
    const isAuthor = existing.pengguna_id !== null && Number(existing.pengguna_id) === Number(auth.user.id);

    // 1. Alur Revisi / Kirim Ulang (hanya jika status sebelumnya DITOLAK)
    if (nextStatus === 'menunggu_asisten') {
      if (existing.status_verifikasi !== 'ditolak') {
        return NextResponse.json(
          { status: 'error', message: 'Hanya catatan berstatus Ditolak yang dapat diajukan revisi ulang.' },
          { status: 400 }
        );
      }
      if (!isAdmin && !isAuthor && userPeran !== 'asisten') {
        return NextResponse.json(
          { status: 'error', message: 'Anda tidak memiliki izin untuk merevisi catatan milik petugas lain.' },
          { status: 403 }
        );
      }

      const revisedCatatan =
        typeof body.catatan === 'string' && body.catatan.trim() ? body.catatan.trim() : null;
      const revRes = await query<CatatanAktivitasBlok>(
        `UPDATE public.catatan_aktivitas_blok
         SET status_verifikasi = 'menunggu_asisten',
             diverifikasi_oleh = NULL,
             disetujui_oleh = NULL,
             catatan = COALESCE($1, catatan),
             catatan_verifikasi = NULL
         WHERE id = $2
         RETURNING *;`,
        [revisedCatatan, id]
      );

      await query(
        `UPDATE public.fitur_peta
         SET atribut = atribut || jsonb_build_object('status_verifikasi_aktivitas', 'menunggu_asisten')
         WHERE (atribut->>'blok_id')::int = $1;`,
        [Number(existing.blok_id)]
      ).catch(() => null);

      await catatAktivitas(
        auth.user.id,
        'revisi_catatan_harian',
        `Mengajukan revisi ulang catatan harian #${id} untuk diverifikasi Asisten Kebun.`
      );

      return NextResponse.json({
        status: 'success',
        message: 'Revisi catatan harian berhasil dikirim ulang ke antrean Asisten Kebun.',
        data: revRes.rows[0],
      });
    }

    // 2. Blokir Self-Approval untuk semua peran selain Admin
    if (!isAdmin && isAuthor) {
      return NextResponse.json(
        { status: 'error', message: 'Akses ditolak: Anda tidak dapat memverifikasi atau menyetujui laporan milik Anda sendiri.' },
        { status: 403 }
      );
    }

    // 3. Validasi Peran & Hierarki Berjenjang Ketat (Asisten -> Kepala Kebun)
    if (nextStatus === 'diverifikasi_asisten') {
      if (!canVerifyAsisten(userPeran)) {
        return NextResponse.json(
          { status: 'error', message: 'Akses ditolak: Hanya Asisten Kebun atau Admin yang dapat melakukan verifikasi tahap 1.' },
          { status: 403 }
        );
      }
      if (!isAdmin && existing.status_verifikasi !== 'menunggu_asisten') {
        return NextResponse.json(
          { status: 'error', message: 'Hanya catatan berstatus Menunggu Asisten yang dapat diverifikasi.' },
          { status: 400 }
        );
      }
    } else if (nextStatus === 'disetujui_kepala_kebun') {
      if (!canApproveKepalaKebun(userPeran)) {
        return NextResponse.json(
          { status: 'error', message: 'Akses ditolak: Hanya Kepala Kebun atau Admin yang dapat memberikan Approve final.' },
          { status: 403 }
        );
      }
      if (!isAdmin && existing.status_verifikasi !== 'diverifikasi_asisten') {
        return NextResponse.json(
          { status: 'error', message: 'Alur berjenjang: Catatan harus diverifikasi oleh Asisten Kebun terlebih dahulu sebelum di-Approve Kepala Kebun.' },
          { status: 400 }
        );
      }
    } else if (nextStatus === 'ditolak') {
      if (!canVerifyAsisten(userPeran) && !canApproveKepalaKebun(userPeran)) {
        return NextResponse.json(
          { status: 'error', message: 'Akses ditolak: Mandor / Karyawan tidak memiliki hak untuk menolak laporan.' },
          { status: 403 }
        );
      }
      if (!isAdmin) {
        if (userPeran === 'asisten' && existing.status_verifikasi !== 'menunggu_asisten') {
          return NextResponse.json(
            { status: 'error', message: 'Asisten Kebun hanya dapat menolak catatan yang masih berstatus Menunggu Asisten.' },
            { status: 400 }
          );
        }
        if (userPeran === 'kepala_kebun' && existing.status_verifikasi !== 'diverifikasi_asisten') {
          return NextResponse.json(
            { status: 'error', message: 'Kepala Kebun hanya dapat menolak catatan yang sudah diverifikasi Asisten Kebun.' },
            { status: 400 }
          );
        }
      }
      if (!catatanVerifikasi) {
        return NextResponse.json(
          { status: 'error', message: 'Alasan penolakan wajib diisi agar mandor/asisten dapat melakukan revisi.' },
          { status: 400 }
        );
      }
    } else if (!isAdmin) {
      return NextResponse.json(
        { status: 'error', message: 'Akses ditolak untuk perubahan status tersebut.' },
        { status: 403 }
      );
    }

    const isVerifAsisten = nextStatus === 'diverifikasi_asisten';
    const isApproveKepala = nextStatus === 'disetujui_kepala_kebun';

    const updRes = await query<CatatanAktivitasBlok>(
      `UPDATE public.catatan_aktivitas_blok
       SET status_verifikasi = $1,
           diverifikasi_oleh = CASE WHEN $2 THEN $4 ELSE diverifikasi_oleh END,
           disetujui_oleh = CASE WHEN $3 THEN $4 ELSE disetujui_oleh END,
           catatan_verifikasi = COALESCE($5, catatan_verifikasi)
       WHERE id = $6
       RETURNING *;`,
      [nextStatus, isVerifAsisten, isApproveKepala, auth.user.id, catatanVerifikasi, id]
    );

    const updated = updRes.rows[0];
    let recoverySummary: string | null = null;

    if (nextStatus === 'diverifikasi_asisten' || nextStatus === 'disetujui_kepala_kebun') {
      try {
        const metaRes = await query<{
          kebun_id: number;
          nama_blok: string;
          kode_blok: string;
          nama_aktivitas: string;
          kategori: string;
        }>(
          `SELECT b.kebun_id, b.nama_blok, b.kode_blok, m.nama_aktivitas, m.kategori
           FROM public.blok b
           JOIN public.master_aktivitas m ON m.id = $2
           WHERE b.id = $1;`,
          [Number(updated.blok_id), Number(updated.aktivitas_id)]
        );

        if (metaRes.rows.length > 0) {
          const meta = metaRes.rows[0];
          const rawTgl: unknown = updated.tanggal_aktivitas;
          const tglStr =
            rawTgl instanceof Date
              ? rawTgl.toISOString().slice(0, 10)
              : String(rawTgl || '').slice(0, 10);

          recoverySummary = await syncVerifiedRecoveryToFeatures({
            noteId: Number(updated.id),
            blokId: Number(updated.blok_id),
            kebunId: Number(meta.kebun_id),
            namaBlok: meta.nama_blok,
            kodeBlok: meta.kode_blok,
            kategori: meta.kategori || '',
            namaAktivitas: meta.nama_aktivitas,
            tanggal: tglStr,
            kondisiTanaman: updated.kondisi_tanaman || 'sehat',
            statusRisikoManual: updated.status_risiko_manual || 'normal',
            catatan: updated.catatan,
            statusVerifikasi: nextStatus,
          });
        }
      } catch (recErr) {
        console.warn('Gagal menjalankan evaluasi pemulihan blok:', recErr);
      }
    } else {
      // Sinkronkan status verifikasi terbaru (misal ditolak) ke poligon fitur_peta tanpa mengubah progres pemulihan
      await query(
        `UPDATE public.fitur_peta
         SET atribut = atribut || jsonb_build_object('status_verifikasi_aktivitas', $1::text)
         WHERE (atribut->>'blok_id')::int = $2;`,
        [nextStatus, Number(updated.blok_id)]
      ).catch(() => null);
    }

    await catatAktivitas(
      auth.user.id,
      'verifikasi_catatan_harian',
      `Mengubah status verifikasi catatan harian #${id} menjadi ${nextStatus}.${recoverySummary ? ` ${recoverySummary}` : ''}`
    );

    return NextResponse.json({
      status: 'success',
      message: recoverySummary
        ? `Status catatan diperbarui menjadi "${nextStatus.replace(/_/g, ' ').toUpperCase()}". ${recoverySummary}`
        : `Status catatan harian berhasil diperbarui menjadi "${nextStatus.replace(/_/g, ' ').toUpperCase()}".`,
      data: updated,
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: 'error',
        message: 'Gagal memperbarui status verifikasi catatan harian.',
        detail: safeErrorDetail(err),
      },
      { status: 500 }
    );
  }
}
