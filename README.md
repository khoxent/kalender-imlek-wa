# ImlekKu — Kerangka Backend SaaS Kalender China + Meta WhatsApp Cloud API

Kerangka backend TypeScript (Node 22+) untuk aplikasi web (PWA) Kalender China / Imlek dengan notifikasi **WhatsApp Cloud API Resmi (Meta)** pada slot **07:00, 13:00, 17:00** serta tombol interaktif **Stop Notif Hari Ini**.

## Struktur Folder
- `db/schema.sql` — Skema PostgreSQL multi-user (`users`, `wa_recipients`, `reminders`, `reminder_daily_status`, `wa_message_logs`).
- `src/lunar/engine.ts` — Engine konversi Masehi ↔ Lunar (termasuk *Run Yue* / Bulan Kabisat), GanZhi, Shio, Ciong, Hari Raya & Sejit Indonesia, serta pencocokan jadwal + H-N.
- `src/whatsapp/cloudApi.ts` — Client Meta WhatsApp Cloud API v21, pengirim *Utility Template* dengan *Quick Reply Button*, pengirim *Service Reply*, dan verifikasi signature HMAC-SHA256.
- `src/scheduler/cronRunner.ts` — Runner cron per slot (`07:00`, `13:00`, `17:00`) dengan **Smart Digest** (gabung pengingat per nomor untuk hemat biaya Meta) dan pengecekan `stopped_today`.
- `src/server.ts` — API server + endpoint webhook Meta (`GET/POST /api/webhooks/whatsapp`).
- `tests/flow.test.ts` — Tes otomatis end-to-end.

## Cara Menjalankan Lokal
```bash
cp .env.example .env
npm test
npm run dev
```

## Contoh Template *Utility* untuk Didaftarkan di Meta Business Manager
Daftarkan 2 template berkategori **UTILITY** (bahasa `id`):

### 1. `imlek_reminder_slot_v1` (1 Pengingat)
* **Body:**
  > Pengingat Jam {{1}} WIB
  > 🏮 *{{2}}*
  > 📅 {{3}}
  > 📝 {{4}}
  >
  > Jika sudah selesai, tekan tombol di bawah agar tidak diingatkan lagi hari ini.
* **Buttons (Quick Reply):**
  1. `✅ Stop Notif Hari Ini`
  2. `⏰ Ingatkan Nanti`

### 2. `imlek_reminder_digest_v1` (Smart Digest >1 Pengingat)
* **Body:**
  > Pengingat Jam {{1}} WIB ({{2}})
  > Anda memiliki {{3}} agenda hari ini:
  > {{4}}
  >
  > Tekan tombol di bawah jika sudah selesai agar tidak diingatkan lagi hari ini.
* **Buttons (Quick Reply):**
  1. `✅ Stop Semua Hari Ini`
  2. `⏰ Ingatkan Nanti`
