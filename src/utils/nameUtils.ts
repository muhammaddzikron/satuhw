/**
 * Utility functions for formatting Indonesian and general member names cleanly.
 * Capitalizes names to Proper / Title Case, deduplicates glitch repeated names,
 * standardizes academic / religious honorifics, and strips junk strings.
 */

const ACADEMIC_DEGREE_MAP: Record<string, string> = {
  's.pd': 'S.Pd.',
  's.pd.': 'S.Pd.',
  's.pd.i': 'S.Pd.I.',
  's.pd.i.': 'S.Pd.I.',
  'm.pd': 'M.Pd.',
  'm.pd.': 'M.Pd.',
  'm.pd.i': 'M.Pd.I.',
  'm.pd.i.': 'M.Pd.I.',
  's.ag': 'S.Ag.',
  's.ag.': 'S.Ag.',
  'm.ag': 'M.Ag.',
  'm.ag.': 'M.Ag.',
  's.h': 'S.H.',
  's.h.': 'S.H.',
  's.h.i': 'S.H.I.',
  's.h.i.': 'S.H.I.',
  'm.h': 'M.H.',
  'm.h.': 'M.H.',
  's.kom': 'S.Kom.',
  's.kom.': 'S.Kom.',
  'm.kom': 'M.Kom.',
  'm.kom.': 'M.Kom.',
  's.sos': 'S.Sos.',
  's.sos.': 'S.Sos.',
  'm.si': 'M.Si.',
  'm.si.': 'M.Si.',
  's.si': 'S.Si.',
  's.si.': 'S.Si.',
  's.t': 'S.T.',
  's.t.': 'S.T.',
  'm.t': 'M.T.',
  'm.t.': 'M.T.',
  's.e': 'S.E.',
  's.e.': 'S.E.',
  'm.m': 'M.M.',
  'm.m.': 'M.M.',
  's.ked': 'S.Ked.',
  's.ked.': 'S.Ked.',
  's.pt': 'S.Pt.',
  's.pt.': 'S.Pt.',
  's.farm': 'S.Farm.',
  's.farm.': 'S.Farm.',
  'ph.d': 'Ph.D.',
  'ph.d.': 'Ph.D.',
  'b.sc': 'B.Sc.',
  'b.sc.': 'B.Sc.',
  'm.sc': 'M.Sc.',
  'm.sc.': 'M.Sc.',
  'm.kes': 'M.Kes.',
  'm.kes.': 'M.Kes.',
  'm.hum': 'M.Hum.',
  'm.hum.': 'M.Hum.',
  'lc': 'Lc.',
  'lc.': 'Lc.'
};

const HONORIFICS_PREFIX_MAP: Record<string, string> = {
  'dr': 'Dr.',
  'dr.': 'Dr.',
  'drs': 'Drs.',
  'drs.': 'Drs.',
  'dra': 'Dra.',
  'dra.': 'Dra.',
  'ir': 'Ir.',
  'ir.': 'Ir.',
  'prof': 'Prof.',
  'prof.': 'Prof.',
  'h': 'H.',
  'h.': 'H.',
  'hj': 'Hj.',
  'hj.': 'Hj.',
  'kh': 'KH.',
  'kh.': 'KH.',
  'k.h': 'K.H.',
  'k.h.': 'K.H.'
};

const SPECIAL_WORDS: Record<string, string> = {
  'hw': 'HW',
  'muh': 'Muh.',
  'sd': 'SD',
  'smp': 'SMP',
  'sma': 'SMA',
  'smk': 'SMK',
  'mi': 'MI',
  'mts': 'MTs',
  'ma': 'MA',
  'ptma': 'PTMA',
  'kwarda': 'Kwarda',
  'kwarwil': 'Kwarwil',
  'dan': 'dan',
  'bin': 'bin',
  'binti': 'binti'
};

/**
 * Format any person/member name into clean, standardized title case.
 * e.g.:
 * - "ZAKARIA zakaria" -> "Zakaria"
 * - "wildan samudra nur mahdi" -> "Wildan Samudra Nur Mahdi"
 * - "HANA EKA N HANA EKA N" -> "Hana Eka N."
 * - "Muhammad Zainuri Fatakh, S.H.I., M.Pd" -> "Muhammad Zainuri Fatakh, S.H.I., M.Pd."
 * - "Umma Rizqi Marfu&#039;ah" -> "Umma Rizqi Marfu'ah"
 */
export function toProperName(name?: string): string {
  if (!name || typeof name !== 'string') return '';

  let str = name
    .replace(/&#039;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();

  if (!str) return '';

  // Ignore default placeholders
  const lower = str.toLowerCase();
  if (lower === 'tanpa nama' || lower === '-' || lower === 'null' || lower === 'undefined') {
    return str;
  }

  // Remove email artifacts attached to names (e.g. "Aan Taufiq akuaan28@gmail.com")
  str = str.replace(/\s+[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi, '');
  // Remove numbers attached at end of names (e.g. "Bagus Aji23" -> "Bagus Aji", "Kartikalitha 17" -> "Kartikalitha")
  str = str.replace(/([a-zA-Z]{2,})\d+\b/g, '$1');
  // Remove trailing dashes or unwanted punctuation at boundaries
  str = str.replace(/^[\s\-_,.]+|[\s\-_,.]+$/g, '');

  if (!str) return '';

  // Separate title parts after comma
  const parts = str.split(',');
  const mainPart = parts[0].trim();
  const degreeTokens = parts.slice(1).map(p => p.trim()).filter(Boolean);

  // Tokenize main name
  const rawWords = mainPart.split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return '';

  // Remove immediate consecutive duplicates ("priyatno priyatno" -> "priyatno")
  const deduped: string[] = [];
  for (let i = 0; i < rawWords.length; i++) {
    const cur = rawWords[i];
    const next = rawWords[i + 1];
    if (next && cur.toLowerCase() === next.toLowerCase()) {
      continue;
    }
    deduped.push(cur);
  }

  // Remove full repeated patterns (e.g. "HANA EKA N HANA EKA N" -> "Hana Eka N")
  let cleanWords = deduped;
  const half = Math.floor(cleanWords.length / 2);
  if (cleanWords.length >= 4 && cleanWords.length % 2 === 0) {
    const firstHalf = cleanWords.slice(0, half).map(w => w.toLowerCase()).join(' ');
    const secondHalf = cleanWords.slice(half).map(w => w.toLowerCase()).join(' ');
    if (firstHalf === secondHalf) {
      cleanWords = cleanWords.slice(0, half);
    }
  } else if (cleanWords.length === 3 && cleanWords[0].toLowerCase() === cleanWords[2].toLowerCase()) {
    cleanWords = cleanWords.slice(0, 2);
  }

  const capitalizeSingleWord = (word: string, isFirstWord: boolean): string => {
    if (!word) return '';
    const cleanWord = word.trim();
    const wordLower = cleanWord.toLowerCase();

    // Check prefix honorifics
    if (HONORIFICS_PREFIX_MAP[wordLower]) {
      return HONORIFICS_PREFIX_MAP[wordLower];
    }

    // Check special acronyms / conjunctions
    if (SPECIAL_WORDS[wordLower]) {
      if ((wordLower === 'dan' || wordLower === 'bin' || wordLower === 'binti') && !isFirstWord) {
        return wordLower;
      }
      return SPECIAL_WORDS[wordLower];
    }

    // Check standalone single letter initials (e.g. "N" -> "N.", "S" -> "S.", "M." -> "M.")
    if (/^[a-zA-Z]\.?$/.test(cleanWord)) {
      return cleanWord.toUpperCase().replace(/\.?$/, '.');
    }

    // Check apostrophe names (e.g. "Marfu'ah", "Syafi'i", "Ma'ruf", "D'costa")
    if (cleanWord.includes("'")) {
      return cleanWord.split("'").map((part, pIdx) => {
        if (!part) return '';
        if (pIdx === 0) return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
        return part.charAt(0).toLowerCase() + part.slice(1).toLowerCase();
      }).join("'");
    }

    // Check hyphenated names (e.g. "Al-Farisi", "Nur-Aini")
    if (cleanWord.includes("-")) {
      return cleanWord.split("-").map(part => {
        if (!part) return '';
        return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
      }).join("-");
    }

    return cleanWord.charAt(0).toUpperCase() + cleanWord.slice(1).toLowerCase();
  };

  const formattedMainWords = cleanWords.map((w, idx) => capitalizeSingleWord(w, idx === 0));
  const formattedMain = formattedMainWords.join(' ');

  if (degreeTokens.length === 0) {
    return formattedMain;
  }

  // Format academic degrees
  const formattedDegrees = degreeTokens.map(deg => {
    const dLower = deg.toLowerCase().replace(/\s+/g, '');
    if (ACADEMIC_DEGREE_MAP[dLower]) {
      return ACADEMIC_DEGREE_MAP[dLower];
    }
    // Fallback standardizing individual dot-separated letters
    return deg.trim();
  });

  return `${formattedMain}, ${formattedDegrees.join(', ')}`;
}

const EMAIL_DERIVATION_NAME_LEXICON = new Set<string>([
  'aan','abdul','abdullah','abu','achmad','adam','ade','adi','adit','aditya','adnan','afif','afifah','agung','agus','agustin','ahmad','aisyah','ajeng','aji','akbar','akhmad','alam','al','aldi','alfi','alfian','alfikri','ali','alif','alya','amalia','amanah','amin','aminah','amir','amira','ananda','andi','andika','andra','andre','andri','anggara','anggi','anggraini','ani','anik','anis','anisa','annisa','anton','antoni','anwar','april','aprilia','ardan','ardhi','ardi','ardiansyah','ardina','ardini','arfin','arga','ari','arie','arief','arif','arifin','arina','aris','arjun','arman','arsyad','arum','asep','asih','asri','astuti','atika','aulia','awal','awan','ayu','azhar','aziz','azizah','azka','azmi',
  'bagas','bagus','bahar','bahtiar','bambang','bangkit','baskoro','basuki','batuta','bayu','bella','berliana','bima','bintang','budi','budiman','bunga','burhan',
  'cahaya','cahya','cahyo','candra','chandra','choirul','choirun','cinta','citra',
  'dafa','daffa','damar','danang','dani','danu','darma','darmawan','darwis','daud','dedi','dedy','defa','deni','deny','desi','desy','devi','devina','dewi','diah','dian','diana','didik','dika','dimas','dina','dinda','dini','dita','doni','dwi','dyah',
  'edi','edy','eka','eko','el','elfath','elsa','ely','ema','endah','endang','eni','enny','erika','erin','erma','erna','erwin','ervin','eva','evi',
  'fachri','fadhil','fadhila','fadil','fadilah','fadli','fahmi','fahri','faisal','fajar','fakhrudin','farah','farhan','farid','farida','faris','fariz','fatah','fath','fatimah','fatma','fatmawati','fauzan','fauzi','fauziah','fazlur','febri','febriana','febriani','ferdi','feri','ferry','fika','fikri','firdaus','firman','fitra','fitri','fitria','fitriani','fitriyani','fuad',
  'galang','galih','ganang','gandi','ghani','ghifari','gibran','gilang','gina','gita','guntur','gunawan','gus','gusti',
  'habib','habibi','hadi','hafidz','hafiz','haikal','hakim','halim','halimah','hamdan','hamid','hamzah','hana','handayani','hanif','hanifah','hanny','hardi','hari','haris','hariyanto','hartati','hartono','haryadi','haryanto','hasan','hasanah','hasyim','hayati','hayuni','helmi','hendra','hendri','hendro','heni','henny','hera','heri','herlina','herman','hermawan','heru','hidayah','hidayat','hikmah','hilman','hud','huda','husain','husna','husni',
  'ibnu','ibrahim','ica','ida','idris','ifah','ihsan','ika','ikhsan','ikhwan','ilham','ilyas','imam','iman','imron','ina','indah','indra','indri','indriani','indriyani','ines','intan','iqbal','ira','irfan','irfani','irma','irwan','irwanto','is','isa','iskandar','islami','ismail','isni','isti','istiqomah','iswati','ita','ivan','izza',
  'jafar','jaka','jalal','jamal','jamil','jamila','jani','jannah','jauhari','jihan','joko','joni','juan','juli','jumadi','junaedi','junaidi',
  'kamal','kamil','karim','karimah','karina','kartika','kasim','khalid','khansa','khairul','khatimah','kholid','kholifah','kholil','kholis','khoir','khoirul','khoirun','khusnul','komala','komarudin','krisna','kurnia','kurniawan','kusuma','kusumo',
  'laela','laila','laili','latif','latifah','leni','lenny','lestari','lia','lian','liana','lilis','lina','linda','lintang','lisa','livia','lugas','lukman','luqman','lutfi','lutfiah','luthfi','luvita',
  'maftuh','maharani','mahmud','makmun','malik','mansur','mardiana','maria','marfuah','marina','marisa','maruf','maryam','masduki','maulana','maulida','maulidia','mawar','maya','mega','mei','melati','melisa','mia','miftah','miftahul','mila','mira','misbah','mochamad','mohamad','mohammad','muamar','muchamad','mufid','muhamad','muhammad','muh','muhsin','muhtar','mujahid','mukhlis','mukhtar','mulia','mulyadi','mulyani','mulyono','munir','murti','muslim','muslimah','mustofa','mutia','mutiara','muzaki',
  'nabila','nada','nadia','nadifa','nadya','nafis','nafisah','naila','nanda','nani','nanik','nasrudin','nasrullah','naufal','naura','nayla','nazar','nia','niken','nikmah','nila','nina','ningrum','ningsih','nisa','nisrina','nita','nofita','noor','nova','novi','novia','novita','nugraha','nugroho','nur','nuraini','nurhaliza','nurhidayah','nurhidayat','nurlaila','nurma','nurroini','nurul','nurya',
  'oktavia','oktaviani','oktoriza','olivia','omar','opan',
  'pamungkas','panji','paramesthi','pasya','patria','permadi','permata','pertiwi','prabawati','prabowo','pramono','pramudya','prasetio','prasetya','prasetyo','pratama','priyanto','priyatno','puji','pujianto','puput','purnama','purnomo','purwanti','purwanto','puryadi','puspa','puspita','putra','putri','putro',
  'qomar','qori','qurrota',
  'rachma','rachman','rachmat','radit','raditya','rafi','rafiq','rafli','rahayu','rahma','rahman','rahmansyah','rahmat','rahmawati','raihan','raisa','raja','rakha','rama','ramadhan','ramadhani','ramdan','ramdani','rangga','rani','rasyid','ratih','ratna','ratnasari','rauf','rayhan','refi','regina','rendra','rendy','reni','renny','restu','retiana','retno','reza','ria','rian','riana','rianto','ridha','ridho','ridwan','rifai','rifki','rifqi','rika','riki','riko','rina','rini','rio','risma','riska','riski','risna','rita','riyan','riyadi','riyanto','rizal','rizka','rizki','rizky','robbi','robi','rochim','rofiq','rohmad','rohman','rohmat','rohmah','rohmani','roihan','roland','roni','rosa','rosita','rosyid','roy','rudi','rudianto','rukmana','rumandang','rusdi','ruslan','rustam','ryan',
  'sabar','sabrina','saddam','sadiq','saeful','safira','safitri','sahara','said','saiful','sakti','salam','saleh','salim','salma','salman','salsa','salsabila','samsul','samsung','sandi','sandra','sani','santosa','santoso','saputra','saputri','sarah','sari','sartika','sasmita','satria','satrio','saadah','sekar','selamet','selvi','sendi','septi','septian','septiani','setiadi','setiawan','setiyawan','setyawan','shafa','sholeh','sholehah','sholihah','sholikhah','siddiq','sidiq','sigit','silvi','silvia','sinta','sintia','siska','siti','slamet','sofia','sofyan','soleh','solihin','soni','sri','subagyo','subekti','subhan','suci','sucipto','sudrajat','sugeng','sugiarto','sugiyanto','suherman','sukma','sukron','sulaiman','sulistyo','sulistiyowati','sumarno','sumarni','sumardi','sunardi','sunarto','supriyadi','supriyanto','suradi','surya','suryadi','suryani','suryanto','suryo','susanti','susanto','susila','susilo','sutrisno','suwandi','suwarno','suyanto','syafa','syafi','syafii','syafiq','syahputra','syahrul','syaiful','syaifudin','syamsudin','syamsul','syarif','syarifah','syarifudin','syifa',
  'tari','tarik','tarisa','taufik','taufiq','tegar','teguh','tiara','tika','tina','tini','tio','tirta','titi','titin','tito','tomi','tommy','toni','tony','totok','tri','trisno','tulus','tuti',
  'ufa','ulfa','ulfah','ulil','ulya','umar','ummi','umma','usman','utama','utami','utomo',
  'vera','vina','vivi',
  'wahid','wahyu','wahyudi','wahyuni','wahyuningsih','waluyo','wanda','wardani','wati','wawan','wening','wibisono','wibowo','widi','widia','widodo','widya','widyastuti','wijaya','wijayanto','wildan','wina','winda','windi','wira','wirawan','wisnu','wulan','wulandari',
  'yahya','yani','yanti','yaqub','yasin','yasmin','yati','yoga','yogi','yohanes','yuda','yudha','yudi','yuli','yulia','yuliana','yuliani','yulianto','yuni','yuniar','yunita','yunus','yusuf','yusron',
  'zahra','zahro','zainal','zainuddin','zainul','zainuri','zakaria','zaki','zakiyah','zaky','zidni','zidny','zuhri','zulfa','zulfikar','zulkarnain'
]);

const SHORT_FIRST_NAMES = new Set<string>([
  'aan','ade','adi','aji','ali','ani','ari','ayu','dwi','eka','eko','eni','ida','ika','ina','ita','nur','sri','tri','ufa','umi'
]);

export function isPlaceholderMemberName(name?: string | null): boolean {
  if (!name || typeof name !== 'string') return true;
  const norm = name.trim().toLowerCase().replace(/\s+/g, ' ');
  return (
    !norm ||
    norm === 'anggota hw' ||
    norm === 'tanpa nama' ||
    norm === '-' ||
    norm === 'null' ||
    norm === 'undefined'
  );
}

export function buildMemberNameVocabulary(names: Array<string | undefined | null>): Set<string> {
  const vocab = new Set<string>();
  for (const raw of names) {
    if (isPlaceholderMemberName(raw)) continue;
    const cleaned = String(raw || '')
      .toLowerCase()
      .replace(/[^a-z\s]/g, ' ')
      .trim();
    for (const w of cleaned.split(/\s+/)) {
      if (w.length >= 3) vocab.add(w);
    }
  }
  return vocab;
}

function segmentAlphaTokenForEmailName(token: string, extraVocab?: Set<string>): string[] {
  const lower = token.toLowerCase();
  if (lower.length <= 3) return [lower];
  const hasWord = (w: string) => EMAIL_DERIVATION_NAME_LEXICON.has(w) || Boolean(extraVocab && extraVocab.has(w));
  if (hasWord(lower)) return [lower];

  const n = lower.length;
  const dp: Array<{ score: number; parts: string[] } | null> = new Array(n + 1).fill(null);
  dp[0] = { score: 0, parts: [] };

  for (let i = 0; i < n; i++) {
    const cur = dp[i];
    if (!cur) continue;
    for (let j = i + 2; j <= n; j++) {
      const sub = lower.slice(i, j);
      if (hasWord(sub)) {
        const bonus = sub.length * sub.length - 1;
        const candScore = cur.score + bonus;
        const prevBest = dp[j];
        if (!prevBest || candScore > prevBest.score) {
          dp[j] = { score: candScore, parts: [...cur.parts, sub] };
        }
      }
    }
    if (i >= 3 && i === n - 1 && cur.parts.length > 0) {
      const candScore = cur.score + 0.5;
      const prevBest = dp[n];
      if (!prevBest || candScore > prevBest.score) {
        dp[n] = { score: candScore, parts: [...cur.parts, lower.slice(i)] };
      }
    }
  }

  if (dp[n] && dp[n]!.parts.length >= 2) {
    return dp[n]!.parts;
  }

  for (let len = Math.min(n - 3, 12); len >= 3; len--) {
    const head = lower.slice(0, len);
    const tail = lower.slice(len);
    const strongHead = len >= 4 ? hasWord(head) : (SHORT_FIRST_NAMES.has(head) && tail.length >= 5);
    if (strongHead && /[aeiouy]/.test(tail)) {
      return [head, ...segmentAlphaTokenForEmailName(tail, extraVocab)];
    }
  }

  for (let len = Math.min(n - 3, 12); len >= 4; len--) {
    const tail = lower.slice(n - len);
    const head = lower.slice(0, n - len);
    if (hasWord(tail) && /[aeiouy]/.test(head)) {
      return [head, tail];
    }
  }

  return [lower];
}

export function deriveNameFromEmail(email?: string | null, extraVocab?: Set<string>): string {
  if (!email || typeof email !== 'string' || !email.includes('@')) return '';
  let local = email.split('@')[0].trim();
  if (!local || /^(member_|user_|participant_)\d*/i.test(local)) return '';

  local = local.split('+')[0];
  local = local.replace(/([a-z])([A-Z])/g, '$1 $2');
  local = local.replace(/[._-]+/g, ' ').replace(/\d+/g, ' ').replace(/[^a-zA-Z\s]/g, ' ').trim();
  if (!local) return '';

  const rawTokens = local.split(/\s+/).filter(Boolean);
  const parts: string[] = [];
  for (const t of rawTokens) {
    const segs = segmentAlphaTokenForEmailName(t, extraVocab);
    for (const s of segs) {
      if (!s) continue;
      if (s.length === 1) {
        parts.push(s.toUpperCase());
      } else {
        parts.push(s.charAt(0).toUpperCase() + s.slice(1).toLowerCase());
      }
    }
  }

  const joined = parts.join(' ').trim();
  return joined || '';
}

export function resolveMemberDisplayName(
  rawName?: string | null,
  email?: string | null,
  extraVocab?: Set<string>
): string {
  if (!isPlaceholderMemberName(rawName)) {
    const formatted = toProperName(rawName || undefined);
    return formatted || String(rawName || '').trim();
  }
  const derived = deriveNameFromEmail(email, extraVocab);
  if (derived) return derived;
  return 'Anggota HW';
}

/**
 * Proper-cases an entire list of users and ensures no duplicate objects or corrupted fields.
 * Only replaces placeholder names ('Anggota HW' / empty) using the owner's email address;
 * all existing real member names are preserved.
 */
export function sanitizeMemberList<T extends { namaLengkap?: string; nama?: string; email?: string; _needsEmailNameResolution?: boolean }>(list: T[]): T[] {
  if (!Array.isArray(list)) return [];
  const extraVocab = buildMemberNameVocabulary(
    list.map(item => (item?._needsEmailNameResolution ? '' : (item?.namaLengkap || item?.nama)))
  );
  return list.map(item => {
    if (!item) return item;
    const rawName = item._needsEmailNameResolution ? '' : (item.namaLengkap || item.nama);
    const resolvedName = resolveMemberDisplayName(rawName, item.email, extraVocab);
    return {
      ...item,
      namaLengkap: resolvedName,
      ...(item.nama ? { nama: resolvedName } : {})
    };
  });
}
