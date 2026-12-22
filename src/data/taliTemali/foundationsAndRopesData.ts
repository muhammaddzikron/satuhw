import {
  BasicConceptItem,
  JeratLessonItem,
  RopeCareStepItem,
  RopeConstructionItem,
  RopeMaterialItem,
  RopePartItem,
} from './types';

export const TALI_TEMALI_INTRO = {
  title: 'Tali Temali dalam Kepanduan Hizbul Wathan',
  paragraphs: [
    'Tali temali merupakan keterampilan dasar kepanduan dalam menggunakan tali untuk berbagai kebutuhan kehidupan sehari-hari, perkemahan, kegiatan penjelajahan, pionering, dan aktivitas alam terbuka.',
    'Penguasaan tali temali melatih ketelitian, kreativitas, kesabaran, kemandirian, keterampilan motorik, serta kemampuan bekerja sama dalam regu maupun qabilah.',
  ],
  values: [
    'Ketelitian membaca posisi atas dan bawah persilangan tali',
    'Kreativitas merancang konstruksi perkemahan dari bahan sederhana',
    'Kesabaran dan kemandirian saat berlatih di lapangan terbuka',
    'Kerja sama tim saat membangun pionering regu Hizbul Wathan',
  ],
};

export const BASIC_CONCEPTS: BasicConceptItem[] = [
  {
    id: 'tali',
    code: 'A',
    title: 'Tali',
    englishName: 'Rope',
    definition:
      'Tali adalah benda yang tersusun dari serat alami atau sintetis yang dipilin maupun dianyam sehingga dapat digunakan untuk mengikat, menyambung, dan berbagai kebutuhan kepanduan lainnya.',
    illustrationCaption:
      'Gulungan tali kepanduan yang terdiri dari tali serat alami (rami/kapas) dan tali sintetis (nilon/paracord).',
    examples: [
      'Tali pramuka/kepanduan berbahan kapas atau rami untuk latihan simpul harian',
      'Tali nilon atau paracord untuk tali penguat tenda dan gantungan perlengkapan kemah',
      'Tali tambang rami atau sisal untuk mengikat rangka pionering bambu',
    ],
    keyTakeaway:
      'Tali adalah bahannya (benda fisiknya), belum dibentuk menjadi simpul, ikatan, maupun jerat.',
  },
  {
    id: 'simpul',
    code: 'B',
    title: 'Simpul',
    englishName: 'Knot',
    definition:
      'Simpul adalah bentuk yang dihasilkan dari pertemuan, persilangan, atau lilitan tali dengan dirinya sendiri maupun dengan tali lainnya untuk tujuan tertentu.',
    illustrationCaption:
      'Simpul Mati (Reef Knot) yang dibentuk dari dua tali berbeda warna (merah dan biru) untuk memperlihatkan alur persilangan.',
    examples: [
      'Simpul mati untuk mengikat ujung pembalut segitiga (mitella) atau bungkusan ringan',
      'Simpul anyam untuk menyambung dua utas tali yang berbeda ketebalan',
      'Simpul delapan sebagai penahan agar ujung tali tidak lolos dari lubang',
    ],
    keyTakeaway:
      'Simpul menghubungkan tali dengan tali, atau membentuk ujung/lingkaran pada tali itu sendiri.',
  },
  {
    id: 'ikatan',
    code: 'C',
    title: 'Ikatan',
    englishName: 'Lashing',
    definition:
      'Ikatan adalah susunan lilitan tali yang digunakan untuk menghubungkan tali dengan benda lain atau menyatukan beberapa benda, seperti tongkat, bambu, dan kayu.',
    illustrationCaption:
      'Dua batang bambu cokelat alami yang disatukan tegak lurus menggunakan Ikatan Palang (Square Lashing) lengkap dengan lilitan pengencang.',
    examples: [
      'Ikatan palang untuk menyambung tiang tegak dan palang datar pada rak sepatu kemah',
      'Ikatan kaki tiga untuk menyusun tripod gantungan perlengkapan',
      'Ikatan sambung tongkat untuk memperpanjang miniatur tiang bendera',
    ],
    keyTakeaway:
      'Ikatan selalu melibatkan benda lain (tongkat/bambu/kayu) dan biasanya diawali serta diakhiri simpul pengunci.',
  },
  {
    id: 'jerat',
    code: 'D',
    title: 'Jerat',
    englishName: 'Adjustable Loop',
    definition:
      'Jerat adalah bentuk lingkaran tali yang ukurannya dapat berubah (mengecil atau membesar) sesuai tarikan atau pengaturan simpulnya pada benda mati.',
    illustrationCaption:
      'Lingkaran tali yang dapat disesuaikan ukurannya pada tongkat kayu latihan dengan arah geser yang jelas.',
    examples: [
      'Lingkaran pengatur ketegangan pada tali pasak tenda (Taut-Line Hitch)',
      'Lingkaran geser untuk mengikat bundelan kayu bakar atau gulungan matras',
      'Jerat lepas sementara pada tiang jemuran agar cepat dilepas saat berkemas',
    ],
    keyTakeaway:
      'Berbeda dengan simpul lingkar tetap (seperti Simpul Tiang/Bowline) yang diameternya terkunci, jerat memiliki lingkaran yang dapat digeser atau berubah ukuran saat ditarik.',
  },
];

export const JERAT_VS_FIXED_COMPARISON = {
  title: 'Perbedaan Jerat (Lingkaran Geser) dan Simpul Lingkar Tetap',
  rows: [
    {
      aspect: 'Ukuran Lingkaran',
      adjustable: 'Dapat membesar atau mengecil mengikuti tarikan pada bagian utama tali.',
      fixed: 'Tetap terkunci pada ukuran semula meskipun bagian utama tali ditarik kuat.',
    },
    {
      aspect: 'Prinsip Kerja',
      adjustable: 'Simpul bergerak/meluncur di sepanjang bagian utama tali (standing part).',
      fixed: 'Lingkaran terkunci permanen oleh struktur anyaman simpul tanpa bergeser.',
    },
    {
      aspect: 'Contoh Utama',
      adjustable: 'Simpul Hidup (Slip Knot), Simpul Pengatur Tenda (Taut-Line Hitch), Jerat Sederhana.',
      fixed: 'Simpul Tiang (Bowline), Simpul Delapan Ganda (Figure Eight on a Bight), Simpul Kursi.',
    },
    {
      aspect: 'Penggunaan Tepat',
      adjustable: 'Mengatur ketegangan tali tenda, mengikat gulungan benda mati atau bundelan kayu.',
      fixed: 'Membuat kolong kait tetap pada tiang, pasak, atau penarikan benda agar tidak menjepit objek.',
    },
  ],
};

export const ROPE_MATERIALS: RopeMaterialItem[] = [
  {
    id: 'kapas',
    name: 'Tali Kapas',
    englishName: 'Cotton Rope',
    origin: 'Serat Alami',
    characteristics:
      'Serat kapas alami yang lembut di tangan, lentur, berwarna putih gading atau krem, dan sangat mudah dibentuk menjadi berbagai simpul.',
    pros: [
      'Nyaman di kulit tangan, tidak membuat telapak lecet saat latihan berulang',
      'Mudah ditekuk sehingga bentuk simpul terlihat rapi dan jelas',
      'Ramah lingkungan karena berasal dari serat tumbuhan alami',
    ],
    cons: [
      'Mudah menyerap air, menjadi berat saat basah, dan cepat lapuk jika disimpan lembap',
      'Kekuatan tarik lebih rendah dibanding tali sintetis',
    ],
    uses: [
      'Latihan simpul dasar dan lanjutan di kelas atau lapangan',
      'Membuat simpul hiasan seperti Simpul Turki (cincin hasduk)',
      'Pengikatan bungkusan ringan dan kegiatan indoor',
    ],
  },
  {
    id: 'rami',
    name: 'Tali Rami',
    englishName: 'Hemp / Manila Rope',
    origin: 'Serat Alami',
    characteristics:
      'Serat batang alami berwarna cokelat keemasan dengan tekstur agak kasar yang memberi daya cengkeram (gesekan) sangat baik pada tongkat bambu.',
    pros: [
      'Daya cengkeram tinggi sehingga ikatan pionering tidak mudah meleset',
      'Cukup kuat dan tahan panas dibanding tali plastik',
      'Tampilan klasik alami yang sesuai untuk pionering kepanduan',
    ],
    cons: [
      'Serat kasar dapat membuat tangan perih bila ditarik tanpa sarung tangan',
      'Dapat menyusut saat basah dan membusuk bila disimpan dalam keadaan basah',
    ],
    uses: [
      'Ikatan pionering (ikatan palang, silang, canggah, kaki tiga)',
      'Pembuatan rak perlengkapan, gapura, dan miniatur menara pandu',
      'Pengikatan tiang bambu atau kayu di bumi perkemahan',
    ],
  },
  {
    id: 'sisal',
    name: 'Tali Sisal',
    englishName: 'Sisal Rope',
    origin: 'Serat Alami',
    characteristics:
      'Terbuat dari serat daun tanaman Agave sisalana; berwarna krem pucat, agak kaku, dan memiliki serat pendek yang terasa kesat.',
    pros: [
      'Harga ekonomis dan mudah diperoleh di toko perlengkapan bangunan',
      'Gesekan antar lilitan tinggi sehingga simpul cepat mengunci',
      'Tahan terhadap paparan sinar matahari secara moderat',
    ],
    cons: [
      'Tekstur cukup tajam/kasar dan mudah meninggalkan serabut halus',
      'Kurang lentur untuk simpul rumit dan cepat rapuh jika sering terkena hujan',
    ],
    uses: [
      'Ikatan konstruksi sementara pada pagar atau jemuran perkemahan',
      'Mengikat bundelan kayu bakar dan bahan pionering',
      'Kebutuhan pengikatan serbaguna sekali pakai di lapangan',
    ],
  },
  {
    id: 'sabut-kelapa',
    name: 'Tali Sabut Kelapa',
    englishName: 'Coir Rope',
    origin: 'Serat Alami',
    characteristics:
      'Dihasilkan dari serat sabut buah kelapa berwarna cokelat kemerahan yang kasar, ringan, dan mampu mengapung di air.',
    pros: [
      'Tahan terhadap kelembapan dan air asin lebih baik daripada rami atau kapas',
      'Ringan dan tetap mengapung saat terkena air',
      'Mudah didapat di wilayah pedesaan dan pesisir Indonesia',
    ],
    cons: [
      'Kekuatan tarik relatif rendah dan serat mudah rontok',
      'Permukaan sangat kasar sehingga kurang nyaman untuk latihan simpul halus',
    ],
    uses: [
      'Dekorasi alami pagar atau gapura perkemahan bertema tradisional',
      'Pengikatan ringan di area lembap atau dekat sumber air',
      'Kerajinan tangan kepanduan dan pembatas area kegiatan',
    ],
  },
  {
    id: 'nilon',
    name: 'Tali Nilon',
    englishName: 'Nylon Rope',
    origin: 'Serat Sintetis',
    characteristics:
      'Serat sintetis halus, mengilap, memiliki kekuatan tarik tinggi serta sifat elastis (sedikit melar saat menerima tarikan mendadak).',
    pros: [
      'Sangat kuat, tahan gesekan, dan tidak mudah lapuk oleh jamur',
      'Elastisitasnya membantu meredam hentakan beban secara halus',
      'Tahan terhadap sebagian besar cuaca luar ruangan',
    ],
    cons: [
      'Permukaan licin sehingga simpul sederhana mudah terurai jika tidak dikunci dengan benar',
      'Meleleh bila terkena api atau gesekan panas berlebih',
    ],
    uses: [
      'Tali pengikat tenda yang membutuhkan kelenturan terhadap embusan angin',
      'Pengikatan peralatan kemah dan penambatan barang di kendaraan',
      'Latihan simpul khusus tali licin seperti Simpul Kembar dan Anyam Berganda',
    ],
  },
  {
    id: 'polyester',
    name: 'Tali Polyester',
    englishName: 'Polyester Rope',
    origin: 'Serat Sintetis',
    characteristics:
      'Tali sintetis kuat dengan tingkat kelenturan (stretch) sangat rendah dan ketahanan luar biasa terhadap sinar ultraviolet (UV) serta air.',
    pros: [
      'Tetap kuat saat basah maupun kering dan tidak mudah melar',
      'Sangat tahan terhadap paparan sinar matahari (UV) jangka panjang',
      'Awet digunakan berulang kali pada kegiatan luar ruangan',
    ],
    cons: [
      'Cukup licin sehingga perlu memastikan ujung tali terkunci rapi',
      'Harga relatif lebih tinggi dibandingkan tali polypropylene',
    ],
    uses: [
      'Tali tiang bendera lapangan yang terpapar panas dan hujan setiap hari',
      'Tali bentangan (ridge line) terpal dan flysheet perkemahan',
      'Pengikatan konstruksi kemah yang tidak boleh kendur',
    ],
  },
  {
    id: 'polypropylene',
    name: 'Tali Polypropylene',
    englishName: 'Polypropylene Rope',
    origin: 'Serat Sintetis',
    characteristics:
      'Tali plastik sintetis berwarna cerah (biru, kuning, oranye, hijau), sangat ringan, tahan air, dan dapat mengapung di permukaan air.',
    pros: [
      'Sangat ringan, ekonomis, dan mudah terlihat karena warna mencolok',
      'Tidak menyerap air dan tidak membusuk',
      'Cocok sebagai pembatas area kegiatan di lapangan terbuka',
    ],
    cons: [
      'Cepat getas dan terurai bila terlalu lama terpapar sinar matahari terik',
      'Sangat licin sehingga simpul mudah melonggar jika hanya memakai simpul tunggal',
    ],
    uses: [
      'Tali pembatas jalur penjelajahan dan arena perlombaan kemah',
      'Tali jemuran sementara di lokasi perkemahan',
      'Penanda area kegiatan di sekitar danau atau sungai',
    ],
  },
  {
    id: 'paracord',
    name: 'Paracord',
    englishName: 'Paracord (550 Cord)',
    origin: 'Serat Sintetis',
    characteristics:
      'Tali nilon berkonstruksi inti dan selubung tipis (diameter sekitar 4 mm) berisi 7 untaian benang halus di dalamnya, sangat ringkas namun kuat.',
    pros: [
      'Rasio kekuatan terhadap bobot sangat tinggi dan mudah dibawa di saku/ransel',
      'Benang inti bagian dalam dapat dimanfaatkan untuk pengikatan darurat kecil',
      'Lentur, mudah disimpul, dan ujungnya dapat dirapikan agar tidak terurai',
    ],
    cons: [
      'Diameter kecil kurang ideal untuk ikatan pionering bambu ukuran besar',
      'Bukan pengganti tali panjat tebing bersertifikat keselamatan manusia',
    ],
    uses: [
      'Tali guyline tenda ringan, gantungan lentera, dan pengikat matras',
      'Membuat gelang kepanduan, lanyard peluit, dan simpul hiasan',
      'Perlengkapan cadangan wajib dalam tas penjelajahan regu',
    ],
  },
];

export const ROPE_CONSTRUCTIONS: RopeConstructionItem[] = [
  {
    id: 'pilin',
    name: 'Tali Pilin',
    englishName: 'Twisted / Laid Rope',
    description:
      'Dibentuk dengan memutar serat menjadi untaian (strand), lalu biasanya tiga untaian dipilin bersama dalam arah berlawanan agar tetap seimbang dan tidak mudah terurai.',
    strengths: [
      'Mudah diperiksa kerusakan serat bagian dalamnya dengan membuka sedikit pilinan',
      'Daya cengkeram tinggi dan ekonomis untuk latihan ikatan pionering',
      'Mudah disambung atau dirapikan dengan teknik lilitan ujung',
    ],
    typicalUse: 'Tali rami, sisal, dan kapas untuk pionering serta latihan harian.',
  },
  {
    id: 'anyam',
    name: 'Tali Anyam',
    englishName: 'Braided Rope',
    description:
      'Untaian serat dianyam saling menyilang membentuk jalinan tabung yang lentur, halus, serta tidak mudah melintir (kinking) saat digulung.',
    strengths: [
      'Sangat fleksibel, lembut di tangan, dan tidak mudah kusut',
      'Permukaan rata sehingga lancar melewati katrol ringan atau lubang pasak',
      'Bentuk simpul tetap stabil dan rapi',
    ],
    typicalUse: 'Tali tenda, tali tiang bendera, dan tali latihan kapas anyam.',
  },
  {
    id: 'kernmantle',
    name: 'Tali Inti dan Selubung',
    englishName: 'Kernmantle Rope',
    description:
      'Memiliki dua lapisan terpisah: inti (kern) di bagian dalam yang menahan sebagian besar beban tarik, serta selubung anyaman (mantle) di bagian luar yang melindungi inti dari gesekan dan kotoran.',
    strengths: [
      'Perlindungan luar optimal terhadap abrasi permukaan kasar',
      'Kekuatan sangat stabil dan seragam sepanjang tali',
      'Contoh harian yang dikenal anggota pandu adalah paracord',
    ],
    typicalUse: 'Paracord perlengkapan kemah; versi bersertifikat khusus digunakan instruktur terlatih.',
  },
];

export const ROPE_PARTS: RopePartItem[] = [
  {
    id: 'working-end',
    label: 'Ujung Kerja',
    englishName: 'Working End',
    marker: '1',
    description:
      'Bagian ujung tali yang aktif digerakkan, dililitkan, dan diselipkan ketika membentuk sebuah simpul atau ikatan.',
  },
  {
    id: 'standing-part',
    label: 'Bagian Utama Tali',
    englishName: 'Standing Part',
    marker: '2',
    description:
      'Bagian tali yang panjang dan relatif diam (tidak aktif ditekuk) selama proses pembuatan simpul, biasanya terhubung ke beban atau gulungan.',
  },
  {
    id: 'bight',
    label: 'Lengkungan Tali',
    englishName: 'Bight',
    marker: '3',
    description:
      'Tekukan tali berbentuk huruf U yang dibuat tanpa menyilangkan kedua sisi tali. Sangat sering dipakai pada Simpul Anyam dan Delapan Ganda.',
  },
  {
    id: 'loop',
    label: 'Lingkaran Tali',
    englishName: 'Loop',
    marker: '4',
    description:
      'Lingkaran penuh yang terbentuk ketika bagian tali menyilang di atas atau di bawah dirinya sendiri (crossing).',
  },
  {
    id: 'turn',
    label: 'Lilitan',
    englishName: 'Turn / Round Turn',
    marker: '5',
    description:
      'Putaran tali mengelilingi sebuah objek (tongkat, tiang, atau cincin). Satu lilitan penuh (round turn) memeluk objek sebesar 360° lebih untuk menambah gesekan.',
  },
];

export const JERAT_LESSONS: JeratLessonItem[] = [
  {
    id: 'jerat-sederhana',
    number: '01',
    title: 'Jerat Sederhana untuk Demonstrasi',
    subtitle: 'Simpul lingkar geser dasar pada batang kayu atau tiang latihan',
    summary:
      'Jerat sederhana memperlihatkan bagaimana sebuah simpul hidup membentuk kolong yang dapat mengecil mengelilingi benda mati saat bagian utama tali ditarik.',
    objectUsed: 'Tongkat kayu atau tiang latihan statis',
    points: [
      'Dibentuk dari simpul hidup (overhand slip) yang bagian lengkungannya ditarik membentuk kolong.',
      'Saat bagian utama tali (standing part) ditarik, lingkaran akan merapat erat ke permukaan tongkat latihan.',
      'Sangat bermanfaat untuk mendemonstrasikan mekanisme gesekan tali pada benda mati seperti ikatan kayu bakar atau kantong perlengkapan.',
    ],
    safetyNote:
      'Gunakan selalu benda mati (tongkat, gulungan matras, atau bundelan kayu) sebagai objek latihan. Jangan pernah mempraktikkan jerat pada tubuh manusia atau untuk perangkap hewan.',
  },
  {
    id: 'lingkaran-disesuaikan',
    number: '02',
    title: 'Lingkaran Tali yang Dapat Disesuaikan',
    subtitle: 'Mengatur besar-kecil kolong sesuai diameter benda',
    summary:
      'Lingkaran yang dapat disesuaikan memungkinkan pandu mengencangkan ikatan pada objek dengan diameter beragam tanpa perlu melepas dan mengulang simpul dari awal.',
    objectUsed: 'Gulungan matras, bundelan tongkat, atau tas perlengkapan kemah',
    points: [
      'Simpul pengatur bekerja dengan prinsip cengkeraman geser: mudah digeser dengan tangan, tetapi tertahan oleh gesekan saat mendapat tarikan.',
      'Memudahkan pengikatan barang kemah yang volumenya dapat berubah, misalnya bundelan kayu bakar atau kain terpal.',
      'Pastikan sisa ujung kerja cukup panjang (±10–15 cm) agar simpul tidak lolos saat lingkaran diperbesar.',
    ],
    safetyNote:
      'Periksa kembali kekencangan lingkaran sebelum memindahkan barang agar bundelan perlengkapan tidak terlepas di perjalanan.',
  },
  {
    id: 'jerat-lepas',
    number: '03',
    title: 'Jerat Lepas untuk Ikatan Sementara',
    subtitle: 'Ikatan cepat yang terbuka dalam satu tarikan ujung bebas',
    summary:
      'Jerat lepas menambahkan tekukan lengkungan (slipped bight) pada langkah penguncian terakhir sehingga tali tertahan rapi saat dipakai, namun langsung terurai ketika ujung bebas ditarik.',
    objectUsed: 'Tiang jemuran ringan atau pasak penanda lapangan',
    points: [
      'Ideal untuk kegiatan yang membutuhkan pembongkaran cepat, seperti jemuran pakaian kemah atau tali pembatas sementara.',
      'Tarik bagian utama tali untuk memastikan ikatan tetap stabil selama menahan beban ringan.',
      'Tarik satu kali pada ujung kerja (working end) untuk membuka seluruh ikatan tanpa meninggalkan simpul kusut.',
    ],
    safetyNote:
      'Jangan gunakan jerat lepas untuk ikatan jangka panjang atau beban berat karena tarikan tidak sengaja pada ujung bebas dapat membuka ikatan seketika.',
  },
  {
    id: 'perbedaan-lingkaran',
    number: '04',
    title: 'Perbedaan Lingkaran Geser dengan Lingkaran Tetap',
    subtitle: 'Memilih jenis lingkaran yang tepat sesuai fungsi di lapangan',
    summary:
      'Kesalahan paling umum pemula adalah menukar fungsi lingkaran geser (jerat) dengan lingkaran tetap (seperti Simpul Tiang). Memahami karakter keduanya membuat penggunaan tali jauh lebih aman dan efisien.',
    objectUsed: 'Perbandingan visual dua tongkat latihan sejajar',
    points: [
      'Lingkaran Geser (Jerat): menyempit saat ditarik — tepat untuk menjepit bundelan kayu, kantong, atau mengatur ketegangan tali tenda.',
      'Lingkaran Tetap (Fixed Loop): ukurannya tidak berubah walau ditarik — tepat untuk kolong kait pada pasak, cincin, atau menarik benda tanpa menjepitnya.',
      'Contoh Lingkaran Tetap andalan: Simpul Tiang (Bowline) dan Simpul Delapan Ganda (Figure Eight on a Bight).',
    ],
    safetyNote:
      'Selalu tanyakan terlebih dahulu sebelum menyimpul: apakah objek perlu dijepit erat (pilih lingkaran geser), atau ukurannya harus tetap terbuka (pilih lingkaran tetap)?',
  },
  {
    id: 'pengatur-ketegangan-tenda',
    number: '05',
    title: 'Penerapan Lingkaran Pengatur Ketegangan pada Tali Tenda',
    subtitle: 'Menjaga atap tenda tetap kencang saat cuaca berubah',
    summary:
      'Tali tenda sering mengendur akibat embun malam atau hujan, lalu mengencang saat panas siang hari. Dengan Simpul Pengatur Tenda (Taut-Line Hitch), ketegangan tali dapat diatur hanya dengan menggeser simpul.',
    objectUsed: 'Pasak tenda dan tali penguat atap tenda (guyline)',
    points: [
      'Lingkarkan tali dari atap tenda mengelilingi pasak yang tertancap miring 45° menjauhi tenda.',
      'Buat dua lilitan di dalam lingkaran pada bagian utama tali, lalu kunci dengan satu lilitan di luar (arah tenda).',
      'Geser simpul menjauhi pasak untuk mengencangkan atap tenda, atau geser mendekati pasak untuk melonggarkan tali.',
    ],
    safetyNote:
      'Beri penanda visual kecil (seperti pita cerah) pada tali tenda di malam hari agar anggota perkemahan tidak tersandung.',
  },
];

export const ROPE_CARE_STEPS: RopeCareStepItem[] = [
  {
    id: 'menggulung',
    title: '1. Menggulung Tali dengan Rapi',
    summary:
      'Gulungan yang benar mencegah tali melintir (kinking) dan memudahkan tali langsung dipakai saat dibutuhkan.',
    steps: [
      'Lepaskan seluruh simpul dan urai kekusutan sebelum mulai menggulung.',
      'Gunakan teknik gulungan angka delapan (Figure-8 Coil) atau gulungan melingkar searah pilinan alami tali.',
      'Ikat bagian tengah gulungan dengan sisa ujung tali atau teknik Simpul Rantai (Chain Sinnet) untuk penyimpanan sementara.',
    ],
  },
  {
    id: 'membersihkan',
    title: '2. Membersihkan Tali Setelah Kegiatan',
    summary:
      'Butiran pasir, tanah liat, dan lumpur yang menempel di sela serat dapat mengikis tali dari dalam.',
    steps: [
      'Kibaskan atau sikat lembut lumpur kering menggunakan sikat berbulu halus.',
      'Jika sangat kotor, bilas menggunakan air bersih dingin dengan sabun ringan tanpa pemutih atau deterjen keras.',
      'Hindari menyikat terlalu keras atau memeras tali dengan mesin cuci karena dapat merusak struktur pilinan/anyaman.',
    ],
  },
  {
    id: 'mengeringkan',
    title: '3. Mengeringkan dengan Benar',
    summary:
      'Kelembapan yang terperangkap menjadi penyebab utama jamur dan pelapukan pada tali serat alami.',
    steps: [
      'Bentangkan atau gantung tali secara longgar di tempat teduh yang berangin lancar.',
      'Hindari menjemur tali sintetis langsung di bawah sinar matahari terik berkepanjangan agar serat tidak getas.',
      'Jangan pernah mengeringkan tali di dekat api unggun, kompor, atau sumber panas langsung.',
    ],
  },
  {
    id: 'menyimpan',
    title: '4. Menyimpan di Tempat Aman',
    summary:
      'Penyimpanan yang baik menjaga daya tahan tali kepanduan hingga bertahun-tahun.',
    steps: [
      'Pastikan tali 100% kering sebelum dimasukkan ke dalam tas tali atau lemari perlengkapan qabilah.',
      'Simpan di ruangan kering, sejuk, dan terhindar dari sinar matahari langsung serta genangan air.',
      'Jauhkan tali dari bahan kimia (bensin, oli, asam aki, cairan pembersih) serta benda tajam.',
    ],
  },
  {
    id: 'memeriksa',
    title: '5. Memeriksa Kondisi Tali Sebelum Dipakai',
    summary:
      'Inspeksi visual dan rabaan tangan wajib dilakukan sebelum setiap latihan atau pembuatan pionering.',
    steps: [
      'Telusuri seluruh panjang tali dengan tangan untuk merasakan bagian yang menipis, kaku, menggumpal, atau terputus seratnya.',
      'Periksa tanda pelapukan (bau apek, warna kehitaman, serat mudah rontok) pada tali alami atau bagian meleleh pada tali sintetis.',
      'Segera sisihkan dan jangan gunakan tali yang rusak; ikat ujung tali yang mulai terurai dengan lilitan pengaman (whipping).',
    ],
  },
];

export const SAFETY_DISCLAIMER = {
  title: 'Peringatan Keselamatan Penting: Batasan Simpul Latihan Kepanduan',
  lead: 'Simpul latihan kepanduan pada materi ini TIDAK otomatis aman untuk panjat tebing, penyelamatan (rescue), pengangkatan beban berat, atau menopang berat tubuh manusia.',
  details: [
    'Kegiatan berisiko tinggi (seperti panjat tebing, rappelling, evakuasi vertikal, atau kerja di ketinggian) wajib menggunakan tali dan peralatan bersertifikat standar keselamatan internasional (UIAA / CE / EN), bukan tali latihan kepanduan biasa.',
    'Seluruh teknik penopangan beban manusia membutuhkan pelatihan teknis khusus, sistem pengaman ganda (backup), pemeriksaan peralatan berkala, serta pengawasan langsung instruktur berkompeten.',
    'Dalam kegiatan perkemahan Hizbul Wathan, utamakan keselamatan peserta: uji kestabilan setiap konstruksi pionering sebelum digunakan dan hindari memanjat menara tanpa pengawasan pembina.',
  ],
};

export const TALI_TEMALI_REFERENCES = [
  'Pedoman Kepanduan & Syarat Kenaikan Tingkat (SKT) Gerakan Kepanduan Hizbul Wathan',
  'The Ashley Book of Knots (Clifford W. Ashley — Standar Referensi Nomor ABOK Internasional)',
  'Scouting Pioneering & Campcraft Manuals (Standar Teknik Lashing, Wrapping, & Frapping)',
  'Panduan Keselamatan Penggunaan Tali Alam Terbuka untuk Pendidikan Kepanduan',
];
