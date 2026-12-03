import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireUser, catatAktivitas } from '@/lib/auth/guard';
import { isKepalaKebunOrAdmin } from '@/types/auth';

/**
 * GET /api/diagnosa/blok?fitur_id=...&kategori=...
 * Mengambil riwayat diagnosa blok (Produktivitas & Kesehatan) dari database.
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const fiturId = searchParams.get('fitur_id');
    const kategori = searchParams.get('kategori');

    const params: unknown[] = [];
    const where: string[] = [];

    if (fiturId && /^\d+$/.test(fiturId)) {
      params.push(Number(fiturId));
      where.push(`d.fitur_id = $${params.length}`);
    }
    if (kategori === 'produktivitas' || kategori === 'kesehatan') {
      params.push(kategori);
      where.push(`d.kategori = $${params.length}`);
    }

    const res = await query(
      `SELECT d.*, m.kode_diagnosa, m.judul_masalah
       FROM diagnosa_blok d
       LEFT JOIN master_diagnosa_rekomendasi m ON m.id = d.master_diagnosa_id
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY d.dibuat_pada DESC
       LIMIT 50;`,
      params
    );

    return NextResponse.json({ status: 'success', data: res.rows });
  } catch (err) {
    console.error('[GET /api/diagnosa/blok]', err);
    return NextResponse.json(
      { status: 'error', message: 'Gagal memuat riwayat diagnosa blok.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/diagnosa/blok
 * Khusus Admin & Kepala Kebun: menambahkan diagnosa Produktivitas atau Kesehatan untuk suatu blok.
 * Opsional: jika save_to_master=true, otomatis tersimpan juga ke `master_diagnosa_rekomendasi`.
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.response) return auth.response;

  if (!isKepalaKebunOrAdmin(auth.user.peran)) {
    return NextResponse.json(
      { status: 'error', message: 'Hanya Admin dan Kepala Kebun yang dapat menambahkan diagnosa blok.' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const {
      fitur_id,
      layer_id,
      kebun_id,
      blok_id,
      kategori,
      status_risiko,
      master_diagnosa_id,
      judul_masalah,
      indikasi_masalah,
      rekomendasi,
      action_pemulihan,
      save_to_master = false,
      komoditas = 'Semua',
    } = body;

    if (!fitur_id || isNaN(Number(fitur_id))) {
      return NextResponse.json({ status: 'error', message: 'fitur_id wajib diisi.' }, { status: 400 });
    }
    if (kategori !== 'produktivitas' && kategori !== 'kesehatan') {
      return NextResponse.json(
        { status: 'error', message: 'Kategori harus "produktivitas" atau "kesehatan".' },
        { status: 400 }
      );
    }
    if (!['normal', 'high', 'critical'].includes(status_risiko)) {
      return NextResponse.json(
        { status: 'error', message: 'Status risiko harus Aman (normal), Rawan (high), atau Kritis (critical).' },
        { status: 400 }
      );
    }
    if (!indikasi_masalah?.trim() || !rekomendasi?.trim() || !action_pemulihan?.trim()) {
      return NextResponse.json(
        { status: 'error', message: 'Indikasi masalah, rekomendasi, dan action/pemulihan wajib diisi.' },
        { status: 400 }
      );
    }

    let finalMasterId = master_diagnosa_id ? Number(master_diagnosa_id) : null;

    // Jika diminta simpan ke Master Data agar bisa dipakai kembali di blok lain
    if (save_to_master && !finalMasterId) {
      const prefix = kategori === 'produktivitas' ? 'PROD' : 'KES';
      const kode = `${prefix}-${Date.now().toString().slice(-4)}`;
      const mRes = await query<{ id: string }>(
        `INSERT INTO master_diagnosa_rekomendasi (
           kategori, kode_diagnosa, judul_masalah, indikasi_masalah,
           rekomendasi_prioritas, tindakan_action_pemulihan, komoditas, dibuat_oleh_user_id
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id;`,
        [
          kategori,
          kode,
          String(judul_masalah || indikasi_masalah).trim().slice(0, 180),
          String(indikasi_masalah).trim(),
          String(rekomendasi).trim(),
          String(action_pemulihan).trim(),
          String(komoditas || 'Semua').trim(),
          auth.user.id,
        ]
      );
      finalMasterId = Number(mRes.rows[0].id);
    }

    const sumberLabel =
      auth.user.peran === 'admin'
        ? `Input Admin (${auth.user.nama})`
        : `Input Kepala Kebun (${auth.user.nama})`;

    const ins = await query(
      `INSERT INTO diagnosa_blok (
         fitur_id, layer_id, kebun_id, blok_id, kategori, status_risiko,
         sumber_diagnosa, master_diagnosa_id, indikasi_masalah, rekomendasi,
         action_pemulihan, dibuat_oleh_user_id, dibuat_oleh_nama
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *;`,
      [
        Number(fitur_id),
        layer_id ? Number(layer_id) : null,
        kebun_id ? Number(kebun_id) : null,
        blok_id ? Number(blok_id) : null,
        kategori,
        status_risiko,
        sumberLabel,
        finalMasterId,
        String(indikasi_masalah).trim(),
        String(rekomendasi).trim(),
        String(action_pemulihan).trim(),
        auth.user.id,
        auth.user.nama,
      ]
    );

    await catatAktivitas(
      auth.user.id,
      'TAMBAH_DIAGNOSA_BLOK',
      `Diagnosa ${kategori} (${status_risiko}) pada fitur #${fitur_id}`
    );

    return NextResponse.json(
      {
        status: 'success',
        message: 'Diagnosa blok berhasil disimpan.',
        data: ins.rows[0],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[POST /api/diagnosa/blok]', err);
    return NextResponse.json(
      { status: 'error', message: 'Gagal menyimpan diagnosa blok.' },
      { status: 500 }
    );
  }
}
