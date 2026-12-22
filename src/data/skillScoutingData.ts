export type SkillScoutingId =
  | 'tali-temali'
  | 'bahasa-isyarat'
  | 'baris-berbaris'
  | 'pemetaan'
  | 'menaksir'
  | 'pertolongan-pertama'
  | 'kompas'
  | 'kesehatan';

export interface SkillSubModule {
  title: string;
  summary: string;
  points: string[];
}

export interface SkillScoutingItem {
  id: SkillScoutingId;
  number: string;
  title: string;
  shortTitle: string;
  tagline: string;
  description: string;
  focusLabel: string;
  /** Optional direct in-app route (e.g., Bahasa Isyarat -> /bahasa-isyarat) */
  routeTo?: string;
  routeButtonLabel?: string;
  /** Keywords used to match official Google Drive module from live Materi sheet */
  materiKeywords: string[];
  /** Verified fallback Google Drive URL from official SATU HW curriculum */
  defaultDriveUrl: string;
  accent: {
    iconBg: string;
    iconText: string;
    hoverBorder: string;
    activeRing: string;
    numberText: string;
  };
  learningObjectives: string[];
  subModules: SkillSubModule[];
  fieldTips: string[];
}

export const SKILL_SCOUTING_ITEMS: SkillScoutingItem[] = [
  {
    id: 'tali-temali',
    number: '01',
    title: 'Tali-temali',
    shortTitle: 'Tali-temali',
    tagline: 'Simpul, Ikatan, Jerat & Pionering',
    description:
      'Keterampilan menggunakan tali untuk membuat simpul, ikatan, dan jerat yang berguna dalam mendirikan tenda, membuat tandu darurat, serta membangun konstruksi (pionering).',
    focusLabel: 'Simpul & Pionering',
    materiKeywords: ['tali temali', 'tali-temali', 'pionering', 'simpul'],
    defaultDriveUrl: 'https://drive.google.com/file/d/1HXRlPu5oCKxowzdoJpC7AESfdcglkwyx/view',
    accent: {
      iconBg: 'bg-emerald-50 border-emerald-200/80',
      iconText: 'text-emerald-700',
      hoverBorder: 'hover:border-emerald-300',
      activeRing: 'border-emerald-500 bg-emerald-50/70',
      numberText: 'text-emerald-700',
    },
    learningObjectives: [
      'Membedakan fungsi tali, simpul (tali dengan tali), ikatan (tali dengan tongkat/benda), dan jerat.',
      'Mampu mempraktikkan simpul dan ikatan dasar secara cepat, kuat, dan mudah dilepas kembali.',
      'Menerapkan teknik tali-temali untuk pendirian tenda, tandu darurat, dan bangunan pionering regu.',
    ],
    subModules: [
      {
        title: 'Simpul Dasar Wajib Pandu HW',
        summary: 'Sambungan antar tali yang menjadi fondasi seluruh kegiatan perkemahan.',
        points: [
          'Simpul Mati: menyambung dua utas tali yang sama besar dan tidak licin; digunakan juga pada ujung pembalut segitiga (mitella).',
          'Simpul Hidup: mengikat tiang sementara karena mudah dilepas kembali dengan satu tarikan.',
          'Simpul Anyam & Anyam Berganda: menyambung dua tali yang berbeda ukuran atau dalam kondisi basah/licin.',
          'Simpul Kembar (Nelayan): menyambung dua tali licin agar tidak meleset saat menerima beban.',
          'Simpul Ujung Tali: mencegah serat ujung tali terurai.',
        ],
      },
      {
        title: 'Simpul Pangkal, Jangkar & Tiang',
        summary: 'Pengikat utama untuk memulai ikatan tongkat, memasang patok tenda, dan penarik beban.',
        points: [
          'Simpul Pangkal: mengawali dan mengakhiri ikatan pada tongkat serta menambatkan tali ke patok tenda.',
          'Simpul Jangkar: membuat tandu darurat, mengikat timba/ember, dan menggantung benda berbentuk cincin.',
          'Simpul Tiang: membuat kolong tali yang tidak menjerat (aman untuk pengikatan penyelamatan atau penarikan).',
          'Simpul Tarik: menambatkan tali di tempat tinggi agar dapat dilepas dari bawah.',
        ],
      },
      {
        title: 'Ikatan Konstruksi & Pionering',
        summary: 'Menyatukan dua atau lebih tongkat bambu/kayu menjadi struktur yang kokoh.',
        points: [
          'Ikatan Palang: menyambung dua tongkat yang bersilangan tegak lurus (90°), diawali simpul pangkal dan diakhiri frapping kuat.',
          'Ikatan Silang: mengikat dua tongkat yang membentuk sudut miring (bentuk X), diawali simpul tambat.',
          'Ikatan Canggah / Sambung Tongkat: menyambung dua tongkat lurus untuk memperpanjang tiang bendera atau menara pandang.',
          'Ikatan Kaki Tiga (Tripod): menyusun tiga tongkat sebagai penyangga kompor lapangan, jemuran, atau gapura kemah.',
        ],
      },
    ],
    fieldTips: [
      'Selalu akhiri ikatan pionering dengan lilitan pengunci (frapping) 2–3 kali di antara tongkat agar sambungan tidak goyah.',
      'Rawat tali rami/katun dengan mengeringkannya setelah terkena hujan dan gulung rapi menggunakan gulungan angka delapan.',
    ],
  },
  {
    id: 'bahasa-isyarat',
    number: '02',
    title: 'Bahasa Isyarat (Semboyan)',
    shortTitle: 'Bahasa Isyarat',
    tagline: 'Semaphore, Sandi Morse & Huruf Sandi',
    description:
      'Kemampuan berkomunikasi jarak jauh atau secara rahasia menggunakan kode seperti bendera semaphore, sandi Morse (peluit/senter), maupun berbagai macam huruf sandi.',
    focusLabel: 'Semaphore, Morse & Sandi',
    routeTo: '/bahasa-isyarat',
    routeButtonLabel: 'Buka Bahasa Isyarat',
    materiKeywords: ['bahasa isyarat', 'semboyan', 'semaphore', 'semafor', 'morse', 'sandi'],
    defaultDriveUrl: 'https://drive.google.com/drive/folders/1uQAQvWSpKUHbam1SJZ-Z8sTzWaH6q916',
    accent: {
      iconBg: 'bg-teal-50 border-teal-200/80',
      iconText: 'text-teal-700',
      hoverBorder: 'hover:border-teal-300',
      activeRing: 'border-teal-500 bg-teal-50/70',
      numberText: 'text-teal-700',
    },
    learningObjectives: [
      'Mengirim dan menerima pesan jarak jauh dengan bendera semaphore secara jelas dan terukur.',
      'Menguasai kode Morse menggunakan peluit, senter, maupun ketukan dengan perbandingan titik dan garis (1:3).',
      'Memecahkan beragam sandi kepanduan seperti Sandi Kotak, Sandi AN/AZ, Sandi Rumput, dan Sandi Koordinat.',
    ],
    subModules: [
      {
        title: 'Bendera Semaphore',
        summary: 'Komunikasi visual menggunakan sepasang bendera persegi (45 × 45 cm) dengan 8 posisi arah lengan.',
        points: [
          'Berdiri tegak menghadap penerima di tempat terbuka dengan latar belakang kontras.',
          'Kirim tanda perhatian (UR / goyang bendera) dan tunggu balasan siap (K) sebelum mulai mengeja pesan.',
        ],
      },
      {
        title: 'Sandi Morse (Peluit & Senter)',
        summary: 'Kode titik (pendek = 1 ketukan) dan garis (panjang = 3 ketukan) untuk komunikasi suara dan cahaya.',
        points: [
          'Jeda antar simbol dalam satu huruf = 1 ketukan; jeda antar huruf = 3 ketukan; jeda antar kata = 7 ketukan.',
          'Gunakan peluit untuk medan berkabut/hutan dan senter pada malam hari.',
        ],
      },
      {
        title: 'Ragam Sandi Kepanduan',
        summary: 'Pengkodean pesan tertulis untuk melatih ketelitian dan kerja sama regu.',
        points: [
          'Sandi Kotak 1 & 2, Sandi Rumput, Sandi Angka, Sandi AZ/AN, hingga Sandi Koordinat tersedia lengkap pada menu Bahasa Isyarat.',
        ],
      },
    ],
    fieldTips: [
      'Gunakan menu interaktif Bahasa Isyarat SATU HW untuk langsung menerjemahkan dan melatih Semaphore, Morse, serta Sandi.',
    ],
  },
  {
    id: 'baris-berbaris',
    number: '03',
    title: 'Baris-berbaris (PBB)',
    shortTitle: 'Baris-berbaris',
    tagline: 'Disiplin, Kekompakan & Aba-aba Lapangan',
    description:
      'Latihan gerakan fisik yang teratur dan seragam untuk melatih kedisiplinan, kekompakan, konsentrasi, serta kepatuhan terhadap aba-aba pemimpin.',
    focusLabel: 'Kedisiplinan & Formasi',
    materiKeywords: ['pbb', 'baris berbaris', 'baris-berbaris', 'formasi barisan'],
    defaultDriveUrl: 'https://drive.google.com/file/d/1GWjLmitXZi3bilEmhHtUble8GQhg4o2t/view',
    accent: {
      iconBg: 'bg-sky-50 border-sky-200/80',
      iconText: 'text-sky-700',
      hoverBorder: 'hover:border-sky-300',
      activeRing: 'border-sky-500 bg-sky-50/70',
      numberText: 'text-sky-700',
    },
    learningObjectives: [
      'Memahami tiga unsur aba-aba: petunjuk, peringatan, dan pelaksanaan.',
      'Melaksanakan gerakan di tempat, gerakan berpindah tempat, dan langkah berjalan secara serempak.',
      'Mengenal formasi barisan khas kepanduan Hizbul Wathan (bersaf, berbanjar, angkare, lingkaran).',
    ],
    subModules: [
      {
        title: 'Tiga Bagian Aba-aba PBB',
        summary: 'Urutan perintah pemimpin barisan agar seluruh anggota bergerak tepat pada satu ketukan.',
        points: [
          'Aba-aba Petunjuk: menegaskan kepada siapa perintah ditujukan (contoh: "Kepada Pemimpin Upacara...").',
          'Aba-aba Peringatan: inti perintah yang jelas dan tegas (contoh: "Hormat...", "Hadap kanan...", "Lencang kanan...").',
          'Aba-aba Pelaksanaan: ketegasan waktu memulai gerakan ("GRAAK!", "JALAN!", "MULAI!").',
        ],
      },
      {
        title: 'Gerakan Dasar di Tempat',
        summary: 'Fondasi kerapian sikap tubuh dan kesigapan setiap anggota pandu.',
        points: [
          'Sikap Sempurna: tumit rapat, ujung kaki membuka ±45°, badan tegap, pandangan lurus ke depan, tangan mengepal ringan di samping jahitan celana.',
          'Istirahat di Tempat: kaki kiri dibuka selebar bahu, tangan kiri memegang pergelangan tangan kanan di belakang pinggang.',
          'Hadap Kanan / Kiri, Serong Kanan / Kiri, dan Balik Kanan dengan poros tumit yang tegas (3 hitungan).',
          'Lencang Kanan / Depan dan Berhitung untuk meluruskan saf dan mengecek kekuatan regu.',
        ],
      },
      {
        title: 'Gerakan Berjalan & Formasi HW',
        summary: 'Pergerakan beregu yang rapi saat upacara, pawai, maupun mobilisasi kegiatan.',
        points: [
          'Langkah Tegap vs Langkah Biasa: ayunan lengan serasi (90° depan, 30° belakang pada langkah tegap) dan hentakan seirama.',
          'Jalan di Tempat, Haluan Kanan/Kiri, dan Melintang untuk merapikan arah barisan.',
          'Formasi Kepanduan: Bersaf, Berbanjar, Angkare (huruf U) untuk upacara pembukaan/penutupan latihan, serta Lingkaran Besar/Kecil.',
        ],
      },
    ],
    fieldTips: [
      'Suara aba-aba pemimpin harus lantang, berjeda jelas antara peringatan dan pelaksanaan, serta menghadap langsung ke barisan.',
      'Jaga tempo langkah konstan (sekitar 96–104 langkah per menit) dengan selalu memulai langkah pertama menggunakan kaki kiri.',
    ],
  },
  {
    id: 'pemetaan',
    number: '04',
    title: 'Pemetaan',
    shortTitle: 'Pemetaan',
    tagline: 'Peta Pita, Peta Lapangan & Topografi',
    description:
      'Keterampilan membaca dan membuat peta medan, seperti peta pita, peta lapangan, dan peta topografi, untuk mengenali kondisi geografis suatu wilayah.',
    focusLabel: 'Peta Pita & Topografi',
    materiKeywords: ['pemetaan', 'peta pita', 'peta lapangan', 'topografi'],
    defaultDriveUrl: 'https://drive.google.com/file/d/1HlaIUqqQhpmH4X-8uz91W0OI-8KbXFS5/view',
    accent: {
      iconBg: 'bg-amber-50 border-amber-200/80',
      iconText: 'text-amber-700',
      hoverBorder: 'hover:border-amber-300',
      activeRing: 'border-amber-500 bg-amber-50/70',
      numberText: 'text-amber-700',
    },
    learningObjectives: [
      'Menyusun Peta Pita secara kronologis saat penjelajahan lengkap dengan arah kompas, jarak, dan tanda medan.',
      'Menggambar Peta Lapangan (panorama / area perkemahan) dengan skala proporsional dan legenda baku.',
      'Membaca garis kontur, skala angka/grafis, dan simbol medan pada peta topografi.',
    ],
    subModules: [
      {
        title: 'Peta Pita (Peta Perjalanan)',
        summary: 'Rekaman rute perjalanan dari bawah ke atas dalam kolom gulungan kertas.',
        points: [
          'Kolom wajib: Nomor Pos, Waktu, Arah Kompas (derajat), Jarak (meter/langkah), Gambar Rute & Tanda Medan Kiri–Kanan, serta Keterangan.',
          'Penggambaran selalu dimulai dari bagian bawah kertas menuju atas sesuai arah gerak regu.',
          'Bagi tugas regu: 1 pengamat kompas, 1 penghitung langkah/jarak, 1 pencatat tanda medan, dan 1 penggambar.',
        ],
      },
      {
        title: 'Peta Lapangan & Sketsa Panorama',
        summary: 'Menggambarkan luas dan batas suatu lokasi kegiatan secara terukur.',
        points: [
          'Tentukan titik pusat pengamatan (titik A), lalu bidik setiap sudut batas lapangan menggunakan kompas untuk memperoleh sudut azimuth dan jarak.',
          'Gunakan skala konsisten (misalnya 1:500 atau 1:1.000) serta cantumkan arah Utara dan legenda simbol.',
          'Pada Peta Panorama, gambar profil kontur alam (bukit, bangunan, pepohonan) menggunakan arsiran rapat untuk objek dekat dan renggang untuk objek jauh.',
        ],
      },
      {
        title: 'Membaca Peta Topografi',
        summary: 'Memahami ketinggian permukaan tanah dan bentuk bentang alam sebelum bergerak.',
        points: [
          'Garis Kontur Rapat menandakan lereng curam/terjal; Garis Kontur Renggang menandakan daerah landai.',
          'Skala Peta 1:25.000 berarti 1 cm pada peta mewakili 250 meter jarak sebenarnya di lapangan.',
          'Kenali simbol warna baku: biru (perairan/sungai), hijau (vegetasi/hutan), cokelat (kontur ketinggian), merah/hitam (jalan & permukiman).',
        ],
      },
    ],
    fieldTips: [
      'Kalibrasi panjang 1 langkah kaki rata-rata Anda di lintasan 50 meter sebelum mulai membuat Peta Pita agar estimasi jarak akurat.',
      'Selalu lindungi peta lapangan dengan map plastik bening saat hujan atau menyeberangi area lembap.',
    ],
  },
  {
    id: 'menaksir',
    number: '05',
    title: 'Menaksir',
    shortTitle: 'Menaksir',
    tagline: 'Estimasi Tinggi, Lebar, Arus & Jarak',
    description:
      'Kemampuan memperkirakan ukuran suatu objek secara cepat tanpa alat ukur baku, seperti menaksir tinggi pohon, lebar sungai, kecepatan arus, atau jarak tempuh.',
    focusLabel: 'Pengukuran Lapangan',
    materiKeywords: ['menaksir', 'taksir tinggi', 'lebar sungai'],
    defaultDriveUrl: 'https://drive.google.com/file/d/1HlaIUqqQhpmH4X-8uz91W0OI-8KbXFS5/view',
    accent: {
      iconBg: 'bg-indigo-50 border-indigo-200/80',
      iconText: 'text-indigo-700',
      hoverBorder: 'hover:border-indigo-300',
      activeRing: 'border-indigo-500 bg-indigo-50/70',
      numberText: 'text-indigo-700',
    },
    learningObjectives: [
      'Menaksir tinggi pohon, tiang, atau gedung menggunakan metode perbandingan segitiga dan bayangan.',
      'Menaksir lebar sungai atau jurang tanpa menyeberang dengan metode segitiga sebangun.',
      'Menghitung kecepatan arus sungai dan perkiraan waktu/jarak tempuh perjalanan regu.',
    ],
    subModules: [
      {
        title: 'Menaksir Tinggi (Metode Tongkat / Segitiga Sebangun)',
        summary: 'Cara paling akurat dan cepat di segala cuaca tanpa bergantung pada cahaya matahari.',
        points: [
          'Berdirikan tongkat pandu (tinggi diketahui, misal 160 cm) pada jarak tertentu dari pangkal pohon.',
          'Pengamat mundur hingga garis pandang mata menyentuh ujung atas tongkat dan puncak pohon dalam satu garis lurus.',
          'Rumus: Tinggi Objek = (Jarak Pengamat ke Objek ÷ Jarak Pengamat ke Tongkat) × Tinggi Tongkat (ditambah tinggi mata jika membidik berdiri).',
        ],
      },
      {
        title: 'Menaksir Lebar Sungai (Metode Segitiga / Topi)',
        summary: 'Mengukur bentangan sungai dari satu tepi saja secara aman.',
        points: [
          'Tentukan titik sasaran A di seberang sungai (misalnya pohon atau batu mencolok) tepat tegak lurus titik B di tepi kita.',
          'Berjalan menyusuri tepi sungai sejauh AB (misalnya 10 meter) ke titik C, pasang patok, lalu lanjutkan setengah jaraknya (5 meter) ke titik D.',
          'Dari D, berjalan tegak lurus menjauhi sungai hingga titik E di mana E, C, dan A berada dalam satu garis lurus. Lebar sungai = 2 × jarak DE.',
        ],
      },
      {
        title: 'Menaksir Kecepatan Arus & Jarak Tempuh',
        summary: 'Penting untuk keselamatan penyeberangan sungai dan manajemen waktu penjelajahan.',
        points: [
          'Arus Sungai: ukur jarak tepi sepanjang 10 meter, hanyutkan ranting kering/pelampung alami, catat waktu tempuhnya (detik). Kecepatan = Jarak ÷ Waktu (m/detik).',
          'Menaksir Jarak dengan Tubuh: hafalkan ukuran pribadi (panjang jengkal, hasta, depa, dan rata-rata langkah berjalan).',
          'Aturan Waktu Jalan (Naismith): kecepatan jalan datar ±4 km/jam ditambah ±30 menit untuk setiap kenaikan elevasi 300 meter.',
        ],
      },
    ],
    fieldTips: [
      'Gunakan Kalkulator Menaksir Tinggi di bawah ini untuk menguji rumus perbandingan segitiga secara langsung sebelum praktik lapangan.',
      'Lakukan pengukuran minimal 2 kali dengan titik bidik berbeda lalu ambil nilai rata-ratanya untuk memperkecil selisih.',
    ],
  },
  {
    id: 'pertolongan-pertama',
    number: '06',
    title: 'Pertolongan Pertama (PP)',
    shortTitle: 'Pertolongan Pertama',
    tagline: 'Penanganan Darurat Medis di Lapangan',
    description:
      'Pengetahuan dan tindakan cepat untuk menangani cedera ringan, luka, patah tulang, atau kondisi darurat medis di lapangan sebelum mendapat penanganan dokter.',
    focusLabel: 'Keselamatan & P3K',
    materiKeywords: ['pertolongan pertama', 'p3k', 'ppgd', 'bidai'],
    defaultDriveUrl: 'https://drive.google.com/file/d/1HKAmN2tCzK2_UXlvRz8wtbstiy4eld6w/view',
    accent: {
      iconBg: 'bg-rose-50 border-rose-200/80',
      iconText: 'text-rose-700',
      hoverBorder: 'hover:border-rose-300',
      activeRing: 'border-rose-500 bg-rose-50/70',
      numberText: 'text-rose-700',
    },
    learningObjectives: [
      'Menerapkan prinsip dasar keselamatan penolong dan pemeriksaan awal korban (DRABC).',
      'Menangani luka terbuka, perdarahan, pingsan, kram, dan luka bakar ringan secara higienis.',
      'Melakukan pembidaian (imobilisasi) cedera patah tulang dan pembalutan mitella yang benar.',
    ],
    subModules: [
      {
        title: 'Prinsip Penilaian Awal (DRABC)',
        summary: 'Langkah sistematis agar penolong tetap tenang, aman, dan tepat prioritas.',
        points: [
          'Danger (Bahaya): pastikan lokasi aman bagi penolong, lingkungan, dan korban terlebih dahulu.',
          'Response (Respon): cek kesadaran korban dengan memanggil nama dan menepuk bahu perlahan.',
          'Airway & Breathing: pastikan jalan napas tidak terhalang dan periksa gerak dada/hembusan napas.',
          'Circulation: periksa tanda perdarahan hebat dan segera hentikan dengan tekanan langsung memakai kain steril.',
        ],
      },
      {
        title: 'Penanganan Luka, Pingsan & Luka Bakar',
        summary: 'Kasus paling sering dijumpai saat latihan dan perkemahan alam terbuka.',
        points: [
          'Luka Lecet / Sayat: cuci tangan, bersihkan luka dengan air bersih mengalir atau NaCl 0,9%, oles antiseptik ringan, tutup kasa steril.',
          'Pingsan (Sinkop): pindahkan ke tempat teduh, baringkan telentang, longgarkan pakaian/ikat pinggang, tinggikan kaki ±20–30 cm, jangan beri minum sebelum sadar penuh.',
          'Luka Bakar Ringan: aliri air mengalir suhu ruang selama 15–20 menit (jangan oles pasta gigi, mentega, atau es batu), lalu tutup kasa steril longgar.',
        ],
      },
      {
        title: 'Pembidaian Patah Tulang & Mitella',
        summary: 'Mencegah pergeseran tulang dan memperparah cedera jaringan saat evakuasi.',
        points: [
          'Bidai harus melewati dua sendi yang mengapit bagian tulang yang dicurigai patah.',
          'Beri bantalan lunak di antara bidai dan kulit, ikat tidak terlalu kencang di atas dan bawah titik cedera (jangan tepat di atas luka patah).',
          'Periksa aliran darah ujung jari secara berkala (warna, suhu, dan rasa kesemutan) setelah pembidaian.',
        ],
      },
    ],
    fieldTips: [
      'Setiap regu wajib membawa kotak P3K dasar berisi kasa steril, plester, mitella, perban gulung, antiseptik, gunting tumpul, dan sarung tangan medis.',
      'Segera hubungi pembina atau layanan medis darurat (118/119) bila korban tidak sadar, sesak berat, atau mengalami cedera kepala/tulang belakang.',
    ],
  },
  {
    id: 'kompas',
    number: '07',
    title: 'Kompas',
    shortTitle: 'Kompas',
    tagline: 'Kompas Bidik, Azimuth & Navigasi Darat',
    description:
      'Keterampilan menggunakan kompas bidik untuk menentukan arah mata angin, mencari sudut arah (azimuth dan back-azimuth), serta bernavigasi di alam bebas.',
    focusLabel: 'Azimuth & Navigasi',
    materiKeywords: ['kompas', 'azimuth', 'navigasi'],
    defaultDriveUrl: 'https://docs.google.com/presentation/d/1HJtlbTrSpZNVPqA_Bf_Ae10dFPS_1Sv8/edit?rtpof=true&sd=true',
    accent: {
      iconBg: 'bg-cyan-50 border-cyan-200/80',
      iconText: 'text-cyan-700',
      hoverBorder: 'hover:border-cyan-300',
      activeRing: 'border-cyan-500 bg-cyan-50/70',
      numberText: 'text-cyan-700',
    },
    learningObjectives: [
      'Mengenali bagian utama kompas bidik (dial, visir, kaca pembesar, tutup dial, dan jarum magnet).',
      'Membidik objek sasaran secara presisi dan membaca sudut azimuth (0°–360°).',
      'Menghitung sudut balik (back-azimuth) untuk pengecekan lintasan dan orientasi peta (resection/intersection).',
    ],
    subModules: [
      {
        title: 'Bagian Utama Kompas Bidik',
        summary: 'Memahami fungsi tiap komponen agar pembacaan derajat tetap akurat di lapangan.',
        points: [
          'Dial: permukaan bertuliskan angka derajat (0°–360°) dan arah mata angin utama.',
          'Visir (Garis Rambut): kawat tipis pada tutup kompas yang disejajarkan dengan objek sasaran.',
          'Kaca Pembesar (Prisma): membantu membaca angka derajat secara tajam saat membidik.',
          'Alat Penggantung (Cincin Jempol): tempat mengaitkan ibu jari agar kompas stabil dan rata air.',
        ],
      },
      {
        title: 'Rumus Azimuth & Back-Azimuth',
        summary: 'Sudut arah dari posisi pengamat ke sasaran dan arah kebalikannya.',
        points: [
          'Azimuth (Sudut Maju): sudut searah jarum jam dari Utara Magnetis (0°) menuju sasaran.',
          'Jika Azimuth < 180° → Back-Azimuth = Azimuth + 180° (contoh: 65° → 245°).',
          'Jika Azimuth ≥ 180° → Back-Azimuth = Azimuth − 180° (contoh: 245° → 65°).',
          '8 Arah Mata Angin Utama: Utara (0°/360°), Timur Laut (45°), Timur (90°), Tenggara (135°), Selatan (180°), Barat Daya (225°), Barat (270°), Barat Laut (315°).',
        ],
      },
      {
        title: 'Prosedur Membidik yang Benar',
        summary: 'Menghindari kesalahan paralaks dan gangguan medan magnet.',
        points: [
          'Pegang kompas mendatar setinggi dada/mata, jauhkan dari benda logam (gesper besi, golok, ponsel, kabel listrik tegangan tinggi).',
          'Sejajarkan celah pembidik, garis visir, dan objek sasaran; tunggu piringan dial berhenti bergetar baru baca angkanya.',
          'Saat berjalan mengikuti sudut kompas, bidik tanda alam (pohon besar/batu) di garis lurus agar tidak terus-menerus menunduk.',
        ],
      },
    ],
    fieldTips: [
      'Coba simulator Kompas & Back-Azimuth Interaktif di bawah ini untuk melatih konversi arah dan derajat secara instan.',
      'Simpan kompas jauh dari magnet speaker atau peralatan elektronik agar polaritas jarum tetap stabil.',
    ],
  },
  {
    id: 'kesehatan',
    number: '08',
    title: 'Kesehatan',
    shortTitle: 'Kesehatan',
    tagline: 'Sanitasi Perkemahan & Pola Hidup Sehat',
    description:
      'Pengetahuan menjaga kebersihan diri, sanitasi lingkungan perkemahan, pola hidup sehat, serta pencegahan penyakit selama berkegiatan di luar ruangan.',
    focusLabel: 'PHBS & Sanitasi Kemah',
    materiKeywords: ['kesehatan', 'sanitasi', 'kebersihan', 'phbs'],
    defaultDriveUrl: 'https://drive.google.com/file/d/1H_z66jMN0hUydLJmh9lMUoDVg69ueHUT/view',
    accent: {
      iconBg: 'bg-lime-50 border-lime-200/80',
      iconText: 'text-lime-700',
      hoverBorder: 'hover:border-lime-300',
      activeRing: 'border-lime-500 bg-lime-50/70',
      numberText: 'text-lime-700',
    },
    learningObjectives: [
      'Menerapkan Perilaku Hidup Bersih dan Sehat (PHBS) pribadi selama latihan dan perkemahan.',
      'Menata sanitasi perkemahan (pengolahan air bersih, pemilahan sampah, dan drainase tenda) secara higienis.',
      'Mencegah gangguan kesehatan lapangan seperti dehidrasi, hipotermia, diare, dan gigitan serangga.',
    ],
    subModules: [
      {
        title: 'Kebersihan Diri & Gizi Lapangan',
        summary: 'Menjaga daya tahan tubuh pandu agar tetap bugar di segala cuaca.',
        points: [
          'Cuci tangan pakai sabun dengan air mengalir sebelum makan, sebelum memasak, dan setelah dari MCK.',
          'Penuhi kecukupan cairan minimal 2 liter per hari (lebih banyak saat cuaca panas atau penjelajahan berat) untuk mencegah dehidrasi.',
          'Konsumsi menu bergizi seimbang (karbohidrat, protein, sayur/buah) dan pastikan bahan makanan dimasak matang serta tertutup rapat dari lalat.',
        ],
      },
      {
        title: 'Sanitasi Lingkungan Perkemahan',
        summary: 'Menciptakan tapak kemah yang bersih, nyaman, dan ramah lingkungan.',
        points: [
          'Buat parit drainase dangkal di sekeliling tenda agar air hujan mengalir lancar dan alas tenda tetap kering.',
          'Pisahkan sampah organik dan anorganik dalam kantong tertutup; terapkan prinsip "Leave No Trace" (bawa pulang seluruh sampah plastik).',
          'Tempatkan area dapur dan sumber air bersih berjarak aman (minimal 10–15 meter) di hulu dari area MCK atau pembuangan limbah.',
        ],
      },
      {
        title: 'Pencegahan Penyakit di Alam Terbuka',
        summary: 'Antisipasi dini terhadap perubahan suhu, air tidak steril, dan vektor penyakit.',
        points: [
          'Cegah Hipotermia: segera ganti pakaian basah dengan pakaian kering berlapis, gunakan matras isolasi, dan konsumsi minuman hangat.',
          'Sterilisasi Air Alam: saring kotoran lalu rebus hingga mendidih sempurna minimal 1–3 menit sebelum diminum.',
          'Lindungi diri dari nyamuk/serangga dengan pakaian lengan panjang saat senja-malam dan menjaga kebersihan semak sekitar tenda.',
        ],
      },
    ],
    fieldTips: [
      'Jadwalkan piket kebersihan tapak kemah setiap pagi dan sore agar sanitasi regu terjaga sepanjang kegiatan.',
      'Pastikan jam tidur cukup (minimal 6–7 jam) dan lakukan peregangan ringan sebelum kegiatan fisik lapangan.',
    ],
  },
];
