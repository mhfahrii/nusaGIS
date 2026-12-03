import { NextResponse, type NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { catatAktivitas, requireUser, safeErrorDetail } from '@/lib/auth/guard';
import { canApproveKepalaKebun, canVerifyAsisten, isKepalaKebunOrAdmin } from '@/types/auth';
import type { DataMakroKebun, StatusHaraTanah, StatusVerifikasiLaporan } from '@/types/perkebunan';
import { getMonthWib, getTodayWib } from '@/lib/dateWib';

const VALID_STATUS_HARA: StatusHaraTanah[] = ['optimal', 'normal', 'rendah', 'kritis'];
const VALID_VERIFICATION_STATUSES: StatusVerifikasiLaporan[] = [
  'menunggu_asisten',
  'diverifikasi_asisten',
  'disetujui_kepala_kebun',
  'ditolak',
  'selesai',
];

async function syncMacroToSpatialFeatures(params: {
  kebunId: number;
  afdelingId: number | null;
  blokId: number | null;
  curahHujanMm: number;
  statusHara: StatusHaraTanah;
  ndviRataRata: number;
  kelembabanTanah: number;
  phTanah: number | null;
  suhuRataC: number | null;
  catatanLab: string | null;
}) {
  const jsonPatch = {
    curah_hujan_mm: params.curahHujanMm,
    status_hara: params.statusHara,
    ndvi: params.ndviRataRata,
    soil_moisture: params.kelembabanTanah,
    ...(params.phTanah !== null ? { ph_tanah: params.phTanah } : {}),
    ...(params.suhuRataC !== null ? { suhu_rata_c: params.suhuRataC } : {}),
    catatan_lab_kepala_kebun: params.catatanLab || '',
  };

  if (params.blokId) {
    await query(
      `UPDATE public.fitur_peta
       SET atribut = atribut || $1::jsonb
       WHERE (atribut->>'blok_id')::int = $2;`,
      [JSON.stringify(jsonPatch), params.blokId]
    );
    await query(
      `UPDATE public.fitur_digitasi
       SET atribut = atribut || $1::jsonb
       WHERE is_deleted = FALSE
         AND tipe_digitasi IN ('blok_baru', 'potong_blok')
         AND blok_id = $2;`,
      [JSON.stringify(jsonPatch), params.blokId]
    ).catch(() => null);
  } else {
    await query(
      `UPDATE public.fitur_peta f
       SET atribut = f.atribut || jsonb_build_object(
         'curah_hujan_mm', $1::numeric,
         'status_hara', $2::text,
         'ndvi', COALESCE((f.atribut->>'ndvi')::numeric, $3::numeric),
         'soil_moisture', COALESCE((f.atribut->>'soil_moisture')::numeric, $4::numeric),
         'ph_tanah', COALESCE($5::numeric, (f.atribut->>'ph_tanah')::numeric)
       )
       FROM public.layer_peta l
       WHERE f.layer_id = l.id AND l.kebun_id = $6;`,
      [
        params.curahHujanMm,
        params.statusHara,
        params.ndviRataRata,
        params.kelembabanTanah,
        params.phTanah,
        params.kebunId,
      ]
    );
    await query(
      `UPDATE public.fitur_digitasi
       SET atribut = atribut || $1::jsonb
       WHERE is_deleted = FALSE
         AND tipe_digitasi IN ('blok_baru', 'potong_blok')
         AND kebun_id = $2
         AND ($3::bigint IS NULL OR afdeling_id = $3::bigint);`,
      [JSON.stringify(jsonPatch), params.kebunId, params.afdelingId]
    ).catch(() => null);
  }
}

// GET /api/data-makro - Mengambil data cuaca, iklim mikro, tanah, status hara & NDVI
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const kebunIdParam = searchParams.get('kebun_id');
    const afdelingIdParam = searchParams.get('afdeling_id');
    const blokIdParam = searchParams.get('blok_id');

    const conditions: string[] = [];
    const params: unknown[] = [];

    const assignedAfdId =
      auth.user.peran !== 'admin' && auth.user.afdeling_id ? Number(auth.user.afdeling_id) : null;
    const assignedKebunId =
      auth.user.peran !== 'admin' && auth.user.kebun_id ? Number(auth.user.kebun_id) : null;

    if (assignedAfdId) {
      const afdRes = await query<{ kebun_id: number }>('SELECT kebun_id FROM public.afdeling WHERE id = $1', [
        assignedAfdId,
      ]);
      const kId = afdRes.rows[0]?.kebun_id || assignedKebunId;
      if (kId) {
        params.push(Number(kId));
        conditions.push(`m.kebun_id = $${params.length}`);
      }
      params.push(assignedAfdId);
      conditions.push(`(m.afdeling_id IS NULL OR m.afdeling_id = $${params.length})`);
    } else {
      if (assignedKebunId) {
        params.push(assignedKebunId);
        conditions.push(`m.kebun_id = $${params.length}`);
      } else if (kebunIdParam) {
        params.push(Number(kebunIdParam));
        conditions.push(`m.kebun_id = $${params.length}`);
      }
      if (afdelingIdParam) {
        params.push(Number(afdelingIdParam));
        conditions.push(`m.afdeling_id = $${params.length}`);
      }
    }

    if (blokIdParam) {
      params.push(Number(blokIdParam));
      conditions.push(`m.blok_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT
        m.id,
        m.kebun_id,
        m.afdeling_id,
        m.blok_id,
        m.pengguna_id,
        COALESCE(m.tipe_periode, 'bulanan') AS tipe_periode,
        TO_CHAR(m.tanggal_pengamatan, 'YYYY-MM-DD') AS tanggal_pengamatan,
        m.periode_bulan,
        m.curah_hujan_mm::float AS curah_hujan_mm,
        m.hari_hujan,
        m.suhu_rata_c::float AS suhu_rata_c,
        m.kelembaban_udara_pct::float AS kelembaban_udara_pct,
        m.kecepatan_angin_kmj::float AS kecepatan_angin_kmj,
        m.kondisi_cuaca,
        m.ph_tanah::float AS ph_tanah,
        m.status_hara,
        m.ndvi_rata_rata::float AS ndvi_rata_rata,
        m.kelembaban_tanah::float AS kelembaban_tanah,
        m.catatan_lab,
        COALESCE(m.status_verifikasi, 'disetujui_kepala_kebun') AS status_verifikasi,
        m.diverifikasi_oleh,
        m.disetujui_oleh,
        m.catatan_verifikasi,
        m.dibuat_pada,
        k.nama_kebun,
        a.nama_afdeling,
        b.nama_blok,
        u.nama AS nama_penginput,
        uv.nama AS nama_verifikator,
        ua.nama AS nama_approver
      FROM public.data_makro_kebun m
      JOIN public.kebun k ON m.kebun_id = k.id
      LEFT JOIN public.afdeling a ON m.afdeling_id = a.id
      LEFT JOIN public.blok b ON m.blok_id = b.id
      LEFT JOIN public.pengguna u ON m.pengguna_id = u.id
      LEFT JOIN public.pengguna uv ON m.diverifikasi_oleh = uv.id
      LEFT JOIN public.pengguna ua ON m.disetujui_oleh = ua.id
      ${whereClause}
      ORDER BY m.dibuat_pada DESC, m.id DESC
      LIMIT 150;
    `;

    const res = await query<DataMakroKebun>(sql, params);

    return NextResponse.json({
      status: 'success',
      total: res.rows.length,
      data: res.rows,
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: 'error',
        message: 'Gagal memuat data cuaca, iklim & tanah kebun.',
        detail: safeErrorDetail(err),
      },
      { status: 500 }
    );
  }
}

// POST /api/data-makro - Semua peran operasional dapat menginput data Cuaca & Tanah (Verifikasi berjenjang untuk Mandor)
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.response) return auth.response;

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ status: 'error', message: 'Payload JSON tidak valid.' }, { status: 400 });
    }

    let kebunId = Number(body.kebun_id);
    let afdelingId = body.afdeling_id ? Number(body.afdeling_id) : null;
    const blokId = body.blok_id ? Number(body.blok_id) : null;

    // Kunci otomatis cakupan wilayah jika penginput memiliki afdeling/kebun tugas
    if (auth.user.peran !== 'admin') {
      if (auth.user.afdeling_id) {
        const assignedAfd = Number(auth.user.afdeling_id);
        afdelingId = assignedAfd;
        const afdRes = await query<{ kebun_id: number }>('SELECT kebun_id FROM public.afdeling WHERE id = $1', [
          assignedAfd,
        ]);
        if (afdRes.rows[0]?.kebun_id) {
          kebunId = Number(afdRes.rows[0].kebun_id);
        }
      } else if (auth.user.kebun_id) {
        kebunId = Number(auth.user.kebun_id);
      }
    }

    if (!Number.isSafeInteger(kebunId) || kebunId <= 0) {
      return NextResponse.json({ status: 'error', message: 'Pilih Unit Kebun terlebih dahulu.' }, { status: 400 });
    }

    const tipePeriode = body.tipe_periode === 'harian' ? 'harian' : 'bulanan';
    const tanggalPengamatan =
      tipePeriode === 'harian'
        ? typeof body.tanggal_pengamatan === 'string' && body.tanggal_pengamatan.trim()
          ? body.tanggal_pengamatan.trim()
          : getTodayWib()
        : null;

    const periodeBulan =
      typeof body.periode_bulan === 'string' && body.periode_bulan.trim()
        ? body.periode_bulan.trim()
        : tanggalPengamatan
        ? tanggalPengamatan.slice(0, 7)
        : getMonthWib();

    const curahHujanMm =
      body.curah_hujan_mm !== undefined && body.curah_hujan_mm !== ''
        ? Math.max(0, Number(body.curah_hujan_mm))
        : 0;

    const rawHh = parseInt(String(body.hari_hujan ?? ''), 10);
    const hariHujan = Number.isSafeInteger(rawHh) && rawHh >= 0 ? Math.min(31, rawHh) : null;

    const rawSuhu = Number(body.suhu_rata_c);
    const suhuRataC = Number.isFinite(rawSuhu) && rawSuhu > 0 ? Math.min(50, Math.max(5, rawSuhu)) : null;

    const rawRh = Number(body.kelembaban_udara_pct);
    const kelembabanUdaraPct = Number.isFinite(rawRh) && rawRh > 0 ? Math.min(100, Math.max(10, rawRh)) : null;

    const rawWind = Number(body.kecepatan_angin_kmj);
    const kecepatanAnginKmj = Number.isFinite(rawWind) && rawWind >= 0 ? Math.min(150, rawWind) : null;

    const kondisiCuaca =
      typeof body.kondisi_cuaca === 'string' && body.kondisi_cuaca.trim() ? body.kondisi_cuaca.trim() : null;

    const rawPh = Number(body.ph_tanah);
    const phTanah = Number.isFinite(rawPh) && rawPh > 0 ? Math.min(14, Math.max(2, rawPh)) : null;

    const rawHara = typeof body.status_hara === 'string' ? body.status_hara.toLowerCase() : 'normal';
    const statusHara: StatusHaraTanah = VALID_STATUS_HARA.includes(rawHara as StatusHaraTanah)
      ? (rawHara as StatusHaraTanah)
      : 'normal';

    const ndviRataRata =
      body.ndvi_rata_rata !== undefined && body.ndvi_rata_rata !== ''
        ? Math.min(1, Math.max(0.1, Number(body.ndvi_rata_rata)))
        : 0.71;

    const kelembabanTanah =
      body.kelembaban_tanah !== undefined && body.kelembaban_tanah !== ''
        ? Math.min(1, Math.max(0.05, Number(body.kelembaban_tanah)))
        : 0.28;

    const catatanLab =
      typeof body.catatan_lab === 'string' && body.catatan_lab.trim() ? body.catatan_lab.trim() : null;

    // Alur verifikasi berjenjang sesuai jabatan penginput
    const initialVerif: StatusVerifikasiLaporan = isKepalaKebunOrAdmin(auth.user.peran)
      ? 'disetujui_kepala_kebun'
      : auth.user.peran === 'asisten'
      ? 'diverifikasi_asisten'
      : 'menunggu_asisten';

    const insRes = await query<DataMakroKebun>(
      `INSERT INTO public.data_makro_kebun (
         kebun_id, afdeling_id, blok_id, pengguna_id,
         tipe_periode, tanggal_pengamatan, periode_bulan,
         curah_hujan_mm, hari_hujan, suhu_rata_c, kelembaban_udara_pct, kecepatan_angin_kmj, kondisi_cuaca,
         ph_tanah, status_hara, ndvi_rata_rata, kelembaban_tanah, catatan_lab,
         status_verifikasi, diverifikasi_oleh, disetujui_oleh
       )
       VALUES (
         $1, $2, $3, $4,
         $5, $6, $7,
         $8, $9, $10, $11, $12, $13,
         $14, $15, $16, $17, $18,
         $19, $20, $21
       )
       RETURNING *;`,
      [
        kebunId,
        afdelingId,
        blokId,
        auth.user.id,
        tipePeriode,
        tanggalPengamatan,
        periodeBulan,
        curahHujanMm,
        hariHujan,
        suhuRataC,
        kelembabanUdaraPct,
        kecepatanAnginKmj,
        kondisiCuaca,
        phTanah,
        statusHara,
        ndviRataRata,
        kelembabanTanah,
        catatanLab,
        initialVerif,
        initialVerif === 'diverifikasi_asisten' ? auth.user.id : null,
        initialVerif === 'disetujui_kepala_kebun' ? auth.user.id : null,
      ]
    );

    if (initialVerif === 'disetujui_kepala_kebun' || initialVerif === 'diverifikasi_asisten') {
      await syncMacroToSpatialFeatures({
        kebunId,
        afdelingId,
        blokId,
        curahHujanMm,
        statusHara,
        ndviRataRata,
        kelembabanTanah,
        phTanah,
        suhuRataC,
        catatanLab,
      });
    }

    await catatAktivitas(
      auth.user.id,
      'input_cuaca_tanah',
      `Menginput data ${tipePeriode} cuaca & tanah (CH: ${curahHujanMm} mm${phTanah ? `, pH: ${phTanah}` : ''}, Hara: ${statusHara.toUpperCase()}) untuk Kebun ID #${kebunId}${blokId ? ` Blok #${blokId}` : ''} [${initialVerif}].`
    );

    return NextResponse.json(
      {
        status: 'success',
        message:
          initialVerif === 'menunggu_asisten'
            ? 'Data Cuaca & Tanah berhasil disimpan dan masuk antrean verifikasi Asisten Kebun.'
            : 'Data Cuaca & Tanah berhasil disimpan dan langsung disinkronkan ke Peta & Monitoring.',
        data: insRes.rows[0],
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        status: 'error',
        message: 'Gagal menyimpan data cuaca & tanah kebun.',
        detail: safeErrorDetail(err),
      },
      { status: 500 }
    );
  }
}

// PATCH /api/data-makro - Verifikasi Berjenjang (Asisten Kebun -> Kepala Kebun), Tolak & Revisi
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
      return NextResponse.json({ status: 'error', message: 'ID data cuaca & tanah tidak valid.' }, { status: 400 });
    }
    if (!VALID_VERIFICATION_STATUSES.includes(nextStatus)) {
      return NextResponse.json({ status: 'error', message: 'Status verifikasi tidak valid.' }, { status: 400 });
    }

    const existingRes = await query<{
      id: number;
      kebun_id: number;
      afdeling_id: number | null;
      blok_id: number | null;
      pengguna_id: number | null;
      curah_hujan_mm: number;
      status_hara: StatusHaraTanah;
      ndvi_rata_rata: number;
      kelembaban_tanah: number;
      ph_tanah: number | null;
      suhu_rata_c: number | null;
      catatan_lab: string | null;
      status_verifikasi: StatusVerifikasiLaporan;
    }>(
      `SELECT id, kebun_id, afdeling_id, blok_id, pengguna_id,
              curah_hujan_mm::float AS curah_hujan_mm, status_hara,
              ndvi_rata_rata::float AS ndvi_rata_rata, kelembaban_tanah::float AS kelembaban_tanah,
              ph_tanah::float AS ph_tanah, suhu_rata_c::float AS suhu_rata_c, catatan_lab,
              COALESCE(status_verifikasi, 'menunggu_asisten') AS status_verifikasi
       FROM public.data_makro_kebun WHERE id = $1;`,
      [id]
    );

    if (existingRes.rows.length === 0) {
      return NextResponse.json({ status: 'error', message: 'Data tidak ditemukan.' }, { status: 404 });
    }

    const existing = existingRes.rows[0];
    const userPeran = auth.user.peran;
    const isAdmin = userPeran === 'admin';
    const isAuthor = existing.pengguna_id !== null && Number(existing.pengguna_id) === Number(auth.user.id);

    if (nextStatus === 'menunggu_asisten') {
      if (existing.status_verifikasi !== 'ditolak') {
        return NextResponse.json(
          { status: 'error', message: 'Hanya data berstatus Ditolak yang dapat diajukan revisi ulang.' },
          { status: 400 }
        );
      }
      if (!isAdmin && !isAuthor && userPeran !== 'asisten') {
        return NextResponse.json({ status: 'error', message: 'Tidak diizinkan merevisi data petugas lain.' }, { status: 403 });
      }
      const revisedNote = typeof body.catatan_lab === 'string' && body.catatan_lab.trim() ? body.catatan_lab.trim() : null;
      const revRes = await query<DataMakroKebun>(
        `UPDATE public.data_makro_kebun
         SET status_verifikasi = 'menunggu_asisten',
             diverifikasi_oleh = NULL,
             disetujui_oleh = NULL,
             catatan_lab = COALESCE($1, catatan_lab),
             catatan_verifikasi = NULL
         WHERE id = $2
         RETURNING *;`,
        [revisedNote, id]
      );
      return NextResponse.json({
        status: 'success',
        message: 'Revisi data Cuaca & Tanah berhasil dikirim ulang ke antrean Asisten Kebun.',
        data: revRes.rows[0],
      });
    }

    if (!isAdmin && isAuthor) {
      return NextResponse.json(
        { status: 'error', message: 'Anda tidak dapat memverifikasi atau menyetujui input milik Anda sendiri.' },
        { status: 403 }
      );
    }

    if (nextStatus === 'diverifikasi_asisten') {
      if (!canVerifyAsisten(userPeran)) {
        return NextResponse.json(
          { status: 'error', message: 'Hanya Asisten Kebun atau Admin yang dapat memverifikasi tahap 1.' },
          { status: 403 }
        );
      }
    } else if (nextStatus === 'disetujui_kepala_kebun') {
      if (!canApproveKepalaKebun(userPeran)) {
        return NextResponse.json(
          { status: 'error', message: 'Hanya Kepala Kebun atau Admin yang dapat menyetujui final.' },
          { status: 403 }
        );
      }
      if (!isAdmin && existing.status_verifikasi !== 'diverifikasi_asisten') {
        return NextResponse.json(
          { status: 'error', message: 'Data harus diverifikasi Asisten Kebun terlebih dahulu.' },
          { status: 400 }
        );
      }
    } else if (nextStatus === 'ditolak') {
      if (!canVerifyAsisten(userPeran) && !canApproveKepalaKebun(userPeran)) {
        return NextResponse.json({ status: 'error', message: 'Akses ditolak.' }, { status: 403 });
      }
      if (!catatanVerifikasi) {
        return NextResponse.json({ status: 'error', message: 'Alasan penolakan wajib diisi.' }, { status: 400 });
      }
    }

    const isVerifAsisten = nextStatus === 'diverifikasi_asisten';
    const isApproveKepala = nextStatus === 'disetujui_kepala_kebun';

    const updRes = await query<DataMakroKebun>(
      `UPDATE public.data_makro_kebun
       SET status_verifikasi = $1,
           diverifikasi_oleh = CASE WHEN $2 THEN $4 ELSE diverifikasi_oleh END,
           disetujui_oleh = CASE WHEN $3 THEN $4 ELSE disetujui_oleh END,
           catatan_verifikasi = COALESCE($5, catatan_verifikasi)
       WHERE id = $6
       RETURNING *;`,
      [nextStatus, isVerifAsisten, isApproveKepala, auth.user.id, catatanVerifikasi, id]
    );

    if (isVerifAsisten || isApproveKepala) {
      await syncMacroToSpatialFeatures({
        kebunId: Number(existing.kebun_id),
        afdelingId: existing.afdeling_id ? Number(existing.afdeling_id) : null,
        blokId: existing.blok_id ? Number(existing.blok_id) : null,
        curahHujanMm: Number(existing.curah_hujan_mm),
        statusHara: existing.status_hara,
        ndviRataRata: Number(existing.ndvi_rata_rata),
        kelembabanTanah: Number(existing.kelembaban_tanah),
        phTanah: existing.ph_tanah !== null ? Number(existing.ph_tanah) : null,
        suhuRataC: existing.suhu_rata_c !== null ? Number(existing.suhu_rata_c) : null,
        catatanLab: existing.catatan_lab,
      });
    }

    await catatAktivitas(
      auth.user.id,
      'verifikasi_cuaca_tanah',
      `Mengubah status verifikasi data cuaca & tanah #${id} menjadi ${nextStatus}.`
    );

    return NextResponse.json({
      status: 'success',
      message: `Status data Cuaca & Tanah diperbarui menjadi "${nextStatus.replace(/_/g, ' ').toUpperCase()}".`,
      data: updRes.rows[0],
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: 'error',
        message: 'Gagal memperbarui verifikasi data cuaca & tanah.',
        detail: safeErrorDetail(err),
      },
      { status: 500 }
    );
  }
}
