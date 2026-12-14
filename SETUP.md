# Panduan Pasang Kalender Imlek WA (Klik-per-Klik, Tanpa Coding)

Panduan ini untuk menyalakan pengiriman pengingat WhatsApp otomatis memakai **Google Sheets** (tabel seperti Excel) dan **Google Apps Script** (mesin otomatis gratis dari Google).

---

## Bagian 1 — Siapkan Google Sheets (5 menit)

1. Buka [sheets.google.com](https://sheets.google.com) lalu klik **Blank / Kosong** untuk membuat tabel baru.
2. Ganti judul di kiri atas menjadi: **`Kalender Imlek WA - Produksi`**.
3. Di menu atas, klik **Extensions (Ekstensi)** → **Apps Script**.
4. Akan terbuka tab baru berisi kotak kode kosong (`function myFunction() {}`). **Hapus semua** isi kotak itu.
5. Buka file `gas/Code.gs` di GitHub (`https://github.com/khoxent/kalender-imlek-wa/blob/main/gas/Code.gs`), klik tombol **Copy (Salin)**, lalu **Paste (Tempel)** ke kotak Apps Script tadi.
6. Klik ikon **Simpan (Save)** di bagian atas (atau tekan `Ctrl + S`).

---

## Bagian 2 — Buat Tab Tabel Otomatis (1 klik)

1. Di bagian atas layar Apps Script, lihat menu pilih fungsi (di sebelah tombol **Run / Jalankan**).
2. Pilih **`setupSheets`**, lalu klik **Run (Jalankan)**.
3. Saat Google meminta izin pertama kali:
   - Klik **Review Permissions** → pilih akun Google Anda → klik **Advanced (Lanjutan)** → klik **Go to ... (unsafe)** → klik **Allow (Izinkan)**.
4. Kembali ke tab Google Sheets Anda. Otomatis sudah muncul 5 tab baru:
   - **`Agenda`** (daftar jadwal sembahyang & jam kirim)
   - **`Keluarga`** (daftar ultah lunar, ji ri, ultah besar, berkabung)
   - **`Users`** (daftar pelanggan & nomor WA mereka)
   - **`Status`** (catatan siapa yang sudah klik Sudah / Stop hari ini)
   - **`Log`** (catatan riwayat semua pesan terkirim — jangan pernah dihapus)

---

## Bagian 3 — Sambungkan ke WhatsApp (Pilot pakai Fonnte)

1. Daftar di [fonnte.com](https://fonnte.com), sambungkan nomor WA khusus pengingat (scan QR seperti WhatsApp Web), lalu salin **Token** perangkat Anda.
2. Kembali ke layar **Apps Script** → klik ikon **Roda Gigi (Project Settings / Setelan Proyek)** di menu kiri.
3. Gulir ke bawah ke bagian **Script Properties** → klik **Add script property** dan masukkan 3 baris ini:
   - `PROVIDER` = `fonnte`
   - `FONNTE_TOKEN` = *(tempel token Fonnte Anda)*
   - `FOUNDER_PHONE` = *(nomor WA Anda sendiri, contoh `6281234567890`, untuk menerima peringatan kalau ada pesan gagal >20%)*
4. Klik **Save script properties**.

> **Nanti saat pindah ke Meta WhatsApp Cloud API (Produksi):** cukup ubah `PROVIDER` menjadi `meta`, lalu tambah `META_TOKEN` dan `META_PHONE_ID`. Anda **tidak perlu mengubah** isi kode atau jadwal apa pun.

---

## Bagian 4 — Nyalakan Jadwal Otomatis Harian (1 klik)

1. Kembali ke menu **Editor** (ikon `<>` di kiri) pada Apps Script.
2. Di menu pilih fungsi, pilih **`installTriggers`**, lalu klik **Run (Jalankan)**.
3. Selesai! Sistem otomatis berjalan setiap hari (waktu Medan / WIB) pada:
   - **06:45 WIB** — pengingat pagi (gabung semua agenda hari itu)
   - **13:00 WIB** — pengingat siang (hanya untuk yang belum tekan Sudah / Stop)
   - **17:00 WIB** — pengingat terakhir hari itu
   - **22:30 WIB** — khusus malam sebelum acara tengah malam (seperti Sembahyang Ti Kong)

---

## Bagian 5 — Nyalakan Tombol Balasan (Sudah / Nanti / Stop)

1. Di kanan atas Apps Script, klik **Deploy** → **New deployment**.
2. Klik ikon roda gigi di sebelah *Select type* → pilih **Web app**.
3. Isi:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
4. Klik **Deploy**, lalu salin **Web app URL** yang muncul.
5. Tempel URL tersebut ke kolom **Webhook URL** di dashboard Fonnte (atau di Meta Cloud API saat produksi).

---

## Bagian 6 — Cara Cek Harian untuk Founder

- Buka tab **`Log`** di Google Sheets untuk melihat semua pesan yang terkirim (`TERKIRIM`) atau gagal (`GAGAL`).
- Tab **`Log`** bersifat **hanya-tambah (append-only)** — jangan pernah hapus baris lama agar riwayat dan pencegah kirim dobel tetap aman.
- Jika dalam satu kali pengiriman lebih dari **20%** pesan gagal, sistem otomatis mengirim pesan WA peringatan ke nomor `FOUNDER_PHONE`.
- Untuk mencoba tampilan kalender & simulasi pesan di HP/laptop: buka **https://khoxent.github.io/kalender-imlek-wa/**.
