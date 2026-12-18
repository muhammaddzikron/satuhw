import assert from 'node:assert/strict';
import { convertSandi, getReferenceRows } from '../src/utils/sandi/algorithms';
import { SANDI_CATALOG } from '../src/utils/sandi/encyclopedia';
import { SandiId } from '../src/utils/sandi/types';

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
}

// 1. Verify catalog count = 22 and excludes Morse & Semaphore
test('Catalog contains exactly 22 ciphers without Morse or Semaphore', () => {
  assert.equal(SANDI_CATALOG.length, 22);
  const ids = SANDI_CATALOG.map((c) => c.id);
  assert.equal(new Set(ids).size, 22);
  assert.ok(!ids.some((id) => id.includes('morse') || id.includes('semafor')));
});

// 2. Empty input safety for all 22 ciphers
test('Empty input never throws and returns empty output for all 22 ciphers', () => {
  for (const meta of SANDI_CATALOG) {
    const enc = convertSandi(meta.id, '', 'encode');
    const dec = convertSandi(meta.id, '', 'decode');
    assert.equal(enc.output, '', `Expected empty encode for ${meta.id}`);
    assert.equal(dec.output, '', `Expected empty decode for ${meta.id}`);
  }
});

// 3. Specific spot-checks from Master Prompt
test('Sandi AZ maps A->Z, B->Y, C->X, D->W and round-trips mixed case/punctuation', () => {
  assert.equal(convertSandi('az', 'ABCD', 'encode').output, 'ZYXW');
  const sample = 'Pandu HW 1918, Maju!';
  const enc = convertSandi('az', sample, 'encode').output;
  assert.equal(convertSandi('az', enc, 'decode').output, sample);
});

test('Sandi Caesar default shift 3 and custom shifts 1-25 round-trip', () => {
  assert.equal(convertSandi('caesar', 'ABC', 'encode').output, 'DEF');
  const sample = 'Salam Pandu HW 2026!';
  for (let shift = 1; shift <= 25; shift++) {
    const enc = convertSandi('caesar', sample, 'encode', { caesarShift: shift }).output;
    const dec = convertSandi('caesar', enc, 'decode', { caesarShift: shift }).output;
    assert.equal(dec, sample, `Caesar shift ${shift} failed round-trip`);
  }
});

test('Sandi Terbalik reverses each word (PANDU -> UDNAP) and round-trips', () => {
  assert.equal(convertSandi('terbalik', 'PANDU', 'encode').output, 'UDNAP');
  const sample = 'Pandu HW, Maju Terus!';
  const enc = convertSandi('terbalik', sample, 'encode').output;
  assert.equal(convertSandi('terbalik', enc, 'decode').output, sample);
});

test('Sandi Angka maps HW -> 8-23 and separates words with /', () => {
  assert.equal(convertSandi('angka', 'HW', 'encode').output, '8-23');
  assert.equal(convertSandi('angka', 'AB CD', 'encode').output, '1-2 / 3-4');
  assert.equal(convertSandi('angka', '1-2 / 3-4', 'decode').output, 'AB CD');
});

test('Sandi Geser round-trips with custom key shifts', () => {
  const sample = 'Fastabiqul Khairat 100%';
  const enc = convertSandi('geser', sample, 'encode', { geserShift: 11 }).output;
  assert.equal(convertSandi('geser', enc, 'decode', { geserShift: 11 }).output, sample);
});

test('Sandi Nomor round-trips across all 3 patterns', () => {
  for (const nomorPattern of ['telepon', 'nol', 'seratus'] as const) {
    const enc = convertSandi('nomor', 'SIAP SEDIA', 'encode', { nomorPattern }).output;
    const dec = convertSandi('nomor', enc, 'decode', { nomorPattern }).output;
    assert.equal(dec, 'SIAP SEDIA', `Nomor pattern ${nomorPattern} failed`);
  }
});

test('Sandi Baca round-trips all 4 patterns (zigzag, vertikal, horizontal, spiral) on single char, word, and long sentence', () => {
  const inputs = ['A', 'PANDU', 'SEDIKIT BICARA BANYAK BEKERJA 1918!'];
  for (const bacaPattern of ['zigzag', 'vertikal', 'horizontal', 'spiral'] as const) {
    for (const text of inputs) {
      for (const bacaCols of [3, 4, 5]) {
        const enc = convertSandi('baca', text, 'encode', { bacaPattern, bacaCols }).output;
        const dec = convertSandi('baca', enc, 'decode', { bacaPattern, bacaCols }).output;
        assert.equal(dec, text, `Baca ${bacaPattern} cols=${bacaCols} failed on "${text}"`);
      }
    }
  }
});

test('Sandi Koordinat round-trips 5x6 and 6x5 losslessly, and 5x5 maps I/J consistently', () => {
  const fullAlpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const koordinatSize of ['5x6', '6x5'] as const) {
    const enc = convertSandi('koordinat', fullAlpha, 'encode', { koordinatSize }).output;
    const dec = convertSandi('koordinat', enc, 'decode', { koordinatSize }).output;
    assert.equal(dec, fullAlpha, `Koordinat ${koordinatSize} failed full A-Z round-trip`);
  }
  const enc5x5 = convertSandi('koordinat', 'PANDU', 'encode', { koordinatSize: '5x5' }).output;
  assert.equal(convertSandi('koordinat', enc5x5, 'decode', { koordinatSize: '5x5' }).output, 'PANDU');
});

test('Sandi Matematika round-trips all 4 operations including negative subtraction results', () => {
  const sample = 'HIZBUL WATHAN';
  for (const matematikaOp of ['tambah', 'kurang', 'kali', 'persamaan'] as const) {
    const opts = { matematikaOp, matematikaKey: 12, matematikaMul: 3 };
    const enc = convertSandi('matematika', sample, 'encode', opts).output;
    const dec = convertSandi('matematika', enc, 'decode', opts).output;
    assert.equal(dec, sample, `Matematika ${matematikaOp} failed`);
  }
});

test('All token/visual alphabet ciphers round-trip full A-Z including J and Q', () => {
  const tokenCiphers: SandiId[] = [
    'kotak1',
    'kotak2',
    'kotak3',
    'pigpen',
    'simbol',
    'rumput',
    'gambar',
    'kimia',
    'peluit',
    'cahaya',
  ];
  const sample = 'THE QUICK BROWN FOX JUMPS OVER LAZY DOG';
  for (const id of tokenCiphers) {
    const enc = convertSandi(id, sample, 'encode').output;
    assert.ok(enc.length > 0, `Empty encode output for ${id}`);
    const dec = convertSandi(id, enc, 'decode').output;
    assert.equal(dec, sample, `Full A-Z round-trip failed for ${id}`);
  }
});

test('Sandi Cermin round-trips in both modes', () => {
  const sample = 'SATU HW JATENG!';
  for (const cerminMode of ['visual', 'balik_baris'] as const) {
    const enc = convertSandi('cermin', sample, 'encode', { cerminMode }).output;
    const dec = convertSandi('cermin', enc, 'decode', { cerminMode }).output;
    assert.equal(dec, sample);
  }
});

test('Field builders (Sandi Jejak & Sandi Isyarat Tubuh) encode and decode sequences', () => {
  const jejakEnc = convertSandi('jejak', 'Jalan Terus, Belok Kanan, Berkumpul di Sini', 'encode');
  assert.equal(jejakEnc.output, 'JJ-TERUS → JJ-KANAN → JJ-KUMPUL');
  const jejakDec = convertSandi('jejak', jejakEnc.output, 'decode');
  assert.ok(jejakDec.output.includes('Jalan Terus') && jejakDec.output.includes('Belok Kanan'));

  const tubuhEnc = convertSandi('isyarat_tubuh', 'IT-KUMPUL → IT-BERSAF → IT-STOP', 'encode');
  assert.equal(tubuhEnc.normalizedLetters.length, 3);
  const tubuhDec = convertSandi('isyarat_tubuh', tubuhEnc.output, 'decode');
  assert.ok(tubuhDec.output.includes('Berkumpul') && tubuhDec.output.includes('Barisan Bersaf'));
});

test('All 22 ciphers provide non-empty reference rows', () => {
  for (const meta of SANDI_CATALOG) {
    const rows = getReferenceRows(meta.id);
    assert.ok(rows.length > 0, `Empty reference rows for ${meta.id}`);
  }
});

test('Multi-line paragraphs preserve line breaks across alphabet, token, cermin, and baca ciphers', () => {
  const para = 'SALAM PANDU HW\nSEDIKIT BICARA\nBANYAK BEKERJA!';
  const linePreservingIds: SandiId[] = [
    'az',
    'caesar',
    'terbalik',
    'angka',
    'geser',
    'nomor',
    'kotak1',
    'kotak2',
    'kotak3',
    'pigpen',
    'simbol',
    'rumput',
    'gambar',
    'cermin',
    'baca',
    'koordinat',
    'matematika',
    'kimia',
    'peluit',
    'cahaya',
  ];
  for (const id of linePreservingIds) {
    const enc = convertSandi(id, para, 'encode');
    const dec = convertSandi(id, enc.output, 'decode');
    assert.equal(dec.output, para, `Multi-line round-trip failed for ${id}`);
  }
});

test('Field builders round-trip cleanly even when fed decoded parenthetical meaning text', () => {
  const jejakDec = convertSandi('jejak', 'JJ-TERUS → JJ-KANAN → JJ-KUMPUL', 'decode');
  assert.equal(jejakDec.normalizedLetters.length, 3);
  const jejakReEnc = convertSandi('jejak', jejakDec.output, 'encode');
  assert.equal(jejakReEnc.output, 'JJ-TERUS → JJ-KANAN → JJ-KUMPUL');
  assert.equal(jejakReEnc.unsupportedChars.length, 0);

  const tubuhDec = convertSandi('isyarat_tubuh', 'IT-KUMPUL → IT-BERSAF → IT-STOP', 'decode');
  const tubuhReEnc = convertSandi('isyarat_tubuh', tubuhDec.output, 'encode');
  assert.equal(tubuhReEnc.output, 'IT-KUMPUL → IT-BERSAF → IT-STOP');
  assert.equal(tubuhReEnc.unsupportedChars.length, 0);

  const unknownField = convertSandi('jejak', 'JJ-TERUS → TANDA_TIDAK_ADA', 'decode');
  assert.equal(unknownField.normalizedLetters.length, 1);
  assert.deepEqual(unknownField.unsupportedChars, ['TANDA_TIDAK_ADA']);
});

test('Sandi Koordinat decodes (r,c), r,c, r-c, and compact 2-digit Polybius tokens', () => {
  assert.equal(convertSandi('koordinat', '(1,1) 1,2 1-3 14', 'decode', { koordinatSize: '5x6' }).output, 'ABCD');
});

test('Malformed decode inputs never crash and report unsupported tokens', () => {
  const badAngka = convertSandi('angka', '99-0-XYZ / 1', 'decode');
  assert.ok(badAngka.unsupportedChars.length >= 3);
  assert.ok(badAngka.output.endsWith('A'));

  const badKimia = convertSandi('kimia', 'Zz-H', 'decode');
  assert.deepEqual(badKimia.unsupportedChars, ['Zz']);
  assert.ok(badKimia.output.endsWith('H'));

  const validAB = convertSandi('simbol', 'AB', 'encode').output;
  const badSimbol = convertSandi('simbol', `${validAB}§`, 'decode');
  assert.ok(badSimbol.output.startsWith('AB'));
  assert.deepEqual(badSimbol.unsupportedChars, ['§']);
});

test('Sandi Simbol preserves spaces, punctuation, and digits', () => {
  const sample = 'SALAM, HW! 2026';
  const enc = convertSandi('simbol', sample, 'encode');
  const dec = convertSandi('simbol', enc.output, 'decode');
  assert.equal(dec.output, sample);
});

console.log(`ALL ${passed} SANDI UNIT TEST SUITES PASSED (22/22 ciphers & edge cases verified)!`);

