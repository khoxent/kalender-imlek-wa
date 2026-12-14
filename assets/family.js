/**
 * assets/family.js — Mesin Tanggal Keluarga (PLAN.md Fase 1 & Fase 2)
 *
 * Fitur wajib:
 * - 6 jenis tanggal: ultah_lunar, ultah_masehi, ji_ri, ultah_besar, berkabung, lain
 * - Konversi dua arah (input lunar ATAU Masehi, selalu tampilkan keduanya)
 * - Pergeseran tanggal 30 di bulan pendek 29 hari + catatan
 * - 3 opsi bulan kabisat (normal_only, both, leap_only -> { skipped: true, reason } bila tidak ada kabisat)
 * - Usia Tionghoa (虚岁) vs usia KTP (default KTP), otomatis tandai ultah besar 60/70/80 + H-30
 * - Nada pesan ji_ri tenang (tanpa emoji ceria, tanpa kata "selamat")
 * - Masa berkabung (7/49/100 hari, 1 tahun, 3 tahun) dengan 2 opsi konvensi hitung + NEEDS_VERIFICATION
 * - Tanggal wafat perkiraan=true (konfirmasi sekali per tahun)
 * - Pengingat ultah bertingkat: H-30 (ultah besar), H-7, H-3, H-1, Hari-H
 */

import {
  addDaysIso,
  formatGregorianId,
  formatIsoDate,
  getDayCalendarInfo,
  getSupportedRangeWarning,
  lastDayOfLunarMonth,
  leapMonthOf,
  lunarToSolarIso,
  parseSolarInput,
  solarToLunar,
} from './lunar.js';

export const FAMILY_EVENT_TYPES = Object.freeze({
  ultah_lunar: { code: 'ultah_lunar', label: 'Ulang Tahun Lunar (Imlek)', repeat: 'yearly_lunar' },
  ultah_masehi: { code: 'ultah_masehi', label: 'Ulang Tahun Masehi', repeat: 'yearly_solar' },
  ji_ri: { code: 'ji_ri', label: 'Tanggal Wafat / Ji Ri', repeat: 'yearly' },
  ultah_besar: { code: 'ultah_besar', label: 'Ulang Tahun Besar (60/70/80)', repeat: 'once' },
  berkabung: { code: 'berkabung', label: 'Masa Berkabung (7/49/100h, 1t, 3t)', repeat: 'once' },
  lain: { code: 'lain', label: 'Acara Keluarga Lain (Nikah/Usaha/Pindah)', repeat: 'yearly_or_once' },
});

export const RECIPIENT_SCOPES = Object.freeze({
  saya: 'Saya sendiri',
  anak: 'Anak (mis. di Jakarta)',
  semua: 'Semua keluarga (Saya + Anak)',
});

export const MOURNING_CONVENTIONS = Object.freeze({
  inclusive: 'Hari wafat dihitung Hari ke-1 (wafat + k - 1 hari)',
  exclusive: 'Hari wafat = Hari ke-0 (wafat + k hari)',
});

/**
 * Menyelesaikan tanggal Masehi untuk tanggal lunar keluarga di suatu tahun lunar.
 * - Menangani edge case 5.3(a): tanggal 30 di bulan 29 hari -> geser ke 29 + catatan.
 * - Menangani edge case 5.3(b): 3 opsi bulan kabisat.
 *   Bila leapPolicy === 'leap_only' dan tahun tidak memiliki bulan kabisat tersebut,
 *   kembalikan [{ skipped: true, reason: '...' }] (JANGAN array kosong tanpa penjelasan).
 */
export function resolveLunarFamilyDateInYear({
  lunarMonth,
  lunarDay,
  targetLunarYear,
  isBornLeapMonth = false,
  leapPolicy = 'normal_only', // 'normal_only' | 'both' | 'leap_only'
}) {
  const lm = leapMonthOf(targetLunarYear);
  const occurrences = [];

  const pushOccurrence = (useLeap) => {
    const maxDay = lastDayOfLunarMonth(targetLunarYear, lunarMonth, useLeap);
    const actualDay = Math.min(lunarDay, maxDay);
    const shifted = actualDay < lunarDay;
    const solarIso = lunarToSolarIso(targetLunarYear, lunarMonth, actualDay, useLeap);
    occurrences.push({
      skipped: false,
      solarIso,
      lunarYear: targetLunarYear,
      lunarMonth,
      lunarDay: actualDay,
      originalLunarDay: lunarDay,
      isLeapMonth: useLeap,
      shifted,
      note: shifted ? `bulan ini hanya ${maxDay} hari (digeser dari tanggal ${lunarDay} ke tanggal ${actualDay})` : '',
      rangeWarning: getSupportedRangeWarning(parseSolarInput(solarIso).y),
    });
  };

  if (lm === lunarMonth) {
    if (leapPolicy === 'both') {
      pushOccurrence(false);
      pushOccurrence(true);
    } else if (leapPolicy === 'leap_only') {
      pushOccurrence(true);
    } else {
      // normal_only (default)
      pushOccurrence(false);
    }
  } else if (leapPolicy === 'leap_only') {
    return [
      {
        skipped: true,
        reason: `Tahun lunar ${targetLunarYear} tidak memiliki bulan kabisat ${lunarMonth} (opsi "hanya bulan kabisat" aktif, sehingga dilewati tahun ini).`,
        lunarYear: targetLunarYear,
        lunarMonth,
        lunarDay,
        isLeapMonth: true,
      },
    ];
  } else {
    // Tahun tanpa kabisat untuk bulan tersebut (termasuk jika lahir di bulan kabisat):
    // default ikut bulan biasa.
    pushOccurrence(false);
  }

  return occurrences;
}

/**
 * Konversi dua arah (PLAN.md 5.2):
 * Terima input Masehi ATAU Lunar, selalu kembalikan keduanya.
 */
export function convertBidirectionalDate({
  inputMode = 'solar', // 'solar' | 'lunar'
  solarDate = '',
  lunarYear = 0,
  lunarMonth = 1,
  lunarDay = 1,
  isLeapMonth = false,
}) {
  if (inputMode === 'lunar') {
    const maxDay = lastDayOfLunarMonth(lunarYear, lunarMonth, isLeapMonth);
    const clampedDay = Math.min(Math.max(1, lunarDay), maxDay);
    const solarIso = lunarToSolarIso(lunarYear, lunarMonth, clampedDay, isLeapMonth);
    const s = parseSolarInput(solarIso);
    const info = getDayCalendarInfo(solarIso);
    return {
      solarIso,
      solarYear: s.y,
      solarMonth: s.m,
      solarDay: s.d,
      lunarYear,
      lunarMonth,
      lunarDay: clampedDay,
      isLeapMonth,
      calendarInfo: info,
    };
  }

  // inputMode === 'solar'
  const s = parseSolarInput(solarDate);
  const solarIso = formatIsoDate(s.y, s.m, s.d);
  const lunar = solarToLunar(solarIso);
  const info = getDayCalendarInfo(solarIso);
  return {
    solarIso,
    solarYear: s.y,
    solarMonth: s.m,
    solarDay: s.d,
    lunarYear: lunar.year,
    lunarMonth: lunar.month,
    lunarDay: lunar.day,
    isLeapMonth: lunar.isLeapMonth,
    calendarInfo: info,
  };
}

/**
 * Hitung usia KTP vs usia Tionghoa (虚岁).
 * Jika usia Tionghoa = 60, 70, atau 80 -> tandai ultah_besar = true.
 */
export function computeAges(birthYear, targetYear) {
  if (!Number.isInteger(birthYear) || !Number.isInteger(targetYear)) {
    return { usiaKtp: null, usiaTionghoa: null, ultahBesar: false, milestoneAge: null };
  }
  const usiaKtp = targetYear - birthYear;
  const usiaTionghoa = targetYear - birthYear + 1;
  const ultahBesar = [60, 70, 80].includes(usiaTionghoa);
  return {
    usiaKtp,
    usiaTionghoa,
    ultahBesar,
    milestoneAge: ultahBesar ? usiaTionghoa : null,
  };
}

/**
 * Pengingat ultah bertingkat (PLAN.md Fase 2 poin C & H):
 * - Ultah besar (60/70/80): tambah H-30 (persiapan jamuan / kue persik)
 * - Semua ultah: H-7, H-3, H-1, Hari-H
 */
export function getBirthdayReminderSchedule(eventDateIso, { isUltahBesar = false } = {}) {
  const items = [];
  if (isUltahBesar) {
    items.push({
      daysBefore: 30,
      label: 'H-30',
      sendDateIso: addDaysIso(eventDateIso, -30),
      task: 'Persiapan jamuan & pesan kue persik (siu tho) untuk Ultah Besar',
    });
  }
  items.push(
    {
      daysBefore: 7,
      label: 'H-7',
      sendDateIso: addDaysIso(eventDateIso, -7),
      task: 'Pesan kue ulang tahun / reservasi meja makan',
    },
    {
      daysBefore: 3,
      label: 'H-3',
      sendDateIso: addDaysIso(eventDateIso, -3),
      task: 'Belanja bahan masakan & perlengkapan',
    },
    {
      daysBefore: 1,
      label: 'H-1',
      sendDateIso: addDaysIso(eventDateIso, -1),
      task: 'Siapkan mie panjang umur (misua) + telur merah',
    },
    {
      daysBefore: 0,
      label: 'Hari-H',
      sendDateIso: eventDateIso,
      task: 'Ucapkan selamat ulang tahun / video call keluarga',
    }
  );
  return items;
}

/**
 * Masa berkabung (7, 49, 100 hari, 1 tahun, 3 tahun).
 * Konvensi hitung WAJIB dipilih user ('inclusive' | 'exclusive'), tidak dipilih sepihak.
 * Semua ditandai needsVerification: true (NEEDS_VERIFICATION).
 */
export function computeMourningMilestones(deathDateIso, convention = 'inclusive') {
  if (convention !== 'inclusive' && convention !== 'exclusive') {
    throw new RangeError(`Konvensi berkabung tidak dikenal: ${convention}`);
  }
  const offset = convention === 'inclusive' ? -1 : 0;
  const p = parseSolarInput(deathDateIso);

  const addYearsClamped = (years) => {
    const ty = p.y + years;
    const last = new Date(Date.UTC(ty, p.m, 0)).getUTCDate();
    return formatIsoDate(ty, p.m, Math.min(p.d, last));
  };

  return [
    { code: '7_hari', label: '7 Hari (Thau Cit)', solarIso: addDaysIso(deathDateIso, 7 + offset), convention, needsVerification: true },
    { code: '49_hari', label: '49 Hari (Cit Cit)', solarIso: addDaysIso(deathDateIso, 49 + offset), convention, needsVerification: true },
    { code: '100_hari', label: '100 Hari (Pek Jit)', solarIso: addDaysIso(deathDateIso, 100 + offset), convention, needsVerification: true },
    { code: '1_tahun', label: '1 Tahun (Tui Ni)', solarIso: addYearsClamped(1), convention, needsVerification: true },
    { code: '3_tahun', label: '3 Tahun (Sa Ni)', solarIso: addYearsClamped(3), convention, needsVerification: true },
  ];
}

/**
 * Format pesan pengingat keluarga dengan nada yang sesuai:
 * - ji_ri / berkabung: TENANG, TANPA emoji ceria, TANPA kata "selamat".
 * - ultah_lunar / ultah_masehi / ultah_besar: hangat, sebutkan tanggal lunar & Masehi, usia, dan tugas bertingkat.
 */
export function formatFamilyReminderMessage(member, occurrence, { daysBefore = 0 } = {}) {
  const isMemorial = member.jenis === 'ji_ri' || member.jenis === 'berkabung';
  const sesaji = (member.catatan_sesaji || '').trim() || 'buah, teh, gin cua, foto almarhum/almarhumah';

  if (isMemorial) {
    const yearsSince = member.tahun_wafat && occurrence.lunarYear
      ? occurrence.lunarYear - member.tahun_wafat
      : member.tahun_wafat && occurrence.solarIso
        ? parseSolarInput(occurrence.solarIso).y - member.tahun_wafat
        : null;
    const yearPhrase = yearsSince && yearsSince > 0 ? `${yearsSince} tahun ` : '';
    const prefix = daysBefore === 0 ? 'Hari ini' : `${daysBefore} hari lagi`;
    const parts = [
      `${prefix} peringatan ${yearPhrase}${member.nama}. Sesaji: ${sesaji}.`,
    ];
    if (occurrence.note) {
      parts.push(`Catatan kalender: ${occurrence.note}.`);
    }
    if (member.perkiraan) {
      parts.push('Catatan: tanggal wafat tercatat sebagai perkiraan — mohon konfirmasi sekali tahun ini.');
    }
    return parts.join(' ');
  }

  // Pesan ulang tahun / acara bahagia
  const ages = member.tahun_lahir
    ? computeAges(member.tahun_lahir, occurrence.lunarYear || parseSolarInput(occurrence.solarIso).y)
    : null;
  const ageLabel = ages && ages.usiaKtp !== null
    ? (member.usia_tionghoa
      ? `Usia Tionghoa ${ages.usiaTionghoa} th (KTP ${ages.usiaKtp} th)`
      : `Usia KTP ${ages.usiaKtp} th (Tionghoa ${ages.usiaTionghoa} th)`)
    : '';
  const bigTag = ages && ages.ultahBesar ? ` 🎂 ULTAH BESAR ${ages.usiaTionghoa} TAHUN!` : '';
  const schedule = getBirthdayReminderSchedule(occurrence.solarIso, { isUltahBesar: Boolean(ages && ages.ultahBesar) });
  const step = schedule.find((s) => s.daysBefore === daysBefore);
  const taskLine = step ? ` Pengingat ${step.label}: ${step.task}.` : '';
  const shiftLine = occurrence.note ? ` Catatan: ${occurrence.note}.` : '';
  const dateLabel = occurrence.lunarMonth
    ? `${occurrence.lunarDay} bulan ${occurrence.lunarMonth} lunar → ${formatGregorianId(occurrence.solarIso)}`
    : formatGregorianId(occurrence.solarIso);

  return `🎂 Ultah ${member.nama}: ${dateLabel}.${ageLabel ? ` ${ageLabel}.` : ''}${bigTag}${taskLine}${shiftLine}`;
}

/**
 * Cari jadwal berikutnya untuk seorang anggota keluarga (dari fromIso).
 * Jika leap_policy === 'leap_only' dan tahun berjalan tidak punya kabisat,
 * tetap kembalikan info skipReason agar UI menampilkan penjelasannya!
 */
export function resolveNextFamilyOccurrence(member, fromIso) {
  const fromParts = parseSolarInput(fromIso);
  const fromInfo = getDayCalendarInfo(fromIso);

  if (member.jenis === 'berkabung' && member.tanggal_wafat_masehi) {
    const milestones = computeMourningMilestones(
      member.tanggal_wafat_masehi,
      member.konvensi_berkabung || 'inclusive'
    );
    const next = milestones.find((m) => m.solarIso >= fromIso) || milestones[milestones.length - 1];
    return {
      skipped: false,
      solarIso: next.solarIso,
      label: next.label,
      milestones,
      needsVerification: true,
      note: '',
      rangeWarning: getSupportedRangeWarning(parseSolarInput(next.solarIso).y),
    };
  }

  const usesSolarOnly = member.jenis === 'ultah_masehi'
    || ((member.jenis === 'ji_ri' || member.jenis === 'lain') && !member.bulan_lunar && member.bulan_masehi);

  if (usesSolarOnly) {
    for (let dy = 0; dy <= 2; dy++) {
      const y = fromParts.y + dy;
      const last = new Date(Date.UTC(y, member.bulan_masehi, 0)).getUTCDate();
      const d = Math.min(member.hari_masehi, last);
      const iso = formatIsoDate(y, member.bulan_masehi, d);
      if (iso >= fromIso) {
        const lunar = solarToLunar(iso);
        return {
          skipped: false,
          solarIso: iso,
          lunarYear: lunar.year,
          lunarMonth: lunar.month,
          lunarDay: lunar.day,
          isLeapMonth: lunar.isLeapMonth,
          note: d < member.hari_masehi ? `digeser ke tgl ${d}` : '',
          rangeWarning: getSupportedRangeWarning(y),
        };
      }
    }
    return null;
  }

  // Lunar-based: ultah_lunar, ultah_besar, ji_ri (lunar), lain (lunar)
  let skipReason = null;
  for (let y = fromInfo.lunarYear; y <= fromInfo.lunarYear + 4; y++) {
    const occs = resolveLunarFamilyDateInYear({
      lunarMonth: member.bulan_lunar,
      lunarDay: member.hari_lunar,
      targetLunarYear: y,
      isBornLeapMonth: Boolean(member.lahir_kabisat),
      leapPolicy: member.leap_policy || 'normal_only',
    });
    if (occs.length === 1 && occs[0].skipped) {
      if (!skipReason) skipReason = occs[0].reason;
      continue;
    }
    const upcoming = occs.find((o) => !o.skipped && o.solarIso >= fromIso);
    if (upcoming) {
      return { ...upcoming, skipReason };
    }
  }

  if (skipReason) {
    return { skipped: true, reason: skipReason };
  }
  return null;
}
