/**
 * assets/lunar.js — Mesin Kalender Lunar (Port persis dari PLAN.md Lampiran A)
 * Konvensi batas hari lunar: UTC+8 (Beijing/Hong Kong, cocok dengan Tong Shu).
 * Rentang tabel: 1900–2049. Rentang dukungan resmi: 2026–2035.
 * Tidak menggunakan aritmetika zona waktu lokal browser.
 */

export const SUPPORTED_MIN_YEAR = 2026;
export const SUPPORTED_MAX_YEAR = 2035;

// Pemisahan zona waktu wajib (PLAN.md Fase 1):
// 1. Batas hari lunar mengikuti UTC+8 (Beijing/Hong Kong, cocok dengan Tong Shu).
// 2. Jam kirim pesan mengikuti zona waktu user (default: Asia/Jakarta / WIB untuk Medan).
export const LUNAR_DAY_BOUNDARY_TZ = 'Asia/Hong_Kong';
export const DEFAULT_USER_SEND_TZ = 'Asia/Jakarta';
export const TIMEZONE_CONFIG = Object.freeze({
  lunarBoundaryTz: LUNAR_DAY_BOUNDARY_TZ,
  defaultSendTz: DEFAULT_USER_SEND_TZ,
});

// Indeks 0 = tahun 1900. Mencakup 1900–2049 (sumber: PLAN.md Lampiran A).
export const LUNAR_INFO = [
  0x04bd8,0x04ae0,0x0a570,0x054d5,0x0d260,0x0d950,0x16554,0x056a0,0x09ad0,0x055d2,
  0x04ae0,0x0a5b6,0x0a4d0,0x0d250,0x1d255,0x0b540,0x0d6a0,0x0ada2,0x095b0,0x14977,
  0x04970,0x0a4b0,0x0b4b5,0x06a50,0x06d40,0x1ab54,0x02b60,0x09570,0x052f2,0x04970,
  0x06566,0x0d4a0,0x0ea50,0x06e95,0x05ad0,0x02b60,0x186e3,0x092e0,0x1c8d7,0x0c950,
  0x0d4a0,0x1d8a6,0x0b550,0x056a0,0x1a5b4,0x025d0,0x092d0,0x0d2b2,0x0a950,0x0b557,
  0x06ca0,0x0b550,0x15355,0x04da0,0x0a5b0,0x14573,0x052b0,0x0a9a8,0x0e950,0x06aa0,
  0x0aea6,0x0ab50,0x04b60,0x0aae4,0x0a570,0x05260,0x0f263,0x0d950,0x05b57,0x056a0,
  0x096d0,0x04dd5,0x04ad0,0x0a4d0,0x0d4d4,0x0d250,0x0d558,0x0b540,0x0b6a0,0x195a6,
  0x095b0,0x049b0,0x0a974,0x0a4b0,0x0b27a,0x06a50,0x06d40,0x0af46,0x0ab60,0x09570,
  0x04af5,0x04970,0x064b0,0x074a3,0x0ea50,0x06b58,0x055c0,0x0ab60,0x096d5,0x092e0,
  0x0c960,0x0d954,0x0d4a0,0x0da50,0x07552,0x056a0,0x0abb7,0x025d0,0x092d0,0x0cab5,
  0x0a950,0x0b4a0,0x0baa4,0x0ad50,0x055d9,0x04ba0,0x0a5b0,0x15176,0x052b0,0x0a930,
  0x07954,0x06aa0,0x0ad50,0x05b52,0x04b60,0x0a6e6,0x0a4e0,0x0d260,0x0ea65,0x0d530,
  0x05aa0,0x076a3,0x096d0,0x04afb,0x04ad0,0x0a4d0,0x1d0b6,0x0d250,0x0d520,0x0dd45,
  0x0b5a0,0x056d0,0x055b2,0x049b0,0x0a577,0x0a4b0,0x0aa50,0x1b255,0x06d20,0x0ada0,
];

const MS_PER_DAY = 86400000;
// BASE = 1900-01-31 (lunar 1900 bulan 1 tanggal 1), memakai UTC murni agar bebas bug DST/zona waktu.
const BASE_UTC_MS = Date.UTC(1900, 0, 31);

export const SHIO_ID = ['Tikus', 'Kerbau', 'Macan', 'Kelinci', 'Naga', 'Ular', 'Kuda', 'Kambing', 'Monyet', 'Ayam', 'Anjing', 'Babi'];
export const SHIO_EMOJI = ['🐭', '🐮', '🐯', '🐰', '🐲', '🐍', '🐴', '🐐', '🐵', '🐔', '🐶', '🐷'];
export const ELEMEN_ID = ['Kayu', 'Kayu', 'Api', 'Api', 'Tanah', 'Tanah', 'Logam', 'Logam', 'Air', 'Air'];
export const BULAN_HOKKIEN = ['', 'Cia Gwee', 'Ji Gwee', 'Sa Gwee', 'Si Gwee', 'Go Gwee', 'Lak Gwee', 'Cit Gwee', 'Puek Gwee', 'Kauw Gwee', 'Cap Gwee', 'Cap It Gwee', 'Cap Ji Gwee'];
export const HARI_HOKKIEN = [
  '', 'Ce It', 'Ce Ji', 'Ce Sa', 'Ce Si', 'Ce Go', 'Ce Lak', 'Ce Cit', 'Ce Puek', 'Ce Kauw', 'Ce Cap',
  'Cap It', 'Cap Ji', 'Cap Sa', 'Cap Si', 'Cap Go', 'Cap Lak', 'Cap Cit', 'Cap Puek', 'Cap Kauw', 'Ji Cap',
  'Ji It', 'Ji Ji', 'Ji Sa', 'Ji Si', 'Ji Go', 'Ji Lak', 'Ji Cit', 'Ji Puek', 'Ji Kauw', 'Sa Cap',
];
export const HARI_MANDARIN = [
  '', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
];
export const BULAN_MANDARIN = ['', '正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '腊月'];
export const BULAN_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function assertYearInTable(y) {
  if (!Number.isInteger(y) || y < 1900 || y > 2049) {
    throw new RangeError(`Tahun lunar ${y} di luar jangkauan tabel (1900–2049).`);
  }
}

export function isWithinSupportedRange(year) {
  return year >= SUPPORTED_MIN_YEAR && year <= SUPPORTED_MAX_YEAR;
}

export function getSupportedRangeWarning(year) {
  if (isWithinSupportedRange(year)) return null;
  return `Tahun ${year} di luar rentang dukungan resmi (${SUPPORTED_MIN_YEAR}–${SUPPORTED_MAX_YEAR}). Hasil tetap dihitung dari tabel 1900–2049, namun harap verifikasi ulang ke Tong Shu / Hong Kong Observatory.`;
}

export function leapMonthOf(y) {
  assertYearInTable(y);
  return LUNAR_INFO[y - 1900] & 0xf;
}

export function leapMonthLength(y) {
  assertYearInTable(y);
  if (leapMonthOf(y)) {
    return (LUNAR_INFO[y - 1900] & 0x10000) ? 30 : 29;
  }
  return 0;
}

export function monthLength(y, m) {
  assertYearInTable(y);
  if (m < 1 || m > 12) throw new RangeError(`Bulan lunar tidak valid: ${m}`);
  return (LUNAR_INFO[y - 1900] & (0x10000 >> m)) ? 30 : 29;
}

export function lastDayOfLunarMonth(y, m, isLeap = false) {
  if (isLeap) {
    if (leapMonthOf(y) !== m) {
      throw new RangeError(`Tahun ${y} tidak memiliki bulan kabisat ${m}.`);
    }
    return leapMonthLength(y);
  }
  return monthLength(y, m);
}

export function yearDays(y) {
  assertYearInTable(y);
  let sum = 348;
  for (let i = 0x8000; i > 0x8; i >>= 1) {
    if (LUNAR_INFO[y - 1900] & i) sum += 1;
  }
  return sum + leapMonthLength(y);
}

/**
 * Normalisasi input tanggal (string "YYYY-MM-DD" atau Date) ke komponen UTC murni.
 */
export function parseSolarInput(input) {
  if (typeof input === 'string') {
    const [y, m, d] = input.slice(0, 10).split('-').map(Number);
    return { y, m, d };
  }
  if (input instanceof Date) {
    return { y: input.getUTCFullYear(), m: input.getUTCMonth() + 1, d: input.getUTCDate() };
  }
  throw new TypeError('Format tanggal tidak dikenali; gunakan "YYYY-MM-DD" atau Date.');
}

export function formatIsoDate(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function dateToIso(d) {
  if (typeof d === 'string') return d.slice(0, 10);
  return formatIsoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

export function addDaysIso(iso, deltaDays) {
  const { y, m, d } = parseSolarInput(iso);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return formatIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function weekdayOfIso(iso) {
  const { y, m, d } = parseSolarInput(iso);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function formatGregorianId(iso) {
  const { y, m, d } = parseSolarInput(iso);
  return `${HARI_ID[weekdayOfIso(iso)]}, ${d} ${BULAN_ID[m - 1]} ${y}`;
}

/**
 * Mengembalikan tanggal hari ini sesuai zona waktu tertentu.
 */
export function getTodayIsoInTimeZone(timeZone = DEFAULT_USER_SEND_TZ, now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(now);
}

/**
 * Tanggal hari ini menurut batas hari lunar (UTC+8 / Asia/Hong_Kong, cocok Tong Shu).
 */
export function getLunarBoundaryTodayIso(now = new Date()) {
  return getTodayIsoInTimeZone(LUNAR_DAY_BOUNDARY_TZ, now);
}

/**
 * Tanggal hari ini menurut zona waktu kirim user (default: Asia/Jakarta / WIB).
 */
export function getUserSendTodayIso(userTimeZone = DEFAULT_USER_SEND_TZ, now = new Date()) {
  return getTodayIsoInTimeZone(userTimeZone, now);
}

/**
 * Konversi tanggal Masehi -> Lunar (batas hari UTC+8 / Tong Shu).
 * Port langsung dari PLAN.md Lampiran A.
 */
export function solarToLunar(dateInput) {
  const { y: sy, m: sm, d: sd } = parseSolarInput(dateInput);
  const targetUtcMs = Date.UTC(sy, sm - 1, sd);
  let off = Math.round((targetUtcMs - BASE_UTC_MS) / MS_PER_DAY);

  if (off < 0) {
    throw new RangeError(`Tanggal ${formatIsoDate(sy, sm, sd)} sebelum 1900-01-31.`);
  }

  let y = 1900;
  while (y < 2050) {
    const n = yearDays(y);
    if (off < n) break;
    off -= n;
    y += 1;
  }

  const lm = leapMonthOf(y);
  let isLeapMonth = false;
  let m = 1;

  while (m <= 12) {
    let n;
    if (lm && m === lm + 1 && !isLeapMonth) {
      n = leapMonthLength(y);
      isLeapMonth = true;
      m -= 1;
    } else {
      n = monthLength(y, m);
    }
    if (isLeapMonth && m === lm + 1) {
      isLeapMonth = false;
    }
    if (off < n) break;
    off -= n;
    m += 1;
  }

  return {
    year: y,
    month: m,
    day: off + 1,
    isLeapMonth,
    outOfSupportedRange: !isWithinSupportedRange(sy),
  };
}

/**
 * Konversi tanggal Lunar -> Date (UTC 00:00:00).
 * Port langsung dari PLAN.md Lampiran A.
 */
export function lunarToSolar(y, m, day, isLeap = false) {
  assertYearInTable(y);
  let off = 0;
  for (let yy = 1900; yy < y; yy++) {
    off += yearDays(yy);
  }
  const lm = leapMonthOf(y);
  for (let mm = 1; mm < m; mm++) {
    off += monthLength(y, mm);
    if (lm && mm === lm) {
      off += leapMonthLength(y);
    }
  }
  if (isLeap) {
    off += monthLength(y, m);
  }
  return new Date(BASE_UTC_MS + (off + day - 1) * MS_PER_DAY);
}

export function lunarToSolarIso(y, m, day, isLeap = false) {
  return dateToIso(lunarToSolar(y, m, day, isLeap));
}

/**
 * Aturan 0.1 PLAN.md:
 * Malam Imlek (Cu Sek) = (tanggal Imlek tahun berikutnya) - 1 hari.
 * Contoh: imlekYear=2027 -> 2027-02-05 (bulan 12 tanggal 29).
 */
export function getCuSekDateForImlekYear(imlekYear) {
  const imlekIso = lunarToSolarIso(imlekYear, 1, 1, false);
  return addDaysIso(imlekIso, -1);
}

/**
 * Info ringkas harian untuk UI (HANYA fakta kalender — TIDAK ADA data 宜忌/jam baik karangan).
 */
export function getDayCalendarInfo(iso) {
  const { y, m, d } = parseSolarInput(iso);
  const lunar = solarToLunar(iso);
  const yearIdx = (((lunar.year - 4) % 60) + 60) % 60;
  const yearStemIdx = yearIdx % 10;
  const yearBranchIdx = yearIdx % 12;

  const hokkienMonth = (lunar.isLeapMonth ? 'Kabisat ' : '') + (BULAN_HOKKIEN[lunar.month] || `Bln ${lunar.month}`);
  const hokkienDay = HARI_HOKKIEN[lunar.day] || `Tgl ${lunar.day}`;
  const zhMonth = (lunar.isLeapMonth ? '闰' : '') + (BULAN_MANDARIN[lunar.month] || `${lunar.month}月`);
  const zhDay = HARI_MANDARIN[lunar.day] || `${lunar.day}日`;

  return {
    iso,
    y,
    m,
    d,
    weekday: weekdayOfIso(iso),
    lunarYear: lunar.year,
    lunarMonth: lunar.month,
    lunarDay: lunar.day,
    isLeapMonth: lunar.isLeapMonth,
    outOfSupportedRange: lunar.outOfSupportedRange || !isWithinSupportedRange(y),
    supportedRangeWarning: getSupportedRangeWarning(y),
    yearShio: SHIO_ID[yearBranchIdx],
    yearShioEmoji: SHIO_EMOJI[yearBranchIdx],
    yearElement: ELEMEN_ID[yearStemIdx],
    isCeIt: lunar.day === 1,
    isCapGo: lunar.day === 15,
    hokkienMonth,
    hokkienDay,
    hokkienFull: `${hokkienMonth} ${hokkienDay}`,
    zhMonth,
    zhDay,
    fullLunarId: `${lunar.isLeapMonth ? 'Bulan Kabisat ' : 'Bulan '}${lunar.month} Tanggal ${lunar.day}`,
    shortLunarId: `${lunar.isLeapMonth ? 'Kabisat ' : ''}Bln ${lunar.month} Tgl ${lunar.day}`,
  };
}
