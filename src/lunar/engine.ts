export type CalendarType = 'lunar' | 'gregorian';
export type RecurrenceType = 'once' | 'monthly' | 'yearly';
export type LeapMonthPolicy = 'normal_only' | 'leap_only' | 'both';

export interface LunarDayInfo {
  iso: string;
  lunarYear: number;
  lunarMonth: number;
  lunarDay: number;
  isLeap: boolean;
  yearGanZhi: string;
  yearShio: string;
  yearElement: string;
  dayGanZhi: string;
  dayShio: string;
  dayElement: string;
  ciongShio: string;
  ciongArah: string;
  isCeIt: boolean;
  isCapGo: boolean;
  hokkienMonth: string;
  fullLunarId: string;
  festivals: Array<{ name: string; type: 'festival' | 'sejit'; desc: string }>;
}

export interface ReminderDefinition {
  id: string;
  userId: string;
  title: string;
  category: string;
  calendarType: CalendarType;
  recurrence: RecurrenceType;
  lunarMonth?: number;
  lunarDay?: number;
  leapMonthPolicy?: LeapMonthPolicy;
  gregorianDate?: string; // YYYY-MM-DD
  leadDays: number;
  slots: string[]; // e.g. ['07:00', '13:00', '17:00']
  recipientPhones: string[];
  note?: string;
  active: boolean;
}

export interface MatchedReminder {
  reminder: ReminderDefinition;
  occurrenceDate: string;
  eventDate: string;
  badge: string;
  isLeadDay: boolean;
}

const STEMS = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const SHIO_ID = ['Tikus', 'Kerbau', 'Macan', 'Kelinci', 'Naga', 'Ular', 'Kuda', 'Kambing', 'Monyet', 'Ayam', 'Anjing', 'Babi'];
const ELEMEN_ID = ['Kayu', 'Kayu', 'Api', 'Api', 'Tanah', 'Tanah', 'Logam', 'Logam', 'Air', 'Air'];
const ARAH_CIONG = ['Utara', 'Timur Laut', 'Timur Laut', 'Timur', 'Tenggara', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat Daya', 'Barat', 'Barat Laut', 'Barat Laut'];
const BULAN_HOKKIEN = ['', 'Cia Gwee', 'Ji Gwee', 'Sa Gwee', 'Si Gwee', 'Go Gwee', 'Lak Gwee', 'Cit Gwee', 'Puek Gwee', 'Kauw Gwee', 'Cap Gwee', 'Cap It Gwee', 'Cap Ji Gwee'];

const LUNAR_FESTIVALS: Record<string, { name: string; type: 'festival' | 'sejit'; desc: string }> = {
  '1-1': { name: 'Tahun Baru Imlek (Sin Cia)', type: 'festival', desc: 'Hari pertama tahun baru Imlek' },
  '1-9': { name: 'Sembahyang Tuhan Allah (Pai Ti Kong)', type: 'sejit', desc: 'Hari kebesaran Giok Hong Siang Te' },
  '1-15': { name: 'Cap Go Meh', type: 'festival', desc: 'Purnama pertama tahun baru Imlek' },
  '2-2': { name: 'Sejit Hok Tek Ceng Sin', type: 'sejit', desc: 'Hari kebesaran Dewa Bumi / Pek Kong' },
  '2-19': { name: 'Sejit Kwan Im Po Sat (Lahir)', type: 'sejit', desc: 'Hari kelahiran Dewi Welas Asih' },
  '3-23': { name: 'Sejit Mak Co', type: 'sejit', desc: 'Hari kebesaran Dewi Samudra' },
  '5-5': { name: 'Festival Peh Cun (Bakcang)', type: 'festival', desc: 'Festival Perahu Naga' },
  '6-19': { name: 'Sejit Kwan Im Po Sat (Penerangan)', type: 'sejit', desc: 'Peringatan pencerahan Kwan Im' },
  '6-24': { name: 'Sejit Kwan Kong', type: 'sejit', desc: 'Hari kebesaran Dewa Keadilan' },
  '7-15': { name: 'Sembahyang Cioko / Ulambana', type: 'festival', desc: 'Penghormatan leluhur & berbagi' },
  '8-15': { name: 'Festival Tiong Ciu (Kue Bulan)', type: 'festival', desc: 'Mid-Autumn Festival' },
  '9-9': { name: 'Festival Tiong Yang', type: 'festival', desc: 'Penghormatan kepada orang tua' },
  '9-19': { name: 'Sejit Kwan Im Po Sat (Nirwana)', type: 'sejit', desc: 'Peringatan Kwan Im Po Sat' },
  '12-24': { name: 'Mengantar Dewa Dapur (Sang Ang)', type: 'sejit', desc: 'Sembahyang Co Kun Kong' },
  '12-30': { name: 'Malam Tahun Baru Imlek (Sa Cap Meh)', type: 'festival', desc: 'Makan malam keluarga menjelang Imlek' },
};

const SOLAR_FESTIVALS: Record<string, { name: string; type: 'festival' | 'sejit'; desc: string }> = {
  '4-5': { name: 'Sembahyang Ceng Beng (Qingming)', type: 'festival', desc: 'Ziarah makam leluhur' },
  '12-22': { name: 'Sembahyang Tang Cek (Onde / Dongzhi)', type: 'festival', desc: 'Hari makan onde musim dingin' },
};

const fmtEnLunar = new Intl.DateTimeFormat('en-u-ca-chinese', {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  timeZone: 'Asia/Shanghai',
});

const fmtZhLunar = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'Asia/Shanghai',
});

export function parseIsoDate(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

export function addDaysIso(iso: string, delta: number): string {
  const { y, m, d } = parseIsoDate(iso);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function getJulianDayNumber(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const y2 = y + 4800 - a;
  const m2 = m + 12 * a - 3;
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4) - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
}

export function getLunarDayInfo(iso: string): LunarDayInfo {
  const { y, m, d } = parseIsoDate(iso);
  const dt = new Date(`${iso}T12:00:00+08:00`);
  const enParts = fmtEnLunar.formatToParts(dt);
  const zhParts = fmtZhLunar.formatToParts(dt);

  const rawMonth = enParts.find((p) => p.type === 'month')?.value ?? '1';
  const isLeap = rawMonth.includes('bis');
  const lunarMonth = Number.parseInt(rawMonth, 10);
  const lunarDay = Number.parseInt(enParts.find((p) => p.type === 'day')?.value ?? '1', 10);
  const lunarYear = Number.parseInt(enParts.find((p) => p.type === 'relatedYear')?.value ?? String(y), 10);
  const yearGanZhi = zhParts.find((p) => p.type === 'yearName')?.value ?? '';

  const yearIdx = (((lunarYear - 4) % 60) + 60) % 60;
  const yearStemIdx = yearIdx % 10;
  const yearBranchIdx = yearIdx % 12;

  const jdn = getJulianDayNumber(y, m, d);
  const dayIdx = (((jdn + 49) % 60) + 60) % 60;
  const dayStemIdx = dayIdx % 10;
  const dayBranchIdx = dayIdx % 12;
  const ciongBranchIdx = (dayBranchIdx + 6) % 12;

  const festivals: Array<{ name: string; type: 'festival' | 'sejit'; desc: string }> = [];
  const lunarKey = `${lunarMonth}-${lunarDay}`;
  if (!isLeap && LUNAR_FESTIVALS[lunarKey]) {
    festivals.push(LUNAR_FESTIVALS[lunarKey]);
  }
  const solarKey = `${m}-${d}`;
  if (SOLAR_FESTIVALS[solarKey]) {
    festivals.push(SOLAR_FESTIVALS[solarKey]);
  }

  const hokkienMonth = `${isLeap ? 'Kabisat ' : ''}${BULAN_HOKKIEN[lunarMonth] ?? `Bulan ${lunarMonth}`}`;

  return {
    iso,
    lunarYear,
    lunarMonth,
    lunarDay,
    isLeap,
    yearGanZhi: yearGanZhi || STEMS[yearStemIdx] + BRANCHES[yearBranchIdx],
    yearShio: SHIO_ID[yearBranchIdx],
    yearElement: ELEMEN_ID[yearStemIdx],
    dayGanZhi: STEMS[dayStemIdx] + BRANCHES[dayBranchIdx],
    dayShio: SHIO_ID[dayBranchIdx],
    dayElement: ELEMEN_ID[dayStemIdx],
    ciongShio: SHIO_ID[ciongBranchIdx],
    ciongArah: ARAH_CIONG[ciongBranchIdx],
    isCeIt: lunarDay === 1,
    isCapGo: lunarDay === 15,
    hokkienMonth,
    fullLunarId: `${isLeap ? 'Bulan Kabisat ' : 'Bulan '}${lunarMonth} Tgl ${lunarDay} (${hokkienMonth})`,
    festivals,
  };
}

export function matchesExactDate(reminder: ReminderDefinition, iso: string): boolean {
  if (!reminder.active) return false;
  const info = getLunarDayInfo(iso);

  if (reminder.calendarType === 'lunar') {
    const policy = reminder.leapMonthPolicy ?? 'normal_only';
    if (info.isLeap && policy === 'normal_only') return false;
    if (!info.isLeap && policy === 'leap_only') return false;

    if (reminder.recurrence === 'monthly') {
      return info.lunarDay === reminder.lunarDay;
    }
    return info.lunarMonth === reminder.lunarMonth && info.lunarDay === reminder.lunarDay;
  }

  if (!reminder.gregorianDate) return false;
  const target = parseIsoDate(reminder.gregorianDate);
  const current = parseIsoDate(iso);
  if (reminder.recurrence === 'once') return iso === reminder.gregorianDate;
  if (reminder.recurrence === 'yearly') return current.m === target.m && current.d === target.d;
  return current.d === target.d;
}

export function resolveRemindersForDate(
  reminders: ReminderDefinition[],
  occurrenceDate: string,
): MatchedReminder[] {
  const results: MatchedReminder[] = [];
  for (const reminder of reminders) {
    if (!reminder.active) continue;
    if (matchesExactDate(reminder, occurrenceDate)) {
      results.push({
        reminder,
        occurrenceDate,
        eventDate: occurrenceDate,
        badge: 'Hari-H',
        isLeadDay: false,
      });
    } else if (reminder.leadDays > 0) {
      const targetEventDate = addDaysIso(occurrenceDate, reminder.leadDays);
      if (matchesExactDate(reminder, targetEventDate)) {
        results.push({
          reminder,
          occurrenceDate,
          eventDate: targetEventDate,
          badge: `H-${reminder.leadDays} Persiapan`,
          isLeadDay: true,
        });
      }
    }
  }
  return results;
}
