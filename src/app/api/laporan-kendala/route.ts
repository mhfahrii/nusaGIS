import { NextResponse, type NextRequest } from 'next/server';
import { query } from '@/lib/db';
import { catatAktivitas, requireUser, safeErrorDetail } from '@/lib/auth/guard';
import { canApproveKepalaKebun, canVerifyAsisten } from '@/types/auth';
import type { LaporanKendalaLapangan, StatusVerifikasiLaporan } from '@/types/perkebunan';
import { getTodayWib } from '@/lib/dateWib';

const VALID_STATUSES: StatusVerifikasiLaporan[] = [
  'menunggu_asisten',
  'diverifikasi_asisten',
  'disetujui_kepala_kebun',
  'ditolak',
  'selesai',
];

// GET /api/laporan-kendala - Mengambil daftar laporan kendala lapangan (fleksibel: jalan, hama, drainase, irigasi, batas, dll)
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const kebunIdParam = searchParams.get('kebun_id');
    const afdelingIdParam = searchParams.get('afdeling_id');
    const statusParam = searchParams.get('status');

    const conditions: string[] = [];
    const params: unknown[] = [];

    const assignedAfdId = auth.user.peran !== 'admin' && auth.user.afdeling_id ? Number(auth.user.afdeling_id) : null;

    if (assignedAfdId) {
      params.push(assignedAfdId);
      conditions.push(`l.afdeling_id = $${params.length}`);
    } else if (afdelingIdParam) {
      params.push(Number(afdelingIdParam));
      conditions.push(`l.afdeling_id = $${params.length}`);
    }
    if (kebunIdParam) {
      params.push(Number(kebunIdParam));
      conditions.push(`l.kebun_id = $${params.length}`);
    }
    if (statusParam && statusParam !== 'all') {
      params.push(statusParam);
      conditions.push(`l.status_verifikasi = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const sql = `
      SELECT
        l.id,
        l.kebun_id,
        l.afdeling_id,
        l.blok_id,
        l.fitur_id,
        l.pelapor_id,
        l.judul_kendala,
        l.kategori_kendala,
        l.tingkat_urgensi,
        l.deskripsi,
        l.koordinat_geojson,
        l.luas_area_ha::float AS luas_area_ha,
        l.status_verifikasi,
        l.diverifikasi_oleh,
        l.disetujui_oleh,
        l.catatan_tindak_lanjut,
        l.dibuat_pada,
        u.nama AS nama_pelapor,
        uv.nama AS nama_verifikator,
        ua.nama AS nama_approver,
        k.nama_kebun,
        a.nama_afdeling,
        b.nama_blok
      FROM public.laporan_kendala_lapangan l
      LEFT JOIN public.pengguna u ON l.pelapor_id = u.id
      LEFT JOIN public.pengguna uv ON l.diverifikasi_oleh = uv.id
      LEFT JOIN public.pengguna ua ON l.disetujui_oleh = ua.id
      LEFT JOIN public.kebun k ON l.kebun_id = k.id
      LEFT JOIN public.afdeling a ON l.afdeling_id = a.id
      LEFT JOIN public.blok b ON l.blok_id = b.id
      ${whereClause}
      ORDER BY
        CASE l.tingkat_urgensi WHEN 'darurat' THEN 0 WHEN 'sedang' THEN 1 ELSE 2 END,
        l.id DESC
      LIMIT 150;
    `;

    const res = await query<LaporanKendalaLapangan>(sql, params);

    return NextResponse.json({
      status: 'success',
      total: res.rows.length,
      data: res.rows,
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: 'error',
        message: 'Gagal memuat daftar laporan kendala lapangan.',
        detail: safeErrorDetail(err),
      },
      { status: 500 }
    );
  }
}

// POST /api/laporan-kendala - Mandor / Karyawan mengirim laporan kendala (dari Dashboard atau dari Digitasi Kontrol Peta)
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.response) return auth.response;

  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ status: 'error', message: 'Payload JSON tidak valid.' }, { status: 400 });
    }

    const judul = typeof body.judul_kendala === 'string' ? body.judul_kendala.trim() : '';
    const kategori = typeof body.kategori_kendala === 'string' && body.kategori_kendala ? body.kategori_kendala : 'lainnya';
    const urgensi =
      body.tingkat_urgensi === 'darurat' || body.tingkat_urgensi === 'rendah'
        ? body.tingkat_urgensi
        : 'sedang';
    const deskripsi = typeof body.deskripsi === 'string' && body.deskripsi.trim() ? body.deskripsi.trim() : null;

    if (!judul || judul.length < 3) {
      return NextResponse.json(
        { status: 'error', message: 'Judul / Nama Kendala Lapangan wajib diisi (minimal 3 karakter).' },
        { status: 400 }
      );
    }

    let kebunId = body.kebun_id ? Number(body.kebun_id) : (auth.user.kebun_id ? Number(auth.user.kebun_id) : null);
    let afdelingId = body.afdeling_id ? Number(body.afdeling_id) : (auth.user.afdeling_id ? Number(auth.user.afdeling_id) : null);
    const blokId = body.blok_id ? Number(body.blok_id) : null;
    const fiturId = body.fitur_id ? Number(body.fitur_id) : null;
    const luasAreaHa = body.luas_area_ha ? Number(body.luas_area_ha) : null;

    if (blokId && (!kebunId || !afdelingId)) {
      const bRes = await query<{ kebun_id: number; afdeling_id: number | null }>(
        'SELECT kebun_id, afdeling_id FROM public.blok WHERE id = $1;',
        [blokId]
      );
      if (bRes.rows.length > 0) {
        kebunId = kebunId || Number(bRes.rows[0].kebun_id);
        afdelingId = afdelingId || (bRes.rows[0].afdeling_id ? Number(bRes.rows[0].afdeling_id) : null);
      }
    }

    // Jika dikirim dari Digitasi Kontrol Peta (memiliki coordinates array >= 3 titik)
    let koordinatGeojson: unknown = body.koordinat_geojson || null;
    const rawCoords: [number, number][] = Array.isArray(body.coordinates) ? body.coordinates : [];

    let digitasiId: number | null = null;
    if (rawCoords.length >= 3) {
      const ring = [...rawCoords];
      const first = ring[0];
      const last = ring[ring.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        ring.push([first[0], first[1]]);
      }
      const geojsonObj = {
        type: 'MultiPolygon',
        coordinates: [[ring]],
      };
      koordinatGeojson = geojsonObj;

      // Simpan poligon kendala ke tabel TERPISAH `fitur_digitasi` (tidak memerlukan layer_id SHP dan tidak mengubah `fitur_peta`)
      try {
        const atributKendala = {
          Name: `[KENDALA] ${judul}`,
          nama_blok: `[KENDALA] ${judul}`,
          kategori_kendala: kategori,
          tingkat_urgensi: urgensi,
          status_lahan: `KENDALA: ${kategori.replace(/_/g, ' ').toUpperCase()}`,
          aktivitas_terakhir: `Laporan Kendala (${urgensi.toUpperCase()}): ${judul}`,
          tanggal_aktivitas_terakhir: getTodayWib(),
          status_risiko_manual: urgensi === 'darurat' ? 'kritis' : 'rawan',
          pelapor: auth.user.nama,
          keterangan: deskripsi || '',
          Luas: luasAreaHa || 0,
          status_verifikasi: 'menunggu_asisten',
        };

        const featIns = await query<{ id: number }>(
          `INSERT INTO public.fitur_digitasi (
             kebun_id, afdeling_id, blok_id, nama_digitasi, kode_digitasi,
             kategori, status_lahan, luas_ha, keterangan, geom, atribut, dibuat_oleh_user_id
           )
           VALUES (
             $1, $2, $3, $4, $5,
             'kendala', $6, $7, $8,
             ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($9), 4326)),
             $10::jsonb, $11
           )
           RETURNING id;`,
          [
            kebunId,
            afdelingId,
            blokId,
            judul,
            `KDL-${Date.now().toString().slice(-6)}`,
            `KENDALA: ${kategori.replace(/_/g, ' ').toUpperCase()}`,
            luasAreaHa || null,
            deskripsi || null,
            JSON.stringify(geojsonObj),
            JSON.stringify(atributKendala),
            auth.user.id,
          ]
        );
        if (featIns.rows.length > 0) {
          digitasiId = Number(featIns.rows[0].id);
        }
      } catch (geomErr) {
        console.warn('Notice creating spatial feature for kendala:', geomErr);
      }
    }

    const insRes = await query<LaporanKendalaLapangan>(
      `INSERT INTO public.laporan_kendala_lapangan (
         kebun_id, afdeling_id, blok_id, fitur_id, digitasi_id, pelapor_id,
         judul_kendala, kategori_kendala, tingkat_urgensi, deskripsi,
         koordinat_geojson, luas_area_ha, status_verifikasi
       )
       VALUES ($1, $2, $3, NULL, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, 'menunggu_asisten')
       RETURNING *;`,
      [
        kebunId,
        afdelingId,
        blokId,
        digitasiId,
        auth.user.id,
        judul,
        kategori,
        urgensi,
        deskripsi,
        koordinatGeojson ? JSON.stringify(koordinatGeojson) : null,
        luasAreaHa,
      ]
    );

    // Jika laporan terkait blok tertentu, update atribut kendala_aktif pada blok SHP tanpa mengubah geometrinya
    if (blokId) {
      const riskLevel = urgensi === 'darurat' ? 'kritis' : 'rawan';
      try {
        await query(
          `UPDATE public.fitur_peta
           SET atribut = atribut || jsonb_build_object(
             'status_risiko_manual', $1::text,
             'kendala_aktif', $2::text
           )
           WHERE atribut->>'blok_id' ~ '^[0-9]+$' AND (atribut->>'blok_id')::int = $3;`,
          [riskLevel, `${judul} (${urgensi.toUpperCase()})`, blokId]
        );
      } catch (updErr) {
        console.warn('Notice updating parent blok kendala metadata:', updErr);
      }
    }

    await catatAktivitas(
      auth.user.id,
      'lapor_kendala_lapangan',
      `Melaporkan kendala lapangan "${judul}" [Kategori: ${kategori}, Urgensi: ${urgensi.toUpperCase()}].`
    );

    return NextResponse.json(
      {
        status: 'success',
        message: `Laporan kendala "${judul}" berhasil dikirim ke Asisten Kebun & Kepala Kebun.`,
        data: insRes.rows[0],
        fitur_id: fiturId,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        status: 'error',
        message: 'Gagal mengirim laporan kendala lapangan.',
        detail: safeErrorDetail(err),
      },
      { status: 500 }
    );
  }
}

// PATCH /api/laporan-kendala - Konfirmasi Asisten Kebun -> Persetujuan Kepala Kebun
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
    const catatanTindakLanjut =
      typeof body.catatan_tindak_lanjut === 'string' ? body.catatan_tindak_lanjut.trim() : null;

    if (!Number.isSafeInteger(id) || id <= 0) {
      return NextResponse.json({ status: 'error', message: 'ID laporan tidak valid.' }, { status: 400 });
    }
    if (!VALID_STATUSES.includes(nextStatus)) {
      return NextResponse.json({ status: 'error', message: 'Status verifikasi tidak valid.' }, { status: 400 });
    }

    const existingRes = await query<{
      id: number;
      pelapor_id: number | null;
      status_verifikasi: StatusVerifikasiLaporan;
    }>(
      'SELECT id, pelapor_id, COALESCE(status_verifikasi, \'menunggu_asisten\') AS status_verifikasi FROM public.laporan_kendala_lapangan WHERE id = $1;',
      [id]
    );
    if (existingRes.rows.length === 0) {
      return NextResponse.json({ status: 'error', message: 'Laporan kendala tidak ditemukan.' }, { status: 404 });
    }

    const existing = existingRes.rows[0];
    const userPeran = auth.user.peran;
    const isAdmin = userPeran === 'admin';
    const isAuthor = existing.pelapor_id !== null && Number(existing.pelapor_id) === Number(auth.user.id);

    // 1. Alur Revisi / Kirim Ulang (hanya jika status sebelumnya DITOLAK)
    if (nextStatus === 'menunggu_asisten') {
      if (existing.status_verifikasi !== 'ditolak') {
        return NextResponse.json(
          { status: 'error', message: 'Hanya laporan berstatus Ditolak yang dapat diajukan revisi ulang.' },
          { status: 400 }
        );
      }
      if (!isAdmin && !isAuthor && userPeran !== 'asisten') {
        return NextResponse.json(
          { status: 'error', message: 'Anda tidak memiliki izin untuk merevisi laporan milik petugas lain.' },
          { status: 403 }
        );
      }

      const revisedDeskripsi =
        typeof body.deskripsi === 'string' && body.deskripsi.trim() ? body.deskripsi.trim() : null;
      const revRes = await query<LaporanKendalaLapangan>(
        `UPDATE public.laporan_kendala_lapangan
         SET status_verifikasi = 'menunggu_asisten',
             diverifikasi_oleh = NULL,
             disetujui_oleh = NULL,
             deskripsi = COALESCE($1, deskripsi),
             catatan_tindak_lanjut = NULL
         WHERE id = $2
         RETURNING *;`,
        [revisedDeskripsi, id]
      );

      await catatAktivitas(
        auth.user.id,
        'revisi_laporan_kendala',
        `Mengajukan revisi ulang laporan kendala #${id} ("${revRes.rows[0].judul_kendala}").`
      );

      return NextResponse.json({
        status: 'success',
        message: 'Revisi laporan kendala berhasil dikirim ulang ke antrean Asisten Kebun.',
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

    // 3. Validasi Peran & Hierarki Berjenjang Ketat (Asisten -> Kepala Kebun -> Selesai)
    if (nextStatus === 'diverifikasi_asisten') {
      if (!canVerifyAsisten(userPeran)) {
        return NextResponse.json(
          { status: 'error', message: 'Akses ditolak: Hanya Asisten Kebun atau Admin yang dapat mengonfirmasi tahap 1.' },
          { status: 403 }
        );
      }
      if (!isAdmin && existing.status_verifikasi !== 'menunggu_asisten') {
        return NextResponse.json(
          { status: 'error', message: 'Hanya laporan berstatus Menunggu Asisten yang dapat dikonfirmasi.' },
          { status: 400 }
        );
      }
    } else if (nextStatus === 'disetujui_kepala_kebun') {
      if (!canApproveKepalaKebun(userPeran)) {
        return NextResponse.json(
          { status: 'error', message: 'Akses ditolak: Hanya Kepala Kebun atau Admin yang dapat menyetujui (Approve) laporan kendala.' },
          { status: 403 }
        );
      }
      if (!isAdmin && existing.status_verifikasi !== 'diverifikasi_asisten') {
        return NextResponse.json(
          { status: 'error', message: 'Alur berjenjang: Laporan kendala harus dikonfirmasi Asisten Kebun terlebih dahulu sebelum di-Approve Kepala Kebun.' },
          { status: 400 }
        );
      }
    } else if (nextStatus === 'selesai') {
      if (!canApproveKepalaKebun(userPeran)) {
        return NextResponse.json(
          { status: 'error', message: 'Akses ditolak: Hanya Kepala Kebun atau Admin yang dapat menandai kendala selesai.' },
          { status: 403 }
        );
      }
      if (!isAdmin && existing.status_verifikasi !== 'disetujui_kepala_kebun') {
        return NextResponse.json(
          { status: 'error', message: 'Laporan harus disetujui Kepala Kebun terlebih dahulu sebelum ditandai selesai.' },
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
            { status: 'error', message: 'Asisten Kebun hanya dapat menolak laporan yang berstatus Menunggu Asisten.' },
            { status: 400 }
          );
        }
        if (userPeran === 'kepala_kebun' && existing.status_verifikasi !== 'diverifikasi_asisten') {
          return NextResponse.json(
            { status: 'error', message: 'Kepala Kebun hanya dapat menolak laporan yang sudah dikonfirmasi Asisten Kebun.' },
            { status: 400 }
          );
        }
      }
      if (!catatanTindakLanjut) {
        return NextResponse.json(
          { status: 'error', message: 'Alasan penolakan wajib diisi agar mandor/asisten dapat melakukan revisi.' },
          { status: 400 }
        );
      }
    }

    const isVerifAsisten = nextStatus === 'diverifikasi_asisten';
    const isApproveKepala = nextStatus === 'disetujui_kepala_kebun' || nextStatus === 'selesai';

    const updRes = await query<LaporanKendalaLapangan>(
      `UPDATE public.laporan_kendala_lapangan
       SET status_verifikasi = $1,
           diverifikasi_oleh = CASE WHEN $2 THEN $4 ELSE diverifikasi_oleh END,
           disetujui_oleh = CASE WHEN $3 THEN $4 ELSE disetujui_oleh END,
           catatan_tindak_lanjut = COALESCE($5, catatan_tindak_lanjut)
       WHERE id = $6
       RETURNING *;`,
      [nextStatus, isVerifAsisten, isApproveKepala, auth.user.id, catatanTindakLanjut, id]
    );

    await catatAktivitas(
      auth.user.id,
      'verifikasi_laporan_kendala',
      `Memperbarui status laporan kendala #${id} ("${updRes.rows[0].judul_kendala}") menjadi ${nextStatus}.`
    );

    return NextResponse.json({
      status: 'success',
      message: `Status laporan kendala diperbarui menjadi "${nextStatus.replace(/_/g, ' ').toUpperCase()}".`,
      data: updRes.rows[0],
    });
  } catch (err) {
    return NextResponse.json(
      {
        status: 'error',
        message: 'Gagal memperbarui status laporan kendala.',
        detail: safeErrorDetail(err),
      },
      { status: 500 }
    );
  }
}
