import { LashingCatalogItem, PioneeringProjectItem } from './types';

export const LASHINGS_CATALOG: LashingCatalogItem[] = [
  {
    id: 'ikatan-palang',
    code: 'A',
    name: 'Ikatan Palang',
    internationalName: 'Square Lashing',
    primaryFunction: 'Menyatukan dua tongkat yang berpotongan membentuk sudut siku-siku (90°).',
    openingKnot: 'Simpul Pangkal (Clove Hitch) pada tongkat tegak tepat di bawah palang.',
    usesFrapping: true,
    closingKnot: 'Simpul Pangkal (Clove Hitch) pada tongkat datar/palang.',
    difficulty: 'Dasar',
    examples: [
      'Rangka rak sepatu dan rak piring perkemahan',
      'Tiang dan palang jemuran pakaian regu',
      'Rangka pagar serta meja perkemahan',
    ],
    commonMistakes: [
      'Lilitan utama (wrapping) saling bertumpuk berantakan sehingga ikatan cepat kendur.',
      'Lupa melakukan lilitan pengencang (frapping) di sela antara kedua tongkat.',
      'Simpul pangkal penutup dipasang di tongkat yang sama tanpa menarik kencang frapping terlebih dahulu.',
    ],
    stages: [
      {
        stageKey: 'awal',
        stageLabel: 'Tahap 1 · Posisi Awal',
        title: 'Posisikan dua tongkat tegak lurus (90°)',
        description:
          'Letakkan tongkat datar (palang) melintang tegak lurus di depan tongkat tegak (tiang) pada titik sambungan yang direncanakan.',
      },
      {
        stageKey: 'pembuka',
        stageLabel: 'Tahap 2 · Simpul Pembuka',
        title: 'Buat Simpul Pangkal di bawah palang',
        description:
          'Ikat Simpul Pangkal (Clove Hitch) pada tongkat tegak tepat di bawah tongkat palang. Selipkan atau pilin sisa ujung pendek agar rapi.',
      },
      {
        stageKey: 'wrapping',
        stageLabel: 'Tahap 3 · Lilitan Utama (Wrapping)',
        title: 'Lilitkan tali 3–4 putaran mengitari persilangan',
        description:
          'Bawa tali naik di depan palang, melingkari belakang tiang, turun di depan palang, lalu ke belakang tiang. Lakukan 3–4 putaran rapi sejajar: di tiang melingkar ke dalam, di palang ke luar.',
      },
      {
        stageKey: 'frapping',
        stageLabel: 'Tahap 4 · Lilitan Pengencang (Frapping)',
        title: 'Lilit kuat 2–3 kali di antara kedua tongkat',
        description:
          'Arahkan tali masuk ke celah di antara kedua batang bambu, lalu lilitkan mengelilingi ikatan utama sebanyak 2–3 kali sambil ditarik sekuat mungkin agar seluruh ikatan mengeras.',
      },
      {
        stageKey: 'penutup',
        stageLabel: 'Tahap 5 · Simpul Penutup',
        title: 'Kunci dengan Simpul Pangkal pada palang',
        description:
          'Pertahankan tarikan terakhir frapping, lalu ikat Simpul Pangkal secara rapat pada tongkat datar (palang) di dekat sambungan.',
      },
      {
        stageKey: 'hasil',
        stageLabel: 'Tahap 6 · Hasil Ikatan',
        title: 'Ikatan Palang kokoh dan presisi',
        description:
          'Tampak 3–4 lilitan utama sejajar rapi di empat sudut persilangan, terkunci oleh frapping kencang sehingga sudut 90° tidak bergoyang.',
      },
    ],
  },
  {
    id: 'ikatan-silang',
    code: 'B',
    name: 'Ikatan Silang',
    internationalName: 'Diagonal Lashing',
    primaryFunction:
      'Menyatukan dua tongkat yang bersilangan (membentuk huruf X) dan mengurangi pergeseran pada sambungan.',
    openingKnot: 'Simpul Tambat (Timber Hitch) melingkari kedua tongkat secara diagonal.',
    usesFrapping: true,
    closingKnot: 'Simpul Pangkal (Clove Hitch) pada salah satu tongkat.',
    difficulty: 'Menengah',
    examples: [
      'Penguat silang diagonal (bracing) pada rangka menara pandu',
      'Sambungan penyangga X pada kaki meja perkemahan dan gapura',
      'Menarik dan merapatkan dua batang kayu yang semula sedikit berjarak',
    ],
    commonMistakes: [
      'Mengawali dengan Simpul Pangkal bukan Simpul Tambat sehingga dua batang yang renggang tidak tertarik rapat.',
      'Jumlah lilitan di kedua arah diagonal tidak seimbang sehingga ikatan miring.',
      'Frapping terlalu longgar sehingga kedua batang masih mudah berputar.',
    ],
    stages: [
      {
        stageKey: 'awal',
        stageLabel: 'Tahap 1 · Posisi Awal',
        title: 'Silangkan dua tongkat membentuk huruf X',
        description:
          'Posisikan dua batang bambu saling bersilangan miring sesuai sudut rangka penguat yang dibutuhkan.',
      },
      {
        stageKey: 'pembuka',
        stageLabel: 'Tahap 2 · Simpul Pembuka',
        title: 'Awali dengan Simpul Tambat merangkul kedua batang',
        description:
          'Buat Simpul Tambat (Timber Hitch) melingkari kedua batang sekaligus pada sudut tumpul, lalu tarik kuat agar kedua tongkat merapat.',
      },
      {
        stageKey: 'wrapping',
        stageLabel: 'Tahap 3 · Lilitan Utama (Wrapping 2 Arah)',
        title: 'Lilitkan 3–4 kali pada kedua sumbu diagonal',
        description:
          'Lilitkan tali 3–4 kali searah diagonal pertama (mengikuti Simpul Tambat), kemudian belokkan arah dan lilitkan 3–4 kali pada sumbu diagonal kedua hingga membentuk pola X padat.',
      },
      {
        stageKey: 'frapping',
        stageLabel: 'Tahap 4 · Lilitan Pengencang (Frapping)',
        title: 'Tarik kencang 2–3 lilitan di sela kedua batang',
        description:
          'Masukkan tali di antara kedua batang tongkat untuk melilit kumpulan lilitan utama sebanyak 2–3 kali dengan tarikan kuat.',
      },
      {
        stageKey: 'penutup',
        stageLabel: 'Tahap 5 · Simpul Penutup',
        title: 'Akhiri dengan Simpul Pangkal pada salah satu batang',
        description:
          'Kunci hasil frapping menggunakan Simpul Pangkal (Clove Hitch) tepat di dekat persilangan pada salah satu tongkat.',
      },
      {
        stageKey: 'hasil',
        stageLabel: 'Tahap 6 · Hasil Ikatan',
        title: 'Ikatan Silang kaku menahan pergeseran rangka',
        description:
          'Sambungan X terkunci rapat di kedua sumbu sehingga konstruksi pionering menjadi kokoh terhadap goyangan samping.',
      },
    ],
  },
  {
    id: 'ikatan-canggah',
    code: 'C',
    name: 'Ikatan Canggah',
    internationalName: 'Shear Lashing',
    primaryFunction:
      'Menyatukan dua tongkat sejajar yang ujungnya dapat dibuka menyilang membentuk penyangga berbentuk huruf A (kaki dua).',
    openingKnot: 'Simpul Pangkal (Clove Hitch) pada salah satu tongkat.',
    usesFrapping: true,
    closingKnot: 'Simpul Pangkal (Clove Hitch) pada tongkat pasangannya.',
    difficulty: 'Dasar',
    examples: [
      'Penyangga berbentuk huruf A (A-frame) pada jemuran atau gapura',
      'Tiang penyangga palang jembatan sederhana',
      'Rangka kaki tenda atau gantungan perlengkapan kemah',
    ],
    commonMistakes: [
      'Lilitan utama (wrapping) ditarik terlalu kaku sehingga kedua kaki tongkat tidak bisa dibuka membentuk huruf A.',
      'Lilitan frapping terlalu penuh/tebal sehingga menyulitkan bukaan sudut penyangga.',
      'Jarak ikatan dari ujung atas tongkat terlalu pendek sehingga mudah terlepas.',
    ],
    stages: [
      {
        stageKey: 'awal',
        stageLabel: 'Tahap 1 · Posisi Awal',
        title: 'Sejajarkan dua tongkat berdampingan',
        description:
          'Letakkan dua batang bambu sejajar dengan ujung atas rata; beri ruang ±20–30 cm dari ujung atas untuk posisi ikatan.',
      },
      {
        stageKey: 'pembuka',
        stageLabel: 'Tahap 2 · Simpul Pembuka',
        title: 'Buat Simpul Pangkal pada salah satu tongkat',
        description:
          'Ikat Simpul Pangkal (Clove Hitch) pada tongkat pertama sebagai titik jangkar awal.',
      },
      {
        stageKey: 'wrapping',
        stageLabel: 'Tahap 3 · Lilitan Utama (Wrapping)',
        title: 'Lilitkan 6–8 putaran sejajar mengelilingi kedua tongkat',
        description:
          'Lilitkan tali mengelilingi kedua batang secara paralel sebanyak 6–8 kali. Jangan terlalu kaku agar kaki bawah masih bisa direnggangkan.',
      },
      {
        stageKey: 'frapping',
        stageLabel: 'Tahap 4 · Lilitan Pengencang (Frapping)',
        title: 'Buat 2 lilitan frapping ringan di sela tongkat',
        description:
          'Lewatkan tali di celah antara kedua tongkat sebanyak 2 kali dengan kekencangan sedang agar berfungsi sebagai engsel kokoh.',
      },
      {
        stageKey: 'penutup',
        stageLabel: 'Tahap 5 · Simpul Penutup',
        title: 'Kunci dengan Simpul Pangkal pada tongkat kedua',
        description:
          'Akhiri ikatan dengan Simpul Pangkal (Clove Hitch) pada tongkat kedua.',
      },
      {
        stageKey: 'hasil',
        stageLabel: 'Tahap 6 · Hasil Ikatan',
        title: 'Buka kaki tongkat membentuk huruf A',
        description:
          'Renggangkan bagian bawah kedua tongkat hingga terbuka membentuk kaki huruf A yang otomatis mengencangkan lilitan di bagian atas.',
      },
    ],
  },
  {
    id: 'ikatan-kaki-tiga',
    code: 'D',
    name: 'Ikatan Kaki Tiga',
    internationalName: 'Tripod Lashing',
    primaryFunction:
      'Menyatukan tiga tongkat sekaligus menjadi konstruksi berkaki tiga (tripod) yang dapat berdiri mandiri.',
    openingKnot: 'Simpul Pangkal (Clove Hitch) pada salah satu tongkat tepi.',
    usesFrapping: true,
    closingKnot: 'Simpul Pangkal (Clove Hitch) pada tongkat tepi lainnya.',
    difficulty: 'Menengah',
    examples: [
      'Rak gantung perlengkapan ringan, lentera, atau ceret/kompor lapangan',
      'Penyangga baskom cuci tangan (tempat wudhu darurat kemah)',
      'Miniatur menara pengawas dan tiang pajangan pionering',
    ],
    commonMistakes: [
      'Lilitan angka delapan terlalu ketat sehingga tongkat tengah sulit diputar saat mendirikan kaki tiga.',
      'Ketiga ujung atas tidak diberi kelonggaran jarak sehingga puncak mudah tergelincir.',
      'Frapping hanya dilakukan di satu celah, padahal tripod memiliki dua celah antar tongkat.',
    ],
    stages: [
      {
        stageKey: 'awal',
        stageLabel: 'Tahap 1 · Posisi Awal',
        title: 'Susun tiga tongkat sejajar di permukaan rata',
        description:
          'Letakkan tiga batang bambu berdampingan sejajar (bisa dengan arah pangkal berselang-seling) dengan celah sedikit longgar di antara tongkat.',
      },
      {
        stageKey: 'pembuka',
        stageLabel: 'Tahap 2 · Simpul Pembuka',
        title: 'Ikat Simpul Pangkal pada tongkat pinggir',
        description:
          'Mulai dengan Simpul Pangkal (Clove Hitch) pada tongkat paling kiri sekitar 25–30 cm dari ujung atas.',
      },
      {
        stageKey: 'wrapping',
        stageLabel: 'Tahap 3 · Lilitan Utama (Anyaman Angka 8)',
        title: 'Lilitkan berpola angka 8 bergantian pada tiga tongkat',
        description:
          'Anyam tali secara bergantian: atas tongkat 1, bawah tongkat 2, atas tongkat 3, lalu balik ke bawah tongkat 3, atas tongkat 2, bawah tongkat 1. Ulangi 4–6 putaran agak longgar.',
      },
      {
        stageKey: 'frapping',
        stageLabel: 'Tahap 4 · Lilitan Pengencang (Frapping 2 Celah)',
        title: 'Buat 2 lilitan pengencang pada kedua celah tongkat',
        description:
          'Lilitkan tali 2 kali pada celah antara tongkat 1 dan 2, kemudian lanjutkan 2 kali pada celah antara tongkat 2 dan 3.',
      },
      {
        stageKey: 'penutup',
        stageLabel: 'Tahap 5 · Simpul Penutup',
        title: 'Kunci dengan Simpul Pangkal pada tongkat tepi',
        description:
          'Tutup ikatan dengan Simpul Pangkal (Clove Hitch) pada tongkat paling kanan (atau tongkat tengah).',
      },
      {
        stageKey: 'hasil',
        stageLabel: 'Tahap 6 · Hasil Ikatan',
        title: 'Dirikan dan rentangkan ketiga kaki membentuk tripod',
        description:
          'Angkat puncak ikatan, putar tongkat tengah ke belakang dan rentangkan ketiga kaki membentuk segitiga sama sisi sehingga ikatan otomatis mengunci rapat.',
      },
    ],
  },
  {
    id: 'ikatan-sambung-tongkat',
    code: 'E',
    name: 'Ikatan Sambung Tongkat',
    internationalName: 'Round Lashing',
    primaryFunction:
      'Menyatukan dua tongkat yang sejajar dan saling bertumpang tindih untuk memperpanjang tiang.',
    openingKnot: 'Simpul Pangkal (Clove Hitch) mengelilingi salah satu tongkat.',
    usesFrapping: false,
    closingKnot: 'Simpul Pangkal (Clove Hitch) pada tongkat lainnya (tanpa frapping, diganti pasak baji bila perlu).',
    difficulty: 'Dasar',
    examples: [
      'Memperpanjang miniatur tiang bendera kepanduan',
      'Menyambung tiang utama gapura atau palang panjang pionering',
      'Memperkuat bagian tongkat yang kurang panjang pada rangka jemuran',
    ],
    commonMistakes: [
      'Hanya membuat 1 ikatan sambung (minimal wajib 2 titik ikatan terpisah di kedua ujung tumpang tindih agar tiang tidak melengkung).',
      'Tumpang tindih (overlap) terlalu pendek (ideal 1/4 hingga 1/3 panjang tongkat).',
      'Melakukan frapping yang justru memisahkan jarak antar kedua batang tongkat.',
    ],
    stages: [
      {
        stageKey: 'awal',
        stageLabel: 'Tahap 1 · Posisi Awal',
        title: 'Tumpangkan dua tongkat sejajar minimal 1/4 panjangnya',
        description:
          'Tempelkan dua batang tongkat lurus saling bertumpang tindih sejajar. Siapkan dua titik ikatan di dekat kedua ujung tumpang tindih.',
      },
      {
        stageKey: 'pembuka',
        stageLabel: 'Tahap 2 · Simpul Pembuka',
        title: 'Ikat Simpul Pangkal pada salah satu tongkat',
        description:
          'Awali ikatan dengan Simpul Pangkal (Clove Hitch) yang ketat pada salah satu batang tongkat di titik ikatan pertama.',
      },
      {
        stageKey: 'wrapping',
        stageLabel: 'Tahap 3 · Lilitan Utama (Wrapping Rapat)',
        title: 'Buat 7–10 lilitan sejajar dan sangat kencang',
        description:
          'Lilitkan tali mengelilingi kedua batang secara sangat rapat dan paralel sebanyak 7–10 putaran tanpa celah sedikit pun.',
      },
      {
        stageKey: 'frapping',
        stageLabel: 'Tahap 4 · Catatan Tanpa Frapping',
        title: 'Tidak memakai frapping (gunakan baji kayu bila perlu)',
        description:
          'Metode Ikatan Sambung Tongkat TIDAK menggunakan frapping karena frapping akan merenggangkan kedua tongkat. Untuk ekstra kencang, selipkan baji kayu kecil di bawah lilitan.',
      },
      {
        stageKey: 'penutup',
        stageLabel: 'Tahap 5 · Simpul Penutup',
        title: 'Kunci dengan Simpul Pangkal di tongkat pasangan',
        description:
          'Kunci lilitan terakhir dengan Simpul Pangkal pada tongkat sebelahnya, lalu ulangi seluruh proses pada titik ikatan kedua di ujung tumpang tindih lainnya.',
      },
      {
        stageKey: 'hasil',
        stageLabel: 'Tahap 6 · Hasil Ikatan',
        title: 'Dua titik Ikatan Sambung Tongkat yang lurus kokoh',
        description:
          'Kedua tongkat menyatu lurus menjadi satu tiang panjang yang stabil dengan dua ikatan bundar terpisah di zona tumpang tindih.',
      },
    ],
  },
  {
    id: 'ikatan-lantai',
    code: 'F',
    name: 'Ikatan Lantai',
    internationalName: 'Floor Lashing',
    primaryFunction:
      'Menghubungkan deretan tongkat sejajar secara berurutan di atas batang penyangga untuk membentuk bidang permukaan datar.',
    openingKnot: 'Simpul Pangkal (Clove Hitch) pada batang penyangga di bawah bilah pertama.',
    usesFrapping: false,
    closingKnot: 'Simpul Pangkal (Clove Hitch) pada batang penyangga setelah bilah terakhir.',
    difficulty: 'Menengah',
    examples: [
      'Permukaan daun meja perkemahan (camp table)',
      'Alas rak piring dan rak sepatu perkemahan',
      'Lantai pijakan miniatur jembatan sederhana dan lantai menara pandu',
    ],
    commonMistakes: [
      'Tali tidak ditarik ketat di setiap peralihan bilah sehingga deretan bambu lantai bergeser dan renggang.',
      'Lupa mengikat kedua sisi kanan dan kiri bilah lantai pada dua batang penyangga.',
      'Menggunakan bilah bambu yang diameternya terlalu tidak rata sehingga permukaan miring.',
    ],
    stages: [
      {
        stageKey: 'awal',
        stageLabel: 'Tahap 1 · Posisi Awal',
        title: 'Susun deretan bilah sejajar di atas batang penyangga',
        description:
          'Letakkan batang penyangga utama (stringer) mendatar, lalu susun bilah-bilah bambu lantai tegak lurus di atasnya secara berjajar.',
      },
      {
        stageKey: 'pembuka',
        stageLabel: 'Tahap 2 · Simpul Pembuka',
        title: 'Ikat Simpul Pangkal pada batang penyangga',
        description:
          'Buat Simpul Pangkal pada batang penyangga tepat di sisi luar bilah lantai pertama dengan tali panjang yang cukup untuk seluruh deretan.',
      },
      {
        stageKey: 'wrapping',
        stageLabel: 'Tahap 3 · Lilitan Utama Beruntun',
        title: 'Bawa tali naik-turun menjepit setiap bilah lantai',
        description:
          'Tarik tali naik melewati atas bilah pertama, turun ke bawah batang penyangga, lalu naik kembali melewati atas bilah kedua dan seterusnya secara beruntun dengan tarikan kuat.',
      },
      {
        stageKey: 'frapping',
        stageLabel: 'Tahap 4 · Metode Pengencangan Tanpa Frapping',
        title: 'Pengencangan langsung lewat tarikan di bawah penyangga',
        description:
          'Ikatan lantai tidak memerlukan frapping terpisah; kekencangan diperoleh dengan menarik tali kuat ke bawah penyangga setiap selesai melintasi satu bilah (atau menambah silangan kecil antar bilah).',
      },
      {
        stageKey: 'penutup',
        stageLabel: 'Tahap 5 · Simpul Penutup',
        title: 'Akhiri dengan Simpul Pangkal setelah bilah terakhir',
        description:
          'Setelah bilah terakhir terjepit kuat, ikat Simpul Pangkal pada batang penyangga, lalu lakukan ikatan serupa di sisi penyangga seberangnya.',
      },
      {
        stageKey: 'hasil',
        stageLabel: 'Tahap 6 · Hasil Ikatan',
        title: 'Permukaan lantai pionering rata dan kokoh',
        description:
          'Deretan bilah bambu tersusun rata, rapat, dan tidak mudah bergeser, siap digunakan sebagai daun meja atau alas rak perkemahan.',
      },
    ],
  },
];

export const PIONEERING_PROJECTS: PioneeringProjectItem[] = [
  {
    id: 'rak-sepatu',
    number: '01',
    name: 'Rak Sepatu',
    scaleLabel: 'Miniatur / Skala Kemah',
    difficulty: 'Dasar',
    summary:
      'Konstruksi dua tingkat sederhana untuk menata sepatu dan sandal regu agar tetap kering, bersih, dan rapi di depan tenda.',
    toolsAndMaterials: [
      '4 batang bambu tiang tegak (±60 cm)',
      '4 batang palang samping (±35 cm)',
      '4 batang palang panjang penopang alas (±90 cm)',
      '8–10 bilah bambu kecil untuk alas rak (±35 cm)',
      'Tali rami atau tali kepanduan (±12–15 meter)',
    ],
    knotsAndLashings: [
      'Simpul Pangkal (pembuka & penutup ikatan)',
      'Ikatan Palang (Square Lashing) untuk seluruh sudut rangka',
      'Ikatan Lantai (Floor Lashing) untuk bilah alas rak',
    ],
    assemblySteps: [
      'Rakit dua bingkai samping berbentuk tangga (2 tiang tegak + 2 palang samping) menggunakan Ikatan Palang.',
      'Hubungkan kedua bingkai samping menggunakan 4 palang panjang pada tingkat bawah dan atas dengan Ikatan Palang.',
      'Susun bilah-bilah bambu alas pada kedua tingkat lalu ikat rapi memakai Ikatan Lantai.',
      'Uji kerataan kaki rak di tanah datar agar tidak miring saat menampung sepatu regu.',
    ],
    safetyChecks: [
      'Pastikan tidak ada ujung belahan bambu tajam yang dapat melukai tangan.',
      'Periksa kekencangan setiap frapping pada Ikatan Palang agar rak tidak goyah.',
    ],
  },
  {
    id: 'rak-piring',
    number: '02',
    name: 'Rak Piring',
    scaleLabel: 'Miniatur / Skala Dapur Kemah',
    difficulty: 'Dasar',
    summary:
      'Rak dapur kemah berkaki penyangga A-frame dengan bilah penyaring untuk meniriskan piring, gelas, dan peralatan makan secara higienis.',
    toolsAndMaterials: [
      '4 batang bambu kaki rangka huruf A (±90 cm)',
      '2 batang palang bawah & 2 palang atas (±80 cm)',
      '10–12 bilah bambu tipis untuk tatakan peniris (±40 cm)',
      'Tali rami / tali kapas pionering (±15 meter)',
    ],
    knotsAndLashings: [
      'Simpul Pangkal (pembuka & penutup)',
      'Ikatan Canggah (Shear Lashing) untuk puncak kedua rangka A',
      'Ikatan Palang (Square Lashing) untuk palang penghubung',
      'Ikatan Lantai (Floor Lashing) untuk tatakan piring',
    ],
    assemblySteps: [
      'Buat dua rangka huruf A dari masing-masing 2 batang bambu menggunakan Ikatan Canggah di bagian puncak.',
      'Pasang palang horizontal di bagian tengah dan bawah kedua rangka A dengan Ikatan Palang.',
      'Pasang palang panjang penghubung antar kedua rangka A sehingga berdiri stabil.',
      'Ikat bilah peniris berjarak ±2 cm menggunakan Ikatan Lantai agar air cucian piring mudah menetes.',
    ],
    safetyChecks: [
      'Gunakan bambu bersih yang telah dicuci sebelum dipakai menaruh peralatan makan.',
      'Letakkan di area teduh dekat dapur lapangan yang memiliki saluran pembuangan air baik.',
    ],
  },
  {
    id: 'jemuran-pakaian',
    number: '03',
    name: 'Jemuran Pakaian',
    scaleLabel: 'Skala Regu Perkemahan',
    difficulty: 'Dasar',
    summary:
      'Konstruksi dua penyangga kaki huruf A yang dihubungkan satu palang atas panjang untuk menjemur handuk dan pakaian basah di kemah.',
    toolsAndMaterials: [
      '4 batang tongkat bambu penyangga (±150 cm)',
      '1 batang palang atas panjang (±200 cm)',
      '2 batang penguat palang bawah (±60 cm)',
      'Tali rami pionering (±15 meter) & tali jemuran tambahan (opsional)',
    ],
    knotsAndLashings: [
      'Simpul Pangkal & Simpul Dua Setengah Lilit',
      'Ikatan Canggah (Shear Lashing) untuk kedua kaki penyangga A',
      'Ikatan Palang (Square Lashing) untuk penguat bawah & palang atas',
    ],
    assemblySteps: [
      'Satukan dua pasang tongkat penyangga di bagian atas menggunakan Ikatan Canggah lalu buka membentuk huruf A.',
      'Pasang batang penguat mendatar di bagian bawah masing-masing huruf A dengan Ikatan Palang agar kaki tidak melebar.',
      'Letakkan palang panjang melintang di cekungan puncak kedua huruf A, lalu kunci dengan Ikatan Palang.',
      'Pastikan jemuran berdiri seimbang di area terbuka yang terkena sinar matahari.',
    ],
    safetyChecks: [
      'Pastikan tinggi palang cukup sehingga pakaian tidak menyentuh tanah.',
      'Sebarkan beban pakaian basah secara merata agar konstruksi tidak berat sebelah.',
    ],
  },
  {
    id: 'tiang-bendera',
    number: '04',
    name: 'Tiang Bendera',
    scaleLabel: 'Miniatur / Skala Lapangan Kemah',
    difficulty: 'Menengah',
    summary:
      'Tiang bendera kepanduan yang disambung dari beberapa tongkat lurus, ditopang pasak dan tiga tali tambang (guyline) simetris.',
    toolsAndMaterials: [
      '2–3 batang tongkat/bambu lurus (total tinggi ±3–4 meter atau versi miniatur ±1,5 meter)',
      '3 pasak kayu kokoh',
      '3 utas tali penguat (guyline) sama panjang',
      '1 tali kerekan bendera + cincin kecil di puncak tiang',
      'Tali rami untuk sambung tongkat (±10 meter)',
    ],
    knotsAndLashings: [
      'Ikatan Sambung Tongkat (Round Lashing) minimal 2 titik per sambungan',
      'Simpul Pangkal (Clove Hitch) pada titik tambatan tali guyline di tiang',
      'Simpul Pengatur Tenda (Taut-Line Hitch) pada ketiga pasak tanah',
      'Simpul Tiang / Simpul Anyam untuk tali kerekan bendera',
    ],
    assemblySteps: [
      'Sambung dua tongkat lurus dengan tumpang tindih minimal 1/4 panjang menggunakan 2 titik Ikatan Sambung Tongkat yang sangat kencang.',
      'Pasang cincin kerekan dan masukkan tali bendera di puncak tiang sebelum tiang didirikan.',
      'Ikat tiga tali guyline bersudut 120° pada 2/3 tinggi tiang menggunakan Simpul Pangkal.',
      'Dirikan tiang secara kerja sama tim, lalu tambatkan ketiga tali ke pasak tanah memakai Simpul Pengatur Tenda dan setel hingga tiang tegak lurus.',
    ],
    safetyChecks: [
      'Jauhkan lokasi pendirian tiang bendera dari kabel listrik dan dahan pohon kering.',
      'Selalu dirikan bersama minimal 3 orang (1 pemegang tiang, 2 penarik tali penyeimbang).',
    ],
  },
  {
    id: 'meja-perkemahan',
    number: '05',
    name: 'Meja Perkemahan',
    scaleLabel: 'Miniatur / Skala Regu',
    difficulty: 'Menengah',
    summary:
      'Meja makan atau meja kerja regu dengan rangka empat kaki, penguat silang diagonal, dan daun meja datar dari deretan bambu.',
    toolsAndMaterials: [
      '4 batang bambu kaki meja (±80 cm)',
      '4 batang palang atas & 2 palang bawah (±90–110 cm)',
      '2 batang penguat diagonal silang (±100 cm)',
      '12–16 bilah bambu rata untuk daun meja (±70 cm)',
      'Tali rami pionering (±25–30 meter)',
    ],
    knotsAndLashings: [
      'Ikatan Palang (Square Lashing) untuk seluruh sudut kaki & palang',
      'Ikatan Silang (Diagonal Lashing) untuk penguat silang rangka bawah',
      'Ikatan Lantai (Floor Lashing) untuk permukaan daun meja',
      'Simpul Pangkal & Simpul Tambat',
    ],
    assemblySteps: [
      'Rakit dua sisi bingkai kaki meja (2 kaki + palang atas + palang bawah) menggunakan Ikatan Palang.',
      'Hubungkan kedua bingkai dengan dua batang penyangga panjang daun meja menggunakan Ikatan Palang.',
      'Pasang dua batang penguat menyilang X di bagian tengah bawah dengan Ikatan Silang agar meja tidak bergoyang.',
      'Susun seluruh bilah daun meja secara rata lalu ikat beruntun memakai Ikatan Lantai pada kedua penyangga atas.',
    ],
    safetyChecks: [
      'Pastikan keempat kaki sejajar menyentuh tanah rata sebelum menaruh barang atau makanan.',
      'Gunakan alas kain/tikar bersih di atas daun meja bambu saat menyajikan makanan.',
    ],
  },
  {
    id: 'pagar-perkemahan',
    number: '06',
    name: 'Pagar Perkemahan',
    scaleLabel: 'Batas Kavling Kemah Regu',
    difficulty: 'Dasar',
    summary:
      'Pagar pembatas kavling kemah yang rapi dan estetik untuk menandai area tenda regu sekaligus melatih kerapian ikatan berulang.',
    toolsAndMaterials: [
      '4–6 batang tiang pancang bambu (±100 cm)',
      '4–6 batang palang mendatar (±150 cm)',
      'Batang diagonal opsional untuk pola hias X',
      'Tali rami atau tali sabut kelapa (±20 meter)',
    ],
    knotsAndLashings: [
      'Simpul Pangkal (Clove Hitch)',
      'Ikatan Palang (Square Lashing) untuk sambungan tiang dan palang datar',
      'Ikatan Silang (Diagonal Lashing) jika memakai palang hias berbentuk X',
    ],
    assemblySteps: [
      'Ukur batas kavling tenda dan tancapkan tiang-tiang bambu dengan jarak antar tiang seragam (±120–140 cm).',
      'Pasang palang datar atas dan bawah sejajar permukaan tanah menggunakan Ikatan Palang di setiap tiang.',
      'Tambahkan palang diagonal penguat di panel sudut memakai Ikatan Silang agar pagar tegak.',
      'Rapikan sisa ujung tali seluruh ikatan agar tampak seragam sepanjang kavling.',
    ],
    safetyChecks: [
      'Tancapkan tiang cukup dalam (±20 cm) atau gunakan penopang kaki jika tanah keras.',
      'Sisakan celah pintu masuk yang jelas menuju gapura kavling.',
    ],
  },
  {
    id: 'gapura-perkemahan',
    number: '07',
    name: 'Gapura Perkemahan',
    scaleLabel: 'Miniatur / Pintu Masuk Kavling',
    difficulty: 'Lanjutan',
    summary:
      'Gerbang kebanggaan pintu masuk kavling regu Hizbul Wathan yang memadukan dua tiang utama, palang papan nama, dan rangka penguat diagonal.',
    toolsAndMaterials: [
      '4 batang bambu tiang utama (2 sisi kanan, 2 sisi kiri, ±220 cm atau versi miniatur ±90 cm)',
      '4 batang palang atas & penopang papan nama (±150 cm)',
      '4 batang penguat silang diagonal (±120 cm)',
      '4 pasak & tali guyline penahan bila skala penuh',
      'Tali rami pionering (±35–40 meter)',
    ],
    knotsAndLashings: [
      'Ikatan Palang (Square Lashing) untuk palang atas dan penyangga papan nama',
      'Ikatan Silang (Diagonal Lashing) untuk rangka penguat samping & sudut',
      'Ikatan Sambung Tongkat (Round Lashing) bila memperpanjang tiang',
      'Simpul Pangkal & Simpul Pengatur Tenda untuk tali penahan',
    ],
    assemblySteps: [
      'Rakit dua menara tiang sisi kiri dan kanan (masing-masing 2 tiang dihubungkan palang & penguat silang X) memakai Ikatan Palang dan Ikatan Silang.',
      'Hubungkan bagian atas kedua menara sisi dengan dua palang melintang sejajar menggunakan Ikatan Palang.',
      'Pasang penyangga papan nama qabilah/regu di antara kedua palang atas.',
      'Dirikan gapura secara bersama-sama, lalu stabilkan dengan tali penahan ke pasak menggunakan Simpul Pengatur Tenda.',
    ],
    safetyChecks: [
      'Pastikan tinggi bukaan gerbang aman dilewati tanpa membentur kepala.',
      'Uji kekokohan tiang terhadap dorongan angin sebelum memasang papan nama.',
    ],
  },
  {
    id: 'menara-pandu',
    number: '08',
    name: 'Menara Pandu',
    scaleLabel: 'Miniatur Pionering Edukatif',
    difficulty: 'Lanjutan',
    summary:
      'Model miniatur menara pengawas berkaki tiga atau empat lengkap dengan penguat diagonal silang dan lantai anjungan sebagai puncak keterampilan pionering.',
    toolsAndMaterials: [
      '3 atau 4 batang bambu tiang utama (miniatur ±120 cm)',
      '6–8 batang palang mendatar keliling (±50–70 cm)',
      '6–8 batang penguat silang diagonal (±80 cm)',
      '8–10 bilah bambu lantai anjungan',
      'Tali rami/kapas pionering (±35–40 meter)',
    ],
    knotsAndLashings: [
      'Ikatan Kaki Tiga (Tripod Lashing) atau rangka 4 kaki dengan Ikatan Palang',
      'Ikatan Silang (Diagonal Lashing) pada setiap sisi untuk kekakuan struktur',
      'Ikatan Lantai (Floor Lashing) untuk lantai anjungan atas',
      'Simpul Pangkal & Simpul Tambat',
    ],
    assemblySteps: [
      'Rakit dua rangka sisi utama (trapesium) di atas tanah datar memakai Ikatan Palang dan penguat X memakai Ikatan Silang.',
      'Berdirikan kedua rangka sisi saling berhadapan lalu hubungkan dengan palang depan dan belakang memakai Ikatan Palang.',
      'Tambahkan penguat diagonal pada sisi depan dan belakang agar struktur benar-benar kaku (rigid).',
      'Pasang bilah lantai anjungan di tingkat atas menggunakan Ikatan Lantai dan rapikan seluruh ujung tali.',
    ],
    safetyChecks: [
      'Sangat disarankan dibuat dalam skala miniatur meja atau pajangan latihan.',
      'Menara skala penuh tidak boleh dinaiki peserta tanpa verifikasi bahan, perhitungan beban, dan pengawasan langsung pembina kompeten.',
    ],
  },
  {
    id: 'jembatan-sederhana',
    number: '09',
    name: 'Jembatan Sederhana',
    scaleLabel: 'Miniatur Jembatan Pionering',
    difficulty: 'Lanjutan',
    summary:
      'Miniatur jembatan penyangga huruf A (A-frame bridge) dengan gelagar mendatar dan susunan lantai bilah bambu yang kokoh.',
    toolsAndMaterials: [
      '4 batang bambu penyangga kaki huruf A (miniatur ±70 cm)',
      '2 batang gelagar utama memanjang (±120 cm)',
      '2 batang pegangan tangan samping (±120 cm)',
      '14–18 bilah bambu lantai jembatan (±35 cm)',
      'Tali rami pionering (±30–35 meter)',
    ],
    knotsAndLashings: [
      'Ikatan Canggah (Shear Lashing) untuk kedua penyangga ujung A-frame',
      'Ikatan Palang (Square Lashing) untuk dudukan gelagar utama dan pegangan',
      'Ikatan Lantai (Floor Lashing) untuk deretan bilah papan pijak jembatan',
      'Simpul Pangkal & Simpul Dua Setengah Lilit',
    ],
    assemblySteps: [
      'Buat dua penyangga huruf A identik menggunakan Ikatan Canggah di puncak dan palang dudukan mendatar memakai Ikatan Palang.',
      'Bentangkan dua batang gelagar sejajar menumpu pada palang kedua penyangga A, lalu kunci kuat dengan Ikatan Palang.',
      'Susun deretan bilah bambu lantai di atas kedua gelagar lalu ikat rapat menggunakan Ikatan Lantai di sisi kiri dan kanan.',
      'Pasang tali atau batang pegangan tangan (handrail) menghubungkan puncak kedua huruf A.',
    ],
    safetyChecks: [
      'Gunakan proyek ini sebagai miniatur demonstrasi teknik rekayasa pionering.',
      'Jangan gunakan jembatan latihan darurat untuk melintasi parit dalam atau arus sungai deras.',
    ],
  },
  {
    id: 'konstruksi-kaki-tiga',
    number: '10',
    name: 'Konstruksi Kaki Tiga',
    scaleLabel: 'Miniatur / Skala Lapangan',
    difficulty: 'Dasar',
    summary:
      'Struktur tripod serbaguna yang berdiri mandiri dari tiga tongkat, digunakan untuk gantungan lentera, jeriken cuci tangan, atau papan informasi regu.',
    toolsAndMaterials: [
      '3 batang tongkat/bambu sama panjang (±160 cm atau miniatur ±60 cm)',
      '3 batang palang bawah opsional untuk pengunci kaki (±70 cm)',
      '1 utas tali gantungan pendek (±60 cm)',
      'Tali rami pionering (±8–10 meter)',
    ],
    knotsAndLashings: [
      'Ikatan Kaki Tiga (Tripod Lashing) di puncak tiga tongkat',
      'Ikatan Palang (Square Lashing) jika memasang segitiga palang bawah',
      'Simpul Tiang (Bowline) atau Simpul Jangkar untuk tali gantungan di tengah puncak',
    ],
    assemblySteps: [
      'Sejajarkan tiga batang bambu sama panjang di tanah rata dengan jarak puncak seragam.',
      'Ikat puncak ketiga batang menggunakan Ikatan Kaki Tiga (anyaman angka 8 + 2 celah frapping + Simpul Pangkal penutup).',
      'Dirikan dan bentangkan ketiga kaki membentuk segitiga sama sisi hingga lilitan puncak mengunci otomatis.',
      'Pasang tali gantungan dengan Simpul Jangkar atau Simpul Tiang di puncak, dan tambahkan palang bawah bila menopang wadah air.',
    ],
    safetyChecks: [
      'Pastikan sudut bukaan ketiga kaki seimbang agar titik berat benda gantung jatuh tepat di tengah segitiga alas.',
      'Gunakan hanya untuk perlengkapan ringan seperti lentera, papan regu, atau wadah cuci tangan.',
    ],
  },
];
