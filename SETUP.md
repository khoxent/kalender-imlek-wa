# Panduan Pasang Kalender Imlek WA (Klik-per-Klik, Tanpa Coding)

Panduan ini untuk menyalakan pengiriman pengingat WhatsApp otomatis memakai **Google Sheets** dan **Google Apps Script** (`gas/Code.gs`), dengan **satu sumber kebenaran**: semua tanggal dan isi pesan dihitung di situs web lalu ditempel ke tab `Agenda`, sehingga `Code.gs` hanya membaca dan mengirim apa adanya.

---

## Bagian 1 — Siapkan Google Sheets (5 menit)

1. Buka [sheets.google.com](https://sheets.google.com) lalu klik **Blank / Kosong**.
2. Ganti judul di kiri atas menjadi: **`Kalender Imlek WA - Produksi`**.
3. Klik menu **Extensions (Ekstensi)** → **Apps Script**.
4. Hapus semua teks di kotak kode, lalu salin seluruh isi file `gas/Code.gs` dari GitHub (`https://github.com/khoxent/kalender-imlek-wa/blob/main/gas/Code.gs`) dan tempel ke kotak Apps Script.
5. Klik ikon **Simpan (Save)** (`Ctrl + S`).

---

## Bagian 2 — Buat Tab Tabel Otomatis (1 klik)

1. Di bagian atas layar Apps Script, pilih fungsi **`setupSheets`**, lalu klik **Run (Jalankan)**.
2. Jika Google meminta izin: klik **Review Permissions** → pilih akun Google Anda → **Advanced (Lanjutan)** → **Go to ... (unsafe)** → **Allow (Izinkan)**.
3. Kembali ke Google Sheets. Otomatis sudah muncul 4 tab:
   - **`Agenda`** (15 kolom jadwal 12 bulan dengan teks pesan & 3 tombol sudah jadi)
   - **`Users`** (`user_id`, `nama`, `nomor_wa`, `mode`, `aktif`) — **wajib diisi nomor WA setiap user** (format `628xxx`) agar webhook tahu siapa yang membalas
   - **`Status`** (catatan siapa yang sudah klik Sudah / Stop / Snooze hari ini)
   - **`Log`** (catatan riwayat pesan terkirim — **append-only, jangan pernah dihapus**)

---

## Bagian 3 — Isi Tab `Users` & Tempel Jadwal 12 Bulan (Tanpa Node, Tanpa npm)

1. Di tab **`Users`**, isi baris ke-2, contoh:
   - `user_id`: `ibu` | `nama`: `Ibu Medan` | `nomor_wa`: `6281234567890` | `mode`: `lengkap` | `aktif`: `TRUE`
2. Buka situs **https://khoxent.github.io/kalender-imlek-wa/** → buka tab **👨‍👩‍👧 Keluarga & Pengingat Saya**.
3. Pastikan daftar keluarga (ultah lunar, ultah besar, ji ri, berkabung) sudah sesuai.
4. Isi kotak `user_id` (misalnya `ibu`), lalu klik tombol merah **📤 Buat Jadwal 12 Bulan → Salin ke Google Sheets**.
5. Kembali ke Google Sheets → buka tab **`Agenda`** → klik sel **`A2`** → tekan **`Ctrl + V` (Paste)**.
6. Selesai! Seluruh jadwal 12 bulan (Hari Raya + Keluarga + H-30/H-7/H-3/H-1/Hari-H) sudah terisi rapi lengkap dengan naskah pesan dan 3 tombolnya.

---

## Bagian 4 — Sambungkan ke WhatsApp

### A. Pilot (Pakai Fonnte)
1. Daftar di [fonnte.com](https://fonnte.com), scan QR nomor WA khusus pengingat, lalu salin **Token** perangkat.
2. Di Apps Script → klik ikon **Roda Gigi (Project Settings)** di kiri → bagian **Script Properties** → klik **Add script property**:
   - `PROVIDER` = `fonnte`
   - `FONNTE_TOKEN` = *(token Fonnte Anda)*
   - `FOUNDER_PHONE` = *(nomor WA founder format `628xxx`, untuk alert otomatis jika gagal >20%)*
3. Klik **Save script properties**.

### B. Produksi (Pindah ke Meta WhatsApp Cloud API)
1. **Cara Buat Template di Meta Business Manager (WAJIB disetujui Meta lebih dulu):**
   - Buka **Meta Business Manager** → **WhatsApp Manager** → **Message Templates** → klik **Create Template**.
   - Pilih Category: **Utility**, Language: **Indonesian (`id`)**, Name: **`pengingat_kalender_imlek`**.
   - Isi **Body** tepat 1 baris:
     `Pengingat Kalender Imlek WA: {{1}}`
     *(Catatan teknis: Meta melarang ganti baris / newline di dalam variabel `{{1}}`. Sistem `Code.gs` otomatis merapikan teks menjadi 1 baris memakai pemisah `•` agar tidak ditolak Meta.)*
   - Tambahkan **tepat 3 tombol Quick Reply** dengan **urutan wajib cocok** dengan `index` `0`, `1`, `2`:
     1. Index `0`: `Sudah` *(menerima payload `DONE:...`)*
     2. Index `1`: `Nanti 1 jam` *(menerima payload `SNOOZE:...` atau `REMIND_CHILD:...`)*
     3. Index `2`: `Stop hari ini` *(menerima payload `STOP:...`)*
   - Klik **Submit** dan tunggu statusnya **Approved (Disetujui)** oleh Meta.
   - Pesan `interactive` (tanpa template) hanya dipakai otomatis oleh sistem bila user membalas dalam 24 jam terakhir (dicek lintas tanggal di tab `Status`, sehingga balasan tadi malam tetap menghemat biaya pagi ini).
2. Di **Script Properties** Apps Script, ubah/tambah:
   - `PROVIDER` = `meta`
   - `META_TOKEN` = *(access token Meta)*
   - `META_PHONE_ID` = *(Phone Number ID Meta)*
   - `META_TEMPLATE_NAME` = `pengingat_kalender_imlek`
   - `META_VERIFY_TOKEN` = *(kata rahasia bebas untuk verifikasi webhook Meta)*

---

## Bagian 5 — Nyalakan Jadwal Otomatis & Webhook

1. Kembali ke menu **Editor (`<>`)** di Apps Script → pilih fungsi **`installTriggers`** → klik **Run (Jalankan)**.
   - Otomatis terpasang **5 trigger harian persis sesuai jam slot Agenda**: **05:30** (Ceng Beng), **07:00** (pagi), **13:00** (siang), **17:00** (sore), **22:30** (Ti Kong H-1), ditambah **1 trigger pemeriksa Snooze tiap 15 menit** (menjalankan ulang pengingat yang ditunda 1 jam).
   - `installTriggers` hanya memperbarui trigger milik Kalender Imlek WA dan **tidak menghapus** trigger milik fungsi lain.
2. Klik **Deploy** → **New deployment** → pilih **Web app** (*Execute as*: **Me**, *Who has access*: **Anyone**) → klik **Deploy** → salin **Web app URL**.
3. Tempel URL tersebut ke kolom **Webhook URL** di dashboard Fonnte (atau di Meta Cloud API). Saat user membalas `DONE` / `SNOOZE` / `STOP`, sistem mencocokkan **nomor WA pengirim** ke tab **`Users`** sehingga status Ibu A tidak akan pernah tertukar dengan Ibu B.
