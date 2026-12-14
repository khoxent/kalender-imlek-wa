/**
 * assets/app.js — UI Vanilla JS (PLAN.md Fase 0)
 * Memakai mesin kalender terverifikasi (assets/lunar.js) & aturan acara (assets/events.js).
 * Tidak ada tanggal lunar hardcode. Tidak ada data 宜忌/jam baik karangan.
 */

import {
  BULAN_ID,
  HARI_ID,
  addDaysIso,
  formatGregorianId,
  formatIsoDate,
  getDayCalendarInfo,
  getCuSekDateForImlekYear,
  getTodayIsoInTimeZone,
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

const TODAY_ISO = getTodayIsoInTimeZone('Asia/Jakarta');
const dispatcher = createReminderDispatcher();

// Semua tanggal contoh DIHITUNG dari mesin kalender (tidak ada tanggal Masehi hardcode).
const PRESETS = (() => {
  let imlekYear = parseSolarInput(TODAY_ISO).y;
  if (lunarToSolarIso(imlekYear, 1, 1) < TODAY_ISO) imlekYear += 1;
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
  viewYear: parseSolarInput(TODAY_ISO).y,
  viewMonth: parseSolarInput(TODAY_ISO).m,
  selectedIso: TODAY_ISO,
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
  const today = getDayCalendarInfo(TODAY_ISO);
  document.getElementById('header-today').textContent =
    `Hari ini: ${formatGregorianId(TODAY_ISO)} • Imlek ${today.fullLunarId} (${today.hokkienFull})`;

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
// NAVIGATION & EVENTS
// =========================================================================
function switchTab(tab) {
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false');
  });
  ['calendar', 'today-wa', 'agenda'].forEach((id) => {
    document.getElementById(`panel-${id}`).classList.toggle('hidden', id !== tab);
  });
  if (tab === 'today-wa') renderSimulator();
  if (tab === 'agenda') renderAgendaList();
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
}

refreshAll();
