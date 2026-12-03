import type { CatatanAktivitasBlok, LaporanKendalaLapangan } from '@/types/perkebunan';
import type { RiskTier } from './rcaEngine';

export type CommodityKey = 'tebu' | 'sawit' | 'karet' | 'teh' | 'kina' | 'kopi' | 'kakao';

export interface PlantDiseaseEntry {
  id: string;
  komoditas: CommodityKey;
  komoditasLabel: string;
  lembaga: 'P3GI' | 'PPKS' | 'PPK' | 'PPTK' | 'PPKKI';
  nama: string;
  patogen: string;
  gejalaKunci: string;
  pencegahan: string[];
  penyembuhan: string[];
  keywords: string[];
}

export interface CommodityDiseaseGroup {
  key: CommodityKey;
  label: string;
  lembaga: 'P3GI' | 'PPKS' | 'PPK' | 'PPTK' | 'PPKKI';
  groupLabel: string;
}

export const COMMODITY_DISEASE_GROUPS: CommodityDiseaseGroup[] = [
  { key: 'tebu', label: 'Tebu', lembaga: 'P3GI', groupLabel: 'Tebu (P3GI)' },
  { key: 'sawit', label: 'Kelapa Sawit', lembaga: 'PPKS', groupLabel: 'Kelapa Sawit (PPKS)' },
  { key: 'karet', label: 'Karet', lembaga: 'PPK', groupLabel: 'Karet (PPK)' },
  { key: 'teh', label: 'Teh', lembaga: 'PPTK', groupLabel: 'Teh (PPTK)' },
  { key: 'kina', label: 'Kina', lembaga: 'PPTK', groupLabel: 'Kina (PPTK)' },
  { key: 'kopi', label: 'Kopi', lembaga: 'PPKKI', groupLabel: 'Kopi (PPKKI)' },
  { key: 'kakao', label: 'Kakao', lembaga: 'PPKKI', groupLabel: 'Kakao (PPKKI)' },
];

export const PLANT_DISEASE_CATALOG: PlantDiseaseEntry[] = [
  // ================= 1. TEBU (P3GI) =================
  {
    id: 'tebu-pokkah-boeng',
    komoditas: 'tebu',
    komoditasLabel: 'Tebu',
    lembaga: 'P3GI',
    nama: 'Pokkah Boeng',
    patogen: 'Jamur Fusarium spp.',
    gejalaKunci: 'Klorosis pada pangkal daun muda, daun mengeriting/terbelit, hingga pembusukan titik tumbuh pada serangan berat.',
    pencegahan: [
      'Gunakan varietas tebu tahan Pokkah Boeng dan bibit sehat bersertifikat.',
      'Perbaiki drainase guludan agar tidak tergenang saat musim hujan.',
      'Hindari pemupukan Nitrogen berlebih tanpa imbangan Kalium (K).',
    ],
    penyembuhan: [
      'Semprot fungisida sistemik berbahan aktif karbendazim atau tebukonazol pada pucuk terserang.',
      'Pangkas/eradikasi tunas yang titik tumbuhnya sudah membusuk dan bakar di luar blok.',
      'Lakukan penyemprotan ulang 10-14 hari bila kelembaban udara tetap tinggi.',
    ],
    keywords: ['pokkah', 'boeng', 'fusarium'],
  },
  {
    id: 'tebu-busuk-merah',
    komoditas: 'tebu',
    komoditasLabel: 'Tebu',
    lembaga: 'P3GI',
    nama: 'Busuk Merah (Red Rot)',
    patogen: 'Colletotrichum falcatum',
    gejalaKunci: 'Jaringan dalam batang berwarna merah tua dengan bercak putih melintang dan berbau asam/fermentasi.',
    pencegahan: [
      'Lakukan perlakuan air panas (Hot Water Treatment 50°C selama 2 jam) pada bibit bagal.',
      'Rotasi tanaman atau bongkar ratoon pada blok yang terinfeksi berat.',
      'Cegah pelukaan batang akibat hama penggerek batang.',
    ],
    penyembuhan: [
      'Cabut dan musnahkan rumpun tebu terinfeksi agar spora tidak menyebar lewat air irigasi.',
      'Aplikasi fungisida berbahan aktif azoksistrobin atau benomil pada area sekitar titik infeksi.',
      'Jangan gunakan batang dari blok terinfeksi sebagai sumber bibit.',
    ],
    keywords: ['busuk merah', 'red rot', 'falcatum'],
  },
  {
    id: 'tebu-luka-api',
    komoditas: 'tebu',
    komoditasLabel: 'Tebu',
    lembaga: 'P3GI',
    nama: 'Luka Api (Smut)',
    patogen: 'Sporisorium scitamineum',
    gejalaKunci: 'Muncul struktur seperti cambuk hitam (smut whip) dari pucuk batang dengan spora jelaga hitam.',
    pencegahan: [
      'Tanam varietas tebu tahan luka api dan hindari ratoon berulang di lahan endemis.',
      'Rendam bibit dalam larutan fungisida triadimefon sebelum tanam.',
      'Jaga sanitasi alat potong panen agar tidak menularkan spora antar blok.',
    ],
    penyembuhan: [
      'Bungkus cambuk spora dengan karung/plastik terlebih dahulu sebelum memotong agar spora tidak terbang.',
      'Bongkar seluruh rumpun terserang dan bakar hingga tuntas.',
      'Lakukan monitoring keliling setiap 2 minggu di blok sekitar untuk eradikasi dini.',
    ],
    keywords: ['luka api', 'smut', 'sporisorium', 'cambuk'],
  },
  {
    id: 'tebu-mosaik',
    komoditas: 'tebu',
    komoditasLabel: 'Tebu',
    lembaga: 'P3GI',
    nama: 'Mosaik Tebu (Sugarcane Mosaic)',
    patogen: 'Sugarcane mosaic virus (SCMV)',
    gejalaKunci: 'Pola belang hijau muda/kuning (mosaik) memanjang di helaian daun muda dan pertumbuhan kerdil.',
    pencegahan: [
      'Gunakan bibit kultur jaringan bebas virus dan varietas tahan SCMV.',
      'Kendalikan vektor kutu daun (aphid) dan gulma inang rumput-rumputan di sekitar blok.',
      'Sterilkan pisau/golok potong bibit dengan desinfektan sebelum berpindah rumpun.',
    ],
    penyembuhan: [
      'Tidak ada obat kimia untuk virus; segera lakukan roguing (pencabutan) tanaman bergejala.',
      'Semprot insektisida selektif bila populasi vektor kutu daun tinggi untuk memutus penularan.',
      'Sulam kembali dengan bibit sehat bebas virus.',
    ],
    keywords: ['mosaik', 'mosaic', 'scmv', 'virus'],
  },
  {
    id: 'tebu-karat-daun',
    komoditas: 'tebu',
    komoditasLabel: 'Tebu',
    lembaga: 'P3GI',
    nama: 'Karat Daun (Rust)',
    patogen: 'Puccinia melanocephala',
    gejalaKunci: 'Bintik kuning memanjang yang berubah menjadi pustula cokelat-oranye seperti karat pada permukaan bawah daun.',
    pencegahan: [
      'Pilih varietas tahan karat dan atur jarak tanam agar sirkulasi udara optimal.',
      'Berikan pemupukan berimbang (khususnya Kalium dan Silika) untuk memperkuat jaringan daun.',
      'Pantau intensif saat musim peralihan dengan embun pagi tebal.',
    ],
    penyembuhan: [
      'Semprot fungisida berbahan aktif propikonazol, tebukonazol, atau mankozeb.',
      'Lakukan penyemprotan merata pada permukaan bawah daun di pagi hari.',
      'Evaluasi tingkat keparahan 14 hari pasca-aplikasi.',
    ],
    keywords: ['karat daun', 'rust', 'puccinia'],
  },

  // ================= 2. KELAPA SAWIT (PPKS) =================
  {
    id: 'sawit-bsr-ganoderma',
    komoditas: 'sawit',
    komoditasLabel: 'Kelapa Sawit',
    lembaga: 'PPKS',
    nama: 'Busuk Pangkal Batang (Basal Stem Rot)',
    patogen: 'Ganoderma boninense',
    gejalaKunci: 'Daun tombak tidak membuka (lebih dari 3), pelepah bawah sengkleh/mengering, dan tubuh buah jamur (basidiokarp) di pangkal batang.',
    pencegahan: [
      'Lakukan sanitasi total tunggul sawit lama saat replanting (bongkar & cacah akar).',
      'Aplikasikan agens hayati Trichoderma spp. pada lubang tanam dan piringan secara berkala.',
      'Gunakan bahan tanam varietas moderat tahan Ganoderma dari PPKS.',
    ],
    penyembuhan: [
      'Lakukan pembedahan jaringan busuk (surgery) pada serangan awal lalu oles fungisida heksakonazol + penimbunan tanah (mounding).',
      'Buat parit isolasi (ukuran 60x60 cm) di sekeliling pohon sakit agar akar tidak bersentuhan dengan pohon sehat.',
      'Tumbang dan musnahkan pohon stadium lanjut agar tidak menjadi sumber inokulum.',
    ],
    keywords: ['ganoderma', 'bsr', 'busuk pangkal batang', 'basal stem'],
  },
  {
    id: 'sawit-busuk-pucuk',
    komoditas: 'sawit',
    komoditasLabel: 'Kelapa Sawit',
    lembaga: 'PPKS',
    nama: 'Busuk Pucuk (Bud Rot)',
    patogen: 'Kompleks patogen, termasuk Phytophthora palmivora',
    gejalaKunci: 'Daun tombak mengering/patah, jaringan titik tumbuh membusuk lunak dan berbau menyengat.',
    pencegahan: [
      'Perbaiki drainase blok terutama di lahan rendahan dan pasang surut.',
      'Kendalikan kumbang tanduk (Oryctes) yang melukai pucuk sebagai pintu masuk patogen.',
      'Jaga kecukupan unsur mikro Boron (B) dan Kalsium (Ca).',
    ],
    penyembuhan: [
      'Bersihkan jaringan pucuk yang membusuk hingga batas jaringan sehat.',
      'Kocor/semprot titik tumbuh dengan fungisida metalaksil atau fosetil-Al dicampur bakterisida.',
      'Tutup luka pucuk sementara bila curah hujan sangat tinggi.',
    ],
    keywords: ['busuk pucuk', 'bud rot', 'spear rot'],
  },
  {
    id: 'sawit-antraknosa',
    komoditas: 'sawit',
    komoditasLabel: 'Kelapa Sawit',
    lembaga: 'PPKS',
    nama: 'Antraknosa (Anthracnose)',
    patogen: 'Colletotrichum spp.',
    gejalaKunci: 'Bercak cokelat tua sampai hitam pada ujung/tepi daun dengan lingkaran kuning (halo) di pembibitan maupun TBM.',
    pencegahan: [
      'Atur jarak polibag/tanam dan intensitas penyiraman agar daun tidak terus-menerus basah.',
      'Hindari stres air dan pemupukan N berlebih di pembibitan/TBM.',
      'Pisahkan bibit yang menunjukkan gejala awal ke area karantina.',
    ],
    penyembuhan: [
      'Pangkas daun terinfeksi berat dan musnahkan di luar areal kebun.',
      'Semprot fungisida berbahan aktif klorotalonil, mankozeb, atau prokloraz dengan interval 7-10 hari.',
      'Berikan pupuk daun berimbang untuk mempercepat pemulihan tajuk.',
    ],
    keywords: ['antraknosa', 'anthracnose', 'colletotrichum'],
  },
  {
    id: 'sawit-bercak-daun',
    komoditas: 'sawit',
    komoditasLabel: 'Kelapa Sawit',
    lembaga: 'PPKS',
    nama: 'Bercak Daun (Leaf Spot)',
    patogen: 'Curvularia spp.',
    gejalaKunci: 'Bintik kuning tembus cahaya yang melebar menjadi bercak cokelat tua lonjong hingga daun mengering seperti terbakar.',
    pencegahan: [
      'Jaga kebersihan piringan dan gulma di sekitar tanaman TBM/pembibitan.',
      'Gunakan penyiraman pagi hari agar daun cepat kering oleh sinar matahari.',
      'Pastikan kecukupan pupuk NPK dan Mg.',
    ],
    penyembuhan: [
      'Potong dan bakar anak daun/pelepah yang bercaknya sudah menyatu.',
      'Semprot fungisida mankozeb, kaptafol, atau difenokonazol secara bergilir.',
      'Lakukan evaluasi gejala baru setiap minggu selama 1 bulan.',
    ],
    keywords: ['bercak daun', 'leaf spot', 'curvularia'],
  },
  {
    id: 'sawit-busuk-tandan',
    komoditas: 'sawit',
    komoditasLabel: 'Kelapa Sawit',
    lembaga: 'PPKS',
    nama: 'Busuk Tandan (Bunch Rot)',
    patogen: 'Marasmius palmivorus',
    gejalaKunci: 'Benang miselium jamur putih hingga merah muda menyelimuti permukaan tandan buah, menyebabkan buah busuk basah.',
    pencegahan: [
      'Lakukan kastrasi/sanitasi tandan busuk dan tunasan pelepah secara rutin agar tajuk tidak terlalu lembab.',
      'Bantu penyerbukan (Elaeidobius kamerunicus) agar tidak banyak buah partenokarpi/gugur.',
      'Jaga rotasi panen tepat waktu (7-10 hari) agar tidak ada buah lewat matang membusuk di pohon.',
    ],
    penyembuhan: [
      'Buang seluruh tandan buah yang sudah busuk ke luar blok atau kubur.',
      'Semprot tandan sehat di sekitarnya dengan fungisida difenokonazol atau heksakonazol.',
      'Tingkatkan sanitasi ketiak pelepah dari brondolan dan bunga jantan membusuk.',
    ],
    keywords: ['busuk tandan', 'bunch rot', 'marasmius'],
  },

  // ================= 3. KARET (PPK) =================
  {
    id: 'karet-jap',
    komoditas: 'karet',
    komoditasLabel: 'Karet',
    lembaga: 'PPK',
    nama: 'Jamur Akar Putih (JAP)',
    patogen: 'Rigidoporus microporus',
    gejalaKunci: 'Daun menguning/kusam dan rontok dini; pada leher akar terlihat benang rizomorf putih kekuningan menempel kuat.',
    pencegahan: [
      'Bersihkan tunggul dan sisa akar kayu saat pembukaan lahan/replanting.',
      'Taburkan belerang (150-200 g/pohon) dan kompos Trichoderma di sekitar piringan.',
      'Lakukan pemeriksaan leher akar secara rutin tiap 6 bulan pada TBM.',
    ],
    penyembuhan: [
      'Buka leher akar yang terinfeksi, kerok rizomorf putih, lalu oles fungisida tridemorf atau triadimefon.',
      'Kocor fungisida sistemik (heksakonazol/siprokonazol) pada radius 1 meter pangkal batang.',
      'Buat parit isolasi antar pohon sakit dan sehat serta eradikasi pohon mati.',
    ],
    keywords: ['jap', 'jamur akar putih', 'rigidoporus'],
  },
  {
    id: 'karet-corynespora',
    komoditas: 'karet',
    komoditasLabel: 'Karet',
    lembaga: 'PPK',
    nama: 'Gugur Daun Corynespora',
    patogen: 'Corynespora cassiicola',
    gejalaKunci: 'Bercak cokelat kehitaman mengikuti tulang daun menyerupai duri ikan (fishbone) lalu daun gugur massal.',
    pencegahan: [
      'Tanam klon karet toleran Corynespora (seperti IRR 112, IRR 118, PB 260 sesuai rekomendasi PPK).',
      'Berikan pupuk ekstra N dan K saat pembentukan daun muda pasca-gugur daun alami.',
      'Pantau intensitas gugur daun setiap pergantian musim.',
    ],
    penyembuhan: [
      'Lakukan fogging atau penyemprotan fungisida klorotalonil, mankozeb, atau azoksistrobin saat daun muda (flush) muncul.',
      'Kurangi sementara intensitas sadap pada blok terserang berat agar cadangan energi pulih.',
      'Tambahkan pemupukan susulan untuk mempercepat pemulihan tajuk.',
    ],
    keywords: ['corynespora', 'duri ikan', 'gugur daun corynespora'],
  },
  {
    id: 'karet-colletotrichum',
    komoditas: 'karet',
    komoditasLabel: 'Karet',
    lembaga: 'PPK',
    nama: 'Gugur Daun Colletotrichum',
    patogen: 'Colletotrichum gloeosporioides',
    gejalaKunci: 'Daun muda mengeriting, berlubang-lubang pada ujungnya, mengering hitam dan gugur sebelum dewasa.',
    pencegahan: [
      'Hindari penanaman klon rentan pada daerah bercurah hujan sangat tinggi.',
      'Percepat pematangan daun muda dengan pemupukan N-P-K tepat waktu sebelum musim hujan.',
      'Jaga sanitasi gulma tinggi agar kelembaban mikroklimat tidak berlebihan.',
    ],
    penyembuhan: [
      'Semprot/fogging fungisida propineb, klorotalonil, atau karbendazim saat stadia daun muda (copper-bronze).',
      'Ulangi aplikasi 7-10 hari selama periode hujan tinggi hingga daun menua.',
      'Lakukan pemupukan pemulihan pasca-serangan.',
    ],
    keywords: ['gugur daun colletotrichum', 'gloeosporioides'],
  },
  {
    id: 'karet-embun-tepung',
    komoditas: 'karet',
    komoditasLabel: 'Karet',
    lembaga: 'PPK',
    nama: 'Embun Tepung (Powdery Mildew)',
    patogen: 'Oidium heveae',
    gejalaKunci: 'Lapisan tepung putih keabuan pada daun muda menyebabkan daun melengkung, kerdil, dan rontok.',
    pencegahan: [
      'Pemupukan N ekstra menjelang gugur daun agar pembentukan daun baru serempak dan cepat tua.',
      'Pantau embun pagi dingin dan berkabut pada puncak musim gugur daun.',
      'Gunakan klon tahan Oidium di dataran tinggi/berkabut.',
    ],
    penyembuhan: [
      'Lakukan penghembusan (dusting) serbuk belerang (Sulfur) 6-8 kg/Ha pada pagi hari saat daun masih berembun.',
      'Alternatif: semprot fungisida triadimefon atau belerang basah (wettable sulfur).',
      'Ulangi aplikasi 7 hari sekali selama fase pembentukan daun muda.',
    ],
    keywords: ['embun tepung', 'oidium', 'powdery mildew'],
  },
  {
    id: 'karet-kas',
    komoditas: 'karet',
    komoditasLabel: 'Karet',
    lembaga: 'PPK',
    nama: 'Kering Alur Sadap (KAS)',
    patogen: 'Gangguan fisiologis, bukan infeksi patogen',
    gejalaKunci: 'Alur sadap tidak mengeluarkan lateks (kering sebagian atau seluruhnya), kulit menjadi cokelat pecah-pecah dan menebal.',
    pencegahan: [
      'Terapkan sistem sadap sesuai rekomendasi (hindari frekuensi sadap terlalu rapat dan dosis stimulan etefon berlebih).',
      'Berikan pemupukan Kalium (K) dan Magnesium (Mg) yang cukup.',
      'Hindari penyadapan saat pohon sedang gugur daun berat.',
    ],
    penyembuhan: [
      'Istirahatkan penyadapan pada pohon terserang selama 3-6 bulan dan hentikan total penggunaan stimulan.',
      'Kerok kulit mati/kering sampai batas jaringan sehat lalu oleskan obat pemulih kulit (antiseptik + ZPT).',
      'Pindahkan bidang sadap ke sisi panel sehat bila kondisi fisiologis sudah pulih.',
    ],
    keywords: ['kas', 'kering alur sadap', 'tapping panel dryness', 'fisiologis'],
  },

  // ================= 4. TEH (PPTK) =================
  {
    id: 'teh-cacar-daun',
    komoditas: 'teh',
    komoditasLabel: 'Teh',
    lembaga: 'PPTK',
    nama: 'Cacar Daun (Blister Blight)',
    patogen: 'Exobasidium vexans',
    gejalaKunci: 'Bintik tembus cahaya pada daun muda yang berkembang menjadi lepuh/cacar cekung di atas dan cembung berspora putih di bawah.',
    pencegahan: [
      'Atur naungan pohon pelindung agar sinar matahari menembus tajuk (kelembaban < 80%).',
      'Lakukan pusingan petik teratur (7-10 hari) agar pucuk terinfeksi segera terangkat sebelum berspora.',
      'Hindari pemangkasan berat tepat di puncak musim hujan berkabut.',
    ],
    penyembuhan: [
      'Semprot fungisida berbasis tembaga (Copper oxychloride) atau sistemik tridemorf/heksakonazol segera setelah petik.',
      'Kurangi kerapatan cabang pohon pelindung sementara di blok lembab.',
      'Ulangi penyemprotan tiap 7-10 hari hingga intensitas serangan turun di bawah 10%.',
    ],
    keywords: ['cacar daun', 'blister blight', 'exobasidium'],
  },
  {
    id: 'teh-hawar-kelabu',
    komoditas: 'teh',
    komoditasLabel: 'Teh',
    lembaga: 'PPTK',
    nama: 'Hawar Kelabu (Grey Blight)',
    patogen: 'Pestalotiopsis theae',
    gejalaKunci: 'Bercak konsentris berwarna kelabu keputihan di tengah dengan tepi cokelat tua dan titik hitam (aservulus) pada daun tua.',
    pencegahan: [
      'Hindari pelukaan daun akibat teknik petik kasar atau mesin petik yang tumpul.',
      'Jaga kecukupan hara Kalium dan bahan organik tanah agar daun lebih kuat.',
      'Bersihkan sisa pangkasan sakit dari lorong kebun.',
    ],
    penyembuhan: [
      'Semprot fungisida berbahan aktif karbendazim, mankozeb, atau tembaga oksiklorida.',
      'Lakukan pemangkasan sanitasi ringan pada ranting berdaun sakit berat.',
      'Lakukan pemupukan pemulihan NPK seimbang.',
    ],
    keywords: ['hawar kelabu', 'grey blight', 'pestalotiopsis'],
  },
  {
    id: 'teh-hawar-cokelat',
    komoditas: 'teh',
    komoditasLabel: 'Teh',
    lembaga: 'PPTK',
    nama: 'Hawar Cokelat (Brown Blight)',
    patogen: 'Colletotrichum camelliae',
    gejalaKunci: 'Bercak cokelat tua tidak beraturan mulai dari tepi/ujung daun yang meluas hingga daun mengering dan gugur.',
    pencegahan: [
      'Cegah sengatan matahari langsung (sun-scorch) dengan pohon pelindung proporsional.',
      'Hindari stres kekeringan dan jaga mulsa organik di permukaan tanah.',
      'Lakukan sanitasi daun gugur terinfeksi.',
    ],
    penyembuhan: [
      'Semprot fungisida mankozeb, klorotalonil, atau azoksistrobin dengan interval 10-14 hari.',
      'Pangkas bagian ranting mati dan perbaiki pH serta drainase tanah.',
      'Aplikasikan pupuk daun untuk merangsang tunas baru yang sehat.',
    ],
    keywords: ['hawar cokelat', 'brown blight', 'camelliae'],
  },
  {
    id: 'teh-karat-merah',
    komoditas: 'teh',
    komoditasLabel: 'Teh',
    lembaga: 'PPTK',
    nama: 'Karat Merah (Red Rust)',
    patogen: 'Cephaleuros virescens',
    gejalaKunci: 'Bercak beludru oranye-kemerahan pada permukaan atas daun tua dan kulit cabang, menandakan vigor perdu melemah.',
    pencegahan: [
      'Perbaiki drainase, pH tanah (optimal 4.5-5.5), dan pemupukan Kalium (K).',
      'Atur naungan yang cukup agar perdu tidak stres panas dan kekeringan.',
      'Jaga rotasi pangkasan teratur untuk meremajakan cabang.',
    ],
    penyembuhan: [
      'Semprot fungisida/algisida tembaga (Copper oxychloride / Bubur Bordeaux) pada tajuk dan cabang.',
      'Berikan pemupukan pemulihan (NPK + Dolomit/Kaptan bila pH terlalu masam).',
      'Pangkas cabang yang kulitnya sudah retak parah akibat alga.',
    ],
    keywords: ['karat merah', 'red rust', 'cephaleuros'],
  },
  {
    id: 'teh-busuk-akar',
    komoditas: 'teh',
    komoditasLabel: 'Teh',
    lembaga: 'PPTK',
    nama: 'Busuk Akar Teh (Root Rot)',
    patogen: 'Armillaria spp. dan jamur patogen akar lainnya',
    gejalaKunci: 'Perdu layu mendadak lalu mengering keseluruhan, kulit akar membusuk dengan miselium jamur putih/merah/hitam di pangkal akar.',
    pencegahan: [
      'Matikan pohon pelindung secara ring-barking sebelum ditebang agar akar tidak jadi inang jamur.',
      'Aplikasikan Trichoderma spp. saat penyulaman dan perbaiki drainase air tanah.',
      'Hindari memindahkan tanah dari blok endemis busuk akar.',
    ],
    penyembuhan: [
      'Bongkar tuntas perdu sakit beserta seluruh perakarannya lalu bakar.',
      'Buat parit isolasi sedalam 60 cm mengelilingi area terserang + 1 baris perdu sehat di sekitarnya.',
      'Bero/fumigasi biologis lubang dengan belerang dan Trichoderma minimal 6-12 bulan sebelum sulam.',
    ],
    keywords: ['busuk akar', 'root rot', 'armillaria'],
  },

  // ================= 5. KINA (PPTK) =================
  {
    id: 'kina-bercak-daun',
    komoditas: 'kina',
    komoditasLabel: 'Kina',
    lembaga: 'PPTK',
    nama: 'Bercak Daun Kina',
    patogen: 'Cercospora spp.',
    gejalaKunci: 'Bercak bulat cokelat kemerahan dengan bagian tengah abu-abu pucat pada daun bibit maupun tanaman muda kina.',
    pencegahan: [
      'Atur kepadatan bibit/tanaman dan naungan agar kelembaban tidak ekstrem.',
      'Hindari penyiraman sore hari yang membuat daun basah sepanjang malam.',
      'Jaga kebersihan gulma di sekitar piringan pohon kina.',
    ],
    penyembuhan: [
      'Petik dan musnahkan daun bergejala berat untuk menekan spora.',
      'Semprot fungisida mankozeb, klorotalonil, atau karbendazim tiap 10-14 hari.',
      'Tambahkan pemupukan berimbang untuk memulihkan pertumbuhan daun baru.',
    ],
    keywords: ['bercak daun kina', 'cercospora'],
  },
  {
    id: 'kina-busuk-akar',
    komoditas: 'kina',
    komoditasLabel: 'Kina',
    lembaga: 'PPTK',
    nama: 'Busuk Akar Kina',
    patogen: 'Armillaria spp.',
    gejalaKunci: 'Tajuk kina menguning merata, daun gugur, dan akar utama membusuk dengan lapisan miselium putih di bawah kulit akar.',
    pencegahan: [
      'Bersihkan sisa tunggul hutan/pohon tua secara tuntas sebelum tanam kina.',
      'Berikan kompos yang diperkaya Trichoderma spp. pada lubang tanam.',
      'Pastikan saluran drainase lereng berfungsi baik tanpa genangan.',
    ],
    penyembuhan: [
      'Bongkar dan bakar pohon kina yang terserang berat hingga ke akar tunggang.',
      'Buat parit isolasi sedalam 60 cm di sekitar titik serangan untuk memutus kontak akar.',
      'Aplikasi fungisida sistemik (heksakonazol) dan agen hayati pada pohon sehat di perbatasan parit.',
    ],
    keywords: ['busuk akar kina', 'armillaria'],
  },
  {
    id: 'kina-busuk-pangkal-batang',
    komoditas: 'kina',
    komoditasLabel: 'Kina',
    lembaga: 'PPTK',
    nama: 'Busuk Pangkal Batang Kina',
    patogen: 'Phytophthora spp.',
    gejalaKunci: 'Kulit pangkal batang menghitam, basah, retak mengeluarkan eksudat kemerahan, menyebabkan pohon layu dan mati.',
    pencegahan: [
      'Hindari penimbunan tanah/mulsa menempel langsung ke leher batang.',
      'Perbaiki drainase permukaan agar air hujan tidak menggenang di pangkal batang.',
      'Cegah luka mekanis pada pangkal batang saat penyiangan gulma.',
    ],
    penyembuhan: [
      'Kerok kulit pangkal batang yang membusuk hingga batas jaringan sehat.',
      'Oleskan pasta fungisida berbahan aktif metalaksil, fosetil-Al, atau tembaga oksiklorida.',
      'Eradikasi pohon yang kulit batangnya sudah membusuk melingkar penuh.',
    ],
    keywords: ['busuk pangkal batang kina', 'phytophthora'],
  },
  {
    id: 'kina-hawar-daun',
    komoditas: 'kina',
    komoditasLabel: 'Kina',
    lembaga: 'PPTK',
    nama: 'Hawar Daun Kina',
    patogen: 'Jamur patogen daun',
    gejalaKunci: 'Bercak basah yang cepat meluas menjadi hawar cokelat tua/hitam sehingga daun layu mengering seperti tersiram air panas.',
    pencegahan: [
      'Kurangi kelembaban tajuk melalui penjarangan ranting dan naungan.',
      'Lakukan pemantauan rutin pada periode curah hujan dan kabut tinggi.',
      'Jaga sanitasi serasah daun sakit di bawah tajuk.',
    ],
    penyembuhan: [
      'Pangkas ranting/daun terinfeksi berat dan musnahkan di luar blok.',
      'Semprot fungisida protektan (mankozeb/tembaga) bergantian dengan sistemik (azoksistrobin).',
      'Evaluasi perkembangan bercak baru setiap 7 hari.',
    ],
    keywords: ['hawar daun', 'blight kina'],
  },
  {
    id: 'kina-mati-pucuk',
    komoditas: 'kina',
    komoditasLabel: 'Kina',
    lembaga: 'PPTK',
    nama: 'Mati Pucuk (Dieback)',
    patogen: 'Dapat disebabkan oleh berbagai patogen dan faktor lingkungan',
    gejalaKunci: 'Kematian progresif mulai dari ujung ranting/pucuk ke arah pangkal cabang disertai daun mengering dan gugur.',
    pencegahan: [
      'Berikan pemupukan makro-mikro berimbang dan perbaiki aerasi serta drainase tanah.',
      'Lindungi tanaman muda dari angin kencang dan stres kekeringan ekstrem.',
      'Kendalikan hama pengisap pucuk (Helopeltis) yang memicu infeksi sekunder.',
    ],
    penyembuhan: [
      'Pangkas cabang/pucuk mati 10-15 cm di bawah batas jaringan sehat lalu oles penutup luka fungisida.',
      'Semprot fungisida berspektrum luas (tembaga/karbendazim) pada tajuk.',
      'Lakukan pemupukan pemulihan dan mulsa untuk memperbaiki vigor tanaman.',
    ],
    keywords: ['mati pucuk', 'dieback'],
  },

  // ================= 6. KOPI (PPKKI) =================
  {
    id: 'kopi-karat-daun',
    komoditas: 'kopi',
    komoditasLabel: 'Kopi',
    lembaga: 'PPKKI',
    nama: 'Karat Daun Kopi (Coffee Leaf Rust)',
    patogen: 'Hemileia vastatrix',
    gejalaKunci: 'Bercak kuning pucat di permukaan atas daun dengan serbuk spora oranye terang seperti karat di permukaan bawah daun.',
    pencegahan: [
      'Tanam varietas kopi tahan karat (seperti Komasti, Andungsari, atau S795 rekomendasi PPKKI).',
      'Atur pohon penaung (intensitas 30-40%) dan pangkas bentuk rutin agar sirkulasi udara baik.',
      'Berikan pemupukan berimbang agar tanaman tahan saat berbuah lebat.',
    ],
    penyembuhan: [
      'Semprot fungisida berbasis tembaga (Copper oxychloride) atau sistemik triazol (triadimefon/siprokonazol) pada permukaan bawah daun.',
      'Lakukan aplikasi awal saat intensitas serangan mencapai 5-10% menjelang musim hujan.',
      'Pangkas cabang tidak produktif dan tingkatkan pemupukan K.',
    ],
    keywords: ['karat daun kopi', 'hemileia', 'leaf rust'],
  },
  {
    id: 'kopi-bercak-daun',
    komoditas: 'kopi',
    komoditasLabel: 'Kopi',
    lembaga: 'PPKKI',
    nama: 'Bercak Daun Kopi (Brown Eye Spot)',
    patogen: 'Cercospora coffeicola',
    gejalaKunci: 'Bercak bulat cokelat dengan pusat putih keabuan (seperti mata) dikelilingi lingkaran kuning pada daun maupun kulit buah.',
    pencegahan: [
      'Perbaiki naungan karena penyakit ini dipicu cahaya matahari berlebih dan kekurangan hara N/K.',
      'Berikan pupuk organik dan NPK sesuai dosis anjuran.',
      'Jaga kecukupan air di pembibitan maupun tanaman muda.',
    ],
    penyembuhan: [
      'Semprot fungisida mankozeb, tembaga oksiklorida, atau azoksistrobin dengan interval 14 hari.',
      'Tambahkan pemupukan susulan N dan K untuk memulihkan kekuatan daun.',
      'Bersihkan daun gugur sakit di sekitar piringan.',
    ],
    keywords: ['brown eye', 'coffeicola', 'bercak daun kopi'],
  },
  {
    id: 'kopi-cbd',
    komoditas: 'kopi',
    komoditasLabel: 'Kopi',
    lembaga: 'PPKKI',
    nama: 'Penyakit Buah Kopi (Coffee Berry Disease)',
    patogen: 'Colletotrichum kahawae',
    gejalaKunci: 'Bercak hitam cekung pada buah kopi muda/hijau yang cepat melebar hingga buah menghitam, mengering (mumi), dan gugur.',
    pencegahan: [
      'Gunakan varietas toleran dan jaga sanitasi kebun dengan memetik tuntas seluruh buah sisa panen (rampasan).',
      'Pangkas cabang terlalu rimbun untuk menurunkan kelembaban tajuk di dataran tinggi.',
      'Lakukan pemantauan rutin sejak fase pentil buah.',
    ],
    penyembuhan: [
      'Kumpulkan dan kubur/bakar seluruh buah mumi terinfeksi di pohon maupun di tanah.',
      'Semprot fungisida protektan (tembaga/klorotalonil) atau sistemik (azoksistrobin) mulai fase pembungaan hingga pembesaran buah.',
      'Ulangi penyemprotan tiap 2-3 minggu selama curah hujan tinggi.',
    ],
    keywords: ['cbd', 'coffee berry', 'penyakit buah kopi', 'kahawae'],
  },
  {
    id: 'kopi-jap',
    komoditas: 'kopi',
    komoditasLabel: 'Kopi',
    lembaga: 'PPKKI',
    nama: 'Jamur Akar Putih Kopi (White Root Disease)',
    patogen: 'Rigidoporus microporus',
    gejalaKunci: 'Daun kopi menguning layu mendadak, gugur, dan pada permukaan akar terlihat benang jamur putih kekuningan.',
    pencegahan: [
      'Sanitasi tunggul kayu saat pembukaan lahan dan gunakan kompos Trichoderma pada lubang tanam.',
      'Perbaiki drainase lahan agar tidak tergenang air.',
      'Periksa leher akar secara berkala pada blok bersejarah JAP.',
    ],
    penyembuhan: [
      'Bongkar pohon sakit berat beserta akarnya lalu musnahkan.',
      'Buat parit isolasi mengelilingi pohon sakit dan kocor fungisida heksakonazol/triadimefon pada pohon perbatasan.',
      'Taburkan belerang dan Trichoderma sebelum melakukan penyulaman.',
    ],
    keywords: ['jamur akar putih kopi', 'white root', 'rigidoporus'],
  },
  {
    id: 'kopi-jamur-upas',
    komoditas: 'kopi',
    komoditasLabel: 'Kopi',
    lembaga: 'PPKKI',
    nama: 'Jamur Upas Kopi (Pink Disease)',
    patogen: 'Erythricium salmonicolor (sinonim: Corticium salmonicolor)',
    gejalaKunci: 'Kerak jamur berwarna merah muda (salmon) menyelimuti percabangan kopi menyebabkan daun di ujung cabang layu dan mati.',
    pencegahan: [
      'Atur kerapatan pohon penaung dan pangkas cabang air agar kebun tidak terlalu lembab dan gelap.',
      'Lakukan inspeksi percabangan secara berkala saat musim hujan.',
      'Jaga sanitasi cabang mati di dalam blok.',
    ],
    penyembuhan: [
      'Potong cabang yang sudah mati 15-20 cm di bawah kerak jamur merah muda lalu bakar.',
      'Pada cabang besar yang masih hidup, kerok kerak jamur dan oleskan fungisida tembaga (Bubur Bordeaux / Tridemorf).',
      'Perbaiki sirkulasi cahaya dengan memangkas naungan di atas pohon terserang.',
    ],
    keywords: ['jamur upas', 'pink disease', 'salmonicolor', 'corticium'],
  },

  // ================= 7. KAKAO (PPKKI) =================
  {
    id: 'kakao-busuk-buah',
    komoditas: 'kakao',
    komoditasLabel: 'Kakao',
    lembaga: 'PPKKI',
    nama: 'Busuk Buah Kakao (Black Pod Disease)',
    patogen: 'Phytophthora palmivora',
    gejalaKunci: 'Bercak cokelat kehitaman berbatas tegas di ujung/pangkal buah kakao yang cepat meluas menghitamkan seluruh buah.',
    pencegahan: [
      'Terapkan Ps3 (Panen sering, Pemangkasan, Sanitasi, dan Pemupukan) secara disiplin.',
      'Atur pohon pelindung dan perbaiki saluran drainase kebun.',
      'Gunakan klon kakao tahan busuk buah rekomendasi PPKKI (seperti MCC 02, Sulawesi 1).',
    ],
    penyembuhan: [
      'Petik seluruh buah busuk dan benamkan dalam tanah sedalam >30 cm (jangan dibiarkan di bawah pohon).',
      'Semprot buah sehat dengan fungisida tembaga (Copper hydroxide/oxychloride) atau metalaksil saat curah hujan tinggi.',
      'Lakukan penyemprotan bergilir dengan interval 14 hari.',
    ],
    keywords: ['busuk buah', 'black pod', 'palmivora'],
  },
  {
    id: 'kakao-vsd',
    komoditas: 'kakao',
    komoditasLabel: 'Kakao',
    lembaga: 'PPKKI',
    nama: 'Vascular Streak Dieback (VSD)',
    patogen: 'Ceratobasidium theobromae (sinonim: Oncobasidium theobromae)',
    gejalaKunci: 'Daun menguning dengan bercak pulau-pulau hijau, rontok, bekas tangkai daun memperlihatkan 3 titik cokelat, dan garis cokelat di jaringan kayu.',
    pencegahan: [
      'Gunakan klon kakao tahan VSD (seperti MCC 02, Sulawesi 1/2) dan bibit sehat bebas VSD.',
      'Atur naungan dan pemangkasan tajuk agar kelembaban malam hari terkendali.',
      'Berikan pemupukan seimbang untuk menjaga ketahanan tanaman.',
    ],
    penyembuhan: [
      'Pangkas ranting/cabang terserang 30-40 cm di bawah garis cokelat terakhir pada jaringan pembuluh kayu.',
      'Bakar ranting pangkasan di luar blok dan oles bekas potongan dengan fungisida.',
      'Lakukan sambung samping (rehabilitasi) menggunakan entres klon tahan VSD pada pohon terserang berat.',
    ],
    keywords: ['vsd', 'vascular streak', 'theobromae', 'oncobasidium'],
  },
  {
    id: 'kakao-kanker-batang',
    komoditas: 'kakao',
    komoditasLabel: 'Kakao',
    lembaga: 'PPKKI',
    nama: 'Kanker Batang (Stem Canker)',
    patogen: 'Phytophthora palmivora',
    gejalaKunci: 'Kulit batang/cabang utama menghitam, sedikit melekuk, mengeluarkan cairan kemerahan seperti karat; bagian dalam kulit berwarna merah anggur.',
    pencegahan: [
      'Kendalikan penyakit busuk buah karena inokulumnya sama (Phytophthora palmivora).',
      'Hindari melukai batang kakao saat panen, penyiangan, atau pemangkasan.',
      'Jaga drainase kebun dan kurangi kelembaban berlebihan di sekitar pangkal batang.',
    ],
    penyembuhan: [
      'Kupas/kerok kulit batang yang busuk hingga batas jaringan kulit sehat.',
      'Oleskan luka kupasan dengan fungisida tembaga, metalaksil, atau fosetil-Al.',
      'Pantau penyembuhan kalus luka dan ulangi pengolesan bila masih basah.',
    ],
    keywords: ['kanker batang', 'stem canker'],
  },
  {
    id: 'kakao-antraknosa',
    komoditas: 'kakao',
    komoditasLabel: 'Kakao',
    lembaga: 'PPKKI',
    nama: 'Antraknosa Kakao (Anthracnose)',
    patogen: 'Colletotrichum spp.',
    gejalaKunci: 'Bercak cokelat tua bertepi kuning pada daun muda (flush) dan buah muda (cherelle) hingga buah mengering dan gugur.',
    pencegahan: [
      'Jaga kerapatan pohon penaung agar tunas muda tidak stres panas/hujan deras langsung.',
      'Berikan pemupukan makro dan mikro berimbang.',
      'Lakukan sanitasi ranting kering dan buah busuk.',
    ],
    penyembuhan: [
      'Pangkas ranting sakit dan kumpulkan buah muda yang mengering.',
      'Semprot fungisida mankozeb, propineb, atau azoksistrobin saat stadia daun muda (flush).',
      'Evaluasi ulang 10-14 hari pasca-aplikasi.',
    ],
    keywords: ['antraknosa kakao', 'anthracnose', 'colletotrichum'],
  },
  {
    id: 'kakao-jamur-upas',
    komoditas: 'kakao',
    komoditasLabel: 'Kakao',
    lembaga: 'PPKKI',
    nama: 'Jamur Upas Kakao (Pink Disease)',
    patogen: 'Erythricium salmonicolor',
    gejalaKunci: 'Lapisan kerak jamur merah muda melingkari cabang kakao, mengakibatkan daun mengering mendadak namun tetap menggantung di ranting.',
    pencegahan: [
      'Lakukan pemangkasan pemeliharaan rutin agar cahaya matahari masuk ke dalam tajuk.',
      'Kurangi kerapatan pohon penaung saat musim hujan panjang.',
      'Inspeksi percabangan bagian dalam tajuk secara berkala.',
    ],
    penyembuhan: [
      'Potong cabang yang sudah mati minimal 15 cm di bawah kerak merah muda lalu musnahkan.',
      'Kerok kerak jamur pada cabang utama yang masih sehat lalu oles fungisida tembaga atau tridemorf.',
      'Sterilkan gunting/gergaji pangkas setelah digunakan pada pohon sakit.',
    ],
    keywords: ['jamur upas kakao', 'pink disease', 'salmonicolor'],
  },
];

export function resolveCommodityKeysFromHint(
  komoditas?: string | null,
  perusahaan?: string | null,
  namaKebun?: string | null
): CommodityKey[] {
  const text = `${komoditas || ''} ${perusahaan || ''} ${namaKebun || ''}`.toLowerCase();
  const keys: CommodityKey[] = [];

  if (text.includes('tebu') || text.includes('p3gi') || text.includes('bakalan') || text.includes('pakuncen')) {
    keys.push('tebu');
  }
  if (text.includes('sawit') || text.includes('ppks') || text.includes('aek pancur') || text.includes('sei')) {
    keys.push('sawit');
  }
  if (text.includes('karet') || text.includes('sembawa') || text.includes('sungei putih') || /\bppk\b/.test(text)) {
    keys.push('karet');
  }
  if (text.includes('teh') || text.includes('gamboeng') || text.includes('gambung') || text.includes('cibeureum') || text.includes('sarongge')) {
    keys.push('teh');
  }
  if (text.includes('kina')) {
    keys.push('kina');
  }
  if (text.includes('pptk') && !keys.includes('teh')) keys.push('teh');
  if (text.includes('pptk') && !keys.includes('kina')) keys.push('kina');

  if (text.includes('kopi')) keys.push('kopi');
  if (text.includes('kakao') || text.includes('coklat')) keys.push('kakao');
  if (text.includes('ppkki') || text.includes('puslitkoka') || text.includes('jember')) {
    if (!keys.includes('kopi')) keys.push('kopi');
    if (!keys.includes('kakao')) keys.push('kakao');
  }

  return keys.length > 0 ? keys : ['tebu', 'sawit', 'karet', 'teh', 'kina', 'kopi', 'kakao'];
}

export function findDiseaseByText(
  rawText: string,
  preferredCommodities?: CommodityKey[]
): PlantDiseaseEntry | null {
  const q = rawText.trim().toLowerCase();
  if (!q) return null;

  const preferredPool =
    preferredCommodities && preferredCommodities.length > 0
      ? PLANT_DISEASE_CATALOG.filter((d) => preferredCommodities.includes(d.komoditas))
      : PLANT_DISEASE_CATALOG;

  const matchIn = (pool: PlantDiseaseEntry[]) =>
    pool.find(
      (d) =>
        d.id === q ||
        d.nama.toLowerCase() === q ||
        d.nama.toLowerCase().includes(q) ||
        q.includes(d.nama.toLowerCase()) ||
        d.keywords.some((kw) => q.includes(kw))
    ) || null;

  return matchIn(preferredPool) || matchIn(PLANT_DISEASE_CATALOG);
}

export interface ResolvedBlockDisease {
  disease: PlantDiseaseEntry;
  source: 'laporan_lapangan' | 'indikasi_prediktif';
  reportNote?: string | null;
}

/**
 * Menentukan penyakit utama pada sebuah blok:
 * 1. Prioritas utama: laporan riil dari Catatan Lapangan (jenis_hama_penyakit) atau Laporan Kendala.
 * 2. Jika belum ada laporan manual & blok berstatus Rawan/Sakit: petakan indikasi prediktif
 *    dari 5 penyakit resmi komoditas kebunnya agar sebaran peta langsung informatif.
 */
export function resolveBlockDisease(params: {
  featId: number;
  blokName: string;
  healthTier: RiskTier;
  ndvi: number;
  soilMoisture: number;
  komoditasHint?: string | null;
  perusahaanHint?: string | null;
  namaKebunHint?: string | null;
  catatanList?: CatatanAktivitasBlok[];
  kendalaList?: LaporanKendalaLapangan[];
}): ResolvedBlockDisease | null {
  const preferredCommodities = resolveCommodityKeysFromHint(
    params.komoditasHint,
    params.perusahaanHint,
    params.namaKebunHint
  );
  const blockLower = params.blokName.trim().toLowerCase();

  // 1. Cek Catatan Lapangan riil yang menyebut penyakit untuk blok ini
  for (const c of params.catatanList || []) {
    if (!c.jenis_hama_penyakit) continue;
    const cBlock = (c.nama_blok || '').trim().toLowerCase();
    if (cBlock && (cBlock === blockLower || blockLower.includes(cBlock) || cBlock.includes(blockLower))) {
      const found = findDiseaseByText(c.jenis_hama_penyakit, preferredCommodities);
      if (found) {
        return {
          disease: found,
          source: 'laporan_lapangan',
          reportNote: c.catatan || `${c.jenis_hama_penyakit} (${c.tingkat_serangan || 'tercatat'})`,
        };
      }
    }
  }

  // 2. Cek Laporan Kendala riil yang menyebut penyakit untuk blok ini
  for (const k of params.kendalaList || []) {
    const kBlock = (k.nama_blok || '').trim().toLowerCase();
    const kText = `${k.judul_kendala || ''} ${k.deskripsi || ''}`;
    if (kBlock && (kBlock === blockLower || blockLower.includes(kBlock))) {
      const found = findDiseaseByText(kText, preferredCommodities);
      if (found) {
        return {
          disease: found,
          source: 'laporan_lapangan',
          reportNote: k.judul_kendala,
        };
      }
    }
  }

  // 3. Jika blok sehat dan tidak ada laporan -> bebas penyakit
  if (params.healthTier === 'normal') return null;

  // 4. Blok Rawan/Sakit tanpa laporan manual -> indikasi prediktif sesuai komoditas utama kebun
  const primaryCommodity = preferredCommodities[0] || 'tebu';
  const candidates = PLANT_DISEASE_CATALOG.filter((d) => d.komoditas === primaryCommodity);
  if (candidates.length === 0) return null;

  // Pemilihan deterministik berdasarkan indikator agronomi (kelembaban/NDVI/ID blok)
  let pickIdx = Math.abs(params.featId) % candidates.length;
  if (params.healthTier === 'critical' && params.ndvi < 0.5) {
    pickIdx = 0; // Penyakit paling kritis (misal Pokkah Boeng / Ganoderma / JAP / Blister Blight / Karat Daun)
  } else if (params.soilMoisture > 0.34) {
    pickIdx = Math.min(1, candidates.length - 1); // Penyakit jamur lembab / busuk
  }

  return {
    disease: candidates[pickIdx],
    source: 'indikasi_prediktif',
    reportNote: `Indikasi prediktif berdasarkan status ${params.healthTier === 'critical' ? 'Sakit' : 'Rawan'} (NDVI ${params.ndvi.toFixed(2)})`,
  };
}
