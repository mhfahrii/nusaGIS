import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { requireUser, catatAktivitas } from '@/lib/auth/guard';
import { isKepalaKebunOrAdmin } from '@/types/auth';

/**
 * GET /api/diagnosa/master?kategori=produktivitas|kesehatan
 * Mengambil Master Data Diagnosa, Rekomendasi Prioritas, dan Action/Pemulihan.
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const kategori = searchParams.get('kategori');
    const params: unknown[] = [];
    const where: string[] = [];

    if (kategori === 'produktivitas' || kategori === 'kesehatan') {
      params.push(kategori);
      where.push(`kategori = $${params.length}`);
    }

    const res = await query(
      `SELECT id, kategori, kode_diagnosa, judul_masalah, indikasi_masalah,
              rekomendasi_prioritas, tindakan_action_pemulihan, komoditas, dibuat_pada
       FROM master_diagnosa_rekomendasi
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY kategori ASC, kode_diagnosa ASC;`,
      params
    );

    return NextResponse.json({ status: 'success', data: res.rows });
  } catch (err) {
    console.error('[GET /api/diagnosa/master]', err);
    return NextResponse.json(
      { status: 'error', message: 'Gagal memuat master data diagnosa.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/diagnosa/master
 * Khusus Admin & Kepala Kebun: menambahkan template baru ke Master Data Diagnosa & Action/Pemulihan.
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if (auth.response) return auth.response;

  if (!isKepalaKebunOrAdmin(auth.user.peran)) {
    return NextResponse.json(
      { status: 'error', message: 'Hanya Admin dan Kepala Kebun yang dapat menambah Master Data Diagnosa.' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const {
      kategori,
      kode_diagnosa,
      judul_masalah,
      indikasi_masalah,
      rekomendasi_prioritas,
      tindakan_action_pemulihan,
      komoditas = 'Semua',
    } = body;

    if (kategori !== 'produktivitas' && kategori !== 'kesehatan') {
      return NextResponse.json(
        { status: 'error', message: 'Kategori harus "produktivitas" atau "kesehatan".' },
        { status: 400 }
      );
    }
    if (!judul_masalah?.trim() || !indikasi_masalah?.trim() || !rekomendasi_prioritas?.trim() || !tindakan_action_pemulihan?.trim()) {
      return NextResponse.json(
        { status: 'error', message: 'Judul, indikasi masalah, rekomendasi, dan tindakan wajib diisi.' },
        { status: 400 }
      );
    }

    const prefix = kategori === 'produktivitas' ? 'PROD' : 'KES';
    const kodeFinal =
      kode_diagnosa && String(kode_diagnosa).trim()
        ? String(kode_diagnosa).trim().toUpperCase()
        : `${prefix}-${Date.now().toString().slice(-4)}`;

    const ins = await query(
      `INSERT INTO master_diagnosa_rekomendasi (
         kategori, kode_diagnosa, judul_masalah, indikasi_masalah,
         rekomendasi_prioritas, tindakan_action_pemulihan, komoditas, dibuat_oleh_user_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *;`,
      [
        kategori,
        kodeFinal,
        String(judul_masalah).trim(),
        String(indikasi_masalah).trim(),
        String(rekomendasi_prioritas).trim(),
        String(tindakan_action_pemulihan).trim(),
        String(komoditas || 'Semua').trim(),
        auth.user.id,
      ]
    );

    await catatAktivitas(
      auth.user.id,
      'TAMBAH_MASTER_DIAGNOSA',
      `Template ${kategori} [${kodeFinal}]: ${judul_masalah}`
    );

    return NextResponse.json({ status: 'success', data: ins.rows[0] }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/diagnosa/master]', err);
    return NextResponse.json(
      { status: 'error', message: 'Gagal menyimpan master data diagnosa.' },
      { status: 500 }
    );
  }
}
