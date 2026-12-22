import { KnotCatalogItem } from './types';

export const KNOTS_CATALOG: KnotCatalogItem[] = [
  // =========================================================================
  // SIMPUL DASAR (10 SIMPUL)
  // =========================================================================
  {
    id: 'simpul-mati',
    category: 'simpul-dasar',
    name: 'Simpul Mati',
    internationalName: 'Reef Knot',
    abokRef: 'ABOK #1402',
    primaryFunction: 'Mengikat bungkusan ringan',
    definition:
      'Simpul pengikat datar yang dibentuk dari dua simpul setengah berlawanan arah menggunakan dua ujung tali yang sama besar dan tidak licin.',
    difficulty: 'Dasar',
    examples: [
      'Mengikat bungkusan perlengkapan ringan atau gulungan kain',
      'Mengakhiri balutan kain segitiga (mitella) pada latihan Pertolongan Pertama (PP)',
      'Mengikat tali sepatu atau tali kantong perlengkapan kemah',
    ],
    checkPoints: [
      'Dua lengkungan saling memeluk simetris berbentuk datar (bukan miring seperti simpul nenek/granny knot).',
      'Ujung kerja dan bagian utama pada masing-masing sisi keluar bersama dari lubang lengkungan yang sama.',
      'Tidak boleh digunakan untuk menyambung dua tali bebas yang menahan beban tarik berat atau tali licin.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Siapkan dua ujung tali',
        instruction:
          'Siapkan dua ujung tali dengan ukuran diameter sama. Pada ilustrasi, tali kiri berwarna merah dan tali kanan berwarna biru agar arah gerakan mudah diikuti.',
      },
      {
        stepNumber: 2,
        title: 'Silangkan ujung kiri di atas ujung kanan',
        instruction:
          'Arahkan ujung tali kiri (merah) menyilang tepat di atas ujung tali kanan (biru) membentuk huruf X.',
      },
      {
        stepNumber: 3,
        title: 'Masukkan ujung kiri melalui persilangan',
        instruction:
          'Lilitkan ujung tali merah ke bawah lalu naik melalui persilangan pertama sehingga terbentuk setengah simpul (half knot).',
      },
      {
        stepNumber: 4,
        title: 'Silangkan kembali dengan arah sebaliknya',
        instruction:
          'Bawa ujung merah (yang kini berada di kanan) menyilang di atas ujung biru dengan arah kebalikan dari langkah pertama.',
        tip: 'Ingat kaidah: kiri di atas kanan, lalu kanan di atas kiri.',
      },
      {
        stepNumber: 5,
        title: 'Masukkan ujung tali melalui persilangan kedua',
        instruction:
          'Selipkan ujung merah masuk ke bawah lalu keluar dari lengkungan persilangan kedua sehingga kedua sisi saling mengait.',
      },
      {
        stepNumber: 6,
        title: 'Tarik kedua sisi hingga simpul rapi',
        instruction:
          'Tarik kedua sisi (masing-masing ujung bersama bagian utamanya) secara seimbang sampai simpul berbentuk datar dan simetris.',
      },
    ],
  },
  {
    id: 'simpul-hidup',
    category: 'simpul-dasar',
    name: 'Simpul Hidup',
    internationalName: 'Slip Knot',
    abokRef: 'ABOK #529',
    primaryFunction: 'Ikatan sementara yang mudah dilepas',
    definition:
      'Simpul sementara berkolong geser yang cepat dibuat dan dapat terurai seketika hanya dengan menarik ujung bebas tali.',
    difficulty: 'Dasar',
    examples: [
      'Mengikat sementara bungkusan ringan atau kantong perlengkapan',
      'Mengawali simpul rantai (Chain Sinnet) untuk merapikan tali panjang',
      'Demonstrasi prinsip lingkaran geser pada tongkat latihan',
    ],
    checkPoints: [
      'Lingkaran mengecil ketika bagian utama tali ditarik.',
      'Simpul langsung terbuka bersih tanpa tersisa bundelan ketika ujung kerja ditarik.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Bentangkan tali dengan jelas',
        instruction:
          'Siapkan seutas tali lurus; tentukan bagian ujung kerja (merah) dan bagian utama tali (biru).',
      },
      {
        stepNumber: 2,
        title: 'Buat lingkaran silang (loop)',
        instruction:
          'Tekuk bagian ujung kerja menyilang di atas bagian utama tali hingga membentuk sebuah lingkaran penuh.',
      },
      {
        stepNumber: 3,
        title: 'Bentuk lengkungan kecil (bight)',
        instruction:
          'Lipat bagian ujung kerja menjadi lengkungan kecil (bight) tanpa melepas ujung bebasnya.',
      },
      {
        stepNumber: 4,
        title: 'Dorong lengkungan melewati lingkaran',
        instruction:
          'Masukkan lengkungan tersebut dari bawah menembus ke dalam lingkaran utama sehingga menonjol keluar sebagai kolong.',
      },
      {
        stepNumber: 5,
        title: 'Kencangkan simpul di pangkal kolong',
        instruction:
          'Tarik bagian utama tali sambil menahan lengkungan agar simpul merapat rapi. Uji kemudahan buka dengan menarik ujung bebas perlahan.',
      },
    ],
  },
  {
    id: 'simpul-pangkal',
    category: 'simpul-dasar',
    name: 'Simpul Pangkal',
    internationalName: 'Clove Hitch',
    abokRef: 'ABOK #1178',
    primaryFunction: 'Mengawali dan mengakhiri ikatan',
    definition:
      'Simpul tambatan cepat pada tongkat atau tiang yang terdiri dari dua setengah lilitan bersilang yang menjepit ujung kerja di bawah persilangan.',
    difficulty: 'Dasar',
    examples: [
      'Mengawali dan mengakhiri Ikatan Palang, Ikatan Canggah, dan Ikatan Sambung Tongkat',
      'Menambatkan tali sementara pada tiang kayu atau patok kemah',
      'Memulai ikatan lantai meja pionering',
    ],
    checkPoints: [
      'Terdapat satu tali diagonal menyilang rapi di atas dua lilitan sejajar pada tongkat.',
      'Kedua sisi tali keluar dari bawah lilitan diagonal dengan arah berlawanan.',
      'Untuk pemakaian lama tanpa ikatan lanjutan, kunci ujung kerja dengan satu setengah simpul tambahan.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Siapkan tali dan tongkat',
        instruction:
          'Letakkan ujung kerja tali (merah) melintas di depan batang tongkat cokelat alami dengan panjang sisa yang cukup.',
      },
      {
        stepNumber: 2,
        title: 'Lilitkan tali pada tongkat',
        instruction:
          'Bawa ujung kerja memutar ke belakang tongkat lalu kembali ke depan membentuk satu lilitan penuh pertama.',
      },
      {
        stepNumber: 3,
        title: 'Buat lilitan kedua menyilang di atas lilitan pertama',
        instruction:
          'Arahkan ujung kerja menyilang diagonal di atas bagian utama tali, lalu putar kembali mengelilingi belakang tongkat.',
      },
      {
        stepNumber: 4,
        title: 'Masukkan ujung kerja ke bawah lilitan kedua',
        instruction:
          'Saat ujung kerja muncul kembali di depan tongkat, selipkan tepat ke bawah tali persilangan diagonal (lilitan kedua).',
      },
      {
        stepNumber: 5,
        title: 'Tarik kedua sisi tali hingga mengencang',
        instruction:
          'Tarik bagian utama (biru) dan ujung kerja (merah) secara bersamaan ke arah berlawanan agar lilitan menjepit erat tongkat.',
      },
      {
        stepNumber: 6,
        title: 'Periksa posisi kedua lilitan dan persilangannya',
        instruction:
          'Pastikan dua lilitan menempel rapat di batang tongkat dan persilangan diagonal tepat mengunci ujung kerja di tengah.',
      },
    ],
  },
  {
    id: 'simpul-jangkar',
    category: 'simpul-dasar',
    name: 'Simpul Jangkar',
    internationalName: 'Cow Hitch',
    abokRef: 'ABOK #1673',
    primaryFunction: 'Menambatkan tali pada cincin atau tongkat',
    definition:
      'Simpul tambatan simetris yang memeluk cincin, pasak, atau tongkat melalui dua lengkungan berhadapan yang terkunci oleh tarikan kedua cabang tali.',
    difficulty: 'Dasar',
    examples: [
      'Menambatkan tali pada cincin besi, pegangan ember, atau pasak',
      'Membuat tambatan tali pembatas atau gantungan lentera pada tiang',
      'Memasang tali pengikat pada tongkat tandu latihan ringan',
    ],
    checkPoints: [
      'Dua lilitan melingkari tongkat dengan satu ikat pinggang (collar) horizontal mengunci kedua ujung.',
      'Kedua cabang tali harus menerima beban seimbang agar simpul tidak bergeser.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Lipat tali membentuk lengkungan (bight)',
        instruction:
          'Tekuk bagian tengah tali membentuk lengkungan U, lalu letakkan di depan tongkat atau cincin tambatan.',
      },
      {
        stepNumber: 2,
        title: 'Bawa lengkungan melingkari belakang tongkat',
        instruction:
          'Lengkungkan bagian ujung U melewati sisi atas menuju belakang tongkat hingga muncul di sisi bawah.',
      },
      {
        stepNumber: 3,
        title: 'Buka lengkungan di depan tongkat',
        instruction:
          'Arahkan lengkungan ke depan sehingga terbentuk rongga bukaan tepat di bawah tongkat.',
      },
      {
        stepNumber: 4,
        title: 'Masukkan kedua ujung tali ke dalam lengkungan',
        instruction:
          'Lewatkan kedua cabang tali (bagian utama dan ujung kerja) bersama-sama menembus lubang lengkungan tersebut.',
      },
      {
        stepNumber: 5,
        title: 'Tarik rata hingga memeluk tongkat',
        instruction:
          'Tarik kedua cabang tali ke bawah sampai simpul merapat kencang membentuk dua lilitan simetris pada tongkat.',
      },
    ],
  },
  {
    id: 'simpul-anyam',
    category: 'simpul-dasar',
    name: 'Simpul Anyam',
    internationalName: 'Sheet Bend',
    abokRef: 'ABOK #1431',
    primaryFunction: 'Menyambung tali berbeda diameter',
    definition:
      'Simpul penyambung serbaguna yang andal untuk menyatukan dua utas tali dengan ketebalan (diameter) maupun jenis bahan yang berbeda.',
    difficulty: 'Dasar',
    examples: [
      'Menyambung tali rami tebal dengan tali kapas atau nilon yang lebih tipis',
      'Memperpanjang tali jemuran atau tali pembatas lapangan kemah',
      'Menyambung tali bendera ke bagian pengait lengkungan',
    ],
    checkPoints: [
      'Tali yang lebih tebal selalu menjadi lengkungan (bight), sedangkan tali lebih tipis yang melilit dan mengunci.',
      'Kedua ujung pendek (working ends) wajib keluar pada sisi yang sama agar sambungan stabil.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Bentuk lengkungan pada tali yang lebih besar',
        instruction:
          'Tekuk tali yang berdiameter lebih besar (biru) membentuk lengkungan huruf U yang rapi.',
      },
      {
        stepNumber: 2,
        title: 'Masukkan ujung tali kecil melalui lengkungan',
        instruction:
          'Dorong ujung tali yang lebih kecil (merah) naik dari bawah menembus bagian tengah lengkungan tali biru.',
      },
      {
        stepNumber: 3,
        title: 'Lingkarkan mengelilingi kedua sisi lengkungan',
        instruction:
          'Bawa ujung tali merah memutar ke belakang mengelilingi kedua cabang lengkungan biru secara penuh.',
      },
      {
        stepNumber: 4,
        title: 'Selipkan ujung tali kecil ke bawah talinya sendiri',
        instruction:
          'Masukkan ujung tali merah ke bawah bagian tali merah sendiri (tepat di depan lengkungan biru).',
      },
      {
        stepNumber: 5,
        title: 'Pastikan kedua ujung bebas di sisi yang sama',
        instruction:
          'Cek posisi ujung bebas merah dan ujung bebas biru: keduanya harus berada pada sisi yang sama agar simpul tidak mudah terbalik.',
      },
      {
        stepNumber: 6,
        title: 'Rapikan dan kencangkan simpul',
        instruction:
          'Tarik kedua bagian utama tali secara perlahan sambil merapikan lilitan agar tali merah menjepit lengkungan biru dengan kuat.',
      },
    ],
  },
  {
    id: 'simpul-tiang',
    category: 'simpul-dasar',
    name: 'Simpul Tiang',
    internationalName: 'Bowline',
    abokRef: 'ABOK #1010',
    primaryFunction: 'Membuat lingkaran berukuran tetap',
    definition:
      'Simpul lingkar tetap (fixed loop) yang tidak akan menyempit saat ditarik dan tetap mudah dibuka kembali setelah menahan beban.',
    difficulty: 'Dasar',
    examples: [
      'Membuat kolong kait tetap untuk menambatkan tali pada tiang atau pasak besar',
      'Mengikat ujung tali penarik peralatan kemah agar kolong tidak menjepit benda',
      'Membuat sambungan ujung tali pada tiang bendera lapangan',
    ],
    checkPoints: [
      'Diameter lingkaran tidak berubah ketika bagian utama tali ditarik kuat.',
      'Ujung kerja berada di sisi dalam lingkaran (standar Bowline) dan disarankan diberi simpul pengaman tambahan pada tali licin.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Buat lingkaran kecil pada bagian utama',
        instruction:
          'Bentuk lingkaran kecil (loop) pada bagian utama tali biru dengan sisi ujung kerja (merah) melintas di atas bagian utama.',
        tip: 'Bayangkan lingkaran kecil sebagai "lubang" dan bagian utama sebagai "batang pohon".',
      },
      {
        stepNumber: 2,
        title: 'Bentuk ukuran kolong utama yang diinginkan',
        instruction:
          'Sisakan panjang tali yang cukup pada sisi ujung kerja merah sesuai ukuran lingkaran tetap yang dibutuhkan.',
      },
      {
        stepNumber: 3,
        title: 'Masukkan ujung kerja dari bawah ke atas',
        instruction:
          'Dorong ujung kerja merah naik dari bawah menembus lubang lingkaran kecil.',
      },
      {
        stepNumber: 4,
        title: 'Lingkari belakang bagian utama tali',
        instruction:
          'Bawa ujung kerja merah memutar ke belakang bagian utama tali biru ("mengelilingi pohon").',
      },
      {
        stepNumber: 5,
        title: 'Masukkan kembali ke lubang dari atas ke bawah',
        instruction:
          'Selipkan ujung kerja merah turun kembali menembus lubang lingkaran kecil sejajar dengan bagian tali yang masuk sebelumnya.',
      },
      {
        stepNumber: 6,
        title: 'Kencangkan simpul secara seimbang',
        instruction:
          'Tahan ujung kerja bersama bagian lingkaran, lalu tarik bagian utama biru ke atas hingga leher simpul merapat rapi.',
      },
    ],
  },
  {
    id: 'simpul-delapan',
    category: 'simpul-dasar',
    name: 'Simpul Delapan',
    internationalName: 'Figure Eight Knot',
    abokRef: 'ABOK #520',
    primaryFunction: 'Membuat simpul penahan pada ujung tali',
    definition:
      'Simpul penahan (stopper knot) berbentuk angka 8 yang lebih besar, rapi, dan jauh lebih mudah dibuka setelah tertarik dibanding simpul ujung biasa.',
    difficulty: 'Dasar',
    examples: [
      'Menahan ujung tali tiang bendera agar tidak terlepas melewati katrol',
      'Penahan ujung tali pengikat tenda atau lubang grommet terpal',
      'Dasar pembentukan Simpul Delapan Ganda (Figure Eight on a Bight)',
    ],
    checkPoints: [
      'Bentuk simpul tampak simetris menyerupai angka 8 yang tebal.',
      'Sisa ujung tali di bagian akhir minimal 5–8 cm agar tidak tertarik masuk kembali.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Bentuk lengkungan awal di dekat ujung tali',
        instruction:
          'Siapkan tali dengan menyisakan ujung kerja merah sekitar 20 cm, lalu tekuk membentuk lengkungan.',
      },
      {
        stepNumber: 2,
        title: 'Silangkan ujung kerja di atas bagian utama',
        instruction:
          'Bawa ujung kerja merah menyilang di atas bagian utama biru untuk membentuk setengah putaran pertama.',
      },
      {
        stepNumber: 3,
        title: 'Putar ujung kerja ke belakang bagian utama',
        instruction:
          'Teruskan ujung kerja merah melingkar ke belakang bagian utama biru sehingga terbentuk dua lengkungan berlawanan.',
      },
      {
        stepNumber: 4,
        title: 'Masukkan ujung kerja melalui lingkaran pertama',
        instruction:
          'Dorong ujung kerja merah dari atas ke bawah masuk menembus lubang lingkaran pertama.',
      },
      {
        stepNumber: 5,
        title: 'Tarik rata hingga berbentuk angka delapan',
        instruction:
          'Tarik ujung kerja merah dan bagian utama biru perlahan agar simpul membentuk angka 8 yang padat dan rapi.',
      },
    ],
  },
  {
    id: 'simpul-ujung-tali',
    category: 'simpul-dasar',
    name: 'Simpul Ujung Tali',
    internationalName: 'Overhand Knot',
    abokRef: 'ABOK #514',
    primaryFunction: 'Membuat penahan sederhana',
    definition:
      'Simpul paling dasar dan ringkas yang menjadi penahan sederhana di ujung tali atau pengunci tambahan setelah simpul utama.',
    difficulty: 'Dasar',
    examples: [
      'Mencegah ujung tali yang terurai keluar dari lubang kecil sementara waktu',
      'Simpul pengaman tambahan (stopper) di ujung bebas tali setelah membuat simpul lain',
      'Membuat simpul pegangan sederhana pada tali latihan',
    ],
    checkPoints: [
      'Berbentuk satu bundelan kecil yang rapi.',
      'Mudah mengeras bila terkena beban berat, sehingga untuk kebutuhan berulang lebih baik memilih Simpul Delapan.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Siapkan ujung tali',
        instruction:
          'Pegang tali dengan menyisakan ujung kerja merah sekitar 10–15 cm.',
      },
      {
        stepNumber: 2,
        title: 'Bentuk satu lingkaran silang',
        instruction:
          'Tekuk ujung kerja merah menyilang di atas bagian utama biru membentuk sebuah lingkaran bulat.',
      },
      {
        stepNumber: 3,
        title: 'Masukkan ujung kerja melalui lubang lingkaran',
        instruction:
          'Selipkan ujung kerja merah dari belakang menembus bagian tengah lingkaran keluar ke depan.',
      },
      {
        stepNumber: 4,
        title: 'Tarik hingga kencang dan rapi',
        instruction:
          'Tarik ujung merah dan bagian utama biru ke arah berlawanan hingga terbentuk bundelan penahan sederhana.',
      },
    ],
  },
  {
    id: 'simpul-tambat',
    category: 'simpul-dasar',
    name: 'Simpul Tambat',
    internationalName: 'Timber Hitch',
    abokRef: 'ABOK #1665',
    primaryFunction: 'Menambatkan tali pada batang kayu',
    definition:
      'Simpul tambatan sementara yang mencengkeram batang kayu atau bambu semakin kuat saat ditarik, serta sering digunakan untuk mengawali Ikatan Silang.',
    difficulty: 'Dasar',
    examples: [
      'Mengawali pembuatan Ikatan Silang (Diagonal Lashing) pada persilangan bambu',
      'Menambatkan dan menyeret batang kayu atau bambu pionering di lapangan',
      'Mengikat bundelan kayu bakar kering di perkemahan',
    ],
    checkPoints: [
      'Minimal terdapat 3 lilitan penuh ujung kerja melilit dirinya sendiri (bukan melilit bagian utama).',
      'Sangat mudah dilepas begitu tarikan pada bagian utama dihentikan.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Lingkarkan tali mengelilingi batang kayu',
        instruction:
          'Bawa ujung kerja merah memutar satu kali mengelilingi batang kayu atau bambu cokelat alami.',
      },
      {
        stepNumber: 2,
        title: 'Silangkan ujung kerja di bawah bagian utama',
        instruction:
          'Lewatkan ujung kerja merah memeluk bagian utama biru agar terbentuk lengkungan awal.',
      },
      {
        stepNumber: 3,
        title: 'Lilitkan ujung kerja mengelilingi dirinya sendiri',
        instruction:
          'Putar ujung kerja merah melilit bagian talinya sendiri ke arah dalam lengkungan sebanyak 3 kali berturut-turut.',
        tip: 'Pastikan lilitan dilakukan pada batang tali ujung kerja sendiri, minimal 3 lilitan.',
      },
      {
        stepNumber: 4,
        title: 'Rapikan susunan tiga lilitan di sisi batang',
        instruction:
          'Atur ketiga lilitan agar sejajar rapi menempel di permukaan kayu dan tidak bertumpuk acak.',
      },
      {
        stepNumber: 5,
        title: 'Tarik bagian utama untuk mengunci tambatan',
        instruction:
          'Tarik bagian utama biru menjauh dari kayu hingga lilitan terjepit erat di antara batang kayu dan tali.',
      },
    ],
  },
  {
    id: 'simpul-dua-setengah-lilit',
    category: 'simpul-dasar',
    name: 'Simpul Dua Setengah Lilit',
    internationalName: 'Two Half Hitches',
    abokRef: 'ABOK #1710',
    primaryFunction: 'Menambatkan tali pada tiang',
    definition:
      'Simpul tambatan yang cepat, kuat, dan mudah disesuaikan, terdiri dari satu lilitan pada tiang yang dikunci oleh dua setengah lilitan pada bagian utama tali.',
    difficulty: 'Dasar',
    examples: [
      'Menambatkan tali jemuran atau tali pembatas lapangan pada tiang',
      'Mengikat tali penguat sudut tenda ke pasak atau cincin tambatan',
      'Tambatan cepat yang tetap mudah dibuka setelah terbebani',
    ],
    checkPoints: [
      'Kedua setengah lilitan dibuat searah sehingga membentuk simpul pangkal yang melilit bagian utama tali.',
      'Untuk beban yang lebih sering bergerak, tambahkan satu putaran penuh pada tiang (Round Turn and Two Half Hitches).',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Lingkarkan tali mengelilingi tiang',
        instruction:
          'Bawa ujung kerja merah memutar mengelilingi tiang kayu hingga kembali sejajar di sisi bagian utama biru.',
      },
      {
        stepNumber: 2,
        title: 'Buat setengah lilitan pertama',
        instruction:
          'Silangkan ujung kerja merah di atas bagian utama biru, lalu masukkan ke bawah dan keluar melalui celah yang terbentuk.',
      },
      {
        stepNumber: 3,
        title: 'Rapatkan setengah lilitan pertama',
        instruction:
          'Geser setengah lilitan pertama mendekati tiang agar tambatan mulai tertahan.',
      },
      {
        stepNumber: 4,
        title: 'Buat setengah lilitan kedua dengan arah sama',
        instruction:
          'Ulangi gerakan melilitkan ujung kerja merah di atas bagian utama biru dengan arah yang sama, lalu selipkan ke dalam celah kedua.',
      },
      {
        stepNumber: 5,
        title: 'Kencangkan dan rapatkan kedua lilitan',
        instruction:
          'Tarik ujung kerja merah dan bagian utama biru hingga kedua setengah lilitan duduk rapat mengunci di batang tali utama.',
      },
    ],
  },

  // =========================================================================
  // SIMPUL LANJUTAN (10 SIMPUL)
  // =========================================================================
  {
    id: 'simpul-anyam-berganda',
    category: 'simpul-lanjutan',
    name: 'Simpul Anyam Berganda',
    internationalName: 'Double Sheet Bend',
    abokRef: 'ABOK #1434',
    primaryFunction: 'Menyambung tali dengan tambahan lilitan',
    definition:
      'Pengembangan dari Simpul Anyam dengan dua kali lilitan tali kecil mengelilingi lengkungan tali besar untuk menambah keamanan pada tali licin, basah, atau perbedaan diameter yang mencolok.',
    difficulty: 'Menengah',
    examples: [
      'Menyambung tali rami tebal dengan tali nilon tipis yang licin',
      'Menyambung tali basah saat kegiatan perkemahan di musim hujan',
      'Memperpanjang tali bentangan terpal yang harus tetap kencang',
    ],
    checkPoints: [
      'Terdapat dua lilitan sejajar tali kecil yang menjepit lengkungan tali besar.',
      'Kedua ujung bebas keluar pada sisi yang sama untuk menjaga stabilitas sambungan.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Bentuk lengkungan pada tali lebih besar',
        instruction:
          'Tekuk tali berdiameter lebih besar (biru) membentuk lengkungan huruf U yang rapi.',
      },
      {
        stepNumber: 2,
        title: 'Masukkan ujung tali kecil menembus lengkungan',
        instruction:
          'Masukkan ujung tali kecil (merah) dari bawah ke atas melewati bagian tengah lengkungan tali biru.',
      },
      {
        stepNumber: 3,
        title: 'Buat lilitan penuh pertama mengelilingi lengkungan',
        instruction:
          'Putar ujung tali merah mengelilingi belakang kedua cabang lengkungan biru lalu selipkan ke bawah bagian talinya sendiri.',
      },
      {
        stepNumber: 4,
        title: 'Tambahkan lilitan kedua sejajar di sampingnya',
        instruction:
          'Jangan langsung kencangkan; putar kembali ujung tali merah satu kali lagi mengelilingi belakang kedua cabang lengkungan biru.',
      },
      {
        stepNumber: 5,
        title: 'Kunci kembali di bawah bagian talinya sendiri',
        instruction:
          'Selipkan ujung tali merah kembali ke bawah batang tali merah sendiri tepat sejajar di sebelah lilitan pertama.',
      },
      {
        stepNumber: 6,
        title: 'Rapikan kedua lilitan dan kencangkan',
        instruction:
          'Pastikan dua lilitan sejajar rapi tanpa tumpang tindih, lalu tarik kedua bagian utama tali hingga mengunci kuat.',
      },
    ],
  },
  {
    id: 'simpul-delapan-ganda',
    category: 'simpul-lanjutan',
    name: 'Simpul Delapan Ganda',
    internationalName: 'Figure Eight on a Bight',
    abokRef: 'ABOK #1047',
    primaryFunction: 'Membuat lingkaran tetap pada bagian tali',
    definition:
      'Simpul lingkar tetap (fixed loop) yang dibentuk langsung dari lengkungan ganda tali (bight), memiliki kekuatan tinggi, struktur rapi, dan mudah diperiksa secara visual.',
    difficulty: 'Menengah',
    examples: [
      'Membuat kolong kait tetap pada ujung atau bagian tengah tali bentangan kemah',
      'Menggantung lentera, jeriken air ringan, atau peralatan tenda pada kait',
      'Membuat titik sambungan tetap yang tidak menyempit saat ditarik',
    ],
    checkPoints: [
      'Alur dua utas tali berjalan sejajar (dressed neatly) tanpa saling melintir di dalam angka 8.',
      'Lingkaran tetap kokoh dan tidak bergeser saat ditarik.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Lipat tali membentuk lengkungan ganda (bight)',
        instruction:
          'Lipat bagian tali sehingga dua untai sejajar (merah di sisi lengkungan ujung dan biru di sisi bagian utama) membentuk huruf U panjang.',
      },
      {
        stepNumber: 2,
        title: 'Buat putaran awal menyilang di atas',
        instruction:
          'Bawa puncak lengkungan (ujung U) menyilang di atas kedua untai bagian utama membentuk lingkaran.',
      },
      {
        stepNumber: 3,
        title: 'Putar puncak lengkungan ke belakang batang ganda',
        instruction:
          'Lanjutkan memutar puncak lengkungan ke belakang kedua untai bagian utama hingga membentuk pola angka 8 terbuka.',
      },
      {
        stepNumber: 4,
        title: 'Masukkan puncak lengkungan ke dalam lubang',
        instruction:
          'Dorong puncak lengkungan dari depan menembus lubang lingkaran pertama keluar ke arah sebaliknya.',
      },
      {
        stepNumber: 5,
        title: 'Rapikan alur paralel dan kencangkan',
        instruction:
          'Susun kedua untai sejajar rapi tanpa menyilang liar, lalu tarik kolong dan bagian utama hingga simpul angka 8 ganda mengunci padat.',
      },
    ],
  },
  {
    id: 'simpul-kembar',
    category: 'simpul-lanjutan',
    name: 'Simpul Kembar',
    internationalName: "Fisherman's Knot",
    abokRef: 'ABOK #1414',
    primaryFunction: 'Menyambung dua tali kecil',
    definition:
      'Simpul penyambung yang terdiri dari dua simpul ujung tali (overhand knot) yang masing-masing melingkari batang tali pasangannya lalu merapat saling mengunci.',
    difficulty: 'Menengah',
    examples: [
      'Menyambung dua tali kecil, tali pancing latihan, atau tali paracord tipis',
      'Menyambung tali licin berukuran sama yang mudah terlepas jika memakai simpul biasa',
      'Membuat sambungan gelang tali atau kalung peluit kepanduan',
    ],
    checkPoints: [
      'Kedua simpul ujung bertemu saling menempel rapat dan simetris saat bagian utama ditarik.',
      'Sisakan ujung bebas cukup panjang agar tidak tergelincir masuk ke dalam simpul.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Sejajarkan dua ujung tali berlawanan arah',
        instruction:
          'Letakkan tali merah dan tali biru saling bertumpang tindih sejajar dengan ujung kerja mengarah berlawanan.',
      },
      {
        stepNumber: 2,
        title: 'Buat simpul ujung tali merah melingkari tali biru',
        instruction:
          'Lilitkan ujung kerja tali merah mengelilingi batang tali biru membentuk satu simpul ujung tali (overhand knot).',
      },
      {
        stepNumber: 3,
        title: 'Kencangkan simpul pertama pada tali biru',
        instruction:
          'Rapatkan simpul merah hingga memeluk batang tali biru namun masih dapat digeser.',
      },
      {
        stepNumber: 4,
        title: 'Buat simpul ujung tali biru melingkari tali merah',
        instruction:
          'Pada sisi seberangnya, lilitkan ujung kerja tali biru mengelilingi batang tali merah membentuk simpul ujung kedua.',
      },
      {
        stepNumber: 5,
        title: 'Kencangkan simpul kedua pada tali merah',
        instruction:
          'Rapatkan simpul biru pada batang tali merah dengan posisi menghadap simpul pertama.',
      },
      {
        stepNumber: 6,
        title: 'Tarik kedua tali utama hingga kedua simpul bertemu',
        instruction:
          'Tarik bagian utama tali merah dan biru ke arah berlawanan hingga kedua simpul bergeser dan terkunci rapat di tengah.',
      },
    ],
  },
  {
    id: 'simpul-nelayan-ganda',
    category: 'simpul-lanjutan',
    name: 'Simpul Nelayan Ganda',
    internationalName: "Double Fisherman's Knot",
    abokRef: 'ABOK #1415',
    primaryFunction: 'Menyambung tali dengan lilitan ganda',
    definition:
      'Versi yang jauh lebih kuat dari Simpul Kembar karena menggunakan dua lilitan ganda (strangle/double overhand) pada masing-masing sisi sehingga tidak mudah meleset.',
    difficulty: 'Lanjutan',
    examples: [
      'Membuat lingkaran tali Prusik (Prusik loop) untuk demonstrasi simpul gesek',
      'Menyambung dua tali sintetis licin seperti nilon atau paracord secara permanen',
      'Sambungan tali penanda lapangan yang tidak boleh kendur',
    ],
    checkPoints: [
      'Di satu sisi tampak empat lilitan sejajar rapi, dan di sisi sebaliknya tampak dua bentuk huruf X simetris.',
      'Simpul ini sangat kuat mengunci dan sulit dibuka kembali setelah mendapat tarikan besar.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Sejajarkan dua ujung tali lebih panjang',
        instruction:
          'Tumpangkan ujung tali merah dan biru berlawanan arah dengan panjang tumpang tindih sekitar 25–30 cm.',
      },
      {
        stepNumber: 2,
        title: 'Buat dua lilitan tali merah mengelilingi tali biru',
        instruction:
          'Putar ujung kerja merah sebanyak DUA kali melingkari batang tali biru membentuk huruf X di sisi depan.',
      },
      {
        stepNumber: 3,
        title: 'Masukkan ujung merah menembus kedua lilitan',
        instruction:
          'Selipkan ujung merah masuk dari belakang melewati rongga kedua lilitan tersebut, lalu rapatkan membentuk simpul ganda pertama.',
      },
      {
        stepNumber: 4,
        title: 'Buat dua lilitan tali biru mengelilingi tali merah',
        instruction:
          'Di sisi seberangnya, putar ujung kerja biru sebanyak DUA kali melingkari batang tali merah secara simetris.',
      },
      {
        stepNumber: 5,
        title: 'Selipkan ujung biru menembus kedua lilitannya',
        instruction:
          'Masukkan ujung biru menembus rongga dua lilitannya dan rapatkan membentuk simpul ganda kedua.',
      },
      {
        stepNumber: 6,
        title: 'Tarik kedua bagian utama hingga mengunci simetris',
        instruction:
          'Tarik kedua bagian utama tali agar dua simpul ganda bergeser saling bertemu rapat di tengah membentuk dua X yang serasi.',
      },
    ],
  },
  {
    id: 'simpul-erat',
    category: 'simpul-lanjutan',
    name: 'Simpul Erat',
    internationalName: 'Sheepshank',
    abokRef: 'ABOK #1152',
    primaryFunction: 'Memendekkan tali untuk latihan ringan',
    definition:
      'Simpul tradisional kepanduan untuk memendekkan seutas tali yang terlalu panjang tanpa harus memotongnya, khusus untuk latihan ringan dengan tegangan stabil.',
    difficulty: 'Menengah',
    examples: [
      'Memendekkan tali jemuran atau pembatas lapangan latihan tanpa memotong tali',
      'Demonstrasi keterampilan tradisional pengelolaan panjang tali di kelas',
      'Menghindari sementara bagian tali latihan yang terkelupas ringan (khusus demonstrasi)',
    ],
    checkPoints: [
      'Hanya stabil selama tali tetap dalam kondisi tegang; dapat terurai jika mendadak kendur.',
      'Dilarang keras digunakan untuk beban berat atau keselamatan manusia.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Lipat tali membentuk pola huruf S atau Z',
        instruction:
          'Tekuk bagian tengah tali membentuk dua lengkungan (bight) berlawanan arah sehingga terdapat tiga jalur tali sejajar di tengah.',
      },
      {
        stepNumber: 2,
        title: 'Buat setengah lilitan (half hitch) di ujung kiri',
        instruction:
          'Pada tali utama sisi kiri (merah), bentuk satu lingkaran setengah lilitan di dekat lengkungan kiri.',
      },
      {
        stepNumber: 3,
        title: 'Kunci lengkungan kiri dengan setengah lilitan',
        instruction:
          'Masukkan lengkungan kiri ke dalam setengah lilitan tersebut lalu tarik perlahan hingga menjepit lehernya.',
      },
      {
        stepNumber: 4,
        title: 'Buat setengah lilitan di ujung kanan',
        instruction:
          'Pada tali utama sisi kanan (biru), bentuk setengah lilitan serupa di dekat lengkungan kanan.',
      },
      {
        stepNumber: 5,
        title: 'Kunci lengkungan kanan dengan setengah lilitan',
        instruction:
          'Masukkan lengkungan kanan melalui setengah lilitan kanan dan tarik perlahan agar leher lengkungan terjepit.',
      },
      {
        stepNumber: 6,
        title: 'Jaga tegangan merata pada ketiga jalur tengah',
        instruction:
          'Tarik kedua ujung utama tali agar ketiga batang sejajar di tengah sama tegang dan kedua pengunci duduk simetris.',
      },
    ],
  },
  {
    id: 'simpul-kursi',
    category: 'simpul-lanjutan',
    name: 'Simpul Kursi',
    internationalName: 'Bowline on a Bight',
    abokRef: 'ABOK #1080',
    primaryFunction: 'Membentuk dua lingkaran tetap',
    definition:
      'Simpul di bagian tengah tali (tanpa perlu memakai ujung tali) yang menghasilkan dua lingkaran berukuran tetap yang sejajar dan tidak menyempit.',
    difficulty: 'Lanjutan',
    examples: [
      'Membentuk dua kolong tetap di tengah bentangan tali untuk gantungan perlengkapan kemah',
      'Demonstrasi distribusi beban dua titik pada peralatan latihan kepanduan',
      'Latihan penguasaan simpul lingkar ganda tingkat lanjut',
    ],
    checkPoints: [
      'Kedua lingkaran dapat diatur besarnya sebelum dikencangkan, lalu terkunci tetap setelah dirapatkan.',
      'Untuk latihan kepanduan saja; tidak boleh menggantikan harnes bersertifikat untuk menopang manusia.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Lipat bagian tengah tali membentuk bight panjang',
        instruction:
          'Tekuk bagian tengah tali menjadi lengkungan ganda (merah dan biru sejajar) sepanjang sekitar 50–60 cm.',
      },
      {
        stepNumber: 2,
        title: 'Buat lingkaran kecil dengan untai ganda',
        instruction:
          'Tekuk untai ganda tersebut membentuk satu lingkaran kecil di bagian pangkal, seperti langkah awal Simpul Tiang.',
      },
      {
        stepNumber: 3,
        title: 'Masukkan puncak lengkungan dari bawah ke atas',
        instruction:
          'Dorong puncak lengkungan (ujung bight) naik menembus lubang lingkaran kecil dari bawah ke atas.',
      },
      {
        stepNumber: 4,
        title: 'Buka puncak lengkungan dan tarik ke bawah',
        instruction:
          'Rentangkan puncak lengkungan sehingga cukup lebar, lalu lipat turun melewati bagian bawah kedua kolong besar yang menggantung.',
      },
      {
        stepNumber: 5,
        title: 'Tarik puncak lengkungan naik ke leher simpul',
        instruction:
          'Lanjutkan membawa lengkungan tersebut naik ke belakang hingga duduk tepat memeluk leher (standing parts) di bagian atas simpul.',
      },
      {
        stepNumber: 6,
        title: 'Rapikan dan kencangkan kedua lingkaran tetap',
        instruction:
          'Atur keseimbangan ukuran dua lingkaran besar, lalu tarik bagian utama tali ke atas hingga ikat leher mengunci kuat.',
      },
    ],
  },
  {
    id: 'simpul-pengatur-tenda',
    category: 'simpul-lanjutan',
    name: 'Simpul Pengatur Tenda',
    internationalName: 'Taut-Line Hitch',
    abokRef: 'ABOK #1855',
    primaryFunction: 'Mengatur ketegangan tali tenda',
    definition:
      'Simpul geser pengatur tegangan yang dapat digeser naik-turun sepanjang tali utama untuk mengencangkan atau melonggarkan tali pasak tenda.',
    difficulty: 'Menengah',
    examples: [
      'Mengikat tali penguat atap tenda (guyline) ke pasak tanah',
      'Mengatur ketegangan tali bentangan terpal atau flysheet saat cuaca berubah',
      'Mengikat barang di atas rak agar tali dapat dikencangkan kembali bila mengendur',
    ],
    checkPoints: [
      'Dua lilitan pertama dibuat di dalam lingkaran, lalu satu lilitan pengunci dibuat di luar lingkaran (ke arah tenda).',
      'Simpul dapat digeser dengan tangan, tetapi langsung mencengkeram ketika atap tenda menarik tali.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Lingkarkan tali mengelilingi pasak tenda',
        instruction:
          'Bawa ujung kerja merah memutar pasak tenda (cokelat) yang tertancap miring, lalu arahkan sejajar bagian utama biru.',
      },
      {
        stepNumber: 2,
        title: 'Buat lilitan pertama di dalam lingkaran',
        instruction:
          'Lilitkan ujung kerja merah satu kali mengelilingi bagian utama biru mengarah ke dalam (menuju pasak).',
      },
      {
        stepNumber: 3,
        title: 'Tambahkan lilitan kedua di dalam lingkaran',
        instruction:
          'Buat lilitan kedua yang rapat tepat di sebelah lilitan pertama masih di sisi dalam lingkaran.',
      },
      {
        stepNumber: 4,
        title: 'Bawa ujung kerja ke luar di atas kedua lilitan',
        instruction:
          'Arahkan ujung kerja merah melintas keluar (menuju arah tenda) melewati atas dua lilitan dalam tersebut.',
      },
      {
        stepNumber: 5,
        title: 'Buat satu setengah lilitan pengunci di luar',
        instruction:
          'Lingkarkan ujung merah satu kali di luar pada bagian utama biru dengan arah yang sama, lalu selipkan ke dalam celah pengunci.',
      },
      {
        stepNumber: 6,
        title: 'Uji geser untuk mengatur ketegangan',
        instruction:
          'Rapatkan lilitan, lalu geser simpul menjauhi pasak untuk mengencangkan tali tenda dan geser mendekati pasak untuk melonggarkan.',
      },
    ],
  },
  {
    id: 'simpul-prusik',
    category: 'simpul-lanjutan',
    name: 'Simpul Prusik',
    internationalName: 'Prusik Knot',
    abokRef: 'ABOK #1763',
    primaryFunction: 'Membentuk simpul gesek untuk demonstrasi',
    definition:
      'Simpul gesek (friction hitch) dua arah yang dibuat menggunakan lingkaran tali lebih kecil (tali Prusik) melilit tali utama berdiameter lebih besar.',
    difficulty: 'Lanjutan',
    examples: [
      'Demonstrasi prinsip simpul gesek: meluncur bebas saat dipegang, tetapi mengunci kuat saat lingkaran ditarik',
      'Menggantung lentera atau perlengkapan ringan di sepanjang tali bentangan tenda (ridgeline) agar posisinya bisa digeser',
      'Mengencangkan posisi terpal/flysheet di sepanjang tali utama kemah',
    ],
    checkPoints: [
      'Diameter tali Prusik harus lebih kecil (±60–75%) dibanding diameter tali utama agar daya cengkeram optimal.',
      'Tiga lilitan penuh tersusun sejajar rapi tanpa tumpang tindih dengan satu jembatan melintang di tengah.',
      'Khusus untuk demonstrasi & perlengkapan ringan; bukan pengganti pelatihan vertikal bersertifikat.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Siapkan lingkaran tali Prusik dan tali utama',
        instruction:
          'Gunakan lingkaran tali merah berdiameter lebih kecil dan bentangkan tali utama biru berdiameter lebih besar secara lurus.',
      },
      {
        stepNumber: 2,
        title: 'Bentuk lilitan pertama seperti Simpul Jangkar',
        instruction:
          'Letakkan puncak lingkaran merah di belakang tali utama biru, lalu masukkan ujung lingkaran bawah menembus puncak lingkaran.',
      },
      {
        stepNumber: 3,
        title: 'Buat lilitan kedua di bagian dalam',
        instruction:
          'Bawa ujung lingkaran bawah kembali memutar belakang tali utama biru lalu masukkan lagi menembus bagian dalam lingkaran puncak.',
      },
      {
        stepNumber: 4,
        title: 'Buat lilitan ketiga agar cengkeraman kuat',
        instruction:
          'Ulangi satu putaran lagi menembus bagian dalam lingkaran puncak sehingga terbentuk tiga lilitan penuh (enam garis paralel).',
      },
      {
        stepNumber: 5,
        title: 'Susun seluruh lilitan sejajar tanpa saling silang',
        instruction:
          'Rapikan keenam garis lilitan agar duduk berdampingan simetris di kanan dan kiri jembatan pengikat tengah.',
      },
      {
        stepNumber: 6,
        title: 'Uji fungsi geser dan kunci pada tali utama',
        instruction:
          'Pegang lilitannya untuk menggeser sepanjang tali biru, lalu tarik ujung bawah lingkaran merah untuk melihat simpul langsung mencengkeram erat.',
      },
    ],
  },
  {
    id: 'simpul-rantai',
    category: 'simpul-lanjutan',
    name: 'Simpul Rantai',
    internationalName: 'Chain Sinnet',
    abokRef: 'ABOK #2868',
    primaryFunction: 'Merapikan tali secara sementara',
    definition:
      'Rangkaian anyaman lengkungan beruntun menyerupai mata rantai yang memendekkan tali panjang agar rapi dibawa dan dapat terurai utuh hanya dengan sekali tarik.',
    difficulty: 'Dasar',
    examples: [
      'Merapikan tali kepanduan atau tali tenda yang panjang agar tidak kusut di dalam tas',
      'Memendekkan sementara tali gantungan atau tali bendera cadangan',
      'Hiasan tali kepanduan yang tetap mudah diurai kapan saja',
    ],
    checkPoints: [
      'Seluruh mata rantai berukuran seragam dan mengarah ke satu sisi yang sama.',
      'Ketika ujung kerja dilepas dari mata rantai terakhir lalu ditarik, seluruh rantai terbuka mulus.',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Awali dengan Simpul Hidup (Slip Knot)',
        instruction:
          'Buat sebuah Simpul Hidup di dekat salah satu ujung tali hingga terbentuk kolong pertama.',
      },
      {
        stepNumber: 2,
        title: 'Tarik lengkungan baru melewati kolong pertama',
        instruction:
          'Masukkan jari melalui kolong pertama, ambil bagian utama tali biru, lalu tarik membentuk lengkungan (mata rantai) kedua.',
      },
      {
        stepNumber: 3,
        title: 'Rapatkan mata rantai sebelumnya',
        instruction:
          'Kencangkan sedikit mata rantai pertama agar menahan pangkal mata rantai kedua secara rapi.',
      },
      {
        stepNumber: 4,
        title: 'Ulangi secara beruntun hingga tali memendek',
        instruction:
          'Teruskan menarik lengkungan baru melalui kolong sebelumnya secara bergantian hingga seluruh tali membentuk rantai seragam.',
      },
      {
        stepNumber: 5,
        title: 'Kunci mata rantai terakhir dengan ujung tali',
        instruction:
          'Masukkan ujung akhir tali menembus mata rantai terakhir agar rantai tidak terurai sendiri selama disimpan.',
      },
    ],
  },
  {
    id: 'simpul-turki',
    category: 'simpul-lanjutan',
    name: 'Simpul Turki',
    internationalName: "Turk's Head Knot",
    abokRef: 'ABOK #1278',
    primaryFunction: 'Membuat cincin setangan leher dan hiasan',
    definition:
      'Simpul anyaman cincin tanpa ujung terlihat (berpola over-under bergantian) yang populer dalam kepanduan sebagai cincin setangan leher (woggle/hasduk) maupun hiasan tongkat.',
    difficulty: 'Lanjutan',
    examples: [
      'Membuat cincin setangan leher (ring hasduk) khas pandu Hizbul Wathan',
      'Hiasan pegangan tongkat pandu agar nyaman digenggam dan tampak rapi',
      'Kerajinan gelang dan gantungan kunci kepanduan',
    ],
    checkPoints: [
      'Setiap persilangan mengikuti pola bergantian ketat: atas – bawah – atas – bawah (over-under).',
      'Untuk cincin hasduk tebal, alur tali dapat digandakan (2–3 kali mengikuti jalur yang sama).',
    ],
    steps: [
      {
        stepNumber: 1,
        title: 'Lilitkan tali membentuk dua putaran silang',
        instruction:
          'Lilitkan tali merah mengelilingi dua jari atau tabung latihan sebanyak dua kali hingga terbentuk persilangan huruf X di sisi depan.',
      },
      {
        stepNumber: 2,
        title: 'Bentuk pola atas-bawah pertama pada persilangan',
        instruction:
          'Bawa ujung kerja menyilang di atas jalur kanan lalu masuk ke bawah jalur kiri di sisi depan tabung latihan.',
      },
      {
        stepNumber: 3,
        title: 'Putar ke sisi belakang membentuk lengkungan balik',
        instruction:
          'Arahkan ujung kerja memutar ke sisi belakang tabung dengan menyilang diagonal berlawanan.',
      },
      {
        stepNumber: 4,
        title: 'Anyam melintasi depan mengikuti pola bergantian',
        instruction:
          'Kembalikan ujung kerja ke depan dan anyam bergantian (atas – bawah – atas) menembus jalur tengah hingga terbentuk cincin 3-bight dasar.',
      },
      {
        stepNumber: 5,
        title: 'Ikuti alur tali sejajar untuk menggandakan ketebalan',
        instruction:
          'Jalankan ujung kerja menelusuri tepat di sebelah jalur awal sebanyak 2 kali putaran penuh agar cincin menjadi tebal dan rapat.',
      },
      {
        stepNumber: 6,
        title: 'Rapikan tegangan dan sembunyikan kedua ujung',
        instruction:
          'Kencangkan anyaman sedikit demi sedikit memutar cincin, lalu potong rapi dan selipkan kedua ujung di bagian dalam cincin hasduk.',
      },
    ],
  },
];
