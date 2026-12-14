/**
 * assets/events.js — Aturan Hari Raya & Mesin Gabung/Kirim Pengingat (PLAN.md Fase 0 & Lampiran D/E)
 * SEMUA tanggal acara lunar dihitung dari aturan (TIDAK ADA tanggal Masehi yang di-hardcode).
 * TIDAK ADA data 宜忌 / jam baik / hari baik yang dikarang.
 */

import {
  addDaysIso,
  formatGregorianId,
  formatIsoDate,
  getDayCalendarInfo,
  lastDayOfLunarMonth,
  parseSolarInput,
  solarToLunar,
} from './lunar.js';

/**
 * Rumus pendekatan Solar Term abad 21 (2000–2099).
 * Sesuai PLAN.md Lampiran C: Ceng Beng & Tang Cek WAJIB ditandai NEEDS_VERIFICATION
 * sampai diverifikasi manusia ke Tong Shu / Hong Kong Observatory.
 */
export function getQingmingDateIso(year) {
  const y = year - 2000;
  const day = Math.floor(y * 0.2422 + 4.81) - Math.floor(y / 4);
  return formatIsoDate(year, 4, day);
}

export function getDongzhiDateIso(year) {
  const y = year - 2000;
  const day = Math.floor(y * 0.2422 + 21.94) - Math.floor(y / 4);
  return formatIsoDate(year, 12, day);
}

/**
 * Aturan Hari Raya sesuai PLAN.md Lampiran D (konteks Hokkien Medan).
 * Tidak ada tanggal Masehi hardcode.
 */
export const EVENT_RULES = [
  {
    id: 'ce_it',
    name: 'Sembahyang Ce It',
    shortName: 'Ce It',
    type: 'lunar',
    lunarMonths: '*',
    lunarDay: 1,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'rutin',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Hio, buah, teh 3 cup, kue. Bersihkan altar dulu ya.',
  },
  {
    id: 'cap_go',
    name: 'Sembahyang Cap Go',
    shortName: 'Cap Go',
    type: 'lunar',
    lunarMonths: '*',
    lunarDay: 15,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'rutin',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Hio, buah, teh 3 cup, kue.',
  },
  {
    id: 'chi_ji',
    name: 'Sembahyang Chi Ji (Usaha)',
    shortName: 'Chi Ji',
    type: 'lunar',
    lunarMonths: '*',
    lunarDay: 2,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'usaha',
    budaya: false,
    usahaOnly: true,
    perlengkapan: 'Hio, buah, kim cua untuk usaha / toko.',
  },
  {
    id: 'cap_lak',
    name: 'Sembahyang Cap Lak (Usaha)',
    shortName: 'Cap Lak',
    type: 'lunar',
    lunarMonths: '*',
    lunarDay: 16,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'usaha',
    budaya: false,
    usahaOnly: true,
    perlengkapan: 'Hio, buah, kim cua untuk usaha / toko.',
  },
  {
    id: 'dewa_dapur',
    name: 'Mengantar Dewa Dapur (Sang Ang)',
    shortName: 'Sang Ang',
    type: 'lunar',
    lunarMonths: [12],
    lunarDay: 24,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'sejit',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Kue manis / kue keranjang, buah, teh, hio. Antar Dewa Dapur naik ke langit.',
  },
  {
    id: 'cu_sek',
    name: 'Cu Sek (Malam Imlek)',
    shortName: 'Cu Sek',
    type: 'lunar',
    lunarMonths: [12],
    lunarDay: 'LAST', // Bug 0.1 fix: hari TERAKHIR bulan 12 lunar (29 atau 30)
    slots: ['07:00', '13:00', '17:00'],
    sendOffsetDays: 0,
    category: 'hari_raya',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Sembahyang leluhur (Kong Ma) + makan bersama keluarga. Belanja H-3.',
  },
  {
    id: 'imlek',
    name: 'IMLEK',
    shortName: 'IMLEK',
    type: 'lunar',
    lunarMonths: [1],
    lunarDay: 1,
    slots: ['07:00', '13:00', '17:00'],
    sendOffsetDays: 0,
    category: 'hari_raya',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Buah 5 macam, kue keranjang, hio, lilin merah, kim cua.',
  },
  {
    id: 'ciang_ang',
    name: 'Menyambut Dewa (Ciang Ang)',
    shortName: 'Ciang Ang',
    type: 'lunar',
    lunarMonths: [1],
    lunarDay: 4,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'sejit',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Buah, teh, kue, hio. Sambut dewa turun kembali.',
  },
  {
    id: 'dewa_rezeki',
    name: 'Sambut Dewa Rezeki',
    shortName: 'Dewa Rezeki',
    type: 'lunar',
    lunarMonths: [1],
    lunarDay: 5,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'sejit',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Buah, kue, kim cua, hio. Umum untuk pemilik toko/usaha.',
  },
  {
    id: 'ti_kong',
    name: 'Sembahyang Ti Kong',
    shortName: 'Ti Kong',
    type: 'lunar',
    lunarMonths: [1],
    lunarDay: 9,
    slots: ['22:30'],      // Bug 0.2 fix: tengah malam, BUKAN jam 07:00!
    sendOffsetDays: -1,    // Dikirim H-1 malam (tanggal 8 bulan 1 jam 22:30 WIB)
    midnightEvent: true,
    category: 'hari_raya',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Tebu, kue keranjang, hong kue, buah, hio besar. Altar menghadap keluar.',
  },
  {
    id: 'cap_go_meh',
    name: 'Cap Go Meh',
    shortName: 'Cap Go Meh',
    type: 'lunar',
    lunarMonths: [1],
    lunarDay: 15,
    slots: ['07:00', '13:00', '17:00'],
    sendOffsetDays: 0,
    category: 'hari_raya',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Buah, kue, hio. Penutup rangkaian Imlek.',
  },
  {
    id: 'dewa_bumi',
    name: 'Dewa Bumi (Tua Pek Kong)',
    shortName: 'Tua Pek Kong',
    type: 'lunar',
    lunarMonths: [2],
    lunarDay: 2,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'sejit',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Buah, kue, teh, hio. Juga hari Toa Ya pemilik usaha.',
  },
  {
    id: 'kwan_im',
    name: 'Sejit Kwan Im',
    shortName: 'Kwan Im',
    type: 'lunar',
    lunarMonths: [2, 6, 9],
    lunarDay: 19,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'sejit',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Buah segar, bunga, teh, hio (vegetarian bila menjalani).',
  },
  {
    id: 'kwan_tee',
    name: 'Sejit Kwan Tee',
    shortName: 'Kwan Tee',
    type: 'lunar',
    lunarMonths: [6],
    lunarDay: 24,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'sejit',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Buah, teh, kue, hio. (Kwan Kong / Kwan Tee).',
  },
  {
    id: 'cioko_buka',
    name: 'Buka Pintu Arwah',
    shortName: 'Buka Pintu Arwah',
    type: 'lunar',
    lunarMonths: [7],
    lunarDay: 1,
    slots: ['07:00', '13:00', '17:00'],
    sendOffsetDays: 0,
    category: 'hari_raya',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Hio, buah, teh, gin cua. Awal bulan 7.',
  },
  {
    id: 'cioko',
    name: 'Cioko / Tiong Goan',
    shortName: 'Cioko',
    type: 'lunar',
    lunarMonths: [7],
    lunarDay: 15,
    slots: ['07:00', '13:00', '17:00'],
    sendOffsetDays: 0,
    category: 'hari_raya',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Sembahyang arwah & leluhur. Gin cua, buah, makanan, hio.',
  },
  {
    id: 'tiong_chiu',
    name: 'Tiong Chiu (Kue Bulan)',
    shortName: 'Tiong Chiu',
    type: 'lunar',
    lunarMonths: [8],
    lunarDay: 15,
    slots: ['07:00', '13:00', '17:00'],
    sendOffsetDays: 0,
    category: 'hari_raya',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Kue bulan / mooncake, buah, teh, hio.',
  },
  {
    id: 'chong_yang',
    name: 'Chong Yang',
    shortName: 'Chong Yang',
    type: 'lunar',
    lunarMonths: [9],
    lunarDay: 9,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'hari_raya',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Hari menghormati orang tua.',
  },
  {
    id: 'peh_cun',
    name: 'Peh Cun (Bakcang)',
    shortName: 'Peh Cun',
    type: 'lunar',
    lunarMonths: [5],
    lunarDay: 5,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'hari_raya',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Bakcang, buah, teh, hio.',
  },
  {
    id: 'wei_ya',
    name: 'Wei Ya (Penutup Usaha)',
    shortName: 'Wei Ya',
    type: 'lunar',
    lunarMonths: [12],
    lunarDay: 16,
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    category: 'usaha',
    budaya: false,
    usahaOnly: false,
    perlengkapan: 'Sembahyang penutup tahun untuk usaha.',
  },
  {
    id: 'ceng_beng',
    name: 'Ceng Beng',
    shortName: 'Ceng Beng',
    type: 'solar_term',
    solarTerm: 'qingming',
    slots: ['05:30', '07:00'], // Bug 0.4 fix: jam pagi, BUKAN 17:00!
    sendOffsetDays: 0,
    window: 'H-10..H+10',
    needsVerification: true,
    category: 'hari_raya',
    budaya: true,
    usahaOnly: false,
    perlengkapan: 'Bunga, buah, kue, kim cua & gin cua, air teh, sumpit. Berangkat pagi sebelum panas.',
  },
  {
    id: 'tang_cek',
    name: 'Tang Cek (Hari Onde)',
    shortName: 'Tang Cek',
    type: 'solar_term',
    solarTerm: 'dongzhi',
    slots: ['07:00', '13:00'],
    sendOffsetDays: 0,
    needsVerification: true,
    category: 'hari_raya',
    budaya: true,
    usahaOnly: false,
    perlengkapan: 'Makan onde/ronde bersama keluarga.',
  },
];

function ruleMatchesEventDate(rule, eventDateIso) {
  const { y } = parseSolarInput(eventDateIso);
  if (rule.type === 'solar_term') {
    const targetIso = rule.solarTerm === 'qingming' ? getQingmingDateIso(y) : getDongzhiDateIso(y);
    return eventDateIso === targetIso;
  }

  const lunar = solarToLunar(eventDateIso);
  // Hari raya tradisional jatuh di bulan biasa (bukan bulan kabisat) kecuali Ce It / Cap Go rutin.
  if (lunar.isLeapMonth && rule.lunarMonths !== '*') {
    return false;
  }

  if (rule.lunarMonths !== '*' && !rule.lunarMonths.includes(lunar.month)) {
    return false;
  }

  if (rule.lunarDay === 'LAST') {
    return lunar.day === lastDayOfLunarMonth(lunar.year, lunar.month, lunar.isLeapMonth);
  }
  return lunar.day === rule.lunarDay;
}

function isRuleEnabledForMode(rule, { modeBudaya = false, modeUsaha = false } = {}) {
  if (modeBudaya) {
    return Boolean(rule.budaya);
  }
  if (rule.usahaOnly && !modeUsaha) {
    return false;
  }
  return true;
}

/**
 * Daftar acara yang JATUH (tanggal acara sebenarnya) pada `eventDateIso`.
 * Dipakai untuk tampilan kalender.
 */
export function getEventsOnCalendarDate(eventDateIso, options = {}) {
  const matched = [];
  for (const rule of EVENT_RULES) {
    if (!isRuleEnabledForMode(rule, options)) continue;
    if (ruleMatchesEventDate(rule, eventDateIso)) {
      const sendDateIso = addDaysIso(eventDateIso, rule.sendOffsetDays || 0);
      matched.push({
        ...rule,
        eventDateIso,
        sendDateIso,
      });
    }
  }
  return matched;
}

/**
 * Daftar acara yang REMINDER-NYA DIKIRIM pada `sendDateIso`.
 * Contoh: pada 2027-02-13, Ti Kong (acara 2027-02-14, offset -1) masuk di sini jam 22:30.
 * Pada 2027-02-14, Ti Kong TIDAK dikirim lagi di jam 07:00.
 */
export function getRemindersScheduledToSendOn(sendDateIso, options = {}) {
  const scheduled = [];
  for (const rule of EVENT_RULES) {
    if (!isRuleEnabledForMode(rule, options)) continue;
    const offset = rule.sendOffsetDays || 0;
    const candidateEventDate = addDaysIso(sendDateIso, -offset);
    if (ruleMatchesEventDate(rule, candidateEventDate)) {
      scheduled.push({
        ...rule,
        eventDateIso: candidateEventDate,
        sendDateIso,
      });
    }
  }
  return scheduled;
}

/**
 * Menyusun judul gabungan rapi bila ada >1 agenda di tanggal yang sama (Bug 0.3).
 * Contoh: Ce It + IMLEK, Cap Go + Cap Go Meh, Ce It + Buka Pintu Arwah, Cap Go + Tiong Chiu.
 */
export function buildMergedAgendaTitle(events) {
  if (events.length === 0) return '';
  if (events.length === 1) return events[0].name;
  return events.map((e) => e.shortName || e.name).join(' + ');
}

function slotToMinutes(slot) {
  const [h, m] = String(slot).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * S2: Merencanakan pengiriman harian maksimal 3 pesan/user/hari TANPA PERNAH MEMBUANG AGENDA.
 * Jika total slot unik dari semua agenda pada 1 tanggal > 3 (mis. 05:30, 07:00, 13:00, 17:00):
 * - Pilih 3 slot tujuan (awal, tengah, akhir) agar sebaran pagi-siang-sore tetap rapi.
 * - Setiap agenda dari slot berlebih DIGABUNG ke slot tujuan terdekat (tidak ada agenda hilang).
 * - Menghasilkan founderWarning agar terlihat oleh founder.
 */
export function planDailySlotBatches(events, { maxMessagesPerDay = 3 } = {}) {
  const slotToEvents = new Map();
  for (const ev of events) {
    const evSlots = Array.isArray(ev.slots) && ev.slots.length > 0 ? ev.slots : ['07:00'];
    for (const s of evSlots) {
      if (!slotToEvents.has(s)) slotToEvents.set(s, []);
      const list = slotToEvents.get(s);
      if (!list.some((x) => x.id === ev.id)) list.push(ev);
    }
  }

  const allSlots = Array.from(slotToEvents.keys()).sort();
  if (allSlots.length <= maxMessagesPerDay) {
    const batches = allSlots.map((slotTime) => ({
      slotTime,
      events: slotToEvents.get(slotTime),
      mergedOverflowFrom: [],
    }));
    return {
      slots: allSlots,
      batches,
      overflowMerged: false,
      founderWarning: null,
    };
  }

  // Pilih maxMessagesPerDay slot tujuan (awal, tengah, akhir) lalu gabungkan slot berlebih ke slot terdekat
  const keptSlots = maxMessagesPerDay === 3
    ? [allSlots[0], allSlots[Math.floor(allSlots.length / 2)], allSlots[allSlots.length - 1]]
    : allSlots.slice(0, maxMessagesPerDay);

  const batchMap = new Map(
    keptSlots.map((slotTime) => [
      slotTime,
      { slotTime, events: [...(slotToEvents.get(slotTime) || [])], mergedOverflowFrom: [] },
    ])
  );

  for (const s of allSlots) {
    if (batchMap.has(s)) continue;
    // Cari slot tujuan terdekat secara waktu
    const sMin = slotToMinutes(s);
    let nearest = keptSlots[0];
    let bestDist = Math.abs(slotToMinutes(nearest) - sMin);
    for (const k of keptSlots.slice(1)) {
      const dist = Math.abs(slotToMinutes(k) - sMin);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = k;
      }
    }
    const targetBatch = batchMap.get(nearest);
    targetBatch.mergedOverflowFrom.push(s);
    for (const ev of slotToEvents.get(s)) {
      if (!targetBatch.events.some((x) => x.id === ev.id)) {
        targetBatch.events.push(ev);
      }
    }
  }

  const batches = keptSlots.map((s) => batchMap.get(s));
  return {
    slots: keptSlots,
    batches,
    overflowMerged: true,
    founderWarning: `⚠️ Ada ${allSlots.length} slot dalam 1 hari (${allSlots.join(', ')}). Isi slot berlebih digabung ke maks ${maxMessagesPerDay} pesan (${keptSlots.join(', ')}) agar tidak ada agenda yang hilang.`,
  };
}

/**
 * Menghasilkan daftar slot jam unik yang diurutkan untuk gabungan agenda pada suatu tanggal kirim.
 * Memakai planDailySlotBatches agar agenda tidak pernah hilang saat >3 slot.
 */
export function getMergedSlotsForEvents(events) {
  return planDailySlotBatches(events, { maxMessagesPerDay: 3 }).slots;
}

/**
 * Menyusun naskah pesan WhatsApp sesuai Lampiran E (hangat, Hokkien Medan, <= ~400 karakter, selalu 3 tombol).
 */
export function formatWhatsAppMessage({ events, sendDateIso, slotTime, userId = 'ibu' }) {
  const info = getDayCalendarInfo(sendDateIso);
  const mergedTitle = buildMergedAgendaTitle(events);
  const agendaKey = events.map((e) => e.id).sort().join('+');
  const isTiKongOnly = events.length === 1 && events[0].id === 'ti_kong';
  const isCengBengOnly = events.length === 1 && events[0].id === 'ceng_beng';

  let text = '';
  let buttons = [
    { label: '✅ Sudah sembahyang', payload: `DONE:${agendaKey}:${sendDateIso}` },
    { label: '⏰ Nanti 1 jam', payload: `SNOOZE:${agendaKey}:${sendDateIso}` },
    { label: '🔕 Stop hari ini', payload: `STOP:${userId}:${sendDateIso}` },
  ];

  if (isTiKongOnly) {
    text = [
      '🌙 Bu, sebentar lagi tengah malam — *Sembahyang Ti Kong*.',
      '',
      'Jangan lupa: tebu, kue keranjang, hong kue, buah, hio besar.',
      'Altar menghadap keluar.',
    ].join('\n');
  } else if (isCengBengOnly) {
    text = [
      '🌿 Pagi ini *Ceng Beng*.',
      'Bawa: bunga, buah, kue, kim cua & gin cua, air teh, sumpit.',
      'Berangkat pagi ya, Bu, sebelum panas.',
    ].join('\n');
    buttons[0] = { label: '✅ Sudah ke makam', payload: `DONE:${agendaKey}:${sendDateIso}` };
  } else {
    const sapaan = slotTime === '17:00'
      ? '🌇 Sore Bu, pengingat terakhir hari ini:'
      : slotTime === '13:00'
      ? '☀️ Selamat siang, Bu. Pengingat hari ini:'
      : '🌅 Selamat pagi, Bu.';

    const perlengkapanGabung = Array.from(
      new Set(events.map((e) => e.perlengkapan).filter(Boolean)),
    ).join(' ');

    text = [
      `${sapaan} Hari ini *${mergedTitle}* (${info.shortLunarId}).`,
      '',
      `Perlengkapan: ${perlengkapanGabung}`,
    ].join('\n');
  }

  return {
    agendaKey,
    mergedTitle,
    sendDateIso,
    slotTime,
    text,
    buttons,
    needsVerification: events.some((e) => e.needsVerification),
  };
}

/**
 * Mesin pengingat stateful untuk simulasi & golden test B7:
 * - Gabung 2+ agenda di tanggal sama menjadi 1 pesan
 * - Maksimal 3 pesan per user per hari
 * - Idempoten via kunci (userId, agendaKey, sendDateIso, slotTime)
 * - DONE / STOP membatalkan semua sisa pesan hari itu; besok otomatis jalan lagi
 * - SNOOZE maksimal 2x
 * - Tidak ada respons sampai 17:00 -> berhenti, tidak dibawa ke besok
 */
export function createReminderDispatcher() {
  const sentKeys = new Set();
  const dailySentCount = new Map(); // `${userId}:${dateIso}` -> number
  const dailyStatus = new Map();    // `${userId}:${dateIso}` -> { done, stop, snoozeCount }
  const log = [];

  function getStatus(userId, dateIso) {
    const k = `${userId}:${dateIso}`;
    if (!dailyStatus.has(k)) {
      dailyStatus.set(k, { done: false, stop: false, snoozeCount: 0 });
    }
    return dailyStatus.get(k);
  }

  function handleAction(userId, dateIso, action) {
    const st = getStatus(userId, dateIso);
    if (action === 'DONE') {
      st.done = true;
      return { ok: true, message: 'Sip Bu, pengingat hari ini dihentikan. Besok/bulan depan tetap aktif otomatis.' };
    }
    if (action === 'STOP') {
      st.stop = true;
      return { ok: true, message: 'Baik Bu, tidak ada pesan lagi hari ini. Otomatis aktif kembali besok.' };
    }
    if (action === 'SNOOZE') {
      if (st.snoozeCount >= 2) {
        return { ok: false, message: 'Pengingat sudah ditunda maksimal 2 kali hari ini.' };
      }
      st.snoozeCount += 1;
      return { ok: true, message: 'Baik Bu, nanti kami ingatkan lagi 1 jam kemudian.' };
    }
    return { ok: false, message: 'Aksi tidak dikenal.' };
  }

  function runSlot({ userId = 'ibu', sendDateIso, slotTime, options = {} }) {
    const st = getStatus(userId, sendDateIso);
    if (st.done || st.stop) {
      return { sent: false, reason: st.done ? 'ALREADY_DONE' : 'STOPPED_TODAY', message: null };
    }

    const scheduled = getRemindersScheduledToSendOn(sendDateIso, options);
    const matchingSlot = scheduled.filter((ev) => ev.slots.includes(slotTime));
    if (matchingSlot.length === 0) {
      return { sent: false, reason: 'NO_AGENDA_FOR_SLOT', message: null };
    }

    const countKey = `${userId}:${sendDateIso}`;
    const alreadySentToday = dailySentCount.get(countKey) || 0;
    if (alreadySentToday >= 3) {
      return { sent: false, reason: 'MAX_3_PER_DAY', message: null };
    }

    // Gabung semua agenda di tanggal & slot ini menjadi 1 pesan
    const msg = formatWhatsAppMessage({ events: matchingSlot, sendDateIso, slotTime, userId });
    const idempotencyKey = `${userId}|${msg.agendaKey}|${sendDateIso}|${slotTime}`;
    if (sentKeys.has(idempotencyKey)) {
      return { sent: false, reason: 'DUPLICATE_IDEMPOTENT', message: null };
    }

    sentKeys.add(idempotencyKey);
    dailySentCount.set(countKey, alreadySentToday + 1);
    const entry = {
      timestamp: `${sendDateIso} ${slotTime} WIB`,
      userId,
      sendDateIso,
      slotTime,
      agendaKey: msg.agendaKey,
      title: msg.mergedTitle,
      status: 'TERKIRIM',
      message: msg,
    };
    log.push(entry);
    return { sent: true, reason: 'SENT', message: msg, entry };
  }

  function getLog() {
    return [...log];
  }

  function getLogForDate(dateIso) {
    return log.filter((item) => item.sendDateIso === dateIso);
  }

  function resetDate(userId, dateIso) {
    dailyStatus.delete(`${userId}:${dateIso}`);
    dailySentCount.delete(`${userId}:${dateIso}`);
    for (const k of Array.from(sentKeys)) {
      if (k.startsWith(`${userId}|`) && k.includes(`|${dateIso}|`)) {
        sentKeys.delete(k);
      }
    }
    for (let i = log.length - 1; i >= 0; i--) {
      if (log[i].userId === userId && log[i].sendDateIso === dateIso) {
        log.splice(i, 1);
      }
    }
  }

  return { runSlot, handleAction, getStatus, getLog, getLogForDate, resetDate };
}
