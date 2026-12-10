/**
 * ISO/IEC 15417 Code 128 barcode encoder.
 * Produces scannable 1D barcode bar geometry (with Code 128C numeric-pair compression
 * and Code 128B alphanumeric support) suitable for SVG rendering, camera scanners, and
 * handheld laser/CCD barcode readers.
 */

// 107 Code 128 symbol patterns: [bar, space, bar, space, bar, space] (index 106 Stop has 7 elements)
const CODE128_PATTERNS: readonly number[][] = [
  [2, 1, 2, 2, 2, 2], // 0
  [2, 2, 2, 1, 2, 2], // 1
  [2, 2, 2, 2, 2, 1], // 2
  [1, 2, 1, 2, 2, 3], // 3
  [1, 2, 1, 3, 2, 2], // 4
  [1, 3, 1, 2, 2, 2], // 5
  [1, 2, 2, 2, 1, 3], // 6
  [1, 2, 2, 3, 1, 2], // 7
  [1, 3, 2, 2, 1, 2], // 8
  [2, 2, 1, 2, 1, 3], // 9
  [2, 2, 1, 3, 1, 2], // 10
  [2, 3, 1, 2, 1, 2], // 11
  [1, 1, 2, 2, 3, 2], // 12
  [1, 2, 2, 1, 3, 2], // 13
  [1, 2, 2, 2, 3, 1], // 14
  [1, 1, 3, 2, 2, 2], // 15
  [1, 2, 3, 1, 2, 2], // 16
  [1, 2, 3, 2, 2, 1], // 17
  [2, 2, 3, 2, 1, 1], // 18
  [2, 2, 1, 1, 3, 2], // 19
  [2, 2, 1, 2, 3, 1], // 20
  [2, 1, 3, 2, 1, 2], // 21
  [2, 2, 3, 1, 1, 2], // 22
  [3, 1, 2, 1, 3, 1], // 23
  [3, 1, 1, 2, 2, 2], // 24
  [3, 2, 1, 1, 2, 2], // 25
  [3, 2, 1, 2, 2, 1], // 26
  [3, 1, 2, 2, 1, 2], // 27
  [3, 2, 2, 1, 1, 2], // 28
  [3, 2, 2, 2, 1, 1], // 29
  [2, 1, 2, 1, 2, 3], // 30
  [2, 1, 2, 3, 2, 1], // 31
  [2, 3, 2, 1, 2, 1], // 32
  [1, 1, 1, 3, 2, 3], // 33
  [1, 3, 1, 1, 2, 3], // 34
  [1, 3, 1, 3, 2, 1], // 35
  [1, 1, 2, 3, 1, 3], // 36
  [1, 3, 2, 1, 1, 3], // 37
  [1, 3, 2, 3, 1, 1], // 38
  [2, 1, 1, 3, 1, 3], // 39
  [2, 3, 1, 1, 1, 3], // 40
  [2, 3, 1, 3, 1, 1], // 41
  [1, 1, 2, 1, 3, 3], // 42
  [1, 1, 2, 3, 3, 1], // 43
  [1, 3, 2, 1, 3, 1], // 44
  [1, 1, 3, 1, 2, 3], // 45
  [1, 1, 3, 3, 2, 1], // 46
  [1, 3, 3, 1, 2, 1], // 47
  [3, 1, 3, 1, 2, 1], // 48
  [2, 1, 1, 3, 3, 1], // 49
  [2, 3, 1, 1, 3, 1], // 50
  [2, 1, 3, 1, 1, 3], // 51
  [2, 1, 3, 3, 1, 1], // 52
  [2, 1, 3, 1, 3, 1], // 53
  [3, 1, 1, 1, 2, 3], // 54
  [3, 1, 1, 3, 2, 1], // 55
  [3, 3, 1, 1, 2, 1], // 56
  [3, 1, 2, 1, 1, 3], // 57
  [3, 1, 2, 3, 1, 1], // 58
  [3, 3, 2, 1, 1, 1], // 59
  [3, 1, 4, 1, 1, 1], // 60
  [2, 2, 1, 4, 1, 1], // 61
  [4, 3, 1, 1, 1, 1], // 62
  [1, 1, 1, 2, 2, 4], // 63
  [1, 1, 1, 4, 2, 2], // 64
  [1, 2, 1, 1, 2, 4], // 65
  [1, 2, 1, 4, 2, 1], // 66
  [1, 4, 1, 1, 2, 2], // 67
  [1, 4, 1, 2, 2, 1], // 68
  [1, 1, 2, 2, 1, 4], // 69
  [1, 1, 2, 4, 1, 2], // 70
  [1, 2, 2, 1, 1, 4], // 71
  [1, 2, 2, 4, 1, 1], // 72
  [1, 4, 2, 1, 1, 2], // 73
  [1, 4, 2, 2, 1, 1], // 74
  [2, 4, 1, 2, 1, 1], // 75
  [2, 2, 1, 1, 1, 4], // 76
  [4, 1, 3, 1, 1, 1], // 77
  [2, 4, 1, 1, 1, 2], // 78
  [1, 3, 4, 1, 1, 1], // 79
  [1, 1, 1, 2, 4, 2], // 80
  [1, 2, 1, 1, 4, 2], // 81
  [1, 2, 1, 2, 4, 1], // 82
  [1, 1, 4, 2, 1, 2], // 83
  [1, 2, 4, 1, 1, 2], // 84
  [1, 2, 4, 2, 1, 1], // 85
  [4, 1, 1, 2, 1, 2], // 86
  [4, 2, 1, 1, 1, 2], // 87
  [4, 2, 1, 2, 1, 1], // 88
  [2, 1, 2, 1, 4, 1], // 89
  [2, 1, 4, 1, 2, 1], // 90
  [4, 1, 2, 1, 2, 1], // 91
  [1, 1, 1, 1, 4, 3], // 92
  [1, 1, 1, 3, 4, 1], // 93
  [1, 3, 1, 1, 4, 1], // 94
  [1, 1, 4, 1, 1, 3], // 95
  [1, 1, 4, 3, 1, 1], // 96
  [4, 1, 1, 1, 1, 3], // 97
  [4, 1, 1, 3, 1, 1], // 98
  [1, 1, 3, 1, 4, 1], // 99  (Code C switch)
  [1, 1, 4, 1, 3, 1], // 100 (Code B switch)
  [3, 1, 1, 1, 4, 1], // 101 (Code A switch)
  [4, 1, 1, 1, 3, 1], // 102 (FNC1)
  [2, 1, 1, 4, 1, 2], // 103 (Start A)
  [2, 1, 1, 2, 1, 4], // 104 (Start B)
  [2, 1, 1, 2, 3, 2], // 105 (Start C)
  [2, 3, 3, 1, 1, 1, 2], // 106 (Stop)
];

const START_B = 104;
const START_C = 105;
const CODE_C = 99;
const CODE_B = 100;
const STOP = 106;
const QUIET_MODULES = 10;

export interface Code128Bar {
  x: number;
  width: number;
}

export interface Code128Encoding {
  value: string;
  bars: Code128Bar[];
  totalModules: number;
  quietModules: number;
}

function isDigitAt(s: string, index: number): boolean {
  if (index < 0 || index >= s.length) return false;
  const c = s.charCodeAt(index);
  return c >= 48 && c <= 57;
}

function countConsecutiveDigits(s: string, start: number): number {
  let count = 0;
  while (start + count < s.length && isDigitAt(s, start + count)) {
    count++;
  }
  return count;
}

function sanitizeCode128Text(raw: string): string {
  const clean = (raw || '').trim();
  const safe = Array.from(clean)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code <= 126;
    })
    .join('');
  return safe || '000000';
}

export function encodeCode128(rawValue: string): Code128Encoding {
  const value = sanitizeCode128Text(rawValue);
  const codes: number[] = [];

  let i = 0;
  const initialDigits = countConsecutiveDigits(value, 0);
  let mode: 'B' | 'C' =
    initialDigits >= 4 || (initialDigits === value.length && initialDigits >= 2) ? 'C' : 'B';

  codes.push(mode === 'C' ? START_C : START_B);

  while (i < value.length) {
    if (mode === 'C') {
      if (isDigitAt(value, i) && isDigitAt(value, i + 1)) {
        codes.push(Number(value.slice(i, i + 2)));
        i += 2;
      } else {
        codes.push(CODE_B);
        mode = 'B';
      }
    } else {
      const digitsAhead = countConsecutiveDigits(value, i);
      const remaining = value.length - i;
      if (digitsAhead >= 4 || (digitsAhead === remaining && digitsAhead >= 2)) {
        codes.push(CODE_C);
        mode = 'C';
      } else {
        const charCode = value.charCodeAt(i);
        codes.push(charCode - 32);
        i += 1;
      }
    }
  }

  let checksum = codes[0];
  for (let pos = 1; pos < codes.length; pos++) {
    checksum += codes[pos] * pos;
  }
  codes.push(checksum % 103);
  codes.push(STOP);

  const bars: Code128Bar[] = [];
  let cursor = QUIET_MODULES;

  for (const sym of codes) {
    const pattern = CODE128_PATTERNS[sym];
    for (let idx = 0; idx < pattern.length; idx++) {
      const w = pattern[idx];
      if (idx % 2 === 0) {
        bars.push({ x: cursor, width: w });
      }
      cursor += w;
    }
  }

  const totalModules = cursor + QUIET_MODULES;

  return {
    value,
    bars,
    totalModules,
    quietModules: QUIET_MODULES,
  };
}
