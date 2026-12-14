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
  DEFAULT_USER_SEND_TZ,
  LUNAR_DAY_BOUNDARY_TZ,
  TIMEZONE_CONFIG,
  dateToIso,
  getCuSekDateForImlekYear,
  getSupportedRangeWarning,
  isWithinSupportedRange,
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

import {
  computeAges,
  computeMourningMilestones,
  convertBidirectionalDate,
  formatFamilyReminderMessage,
  getBirthdayReminderSchedule,
  resolveLunarFamilyDateInYear,
} from '../assets/family.js';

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

// =========================================================================
// Fase 1: Penjagaan rentang 2026-2035, pisah TZ, & leap_only skip reason (3 assertions)
// =========================================================================
checkBlock('F1.1.rangeGuard(2026..2035)', () => {
  assert.equal(isWithinSupportedRange(2025), false);
  assert.ok(getSupportedRangeWarning(2025));
  assert.equal(isWithinSupportedRange(2027), true);
  assert.equal(getSupportedRangeWarning(2027), null);
  assert.equal(isWithinSupportedRange(2036), false);
  assert.ok(getSupportedRangeWarning(2036));
  return 'peringatan di luar 2026-2035, null di dalam';
});

checkBlock('F1.2.timezoneSplit(UTC+8 vs WIB)', () => {
  assert.equal(LUNAR_DAY_BOUNDARY_TZ, 'Asia/Hong_Kong');
  assert.equal(DEFAULT_USER_SEND_TZ, 'Asia/Jakarta');
  assert.notEqual(TIMEZONE_CONFIG.lunarBoundaryTz, TIMEZONE_CONFIG.defaultSendTz);
  return 'lunar=Asia/Hong_Kong (UTC+8), kirim=Asia/Jakarta (WIB)';
});

checkBlock('F1.3.leapOnlySkipReason(7/15, 2027)', () => {
  const res = resolveLunarFamilyDateInYear({
    lunarMonth: 7,
    lunarDay: 15,
    targetLunarYear: 2027,
    leapPolicy: 'leap_only',
  });
  assert.equal(res.length, 1);
  assert.equal(res[0].skipped, true);
  assert.match(res[0].reason, /tidak memiliki bulan kabisat 7/i);
  return 'skipped=true + reason jelas';
});

// =========================================================================
// Fase 2: Golden Tests Tanggal Keluarga (11 assertions)
// =========================================================================
checkBlock('F2.1.lahir(1968-05-15 -> lunar 4/19; ultah 2027 & 2028)', () => {
  const conv = convertBidirectionalDate({ inputMode: 'solar', solarDate: '1968-05-15' });
  assert.equal(conv.lunarMonth, 4);
  assert.equal(conv.lunarDay, 19);
  const u2027 = resolveLunarFamilyDateInYear({ lunarMonth: 4, lunarDay: 19, targetLunarYear: 2027 });
  const u2028 = resolveLunarFamilyDateInYear({ lunarMonth: 4, lunarDay: 19, targetLunarYear: 2028 });
  assert.equal(u2027[0].solarIso, '2027-05-24');
  assert.equal(u2028[0].solarIso, '2028-05-13');
  return '4/19; 2027=2027-05-24; 2028=2028-05-13';
});

checkBlock('F2.2.lunar(12/30, target 2027)', () => {
  const res = resolveLunarFamilyDateInYear({ lunarMonth: 12, lunarDay: 30, targetLunarYear: 2027 });
  assert.equal(res[0].solarIso, '2028-01-25');
  assert.equal(res[0].lunarDay, 29);
  assert.equal(res[0].shifted, true);
  assert.match(res[0].note, /29 hari/i);
  return '2028-01-25 (geser 29 + catatan)';
});

checkBlock('F2.3.lunar(3/30, target 2027)', () => {
  const res = resolveLunarFamilyDateInYear({ lunarMonth: 3, lunarDay: 30, targetLunarYear: 2027 });
  assert.equal(res[0].solarIso, '2027-05-05');
  assert.equal(res[0].lunarDay, 29);
  assert.equal(res[0].shifted, true);
  assert.match(res[0].note, /29 hari/i);
  return '2027-05-05 (geser 29 + catatan)';
});

checkBlock('F2.4.lunar(5/30, target 2027)', () => {
  const res = resolveLunarFamilyDateInYear({ lunarMonth: 5, lunarDay: 30, targetLunarYear: 2027 });
  assert.equal(res[0].solarIso, '2027-07-03');
  assert.equal(res[0].lunarDay, 29);
  assert.equal(res[0].shifted, true);
  assert.match(res[0].note, /29 hari/i);
  return '2027-07-03 (geser 29 + catatan)';
});

checkBlock('F2.5.lunar(8/30, target 2027)', () => {
  const res = resolveLunarFamilyDateInYear({ lunarMonth: 8, lunarDay: 30, targetLunarYear: 2027 });
  assert.equal(res[0].solarIso, '2027-09-29');
  assert.equal(res[0].lunarDay, 29);
  assert.equal(res[0].shifted, true);
  assert.match(res[0].note, /29 hari/i);
  return '2027-09-29 (geser 29 + catatan)';
});

checkBlock('F2.6.kabisat(1968 7/15 kabisat vs biasa)', () => {
  const leap = convertBidirectionalDate({ inputMode: 'lunar', lunarYear: 1968, lunarMonth: 7, lunarDay: 15, isLeapMonth: true });
  const normal = convertBidirectionalDate({ inputMode: 'lunar', lunarYear: 1968, lunarMonth: 7, lunarDay: 15, isLeapMonth: false });
  assert.equal(leap.solarIso, '1968-09-07');
  assert.equal(normal.solarIso, '1968-08-08');
  return 'kabisat=1968-09-07, biasa=1968-08-08';
});

checkBlock('F2.7.lahirKabisat(7/15, target 2027 tanpa kabisat)', () => {
  const res = resolveLunarFamilyDateInYear({
    lunarMonth: 7,
    lunarDay: 15,
    targetLunarYear: 2027,
    isBornLeapMonth: true,
    leapPolicy: 'normal_only',
  });
  assert.equal(res[0].solarIso, '2027-08-16');
  return '2027-08-16';
});

checkBlock('F2.8.lunar(6/15, target 2036 policy both)', () => {
  const res = resolveLunarFamilyDateInYear({
    lunarMonth: 6,
    lunarDay: 15,
    targetLunarYear: 2036,
    leapPolicy: 'both',
  });
  assert.deepEqual(res.map((r) => r.solarIso), ['2036-07-08', '2036-08-06']);
  return '[2036-07-08, 2036-08-06]';
});

checkBlock('F2.9.usiaUltahBesar(lahir 1968, ultah lunar 2027)', () => {
  const ages = computeAges(1968, 2027);
  assert.equal(ages.usiaKtp, 59);
  assert.equal(ages.usiaTionghoa, 60);
  assert.equal(ages.ultahBesar, true);
  const sched = getBirthdayReminderSchedule('2027-05-24', { isUltahBesar: ages.ultahBesar });
  assert.deepEqual(sched.map((s) => s.label), ['H-30', 'H-7', 'H-3', 'H-1', 'Hari-H']);
  return 'KTP 59, Tionghoa 60, ultah_besar=true (+ H-30)';
});

checkBlock('F2.10.nadaPesanJiRi(tanpa emoji ceria & tanpa selamat)', () => {
  const msg = formatFamilyReminderMessage(
    { nama: 'Papa', jenis: 'ji_ri', tahun_wafat: 2024, perkiraan: true, catatan_sesaji: 'buah, teh, gin cua, foto Papa' },
    { solarIso: '2027-09-12', lunarYear: 2027, lunarMonth: 8, lunarDay: 12, note: '' },
    { daysBefore: 0 }
  );
  assert.match(msg, /Hari ini peringatan 3 tahun Papa\. Sesaji: buah, teh, gin cua, foto Papa\./);
  assert.doesNotMatch(msg, /selamat/i);
  assert.doesNotMatch(msg, /[🎂🎉🏮🧧✨😊🥳]/u);
  assert.match(msg, /perkiraan/i);
  return 'tenang, tanpa selamat/emoji ceria + catatan perkiraan';
});

checkBlock('F2.11.masaBerkabung(inclusive vs exclusive + NEEDS_VERIFICATION)', () => {
  const inc = computeMourningMilestones('2027-01-10', 'inclusive');
  const exc = computeMourningMilestones('2027-01-10', 'exclusive');
  assert.equal(inc[0].solarIso, '2027-01-16'); // 7 hari inclusive
  assert.equal(exc[0].solarIso, '2027-01-17'); // 7 hari exclusive
  assert.equal(inc.length, 5);
  assert.ok(inc.every((m) => m.needsVerification === true));
  assert.ok(exc.every((m) => m.needsVerification === true));
  return 'inclusive 7h=2027-01-16, exclusive 7h=2027-01-17 (NEEDS_VERIFICATION)';
});

console.log(`TOTAL: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
