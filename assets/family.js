/**
 * assets/family.js — Aturan Tanggal Keluarga (Fondasi untuk Golden Test B6; UI lengkap di Fase 2)
 */

import { lastDayOfLunarMonth, leapMonthOf, lunarToSolarIso } from './lunar.js';

/**
 * Menyelesaikan tanggal Masehi untuk ulang tahun lunar di suatu tahun lunar.
 * Menangani edge case 5.3(a): lahir tanggal 30 di bulan yang hanya 29 hari ->
 * digeser ke tanggal 29 + catatan "bulan ini hanya 29 hari" (jangan hilangkan acaranya).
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
      solarIso,
      lunarYear: targetLunarYear,
      lunarMonth,
      lunarDay: actualDay,
      originalLunarDay: lunarDay,
      isLeapMonth: useLeap,
      shifted,
      note: shifted ? `bulan ini hanya ${maxDay} hari (digeser dari tanggal ${lunarDay} ke tanggal ${actualDay})` : '',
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
  } else {
    // Tahun ini tidak punya bulan kabisat untuk bulan tersebut -> pakai bulan biasa
    if (leapPolicy !== 'leap_only' || isBornLeapMonth) {
      pushOccurrence(false);
    }
  }

  return occurrences;
}
