import test from 'node:test';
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

// =========================================================================
// B1. Tanggal Imlek (2024–2030)
// =========================================================================
test('B1. Tanggal Imlek resmi 2024–2030 cocok persis', () => {
  const expected = [
    [2024, '2024-02-10'],
    [2025, '2025-01-29'],
    [2026, '2026-02-17'],
    [2027, '2027-02-06'],
    [2028, '2028-01-26'],
    [2029, '2029-02-13'],
    [2030, '2030-02-03'],
  ];
  for (const [year, iso] of expected) {
    assert.equal(dateToIso(lunarToSolar(year, 1, 1)), iso, `Imlek ${year}`);
    assert.equal(lunarToSolarIso(year, 1, 1), iso);
  }
});

// =========================================================================
// B2. Bulan kabisat (termasuk 2033 bulan 11)
// =========================================================================
test('B2. Bulan kabisat cocok persis (termasuk 2033 kabisat bulan 11)', () => {
  const expected = [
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
  for (const [year, lm] of expected) {
    assert.equal(leapMonthOf(year), lm, `leapMonthOf(${year})`);
  }
});

// =========================================================================
// B3. Malam Imlek / Cu Sek (2026–2032, tgl 29 atau 30)
// =========================================================================
test('B3. Malam Imlek (Cu Sek) selalu hari terakhir bulan 12 lunar (2026–2032)', () => {
  const expected = [
    [2026, '2026-02-16', 12, 29],
    [2027, '2027-02-05', 12, 29],
    [2028, '2028-01-25', 12, 29],
    [2029, '2029-02-12', 12, 29],
    [2030, '2030-02-02', 12, 30],
    [2031, '2031-01-22', 12, 29],
    [2032, '2032-02-10', 12, 29],
  ];
  for (const [imlekYear, cuSekIso, expMonth, expDay] of expected) {
    assert.equal(getCuSekDateForImlekYear(imlekYear), cuSekIso, `Cu Sek Imlek ${imlekYear}`);
    const lunar = solarToLunar(cuSekIso);
    assert.equal(lunar.month, expMonth);
    assert.equal(lunar.day, expDay);
    assert.equal(lastDayOfLunarMonth(lunar.year, 12), expDay);

    // Pastikan aturan events.js menandai Cu Sek tepat di tanggal tersebut
    const events = getEventsOnCalendarDate(cuSekIso);
    assert.ok(events.some((e) => e.id === 'cu_sek'), `cu_sek harus cocok di ${cuSekIso}`);
  }
});

// =========================================================================
// B4. Tanggal yang sudah tampil di situs (harus tetap sama)
// =========================================================================
test('B4. Tanggal terverifikasi Des 2026 – Jan 2027 cocok persis', () => {
  const expected = [
    ['2026-12-22', 11, 14, 'tang_cek'],
    ['2026-12-23', 11, 15, 'cap_go'],
    ['2027-01-08', 12, 1, 'ce_it'],
    ['2027-01-22', 12, 15, 'cap_go'],
    ['2027-01-31', 12, 24, 'dewa_dapur'],
  ];
  for (const [iso, expM, expD, expEventId] of expected) {
    const lunar = solarToLunar(iso);
    assert.equal(lunar.month, expM, `${iso} month`);
    assert.equal(lunar.day, expD, `${iso} day`);
    const events = getEventsOnCalendarDate(iso);
    assert.ok(events.some((e) => e.id === expEventId), `${expEventId} di ${iso}`);
  }
});

// =========================================================================
// B5. Panjang bulan lunar 2027
// =========================================================================
test('B5. Panjang 12 bulan lunar 2027 cocok persis', () => {
  const actual = [];
  for (let m = 1; m <= 12; m++) {
    actual.push(monthLength(2027, m));
  }
  assert.deepEqual(actual, [30, 30, 29, 30, 29, 29, 30, 29, 29, 30, 30, 29]);
});

// =========================================================================
// B6. Ultah lunar tanggal 30 di bulan pendek
// =========================================================================
test('B6. Ultah lunar bulan 12 tgl 30 di tahun 2027 digeser ke 2028-01-25 + catatan', () => {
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
});

// =========================================================================
// B7. Perilaku pengingat (gabung, DONE, STOP, Ti Kong H-1 22:30, idempoten, Ceng Beng pagi)
// =========================================================================
test('B7a. Dua agenda di tanggal sama digabung menjadi 1 pesan', () => {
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
    assert.equal(dispatcher.getLogForDate(iso).length, 1, `Harus cuma 1 pesan di ${iso}`);
    assert.equal(out.message.mergedTitle, expectedTitle);
    assert.equal(out.message.buttons.length, 3, 'Wajib selalu ada 3 tombol');
  }
});

test('B7b. Tap DONE jam 07:00 -> tidak ada kirim jam 13:00 & 17:00', () => {
  const dispatcher = createReminderDispatcher();
  const r07 = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-06', slotTime: '07:00' });
  assert.equal(r07.sent, true);

  dispatcher.handleAction('ibu1', '2027-02-06', 'DONE');

  const r13 = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-06', slotTime: '13:00' });
  const r17 = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-06', slotTime: '17:00' });
  assert.equal(r13.sent, false);
  assert.equal(r17.sent, false);
  assert.equal(dispatcher.getLogForDate('2027-02-06').length, 1);
});

test('B7c. Tap STOP -> berhenti hari itu, tanggal berikutnya otomatis jalan lagi', () => {
  const dispatcher = createReminderDispatcher();
  dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '07:00' });
  dispatcher.handleAction('ibu1', '2027-02-05', 'STOP');

  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '13:00' }).sent, false);
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '17:00' }).sent, false);

  // Besoknya (2027-02-06 Imlek) HARUS jalan lagi otomatis
  const besok = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-06', slotTime: '07:00' });
  assert.equal(besok.sent, true);
});

test('B7d. Ti Kong 2027 -> kirim 2027-02-13 jam 22:30, BUKAN 2027-02-14 jam 07:00', () => {
  const dispatcher = createReminderDispatcher();
  const salahPagi = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-14', slotTime: '07:00' });
  assert.equal(salahPagi.sent, false, 'Ti Kong tidak boleh dikirim 14 Feb 07:00');

  const benarMalam = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-13', slotTime: '22:30' });
  assert.equal(benarMalam.sent, true, 'Ti Kong harus dikirim 13 Feb 22:30');
  assert.match(benarMalam.message.text, /Ti Kong/i);
  assert.match(benarMalam.message.text, /tebu/i);
});

test('B7e. Idempotensi: agenda sama dijalankan 2x -> hanya 1 pesan terkirim', () => {
  const dispatcher = createReminderDispatcher();
  const first = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-01-08', slotTime: '07:00' });
  const second = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-01-08', slotTime: '07:00' });
  assert.equal(first.sent, true);
  assert.equal(second.sent, false);
  assert.equal(second.reason, 'DUPLICATE_IDEMPOTENT');
  assert.equal(dispatcher.getLogForDate('2027-01-08').length, 1);
});

test('B7f. Tidak ada respons sampai 17:00 -> maksimal 3 pesan, tidak lanjut besok', () => {
  const dispatcher = createReminderDispatcher();
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '07:00' }).sent, true);
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '13:00' }).sent, true);
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '17:00' }).sent, true);
  // Jam lain setelah 17:00 tidak kirim lagi
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-05', slotTime: '20:00' }).sent, false);
  assert.equal(dispatcher.getLogForDate('2027-02-05').length, 3);
  // Tanggal 2027-02-07 (tidak ada acara) tidak membawa sisa Cu Sek
  assert.equal(dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-02-07', slotTime: '07:00' }).sent, false);
});

test('Fase 0.4: Ceng Beng 2027 kirim jam 05:30 dan 07:00, BUKAN 17:00', () => {
  const dispatcher = createReminderDispatcher();
  const r0530 = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-04-05', slotTime: '05:30' });
  const r0700 = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-04-05', slotTime: '07:00' });
  const r1700 = dispatcher.runSlot({ userId: 'ibu1', sendDateIso: '2027-04-05', slotTime: '17:00' });
  assert.equal(r0530.sent, true);
  assert.equal(r0700.sent, true);
  assert.equal(r1700.sent, false, 'Ceng Beng tidak boleh dikirim jam 17:00');
  assert.equal(r0530.message.needsVerification, true);
});
