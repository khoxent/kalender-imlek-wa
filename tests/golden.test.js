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
  planDailySlotBatches,
} from '../assets/events.js';

import {
  DEFAULT_MOURNING_CONVENTION,
  buildFamilyWhatsAppPayload,
  computeAges,
  computeMourningMilestones,
  convertBidirectionalDate,
  formatFamilyReminderMessage,
  getBirthdayReminderSchedule,
  resolveLunarFamilyDateInYear,
} from '../assets/family.js';

import {
  DAILY_RUN_SLOTS,
  createFonnteProvider,
  createMetaCloudProvider,
  createWhatsAppReminderEngine,
  isAllowedByQuietHours,
  parseButtonPayload,
} from '../assets/whatsapp.js';

import {
  AGENDA_SHEET_HEADERS,
  dryRunDumbSenderQuery,
  formatAgendaRowsAsTsv,
  generateAnnualAgendaRows,
} from '../assets/schedule-generator.js';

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

// =========================================================================
// Syarat S1, S2, S3 & Fase 3: Mesin Pengingat & WhatsApp (9 assertions)
// =========================================================================
async function checkBlockAsync(label, fn) {
  try {
    const summary = await fn();
    passed += 1;
    console.log(`${label} -> ${summary} PASS`);
  } catch (err) {
    failed += 1;
    console.log(`${label} -> FAIL (${err.message})`);
  }
}

checkBlock('S1.perSlotBirthday(Mama H-30 vs Hari-H + Tgl 19 Bln 4 Imlek)', () => {
  const mama = {
    id: 'fam_mama',
    nama: 'Mama',
    jenis: 'ultah_lunar',
    tahun_lahir: 1968,
    usia_tionghoa: false,
  };
  const occ = { solarIso: '2027-05-24', lunarYear: 2027, lunarMonth: 4, lunarDay: 19, isLeapMonth: false, note: '' };
  const h30 = buildFamilyWhatsAppPayload(mama, occ, { daysBefore: 30, userId: 'ibu' });
  const h0 = buildFamilyWhatsAppPayload(mama, occ, { daysBefore: 0, userId: 'ibu' });
  assert.notEqual(h30.text, h0.text);
  assert.match(h30.text, /30 hari lagi Ultah Besar Mama/);
  assert.match(h30.text, /Tgl 19 Bln 4 Imlek/);
  assert.match(h30.text, /kue persik/i);
  assert.doesNotMatch(h30.text, /Pengingat Hari-H|Hari ini ultah/i);
  assert.match(h0.text, /Hari ini ultah Mama/);
  assert.match(h0.text, /Tgl 19 Bln 4 Imlek/);
  assert.doesNotMatch(h0.text, /30 hari lagi/i);
  assert.equal(h30.buttons.length, 3);
  assert.equal(h0.buttons.length, 3);
  assert.equal(h0.buttons[0].label, '✅ Sudah ucapkan');
  assert.equal(h0.buttons[1].label, '📞 Ingatkan anak');
  return 'H-30 beda dari Hari-H, pakai "Tgl 19 Bln 4 Imlek", 3 tombol';
});

checkBlock('S1.perSlotJiRi(Papa H-7 vs Hari-H)', () => {
  const papa = { nama: 'Papa', jenis: 'ji_ri', tahun_wafat: 2024, perkiraan: true, catatan_sesaji: 'buah, teh, gin cua, foto Papa' };
  const occ = { solarIso: '2027-09-12', lunarYear: 2027, lunarMonth: 8, lunarDay: 12, isLeapMonth: false, note: '' };
  const h7 = formatFamilyReminderMessage(papa, occ, { daysBefore: 7 });
  const h0 = formatFamilyReminderMessage(papa, occ, { daysBefore: 0 });
  assert.notEqual(h7, h0);
  assert.match(h7, /^7 hari lagi peringatan 3 tahun Papa/);
  assert.match(h7, /Tgl 12 Bln 8 Imlek/);
  assert.match(h0, /^Hari ini peringatan 3 tahun Papa/);
  assert.doesNotMatch(h7 + h0, /selamat|[🎂🎉🏮🧧✨]/iu);
  return 'H-7 beda dari Hari-H, tenang tanpa selamat/emoji';
});

await checkBlockAsync('S2.merge4SlotsNoDrop(4 agenda beda slot -> <=3 pesan, 0 hilang)', async () => {
  const events4 = [
    { id: 'ceng_beng', name: 'Ceng Beng', shortName: 'Ceng Beng', slots: ['05:30', '07:00'], perlengkapan: 'Bunga & buah.' },
    { id: 'ce_it', name: 'Sembahyang Ce It', shortName: 'Ce It', slots: ['07:00', '13:00'], perlengkapan: 'Hio & teh.' },
    { id: 'sejit_kwan_im', name: 'Sejit Kwan Im', shortName: 'Kwan Im', slots: ['13:00'], perlengkapan: 'Hidangan vegetarian.' },
    { id: 'ultah_mama', name: 'Ultah Mama', shortName: 'Ultah Mama', slots: ['17:00'], perlengkapan: 'Mie panjang umur.' },
  ];
  const plan = planDailySlotBatches(events4, { maxMessagesPerDay: 3 });
  assert.ok(plan.slots.length <= 3);
  assert.equal(plan.overflowMerged, true);
  assert.ok(plan.founderWarning && plan.founderWarning.length > 0);

  const mockSent = [];
  const engine = createWhatsAppReminderEngine({
    provider: { name: 'mock', async kirimPesan(n, i, t) { mockSent.push({ n, i, t }); return { ok: true, biaya: 0 }; } },
  });
  const run = await engine.runDayForUser({ userId: 'ibu1', nomor: '628123456', sendDateIso: '2027-04-05', events: events4 });
  assert.ok(run.sentMessages.length <= 3);
  const coveredIds = new Set(run.sentMessages.flatMap((m) => m.eventIds));
  for (const ev of events4) {
    assert.ok(coveredIds.has(ev.id), `Agenda ${ev.id} tidak boleh hilang`);
  }
  return `4 agenda -> ${run.sentMessages.length} pesan, semua 4 hadir + founderWarning`;
});

checkBlock('S3.targetYearGuard(lahir 1945-03-10 -> ultah 2027 normal) & fullDeathDate', () => {
  const conv = convertBidirectionalDate({ inputMode: 'solar', solarDate: '1945-03-10' });
  const u2027 = resolveLunarFamilyDateInYear({
    lunarMonth: conv.lunarMonth,
    lunarDay: conv.lunarDay,
    targetLunarYear: 2027,
  });
  assert.equal(u2027.length, 1);
  assert.equal(u2027[0].rangeWarning, null, 'Guard 2026-2035 berlaku pada tahun target 2027, bukan tahun lahir 1945');
  assert.equal(DEFAULT_MOURNING_CONVENTION, 'inclusive');
  const papaDeath = convertBidirectionalDate({ inputMode: 'lunar', lunarYear: 2024, lunarMonth: 8, lunarDay: 12 });
  assert.equal(papaDeath.solarIso, '2024-09-14');
  const milestones = computeMourningMilestones(papaDeath.solarIso, DEFAULT_MOURNING_CONVENTION);
  assert.equal(milestones.length, 5);
  return `lahir 1945->ultah 2027=${u2027[0].solarIso} (warning=null), default=${DEFAULT_MOURNING_CONVENTION}, papaWafat=2024-09-14`;
});

checkBlock('F3.1.dailySlotsAndQuietHours(05:30/07:00/13:00/17:00/22:30)', () => {
  assert.deepEqual(DAILY_RUN_SLOTS, ['05:30', '07:00', '13:00', '17:00', '22:30']);
  assert.equal(isAllowedByQuietHours('05:30'), false);
  assert.equal(isAllowedByQuietHours('05:30', { allowSpecialTime: true }), true);
  assert.equal(isAllowedByQuietHours('07:00'), true);
  assert.equal(isAllowedByQuietHours('22:30'), false);
  assert.equal(isAllowedByQuietHours('22:30', { allowSpecialTime: true }), true);
  return '5 slot persis + jam tenang 06:00-21:00 kecuali acara khusus';
});

await checkBlockAsync('F3.2.buttonsPayloadsSnoozeMax2AndStopReset', async () => {
  const p = parseButtonPayload('DONE:ce_it:2027-02-06');
  assert.deepEqual(p, { action: 'DONE', targetId: 'ce_it', dateIso: '2027-02-06' });

  const engine = createWhatsAppReminderEngine({
    provider: { name: 'mock', async kirimPesan() { return { ok: true, biaya: 0 }; } },
  });
  // Wajib 3 tombol
  await assert.rejects(
    () => engine.dispatchSingle({ userId: 'u1', nomor: '6281', agendaId: 'a1', tanggal: '2027-02-06', jam: '07:00', isi: 'tes', tombol: [{ label: '1', payload: 'DONE:a1:2027-02-06' }] }),
    /tepat 3 tombol/i
  );
  // SNOOZE maks 2x
  assert.equal(engine.handleWebhookPayload('SNOOZE:a1:2027-02-06', { userIdOverride: 'u1', currentTimeHHMM: '07:00' }).ok, true);
  assert.equal(engine.handleWebhookPayload('SNOOZE:a1:2027-02-06', { userIdOverride: 'u1', currentTimeHHMM: '08:00' }).ok, true);
  const s3 = engine.handleWebhookPayload('SNOOZE:a1:2027-02-06', { userIdOverride: 'u1', currentTimeHHMM: '09:00' });
  assert.equal(s3.ok, false);
  assert.equal(s3.reason, 'MAX_SNOOZE_2X');

  // STOP hari ini, besok reset otomatis
  engine.handleWebhookPayload('STOP:u2:2027-02-05');
  const buttons3 = [
    { label: '✅ Sudah sembahyang', payload: 'DONE:a1:2027-02-05' },
    { label: '⏰ Nanti 1 jam', payload: 'SNOOZE:a1:2027-02-05' },
    { label: '🔕 Stop hari ini', payload: 'STOP:u2:2027-02-05' },
  ];
  const rSame = await engine.dispatchSingle({ userId: 'u2', nomor: '6282', agendaId: 'a1', tanggal: '2027-02-05', jam: '07:00', isi: 'tes', tombol: buttons3 });
  assert.equal(rSame.sent, false);
  assert.equal(rSame.reason, 'STOPPED_TODAY');
  const rNext = await engine.dispatchSingle({ userId: 'u2', nomor: '6282', agendaId: 'a1', tanggal: '2027-02-06', jam: '07:00', isi: 'tes', tombol: buttons3 });
  assert.equal(rNext.sent, true);
  return '3 tombol wajib, SNOOZE maks 2x, STOP reset besok';
});

await checkBlockAsync('F3.3.idempotencyAndAppendOnlyLogSchema', async () => {
  const engine = createWhatsAppReminderEngine({
    provider: { name: 'fonnte', async kirimPesan() { return { ok: true, biaya: 0 }; } },
  });
  assert.equal(typeof engine.resetDate, 'undefined', 'Produksi tidak boleh punya resetDate/hapus log');
  const buttons3 = [
    { label: '✅ Sudah sembahyang', payload: 'DONE:ce_it:2027-01-08' },
    { label: '⏰ Nanti 1 jam', payload: 'SNOOZE:ce_it:2027-01-08' },
    { label: '🔕 Stop hari ini', payload: 'STOP:ibu:2027-01-08' },
  ];
  const r1 = await engine.dispatchSingle({ userId: 'ibu', nomor: '6281', agendaId: 'ce_it', tanggal: '2027-01-08', jam: '07:00', isi: 'Ce It', tombol: buttons3 });
  const r2 = await engine.dispatchSingle({ userId: 'ibu', nomor: '6281', agendaId: 'ce_it', tanggal: '2027-01-08', jam: '07:00', isi: 'Ce It', tombol: buttons3 });
  assert.equal(r1.sent, true);
  assert.equal(r2.sent, false);
  assert.equal(r2.reason, 'DUPLICATE_IDEMPOTENT');
  const logs = engine.getLogRows();
  assert.equal(logs.length, 1);
  assert.deepEqual(Object.keys(logs[0]), ['timestamp', 'user_id', 'agenda_id', 'jam', 'status', 'provider', 'error', 'biaya']);
  return 'idempoten + log append-only sesuai schema 6.6';
});

await checkBlockAsync('F3.4.retry3xAndFounderAlertOver20Pct', async () => {
  const attemptsByPhone = new Map();
  const founderAlerts = [];
  const engine = createWhatsAppReminderEngine({
    founderPhone: '628999FOUNDER',
    provider: {
      name: 'mock',
      async kirimPesan(nomor, isi) {
        if (nomor === '628999FOUNDER') { founderAlerts.push(isi); return { ok: true, biaya: 0 }; }
        const n = (attemptsByPhone.get(nomor) || 0) + 1;
        attemptsByPhone.set(nomor, n);
        if (nomor === '628_retry' && n < 3) throw new Error('timeout');
        if (nomor.startsWith('628_fail')) throw new Error('provider down');
        return { ok: true, biaya: 0 };
      },
    },
  });
  const btns = [
    { label: '✅ Sudah sembahyang', payload: 'DONE:ce_it:2027-02-06' },
    { label: '⏰ Nanti 1 jam', payload: 'SNOOZE:ce_it:2027-02-06' },
    { label: '🔕 Stop hari ini', payload: 'STOP:u:2027-02-06' },
  ];
  const batch = await engine.runBatch([
    { userId: 'u_ok', nomor: '628_ok', agendaId: 'ce_it', tanggal: '2027-02-06', jam: '07:00', isi: 'ok', tombol: btns },
    { userId: 'u_retry', nomor: '628_retry', agendaId: 'ce_it', tanggal: '2027-02-06', jam: '07:00', isi: 'retry', tombol: btns },
    { userId: 'u_fail1', nomor: '628_fail1', agendaId: 'ce_it', tanggal: '2027-02-06', jam: '07:00', isi: 'fail1', tombol: btns },
    { userId: 'u_fail2', nomor: '628_fail2', agendaId: 'ce_it', tanggal: '2027-02-06', jam: '07:00', isi: 'fail2', tombol: btns },
  ]);
  assert.equal(attemptsByPhone.get('628_retry'), 3);
  assert.equal(attemptsByPhone.get('628_fail1'), 3);
  assert.equal(batch.sent, 2);
  assert.equal(batch.failed, 2);
  assert.equal(batch.founderAlertSent, true);
  assert.equal(founderAlerts.length, 1);
  return 'retry 3x sukses + 50% gagal memicu alert founder';
});

await checkBlockAsync('F3.5.providerAbstraction(Fonnte vs Meta template tanpa newline / interactive)', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return { ok: true, status: 200 };
  };
  const fonnte = createFonnteProvider({ token: 'tok_pilot', fetchImpl: fakeFetch });
  const meta = createMetaCloudProvider({ accessToken: 'tok_prod', phoneNumberId: '12345', fetchImpl: fakeFetch });
  const btns = [
    { label: '✅ Sudah ucapkan', payload: 'DONE:mama:2027-05-24' },
    { label: '📞 Ingatkan anak', payload: 'REMIND_CHILD:mama:2027-05-24' },
    { label: '🔕 Stop hari ini', payload: 'STOP:ibu:2027-05-24' },
  ];
  const multilineMsg = '🌅 Selamat pagi, Bu.\n\nHari ini *IMLEK*.\nPerlengkapan: buah & hio.';
  const e1 = createWhatsAppReminderEngine({ provider: fonnte });
  const e2 = createWhatsAppReminderEngine({ provider: meta });
  assert.equal((await e1.dispatchSingle({ userId: 'ibu', nomor: '62811', agendaId: 'mama', tanggal: '2027-05-24', jam: '07:00', isi: multilineMsg, tombol: btns })).sent, true);
  assert.equal((await e2.dispatchSingle({ userId: 'ibu', nomor: '62811', agendaId: 'mama', tanggal: '2027-05-24', jam: '07:00', isi: multilineMsg, tombol: btns })).sent, true);
  await meta.kirimPesan('62811', 'Balasan 24 jam', btns, { inside24hWindow: true });
  assert.match(calls[0].url, /fonnte\.com/);
  assert.match(calls[1].url, /graph\.facebook\.com\/v21\.0\/12345\/messages/);
  assert.equal(calls[1].body.type, 'template', 'Inisiasi bisnis di luar 24 jam WAJIB type:template');
  const templateParam = calls[1].body.template.components[0].parameters[0].text;
  assert.equal(/[\r\n\t]/.test(templateParam), false, 'Parameter template Meta dilarang mengandung newline/tab');
  assert.equal(calls[2].body.type, 'interactive', 'Di dalam jendela 24 jam pakai type:interactive');
  return 'Fonnte + Meta (template 1 baris bebas newline, interactive di dalam 24j)';
});

// =========================================================================
// DRY-RUN WAJIB T1–T8: SATU SUMBER KEBENARAN (schedule-generator -> dumb sender)
// =========================================================================
const mamaConv = convertBidirectionalDate({ inputMode: 'solar', solarDate: '1968-05-15' });
const papaConv = convertBidirectionalDate({ inputMode: 'lunar', lunarYear: 2024, lunarMonth: 8, lunarDay: 12 });
const sampleFamily = [
  {
    id: 'fam_mama',
    nama: 'Mama',
    jenis: 'ultah_lunar',
    bulan_lunar: mamaConv.lunarMonth,
    hari_lunar: mamaConv.lunarDay,
    tahun_lahir: mamaConv.lunarYear,
    leap_policy: 'normal_only',
    usia_tionghoa: false,
    aktif: true,
  },
  {
    id: 'fam_papa',
    nama: 'Papa',
    jenis: 'ji_ri',
    bulan_lunar: papaConv.lunarMonth,
    hari_lunar: papaConv.lunarDay,
    tahun_wafat: papaConv.lunarYear,
    tanggal_wafat_masehi: papaConv.solarIso,
    leap_policy: 'normal_only',
    perkiraan: true,
    catatan_sesaji: 'buah, teh, gin cua, foto Papa',
    aktif: true,
  },
];

const generated12m = generateAnnualAgendaRows({
  userId: 'ibu_a',
  startDateIso: '2026-12-15',
  months: 12,
  familyMembers: sampleFamily,
});

checkBlock('T1.dryRun(2027-05-24 Mama -> Hari-H ultah besar)', () => {
  const hits = dryRunDumbSenderQuery(generated12m.rows, { tanggal_kirim: '2027-05-24', user_id: 'ibu_a' });
  assert.ok(hits.length >= 1, 'Harus ada pesan pada 2027-05-24');
  assert.match(hits[0].isi_pesan, /Hari ini ultah Mama/);
  assert.match(hits[0].isi_pesan, /ULTAH BESAR 60 TAHUN/);
  return `[${hits[0].jam_slot}] ${hits[0].isi_pesan}`;
});

checkBlock('T2.dryRun(2027-04-24 Mama -> naskah H-30, bukan Hari ini)', () => {
  const hits = dryRunDumbSenderQuery(generated12m.rows, { tanggal_kirim: '2027-04-24', user_id: 'ibu_a' });
  assert.ok(hits.length >= 1, 'Harus ada pesan pada 2027-04-24');
  assert.match(hits[0].isi_pesan, /30 hari lagi Ultah Besar Mama/);
  assert.doesNotMatch(hits[0].isi_pesan, /Hari ini/i);
  return `[${hits[0].jam_slot}] ${hits[0].isi_pesan}`;
});

checkBlock('T3.dryRun(2027-02-13 22:30 Ti Kong; 2027-02-14 07:00 kosong)', () => {
  const malam = dryRunDumbSenderQuery(generated12m.rows, { tanggal_kirim: '2027-02-13', jam_slot: '22:30', user_id: 'ibu_a' });
  const pagi = dryRunDumbSenderQuery(generated12m.rows, { tanggal_kirim: '2027-02-14', jam_slot: '07:00', user_id: 'ibu_a' });
  assert.equal(malam.length, 1);
  assert.match(malam[0].isi_pesan, /Ti Kong/i);
  assert.equal(pagi.length, 0, '2027-02-14 07:00 tidak boleh ada Ti Kong');
  return `13 Feb 22:30="${malam[0].judul}" | 14 Feb 07:00=0 baris`;
});

checkBlock('T4.dryRun(2027-04-05 05:30 -> Ceng Beng)', () => {
  const hits = dryRunDumbSenderQuery(generated12m.rows, { tanggal_kirim: '2027-04-05', jam_slot: '05:30', user_id: 'ibu_a' });
  assert.equal(hits.length, 1);
  assert.match(hits[0].isi_pesan, /Ceng Beng/i);
  return `[05:30] ${hits[0].isi_pesan.replace(/\n/g, ' ')}`;
});

checkBlock('T5.dryRun(2027-09-12 Papa -> ji_ri nada tenang)', () => {
  const hits = dryRunDumbSenderQuery(generated12m.rows, { tanggal_kirim: '2027-09-12', user_id: 'ibu_a' });
  assert.ok(hits.length >= 1, 'Harus ada pesan ji_ri pada 2027-09-12');
  assert.match(hits[0].isi_pesan, /Hari ini peringatan 3 tahun Papa\. Sesaji: buah, teh, gin cua, foto Papa\./);
  assert.doesNotMatch(hits[0].isi_pesan, /selamat|[🎂🎉🏮🧧✨]/iu);
  return `[${hits[0].jam_slot}] ${hits[0].isi_pesan}`;
});

checkBlock('T6.dryRun [fixture sintetis] (4 agenda beda slot -> <=3 pesan, semua 4 hadir)', () => {
  const collisionGen = generateAnnualAgendaRows({
    userId: 'ibu_a',
    startDateIso: '2027-04-05',
    months: 1,
    extraEventsByDate: {
      '2027-04-05': [
        { id: 'ce_it_sim', name: 'Sembahyang Ce It', shortName: 'Ce It', slots: ['07:00', '13:00'], perlengkapan: 'Hio & teh.', source: 'hari_raya' },
        { id: 'kwan_im_sim', name: 'Sejit Kwan Im', shortName: 'Kwan Im', slots: ['13:00'], perlengkapan: 'Vegetarian.', source: 'hari_raya' },
        { id: 'ultah_sim', name: 'Ultah Keluarga', shortName: 'Ultah Keluarga', slots: ['17:00'], source: 'keluarga', preRenderedText: '🎂 Hari ini ultah keluarga!', preRenderedButtons: [
          { label: '✅ Sudah ucapkan', payload: 'DONE:ultah_sim:2027-04-05' },
          { label: '📞 Ingatkan anak', payload: 'REMIND_CHILD:ultah_sim:2027-04-05' },
          { label: '🔕 Stop hari ini', payload: 'STOP:ibu_a:2027-04-05' },
        ] },
      ],
    },
  });
  const dayRows = dryRunDumbSenderQuery(collisionGen.rows, { tanggal_kirim: '2027-04-05', user_id: 'ibu_a' });
  assert.ok(dayRows.length <= 3, `Maks 3 pesan, dapat ${dayRows.length}`);
  const allKeys = dayRows.map((r) => r.agenda_key).join('+');
  for (const id of ['ceng_beng', 'ce_it_sim', 'kwan_im_sim', 'ultah_sim']) {
    assert.ok(allKeys.includes(id), `Agenda ${id} hilang`);
  }
  return `${dayRows.length} pesan [${dayRows.map((r) => `${r.jam_slot}:${r.judul}`).join(' | ')}]`;
});

checkBlock('T7.webhook(DONE dari nomor Ibu A -> hanya Ibu A berubah, Ibu B tidak)', () => {
  const users = [
    { user_id: 'ibu_a', nama: 'Ibu A', nomor_wa: '08111111111' },
    { user_id: 'ibu_b', nama: 'Ibu B', nomor_wa: '628222222222' },
  ];
  const engine = createWhatsAppReminderEngine({
    provider: { name: 'mock', async kirimPesan() { return { ok: true, biaya: 0 }; } },
  });
  const rFonnte = engine.handleIncomingWebhook(
    { sender: '628111111111', message: 'DONE:ce_it:2027-02-06' },
    users
  );
  assert.equal(rFonnte.ok, true);
  assert.equal(rFonnte.userId, 'ibu_a');
  assert.equal(engine.getStatusRow('ibu_a', '2027-02-06').sudah_selesai, true);
  assert.equal(engine.getStatusRow('ibu_b', '2027-02-06').sudah_selesai, false);
  const rUnknown = engine.handleIncomingWebhook(
    { sender: '628999999999', message: 'DONE:ce_it:2027-02-06' },
    users
  );
  assert.equal(rUnknown.ok, false);
  assert.equal(rUnknown.reason, 'UNKNOWN_SENDER_PHONE');
  const rMeta = engine.handleIncomingWebhook(
    { entry: [{ changes: [{ value: { messages: [{ from: '628222222222', interactive: { button_reply: { id: 'STOP:ignored:2027-02-07' } } }] } }] }] },
    users
  );
  assert.equal(rMeta.ok, true);
  assert.equal(rMeta.userId, 'ibu_b');
  return 'Ibu A DONE=true, Ibu B DONE=false; nomor asing ditolak; Meta format OK';
});

checkBlock('T8.jumlahBarisAgenda(1 user 12 bulan + validasi 15 kolom TSV)', () => {
  assert.ok(generated12m.rows.length > 50, 'Harus menghasilkan jadwal lengkap 12 bulan');
  const tsv = formatAgendaRowsAsTsv(generated12m.rows, { includeHeader: true });
  const headerCols = tsv.split('\n')[0].split('\t');
  assert.deepEqual(headerCols, AGENDA_SHEET_HEADERS);
  assert.equal(headerCols.length, 15);
  return `${generated12m.rows.length} baris Agenda (2026-12-15 s/d 2027-12-15, 15 kolom)`;
});

// =========================================================================
// T9a–T9c: TEST TABRAKAN NYATA (tanpa fixture sintetis, murni events.js + family.js)
// =========================================================================
const realCollisionGen = generateAnnualAgendaRows({
  userId: 'ibu_real',
  startDateIso: '2027-01-01',
  months: 11,
  familyMembers: [
    { id: 'u_imlek', nama: 'Koko', jenis: 'ultah_lunar', bulan_lunar: 1, hari_lunar: 1, tahun_lahir: 1990, aktif: true },
    { id: 'u_arwah', nama: 'Cici', jenis: 'ultah_lunar', bulan_lunar: 7, hari_lunar: 1, tahun_lahir: 1992, aktif: true },
    { id: 'u_tiongchiu', nama: 'Dede', jenis: 'ultah_lunar', bulan_lunar: 8, hari_lunar: 15, tahun_lahir: 1995, aktif: true },
  ],
});

checkBlock('T9a.tabrakanNyata(2027-02-06: ultah 1/1 + Ce It + IMLEK)', () => {
  const rows = dryRunDumbSenderQuery(realCollisionGen.rows, { tanggal_kirim: '2027-02-06', user_id: 'ibu_real' });
  assert.ok(rows.length >= 1 && rows.length <= 3, `Maks 3 pesan, dapat ${rows.length}`);
  const allKeys = rows.map((r) => r.agenda_key).join('+');
  const allText = rows.map((r) => r.isi_pesan).join('\n');
  assert.ok(allKeys.includes('ce_it') && allKeys.includes('imlek') && allKeys.includes('u_imlek_2027_h0'));
  assert.match(allText, /IMLEK/);
  assert.match(allText, /Hari ini ultah Koko/);
  return `${rows.length} pesan (${rows.map((r) => `${r.jam_slot}:${r.judul}`).join(' | ')})`;
});

checkBlock('T9b.tabrakanNyata(2027-08-02: ultah 7/1 + Ce It + Buka Pintu Arwah)', () => {
  const rows = dryRunDumbSenderQuery(realCollisionGen.rows, { tanggal_kirim: '2027-08-02', user_id: 'ibu_real' });
  assert.ok(rows.length >= 1 && rows.length <= 3, `Maks 3 pesan, dapat ${rows.length}`);
  const allKeys = rows.map((r) => r.agenda_key).join('+');
  const allText = rows.map((r) => r.isi_pesan).join('\n');
  assert.ok(allKeys.includes('ce_it') && allKeys.includes('cioko_buka') && allKeys.includes('u_arwah_2027_h0'));
  assert.match(allText, /Buka Pintu Arwah/);
  assert.match(allText, /Hari ini ultah Cici/);
  return `${rows.length} pesan (${rows.map((r) => `${r.jam_slot}:${r.judul}`).join(' | ')})`;
});

checkBlock('T9c.tabrakanNyata(2027-09-15: ultah 8/15 + Cap Go + Tiong Chiu)', () => {
  const rows = dryRunDumbSenderQuery(realCollisionGen.rows, { tanggal_kirim: '2027-09-15', user_id: 'ibu_real' });
  assert.ok(rows.length >= 1 && rows.length <= 3, `Maks 3 pesan, dapat ${rows.length}`);
  const allKeys = rows.map((r) => r.agenda_key).join('+');
  const allText = rows.map((r) => r.isi_pesan).join('\n');
  assert.ok(allKeys.includes('cap_go') && allKeys.includes('tiong_chiu') && allKeys.includes('u_tiongchiu_2027_h0'));
  assert.match(allText, /Tiong Chiu/);
  assert.match(allText, /Hari ini ultah Dede/);
  return `${rows.length} pesan (${rows.map((r) => `${r.jam_slot}:${r.judul}`).join(' | ')})`;
});

console.log(`TOTAL: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
