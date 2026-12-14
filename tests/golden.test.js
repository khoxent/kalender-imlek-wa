/**
 * tests/golden.test.js — SATU-SATUNYA SUITE TEST RESMI (PLAN.md Lampiran B: B1–B7 + Ceng Beng).
 * Jalankan: npm test
 *
 * Output mentah per baris:
 * - B1–B5 = 30 assertion (termasuk `lunarToSolar(2027,1,1) -> 2027-02-06 PASS`)
 * - B6    = 1 assertion (ultah lunar tanggal 30 di bulan pendek)
 * - B7    = 6 assertion (gabung agenda, DONE, STOP, Ti Kong H-1 22:30, idempotensi, maks 3 pesan)
 * - F0.4  = 1 assertion (Ceng Beng 05:30 & 07:00, bukan 17:00)
 * Total   = 38 assertion.
 */

import assert from 'node:assert/strict';

import {
  dateToIso,
  getCuSekDateForImlekYear,
  lastDayOfLunarMonth,
  leapMonthOf,
  lunarToSolar,
  lunarToSolarIso,
  monthLength,
  solarToLunar,
} from '../assets/lunar.js';

import {
  buildMergedAgendaTitle,
  createReminderDispatcher,
  getEventsOnCalendarDate,
  getRemindersScheduledToSendOn,
} from '../assets/events.js';

import { resolveLunarFamilyDateInYear } from '../assets/family.js';

let passed = 0;
let failed = 0;

function checkEqual(label, actual, expected) {
  if (actual === expected) {
    passed += 1;
    console.log(`${label} -> ${actual} PASS`);
  } else {
    failed += 1;
    console.log(`${label} -> ${actual} FAIL (expected ${expected})`);
  }
}

function checkBlock(label, fn) {
  try {
    const summary = fn();
    passed += 1;
    console.log(`${label} -> ${summary} PASS`);
  } catch (err) {
    failed += 1;
    console.log(`${label} -> FAIL (${err.message})`);
  }
}

// =========================================================================
// B1. Tanggal Imlek (7 assertions)
// =========================================================================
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
  const actual = dateToIso(lunarToSolar(y, 1, 1));
  const iso = lunarToSolarIso(y, 1, 1);
  checkEqual(`lunarToSolar(${y},1,1)`, actual === iso ? actual : `MISMATCH(${actual}/${iso})`, exp);
}

// =========================================================================
// B2. Bulan kabisat (10 assertions)
// =========================================================================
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
  checkEqual(`leapMonthOf(${y})`, String(leapMonthOf(y)), String(exp));
}

// =========================================================================
// B3. Malam Imlek / Cu Sek (7 assertions)
// =========================================================================
const b3 = [
  [2026, '2026-02-16', 12, 29],
  [2027, '2027-02-05', 12, 29],
  [2028, '2028-01-25', 12, 29],
  [2029, '2029-02-12', 12, 29],
  [2030, '2030-02-02', 12, 30],
  [2031, '2031-01-22', 12, 29],
  [2032, '2032-02-10', 12, 29],
];
for (const [imlekYear, iso, expM, expD] of b3) {
  const cuSekIso = getCuSekDateForImlekYear(imlekYear);
  const l = solarToLunar(iso);
  const lastD = lastDayOfLunarMonth(l.year, 12);
  const hasRule = getEventsOnCalendarDate(iso).some((e) => e.id === 'cu_sek');
  const actual = cuSekIso === iso && lastD === expD && hasRule
    ? `lunar ${l.month}/${l.day}`
    : `MISMATCH(cuSek=${cuSekIso},last=${lastD},rule=${hasRule})`;
  checkEqual(`cuSek(${iso})`, actual, `lunar ${expM}/${expD}`);
}

// =========================================================================
// B4. Tanggal yang sudah tampil di situs (5 assertions)
// =========================================================================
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
  checkEqual(`solarToLunar(${iso})`, actual, `lunar ${expLunar} (${expEvent})`);
}

// =========================================================================
// B5. Panjang bulan lunar 2027 (1 assertion)
// =========================================================================
const lengths2027 = Array.from({ length: 12 }, (_, i) => monthLength(2027, i + 1));
checkEqual(
  'monthLength(2027,1..12)',
  `[${lengths2027.join(',')}]`,
  '[30,30,29,30,29,29,30,29,29,30,30,29]'
);

// =========================================================================
// B6. Ultah lunar tanggal 30 di bulan pendek (1 assertion)
// =========================================================================
checkBlock('B6.ultahLunar(12/30, 2027)', () => {
  const res = resolveLunarFamilyDateInYear({
    lunarMonth: 12,
    lunarDay: 30,
    targetLunarYear: 2027,
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].solarIso, '2028-01-25');
  assert.equal(res[0].lunarDay, 29);
  assert.equal(res[0].shifted, true);
  assert.match(res[0].note, /bulan ini hanya 29 hari/i);
  return '2028-01-25 (digeser ke 29 + catatan)';
});

// =========================================================================
// B7. Perilaku pengingat / createReminderDispatcher (6 assertions)
// =========================================================================
checkBlock('B7a.mergeSameDate(4 pasangan 2027)', () => {
  const pairs = [
    ['2027-02-06', 'Ce It + IMLEK'],
    ['2027-02-20', 'Cap Go + Cap Go Meh'],
    ['2027-08-02', 'Ce It + Buka Pintu Arwah'],
    ['2027-09-15', 'Cap Go + Tiong Chiu'],
  ];
  const dispatcher = createReminderDispatcher();
  for (const [iso, expectedTitle] of pairs) {
    const scheduled = getRemindersScheduledToSendOn(iso);
    assert.ok(scheduled.length >= 2, `${iso} punya >=2 agenda`);
    assert.equal(buildMergedAgendaTitle(scheduled), expectedTitle);
    const out = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: iso, slotTime: '07:00' });
    assert.equal(out.sent, true);
    assert.equal(dispatcher.getLogForDate(iso).length, 1);
    assert.equal(out.message.mergedTitle, expectedTitle);
    assert.equal(out.message.buttons.length, 3);
  }
  return '1 pesan/tanggal, 3 tombol';
});

checkBlock('B7b.tapDONE(07:00)', () => {
  const dispatcher = createReminderDispatcher();
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-06', slotTime: '07:00' }).sent, true);
  dispatcher.handleAction('ibu1', '2027-02-06', 'DONE');
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-06', slotTime: '13:00' }).sent, false);
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-06', slotTime: '17:00' }).sent, false);
  assert.equal(dispatcher.getLogForDate('2027-02-06').length, 1);
  return 'tidak kirim 13:00 & 17:00';
});

checkBlock('B7c.tapSTOP(hari ini berhenti, besok jalan)', () => {
  const dispatcher = createReminderDispatcher();
  dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '07:00' });
  dispatcher.handleAction('ibu1', '2027-02-05', 'STOP');
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '13:00' }).sent, false);
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '17:00' }).sent, false);
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-06', slotTime: '07:00' }).sent, true);
  return 'berhenti 2027-02-05, jalan lagi 2027-02-06';
});

checkBlock('B7d.tiKong2027(H-1 22:30)', () => {
  const dispatcher = createReminderDispatcher();
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-14', slotTime: '07:00' }).sent, false);
  const malam = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-13', slotTime: '22:30' });
  assert.equal(malam.sent, true);
  assert.match(malam.message.text, /Ti Kong/i);
  assert.match(malam.message.text, /tebu/i);
  return 'kirim 2027-02-13 22:30, tidak kirim 2027-02-14 07:00';
});

checkBlock('B7e.idempotensi(2x run -> 1 pesan)', () => {
  const dispatcher = createReminderDispatcher();
  const first = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-01-08', slotTime: '07:00' });
  const second = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-01-08', slotTime: '07:00' });
  assert.equal(first.sent, true);
  assert.equal(second.sent, false);
  assert.equal(second.reason, 'DUPLICATE_IDEMPOTENT');
  assert.equal(dispatcher.getLogForDate('2027-01-08').length, 1);
  return 'DUPLICATE_IDEMPOTENT (1 pesan)';
});

checkBlock('B7f.noResponseStop(maks 3 pesan)', () => {
  const dispatcher = createReminderDispatcher();
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '07:00' }).sent, true);
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '13:00' }).sent, true);
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '17:00' }).sent, true);
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '20:00' }).sent, false);
  assert.equal(dispatcher.getLogForDate('2027-02-05').length, 3);
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-07', slotTime: '07:00' }).sent, false);
  return 'berhenti setelah 17:00 (3 pesan)';
});

// =========================================================================
// Fase 0.4: Ceng Beng 05:30 & 07:00, bukan 17:00 (1 assertion)
// =========================================================================
checkBlock('F0.4.cengBeng2027(05:30 & 07:00)', () => {
  const dispatcher = createReminderDispatcher();
  const r0530 = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-04-05', slotTime: '05:30' });
  const r0700 = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-04-05', slotTime: '07:00' });
  const r1700 = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-04-05', slotTime: '17:00' });
  assert.equal(r0530.sent, true);
  assert.equal(r0700.sent, true);
  assert.equal(r1700.sent, false);
  assert.equal(r0530.message.needsVerification, true);
  return 'kirim 05:30 & 07:00, tidak kirim 17:00 (NEEDS_VERIFICATION)';
});

console.log(`TOTAL: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
