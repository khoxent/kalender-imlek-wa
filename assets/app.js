/**
 * assets/app.js — UI Vanilla JS (PLAN.md Fase 0)
 * Memakai mesin kalender terverifikasi (assets/lunar.js) & aturan acara (assets/events.js).
 * Tidak ada tanggal lunar hardcode. Tidak ada data 宜忌/jam baik karangan.
 */

import {
  BULAN_ID,
  DEFAULT_USER_SEND_TZ,
  HARI_ID,
  LUNAR_DAY_BOUNDARY_TZ,
  addDaysIso,
  formatGregorianId,
  formatIsoDate,
  getCuSekDateForImlekYear,
  getDayCalendarInfo,
  getLunarBoundaryTodayIso,
  getSupportedRangeWarning,
  getUserSendTodayIso,
  lastDayOfLunarMonth,
  lunarToSolarIso,
  parseSolarInput,
} from './lunar.js';

import {
  buildMergedAgendaTitle,
  createReminderDispatcher,
  getEventsOnCalendarDate,
  getMergedSlotsForEvents,
  getQingmingDateIso,
  getRemindersScheduledToSendOn,
} from './events.js';

import {
  FAMILY_EVENT_TYPES,
  MOURNING_CONVENTIONS,
  RECIPIENT_SCOPES,
  buildFamilyWhatsAppPayload,
  computeAges,
  convertBidirectionalDate,
  formatFamilyReminderMessage,
  formatLunarPhraseId,
  getBirthdayReminderSchedule,
  resolveLunarFamilyDateInYear,
  resolveNextFamilyOccurrence,
} from './family.js';

import {
  formatAgendaRowsAsTsv,
  generateAnnualAgendaRows,
} from './schedule-generator.js';

// Pemisahan zona waktu wajib (PLAN.md Fase 1):
const LUNAR_TODAY_ISO = getLunarBoundaryTodayIso(); // UTC+8 (Asia/Hong_Kong, cocok Tong Shu)
const TODAY_ISO = getUserSendTodayIso(DEFAULT_USER_SEND_TZ); // WIB (Asia/Jakarta, jam kirim user)
const dispatcher = createReminderDispatcher();

// Semua tanggal contoh DIHITUNG dari mesin kalender (tidak ada tanggal Masehi hardcode).
const PRESETS = (() => {
  let imlekYear = parseSolarInput(LUNAR_TODAY_ISO).y;
  if (lunarToSolarIso(imlekYear, 1, 1) < LUNAR_TODAY_ISO) imlekYear += 1;
  const imlek = lunarToSolarIso(imlekYear, 1, 1);
  return {
    imlekYear,
    imlek,
    cuSek: getCuSekDateForImlekYear(imlekYear),
    tiKongSend: addDaysIso(lunarToSolarIso(imlekYear, 1, 9), -1),
    cengBeng: getQingmingDateIso(imlekYear),
  };
})();

const ui = {
  fontScale: 'font-normal',
  lunarStyle: 'id', // 'id' | 'hokkien' | 'hanzi'
  mode: 'lengkap',  // 'lengkap' | 'usaha' | 'budaya'
  convMode: 'solar', // 'solar' | 'lunar'
  familyPreviewSlot: {}, // memberId -> daysBefore (30 | 7 | 3 | 1 | 0)
  viewYear: parseSolarInput(LUNAR_TODAY_ISO).y,
  viewMonth: parseSolarInput(LUNAR_TODAY_ISO).m,
  selectedIso: LUNAR_TODAY_ISO,
  simDateIso: PRESETS.imlek,
  chatBubbles: [],
};

function getModeOptions() {
  return {
    modeBudaya: ui.mode === 'budaya',
    modeUsaha: ui.mode === 'usaha',
  };
}

// =========================================================================
// HEADER
// =========================================================================
function renderHeader() {
  const today = getDayCalendarInfo(LUNAR_TODAY_ISO);
  document.getElementById('header-today').textContent =
    `Hari ini: ${formatGregorianId(LUNAR_TODAY_ISO)} • Imlek ${today.fullLunarId} (${today.hokkienFull}) • Batas Imlek UTC+8 (${LUNAR_DAY_BOUNDARY_TZ}) | Kirim WA ${DEFAULT_USER_SEND_TZ}`;

  // Cari jadwal sembahyang terdekat
  let cursor = TODAY_ISO;
  let nearest = null;
  for (let i = 0; i <= 45; i++) {
    const evs = getEventsOnCalendarDate(cursor, getModeOptions());
    if (evs.length > 0) {
      nearest = { days: i, title: buildMergedAgendaTitle(evs), iso: cursor };
      break;
    }
    cursor = addDaysIso(cursor, 1);
  }
  const el = document.getElementById('header-next');
  if (nearest) {
    const p = parseSolarInput(nearest.iso);
    el.textContent = nearest.days === 0
      ? `🏮 Hari ini: ${nearest.title}`
      : `⏳ ${nearest.days} hari lagi: ${nearest.title} (${p.d} ${BULAN_ID[p.m - 1]})`;
  } else {
    el.textContent = 'Tidak ada jadwal terdekat';
  }
}

// =========================================================================
// TAB 1: TEAR-OFF SHEET + MONTHLY CALENDAR
// =========================================================================
function renderTearOff() {
  const info = getDayCalendarInfo(ui.selectedIso);
  const eventsToday = getEventsOnCalendarDate(ui.selectedIso, getModeOptions());
  const remindersSentToday = getRemindersScheduledToSendOn(ui.selectedIso, getModeOptions());
  const card = document.getElementById('tearoff-card');

  const rangeWarn = info.outOfSupportedRange
    ? `<div class="p-3 rounded-xl pill-gold text-xs font-semibold">⚠️ Catatan: Dukungan resmi kalender adalah 2026–2035. Tanggal di luar rentang ini harap dicek ulang ke Tong Shu.</div>`
    : '';

  const eventCards = eventsToday.length > 0
    ? eventsToday.map((ev) => `
      <div class="p-3.5 rounded-xl pill-gold space-y-1">
        <div class="text-sm font-bold flex flex-wrap items-center gap-1.5">
          <span>🏮 ${ev.name}</span>
          ${ev.needsVerification ? `<span class="px-1.5 py-0.5 rounded pill-red text-[11px]">NEEDS_VERIFICATION</span>` : ''}
        </div>
        <div class="text-xs sm:text-sm" style="color: var(--ink);">${ev.perlengkapan}</div>
        <div class="text-xs text-muted">
          ⏰ Jadwal kirim WA: <strong>${ev.sendOffsetDays === -1 ? `H-1 (${formatGregorianId(ev.sendDateIso)}) jam ${ev.slots.join(', ')} WIB` : `Jam ${ev.slots.join(' · ')} WIB`}</strong>
        </div>
      </div>
    `).join('')
    : `<div class="p-3 rounded-xl surface-soft text-xs sm:text-sm text-muted">Tidak ada hari raya / sembahyang rutin pada tanggal ini.</div>`;

  // Pesan malam H-1 seperti Ti Kong (13 Feb kirim untuk acara 14 Feb)
  const hMinus1Events = remindersSentToday.filter((ev) => ev.sendOffsetDays === -1);
  const hMinus1Html = hMinus1Events.length > 0
    ? hMinus1Events.map((ev) => `
      <div class="p-3.5 rounded-xl pill-red space-y-1">
        <div class="text-sm font-bold">🌙 Pengingat Malam Ini: ${ev.name}</div>
        <div class="text-xs sm:text-sm" style="color: var(--ink);">Acara tengah malam (tanggal ${ev.eventDateIso}). Pesan WA dikirim malam ini jam <strong>${ev.slots.join(', ')} WIB</strong>.</div>
      </div>
    `).join('')
    : '';

  card.innerHTML = `
    <div class="tearoff-top px-5 py-4 text-center space-y-1">
      <div class="flex items-center justify-between text-xs opacity-90">
        <span>${BULAN_ID[info.m - 1]} ${info.y}</span>
        <span>Tahun ${info.yearShioEmoji} ${info.yearShio} ${info.yearElement}</span>
      </div>
      <div class="text-5xl font-extrabold leading-none pt-1">${info.d}</div>
      <div class="text-base font-bold">${HARI_ID[info.weekday]}</div>
      <div class="pt-2 mt-2 border-t border-white/25">
        <div class="text-base font-bold">Imlek: ${info.fullLunarId}</div>
        <div class="text-xs opacity-95 mt-0.5">${info.hokkienFull} • ${info.zhMonth}${info.zhDay}</div>
      </div>
    </div>

    <div class="p-4 sm:p-5 space-y-3.5">
      ${rangeWarn}
      ${hMinus1Html}
      ${eventCards}

      <!-- Larangan Keras #4: JANGAN PERNAH mengarang 宜忌 / jam baik / hari baik -->
      <div class="p-3.5 rounded-xl surface-soft space-y-1 text-xs sm:text-sm">
        <div class="font-bold">📖 Jam Baik &amp; Hari Baik (Tong Shu)</div>
        <div class="text-muted">Belum diisi — data 宜忌 &amp; jam baik tidak dikarang sistem, hanya diisi manual dari buku Tong Shu 2027 resmi.</div>
      </div>

      <button id="btn-test-selected-wa" type="button" class="btn-tap w-full py-2.5 px-4 rounded-xl btn-red text-sm font-bold cursor-pointer">
        📬 Cek Pesan WA Tanggal Ini
      </button>
    </div>
  `;

  document.getElementById('btn-test-selected-wa').addEventListener('click', () => {
    ui.simDateIso = ui.selectedIso;
    ui.chatBubbles = [];
    switchTab('today-wa');
  });
}

function renderCalendar() {
  document.getElementById('cal-title').textContent = `${BULAN_ID[ui.viewMonth - 1]} ${ui.viewYear}`;
  const rangeWarn = getSupportedRangeWarning(ui.viewYear);
  const warnEl = document.getElementById('cal-range-warning');
  if (warnEl) {
    warnEl.textContent = rangeWarn ? `⚠️ ${rangeWarn}` : '';
    warnEl.classList.toggle('hidden', !rangeWarn);
  }
  const daysInMonth = new Date(Date.UTC(ui.viewYear, ui.viewMonth, 0)).getUTCDate();
  const firstInfo = getDayCalendarInfo(formatIsoDate(ui.viewYear, ui.viewMonth, 1));
  const lastInfo = getDayCalendarInfo(formatIsoDate(ui.viewYear, ui.viewMonth, daysInMonth));
  document.getElementById('cal-sub').textContent =
    `Imlek Bln ${firstInfo.lunarMonth} – Bln ${lastInfo.lunarMonth} • Tahun ${firstInfo.yearShio}`;

  const grid = document.getElementById('cal-grid');
  grid.innerHTML = '';

  const firstWd = new Date(Date.UTC(ui.viewYear, ui.viewMonth - 1, 1)).getUTCDay();
  for (let i = 0; i < firstWd; i++) {
    const empty = document.createElement('div');
    empty.className = 'min-h-[78px] opacity-20';
    grid.appendChild(empty);
  }

  const highlights = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const iso = formatIsoDate(ui.viewYear, ui.viewMonth, d);
    const info = getDayCalendarInfo(iso);
    const events = getEventsOnCalendarDate(iso, getModeOptions());
    const isToday = iso === TODAY_ISO;
    const isSel = iso === ui.selectedIso;

    if (events.length > 0) {
      highlights.push({ iso, title: buildMergedAgendaTitle(events), events });
    }

    const blnTag = info.isLeapMonth ? `Bln ${info.lunarMonth}*` : `Bln ${info.lunarMonth}`;
    let topLunar = '';
    let bottomLunar = '';
    if (ui.lunarStyle === 'hokkien') {
      topLunar = info.hokkienDay;
      bottomLunar = info.isCeIt ? info.hokkienMonth : blnTag;
    } else if (ui.lunarStyle === 'hanzi') {
      topLunar = info.isCeIt ? info.zhMonth : info.zhDay;
      bottomLunar = info.isCeIt ? '初一' : info.zhMonth;
    } else {
      topLunar = info.isCeIt ? 'Ce It' : info.isCapGo ? 'Cap Go' : `Tgl ${info.lunarDay}`;
      bottomLunar = blnTag;
    }

    const nonRoutine = events.find((e) => e.id !== 'ce_it' && e.id !== 'cap_go');
    let pillCls = 'font-semibold';
    if (info.isCeIt) pillCls = 'pill-red px-1.5 py-0.5 rounded font-bold';
    else if (info.isCapGo) pillCls = 'pill-gold px-1.5 py-0.5 rounded font-bold';

    const subHtml = nonRoutine
      ? `<div class="text-[11px] font-bold truncate mt-0.5" style="color: var(--red);">${nonRoutine.shortName}</div>`
      : `<div class="text-[11px] text-muted truncate mt-0.5">${bottomLunar}</div>`;

    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = `cal-cell text-left p-1.5 sm:p-2 rounded-xl flex flex-col justify-between cursor-pointer ${isToday ? 'is-today' : ''} ${isSel ? 'is-selected' : ''}`;
    cell.innerHTML = `
      <div class="flex items-start justify-between w-full gap-1">
        <span class="text-sm sm:text-base font-bold leading-none" style="${info.weekday === 0 ? 'color: var(--red);' : ''}">${d}</span>
        ${events.length > 0 ? `<span class="w-2 h-2 rounded-full shrink-0" style="background: var(--jade);" title="Ada jadwal WA"></span>` : ''}
      </div>
      <div class="w-full overflow-hidden mt-1">
        <div class="text-xs leading-tight inline-block max-w-full truncate ${pillCls}">${topLunar}</div>
        ${subHtml}
      </div>
    `;
    cell.addEventListener('click', () => {
      ui.selectedIso = iso;
      renderCalendar();
      renderTearOff();
    });
    grid.appendChild(cell);
  }

  const hlBox = document.getElementById('month-events');
  hlBox.innerHTML = highlights.length === 0
    ? `<div class="text-muted">Tidak ada agenda di bulan ini untuk mode terpilih.</div>`
    : highlights.map((h) => {
      const p = parseSolarInput(h.iso);
      return `
        <button type="button" data-hl="${h.iso}" class="btn-hl text-left p-2.5 rounded-xl surface-soft hover:border-red-600 cursor-pointer flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="font-bold truncate">${h.title}</div>
            <div class="text-xs text-muted">${p.d} ${BULAN_ID[p.m - 1]} ${p.y}</div>
          </div>
          <span class="text-xs font-semibold shrink-0" style="color: var(--red);">Lihat ›</span>
        </button>
      `;
    }).join('');

  hlBox.querySelectorAll('.btn-hl').forEach((b) => {
    b.addEventListener('click', () => {
      ui.selectedIso = b.dataset.hl;
      renderCalendar();
      renderTearOff();
    });
  });
}

// =========================================================================
// TAB 2: PESAN HARI INI & SIMULASI WA (FOUNDER VIEW)
// =========================================================================
function renderSimulator() {
  document.getElementById('sim-date').value = ui.simDateIso;
  const info = getDayCalendarInfo(ui.simDateIso);
  const scheduled = getRemindersScheduledToSendOn(ui.simDateIso, getModeOptions());
  const slots = getMergedSlotsForEvents(scheduled);
  const st = dispatcher.getStatus('ibu', ui.simDateIso);

  const schedBox = document.getElementById('sim-schedule-info');
  if (scheduled.length === 0) {
    schedBox.innerHTML = `
      <div class="font-bold">${formatGregorianId(ui.simDateIso)}</div>
      <div class="text-muted">Imlek ${info.fullLunarId} • Tidak ada pesan WA yang dijadwalkan dikirim pada tanggal ini.</div>
    `;
  } else {
    const title = buildMergedAgendaTitle(scheduled);
    schedBox.innerHTML = `
      <div class="font-bold">${formatGregorianId(ui.simDateIso)} • Imlek ${info.shortLunarId}</div>
      <div>Agenda kirim (${scheduled.length} digabung jadi 1 pesan): <strong>${title}</strong></div>
      <div class="text-xs text-muted">Jam kirim: <strong>${slots.join(', ')} WIB</strong> • Status: <strong>${st.done ? 'Sudah Selesai ✅' : st.stop ? 'Di-stop Hari Ini 🔕' : 'Aktif'}</strong></div>
    `;
  }

  // Slot trigger buttons (only show valid slots + extra check button)
  const slotContainer = document.getElementById('sim-slot-buttons');
  const displaySlots = slots.length > 0 ? slots : ['07:00', '13:00', '17:00'];
  slotContainer.innerHTML = displaySlots.map((s) => `
    <button type="button" data-run-slot="${s}" class="btn-run-slot btn-tap flex-1 min-w-[92px] px-3 py-2 rounded-xl btn-red text-xs sm:text-sm font-bold cursor-pointer">
      ▶ ${s} WIB
    </button>
  `).join('');

  slotContainer.querySelectorAll('.btn-run-slot').forEach((btn) => {
    btn.addEventListener('click', () => {
      const slotTime = btn.dataset.runSlot;
      const res = dispatcher.runSlot({
        userId: 'ibu',
        sendDateIso: ui.simDateIso,
        slotTime,
        options: getModeOptions(),
      });
      if (res.sent) {
        ui.chatBubbles.push({ dir: 'in', time: slotTime, message: res.message, disabled: false });
      } else {
        const reasonMap = {
          ALREADY_DONE: `⏰ Jam ${slotTime} WIB dilewati — Ibu sudah tekan "Sudah sembahyang".`,
          STOPPED_TODAY: `⏰ Jam ${slotTime} WIB dilewati — Ibu sudah tekan "Stop hari ini".`,
          DUPLICATE_IDEMPOTENT: `⏰ Jam ${slotTime} WIB dilewati — pesan sudah pernah dikirim (anti-dobel).`,
          MAX_3_PER_DAY: `⏰ Jam ${slotTime} WIB dilewati — sudah mencapai batas 3 pesan hari ini.`,
          NO_AGENDA_FOR_SLOT: `⏰ Jam ${slotTime} WIB — tidak ada agenda yang dijadwalkan di jam ini.`,
        };
        ui.chatBubbles.push({ dir: 'sys', text: reasonMap[res.reason] || res.reason });
      }
      renderSimulator();
    });
  });

  // Render WA Chat Bubbles
  const chatEl = document.getElementById('wa-chat');
  if (ui.chatBubbles.length === 0) {
    chatEl.innerHTML = `
      <div class="text-center py-8 text-sm text-muted">
        Tekan tombol jam (misalnya <strong>▶ ${displaySlots[0]} WIB</strong>) di kiri untuk melihat pesan WhatsApp yang terkirim.
      </div>
    `;
  } else {
    chatEl.innerHTML = ui.chatBubbles.map((b, idx) => {
      if (b.dir === 'sys') {
        return `<div class="text-center"><span class="inline-block px-3 py-1.5 rounded-full surface-card text-xs text-muted">${b.text}</span></div>`;
      }
      if (b.dir === 'out') {
        return `
          <div class="flex justify-end">
            <div class="pill-jade rounded-2xl rounded-tr-none px-4 py-2.5 max-w-[85%] text-sm font-semibold">
              ${b.text}
              <div class="text-[11px] opacity-75 text-right mt-0.5">${b.time} ✓✓</div>
            </div>
          </div>
        `;
      }
      const btns = b.message.buttons
        ? `<div class="pt-2.5 mt-2.5 border-t space-y-1.5" style="border-color: var(--border);">
            ${b.message.buttons.map((btn) => `
              <button type="button" data-bidx="${idx}" data-payload="${btn.payload}" data-label="${btn.label}"
                ${b.disabled ? 'disabled' : ''}
                class="btn-wa-reply btn-tap w-full py-2 px-3 rounded-xl surface-soft text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-40">
                ${btn.label}
              </button>
            `).join('')}
          </div>`
        : '';
      return `
        <div class="flex justify-start">
          <div class="surface-card rounded-2xl rounded-tl-none px-4 py-3 max-w-[92%] text-sm shadow-sm">
            <div class="whitespace-pre-line leading-relaxed">${b.message.text}</div>
            ${btns}
            <div class="text-[11px] text-muted text-right mt-1">${b.time} WIB</div>
          </div>
        </div>
      `;
    }).join('');

    chatEl.querySelectorAll('.btn-wa-reply').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.bidx);
        const payload = btn.dataset.payload;
        const label = btn.dataset.label;
        const action = payload.split(':')[0];
        if (ui.chatBubbles[idx]) ui.chatBubbles[idx].disabled = true;

        const now = new Date().toTimeString().slice(0, 5);
        ui.chatBubbles.push({ dir: 'out', time: now, text: label });
        const reply = dispatcher.handleAction('ibu', ui.simDateIso, action);
        ui.chatBubbles.push({ dir: 'in', time: now, message: { text: reply.message, buttons: null } });
        renderSimulator();
      });
    });
    chatEl.scrollTop = chatEl.scrollHeight;
  }

  // Render Founder Sent Log (Definition of Done #5: see what was sent without reading code)
  const logBox = document.getElementById('founder-sent-log');
  const entries = dispatcher.getLogForDate(ui.simDateIso);
  if (entries.length === 0) {
    logBox.innerHTML = `<div class="p-3 rounded-xl surface-soft text-muted">Belum ada pesan yang dikirim untuk tanggal ${ui.simDateIso}.</div>`;
  } else {
    logBox.innerHTML = entries.map((e) => `
      <div class="p-3 rounded-xl surface-soft flex items-center justify-between gap-2">
        <div>
          <div class="font-bold">${e.title}</div>
          <div class="text-xs text-muted">${e.timestamp}</div>
        </div>
        <span class="px-2 py-0.5 rounded-md pill-jade text-xs font-bold">${e.status}</span>
      </div>
    `).join('');
  }
}

// =========================================================================
// TAB 3: DAFTAR HARI RAYA (Des 2026 – Jan 2028, DIHITUNG DARI ATURAN)
// =========================================================================
function renderAgendaList() {
  const listEl = document.getElementById('agenda-list');
  const rows = [];
  // Rentang: awal bulan ini s/d 1 hari sebelum Imlek tahun berikutnya + ~1 bulan (dihitung, bukan hardcode)
  const t = parseSolarInput(TODAY_ISO);
  let cursor = formatIsoDate(t.y, t.m, 1);
  const endIso = addDaysIso(lunarToSolarIso(PRESETS.imlekYear + 1, 1, 1), 15);
  while (cursor <= endIso) {
    const evs = getEventsOnCalendarDate(cursor, getModeOptions());
    if (evs.length > 0) {
      const info = getDayCalendarInfo(cursor);
      const isTiKong = evs.some((e) => e.id === 'ti_kong');
      const slots = getMergedSlotsForEvents(evs);
      rows.push({
        iso: cursor,
        info,
        title: buildMergedAgendaTitle(evs),
        jamKirim: isTiKong ? `22:30 WIB (kirim H-1: ${addDaysIso(cursor, -1)})` : `${slots.join(' · ')} WIB`,
        perlengkapan: Array.from(new Set(evs.map((e) => e.perlengkapan))).join(' '),
        needsVerification: evs.some((e) => e.needsVerification),
        sendDateIso: isTiKong ? addDaysIso(cursor, -1) : cursor,
      });
    }
    cursor = addDaysIso(cursor, 1);
  }

  listEl.innerHTML = rows.map((r) => `
    <div class="p-3.5 rounded-xl surface-soft flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs sm:text-sm">
      <div class="space-y-0.5">
        <div class="font-bold text-sm sm:text-base flex flex-wrap items-center gap-2">
          <span>${r.title}</span>
          ${r.needsVerification ? `<span class="px-1.5 py-0.5 rounded pill-red text-[11px]">NEEDS_VERIFICATION</span>` : ''}
        </div>
        <div class="font-semibold" style="color: var(--red);">
          ${formatGregorianId(r.iso)} • Imlek ${r.info.shortLunarId} (${r.info.hokkienFull})
        </div>
        <div class="text-muted">⏰ Kirim WA: <strong>${r.jamKirim}</strong></div>
        <div class="text-muted">🧺 ${r.perlengkapan}</div>
      </div>
      <button type="button" data-open-sim="${r.sendDateIso}" class="btn-open-sim btn-tap px-3.5 py-2 rounded-xl surface-card font-bold cursor-pointer shrink-0">
        Cek Pesan WA ›
      </button>
    </div>
  `).join('');

  listEl.querySelectorAll('.btn-open-sim').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.simDateIso = btn.dataset.openSim;
      ui.chatBubbles = [];
      switchTab('today-wa');
    });
  });
}

// =========================================================================
// TAB 4: KELUARGA & PENGINGAT SAYA (SEMUA TANGGAL DIHITUNG DARI MESIN)
// =========================================================================
const STORAGE_KEY_REMINDERS = 'kalender_imlek_wa_reminders_v1';

const LEAP_POLICY_LABELS = {
  normal_only: 'Bulan normal saja',
  both: 'Bulan normal & kabisat (2×)',
  leap_only: 'Bulan kabisat saja',
};

const REPEAT_LABELS = {
  yearly: 'Tahunan',
  monthly: 'Bulanan',
  once: 'Sekali saja',
};

function daysBetweenIso(fromIso, toIso) {
  const a = parseSolarInput(fromIso);
  const b = parseSolarInput(toIso);
  const msA = Date.UTC(a.y, a.m - 1, a.d);
  const msB = Date.UTC(b.y, b.m - 1, b.d);
  return Math.round((msB - msA) / 86400000);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getDefaultReminders() {
  return [
    {
      id: 'default_ce_it',
      key: 'default_ce_it',
      title: 'Sembahyang Ce It (Setiap Tanggal 1 Imlek)',
      calType: 'lunar',
      repeat: 'monthly',
      lunarMonth: 1,
      lunarDay: 1,
      leapPolicy: 'normal_only',
      leadDays: [0, 1],
      time: '07:00',
      recipients: ['Saya'],
      notes: 'Hio, buah, teh 3 cup, kue. Bersihkan altar dulu ya.',
      active: true,
    },
    {
      id: 'default_cap_go',
      key: 'default_cap_go',
      title: 'Sembahyang Cap Go (Setiap Tanggal 15 Imlek)',
      calType: 'lunar',
      repeat: 'monthly',
      lunarMonth: 1,
      lunarDay: 15,
      leapPolicy: 'normal_only',
      leadDays: [0, 1],
      time: '07:00',
      recipients: ['Saya'],
      notes: 'Hio, buah, teh 3 cup, kue.',
      active: true,
    },
  ];
}

function loadMyReminders() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_REMINDERS);
    if (!raw) return getDefaultReminders();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : getDefaultReminders();
  } catch {
    return getDefaultReminders();
  }
}

let myReminders = loadMyReminders();

function saveMyReminders() {
  try {
    localStorage.setItem(STORAGE_KEY_REMINDERS, JSON.stringify(myReminders));
  } catch {
    // Ignore storage quota errors in private mode
  }
}

function computeNextOccurrenceForReminder(rem, fromIso = TODAY_ISO) {
  const fromParts = parseSolarInput(fromIso);
  const fromInfo = getDayCalendarInfo(fromIso);

  if (rem.calType === 'solar_term' && rem.solarTerm === 'qingming') {
    let iso = getQingmingDateIso(fromParts.y);
    if (iso < fromIso) iso = getQingmingDateIso(fromParts.y + 1);
    return { iso, note: 'Solar term Ceng Beng (NEEDS_VERIFICATION)' };
  }

  if (rem.calType === 'solar') {
    if (!rem.solarDate) return null;
    const p = parseSolarInput(rem.solarDate);
    if (rem.repeat === 'once') {
      return { iso: rem.solarDate, note: '' };
    }
    if (rem.repeat === 'monthly') {
      let y = fromParts.y;
      let m = fromParts.m;
      for (let i = 0; i < 14; i++) {
        const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
        const d = Math.min(p.d, last);
        const iso = formatIsoDate(y, m, d);
        if (iso >= fromIso) {
          return { iso, note: d < p.d ? `bulan ini hanya ${last} hari` : '' };
        }
        m += 1;
        if (m > 12) { m = 1; y += 1; }
      }
    }
    // yearly solar
    for (let dy = 0; dy <= 2; dy++) {
      const y = fromParts.y + dy;
      const last = new Date(Date.UTC(y, p.m, 0)).getUTCDate();
      const d = Math.min(p.d, last);
      const iso = formatIsoDate(y, p.m, d);
      if (iso >= fromIso) {
        return { iso, note: d < p.d ? `digeser ke tgl ${d}` : '' };
      }
    }
    return null;
  }

  // calType === 'lunar'
  if (rem.repeat === 'monthly') {
    let cursor = fromIso;
    for (let i = 0; i <= 70; i++) {
      const info = getDayCalendarInfo(cursor);
      const maxD = lastDayOfLunarMonth(info.lunarYear, info.lunarMonth, info.isLeapMonth);
      const targetD = Math.min(rem.lunarDay, maxD);
      if (info.lunarDay === targetD) {
        const shifted = targetD < rem.lunarDay;
        return {
          iso: cursor,
          note: shifted ? `bulan ini hanya ${maxD} hari (digeser dari tgl ${rem.lunarDay} ke ${targetD})` : '',
        };
      }
      cursor = addDaysIso(cursor, 1);
    }
    return null;
  }

  // yearly or once lunar
  let skipReason = '';
  for (let y = fromInfo.lunarYear; y <= fromInfo.lunarYear + 4; y++) {
    const occs = resolveLunarFamilyDateInYear({
      lunarMonth: rem.lunarMonth,
      lunarDay: rem.lunarDay,
      targetLunarYear: y,
      isBornLeapMonth: Boolean(rem.isBornLeapMonth),
      leapPolicy: rem.leapPolicy || 'normal_only',
    });
    if (occs.length === 1 && occs[0].skipped) {
      if (!skipReason) skipReason = occs[0].reason;
      continue;
    }
    const upcoming = occs.find((o) => !o.skipped && o.solarIso >= fromIso);
    if (upcoming) {
      return { iso: upcoming.solarIso, note: upcoming.note || '', skipReason };
    }
  }
  return skipReason ? { skipped: true, reason: skipReason } : null;
}

// --- 4a. Alat Cek Tanggal Lahir Imlek & Shio (Konversi Dua Arah) ---
function renderBirthConverter() {
  const dateInput = document.getElementById('conv-birth-date');
  const nameInput = document.getElementById('conv-name');
  const out = document.getElementById('conv-result');
  if (!dateInput || !out) return;

  let converted;
  try {
    if (ui.convMode === 'lunar') {
      const ly = Number(document.getElementById('conv-lunar-year')?.value);
      const lm = Number(document.getElementById('conv-lunar-month')?.value);
      const ld = Number(document.getElementById('conv-lunar-day')?.value);
      const isLeap = Boolean(document.getElementById('conv-lunar-leap')?.checked);
      if (!ly || !lm || !ld) {
        out.innerHTML = `<div class="text-muted">Isi tahun, bulan, dan tanggal Imlek untuk melihat konversi Masehi, Shio, dan ultah berikutnya.</div>`;
        return;
      }
      converted = convertBidirectionalDate({
        inputMode: 'lunar',
        lunarYear: ly,
        lunarMonth: lm,
        lunarDay: ld,
        isLeapMonth: isLeap,
      });
    } else {
      const birthIso = dateInput.value;
      if (!birthIso) {
        out.innerHTML = `<div class="text-muted">Pilih tanggal lahir Masehi atau Imlek di atas untuk melihat konversi 2 arah, Shio, usia KTP/Tionghoa, dan jadwal ulang tahun Imlek berikutnya.</div>`;
        return;
      }
      converted = convertBidirectionalDate({ inputMode: 'solar', solarDate: birthIso });
    }
  } catch (err) {
    out.innerHTML = `<div class="font-semibold" style="color: var(--red);">⚠️ ${escapeHtml(err.message)}</div>`;
    return;
  }

  const birthInfo = converted.calendarInfo;
  const todayInfo = getDayCalendarInfo(LUNAR_TODAY_ISO);
  let nextOcc = null;
  for (let y = todayInfo.lunarYear; y <= todayInfo.lunarYear + 2; y++) {
    const occs = resolveLunarFamilyDateInYear({
      lunarMonth: converted.lunarMonth,
      lunarDay: converted.lunarDay,
      targetLunarYear: y,
      isBornLeapMonth: converted.isLeapMonth,
      leapPolicy: 'normal_only',
    });
    const found = occs.find((o) => !o.skipped && o.solarIso >= LUNAR_TODAY_ISO);
    if (found) { nextOcc = found; break; }
  }

  const personLabel = (nameInput.value || '').trim() || 'Anggota Keluarga';
  const countdown = nextOcc ? daysBetweenIso(LUNAR_TODAY_ISO, nextOcc.solarIso) : null;
  const countdownText = countdown === 0 ? 'Hari ini!' : countdown > 0 ? `${countdown} hari lagi` : '';
  const ages = nextOcc ? computeAges(converted.lunarYear, nextOcc.lunarYear) : null;
  const sched = nextOcc ? getBirthdayReminderSchedule(nextOcc.solarIso, { isUltahBesar: Boolean(ages?.ultahBesar) }) : [];

  out.innerHTML = `
    <div class="space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="font-bold text-sm sm:text-base">${escapeHtml(personLabel)}</div>
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="px-2.5 py-1 rounded-full pill-gold text-xs font-bold">
            ${birthInfo.yearShioEmoji} Shio ${birthInfo.yearShio} ${birthInfo.yearElement}
          </span>
          ${ages?.ultahBesar ? `<span class="px-2.5 py-1 rounded-full pill-red text-xs font-bold">🎂 ULTAH BESAR ${ages.usiaTionghoa} TH</span>` : ''}
        </div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm">
        <div class="p-2.5 rounded-lg surface-card">
          <div class="text-xs text-muted">Tanggal Lahir Masehi (KTP)</div>
          <div class="font-bold">${formatGregorianId(converted.solarIso)}</div>
        </div>
        <div class="p-2.5 rounded-lg surface-card">
          <div class="text-xs text-muted">Tanggal Lahir Imlek (Lunar)</div>
          <div class="font-bold" style="color: var(--red);">${birthInfo.fullLunarId}</div>
          <div class="text-xs text-muted">${birthInfo.hokkienFull} • ${birthInfo.zhMonth}${birthInfo.zhDay} (Thn Imlek ${converted.lunarYear})</div>
        </div>
      </div>
      ${nextOcc ? `
        <div class="p-3 rounded-lg surface-card border space-y-1.5" style="border-color: var(--border);">
          <div class="text-xs text-muted">🎉 Ulang Tahun Imlek Berikutnya (Diulang secara Lunar)</div>
          <div class="font-bold text-sm sm:text-base" style="color: var(--jade);">
            ${formatLunarPhraseId(converted.lunarMonth, converted.lunarDay, converted.isLeapMonth)} → ${formatGregorianId(nextOcc.solarIso)} <span class="text-xs font-semibold text-muted">(${countdownText})</span>
          </div>
          ${ages ? `<div class="text-xs font-semibold">Usia KTP: <strong>${ages.usiaKtp} tahun</strong> • Usia Tionghoa (虚岁): <strong>${ages.usiaTionghoa} tahun</strong>${ages.ultahBesar ? ' — <strong style="color: var(--red);">ULTAH BESAR (+ Pengingat H-30 jamuan/kue persik)</strong>' : ''}</div>` : ''}
          ${nextOcc.note ? `<div class="text-xs font-semibold" style="color: var(--gold);">⚠️ Catatan: ${escapeHtml(nextOcc.note)}</div>` : ''}
          <div class="text-xs text-muted">⏰ Jadwal bertingkat: ${sched.map((s) => `${s.label} (${s.sendDateIso})`).join(' · ')}</div>
        </div>
        <button id="btn-save-birth-family" type="button" class="btn-tap w-full py-2.5 px-4 rounded-xl btn-red font-bold text-xs sm:text-sm cursor-pointer">
          ➕ Simpan ke Daftar Tanggal Keluarga (${escapeHtml(personLabel)})
        </button>
      ` : ''}
    </div>
  `;

  const saveBtn = document.getElementById('btn-save-birth-family');
  if (saveBtn) {
    saveBtn.addEventListener('click', () => {
      familyMembers.unshift({
        id: `fam_${Date.now()}`,
        user_id: 'ibu',
        nama: personLabel,
        hubungan: 'Keluarga',
        jenis: 'ultah_lunar',
        bulan_lunar: converted.lunarMonth,
        hari_lunar: converted.lunarDay,
        lahir_kabisat: converted.isLeapMonth,
        bulan_masehi: converted.solarMonth,
        hari_masehi: converted.solarDay,
        tahun_lahir: converted.lunarYear,
        tahun_wafat: null,
        leap_policy: 'normal_only',
        usia_tionghoa: false, // default KTP
        penerima: 'semua',
        perkiraan: false,
        catatan_sesaji: `Lahir Masehi ${formatGregorianId(converted.solarIso)} • Shio ${birthInfo.yearShio} ${birthInfo.yearElement}. Siapkan mie panjang umur + telur merah.`,
        aktif: true,
      });
      saveFamilyMembers();
      renderFamilyMembers();
      const fb = document.getElementById('quick-add-feedback');
      if (fb) fb.textContent = `✓ "${personLabel}" berhasil disimpan ke Daftar Tanggal Keluarga.`;
    });
  }
}

// --- 4b. Tambah Cepat 1 Klik ---
const QUICK_ADD_PACKS = {
  kwan_im: [
    { key: 'qa_kwan_im_2_19', title: 'Sejit Kwan Im Po Sat (Kelahiran)', calType: 'lunar', repeat: 'yearly', lunarMonth: 2, lunarDay: 19, leapPolicy: 'normal_only', leadDays: [0, 1], time: '07:00', recipients: ['Saya'], notes: 'Buah segar, bunga, air teh, hidangan vegetarian.' },
    { key: 'qa_kwan_im_6_19', title: 'Sejit Kwan Im Po Sat (Penerangan)', calType: 'lunar', repeat: 'yearly', lunarMonth: 6, lunarDay: 19, leapPolicy: 'normal_only', leadDays: [0, 1], time: '07:00', recipients: ['Saya'], notes: 'Buah segar, bunga, air teh, hidangan vegetarian.' },
    { key: 'qa_kwan_im_9_19', title: 'Sejit Kwan Im Po Sat (Nirwana)', calType: 'lunar', repeat: 'yearly', lunarMonth: 9, lunarDay: 19, leapPolicy: 'normal_only', leadDays: [0, 1], time: '07:00', recipients: ['Saya'], notes: 'Buah segar, bunga, air teh, hidangan vegetarian.' },
  ],
  pek_kong: [
    { key: 'qa_pek_kong_2_2', title: 'Sejit Tua Pek Kong / Hok Tek Ceng Sin (Thau Ge)', calType: 'lunar', repeat: 'yearly', lunarMonth: 2, lunarDay: 2, leapPolicy: 'normal_only', leadDays: [0, 1], time: '07:00', recipients: ['Saya'], notes: 'Buah, kue, teh, hio, kim cua (termasuk tradisi usaha/toko).' },
    { key: 'qa_pek_kong_12_16', title: 'Tua Pek Kong / Boe Ge (Tutup Tahun Usaha)', calType: 'lunar', repeat: 'yearly', lunarMonth: 12, lunarDay: 16, leapPolicy: 'normal_only', leadDays: [0, 1], time: '07:00', recipients: ['Saya'], notes: 'Sembahyang syukur akhir tahun & makan bersama.' },
  ],
  ti_kong: [
    { key: 'qa_ti_kong_1_9', title: 'Sembahyang Ti Kong (Kirim H-1 Malam)', calType: 'lunar', repeat: 'yearly', lunarMonth: 1, lunarDay: 9, leapPolicy: 'normal_only', leadDays: [1], time: '22:30', recipients: ['Saya'], notes: 'Tebu, kue keranjang, hong kue, buah, hio besar. Altar menghadap keluar.' },
  ],
  ceng_beng: [
    { key: 'qa_ceng_beng', title: 'Ceng Beng (Ziarah Kubur)', calType: 'solar_term', solarTerm: 'qingming', repeat: 'yearly', leadDays: [0, 1, 7], time: '05:30', recipients: ['Saya'], notes: 'Kirim 05:30 & 07:00 WIB. Bunga, buah, kue, kim cua & gin cua, teh. Berangkat pagi.' },
  ],
};

function handleQuickAdd(packId) {
  const pack = QUICK_ADD_PACKS[packId] || [];
  let added = 0;
  for (const item of pack) {
    if (!myReminders.some((r) => r.key === item.key)) {
      myReminders.unshift({ ...item, id: `${item.key}_${Date.now()}_${added}`, active: true });
      added += 1;
    }
  }
  saveMyReminders();
  renderMyReminders();
  const fb = document.getElementById('quick-add-feedback');
  if (fb) {
    fb.textContent = added > 0
      ? `✓ ${added} pengingat berhasil ditambahkan ke Daftar Pengingat Saya.`
      : 'Semua jadwal dari paket ini sudah ada di Daftar Pengingat Saya.';
  }
}

// --- 4c. Render Daftar Pengingat WhatsApp Saya ---
function renderMyReminders() {
  const box = document.getElementById('my-reminders-list');
  const countEl = document.getElementById('my-reminders-count');
  if (!box || !countEl) return;

  const activeCount = myReminders.filter((r) => r.active).length;
  countEl.textContent = `${activeCount} aktif / ${myReminders.length} total`;

  if (myReminders.length === 0) {
    box.innerHTML = `<div class="p-5 text-center rounded-xl surface-soft text-xs sm:text-sm text-muted">Belum ada pengingat. Gunakan tombol "Tambah Cepat", alat Cek Tanggal Lahir, atau form Buat Pengingat Sendiri.</div>`;
    return;
  }

  box.innerHTML = myReminders.map((rem) => {
    const next = computeNextOccurrenceForReminder(rem, TODAY_ISO);
    const nextInfo = next ? getDayCalendarInfo(next.iso) : null;
    const daysLeft = next ? daysBetweenIso(TODAY_ISO, next.iso) : null;
    const ruleText = rem.calType === 'solar_term'
      ? 'Solar Term Tahunan (otomatis)'
      : rem.calType === 'solar'
        ? `Masehi (${rem.solarDate}) • ${REPEAT_LABELS[rem.repeat] || rem.repeat}`
        : rem.repeat === 'monthly'
          ? `Imlek Tgl ${rem.lunarDay} • Bulanan`
          : `Imlek Bln ${rem.lunarMonth} Tgl ${rem.lunarDay} • ${REPEAT_LABELS[rem.repeat] || rem.repeat} • Kabisat: ${LEAP_POLICY_LABELS[rem.leapPolicy || 'normal_only']}`;

    const leadText = (rem.leadDays || [0]).map((d) => (Number(d) === 0 ? 'Hari-H' : `H-${d}`)).join(', ');
    const recText = (rem.recipients && rem.recipients.length > 0 ? rem.recipients : ['Saya']).join(', ');

    return `
      <div class="p-3.5 rounded-xl surface-soft space-y-2 text-xs sm:text-sm ${rem.active ? '' : 'opacity-60'}">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div class="font-bold text-sm sm:text-base">${escapeHtml(rem.title)}</div>
            <div class="text-xs text-muted">${escapeHtml(ruleText)}</div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-toggle-rem="${rem.id}" class="btn-toggle-rem px-2.5 py-1.5 rounded-lg font-bold text-xs cursor-pointer ${rem.active ? 'pill-gold' : 'surface-card text-muted'}">
              ${rem.active ? '✅ Aktif' : '⏸ Nonaktif'}
            </button>
            <button type="button" data-del-rem="${rem.id}" class="btn-del-rem px-2.5 py-1.5 rounded-lg surface-card text-xs font-semibold cursor-pointer" title="Hapus">
              🗑
            </button>
          </div>
        </div>
        ${next && !next.skipped ? `
          <div class="font-semibold" style="color: var(--red);">
            📅 Berikutnya: ${formatGregorianId(next.iso)} (${daysLeft === 0 ? 'Hari ini' : `${daysLeft} hari lagi`}) • Imlek ${nextInfo.shortLunarId}
          </div>
          ${next.note ? `<div class="text-xs font-semibold" style="color: var(--gold);">⚠️ ${escapeHtml(next.note)}</div>` : ''}
          ${next.skipReason ? `<div class="text-xs font-semibold" style="color: var(--gold);">ℹ️ ${escapeHtml(next.skipReason)}</div>` : ''}
        ` : next && next.skipped ? `
          <div class="text-xs font-semibold p-2 rounded-lg surface-card" style="color: var(--gold);">ℹ️ ${escapeHtml(next.reason)}</div>
        ` : ''}
        <div class="text-xs text-muted">
          ⏰ Kirim: <strong>${escapeHtml(leadText)}</strong> jam <strong>${escapeHtml(rem.time || '07:00')} WIB</strong> • 👥 Penerima: <strong>${escapeHtml(recText)}</strong>
        </div>
        ${rem.notes ? `<div class="text-xs text-muted">🧺 ${escapeHtml(rem.notes)}</div>` : ''}
      </div>
    `;
  }).join('');

  box.querySelectorAll('.btn-toggle-rem').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = myReminders.find((r) => r.id === btn.dataset.toggleRem);
      if (target) {
        target.active = !target.active;
        saveMyReminders();
        renderMyReminders();
      }
    });
  });

  box.querySelectorAll('.btn-del-rem').forEach((btn) => {
    btn.addEventListener('click', () => {
      myReminders = myReminders.filter((r) => r.id !== btn.dataset.delRem);
      saveMyReminders();
      renderMyReminders();
    });
  });
}

// =========================================================================
// TAB 4B: DAFTAR TANGGAL KELUARGA (FASE 2 — SCHEMA PLAN.md 5.6)
// =========================================================================
const STORAGE_KEY_FAMILY = 'kalender_imlek_wa_family_v3';

function getDefaultFamilyMembers() {
  // Contoh bawaan dihitung 100% dari mesin (Mama lahir 1968-05-15 -> Tgl 19 Bln 4 Imlek; Papa wafat 2024 Tgl 12 Bln 8 Imlek -> tanggal lengkap 2024-09-14)
  const mamaConv = convertBidirectionalDate({ inputMode: 'solar', solarDate: '1968-05-15' });
  const papaConv = convertBidirectionalDate({ inputMode: 'lunar', lunarYear: 2024, lunarMonth: 8, lunarDay: 12 });
  return [
    {
      id: 'fam_mama_default',
      user_id: 'ibu',
      nama: 'Mama',
      hubungan: 'Ibu',
      jenis: 'ultah_lunar',
      bulan_lunar: mamaConv.lunarMonth,
      hari_lunar: mamaConv.lunarDay,
      lahir_kabisat: mamaConv.isLeapMonth,
      bulan_masehi: mamaConv.solarMonth,
      hari_masehi: mamaConv.solarDay,
      tahun_lahir: mamaConv.lunarYear,
      tahun_wafat: null,
      tanggal_wafat_masehi: null,
      leap_policy: 'normal_only',
      usia_tionghoa: false, // default KTP, keduanya tetap disimpan & ditampilkan
      penerima: 'semua',
      perkiraan: false,
      catatan_sesaji: 'Kue persik (siu tho), mie panjang umur (misua), telur merah, jamuan keluarga.',
      aktif: true,
    },
    {
      id: 'fam_papa_default',
      user_id: 'ibu',
      nama: 'Papa',
      hubungan: 'Ayah',
      jenis: 'ji_ri',
      bulan_lunar: papaConv.lunarMonth,
      hari_lunar: papaConv.lunarDay,
      lahir_kabisat: papaConv.isLeapMonth,
      bulan_masehi: papaConv.solarMonth,
      hari_masehi: papaConv.solarDay,
      tahun_lahir: null,
      tahun_wafat: papaConv.lunarYear,
      tanggal_wafat_masehi: papaConv.solarIso, // S3: simpan tanggal wafat LENGKAP
      leap_policy: 'normal_only',
      usia_tionghoa: false,
      penerima: 'semua',
      perkiraan: true,
      catatan_sesaji: 'buah, teh, gin cua, foto Papa',
      aktif: true,
    },
  ];
}

function loadFamilyMembers() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_FAMILY);
    if (!raw) return getDefaultFamilyMembers();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : getDefaultFamilyMembers();
  } catch {
    return getDefaultFamilyMembers();
  }
}

let familyMembers = loadFamilyMembers();

function saveFamilyMembers() {
  try {
    localStorage.setItem(STORAGE_KEY_FAMILY, JSON.stringify(familyMembers));
  } catch {
    // Ignore storage quota errors
  }
}

function renderFamilyMembers() {
  const box = document.getElementById('family-members-list');
  const countEl = document.getElementById('family-members-count');
  if (!box || !countEl) return;

  const activeCount = familyMembers.filter((m) => m.aktif).length;
  countEl.textContent = `${activeCount} aktif / ${familyMembers.length} anggota`;

  if (familyMembers.length === 0) {
    box.innerHTML = `<div class="p-5 text-center rounded-xl surface-soft text-xs sm:text-sm text-muted">Belum ada data keluarga. Tambah melalui form di samping atau alat Cek Tanggal Lahir di atas.</div>`;
    return;
  }

  box.innerHTML = familyMembers.map((m) => {
    const typeMeta = FAMILY_EVENT_TYPES[m.jenis] || FAMILY_EVENT_TYPES.lain;
    const occ = resolveNextFamilyOccurrence(m, LUNAR_TODAY_ISO);
    const isBirthday = m.jenis === 'ultah_lunar' || m.jenis === 'ultah_masehi' || m.jenis === 'ultah_besar';
    const isMemorial = m.jenis === 'ji_ri' || m.jenis === 'berkabung';
    const targetYear = occ && !occ.skipped ? (occ.lunarYear || parseSolarInput(occ.solarIso).y) : null;
    const ages = isBirthday && m.tahun_lahir && targetYear ? computeAges(m.tahun_lahir, targetYear) : null;
    const isBig = Boolean(ages?.ultahBesar || m.jenis === 'ultah_besar');
    const sched = isBirthday && occ && !occ.skipped
      ? getBirthdayReminderSchedule(occ.solarIso, { isUltahBesar: isBig })
      : [];

    const slotOptions = isBirthday
      ? (isBig ? [30, 7, 3, 1, 0] : [7, 3, 1, 0])
      : [7, 3, 1, 0];
    const selectedDaysBefore = ui.familyPreviewSlot[m.id] !== undefined ? ui.familyPreviewSlot[m.id] : 0;
    const waPayload = occ && !occ.skipped
      ? buildFamilyWhatsAppPayload(m, occ, { daysBefore: selectedDaysBefore, userId: m.user_id || 'ibu' })
      : null;
    const daysLeft = occ && !occ.skipped ? daysBetweenIso(LUNAR_TODAY_ISO, occ.solarIso) : null;
    const recLabel = RECIPIENT_SCOPES[m.penerima] || m.penerima || RECIPIENT_SCOPES.saya;

    return `
      <div class="p-3.5 rounded-xl surface-soft space-y-2 text-xs sm:text-sm ${m.aktif ? '' : 'opacity-60'}" data-family-card="${m.id}">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div class="font-bold text-sm sm:text-base flex flex-wrap items-center gap-1.5">
              <span>${escapeHtml(m.nama)}${m.hubungan ? ` (${escapeHtml(m.hubungan)})` : ''}</span>
              <span class="px-2 py-0.5 rounded-full surface-card text-[11px] font-semibold">${escapeHtml(typeMeta.label)}</span>
              ${ages?.ultahBesar ? `<span class="px-2 py-0.5 rounded-full pill-red text-[11px] font-bold">🎂 ULTAH BESAR ${ages.usiaTionghoa} TH</span>` : ''}
              ${m.perkiraan ? `<span class="px-2 py-0.5 rounded-full pill-gold text-[11px] font-bold">Perkiraan • Konfirmasi 1×/th</span>` : ''}
            </div>
            <div class="text-xs text-muted mt-0.5">
              ${m.bulan_lunar ? `Lunar: ${formatLunarPhraseId(m.bulan_lunar, m.hari_lunar, m.lahir_kabisat)}` : ''}
              ${m.bulan_lunar && m.bulan_masehi ? ' • ' : ''}
              ${m.bulan_masehi ? `Masehi: ${m.hari_masehi} ${BULAN_ID[m.bulan_masehi - 1]}${m.tahun_lahir ? ` ${m.tahun_lahir}` : (m.tahun_wafat ? ` ${m.tahun_wafat}` : '')}` : ''}
              ${m.tanggal_wafat_masehi ? ` • Wafat: ${m.tanggal_wafat_masehi}` : (m.tahun_wafat ? ` • Wafat: ${m.tahun_wafat}` : '')}
              ${m.bulan_lunar ? ` • Kabisat: ${LEAP_POLICY_LABELS[m.leap_policy || 'normal_only']}` : ''}
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-toggle-fam="${m.id}" class="btn-toggle-fam px-2.5 py-1.5 rounded-lg font-bold text-xs cursor-pointer ${m.aktif ? 'pill-gold' : 'surface-card text-muted'}">
              ${m.aktif ? '✅ Aktif' : '⏸ Nonaktif'}
            </button>
            <button type="button" data-del-fam="${m.id}" class="btn-del-fam px-2.5 py-1.5 rounded-lg surface-card text-xs font-semibold cursor-pointer" title="Hapus">
              🗑
            </button>
          </div>
        </div>

        ${occ && !occ.skipped ? `
          <div class="font-semibold" style="color: ${isMemorial ? 'var(--ink)' : 'var(--red)'};">
            ${isMemorial ? 'Jadwal berikutnya:' : '📅 Jadwal berikutnya:'} ${occ.lunarMonth ? `${formatLunarPhraseId(occ.lunarMonth, occ.lunarDay, occ.isLeapMonth)} → ` : ''}${formatGregorianId(occ.solarIso)} (${daysLeft === 0 ? 'Hari ini' : `${daysLeft} hari lagi`})
          </div>
          ${occ.note ? `<div class="text-xs font-semibold" style="color: var(--gold);">⚠️ Catatan: ${escapeHtml(occ.note)}</div>` : ''}
          ${occ.skipReason ? `<div class="text-xs font-semibold" style="color: var(--gold);">ℹ️ ${escapeHtml(occ.skipReason)}</div>` : ''}
          ${occ.rangeWarning ? `<div class="text-xs font-semibold" style="color: var(--red);">⚠️ ${escapeHtml(occ.rangeWarning)}</div>` : ''}
        ` : occ && occ.skipped ? `
          <div class="text-xs font-semibold p-2 rounded-lg surface-card" style="color: var(--gold);">ℹ️ ${escapeHtml(occ.reason)}</div>
        ` : ''}

        ${ages ? `
          <div class="text-xs">
            Usia saat ultah ${targetYear}:
            <strong class="${m.usia_tionghoa ? '' : 'underline'}">KTP ${ages.usiaKtp} th</strong> •
            <strong class="${m.usia_tionghoa ? 'underline' : ''}">Tionghoa (虚岁) ${ages.usiaTionghoa} th</strong>
            ${ages.ultahBesar ? ` — <strong style="color: var(--red);">ULTAH BESAR (+ Pengingat H-30 persiapan jamuan/kue persik)</strong>` : ''}
          </div>
        ` : ''}

        ${sched.length > 0 ? `
          <div class="text-xs text-muted">
            ⏰ Pengingat bertingkat: ${sched.map((s) => `<strong>${s.label}</strong> (${s.sendDateIso}: ${s.task})`).join(' · ')}
          </div>
        ` : ''}

        ${occ?.milestones ? `
          <div class="p-2.5 rounded-lg surface-card text-xs space-y-1">
            <div class="font-bold">Jadwal Masa Berkabung (${escapeHtml(MOURNING_CONVENTIONS[m.konvensi_berkabung || 'inclusive'])}) • <span class="px-1.5 py-0.5 rounded pill-red text-[10px]">NEEDS_VERIFICATION</span></div>
            <div>${occ.milestones.map((ms) => `${ms.label}: <strong>${formatGregorianId(ms.solarIso)}</strong>`).join(' · ')}</div>
          </div>
        ` : ''}

        ${waPayload ? `
          <div class="p-2.5 rounded-lg surface-card text-xs border space-y-2" style="border-color: var(--border);">
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <span class="text-[11px] text-muted">${isMemorial ? 'Pratinjau pesan WA per slot (tenang, tanpa emoji ceria / "selamat"):' : 'Pratinjau pesan WA per slot (klik untuk cek isi tiap hari kirim):'}</span>
              <div class="flex flex-wrap gap-1">
                ${slotOptions.map((d) => `
                  <button type="button" data-fam-slot="${m.id}:${d}" class="btn-fam-slot px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer ${selectedDaysBefore === d ? 'btn-red' : 'surface-soft'}">
                    ${d === 0 ? 'Hari-H' : `H-${d}`}
                  </button>
                `).join('')}
              </div>
            </div>
            <div class="font-medium" data-fam-preview-text="${m.id}">${escapeHtml(waPayload.text)}</div>
            <div class="flex flex-wrap gap-1.5 pt-1 border-t" style="border-color: var(--border);">
              ${waPayload.buttons.map((b) => `<span class="px-2 py-0.5 rounded-md surface-soft text-[11px] font-semibold">${escapeHtml(b.label)}</span>`).join('')}
            </div>
          </div>
        ` : ''}

        <div class="text-xs text-muted">
          👥 Diingatkan: <strong>${escapeHtml(recLabel)}</strong>${m.catatan_sesaji ? ` • Sesaji/catatan: ${escapeHtml(m.catatan_sesaji)}` : ''}
        </div>
      </div>
    `;
  }).join('');

  box.querySelectorAll('.btn-fam-slot').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [famId, daysStr] = btn.dataset.famSlot.split(':');
      ui.familyPreviewSlot[famId] = Number(daysStr);
      renderFamilyMembers();
    });
  });

  box.querySelectorAll('.btn-toggle-fam').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = familyMembers.find((f) => f.id === btn.dataset.toggleFam);
      if (target) {
        target.aktif = !target.aktif;
        saveFamilyMembers();
        renderFamilyMembers();
      }
    });
  });

  box.querySelectorAll('.btn-del-fam').forEach((btn) => {
    btn.addEventListener('click', () => {
      familyMembers = familyMembers.filter((f) => f.id !== btn.dataset.delFam);
      saveFamilyMembers();
      renderFamilyMembers();
    });
  });
}

// --- 4d. Event Listeners Tab 4 ---
document.getElementById('btn-export-sheets')?.addEventListener('click', async () => {
  const userId = (document.getElementById('export-user-id')?.value || '').trim() || 'ibu';
  const result = generateAnnualAgendaRows({
    userId,
    startDateIso: LUNAR_TODAY_ISO,
    months: 12,
    modeOptions: getModeOptions(),
    familyMembers,
  });
  const tsv = formatAgendaRowsAsTsv(result.rows, { includeHeader: false });
  const area = document.getElementById('export-sheets-tsv');
  const statusEl = document.getElementById('export-sheets-status');
  if (area) {
    area.value = tsv;
    area.classList.remove('hidden');
  }

  let copied = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(tsv);
      copied = true;
    }
  } catch {
    // Fallback: user can copy directly from textarea
  }

  if (statusEl) {
    const warnNote = result.warnings.length > 0
      ? ` (${result.warnings.length} tanggal digabung agar <=3 pesan/hari)`
      : '';
    statusEl.textContent = copied
      ? `✓ ${result.rows.length} baris jadwal (${result.startDateIso} s/d ${result.endDateIso}) berhasil disalin! Buka Google Sheets -> tab Agenda -> klik sel A2 -> Paste (Ctrl+V).${warnNote}`
      : `✓ ${result.rows.length} baris jadwal (${result.startDateIso} s/d ${result.endDateIso}) siap disalin dari kotak di bawah -> tempel di tab Agenda sel A2.${warnNote}`;
  }
});

// Cadangkan Data Keluarga (JSON + TSV) & Pulihkan
const FAMILY_TSV_COLUMNS = [
  'id', 'user_id', 'nama', 'hubungan', 'jenis', 'bulan_lunar', 'hari_lunar',
  'bulan_masehi', 'hari_masehi', 'tahun_lahir', 'tahun_wafat', 'tanggal_wafat_masehi',
  'leap_policy', 'usia_tionghoa', 'penerima', 'perkiraan', 'catatan_sesaji', 'aktif',
];

function formatFamilyMembersAsTsv(members) {
  const esc = (v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ');
  const lines = [FAMILY_TSV_COLUMNS.join('\t')];
  for (const m of members) {
    lines.push(FAMILY_TSV_COLUMNS.map((c) => esc(m[c])).join('\t'));
  }
  return lines.join('\n');
}

document.getElementById('btn-backup-family')?.addEventListener('click', async () => {
  const backupObj = {
    app: 'kalender-imlek-wa',
    version: 3,
    exportedAt: new Date().toISOString(),
    familyMembers,
    myReminders,
  };
  const jsonStr = JSON.stringify(backupObj, null, 2);
  const tsvStr = formatFamilyMembersAsTsv(familyMembers);

  // 1. Unduh file JSON cadangan
  try {
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kalender-imlek-keluarga-${LUNAR_TODAY_ISO}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch {
    // Tetap tampilkan TSV di textarea bila download diblokir
  }

  // 2. Tampilkan & salin TSV ke clipboard
  const area = document.getElementById('export-sheets-tsv');
  const statusEl = document.getElementById('export-sheets-status');
  if (area) {
    area.value = tsvStr;
    area.classList.remove('hidden');
  }
  let copiedTsv = false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(tsvStr);
      copiedTsv = true;
    }
  } catch {
    // Ignore clipboard permission errors
  }
  if (statusEl) {
    statusEl.textContent = `✓ Cadangan ${familyMembers.length} data keluarga & ${myReminders.length} pengingat diunduh (JSON)${copiedTsv ? ' + TSV disalin ke clipboard' : ' + TSV tampil di bawah'}.`;
  }
});

document.getElementById('btn-restore-family')?.addEventListener('click', () => {
  document.getElementById('input-restore-family')?.click();
});

document.getElementById('input-restore-family')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  const statusEl = document.getElementById('export-sheets-status');
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.familyMembers)) {
      throw new Error('Format file cadangan JSON tidak valid (tidak ditemukan familyMembers).');
    }
    familyMembers = parsed.familyMembers;
    saveFamilyMembers();
    if (Array.isArray(parsed.myReminders)) {
      myReminders = parsed.myReminders;
      saveMyReminders();
    }
    renderFamilyMembers();
    renderMyReminders();
    if (statusEl) {
      statusEl.textContent = `✓ Berhasil memulihkan ${familyMembers.length} data keluarga dari file "${file.name}".`;
    }
  } catch (err) {
    if (statusEl) {
      statusEl.textContent = `⚠️ Gagal memulihkan: ${err.message}`;
    }
  } finally {
    e.target.value = '';
  }
});

document.querySelectorAll('.btn-conv-mode').forEach((btn) => {
  btn.addEventListener('click', () => {
    ui.convMode = btn.dataset.convMode;
    document.querySelectorAll('.btn-conv-mode').forEach((x) => x.classList.toggle('btn-red', x.dataset.convMode === ui.convMode));
    document.getElementById('conv-solar-wrap')?.classList.toggle('hidden', ui.convMode !== 'solar');
    document.getElementById('conv-lunar-wrap')?.classList.toggle('hidden', ui.convMode !== 'lunar');
    renderBirthConverter();
  });
});

['conv-birth-date', 'conv-name', 'conv-lunar-year', 'conv-lunar-month', 'conv-lunar-day', 'conv-lunar-leap'].forEach((id) => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener('input', renderBirthConverter);
    el.addEventListener('change', renderBirthConverter);
  }
});

function syncFamilyFormVisibility() {
  const jenis = document.getElementById('fam-jenis')?.value || 'ultah_lunar';
  const mode = document.getElementById('fam-input-mode')?.value || 'solar';
  document.getElementById('fam-solar-box')?.classList.toggle('hidden', mode !== 'solar');
  document.getElementById('fam-lunar-box')?.classList.toggle('hidden', mode !== 'lunar');
  const isMemorial = jenis === 'ji_ri' || jenis === 'berkabung';
  document.getElementById('fam-memorial-opts')?.classList.toggle('hidden', !isMemorial);
  document.getElementById('fam-mourning-conv-wrap')?.classList.toggle('hidden', jenis !== 'berkabung');
  document.getElementById('fam-age-opts')?.classList.toggle('hidden', isMemorial || jenis === 'lain');
}
document.getElementById('fam-jenis')?.addEventListener('change', syncFamilyFormVisibility);
document.getElementById('fam-input-mode')?.addEventListener('change', syncFamilyFormVisibility);
syncFamilyFormVisibility();

document.getElementById('family-member-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const nama = document.getElementById('fam-nama').value.trim();
  if (!nama) return;
  const hubungan = document.getElementById('fam-hubungan').value.trim();
  const jenis = document.getElementById('fam-jenis').value;
  const inputMode = document.getElementById('fam-input-mode').value;
  const leapPolicy = document.getElementById('fam-leap-policy').value;
  const penerima = document.getElementById('fam-penerima').value;
  const usiaTionghoa = Boolean(document.getElementById('fam-usia-tionghoa').checked);
  const perkiraan = Boolean(document.getElementById('fam-perkiraan').checked);
  const konvensiBerkabung = document.getElementById('fam-mourning-conv').value;
  const catatanSesaji = document.getElementById('fam-sesaji').value.trim();

  let conv;
  try {
    if (inputMode === 'lunar') {
      conv = convertBidirectionalDate({
        inputMode: 'lunar',
        lunarYear: Number(document.getElementById('fam-lunar-year').value),
        lunarMonth: Number(document.getElementById('fam-lunar-month').value),
        lunarDay: Number(document.getElementById('fam-lunar-day').value),
        isLeapMonth: Boolean(document.getElementById('fam-lahir-kabisat').checked),
      });
    } else {
      const sDate = document.getElementById('fam-solar-date').value;
      if (!sDate) return;
      conv = convertBidirectionalDate({ inputMode: 'solar', solarDate: sDate });
    }
  } catch (err) {
    const fb = document.getElementById('quick-add-feedback');
    if (fb) fb.textContent = `⚠️ ${err.message}`;
    return;
  }

  const isMemorial = jenis === 'ji_ri' || jenis === 'berkabung';
  familyMembers.unshift({
    id: `fam_${Date.now()}`,
    user_id: 'ibu',
    nama,
    hubungan,
    jenis,
    bulan_lunar: conv.lunarMonth,
    hari_lunar: conv.lunarDay,
    lahir_kabisat: conv.isLeapMonth,
    bulan_masehi: conv.solarMonth,
    hari_masehi: conv.solarDay,
    tahun_lahir: isMemorial ? null : conv.lunarYear,
    tahun_wafat: isMemorial ? conv.lunarYear : null,
    tanggal_wafat_masehi: isMemorial ? conv.solarIso : null, // S3: selalu simpan tanggal wafat lengkap
    konvensi_berkabung: jenis === 'berkabung' ? konvensiBerkabung : null,
    leap_policy: leapPolicy,
    usia_tionghoa: usiaTionghoa,
    penerima,
    perkiraan,
    catatan_sesaji: catatanSesaji,
    aktif: true,
  });
  saveFamilyMembers();
  renderFamilyMembers();
  e.target.reset();
  syncFamilyFormVisibility();
  const fb = document.getElementById('quick-add-feedback');
  if (fb) fb.textContent = `✓ Data keluarga "${nama}" berhasil disimpan.`;
});

document.querySelectorAll('.btn-quick-add').forEach((btn) => {
  btn.addEventListener('click', () => handleQuickAdd(btn.dataset.quickAdd));
});

function syncCustomFormVisibility() {
  const calType = document.getElementById('rem-cal-type').value;
  const repeat = document.getElementById('rem-repeat').value;
  document.getElementById('rem-lunar-fields').classList.toggle('hidden', calType !== 'lunar');
  document.getElementById('rem-solar-fields').classList.toggle('hidden', calType !== 'solar');
  document.getElementById('rem-lunar-month-wrap').classList.toggle('hidden', calType === 'lunar' && repeat === 'monthly');
}
document.getElementById('rem-cal-type').addEventListener('change', syncCustomFormVisibility);
document.getElementById('rem-repeat').addEventListener('change', syncCustomFormVisibility);
syncCustomFormVisibility();

document.getElementById('custom-reminder-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = document.getElementById('rem-title').value.trim();
  if (!title) return;

  const calType = document.getElementById('rem-cal-type').value;
  const repeat = document.getElementById('rem-repeat').value;
  const lunarMonth = Number(document.getElementById('rem-lunar-month').value) || 1;
  const lunarDay = Math.min(30, Math.max(1, Number(document.getElementById('rem-lunar-day').value) || 1));
  const leapPolicy = document.getElementById('rem-leap-policy').value;
  const solarDate = document.getElementById('rem-solar-date').value;
  if (calType === 'solar' && !solarDate) return;

  const leadDays = Array.from(document.querySelectorAll('input[name="rem-lead"]:checked')).map((c) => Number(c.value));
  const time = document.getElementById('rem-time').value;
  const recipients = Array.from(document.querySelectorAll('input[name="rem-recipient"]:checked')).map((c) => c.value);
  const extraRaw = document.getElementById('rem-extra-recipients').value.trim();
  if (extraRaw) {
    extraRaw.split(',').map((s) => s.trim()).filter(Boolean).forEach((s) => recipients.push(s));
  }
  const notes = document.getElementById('rem-notes').value.trim();

  myReminders.unshift({
    id: `custom_${Date.now()}`,
    key: `custom_${Date.now()}`,
    title,
    calType,
    repeat,
    lunarMonth,
    lunarDay,
    leapPolicy,
    solarDate,
    leadDays: leadDays.length > 0 ? leadDays : [0],
    time,
    recipients: recipients.length > 0 ? recipients : ['Saya'],
    notes,
    active: true,
  });
  saveMyReminders();
  renderMyReminders();

  e.target.reset();
  syncCustomFormVisibility();
  const fb = document.getElementById('quick-add-feedback');
  if (fb) fb.textContent = `✓ Pengingat "${title}" berhasil disimpan.`;
});

// =========================================================================
// NAVIGATION & EVENTS
// =========================================================================
function switchTab(tab) {
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false');
  });
  ['calendar', 'today-wa', 'agenda', 'family'].forEach((id) => {
    document.getElementById(`panel-${id}`).classList.toggle('hidden', id !== tab);
  });
  if (tab === 'today-wa') renderSimulator();
  if (tab === 'agenda') renderAgendaList();
  if (tab === 'family') {
    renderBirthConverter();
    renderFamilyMembers();
    renderMyReminders();
  }
}

document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

document.querySelectorAll('.btn-font').forEach((b) => {
  b.addEventListener('click', () => {
    ui.fontScale = b.dataset.font;
    document.documentElement.classList.remove('font-normal', 'font-large', 'font-xlarge');
    document.documentElement.classList.add(ui.fontScale);
    document.querySelectorAll('.btn-font').forEach((x) => x.classList.toggle('btn-red', x.dataset.font === ui.fontScale));
  });
});

document.querySelectorAll('.btn-style').forEach((b) => {
  b.addEventListener('click', () => {
    ui.lunarStyle = b.dataset.style;
    document.querySelectorAll('.btn-style').forEach((x) => x.classList.toggle('btn-red', x.dataset.style === ui.lunarStyle));
    renderCalendar();
  });
});

document.getElementById('mode-select').addEventListener('change', (e) => {
  ui.mode = e.target.value;
  ui.chatBubbles = [];
  refreshAll();
});

document.getElementById('btn-prev').addEventListener('click', () => {
  ui.viewMonth--;
  if (ui.viewMonth < 1) { ui.viewMonth = 12; ui.viewYear--; }
  renderCalendar();
});
document.getElementById('btn-next').addEventListener('click', () => {
  ui.viewMonth++;
  if (ui.viewMonth > 12) { ui.viewMonth = 1; ui.viewYear++; }
  renderCalendar();
});
document.getElementById('btn-today').addEventListener('click', () => {
  const p = parseSolarInput(TODAY_ISO);
  ui.viewYear = p.y; ui.viewMonth = p.m; ui.selectedIso = TODAY_ISO;
  renderCalendar(); renderTearOff();
});
document.getElementById('btn-imlek').addEventListener('click', () => {
  const p = parseSolarInput(PRESETS.imlek);
  ui.viewYear = p.y; ui.viewMonth = p.m; ui.selectedIso = PRESETS.imlek;
  renderCalendar(); renderTearOff();
});

document.getElementById('sim-date').addEventListener('change', (e) => {
  ui.simDateIso = e.target.value;
  ui.chatBubbles = [];
  renderSimulator();
});

function renderPresetButtons() {
  const fmtShort = (iso) => {
    const p = parseSolarInput(iso);
    return `${p.d} ${BULAN_ID[p.m - 1].slice(0, 3)} ${p.y}`;
  };
  const cuSekInfo = getDayCalendarInfo(PRESETS.cuSek);
  const items = [
    { iso: PRESETS.cuSek, label: '🧧 Cu Sek (Malam Imlek)', sub: `${fmtShort(PRESETS.cuSek)} (${cuSekInfo.lunarMonth}/${cuSekInfo.lunarDay})` },
    { iso: PRESETS.imlek, label: '🏮 Ce It + Imlek', sub: `${fmtShort(PRESETS.imlek)} (Gabung)` },
    { iso: PRESETS.tiKongSend, label: '🌙 Ti Kong (H-1)', sub: `${fmtShort(PRESETS.tiKongSend)} 22:30 WIB` },
    { iso: PRESETS.cengBeng, label: '🌿 Ceng Beng', sub: `${fmtShort(PRESETS.cengBeng)} 05:30 & 07:00` },
  ];
  const box = document.getElementById('preset-buttons');
  box.innerHTML = items.map((it) => `
    <button type="button" data-preset-date="${it.iso}" class="btn-preset-date px-2.5 py-2 rounded-xl surface-soft font-semibold cursor-pointer text-left">
      ${it.label}<br><span class="text-xs font-normal text-muted">${it.sub}</span>
    </button>`).join('');
  box.querySelectorAll('.btn-preset-date').forEach((b) => {
    b.addEventListener('click', () => {
      ui.simDateIso = b.dataset.presetDate;
      ui.chatBubbles = [];
      renderSimulator();
    });
  });
  document.getElementById('btn-imlek').textContent = `🏮 Imlek ${fmtShort(PRESETS.imlek)}`;
}
renderPresetButtons();

document.getElementById('btn-sim-reset').addEventListener('click', () => {
  dispatcher.resetDate('ibu', ui.simDateIso);
  ui.chatBubbles = [];
  renderSimulator();
});

function refreshAll() {
  renderHeader();
  renderTearOff();
  renderCalendar();
  renderSimulator();
  renderAgendaList();
  renderBirthConverter();
  renderFamilyMembers();
  renderMyReminders();
}

refreshAll();
