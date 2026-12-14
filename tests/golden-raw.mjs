/**
 * tests/golden-raw.mjs — Lampiran B bagian B1–B5 (30 assertion, output mentah per baris).
 * Jalankan: node tests/golden-raw.mjs
 */

import {
  dateToIso,
  getCuSekDateForImlekYear,
  leapMonthOf,
  lunarToSolar,
  monthLength,
  solarToLunar,
} from '../assets/lunar.js';

import { getEventsOnCalendarDate } from '../assets/events.js';

let passed = 0;
let failed = 0;

function check(label, actual, expected) {
  const ok = actual === expected;
  if (ok) {
    passed += 1;
    console.log(`${label} -> ${actual} PASS`);
  } else {
    failed += 1;
    console.log(`${label} -> ${actual} FAIL (expected ${expected})`);
  }
}

// B1. Tanggal Imlek (7 assertions)
const b1 = [
  [2024, '2024-02-10'],
  [2025, '2025-01-29'],
  [2026, '2026-02-17'],
  [2027, '2027-02-06'],
  [2028, '2028-01-26'],
  [2029, '2029-02-13'],
  [2030, '2030-02-03'],
];
for (const [y, exp] of b1) {
  check(`lunarToSolar(${y},1,1)`, dateToIso(lunarToSolar(y, 1, 1)), exp);
}

// B2. Bulan kabisat (10 assertions)
const b2 = [
  [2017, 6],
  [2020, 4],
  [2023, 2],
  [2025, 6],
  [2028, 5],
  [2031, 3],
  [2033, 11],
  [2036, 6],
  [2026, 0],
  [2027, 0],
];
for (const [y, exp] of b2) {
  check(`leapMonthOf(${y})`, String(leapMonthOf(y)), String(exp));
}

// B3. Malam Imlek / Cu Sek (7 assertions)
const b3 = [
  [2026, '2026-02-16', '12/29'],
  [2027, '2027-02-05', '12/29'],
  [2028, '2028-01-25', '12/29'],
  [2029, '2029-02-12', '12/29'],
  [2030, '2030-02-02', '12/30'],
  [2031, '2031-01-22', '12/29'],
  [2032, '2032-02-10', '12/29'],
];
for (const [imlekYear, iso, expLunar] of b3) {
  const cuSekIso = getCuSekDateForImlekYear(imlekYear);
  const l = solarToLunar(iso);
  const actual = cuSekIso === iso ? `lunar ${l.month}/${l.day}` : `MISMATCH(${cuSekIso})`;
  check(`cuSek(${iso})`, actual, `lunar ${expLunar}`);
}

// B4. Tanggal yang sudah tampil di situs (5 assertions)
const b4 = [
  ['2026-12-22', '11/14', 'tang_cek'],
  ['2026-12-23', '11/15', 'cap_go'],
  ['2027-01-08', '12/1', 'ce_it'],
  ['2027-01-22', '12/15', 'cap_go'],
  ['2027-01-31', '12/24', 'dewa_dapur'],
];
for (const [iso, expLunar, expEvent] of b4) {
  const l = solarToLunar(iso);
  const evs = getEventsOnCalendarDate(iso).map((e) => e.id);
  const actual = evs.includes(expEvent)
    ? `lunar ${l.month}/${l.day} (${expEvent})`
    : `lunar ${l.month}/${l.day} (missing ${expEvent})`;
  check(`solarToLunar(${iso})`, actual, `lunar ${expLunar} (${expEvent})`);
}

// B5. Panjang bulan lunar 2027 (1 assertion)
const lengths2027 = Array.from({ length: 12 }, (_, i) => monthLength(2027, i + 1));
check(
  'monthLength(2027,1..12)',
  `[${lengths2027.join(',')}]`,
  '[30,30,29,30,29,29,30,29,29,30,30,29]'
);

console.log(`TOTAL: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
