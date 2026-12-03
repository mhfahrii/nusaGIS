import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireUser, catatAktivitas } from '@/lib/auth/guard';

/**
 * GET /api/gis/digitasi
 * Mengambil seluruh poligon hasil Digitasi Baru dari tabel TERPISAH `fitur_digitasi`
 * (tidak tercampur dengan tabel SHP resmi `fitur_peta`).
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const kebunIdRaw = searchParams.get('kebun_id');
    const params: unknown[] = [];
    const where: string[] = ['d.is_deleted = FALSE'];

    if (kebunIdRaw && /^\d+$/.test(kebunIdRaw)) {
      params.push(Number(kebunIdRaw));
      where.push(`d.kebun_id = $${params.length}`);
    }

    const res = await query<{
      id: string;
      kebun_id: string | null;
      afdeling_id: string | null;
      blok_id: string | null;
      nama_digitasi: string;
      kode_digitasi: string | null;
      kategori: string;
      komoditas: string | null;
      status_lahan: string | null;
      luas_ha: string | null;
      keterangan: string | null;
      atribut: Record<string, unknown>;
      dibuat_pada: string;
      nama_kebun: string | null;
      nama_afdeling: string | null;
      dibuat_oleh: string | null;
      geojson: string;
    }>(
      `SELECT d.id, d.kebun_id, d.afdeling_id, d.blok_id, d.nama_digitasi, d.kode_digitasi,
              d.kategori, d.komoditas, d.status_lahan,
              COALESCE(d.luas_ha, ROUND((ST_Area(d.geom::geography) / 10000.0)::numeric, 4)) AS luas_ha,
              d.keterangan, d.atribut, d.dibuat_pada,
              k.nama_kebun, a.nama_afdeling, p.nama AS dibuat_oleh,
              ST_AsGeoJSON(d.geom) AS geojson
       FROM fitur_digitasi d
       LEFT JOIN kebun k ON k.id = d.kebun_id
       LEFT JOIN afdeling a ON a.id = d.afdeling_id
       LEFT JOIN pengguna p ON p.id = d.dibuat_oleh_user_id
       WHERE ${where.join(' AND ')}
       ORDER BY d.dibuat_pada DESC;`,
      params
    );

    const features = res.rows.map((r) => ({
      type: 'Feature',
      id: Number(r.id),
      geometry: JSON.parse(r.geojson),
      properties: {
        ...r.atribut,
        id: Number(r.id),
        source_table: 'fitur_digitasi',
        nama_digitasi: r.nama_digitasi,
        kode_digitasi: r.kode_digitasi,
        kategori: r.kategori,
        komoditas: r.komoditas,
        status_lahan: r.status_lahan,
        luas_ha: r.luas_ha ? Number(r.luas_ha) : 0,
        keterangan: r.keterangan,
        kebun_id: r.kebun_id ? Number(r.kebun_id) : null,
        nama_kebun: r.nama_kebun,
        afdeling_id: r.afdeling_id ? Number(r.afdeling_id) : null,
        nama_afdeling: r.nama_afdeling,
        dibuat_oleh: r.dibuat_oleh,
        dibuat_pada: r.dibuat_pada,
      },
    }));

    return NextResponse.json({
      status: 'success',
      data: {
        type: 'FeatureCollection',
        features,
      },
      count: features.length,
    });
  } catch (err) {
    console.error('[GET /api/gis/digitasi]', err);
    return NextResponse.json(
      { status: 'error', message: 'Gagal memuat data digitasi baru.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/gis/digitasi
 * Menyimpan poligon digitasi baru ke tabel TERPISAH `fitur_digitasi` (bukan `fitur_peta` SHP).
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req, { permission: 'edit_data' });
  if (auth.response) return auth.response;

  try {
    const body = await req.json();
    const {
      coordinates,
      nama,
      kode,
      kebun_id,
      afdeling_id,
      blok_id,
      kategori = 'blok_baru',
      komoditas,
      status_lahan,
      luas_ha,
      keterangan,
    } = body;

    if (!nama || !String(nama).trim()) {
      return NextResponse.json(
        { status: 'error', message: 'Nama area digitasi wajib diisi.' },
        { status: 400 }
      );
    }

    if (!Array.isArray(coordinates) || coordinates.length < 3) {
      return NextResponse.json(
        { status: 'error', message: 'Geometri digitasi membutuhkan minimal 3 titik koordinat.' },
        { status: 400 }
      );
    }

    const ring = coordinates.map((c: [number, number]) => [Number(c[0]), Number(c[1])]);
    if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) {
      ring.push([ring[0][0], ring[0][1]]);
    }

    const geoJsonPolygon = JSON.stringify({
      type: 'Polygon',
      coordinates: [ring],
    });

    const parsedLuas = luas_ha !== undefined && luas_ha !== null && luas_ha !== '' ? Number(luas_ha) : null;
    const kodeFinal = kode && String(kode).trim() ? String(kode).trim() : `DIG-${Date.now().toString().slice(-6)}`;

    const ins = await query<{ id: string; luas_ha: string }>(
      `INSERT INTO fitur_digitasi (
         kebun_id, afdeling_id, blok_id, nama_digitasi, kode_digitasi,
         kategori, komoditas, status_lahan, luas_ha, keterangan,
         geom, atribut, dibuat_oleh_user_id
       )
       VALUES (
         $1, $2, $3, $4, $5,
         $6, $7, $8,
         COALESCE($9::numeric, ROUND((ST_Area(ST_SetSRID(ST_GeomFromGeoJSON($11), 4326)::geography) / 10000.0)::numeric, 4)),
         $10,
         ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($11), 4326)),
         $12::jsonb,
         $13
       )
       RETURNING id, luas_ha;`,
      [
        kebun_id ? Number(kebun_id) : null,
        afdeling_id ? Number(afdeling_id) : null,
        blok_id ? Number(blok_id) : null,
        String(nama).trim(),
        kodeFinal,
        String(kategori),
        komoditas ? String(komoditas).trim() : null,
        status_lahan ? String(status_lahan).trim() : 'Digitasi Lapangan',
        Number.isFinite(parsedLuas) ? parsedLuas : null,
        keterangan ? String(keterangan).trim() : null,
        geoJsonPolygon,
        JSON.stringify({
          nama_digitasi: String(nama).trim(),
          kode_digitasi: kodeFinal,
          kategori,
          sumber: 'Digitasi Baru (Tabel Terpisah)',
        }),
        auth.user.id,
      ]
    );

    await catatAktivitas(
      auth.user.id,
      'TAMBAH_DIGITASI_TERPISAH',
      `Digitasi baru "${String(nama).trim()}" (${kodeFinal}) seluas ${ins.rows[0].luas_ha} Ha pada tabel fitur_digitasi`
    );

    return NextResponse.json(
      {
        status: 'success',
        message: 'Digitasi baru berhasil disimpan ke tabel terpisah (fitur_digitasi) tanpa mengubah data SHP resmi.',
        data: {
          id: Number(ins.rows[0].id),
          kode_digitasi: kodeFinal,
          luas_ha: Number(ins.rows[0].luas_ha),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[POST /api/gis/digitasi]', err);
    return NextResponse.json(
      { status: 'error', message: 'Gagal menyimpan poligon digitasi baru.' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/gis/digitasi?id=...
 */
export async function DELETE(req: NextRequest) {
  const auth = await requireUser(req, { permission: 'edit_data' });
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const id = Number(searchParams.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ status: 'error', message: 'ID digitasi tidak valid.' }, { status: 400 });
    }

    const res = await query(
      `UPDATE fitur_digitasi SET is_deleted = TRUE, diubah_pada = NOW() WHERE id = $1 AND is_deleted = FALSE RETURNING id;`,
      [id]
    );
    if (res.rowCount === 0) {
      return NextResponse.json({ status: 'error', message: 'Data digitasi tidak ditemukan.' }, { status: 404 });
    }

    return NextResponse.json({ status: 'success', message: 'Data digitasi berhasil dihapus.' });
  } catch (err) {
    console.error('[DELETE /api/gis/digitasi]', err);
    return NextResponse.json({ status: 'error', message: 'Gagal menghapus data digitasi.' }, { status: 500 });
  }
}
