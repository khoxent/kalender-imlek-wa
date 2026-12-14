/**
 * gas/Code.gs — Backend Google Sheets + Google Apps Script (PLAN.md Fase 3)
 * Arsitektur tetap: Google Sheets + Apps Script (tanpa server luar).
 *
 * Cara pakai singkat (detail klik-per-klik ada di SETUP.md):
 * 1. Buka Google Sheets baru -> Extensions -> Apps Script -> tempel file ini.
 * 2. Jalankan fungsi setupSheets() sekali untuk membuat tab Agenda, Keluarga, Status, Log, Config.
 * 3. Isi Script Properties (Settings -> Script Properties):
 *    - PROVIDER       : "fonnte" (pilot) atau "meta" (produksi Cloud API)
 *    - FONNTE_TOKEN   : token Fonnte Anda (bila pilot Fonnte)
 *    - META_TOKEN     : access token Meta Cloud API (bila produksi Meta)
 *    - META_PHONE_ID  : Phone Number ID Meta (bila produksi Meta)
 *    - FOUNDER_PHONE  : nomor WA founder format 628xxx (untuk alert gagal >20%)
 * 4. Jalankan fungsi installTriggers() sekali untuk memasang jadwal 06:45, 13:00, 17:00, 22:30 WIB.
 * 5. Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone) -> salin URL webhook.
 */

var TZ_SEND = 'Asia/Jakarta';
var MAX_MESSAGES_PER_DAY = 3;
var MAX_RETRIES = 3;
var ALERT_FAILURE_RATE = 0.2;

// =========================================================================
// 1. SETUP TAB GOOGLE SHEETS (SCHEMA PLAN.md 5.6 & 6.6)
// =========================================================================
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var schemas = {
    Agenda: ['tanggal_kirim', 'agenda_id', 'nama_agenda', 'jam_slot', 'perlengkapan', 'khusus_malam', 'aktif'],
    Keluarga: [
      'id', 'user_id', 'nama', 'hubungan', 'jenis', 'bulan_lunar', 'hari_lunar',
      'bulan_masehi', 'hari_masehi', 'tahun_lahir', 'tahun_wafat', 'tanggal_wafat_masehi',
      'leap_policy', 'usia_tionghoa', 'penerima', 'nomor_wa', 'perkiraan', 'catatan_sesaji', 'aktif'
    ],
    Status: ['user_id', 'tanggal', 'stop_hari_ini', 'sudah_selesai', 'snooze_until', 'snooze_count'],
    Log: ['timestamp', 'user_id', 'agenda_id', 'jam', 'status', 'provider', 'error', 'biaya'],
    Users: ['user_id', 'nama', 'nomor_wa', 'mode', 'aktif']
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
// 2. PASANG TRIGGER HARIAN (6.1: 06:45, 13:00, 17:00, 22:30 WIB)
// =========================================================================
function installTriggers() {
  // Hapus trigger lama milik proyek ini agar tidak dobel
  ScriptApp.getProjectTriggers().forEach(function (t) {
    ScriptApp.deleteTrigger(t);
  });

  ScriptApp.newTrigger('runDaily0645').timeBased().inTimezone(TZ_SEND).atHour(6).nearMinute(45).everyDays(1).create();
  ScriptApp.newTrigger('runDaily1300').timeBased().inTimezone(TZ_SEND).atHour(13).nearMinute(0).everyDays(1).create();
  ScriptApp.newTrigger('runDaily1700').timeBased().inTimezone(TZ_SEND).atHour(17).nearMinute(0).everyDays(1).create();
  ScriptApp.newTrigger('runNight2230').timeBased().inTimezone(TZ_SEND).atHour(22).nearMinute(30).everyDays(1).create();
}

function runDaily0645() { runScheduledSlot_('06:45', false); }
function runDaily1300() { runScheduledSlot_('13:00', false); }
function runDaily1700() { runScheduledSlot_('17:00', false); }
function runNight2230() { runScheduledSlot_('22:30', true); }

// =========================================================================
// 3. ABSTRAKSI PROVIDER TUNGGAL (6.7): kirimPesan(nomor, isi, tombol)
//    Logika pengingat TIDAK BOLEH tahu provider mana yang dipakai.
// =========================================================================
function kirimPesan(nomor, isi, tombol) {
  if (!tombol || tombol.length !== 3) {
    throw new Error('Setiap pesan WAJIB memiliki tepat 3 tombol quick reply.');
  }
  var props = PropertiesService.getScriptProperties();
  var provider = (props.getProperty('PROVIDER') || 'fonnte').toLowerCase();

  if (provider === 'meta') {
    var token = props.getProperty('META_TOKEN');
    var phoneId = props.getProperty('META_PHONE_ID');
    var url = 'https://graph.facebook.com/v21.0/' + phoneId + '/messages';
    var payload = {
      messaging_product: 'whatsapp',
      to: String(nomor),
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: isi },
        action: {
          buttons: tombol.map(function (b) {
            return { type: 'reply', reply: { id: b.payload, title: String(b.label).slice(0, 20) } };
          })
        }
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
    return { ok: true, provider: 'meta_cloud', biaya: 350 };
  }

  // Default Pilot: Fonnte
  var fonnteToken = props.getProperty('FONNTE_TOKEN');
  var buttonText = '\n\nBalas cepat:\n' + tombol.map(function (b, idx) {
    return (idx + 1) + '. ' + b.label;
  }).join('\n');
  var fRes = UrlFetchApp.fetch('https://api.fonnte.com/send', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: fonnteToken },
    payload: JSON.stringify({
      target: String(nomor),
      message: isi + buttonText,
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
// 4. ALUR PENGIRIMAN HARIAN + IDEMPOTENSI + RETRY 3x + ALERT FOUNDER >20%
//    LOG APPEND-ONLY (HANYA appendRow, TIDAK PERNAH HAPUS LOG)
// =========================================================================
function runScheduledSlot_(slotTime, allowSpecialTime) {
  if (!isAllowedQuietHours_(slotTime, allowSpecialTime)) return;

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var todayIso = Utilities.formatDate(new Date(), TZ_SEND, 'yyyy-MM-dd');
  var users = readTable_(ss.getSheetByName('Users')).filter(function (u) { return String(u.aktif).toLowerCase() !== 'false'; });
  var agendasToday = readTable_(ss.getSheetByName('Agenda')).filter(function (a) {
    return String(a.tanggal_kirim).slice(0, 10) === todayIso
      && String(a.aktif).toLowerCase() !== 'false'
      && String(a.jam_slot).indexOf(slotTime) !== -1;
  });

  if (agendasToday.length === 0 || users.length === 0) return;

  var logSheet = ss.getSheetByName('Log');
  var existingLogs = readTable_(logSheet);
  var statusSheet = ss.getSheetByName('Status');

  var attempted = 0;
  var failed = 0;

  users.forEach(function (user) {
    var st = getStatusRow_(statusSheet, user.user_id, todayIso);
    if (st.sudah_selesai || st.stop_hari_ini) return;
    if (st.snooze_until && slotTime < st.snooze_until) return;

    // Maks 3 pesan/user/hari
    var sentToday = existingLogs.filter(function (l) {
      return l.user_id === user.user_id
        && String(l.timestamp).slice(0, 10) === todayIso
        && l.status === 'TERKIRIM';
    }).length;
    if (sentToday >= MAX_MESSAGES_PER_DAY) return;

    // Gabung semua agenda di slot ini jadi 1 pesan
    var agendaKey = agendasToday.map(function (a) { return a.agenda_id; }).sort().join('+');
    var alreadySentKey = existingLogs.some(function (l) {
      return l.user_id === user.user_id
        && l.agenda_id === agendaKey
        && String(l.timestamp).slice(0, 10) === todayIso
        && l.jam === slotTime
        && l.status === 'TERKIRIM';
    });
    if (alreadySentKey) return; // Idempoten

    var titles = agendasToday.map(function (a) { return a.nama_agenda; }).join(' + ');
    var prep = agendasToday.map(function (a) { return a.perlengkapan; }).filter(Boolean).join(' ');
    var prefix = slotTime === '17:00' ? '🌇 Sore Bu, pengingat terakhir hari ini: '
      : slotTime === '13:00' ? '☀️ Selamat siang, Bu. Pengingat hari ini: '
      : slotTime === '22:30' ? '🌙 Bu, sebentar lagi tengah malam: '
      : '🌅 Selamat pagi, Bu. Hari ini ';
    var isi = prefix + '*' + titles + '*.\n\nPerlengkapan: ' + prep;
    var tombol = [
      { label: '✅ Sudah sembahyang', payload: 'DONE:' + agendaKey + ':' + todayIso },
      { label: '⏰ Nanti 1 jam', payload: 'SNOOZE:' + agendaKey + ':' + todayIso },
      { label: '🔕 Stop hari ini', payload: 'STOP:' + user.user_id + ':' + todayIso }
    ];

    attempted += 1;
    var result = sendWithRetry_(user.nomor_wa, isi, tombol);
    var ts = Utilities.formatDate(new Date(), TZ_SEND, "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
    // LOG APPEND-ONLY
    logSheet.appendRow([
      ts,
      user.user_id,
      agendaKey,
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
        '⚠️ ALERT FOUNDER: ' + failed + '/' + attempted + ' (' + pct + '%) pengiriman WA gagal pada run ' + slotTime + ' WIB. Cek tab Log di Google Sheets.',
        [
          { label: '✅ Sudah dicek', payload: 'DONE:founder_alert:' + todayIso },
          { label: '⏰ Ingatkan lagi', payload: 'SNOOZE:founder_alert:' + todayIso },
          { label: '🔕 Tutup alert', payload: 'STOP:founder:' + todayIso }
        ]
      );
    }
  }
}

function sendWithRetry_(nomor, isi, tombol) {
  var lastErr = '';
  for (var i = 1; i <= MAX_RETRIES; i++) {
    try {
      return kirimPesan(nomor, isi, tombol);
    } catch (err) {
      lastErr = err.message || String(err);
      Utilities.sleep(1500 * i);
    }
  }
  return { ok: false, provider: '', error: lastErr, biaya: 0 };
}

function isAllowedQuietHours_(slotTime, allowSpecialTime) {
  if (allowSpecialTime) return true;
  return slotTime >= '06:00' && slotTime <= '21:00';
}

// =========================================================================
// 5. WEBHOOK BALASAN USER (DONE / SNOOZE / STOP)
// =========================================================================
function doPost(e) {
  try {
    var body = JSON.parse(e.postData.contents || '{}');
    var payload = body.payload || body.button_id || body.message || '';
    var parts = String(payload).trim().split(':');
    var action = (parts[0] || '').toUpperCase();
    var targetId = parts[1] || '';
    var dateIso = parts[2] || Utilities.formatDate(new Date(), TZ_SEND, 'yyyy-MM-dd');
    var userId = action === 'STOP' ? targetId : (body.user_id || body.sender || 'ibu');

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var statusSheet = ss.getSheetByName('Status');
    upsertStatusAction_(statusSheet, userId, dateIso, action);

    return ContentService.createTextOutput(JSON.stringify({ ok: true, action: action }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function upsertStatusAction_(sheet, userId, dateIso, action) {
  var data = sheet.getDataRange().getValues();
  var rowIndex = -1;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(userId) && String(data[i][1]).slice(0, 10) === dateIso) {
      rowIndex = i + 1;
      break;
    }
  }
  if (rowIndex === -1) {
    sheet.appendRow([userId, dateIso, false, false, '', 0]);
    rowIndex = sheet.getLastRow();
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
    }
  }
}

function getStatusRow_(sheet, userId, dateIso) {
  var rows = readTable_(sheet);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].user_id) === String(userId) && String(rows[i].tanggal).slice(0, 10) === dateIso) {
      return {
        stop_hari_ini: rows[i].stop_hari_ini === true || String(rows[i].stop_hari_ini).toLowerCase() === 'true',
        sudah_selesai: rows[i].sudah_selesai === true || String(rows[i].sudah_selesai).toLowerCase() === 'true',
        snooze_until: String(rows[i].snooze_until || ''),
        snooze_count: Number(rows[i].snooze_count || 0)
      };
    }
  }
  return { stop_hari_ini: false, sudah_selesai: false, snooze_until: '', snooze_count: 0 };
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
