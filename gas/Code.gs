/**
 * gas/Code.gs — PENGIRIM BODOL (Google Sheets + Google Apps Script, PLAN.md Fase 3)
 *
 * SATU SUMBER KEBENARAN:
 * - Seluruh logika kalender lunar, penggabungan agenda (S2), dan naskah pesan per slot (S1)
 *   dihitung di JS (events.js + family.js + schedule-generator.js) dan ditempel ke tab `Agenda`.
 * - File ini HANYA bertugas:
 *   baca tab Agenda (filter tanggal_kirim + jam_slot + user_id) -> cek Status ->
 *   kirim isi_pesan apa adanya -> appendRow ke Log (append-only).
 * - TIDAK ada penyusunan teks pesan, TIDAK ada prefix, TIDAK ada penggabungan di sini.
 */

var TZ_SEND = 'Asia/Jakarta';
var MAX_MESSAGES_PER_DAY = 3;
var MAX_RETRIES = 3;
var ALERT_FAILURE_RATE = 0.2;
var OWN_TRIGGER_HANDLERS = [
  'runSlot0530',
  'runSlot0700',
  'runSlot1300',
  'runSlot1700',
  'runSlot2230',
  'runSnoozeCheck'
];

// =========================================================================
// 1. SETUP TAB GOOGLE SHEETS (SCHEMA AGENDA 15 KOLOM + STATUS + LOG + USERS)
// =========================================================================
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var schemas = {
    Agenda: [
      'tanggal_kirim', 'jam_slot', 'user_id', 'agenda_key', 'judul', 'isi_pesan',
      'btn1_label', 'btn1_payload', 'btn2_label', 'btn2_payload', 'btn3_label', 'btn3_payload',
      'khusus_malam', 'sumber', 'aktif'
    ],
    Users: ['user_id', 'nama', 'nomor_wa', 'mode', 'aktif'],
    Status: ['user_id', 'tanggal', 'stop_hari_ini', 'sudah_selesai', 'snooze_until', 'snooze_count', 'last_user_reply_ts', 'snooze_agenda_key'],
    Log: ['timestamp', 'user_id', 'agenda_id', 'jam', 'status', 'provider', 'error', 'biaya']
  };

  Object.keys(schemas).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(schemas[name]);
      sh.setFrozenRows(1);
    }
  });
}

// =========================================================================
// 2. PASANG TRIGGER: 05:30, 07:00, 13:00, 17:00, 22:30 + SNOOZE TIAP 15 MENIT
//    HANYA menghapus trigger milik fungsi proyek ini (tidak menyentuh fungsi lain).
// =========================================================================
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (OWN_TRIGGER_HANDLERS.indexOf(t.getHandlerFunction()) !== -1) {
      ScriptApp.deleteTrigger(t);
    }
  });

  ScriptApp.newTrigger('runSlot0530').timeBased().inTimezone(TZ_SEND).atHour(5).nearMinute(30).everyDays(1).create();
  ScriptApp.newTrigger('runSlot0700').timeBased().inTimezone(TZ_SEND).atHour(7).nearMinute(0).everyDays(1).create();
  ScriptApp.newTrigger('runSlot1300').timeBased().inTimezone(TZ_SEND).atHour(13).nearMinute(0).everyDays(1).create();
  ScriptApp.newTrigger('runSlot1700').timeBased().inTimezone(TZ_SEND).atHour(17).nearMinute(0).everyDays(1).create();
  ScriptApp.newTrigger('runSlot2230').timeBased().inTimezone(TZ_SEND).atHour(22).nearMinute(30).everyDays(1).create();
  ScriptApp.newTrigger('runSnoozeCheck').timeBased().everyMinutes(15).create();
}

function runSlot0530() { runScheduledSlot_('05:30'); }
function runSlot0700() { runScheduledSlot_('07:00'); }
function runSlot1300() { runScheduledSlot_('13:00'); }
function runSlot1700() { runScheduledSlot_('17:00'); }
function runSlot2230() { runScheduledSlot_('22:30'); }

// =========================================================================
// 3. ABSTRAKSI PROVIDER TUNGGAL (6.7): kirimPesan(nomor, isi, tombol, opts)
//    - Pilot    : Fonnte
//    - Produksi : Meta Cloud API
//      * Di luar jendela 24 jam -> WAJIB type:'template' (quick_reply)
//      * Di dalam jendela 24 jam -> type:'interactive' (button)
// =========================================================================
function kirimPesan(nomor, isi, tombol, opts) {
  if (!tombol || tombol.length !== 3) {
    throw new Error('Setiap pesan WAJIB memiliki tepat 3 tombol quick reply.');
  }
  var options = opts || {};
  var props = PropertiesService.getScriptProperties();
  var provider = (props.getProperty('PROVIDER') || 'fonnte').toLowerCase();

  if (provider === 'meta') {
    var token = props.getProperty('META_TOKEN');
    var phoneId = props.getProperty('META_PHONE_ID');
    var templateName = props.getProperty('META_TEMPLATE_NAME') || 'pengingat_kalender_imlek';
    var url = 'https://graph.facebook.com/v21.0/' + phoneId + '/messages';

    var payload = options.inside24hWindow
      ? {
        messaging_product: 'whatsapp',
        to: String(nomor),
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text: String(isi) },
          action: {
            buttons: tombol.map(function (b) {
              return { type: 'reply', reply: { id: String(b.payload), title: String(b.label).slice(0, 20) } };
            })
          }
        }
      }
      : {
        messaging_product: 'whatsapp',
        to: String(nomor),
        type: 'template',
        template: {
          name: templateName,
          language: { code: 'id' },
          components: [
            {
              type: 'body',
              parameters: [{ type: 'text', text: sanitizeMetaTemplateParam_(isi) }]
            }
          ].concat(tombol.map(function (b, idx) {
            return {
              type: 'button',
              sub_type: 'quick_reply',
              index: String(idx),
              parameters: [{ type: 'payload', payload: String(b.payload) }]
            };
          }))
        }
      };

    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    if (res.getResponseCode() >= 300) {
      throw new Error('Meta Cloud API HTTP ' + res.getResponseCode() + ': ' + res.getContentText());
    }
    return { ok: true, provider: 'meta_cloud', biaya: options.inside24hWindow ? 0 : 350 };
  }

  // Default Pilot: Fonnte
  var fonnteToken = props.getProperty('FONNTE_TOKEN');
  var buttonHint = '\n\nBalas cepat:\n' + tombol.map(function (b, idx) {
    return (idx + 1) + '. ' + b.label;
  }).join('\n');
  var fRes = UrlFetchApp.fetch('https://api.fonnte.com/send', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: fonnteToken },
    payload: JSON.stringify({
      target: String(nomor),
      message: String(isi) + buttonHint,
      countryCode: '62'
    }),
    muteHttpExceptions: true
  });
  if (fRes.getResponseCode() >= 300) {
    throw new Error('Fonnte HTTP ' + fRes.getResponseCode() + ': ' + fRes.getContentText());
  }
  return { ok: true, provider: 'fonnte', biaya: 0 };
}

// =========================================================================
// 4. PENGIRIM BODOL: BACA AGENDA -> CEK STATUS -> KIRIM APA ADANYA -> APPEND LOG
// =========================================================================
function runScheduledSlot_(slotTime) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var todayIso = Utilities.formatDate(new Date(), TZ_SEND, 'yyyy-MM-dd');
  var agendaRows = readTable_(ss.getSheetByName('Agenda')).filter(function (r) {
    return String(r.tanggal_kirim).slice(0, 10) === todayIso
      && String(r.jam_slot).trim() === slotTime
      && String(r.aktif).toLowerCase() !== 'false';
  });
  if (agendaRows.length === 0) return;

  var usersById = indexUsersById_(readTable_(ss.getSheetByName('Users')));
  var statusSheet = ss.getSheetByName('Status');
  var logSheet = ss.getSheetByName('Log');
  var existingLogs = readTable_(logSheet);

  var attempted = 0;
  var failed = 0;

  agendaRows.forEach(function (row) {
    var user = usersById[String(row.user_id)];
    if (!user || String(user.aktif).toLowerCase() === 'false') return;

    var khususMalam = row.khusus_malam === true || String(row.khusus_malam).toLowerCase() === 'true';
    if (!khususMalam && (slotTime < '06:00' || slotTime > '21:00')) return;

    var st = getStatusRow_(statusSheet, user.user_id, todayIso);
    if (st.sudah_selesai || st.stop_hari_ini) return;
    if (st.snooze_until && slotTime < st.snooze_until) return;

    // Maks 3 pesan/user/hari
    var sentToday = existingLogs.filter(function (l) {
      return String(l.user_id) === String(user.user_id)
        && String(l.timestamp).slice(0, 10) === todayIso
        && l.status === 'TERKIRIM';
    }).length;
    if (sentToday >= MAX_MESSAGES_PER_DAY) return;

    // Idempotensi (user_id, agenda_key, tanggal, jam_slot)
    var alreadySent = existingLogs.some(function (l) {
      return String(l.user_id) === String(user.user_id)
        && String(l.agenda_id) === String(row.agenda_key)
        && String(l.timestamp).slice(0, 10) === todayIso
        && String(l.jam) === slotTime
        && l.status === 'TERKIRIM';
    });
    if (alreadySent) return;

    var tombol = [
      { label: row.btn1_label, payload: row.btn1_payload },
      { label: row.btn2_label, payload: row.btn2_payload },
      { label: row.btn3_label, payload: row.btn3_payload }
    ];
    // Cari last_user_reply_ts terbaru LINTAS tanggal (bukan hanya baris hari ini) agar hemat biaya template
    var inside24h = isInside24hWindow_(getLatestUserReplyTs_(statusSheet, user.user_id));

    attempted += 1;
    var result = sendWithRetry_(user.nomor_wa, row.isi_pesan, tombol, { inside24hWindow: inside24h });
    var ts = Utilities.formatDate(new Date(), TZ_SEND, "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
    // LOG APPEND-ONLY
    logSheet.appendRow([
      ts,
      user.user_id,
      row.agenda_key,
      slotTime,
      result.ok ? 'TERKIRIM' : 'GAGAL',
      result.provider || '',
      result.error || '',
      result.biaya || 0
    ]);
    if (!result.ok) failed += 1;
  });

  // Alert founder jika gagal > 20% dalam 1 run
  if (attempted > 0 && (failed / attempted) > ALERT_FAILURE_RATE) {
    var founderPhone = PropertiesService.getScriptProperties().getProperty('FOUNDER_PHONE');
    if (founderPhone) {
      var pct = Math.round((failed / attempted) * 100);
      kirimPesan(
        founderPhone,
        '⚠️ ALERT FOUNDER: ' + failed + '/' + attempted + ' (' + pct + '%) pengiriman WA gagal pada slot ' + slotTime + ' WIB. Cek tab Log.',
        [
          { label: '✅ Sudah dicek', payload: 'DONE:founder_alert:' + todayIso },
          { label: '⏰ Ingatkan lagi', payload: 'SNOOZE:founder_alert:' + todayIso },
          { label: '🔕 Tutup alert', payload: 'STOP:founder:' + todayIso }
        ],
        { inside24hWindow: false }
      );
    }
  }
}

/**
 * Trigger tiap 15 menit: jalankan ulang agenda yang ditunda (SNOOZE 1 jam) sesuai snooze_agenda_key.
 */
function runSnoozeCheck() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var now = new Date();
  var todayIso = Utilities.formatDate(now, TZ_SEND, 'yyyy-MM-dd');
  var nowHHMM = Utilities.formatDate(now, TZ_SEND, 'HH:mm');
  if (nowHHMM < '06:00' || nowHHMM > '21:00') return;

  var statusSheet = ss.getSheetByName('Status');
  var statusData = statusSheet.getDataRange().getValues();
  if (statusData.length < 2) return;

  var usersById = indexUsersById_(readTable_(ss.getSheetByName('Users')));
  var agendasToday = readTable_(ss.getSheetByName('Agenda')).filter(function (r) {
    return String(r.tanggal_kirim).slice(0, 10) === todayIso && String(r.aktif).toLowerCase() !== 'false';
  });
  var logSheet = ss.getSheetByName('Log');
  var existingLogs = readTable_(logSheet);

  for (var i = 1; i < statusData.length; i++) {
    var userId = String(statusData[i][0]);
    var tanggal = String(statusData[i][1]).slice(0, 10);
    var stop = statusData[i][2] === true || String(statusData[i][2]).toLowerCase() === 'true';
    var done = statusData[i][3] === true || String(statusData[i][3]).toLowerCase() === 'true';
    var snoozeUntil = String(statusData[i][4] || '').trim();
    var snoozeAgendaKey = String(statusData[i][7] || '').trim();
    if (tanggal !== todayIso || stop || done || !snoozeUntil || nowHHMM < snoozeUntil) continue;

    var user = usersById[userId];
    var userAgendas = agendasToday.filter(function (a) { return String(a.user_id) === userId; });
    // Cocokkan berdasarkan snooze_agenda_key yang tersimpan (jangan asal ambil baris pertama)
    var row = snoozeAgendaKey
      ? userAgendas.filter(function (a) { return String(a.agenda_key) === snoozeAgendaKey; })[0]
      : userAgendas[0];
    if (!user || !row) {
      statusSheet.getRange(i + 1, 5).setValue('');
      statusSheet.getRange(i + 1, 8).setValue('');
      continue;
    }

    var sentToday = existingLogs.filter(function (l) {
      return String(l.user_id) === userId && String(l.timestamp).slice(0, 10) === todayIso && l.status === 'TERKIRIM';
    }).length;
    if (sentToday >= MAX_MESSAGES_PER_DAY) {
      statusSheet.getRange(i + 1, 5).setValue('');
      statusSheet.getRange(i + 1, 8).setValue('');
      continue;
    }

    var tombol = [
      { label: row.btn1_label, payload: row.btn1_payload },
      { label: row.btn2_label, payload: row.btn2_payload },
      { label: row.btn3_label, payload: row.btn3_payload }
    ];
    var inside24h = isInside24hWindow_(getLatestUserReplyTs_(statusSheet, userId));
    var res = sendWithRetry_(user.nomor_wa, row.isi_pesan, tombol, { inside24hWindow: inside24h });
    var ts = Utilities.formatDate(new Date(), TZ_SEND, "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
    logSheet.appendRow([ts, userId, row.agenda_key, 'SNOOZE:' + snoozeUntil, res.ok ? 'TERKIRIM' : 'GAGAL', res.provider || '', res.error || '', res.biaya || 0]);
    statusSheet.getRange(i + 1, 5).setValue('');
    statusSheet.getRange(i + 1, 8).setValue('');
  }
}

function sendWithRetry_(nomor, isi, tombol, opts) {
  var lastErr = '';
  for (var i = 1; i <= MAX_RETRIES; i++) {
    try {
      return kirimPesan(nomor, isi, tombol, opts);
    } catch (err) {
      lastErr = err.message || String(err);
      Utilities.sleep(1500 * i);
    }
  }
  return { ok: false, provider: '', error: lastErr, biaya: 0 };
}

// =========================================================================
// 5. WEBHOOK (FONNTE & META CLOUD API) — PETAKAN NOMOR PENGIRIM -> USER_ID
//    TIDAK PERNAH DEFAULT KE 'ibu'!
// =========================================================================
function doGet(e) {
  // Verifikasi webhook Meta Cloud API (GET hub.verify_token & hub.challenge)
  var mode = e && e.parameter ? e.parameter['hub.mode'] : '';
  var token = e && e.parameter ? e.parameter['hub.verify_token'] : '';
  var challenge = e && e.parameter ? e.parameter['hub.challenge'] : '';
  var expected = PropertiesService.getScriptProperties().getProperty('META_VERIFY_TOKEN') || '';
  if (mode === 'subscribe' && expected && token === expected) {
    return ContentService.createTextOutput(challenge);
  }
  return ContentService.createTextOutput('Kalender Imlek WA Webhook Aktif');
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    var extracted = extractWebhookMessage_(body);
    if (!extracted.phone) {
      return jsonOut_({ ok: false, error: 'NO_SENDER_PHONE' });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var users = readTable_(ss.getSheetByName('Users'));
    var matchedUser = findUserByPhone_(users, extracted.phone);
    if (!matchedUser) {
      return jsonOut_({ ok: false, error: 'UNKNOWN_SENDER_PHONE', phone: extracted.phone });
    }

    var parsed = parseActionFromText_(extracted.message);
    if (!parsed.action) {
      return jsonOut_({ ok: false, error: 'UNRECOGNIZED_MESSAGE', user_id: matchedUser.user_id });
    }

    var todayIso = Utilities.formatDate(new Date(), TZ_SEND, 'yyyy-MM-dd');
    var dateIso = parsed.dateIso || todayIso;
    upsertStatusAction_(ss.getSheetByName('Status'), matchedUser.user_id, dateIso, parsed.action, parsed.agendaKey);

    return jsonOut_({ ok: true, user_id: matchedUser.user_id, action: parsed.action, tanggal: dateIso, source: extracted.source });
  } catch (err) {
    return jsonOut_({ ok: false, error: err.message });
  }
}

function extractWebhookMessage_(body) {
  // Format Meta Cloud API
  var metaMsg = body && body.entry && body.entry[0] && body.entry[0].changes && body.entry[0].changes[0]
    && body.entry[0].changes[0].value && body.entry[0].changes[0].value.messages
    && body.entry[0].changes[0].value.messages[0];
  if (metaMsg) {
    var text = (metaMsg.interactive && metaMsg.interactive.button_reply && metaMsg.interactive.button_reply.id)
      || (metaMsg.button && metaMsg.button.payload)
      || (metaMsg.text && metaMsg.text.body)
      || '';
    return { source: 'meta', phone: normalizePhone_(metaMsg.from), message: text };
  }
  // Format Fonnte
  if (body && (body.sender || body.pengirim || body.device)) {
    return {
      source: 'fonnte',
      phone: normalizePhone_(body.sender || body.pengirim),
      message: body.payload || body.button_id || body.message || ''
    };
  }
  return { source: 'unknown', phone: '', message: '' };
}

function parseActionFromText_(raw) {
  var str = String(raw || '').trim();
  var parts = str.split(':');
  var head = (parts[0] || '').toUpperCase();
  if (['DONE', 'SNOOZE', 'STOP', 'REMIND_CHILD'].indexOf(head) !== -1 && parts.length >= 3) {
    return { action: head, agendaKey: parts[1] || '', dateIso: parts[2] };
  }
  var low = str.toLowerCase();
  if (low === '1' || low.indexOf('sudah') !== -1) return { action: 'DONE', agendaKey: '', dateIso: '' };
  if (low === '2' || low.indexOf('nanti') !== -1 || low.indexOf('snooze') !== -1) return { action: 'SNOOZE', agendaKey: '', dateIso: '' };
  if (low === '3' || low.indexOf('stop') !== -1) return { action: 'STOP', agendaKey: '', dateIso: '' };
  return { action: '', agendaKey: '', dateIso: '' };
}

function upsertStatusAction_(sheet, userId, dateIso, action, agendaKey) {
  var data = sheet.getDataRange().getValues();
  var rowIndex = -1;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(userId) && String(data[i][1]).slice(0, 10) === dateIso) {
      rowIndex = i + 1;
      break;
    }
  }
  var nowTs = new Date().toISOString();
  if (rowIndex === -1) {
    sheet.appendRow([userId, dateIso, false, false, '', 0, nowTs, '']);
    rowIndex = sheet.getLastRow();
  } else {
    sheet.getRange(rowIndex, 7).setValue(nowTs);
  }
  if (action === 'DONE') {
    sheet.getRange(rowIndex, 4).setValue(true);
  } else if (action === 'STOP') {
    sheet.getRange(rowIndex, 3).setValue(true);
  } else if (action === 'SNOOZE') {
    var count = Number(sheet.getRange(rowIndex, 6).getValue() || 0);
    if (count < 2) {
      var nextHour = Utilities.formatDate(new Date(Date.now() + 3600000), TZ_SEND, 'HH:mm');
      sheet.getRange(rowIndex, 5).setValue(nextHour);
      sheet.getRange(rowIndex, 6).setValue(count + 1);
      if (agendaKey) {
        sheet.getRange(rowIndex, 8).setValue(agendaKey);
      }
    }
  }
}

/**
 * Normalisasi parameter template Meta (tanpa newline, tab, atau >2 spasi beruntun).
 */
function sanitizeMetaTemplateParam_(text) {
  return String(text || '')
    .replace(/\r?\n+/g, ' • ')
    .replace(/\t+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
}

/**
 * Cari timestamp balasan user terbaru LINTAS tanggal di tab Status (bukan hanya hari ini),
 * sehingga balasan tadi malam tetap membuka jendela gratis 24 jam pagi ini.
 */
function getLatestUserReplyTs_(statusSheet, userId) {
  var rows = readTable_(statusSheet);
  var latestMs = 0;
  var latestTs = '';
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].user_id) !== String(userId)) continue;
    var ts = rows[i].last_user_reply_ts;
    if (!ts) continue;
    var ms = new Date(ts).getTime();
    if (!isNaN(ms) && ms > latestMs) {
      latestMs = ms;
      latestTs = ts;
    }
  }
  return latestTs;
}

function isInside24hWindow_(lastReplyTs) {
  if (!lastReplyTs) return false;
  var ms = new Date(lastReplyTs).getTime();
  if (isNaN(ms)) return false;
  return (Date.now() - ms) < (24 * 60 * 60 * 1000);
}

function normalizePhone_(raw) {
  var digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.indexOf('0') === 0) return '62' + digits.slice(1);
  return digits;
}

function findUserByPhone_(users, normalizedPhone) {
  for (var i = 0; i < users.length; i++) {
    if (normalizePhone_(users[i].nomor_wa) === normalizedPhone) return users[i];
  }
  return null;
}

function indexUsersById_(users) {
  var map = {};
  users.forEach(function (u) { map[String(u.user_id)] = u; });
  return map;
}

function getStatusRow_(sheet, userId, dateIso) {
  var rows = readTable_(sheet);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].user_id) === String(userId) && String(rows[i].tanggal).slice(0, 10) === dateIso) {
      return {
        stop_hari_ini: rows[i].stop_hari_ini === true || String(rows[i].stop_hari_ini).toLowerCase() === 'true',
        sudah_selesai: rows[i].sudah_selesai === true || String(rows[i].sudah_selesai).toLowerCase() === 'true',
        snooze_until: String(rows[i].snooze_until || ''),
        snooze_count: Number(rows[i].snooze_count || 0),
        last_user_reply_ts: rows[i].last_user_reply_ts || ''
      };
    }
  }
  return { stop_hari_ini: false, sudah_selesai: false, snooze_until: '', snooze_count: 0, last_user_reply_ts: '' };
}

function readTable_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getDataRange().getValues();
  var headers = values[0];
  return values.slice(1).map(function (row) {
    var obj = {};
    headers.forEach(function (h, idx) { obj[h] = row[idx]; });
    return obj;
  });
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
