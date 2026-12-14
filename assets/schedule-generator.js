/**
 * assets/schedule-generator.js — SATU SUMBER KEBENARAN untuk Jadwal 12 Bulan Google Sheets
 *
 * Memakai HANYA assets/lunar.js + assets/events.js + assets/family.js (TIDAK menulis ulang logika).
 * Menghasilkan baris tab `Agenda` siap tempel ke Google Sheets dengan teks pesan & 3 tombol sudah jadi,
 * sehingga gas/Code.gs cukup menjadi pengirim bodol (baca baris -> cek Status -> kirim apa adanya -> catat Log).
 */

import { addDaysIso, formatIsoDate, parseSolarInput } from './lunar.js';
import {
  buildMergedAgendaTitle,
  formatWhatsAppMessage,
  getRemindersScheduledToSendOn,
  planDailySlotBatches,
} from './events.js';
import {
  DEFAULT_MOURNING_CONVENTION,
  buildFamilyWhatsAppPayload,
  computeAges,
  computeMourningMilestones,
  getBirthdayReminderSchedule,
  resolveLunarFamilyDateInYear,
} from './family.js';

export const AGENDA_SHEET_HEADERS = Object.freeze([
  'tanggal_kirim',
  'jam_slot',
  'user_id',
  'agenda_key',
  'judul',
  'isi_pesan',
  'btn1_label',
  'btn1_payload',
  'btn2_label',
  'btn2_payload',
  'btn3_label',
  'btn3_payload',
  'khusus_malam',
  'sumber',
  'aktif',
]);

function addMonthsIso(iso, months) {
  const { y, m, d } = parseSolarInput(iso);
  const totalMonths = (y * 12 + (m - 1)) + months;
  const ny = Math.floor(totalMonths / 12);
  const nm = (totalMonths % 12) + 1;
  const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return formatIsoDate(ny, nm, Math.min(d, lastDay));
}

/**
 * Mengumpulkan semua jadwal kirim dari daftar anggota keluarga dalam rentang [startDateIso, endDateIso].
 * Menghasilkan Map<sendDateIso, Array<preRenderedFamilyEvent>>.
 */
function collectFamilyEventsBySendDate(familyMembers, { startDateIso, endDateIso, userId }) {
  const byDate = new Map();
  const addOnDate = (sendDateIso, item) => {
    if (sendDateIso < startDateIso || sendDateIso > endDateIso) return;
    if (!byDate.has(sendDateIso)) byDate.set(sendDateIso, []);
    const list = byDate.get(sendDateIso);
    if (!list.some((x) => x.id === item.id)) list.push(item);
  };

  const startYear = parseSolarInput(startDateIso).y;
  const endYear = parseSolarInput(endDateIso).y;

  for (const m of familyMembers || []) {
    if (m.aktif === false) continue;

    // 1. Masa berkabung (7, 49, 100 hari, 1 tahun, 3 tahun)
    if (m.jenis === 'berkabung' && m.tanggal_wafat_masehi) {
      const milestones = computeMourningMilestones(
        m.tanggal_wafat_masehi,
        m.konvensi_berkabung || DEFAULT_MOURNING_CONVENTION
      );
      for (const ms of milestones) {
        for (const daysBefore of [1, 0]) {
          const sendIso = addDaysIso(ms.solarIso, -daysBefore);
          const occ = { solarIso: ms.solarIso, lunarYear: null, lunarMonth: null, lunarDay: null, note: '' };
          const payload = buildFamilyWhatsAppPayload(m, occ, { daysBefore, userId });
          addOnDate(sendIso, {
            id: `${m.id}_${ms.code}_h${daysBefore}`,
            name: `${ms.label} ${m.nama}`,
            shortName: `${ms.label} ${m.nama}`,
            slots: [m.jam_kirim || '07:00'],
            source: 'keluarga',
            preRenderedText: payload.text,
            preRenderedButtons: payload.buttons,
            khususMalam: false,
          });
        }
      }
      continue;
    }

    // 2. Hitung semua kemunculan (occurrence) dalam rentang tahun [startYear - 1 .. endYear + 1]
    const occurrences = [];
    const usesSolarOnly = m.jenis === 'ultah_masehi'
      || ((m.jenis === 'ji_ri' || m.jenis === 'lain') && !m.bulan_lunar && m.bulan_masehi);

    if (usesSolarOnly) {
      for (let y = startYear; y <= endYear + 1; y++) {
        const last = new Date(Date.UTC(y, m.bulan_masehi, 0)).getUTCDate();
        const d = Math.min(m.hari_masehi, last);
        occurrences.push({
          skipped: false,
          solarIso: formatIsoDate(y, m.bulan_masehi, d),
          lunarYear: null,
          lunarMonth: null,
          lunarDay: null,
          isLeapMonth: false,
          note: d < m.hari_masehi ? `digeser ke tgl ${d}` : '',
        });
      }
    } else if (m.bulan_lunar && m.hari_lunar) {
      for (let y = startYear - 1; y <= endYear + 1; y++) {
        const occs = resolveLunarFamilyDateInYear({
          lunarMonth: m.bulan_lunar,
          lunarDay: m.hari_lunar,
          targetLunarYear: y,
          isBornLeapMonth: Boolean(m.lahir_kabisat),
          leapPolicy: m.leap_policy || 'normal_only',
        });
        for (const o of occs) {
          if (!o.skipped) occurrences.push(o);
        }
      }
    }

    const isBirthday = m.jenis === 'ultah_lunar' || m.jenis === 'ultah_masehi' || m.jenis === 'ultah_besar';
    const isMemorial = m.jenis === 'ji_ri';

    for (const occ of occurrences) {
      const targetYear = occ.lunarYear || parseSolarInput(occ.solarIso).y;
      let leadDaysList;
      if (isBirthday) {
        const ages = m.tahun_lahir ? computeAges(m.tahun_lahir, targetYear) : null;
        const isBig = Boolean((ages && ages.ultahBesar) || m.jenis === 'ultah_besar');
        leadDaysList = getBirthdayReminderSchedule(occ.solarIso, { isUltahBesar: isBig }).map((s) => s.daysBefore);
      } else if (isMemorial) {
        leadDaysList = [7, 3, 1, 0];
      } else {
        leadDaysList = [1, 0];
      }

      for (const daysBefore of leadDaysList) {
        const sendIso = addDaysIso(occ.solarIso, -daysBefore);
        const payload = buildFamilyWhatsAppPayload(m, occ, { daysBefore, userId });
        const slotLabel = daysBefore === 0 ? 'Hari-H' : `H-${daysBefore}`;
        addOnDate(sendIso, {
          id: `${m.id || m.nama.toLowerCase()}_${targetYear}_h${daysBefore}`,
          name: `${m.jenis === 'ji_ri' ? 'Ji Ri' : 'Ultah'} ${m.nama} (${slotLabel})`,
          shortName: `${m.jenis === 'ji_ri' ? 'Ji Ri' : 'Ultah'} ${m.nama}`,
          slots: [m.jam_kirim || '07:00'],
          source: 'keluarga',
          preRenderedText: payload.text,
          preRenderedButtons: payload.buttons,
          khususMalam: false,
        });
      }
    }
  }

  return byDate;
}

/**
 * Menyusun 1 baris Agenda siap kirim untuk satu slot batch (bisa berisi hari raya, keluarga, atau gabungan keduanya).
 */
function buildAgendaRowFromBatch({ batch, sendDateIso, userId }) {
  const { slotTime, events } = batch;
  const ritualEvents = events.filter((e) => e.source !== 'keluarga');
  const familyEvents = events.filter((e) => e.source === 'keluarga');

  let text = '';
  let buttons = [];
  let sumber = 'hari_raya';

  if (ritualEvents.length === 0 && familyEvents.length === 1) {
    // Murni 1 acara keluarga -> pakai naskah & tombol persis dari family.js (S1)
    text = familyEvents[0].preRenderedText;
    buttons = familyEvents[0].preRenderedButtons;
    sumber = 'keluarga';
  } else if (familyEvents.length === 0) {
    // Murni hari raya -> pakai naskah & tombol persis dari events.js
    const wa = formatWhatsAppMessage({ events: ritualEvents, sendDateIso, slotTime, userId });
    text = wa.text;
    buttons = wa.buttons;
    sumber = 'hari_raya';
  } else {
    // Gabungan hari raya + keluarga (atau >1 acara keluarga) dalam 1 slot (S2: gabung, jangan buang)
    const parts = [];
    if (ritualEvents.length > 0) {
      const wa = formatWhatsAppMessage({ events: ritualEvents, sendDateIso, slotTime, userId });
      parts.push(wa.text);
      buttons = wa.buttons;
    } else {
      buttons = familyEvents[0].preRenderedButtons;
    }
    for (const fe of familyEvents) {
      parts.push(fe.preRenderedText);
    }
    text = parts.join('\n\n---\n\n');
    sumber = ritualEvents.length > 0 ? 'gabungan' : 'keluarga';
  }

  const agendaKey = events.map((e) => e.id).sort().join('+');
  const judul = buildMergedAgendaTitle(events);
  const khususMalam = slotTime === '22:30' || slotTime === '05:30'
    || events.some((e) => e.id === 'ti_kong' || e.id === 'ceng_beng');

  // Pastikan selalu tepat 3 tombol (Aturan 6.3/6.4 PLAN.md)
  const b1 = buttons[0] || { label: '✅ Sudah', payload: `DONE:${agendaKey}:${sendDateIso}` };
  const b2 = buttons[1] || { label: '⏰ Nanti 1 jam', payload: `SNOOZE:${agendaKey}:${sendDateIso}` };
  const b3 = buttons[2] || { label: '🔕 Stop hari ini', payload: `STOP:${userId}:${sendDateIso}` };

  return {
    tanggal_kirim: sendDateIso,
    jam_slot: slotTime,
    user_id: userId,
    agenda_key: agendaKey,
    judul,
    isi_pesan: text,
    btn1_label: b1.label,
    btn1_payload: b1.payload,
    btn2_label: b2.label,
    btn2_payload: b2.payload,
    btn3_label: b3.label,
    btn3_payload: b3.payload,
    khusus_malam: khususMalam,
    sumber,
    aktif: true,
  };
}

/**
 * Generator utama jadwal 12 bulan ke depan untuk 1 user.
 * Menggabungkan Hari Raya (events.js) + Tanggal Keluarga (family.js) + aturan S2 (maks 3 pesan/hari, jangan buang).
 */
export function generateAnnualAgendaRows({
  userId = 'ibu',
  startDateIso,
  months = 12,
  modeOptions = {},
  familyMembers = [],
  extraEventsByDate = {},
}) {
  const endDateIso = addMonthsIso(startDateIso, months);
  const familyByDate = collectFamilyEventsBySendDate(familyMembers, { startDateIso, endDateIso, userId });

  const rows = [];
  const warnings = [];
  let cursor = startDateIso;

  while (cursor <= endDateIso) {
    const ritualEvents = getRemindersScheduledToSendOn(cursor, modeOptions).map((e) => ({
      ...e,
      source: 'hari_raya',
    }));
    const famEvents = familyByDate.get(cursor) || [];
    const extras = extraEventsByDate[cursor] || [];
    const allEvents = [...ritualEvents, ...famEvents, ...extras];

    if (allEvents.length > 0) {
      const plan = planDailySlotBatches(allEvents, { maxMessagesPerDay: 3 });
      if (plan.founderWarning) {
        warnings.push({ dateIso: cursor, warning: plan.founderWarning });
      }
      for (const batch of plan.batches) {
        rows.push(buildAgendaRowFromBatch({ batch, sendDateIso: cursor, userId }));
      }
    }
    cursor = addDaysIso(cursor, 1);
  }

  return {
    startDateIso,
    endDateIso,
    userId,
    rows,
    warnings,
  };
}

/**
 * Format baris Agenda menjadi TSV (Tab-Separated Values) agar tinggal Copy -> Paste langsung ke Google Sheets.
 * Baris baru di dalam isi_pesan dibungkus tanda kutip sesuai standar paste Google Sheets.
 */
export function formatAgendaRowsAsTsv(rows, { includeHeader = false } = {}) {
  const escapeCell = (val) => {
    const str = String(val ?? '');
    if (str.includes('\t') || str.includes('\n') || str.includes('"')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [];
  if (includeHeader) {
    lines.push(AGENDA_SHEET_HEADERS.join('\t'));
  }
  for (const row of rows) {
    lines.push(AGENDA_SHEET_HEADERS.map((h) => escapeCell(row[h])).join('\t'));
  }
  return lines.join('\n');
}

/**
 * Simulasi persis logika pengirim bodol di gas/Code.gs:
 * filter Agenda berdasarkan tanggal_kirim (+ opsional jam_slot & user_id).
 */
export function dryRunDumbSenderQuery(agendaRows, { tanggal_kirim, jam_slot = null, user_id = null } = {}) {
  return agendaRows.filter((r) => (
    r.aktif !== false
    && r.tanggal_kirim === tanggal_kirim
    && (jam_slot === null || r.jam_slot === jam_slot)
    && (user_id === null || r.user_id === user_id)
  ));
}
