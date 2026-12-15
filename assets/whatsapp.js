/**
 * assets/whatsapp.js — Mesin Pengingat & Abstraksi Provider WhatsApp (PLAN.md Fase 3)
 *
 * - 6.1 Alur harian: 06:45, 13:00, 17:00, 22:30 (H-1 tengah malam / Ti Kong)
 * - 6.2 Maks 3 pesan/user/hari (S2: gabung, jangan buang); DONE, STOP (reset tengah malam lokal),
 *       SNOOZE maks 2x; jam tenang 06:00-21:00 kecuali acara khusus; tidak ada respons sampai 17:00 -> berhenti
 * - 6.3 & 6.4 Setiap pesan WAJIB 3 tombol quick reply (membuka jendela 24 jam)
 * - 6.5 Idempotensi (user_id, agenda_id, tanggal, jam), retry 3x, alert founder jika gagal >20%, LOG APPEND-ONLY
 * - 6.6 Schema Status & Log sesuai PLAN.md
 * - 6.7 kirimPesan(nomor, isi, tombol) sebagai SATU abstraksi provider (Fonnte pilot / Meta Cloud API produksi)
 */

import { buildMergedAgendaTitle, formatWhatsAppMessage, planDailySlotBatches } from './events.js';

export const DAILY_RUN_SLOTS = Object.freeze(['05:30', '07:00', '13:00', '17:00', '22:30']);
export const QUIET_HOURS = Object.freeze({ earliest: '06:00', latest: '21:00' });

function timeToMinutes(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Normalisasi nomor WA Indonesia ke format 628xxx agar pencocokan webhook akurat.
 */
export function normalizeWaPhone(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

/**
 * Cek jam tenang 06:00–21:00 (kecuali acara tengah malam / khusus seperti Ti Kong 22:30 atau Ceng Beng 05:30).
 */
export function isAllowedByQuietHours(slotTime, { allowSpecialTime = false } = {}) {
  if (allowSpecialTime) return true;
  const mins = timeToMinutes(slotTime);
  return mins >= timeToMinutes(QUIET_HOURS.earliest) && mins <= timeToMinutes(QUIET_HOURS.latest);
}

/**
 * Parse payload tombol quick reply (PLAN.md 6.4):
 * - DONE:<agenda_id>:<tanggal>
 * - SNOOZE:<agenda_id>:<tanggal>
 * - STOP:<user_id>:<tanggal>
 * - REMIND_CHILD:<agenda_id>:<tanggal>
 */
export function parseButtonPayload(payload) {
  const parts = String(payload || '').trim().split(':');
  const action = (parts[0] || '').toUpperCase();
  if (!['DONE', 'SNOOZE', 'STOP', 'REMIND_CHILD'].includes(action) || parts.length < 3) {
    return null;
  }
  return {
    action,
    targetId: parts[1],
    dateIso: parts[2],
  };
}

/**
 * Petakan webhook masuk dari Fonnte ATAU Meta Cloud API ke { userId, action, dateIso, senderPhone }.
 * WAJIB mencocokkan nomor pengirim ke daftar Users — TIDAK PERNAH default ke 'ibu'.
 */
export function parseIncomingWebhook(body, users = []) {
  let rawPhone = '';
  let rawMessage = '';
  let source = 'unknown';

  // Format Meta Cloud API: entry[0].changes[0].value.messages[0]
  const metaMsg = body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0];
  if (metaMsg) {
    source = 'meta';
    rawPhone = metaMsg.from || '';
    rawMessage = metaMsg.interactive?.button_reply?.id
      || metaMsg.button?.payload
      || metaMsg.text?.body
      || '';
  } else if (body && (body.sender || body.pengirim || body.device)) {
    // Format Fonnte: { sender, message, pengirim }
    source = 'fonnte';
    rawPhone = body.sender || body.pengirim || '';
    rawMessage = body.payload || body.button_id || body.message || '';
  }

  const normalizedPhone = normalizeWaPhone(rawPhone);
  const matchedUser = users.find((u) => normalizeWaPhone(u.nomor_wa) === normalizedPhone);
  if (!matchedUser) {
    return { ok: false, reason: 'UNKNOWN_SENDER_PHONE', source, senderPhone: normalizedPhone };
  }

  // Dukungan payload terstruktur (DONE:...) maupun balasan teks singkat Fonnte ("1" / "sudah" / "nanti" / "stop")
  const parsed = parseButtonPayload(rawMessage);
  if (parsed) {
    return {
      ok: true,
      source,
      userId: matchedUser.user_id,
      senderPhone: normalizedPhone,
      action: parsed.action,
      targetId: parsed.targetId,
      dateIso: parsed.dateIso,
      rawPayload: rawMessage,
    };
  }

  const txt = String(rawMessage || '').trim().toLowerCase();
  let inferredAction = null;
  if (txt === '1' || txt.includes('sudah')) inferredAction = 'DONE';
  else if (txt === '2' || txt.includes('nanti') || txt.includes('snooze')) inferredAction = 'SNOOZE';
  else if (txt === '3' || txt.includes('stop')) inferredAction = 'STOP';

  if (!inferredAction) {
    return { ok: false, reason: 'UNRECOGNIZED_MESSAGE', source, userId: matchedUser.user_id, senderPhone: normalizedPhone };
  }
  return {
    ok: true,
    source,
    userId: matchedUser.user_id,
    senderPhone: normalizedPhone,
    action: inferredAction,
    targetId: matchedUser.user_id,
    dateIso: body?.tanggal || null,
    rawPayload: rawMessage,
  };
}

// =========================================================================
// 6.7 ABSTRAKSI PROVIDER TUNGGAL: kirimPesan(nomor, isi, tombol)
// =========================================================================

/**
 * Adapter Pilot: Fonnte (https://api.fonnte.com/send)
 * Logika pengingat tidak tahu ini Fonnte — cukup panggil kirimPesan(nomor, isi, tombol).
 */
export function createFonnteProvider({ token, fetchImpl = globalThis.fetch } = {}) {
  return {
    name: 'fonnte',
    async kirimPesan(nomor, isi, tombol = []) {
      const buttonHint = tombol.length > 0
        ? `\n\nBalas cepat:\n${tombol.map((b, i) => `${i + 1}. ${b.label}`).join('\n')}`
        : '';
      const res = await fetchImpl('https://api.fonnte.com/send', {
        method: 'POST',
        headers: {
          Authorization: token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          target: nomor,
          message: `${isi}${buttonHint}`,
          countryCode: '62',
        }),
      });
      if (!res.ok) throw new Error(`Fonnte HTTP ${res.status}`);
      return { ok: true, provider: 'fonnte', biaya: 0 };
    },
  };
}

/**
 * Meta Cloud API melarang newline (\n), tab (\t), dan >4 spasi beruntun di dalam parameter template.
 * Normalisasi ke 1 baris rapi memakai pemisah " • " khusus untuk parameter template.
 */
export function sanitizeMetaTemplateParam(text) {
  return String(text || '')
    .replace(/\r?\n+/g, ' • ')
    .replace(/\t+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/**
 * Adapter Produksi: Meta WhatsApp Cloud API.
 * - Pesan inisiasi bisnis di luar jendela 24 jam WAJIB pakai type:'template' dengan tombol quick_reply
 *   (parameter disanitasi 1 baris tanpa newline; template harus disetujui Meta lebih dulu).
 * - type:'interactive' hanya dipakai di dalam jendela 24 jam setelah user membalas/menekan tombol.
 */
export function createMetaCloudProvider({
  accessToken,
  phoneNumberId,
  templateName = 'pengingat_kalender_imlek',
  languageCode = 'id',
  fetchImpl = globalThis.fetch,
} = {}) {
  return {
    name: 'meta_cloud',
    async kirimPesan(nomor, isi, tombol = [], options = {}) {
      const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;
      const inside24hWindow = Boolean(options.inside24hWindow);

      const payload = inside24hWindow
        ? {
          messaging_product: 'whatsapp',
          to: nomor,
          type: 'interactive',
          interactive: {
            type: 'button',
            body: { text: isi },
            action: {
              buttons: tombol.slice(0, 3).map((b) => ({
                type: 'reply',
                reply: { id: b.payload, title: b.label.slice(0, 20) },
              })),
            },
          },
        }
        : {
          messaging_product: 'whatsapp',
          to: nomor,
          type: 'template',
          template: {
            name: templateName,
            language: { code: languageCode },
            components: [
              {
                type: 'body',
                parameters: [{ type: 'text', text: sanitizeMetaTemplateParam(isi) }],
              },
              ...tombol.slice(0, 3).map((b, idx) => ({
                type: 'button',
                sub_type: 'quick_reply',
                index: String(idx),
                parameters: [{ type: 'payload', payload: b.payload }],
              })),
            ],
          },
        };

      const res = await fetchImpl(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`Meta Cloud API HTTP ${res.status}`);
      return { ok: true, provider: 'meta_cloud', messageType: payload.type, biaya: inside24hWindow ? 0 : 350 };
    },
  };
}

// =========================================================================
// 6.1–6.6 MESIN PENGINGAT PRODUKSI (APPEND-ONLY LOG, RETRY 3x, ALERT >20%)
// =========================================================================

export function createWhatsAppReminderEngine({
  provider,
  founderPhone = '628110000000',
  maxRetries = 3,
  alertFailureRate = 0.2,
  nowProvider = () => new Date().toISOString(),
} = {}) {
  if (!provider || typeof provider.kirimPesan !== 'function') {
    throw new TypeError('Provider wajib menyediakan fungsi kirimPesan(nomor, isi, tombol).');
  }

  // Tab Status: user_id | tanggal | stop_hari_ini | sudah_selesai | snooze_until (+ snooze_count)
  const statusRows = new Map(); // `${user_id}|${tanggal}` -> row
  // Tab Log (APPEND-ONLY — TIDAK ADA method hapus/reset di produksi)
  const logRows = [];
  const idempotencyKeys = new Set(); // `${user_id}|${agenda_id}|${tanggal}|${jam}`
  const dailySentCount = new Map(); // `${user_id}|${tanggal}` -> number

  function getOrCreateStatus(userId, tanggal) {
    const k = `${userId}|${tanggal}`;
    if (!statusRows.has(k)) {
      statusRows.set(k, {
        user_id: userId,
        tanggal,
        stop_hari_ini: false,
        sudah_selesai: false,
        snooze_until: '',
        snooze_count: 0,
      });
    }
    return statusRows.get(k);
  }

  function appendLog({ user_id, agenda_id, jam, status, error = '', biaya = 0 }) {
    const row = Object.freeze({
      timestamp: nowProvider(),
      user_id,
      agenda_id,
      jam,
      status,
      provider: provider.name || 'custom',
      error,
      biaya,
    });
    logRows.push(row);
    return row;
  }

  /**
   * Proses balasan tombol user (DONE / SNOOZE / STOP / REMIND_CHILD).
   * Catatan: STOP hanya berlaku untuk `tanggal` tersebut; besok otomatis reset di tengah malam lokal.
   */
  function handleWebhookPayload(payload, { userIdOverride = null, currentTimeHHMM = '07:00' } = {}) {
    const parsed = parseButtonPayload(payload);
    if (!parsed) return { ok: false, reason: 'INVALID_PAYLOAD' };
    const userId = parsed.action === 'STOP' ? parsed.targetId : (userIdOverride || 'ibu');
    const st = getOrCreateStatus(userId, parsed.dateIso);

    if (parsed.action === 'DONE') {
      st.sudah_selesai = true;
      return { ok: true, action: 'DONE', status: { ...st } };
    }
    if (parsed.action === 'STOP') {
      st.stop_hari_ini = true;
      return { ok: true, action: 'STOP', status: { ...st } };
    }
    if (parsed.action === 'SNOOZE') {
      if (st.snooze_count >= 2) {
        return { ok: false, action: 'SNOOZE', reason: 'MAX_SNOOZE_2X', status: { ...st } };
      }
      st.snooze_count += 1;
      const mins = timeToMinutes(currentTimeHHMM) + 60;
      const nh = String(Math.floor(mins / 60) % 24).padStart(2, '0');
      const nm = String(mins % 60).padStart(2, '0');
      st.snooze_until = `${nh}:${nm}`;
      return { ok: true, action: 'SNOOZE', snooze_until: st.snooze_until, status: { ...st } };
    }
    if (parsed.action === 'REMIND_CHILD') {
      return { ok: true, action: 'REMIND_CHILD', targetId: parsed.targetId, dateIso: parsed.dateIso };
    }
    return { ok: false, reason: 'UNKNOWN_ACTION' };
  }

  /**
   * Proses webhook masuk dari Fonnte atau Meta Cloud API dengan pemetaan nomor pengirim -> user_id.
   * Tidak pernah default ke 'ibu'. Jika nomor tidak dikenal, status tidak diubah.
   */
  function handleIncomingWebhook(body, users = [], { fallbackDateIso = '', currentTimeHHMM = '07:00' } = {}) {
    const parsed = parseIncomingWebhook(body, users);
    if (!parsed.ok) return parsed;
    const dateIso = parsed.dateIso || fallbackDateIso;
    if (!dateIso) return { ok: false, reason: 'MISSING_DATE' };
    const structured = `${parsed.action}:${parsed.targetId}:${dateIso}`;
    const res = handleWebhookPayload(structured, {
      userIdOverride: parsed.userId,
      currentTimeHHMM,
    });
    return { ...res, userId: parsed.userId, source: parsed.source, senderPhone: parsed.senderPhone };
  }

  async function sendWithRetry(nomor, isi, tombol) {
    let lastError = '';
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const res = await provider.kirimPesan(nomor, isi, tombol);
        return { ok: true, attempts: attempt, biaya: res?.biaya || 0 };
      } catch (err) {
        lastError = err?.message || String(err);
      }
    }
    return { ok: false, attempts: maxRetries, error: lastError };
  }

  /**
   * Kirim 1 tugas pengingat untuk 1 user pada 1 tanggal & 1 jam.
   * Mematuhi: jam tenang, status DONE/STOP/SNOOZE, maks 3/hari, wajib 3 tombol, idempotensi, retry 3x, append-only log.
   */
  async function dispatchSingle({
    userId,
    nomor,
    agendaId,
    tanggal,
    jam,
    isi,
    tombol,
    allowSpecialTime = false,
  }) {
    if (!isAllowedByQuietHours(jam, { allowSpecialTime })) {
      return { sent: false, reason: 'QUIET_HOURS' };
    }
    if (!Array.isArray(tombol) || tombol.length !== 3) {
      throw new Error('Aturan 6.3/6.4 PLAN.md: setiap pesan WAJIB memiliki tepat 3 tombol quick reply.');
    }

    const st = getOrCreateStatus(userId, tanggal);
    if (st.sudah_selesai) return { sent: false, reason: 'ALREADY_DONE' };
    if (st.stop_hari_ini) return { sent: false, reason: 'STOPPED_TODAY' };
    if (st.snooze_until && timeToMinutes(jam) < timeToMinutes(st.snooze_until)) {
      return { sent: false, reason: 'SNOOZED' };
    }

    const countKey = `${userId}|${tanggal}`;
    if ((dailySentCount.get(countKey) || 0) >= 3) {
      return { sent: false, reason: 'MAX_3_PER_DAY' };
    }

    const idemKey = `${userId}|${agendaId}|${tanggal}|${jam}`;
    if (idempotencyKeys.has(idemKey)) {
      return { sent: false, reason: 'DUPLICATE_IDEMPOTENT' };
    }

    const res = await sendWithRetry(nomor, isi, tombol);
    if (res.ok) {
      idempotencyKeys.add(idemKey);
      dailySentCount.set(countKey, (dailySentCount.get(countKey) || 0) + 1);
      appendLog({ user_id: userId, agenda_id: agendaId, jam, status: 'TERKIRIM', biaya: res.biaya });
      return { sent: true, reason: 'SENT', attempts: res.attempts };
    }

    appendLog({ user_id: userId, agenda_id: agendaId, jam, status: 'GAGAL', error: res.error });
    return { sent: false, reason: 'FAILED_AFTER_RETRIES', attempts: res.attempts, error: res.error };
  }

  /**
   * Jalankan 1 batch pengiriman (mis. run 06:45 untuk semua user).
   * Jika tingkat gagal > 20% (alertFailureRate), otomatis kirim alert ke nomor founder.
   */
  async function runBatch(tasks) {
    let attempted = 0;
    let sent = 0;
    let failed = 0;
    const results = [];

    for (const task of tasks) {
      const r = await dispatchSingle(task);
      results.push(r);
      if (r.reason === 'SENT') {
        attempted += 1;
        sent += 1;
      } else if (r.reason === 'FAILED_AFTER_RETRIES') {
        attempted += 1;
        failed += 1;
      }
    }

    const failureRate = attempted > 0 ? failed / attempted : 0;
    let founderAlertSent = false;
    if (attempted > 0 && failureRate > alertFailureRate && founderPhone) {
      const pct = Math.round(failureRate * 100);
      const alertText = `⚠️ ALERT FOUNDER: ${failed}/${attempted} (${pct}%) pengiriman WA gagal dalam 1 run. Cek tab Log di Google Sheets.`;
      const alertButtons = [
        { label: '✅ Sudah dicek', payload: `DONE:founder_alert:${tasks[0]?.tanggal || ''}` },
        { label: '⏰ Ingatkan lagi', payload: `SNOOZE:founder_alert:${tasks[0]?.tanggal || ''}` },
        { label: '🔕 Tutup alert', payload: `STOP:founder:${tasks[0]?.tanggal || ''}` },
      ];
      try {
        await provider.kirimPesan(founderPhone, alertText, alertButtons);
        founderAlertSent = true;
        appendLog({
          user_id: 'founder',
          agenda_id: 'alert_failure_rate',
          jam: tasks[0]?.jam || '06:45',
          status: 'ALERT_FOUNDER',
          error: `${failed}/${attempted} gagal (${pct}%)`,
        });
      } catch {
        // Jangan crash batch bila alert founder gagal
      }
    }

    return { attempted, sent, failed, failureRate, founderAlertSent, results };
  }

  /**
   * S2 Helper: jalankan rencana pengiriman 1 hari penuh untuk 1 user dengan banyak agenda (>3 slot digabung).
   */
  async function runDayForUser({ userId, nomor, sendDateIso, events }) {
    const plan = planDailySlotBatches(events, { maxMessagesPerDay: 3 });
    const sentMessages = [];
    for (const batch of plan.batches) {
      const msg = formatWhatsAppMessage({
        events: batch.events,
        sendDateIso,
        slotTime: batch.slotTime,
        userId,
      });
      const allowSpecialTime = batch.events.some((e) => e.id === 'ti_kong' || e.id === 'ceng_beng')
        || batch.slotTime === '22:30'
        || batch.slotTime === '05:30';
      const r = await dispatchSingle({
        userId,
        nomor,
        agendaId: msg.agendaKey,
        tanggal: sendDateIso,
        jam: batch.slotTime,
        isi: msg.text,
        tombol: msg.buttons,
        allowSpecialTime,
      });
      if (r.sent) {
        sentMessages.push({
          slotTime: batch.slotTime,
          eventIds: batch.events.map((e) => e.id),
          mergedTitle: buildMergedAgendaTitle(batch.events),
          message: msg,
        });
      }
    }
    return { plan, sentMessages };
  }

  return {
    dispatchSingle,
    runBatch,
    runDayForUser,
    handleWebhookPayload,
    handleIncomingWebhook,
    getStatusRow: (userId, tanggal) => ({ ...getOrCreateStatus(userId, tanggal) }),
    getLogRows: () => [...logRows], // Append-only snapshot
  };
}
