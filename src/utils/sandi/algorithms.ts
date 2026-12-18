import {
  ALPHABET,
  CAHAYA_MAP,
  GAMBAR_MAP,
  ISYARAT_TUBUH_SIGNS,
  JEJAK_SIGNS,
  KIMIA_MAP,
  KOORDINAT_GRIDS,
  KOTAK1_MAP,
  KOTAK2_MAP,
  KOTAK3_MAP,
  NOMOR_PATTERNS,
  PELUIT_MAP,
  PIGPEN_MAP,
  RUMPUT_MAP,
  SIMBOL_MAP,
} from './mappings';
import {
  ConversionDirection,
  ReferenceRow,
  SandiConversionResult,
  SandiId,
  SandiOptions,
} from './types';

function collectUnsupportedLetters(text: string, allowDigits = true): string[] {
  const unsupported = new Set<string>();
  for (const ch of text) {
    if (/[A-Za-z\s.,!?;:'"()\-/]/.test(ch)) continue;
    if (allowDigits && /[0-9]/.test(ch)) continue;
    unsupported.add(ch);
  }
  return Array.from(unsupported);
}

function shiftChar(ch: string, shift: number): string {
  const code = ch.charCodeAt(0);
  if (code >= 65 && code <= 90) {
    return String.fromCharCode(((code - 65 + shift + 26 * 10) % 26) + 65);
  }
  if (code >= 97 && code <= 122) {
    return String.fromCharCode(((code - 97 + shift + 26 * 10) % 26) + 97);
  }
  return ch;
}

// ==========================================
// Token-based Word/Letter Helper
// Preserves spaces (as " / ") and trailing/leading punctuation cleanly
// ==========================================
function encodeWordTokens(
  text: string,
  letterToToken: (upperLetter: string) => string | null,
  letterSep = '-',
  wordSep = ' / '
): SandiConversionResult {
  if (!text.trim()) {
    return { output: '', normalizedLetters: [], unsupportedChars: [] };
  }
  const unsupported = new Set<string>();
  const normalizedLetters: string[] = [];

  const lines = text.split('\n');
  const encodedLines = lines.map((line) => {
    const words = line.trim().split(/\s+/).filter(Boolean);
    const encodedWords = words.map((word) => {
      const tokens: string[] = [];
      for (const ch of word) {
        if (/[A-Za-z]/.test(ch)) {
          const upper = ch.toUpperCase();
          const tok = letterToToken(upper);
          if (tok !== null) {
            tokens.push(tok);
            normalizedLetters.push(upper);
          } else {
            unsupported.add(ch);
          }
        } else if (/[.,!?;:]/.test(ch)) {
          // Attach punctuation as literal token so it survives formatting cleanly
          tokens.push(ch);
        } else {
          unsupported.add(ch);
        }
      }
      // Join letter tokens with letterSep, keeping punctuation attached neatly
      let out = '';
      for (let i = 0; i < tokens.length; i++) {
        const cur = tokens[i];
        const prev = i > 0 ? tokens[i - 1] : '';
        if (i === 0) {
          out += cur;
        } else if (/^[.,!?;:]$/.test(cur)) {
          out += cur;
        } else if (/^[.,!?;:]$/.test(prev)) {
          out += ` ${cur}`;
        } else {
          out += `${letterSep}${cur}`;
        }
      }
      return out;
    });
    if (encodedWords.length > 0) {
      // Mark word breaks in normalizedLetters
    }
    return encodedWords.join(wordSep);
  });

  // Build normalizedLetters with spaces preserved for visual renderers
  const visualLetters: string[] = [];
  for (const ch of text) {
    if (/[A-Za-z]/.test(ch)) {
      visualLetters.push(ch.toUpperCase());
    } else if (ch === ' ' || ch === '\n') {
      if (visualLetters.length > 0 && visualLetters[visualLetters.length - 1] !== ' ') {
        visualLetters.push(' ');
      }
    }
  }

  return {
    output: encodedLines.join('\n'),
    normalizedLetters: visualLetters,
    unsupportedChars: Array.from(unsupported),
  };
}

function decodeWordTokens(
  cipher: string,
  tokenToLetter: (token: string) => string | null,
  splitRegex: RegExp = /[-\s]+/
): SandiConversionResult {
  if (!cipher.trim()) {
    return { output: '', normalizedLetters: [], unsupportedChars: [] };
  }
  const unsupported = new Set<string>();
  const visualLetters: string[] = [];

  const lines = cipher.split('\n');
  const decodedLines = lines.map((line) => {
    const words = line.split('/').map((w) => w.trim()).filter((w) => w.length > 0);
    const decodedWords = words.map((word) => {
      const rawTokens = word.split(splitRegex).filter(Boolean);
      let decodedWord = '';
      for (const raw of rawTokens) {
        if (/^[.,!?;:]+$/.test(raw)) {
          decodedWord += raw;
          continue;
        }
        // Peel only leading/trailing punctuation while allowing internal commas like (1,1)
        const match = raw.match(/^([.,!?;:]*)([\s\S]*?)([.,!?;:]*)$/);
        if (!match || !match[2]) {
          unsupported.add(raw);
          continue;
        }
        const [, lead, core, trail] = match;
        const letter = tokenToLetter(core);
        if (letter) {
          decodedWord += `${lead}${letter}${trail}`;
          visualLetters.push(letter.charAt(0));
        } else {
          decodedWord += raw;
          unsupported.add(core);
        }
      }
      return decodedWord;
    });
    return decodedWords.join(' ');
  });

  const resultText = decodedLines.join('\n');
  const cleanVisual: string[] = [];
  for (const ch of resultText) {
    if (/[A-Za-z]/.test(ch)) cleanVisual.push(ch.toUpperCase());
    else if (ch === ' ' && cleanVisual[cleanVisual.length - 1] !== ' ') cleanVisual.push(' ');
  }

  return {
    output: resultText,
    normalizedLetters: cleanVisual,
    unsupportedChars: Array.from(unsupported),
  };
}

// ==========================================
// 1. SANDI AZ (Atbash)
// ==========================================
export function runSandiAZ(text: string): SandiConversionResult {
  if (!text) return { output: '', normalizedLetters: [], unsupportedChars: [] };
  let output = '';
  const letters: string[] = [];
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 65 && code <= 90) {
      const mapped = String.fromCharCode(90 - (code - 65));
      output += mapped;
      letters.push(mapped);
    } else if (code >= 97 && code <= 122) {
      const mapped = String.fromCharCode(122 - (code - 97));
      output += mapped;
      letters.push(mapped.toUpperCase());
    } else {
      output += ch;
      if (ch === ' ') letters.push(' ');
    }
  }
  return {
    output,
    normalizedLetters: letters,
    unsupportedChars: collectUnsupportedLetters(text, true),
  };
}

// ==========================================
// 2 & 5. SANDI CAESAR & SANDI GESER
// ==========================================
export function runSandiShift(
  text: string,
  direction: ConversionDirection,
  shiftInput: number
): SandiConversionResult {
  if (!text) return { output: '', normalizedLetters: [], unsupportedChars: [] };
  const shift = ((Math.round(shiftInput) % 26) + 26) % 26 || 3;
  const effectiveShift = direction === 'encode' ? shift : (26 - shift) % 26;
  let output = '';
  const letters: string[] = [];
  for (const ch of text) {
    const mapped = shiftChar(ch, effectiveShift);
    output += mapped;
    if (/[A-Za-z]/.test(mapped)) letters.push(mapped.toUpperCase());
    else if (mapped === ' ') letters.push(' ');
  }
  return {
    output,
    normalizedLetters: letters,
    unsupportedChars: collectUnsupportedLetters(text, true),
  };
}

// ==========================================
// 3. SANDI TERBALIK (Membalik huruf tiap kata)
// ==========================================
export function runSandiTerbalik(text: string): SandiConversionResult {
  if (!text) return { output: '', normalizedLetters: [], unsupportedChars: [] };
  const output = text.replace(/[A-Za-z]+/g, (word) => word.split('').reverse().join(''));
  const letters = output
    .toUpperCase()
    .split('')
    .filter((ch) => /[A-Z ]/.test(ch));
  return {
    output,
    normalizedLetters: letters,
    unsupportedChars: collectUnsupportedLetters(text, true),
  };
}

// ==========================================
// 4. SANDI ANGKA (A=1 .. Z=26)
// ==========================================
export function runSandiAngka(
  text: string,
  direction: ConversionDirection
): SandiConversionResult {
  if (direction === 'encode') {
    return encodeWordTokens(
      text,
      (ch) => String(ch.charCodeAt(0) - 64),
      '-',
      ' / '
    );
  }
  return decodeWordTokens(text, (tok) => {
    const num = Number(tok);
    if (Number.isInteger(num) && num >= 1 && num <= 26) {
      return String.fromCharCode(64 + num);
    }
    return null;
  });
}

// ==========================================
// 6. SANDI NOMOR (Pola Telepon / 00-25 / 101-126)
// ==========================================
export function runSandiNomor(
  text: string,
  direction: ConversionDirection,
  options?: SandiOptions
): SandiConversionResult {
  const patternKey = options?.nomorPattern || 'telepon';
  const map = NOMOR_PATTERNS[patternKey].map;
  if (direction === 'encode') {
    return encodeWordTokens(text, (ch) => map[ch] || null, '-', ' / ');
  }
  const reverseMap: Record<string, string> = {};
  for (const [letter, code] of Object.entries(map)) {
    reverseMap[code] = letter;
  }
  return decodeWordTokens(text, (tok) => reverseMap[tok] || null);
}

// ==========================================
// 7, 8, 9, 10. SANDI KOTAK 1, 2, 3 & PIGPEN
// ==========================================
function runBoxCipher(
  text: string,
  direction: ConversionDirection,
  prefix: 'K1' | 'K2' | 'K3' | 'PP',
  map: Record<string, { code: string }>
): SandiConversionResult {
  if (direction === 'encode') {
    return encodeWordTokens(text, (ch) => map[ch]?.code || null, ' ', ' / ');
  }
  const reverseMap: Record<string, string> = {};
  for (const [letter, spec] of Object.entries(map)) {
    reverseMap[spec.code.toUpperCase()] = letter;
    reverseMap[letter] = letter;
  }
  return decodeWordTokens(
    text,
    (tok) => {
      const upper = tok.toUpperCase();
      if (upper.startsWith(`${prefix}-`) && reverseMap[upper]) {
        return reverseMap[upper];
      }
      if (/^[A-Z]$/.test(upper)) return upper;
      return null;
    },
    /\s+/
  );
}

// ==========================================
// 11. SANDI SIMBOL
// ==========================================
export function runSandiSimbol(
  text: string,
  direction: ConversionDirection
): SandiConversionResult {
  if (!text) return { output: '', normalizedLetters: [], unsupportedChars: [] };
  if (direction === 'encode') {
    let output = '';
    const letters: string[] = [];
    const unsupported = new Set<string>();
    for (const ch of text) {
      if (/[A-Za-z]/.test(ch)) {
        const up = ch.toUpperCase();
        output += SIMBOL_MAP[up].symbol;
        letters.push(up);
      } else {
        output += ch;
        if (ch === ' ') letters.push(' ');
        else if (!/[0-9\s.,!?;:'"()\-/]/.test(ch)) unsupported.add(ch);
      }
    }
    return { output, normalizedLetters: letters, unsupportedChars: Array.from(unsupported) };
  }

  const reverseMap: Record<string, string> = {};
  for (const [letter, item] of Object.entries(SIMBOL_MAP)) {
    reverseMap[item.symbol] = letter;
  }
  let output = '';
  const letters: string[] = [];
  const unsupported = new Set<string>();
  for (const ch of Array.from(text)) {
    if (reverseMap[ch]) {
      output += reverseMap[ch];
      letters.push(reverseMap[ch]);
    } else {
      output += ch;
      if (ch === ' ') letters.push(' ');
      else if (!/[0-9\s.,!?;:'"()\-/]/.test(ch)) unsupported.add(ch);
    }
  }
  return { output, normalizedLetters: letters, unsupportedChars: Array.from(unsupported) };
}

// ==========================================
// 12. SANDI RUMPUT (Non-Morse)
// ==========================================
export function runSandiRumput(
  text: string,
  direction: ConversionDirection
): SandiConversionResult {
  if (direction === 'encode') {
    return encodeWordTokens(text, (ch) => RUMPUT_MAP[ch]?.pattern || null, '-', ' / ');
  }
  const reverseMap: Record<string, string> = {};
  for (const [letter, spec] of Object.entries(RUMPUT_MAP)) {
    reverseMap[spec.pattern.toLowerCase()] = letter;
  }
  return decodeWordTokens(text, (tok) => reverseMap[tok.toLowerCase()] || null);
}

// ==========================================
// 13. SANDI GAMBAR
// ==========================================
export function runSandiGambar(
  text: string,
  direction: ConversionDirection
): SandiConversionResult {
  if (direction === 'encode') {
    return encodeWordTokens(text, (ch) => GAMBAR_MAP[ch]?.token || null, '-', ' / ');
  }
  const reverseMap: Record<string, string> = {};
  for (const [letter, spec] of Object.entries(GAMBAR_MAP)) {
    reverseMap[spec.token.toUpperCase()] = letter;
    reverseMap[spec.label.toUpperCase()] = letter;
  }
  return decodeWordTokens(text, (tok) => reverseMap[tok.toUpperCase()] || null);
}

// ==========================================
// 14. SANDI CERMIN
// ==========================================
export function runSandiCermin(
  text: string,
  direction: ConversionDirection,
  options?: SandiOptions
): SandiConversionResult {
  if (!text) return { output: '', normalizedLetters: [], unsupportedChars: [] };
  const mode = options?.cerminMode || 'visual';
  // On 'balik_baris', reverse each line character-by-character (symmetric encode/decode)
  // On 'visual', keep exact characters and display horizontally mirrored in the mirror canvas;
  // for plain text copy, provide line-mirrored text so copying reflects right-to-left reading.
  const lines = text.split('\n');
  const output =
    mode === 'balik_baris'
      ? lines.map((line) => Array.from(line).reverse().join('')).join('\n')
      : direction === 'encode'
      ? lines.map((line) => Array.from(line).reverse().join('')).join('\n')
      : lines.map((line) => Array.from(line).reverse().join('')).join('\n');

  const letters = text
    .toUpperCase()
    .split('')
    .filter((ch) => /[A-Z ]/.test(ch));

  return {
    output,
    normalizedLetters: letters,
    unsupportedChars: collectUnsupportedLetters(text, true),
    notes:
      mode === 'visual'
        ? 'Mode Visual Cermin: teks dipantulkan secara horizontal. Letakkan cermin di sisi kanan/kiri layar atau aktifkan tombol Pantulkan Cermin untuk membacanya kembali.'
        : 'Mode Balik Baris: urutan karakter tiap baris dibalik dari kanan ke kiri seperti pantulan bayangan cermin datar.',
  };
}

// ==========================================
// 15. SANDI BACA (Zig-Zag, Vertikal, Horizontal, Spiral)
// ==========================================
function buildSpiralOrder(rows: number, cols: number): [number, number][] {
  const order: [number, number][] = [];
  let top = 0;
  let bottom = rows - 1;
  let left = 0;
  let right = cols - 1;

  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) order.push([top, c]);
    top++;
    for (let r = top; r <= bottom; r++) order.push([r, right]);
    right--;
    if (top <= bottom) {
      for (let c = right; c >= left; c--) order.push([bottom, c]);
      bottom--;
    }
    if (left <= right) {
      for (let r = bottom; r >= top; r--) order.push([r, left]);
      left++;
    }
  }
  return order;
}

export function runSandiBaca(
  text: string,
  direction: ConversionDirection,
  options?: SandiOptions
): SandiConversionResult {
  if (!text) return { output: '', normalizedLetters: [], unsupportedChars: [] };
  const pattern = options?.bacaPattern || 'zigzag';
  const cols = Math.max(2, Math.min(8, options?.bacaCols || 4));
  const chars = Array.from(text);
  const n = chars.length;

  if (n <= 1) {
    return {
      output: text,
      normalizedLetters: text.toUpperCase().split('').filter((c) => /[A-Z ]/.test(c)),
      unsupportedChars: [],
      matrix: [[text]],
    };
  }

  if (pattern === 'zigzag') {
    const rails = Math.min(Math.max(2, cols), Math.max(2, n));
    const railIndices: number[] = [];
    let rail = 0;
    let dir = 1;
    for (let i = 0; i < n; i++) {
      railIndices.push(rail);
      if (rail === 0) dir = 1;
      else if (rail === rails - 1) dir = -1;
      rail += dir;
    }

    if (direction === 'encode') {
      const buckets: string[][] = Array.from({ length: rails }, () => []);
      const visualMatrix: string[][] = Array.from({ length: rails }, () =>
        Array.from({ length: Math.min(n, 24) }, () => '')
      );
      for (let i = 0; i < n; i++) {
        buckets[railIndices[i]].push(chars[i]);
        if (i < 24) visualMatrix[railIndices[i]][i] = chars[i] === ' ' ? '␣' : chars[i];
      }
      const output = buckets.map((b) => b.join('')).join('');
      return {
        output,
        normalizedLetters: output.toUpperCase().split('').filter((c) => /[A-Z ]/.test(c)),
        unsupportedChars: [],
        matrix: visualMatrix,
      };
    } else {
      const counts = Array.from({ length: rails }, () => 0);
      for (const r of railIndices) counts[r]++;
      const buckets: string[][] = [];
      let cursor = 0;
      for (let r = 0; r < rails; r++) {
        buckets.push(chars.slice(cursor, cursor + counts[r]));
        cursor += counts[r];
      }
      const ptr = Array.from({ length: rails }, () => 0);
      const decoded: string[] = [];
      for (let i = 0; i < n; i++) {
        const r = railIndices[i];
        decoded.push(buckets[r][ptr[r]++]);
      }
      const output = decoded.join('');
      return {
        output,
        normalizedLetters: output.toUpperCase().split('').filter((c) => /[A-Z ]/.test(c)),
        unsupportedChars: [],
      };
    }
  }

  const rows = Math.ceil(n / cols);

  if (pattern === 'vertikal') {
    if (direction === 'encode') {
      const matrix: string[][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => '')
      );
      for (let i = 0; i < n; i++) {
        const r = Math.floor(i / cols);
        const c = i % cols;
        matrix[r][c] = chars[i];
      }
      let output = '';
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if (r * cols + c < n) output += matrix[r][c];
        }
      }
      return {
        output,
        normalizedLetters: output.toUpperCase().split('').filter((c) => /[A-Z ]/.test(c)),
        unsupportedChars: [],
        matrix: matrix.map((row) => row.map((cell) => (cell === ' ' ? '␣' : cell))),
      };
    } else {
      const matrix: string[][] = Array.from({ length: rows }, () =>
        Array.from({ length: cols }, () => '')
      );
      let cursor = 0;
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if (r * cols + c < n) {
            matrix[r][c] = chars[cursor++];
          }
        }
      }
      let output = '';
      for (let i = 0; i < n; i++) {
        output += matrix[Math.floor(i / cols)][i % cols];
      }
      return {
        output,
        normalizedLetters: output.toUpperCase().split('').filter((c) => /[A-Z ]/.test(c)),
        unsupportedChars: [],
        matrix: matrix.map((row) => row.map((cell) => (cell === ' ' ? '␣' : cell))),
      };
    }
  }

  if (pattern === 'horizontal') {
    // Boustrophedon: odd rows reversed (symmetric encode/decode)
    const matrix: string[][] = [];
    let output = '';
    for (let r = 0; r < rows; r++) {
      const slice = chars.slice(r * cols, Math.min(n, (r + 1) * cols));
      const transformed = r % 2 === 1 ? [...slice].reverse() : slice;
      output += transformed.join('');
      const padded = Array.from({ length: cols }, (_, idx) => {
        const val = slice[idx] ?? '';
        return val === ' ' ? '␣' : val;
      });
      matrix.push(padded);
    }
    return {
      output,
      normalizedLetters: output.toUpperCase().split('').filter((c) => /[A-Z ]/.test(c)),
      unsupportedChars: [],
      matrix,
    };
  }

  // Spiral clockwise
  const spiralCoords = buildSpiralOrder(rows, cols).filter(([r, c]) => r * cols + c < n);
  if (direction === 'encode') {
    const matrix: string[][] = Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => '')
    );
    for (let i = 0; i < n; i++) {
      matrix[Math.floor(i / cols)][i % cols] = chars[i];
    }
    const output = spiralCoords.map(([r, c]) => matrix[r][c]).join('');
    return {
      output,
      normalizedLetters: output.toUpperCase().split('').filter((c) => /[A-Z ]/.test(c)),
      unsupportedChars: [],
      matrix: matrix.map((row) => row.map((cell) => (cell === ' ' ? '␣' : cell))),
    };
  } else {
    const matrix: string[][] = Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => '')
    );
    spiralCoords.forEach(([r, c], idx) => {
      matrix[r][c] = chars[idx];
    });
    let output = '';
    for (let i = 0; i < n; i++) {
      output += matrix[Math.floor(i / cols)][i % cols];
    }
    return {
      output,
      normalizedLetters: output.toUpperCase().split('').filter((c) => /[A-Z ]/.test(c)),
      unsupportedChars: [],
      matrix: matrix.map((row) => row.map((cell) => (cell === ' ' ? '␣' : cell))),
    };
  }
}

// ==========================================
// 16. SANDI KOORDINAT (5x6, 6x5, 5x5)
// ==========================================
export function runSandiKoordinat(
  text: string,
  direction: ConversionDirection,
  options?: SandiOptions
): SandiConversionResult {
  const size = options?.koordinatSize || '5x6';
  const grid = KOORDINAT_GRIDS[size];

  const letterToCoord: Record<string, string> = {};
  const coordToLetter: Record<string, string> = {};
  grid.cells.forEach((row, rIdx) => {
    row.forEach((cell, cIdx) => {
      const coord = `${rIdx + 1},${cIdx + 1}`;
      coordToLetter[coord] = cell === 'I/J' ? 'I' : cell;
      if (cell === 'I/J') {
        letterToCoord['I'] = coord;
        letterToCoord['J'] = coord;
      } else {
        letterToCoord[cell] = coord;
      }
    });
  });

  if (direction === 'encode') {
    const res = encodeWordTokens(
      text,
      (ch) => (letterToCoord[ch] ? `(${letterToCoord[ch]})` : null),
      ' ',
      ' / '
    );
    return {
      ...res,
      matrix: grid.cells,
      notes: grid.note,
    };
  }

  return {
    ...decodeWordTokens(
      text,
      (tok) => {
        const cleaned = tok.replace(/[()]/g, '');
        if (coordToLetter[cleaned]) return coordToLetter[cleaned];
        // Also accept compact 2-digit Polybius style like "24" -> "2,4"
        if (/^\d{2}$/.test(cleaned)) {
          const compact = `${cleaned[0]},${cleaned[1]}`;
          if (coordToLetter[compact]) return coordToLetter[compact];
        }
        return null;
      },
      /\s+/
    ),
    matrix: grid.cells,
    notes: grid.note,
  };
}

// ==========================================
// 17. SANDI MATEMATIKA
// ==========================================
export function runSandiMatematika(
  text: string,
  direction: ConversionDirection,
  options?: SandiOptions
): SandiConversionResult {
  const op = options?.matematikaOp || 'tambah';
  const key = options?.matematikaKey ?? 5;
  const mul = Math.max(2, Math.min(9, options?.matematikaMul ?? 2));

  const forward = (n: number): number => {
    if (op === 'tambah') return n + key;
    if (op === 'kurang') return n - key;
    if (op === 'kali') return n * Math.max(1, key);
    return mul * n + key;
  };

  const backward = (val: number): number | null => {
    let n: number;
    if (op === 'tambah') n = val - key;
    else if (op === 'kurang') n = val + key;
    else if (op === 'kali') {
      const k = Math.max(1, key);
      if (val % k !== 0) return null;
      n = val / k;
    } else {
      if ((val - key) % mul !== 0) return null;
      n = (val - key) / mul;
    }
    return Number.isInteger(n) && n >= 1 && n <= 26 ? n : null;
  };

  const formulaNote =
    op === 'tambah'
      ? `Rumus: Nilai Huruf (1–26) + ${key}`
      : op === 'kurang'
      ? `Rumus: Nilai Huruf (1–26) - ${key}`
      : op === 'kali'
      ? `Rumus: Nilai Huruf (1–26) × ${Math.max(1, key)}`
      : `Rumus: (${mul} × Nilai Huruf) + ${key}`;

  if (direction === 'encode') {
    const res = encodeWordTokens(
      text,
      (ch) => String(forward(ch.charCodeAt(0) - 64)),
      ' ',
      ' / '
    );
    return { ...res, notes: formulaNote };
  }

  const res = decodeWordTokens(
    text,
    (tok) => {
      if (!/^-?\d+$/.test(tok)) return null;
      const n = backward(Number(tok));
      return n ? String.fromCharCode(64 + n) : null;
    },
    /\s+/
  );
  return { ...res, notes: formulaNote };
}

// ==========================================
// 18. SANDI KIMIA
// ==========================================
export function runSandiKimia(
  text: string,
  direction: ConversionDirection
): SandiConversionResult {
  if (direction === 'encode') {
    return encodeWordTokens(text, (ch) => KIMIA_MAP[ch]?.symbol || null, '-', ' / ');
  }
  const reverseMap: Record<string, string> = {};
  for (const [letter, spec] of Object.entries(KIMIA_MAP)) {
    reverseMap[spec.symbol.toLowerCase()] = letter;
  }
  return decodeWordTokens(text, (tok) => reverseMap[tok.toLowerCase()] || null);
}

// ==========================================
// 19 & 20. SANDI JEJAK & SANDI ISYARAT TUBUH
// ==========================================
export function runFieldSignCipher(
  text: string,
  direction: ConversionDirection,
  type: 'jejak' | 'isyarat_tubuh'
): SandiConversionResult {
  if (!text.trim()) return { output: '', normalizedLetters: [], unsupportedChars: [] };
  const catalog = type === 'jejak' ? JEJAK_SIGNS : ISYARAT_TUBUH_SIGNS;
  const byCode = Object.fromEntries(catalog.map((s) => [s.code.toUpperCase(), s]));
  const byLabel = Object.fromEntries(catalog.map((s) => [s.label.toLowerCase(), s]));

  const parts = text
    .split(/[→,\n|]+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (direction === 'encode') {
    const matchedCodes: string[] = [];
    const unsupported: string[] = [];
    for (const part of parts) {
      const upper = part.toUpperCase();
      const lower = part.toLowerCase();
      if (byCode[upper]) {
        matchedCodes.push(byCode[upper].code);
      } else if (byLabel[lower]) {
        matchedCodes.push(byLabel[lower].code);
      } else {
        const fuzzy = catalog.find(
          (s) =>
            s.label.toLowerCase().includes(lower) ||
            s.meaning.toLowerCase().includes(lower) ||
            s.id.toLowerCase() === lower
        );
        if (fuzzy) matchedCodes.push(fuzzy.code);
        else unsupported.push(part);
      }
    }
    return {
      output: matchedCodes.join(' → '),
      normalizedLetters: matchedCodes,
      unsupportedChars: unsupported,
    };
  }

  // Decode code sequence to readable field instructions
  const instructions: string[] = [];
  const matchedCodes: string[] = [];
  const unsupported: string[] = [];
  for (const part of parts) {
    const upper = part.toUpperCase();
    const item =
      byCode[upper] ||
      catalog.find((s) => s.label.toLowerCase() === part.toLowerCase());
    if (item) {
      instructions.push(`${item.label} (${item.meaning})`);
      matchedCodes.push(item.code);
    } else {
      unsupported.push(part);
    }
  }
  return {
    output: instructions.join(' → '),
    normalizedLetters: matchedCodes,
    unsupportedChars: unsupported,
  };
}

// ==========================================
// 21. SANDI PELUIT (Non-Morse Basis-5)
// ==========================================
export function runSandiPeluit(
  text: string,
  direction: ConversionDirection
): SandiConversionResult {
  if (direction === 'encode') {
    return encodeWordTokens(text, (ch) => PELUIT_MAP[ch]?.visualCode || null, ' ', ' / ');
  }
  const reverseMap: Record<string, string> = {};
  for (const [letter, spec] of Object.entries(PELUIT_MAP)) {
    reverseMap[spec.visualCode] = letter;
    reverseMap[spec.textCode.toUpperCase()] = letter;
    reverseMap[spec.pulses.join('')] = letter;
  }
  return decodeWordTokens(
    text,
    (tok) => reverseMap[tok] || reverseMap[tok.toUpperCase()] || null,
    /\s+/
  );
}

// ==========================================
// 22. SANDI CAHAYA (Non-Morse Basis-3)
// ==========================================
export function runSandiCahaya(
  text: string,
  direction: ConversionDirection
): SandiConversionResult {
  if (direction === 'encode') {
    return encodeWordTokens(text, (ch) => CAHAYA_MAP[ch]?.visualCode || null, ' ', ' / ');
  }
  const reverseMap: Record<string, string> = {};
  for (const [letter, spec] of Object.entries(CAHAYA_MAP)) {
    reverseMap[spec.visualCode] = letter;
    reverseMap[spec.textCode.toUpperCase()] = letter;
  }
  return decodeWordTokens(
    text,
    (tok) => reverseMap[tok] || reverseMap[tok.toUpperCase()] || null,
    /\s+/
  );
}

// ==========================================
// UNIFIED DISPATCHER
// ==========================================
export function convertSandi(
  id: SandiId,
  input: string,
  direction: ConversionDirection = 'encode',
  options?: SandiOptions
): SandiConversionResult {
  switch (id) {
    case 'az':
      return runSandiAZ(input);
    case 'caesar':
      return runSandiShift(input, direction, options?.caesarShift ?? 3);
    case 'terbalik':
      return runSandiTerbalik(input);
    case 'angka':
      return runSandiAngka(input, direction);
    case 'geser':
      return runSandiShift(input, direction, options?.geserShift ?? 5);
    case 'nomor':
      return runSandiNomor(input, direction, options);
    case 'kotak1':
      return runBoxCipher(input, direction, 'K1', KOTAK1_MAP);
    case 'kotak2':
      return runBoxCipher(input, direction, 'K2', KOTAK2_MAP);
    case 'kotak3':
      return runBoxCipher(input, direction, 'K3', KOTAK3_MAP);
    case 'pigpen':
      return runBoxCipher(input, direction, 'PP', PIGPEN_MAP);
    case 'simbol':
      return runSandiSimbol(input, direction);
    case 'rumput':
      return runSandiRumput(input, direction);
    case 'gambar':
      return runSandiGambar(input, direction);
    case 'cermin':
      return runSandiCermin(input, direction, options);
    case 'baca':
      return runSandiBaca(input, direction, options);
    case 'koordinat':
      return runSandiKoordinat(input, direction, options);
    case 'matematika':
      return runSandiMatematika(input, direction, options);
    case 'kimia':
      return runSandiKimia(input, direction);
    case 'jejak':
      return runFieldSignCipher(input, direction, 'jejak');
    case 'isyarat_tubuh':
      return runFieldSignCipher(input, direction, 'isyarat_tubuh');
    case 'peluit':
      return runSandiPeluit(input, direction);
    case 'cahaya':
      return runSandiCahaya(input, direction);
  }
}

// ==========================================
// SINGLE-SOURCE REFERENCE TABLE GENERATOR
// ==========================================
export function getReferenceRows(id: SandiId, options?: SandiOptions): ReferenceRow[] {
  switch (id) {
    case 'az':
      return ALPHABET.map((letter, idx) => ({
        letter,
        code: ALPHABET[25 - idx],
        description: `Huruf ${letter} berpasangan dengan ${ALPHABET[25 - idx]}`,
      }));
    case 'caesar': {
      const shift = options?.caesarShift ?? 3;
      return ALPHABET.map((letter) => ({
        letter,
        code: shiftChar(letter, shift),
        description: `Digeser +${shift} langkah dari ${letter}`,
      }));
    }
    case 'terbalik':
      return [
        { letter: 'PANDU', code: 'UDNAP', description: 'Huruf dalam 1 kata dibalik dari belakang' },
        { letter: 'HIZBUL', code: 'LUBZIH', description: 'Spasi antar kata tetap dipertahankan' },
        { letter: 'WATHAN', code: 'NAHTAW', description: 'Konversi bolak-balik menggunakan aturan sama' },
      ];
    case 'angka':
      return ALPHABET.map((letter, idx) => ({
        letter,
        code: String(idx + 1),
        description: `Urutan ke-${idx + 1} dalam alfabet`,
      }));
    case 'geser': {
      const shift = options?.geserShift ?? 5;
      const keyLetter = shiftChar('A', shift);
      return ALPHABET.map((letter) => ({
        letter,
        code: shiftChar(letter, shift),
        description: `Kunci A = ${keyLetter} (geser +${shift})`,
      }));
    }
    case 'nomor': {
      const pat = options?.nomorPattern || 'telepon';
      const map = NOMOR_PATTERNS[pat].map;
      return ALPHABET.map((letter) => ({
        letter,
        code: map[letter],
        description: `${NOMOR_PATTERNS[pat].label} · Huruf ${letter}`,
      }));
    }
    case 'kotak1':
      return ALPHABET.map((letter) => ({
        letter,
        code: KOTAK1_MAP[letter].code,
        description: KOTAK1_MAP[letter].desc,
      }));
    case 'kotak2':
      return ALPHABET.map((letter) => ({
        letter,
        code: KOTAK2_MAP[letter].code,
        description: KOTAK2_MAP[letter].desc,
      }));
    case 'kotak3':
      return ALPHABET.map((letter) => ({
        letter,
        code: KOTAK3_MAP[letter].code,
        description: KOTAK3_MAP[letter].desc,
      }));
    case 'pigpen':
      return ALPHABET.map((letter) => ({
        letter,
        code: PIGPEN_MAP[letter].code,
        description: PIGPEN_MAP[letter].desc,
      }));
    case 'simbol':
      return ALPHABET.map((letter) => ({
        letter,
        code: SIMBOL_MAP[letter].symbol,
        description: `${SIMBOL_MAP[letter].name} (Huruf ${letter})`,
      }));
    case 'rumput':
      return ALPHABET.map((letter) => ({
        letter,
        code: RUMPUT_MAP[letter].pattern,
        description: `Pola ${RUMPUT_MAP[letter].label}`,
      }));
    case 'gambar':
      return ALPHABET.map((letter) => ({
        letter,
        code: GAMBAR_MAP[letter].token,
        description: `${GAMBAR_MAP[letter].label} (Huruf ${letter})`,
      }));
    case 'cermin':
      return ALPHABET.map((letter) => ({
        letter,
        code: letter,
        description: `Tampilan cermin horizontal huruf ${letter}`,
      }));
    case 'baca':
      return [
        { letter: 'Zig-Zag', code: 'Pola Rel', description: 'Tulis naik-turun antar baris, baca mendatar per baris' },
        { letter: 'Vertikal', code: 'Pola Kolom', description: 'Tulis mendatar dalam tabel, baca dari atas ke bawah' },
        { letter: 'Horizontal', code: 'Bolak-Balik', description: 'Baris ganjil dibaca kiri→kanan, baris genap kanan→kiri' },
        { letter: 'Spiral', code: 'Melingkar', description: 'Tulis dalam matriks, baca memutar searah jarum jam ke pusat' },
      ];
    case 'koordinat': {
      const size = options?.koordinatSize || '5x6';
      const grid = KOORDINAT_GRIDS[size];
      const rows: ReferenceRow[] = [];
      grid.cells.forEach((row, rIdx) => {
        row.forEach((cell, cIdx) => {
          if (cell === 'I/J') {
            rows.push({ letter: 'I', code: `(${rIdx + 1},${cIdx + 1})`, description: `Baris ${rIdx + 1}, Kolom ${cIdx + 1} (gabung I/J)` });
            rows.push({ letter: 'J', code: `(${rIdx + 1},${cIdx + 1})`, description: `Baris ${rIdx + 1}, Kolom ${cIdx + 1} (gabung I/J)` });
          } else if (/^[A-Z]$/.test(cell)) {
            rows.push({ letter: cell, code: `(${rIdx + 1},${cIdx + 1})`, description: `Baris ${rIdx + 1}, Kolom ${cIdx + 1}` });
          }
        });
      });
      return rows;
    }
    case 'matematika': {
      const op = options?.matematikaOp || 'tambah';
      const key = options?.matematikaKey ?? 5;
      const mul = options?.matematikaMul ?? 2;
      return ALPHABET.map((letter, idx) => {
        const n = idx + 1;
        const val =
          op === 'tambah' ? n + key : op === 'kurang' ? n - key : op === 'kali' ? n * Math.max(1, key) : mul * n + key;
        const expr =
          op === 'tambah' ? `${n} + ${key}` : op === 'kurang' ? `${n} - ${key}` : op === 'kali' ? `${n} × ${Math.max(1, key)}` : `${mul}(${n}) + ${key}`;
        return { letter, code: String(val), description: `A=${1}..Z=${26} → ${expr} = ${val}` };
      });
    }
    case 'kimia':
      return ALPHABET.map((letter) => ({
        letter,
        code: KIMIA_MAP[letter].symbol,
        description: `${KIMIA_MAP[letter].element} (No. Atom ${KIMIA_MAP[letter].atomicNumber})`,
        extra: KIMIA_MAP[letter].isCombo ? 'Aturan khusus' : undefined,
      }));
    case 'jejak':
      return JEJAK_SIGNS.map((s) => ({
        letter: s.label,
        code: s.code,
        description: `${s.meaning} · ${s.howTo}`,
      }));
    case 'isyarat_tubuh':
      return ISYARAT_TUBUH_SIGNS.map((s) => ({
        letter: s.label,
        code: s.code,
        description: `${s.meaning} · ${s.howTo}`,
      }));
    case 'peluit':
      return ALPHABET.map((letter) => ({
        letter,
        code: PELUIT_MAP[letter].visualCode,
        description: `${PELUIT_MAP[letter].desc} · Kode: ${PELUIT_MAP[letter].textCode}`,
      }));
    case 'cahaya':
      return ALPHABET.map((letter) => ({
        letter,
        code: CAHAYA_MAP[letter].visualCode,
        description: `${CAHAYA_MAP[letter].desc} · Kode: ${CAHAYA_MAP[letter].textCode}`,
      }));
  }
}
