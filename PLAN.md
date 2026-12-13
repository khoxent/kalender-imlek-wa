# PLAN.md — Kalender Imlek WA
**Dokumen spesifikasi & rencana kerja. Sumber kebenaran tunggal proyek ini.**

---

## 0. INSTRUKSI UNTUK AI CODING AGENT

Kamu mengerjakan proyek milik founder yang **tidak bisa coding sama sekali**.
Dia tidak bisa membaca kodemu, tidak bisa debug, dan tidak bisa menilai kualitasnya.
Karena itu:

1. **Kerjakan SATU FASE per sesi.** Setelah selesai, berhenti dan laporkan.
2. **Setiap fase wajib punya golden test yang lulus.** Tampilkan ringkasan
   `X passed, 0 failed`. Founder hanya bisa menilai dari angka ini.
3. **Jangan bertanya soal pilihan teknis.** Putuskan sendiri yang paling sederhana.
   Founder tidak bisa menjawab.
4. **Jangan menambah fitur di luar dokumen ini.** Kalau ada ide bagus, tulis di
   `BACKLOG.md`, jangan dikerjakan.
5. **Setiap fase harus menghasilkan `SETUP.md`** berisi langkah manusia:
   klik apa, di mana, tempel apa. Tulis seperti mengajari orang yang belum pernah
   pakai Google Sheets. Tanpa jargon.
6. **Kalau ragu soal tanggal atau aturan ritual: JANGAN MENGARANG.**
   Tandai `NEEDS_VERIFICATION` dan lanjut. Salah tanggal = produk mati.

### LARANGAN KERAS

| Jangan | Karena |
|---|---|
| Hardcode tanggal Masehi untuk acara lunar | Harus dihitung dari aturan, kalau tidak tahun depan salah semua |
| Set Malam Imlek = tanggal 30 bulan 12 | 6 dari 11 tahun ke depan cuma punya tanggal 29 |
| Set Ti Kong reminder jam 07:00 di tanggal 9 | Sembahyangnya tengah malam, harus diingatkan malam sebelumnya |
| Mengarang data 宜忌 / jam baik / hari baik | Data ini hanya boleh dari Tong Shu, diisi manusia |
| Kirim >3 pesan per user per hari | Spam + biaya meledak |
| Pakai library lunar tanpa lolos golden test | Banyak library salah di bulan kabisat |
| Kirim 2 pesan kalau ada 2 agenda di tanggal sama | Gabung jadi 1, hemat biaya separuh |

---

## 1. KONTEKS BISNIS

**Produk:** pengingat sembahyang Tionghoa + tanggal keluarga, dikirim via WhatsApp.
Tanpa app Android/iOS.

**Pasar:** Medan, mayoritas **Hokkien**. Dua pembeli:
- Ibu-ibu sibuk yang mengurus altar
- **Anak yang membelikan untuk orang tuanya** ← pembeli utama, WTP lebih tinggi

**Positioning:** "Nggak perlu ingat-ingat lagi. Kami yang ingatkan."
**Bukan:** "Kalau tidak sembahyang nanti sial." Jangan pernah pakai rasa takut.

**Model:** langganan.
- Free: Ce It & Cap Go saja, 2 tanggal keluarga, 1 pesan/hari jam 07:00
- Premium: **Rp 249rb/tahun** — semua hari raya, sejit, tanggal keluarga unlimited,
  H-3/H-7, jam 07/13/17, multi-penerima
- Gift: **Rp 350rb/tahun** — anak bayar, ibu dapat kode aktivasi
- Founding Member: **Rp 149rb/tahun** untuk 50 orang pertama, harga dikunci

**Deadline bisnis:** Imlek **6 Februari 2027**. Launch target pertengahan Januari 2027.

**Konteks Medan yang wajib diakomodasi:**
- Istilah Hokkien, bukan Mandarin: Ce It, Cap Go, Cu Sek, Sang Ang, Ciang Ang,
  Ti Kong, Kong Ma, Tua Pek Kong, Kwan Im, Kwan Tee, kim cua, gin cua, hio,
  bakcang, kue keranjang, hong kue, onde
- **Ti Kong sangat penting di Medan** — tengah malam, pakai tebu
- **Chi Ji / Cap Lak (tanggal 2 & 16)** untuk keluarga pedagang
- Banyak Tionghoa Medan Kristen yang tetap Ceng Beng → sediakan **Mode Budaya**
  (Ceng Beng + ultah lunar + ji ri saja, tanpa ritual dewa)

---

## 2. ARSITEKTUR (jangan diubah)

Founder tidak bisa coding dan tidak bisa maintain server. Maka:

```
FRONTEND   GitHub Pages (sudah ada: khoxent.github.io/kalender-imlek-wa)
           HTML + JS vanilla. Tanpa build step, tanpa npm, tanpa framework.

DATA       Google Sheets — founder bisa lihat & edit sendiri
           Tab: Kalender, Pelanggan, Keluarga, Agenda, Status, Log

OTAK       Google Apps Script — gratis, time-driven trigger diatur lewat klik
           File: Code.gs

KIRIM WA   Pilot (<50 user): Fonnte / Watzap (HTTP sederhana)
           Produksi: Meta WhatsApp Cloud API (template resmi)
           Bungkus dalam satu fungsi kirimPesan() supaya bisa ditukar tanpa
           mengubah logika lain.

BAYAR      Lynk.id / Mayar — checkout link + webhook
```

**Alasan Apps Script, bukan Supabase/Make:** gratis total, tidak ada server yang
bisa mati, trigger diatur lewat UI, dan founder bisa membuka Sheets untuk melihat
apa yang terjadi. Jangan usulkan stack lain.

**Struktur repo:**
```
index.html
assets/lunar.js        mesin kalender (port dari referensi di Lampiran A)
assets/events.js       ATURAN hari raya, bukan tanggal jadi
assets/family.js       aturan tanggal keluarga
assets/app.js          UI
apps-script/Code.gs    backend
tests/golden.test.js   WAJIB LULUS
data/agenda-2026-2028.csv
SETUP.md               langkah manusia
BACKLOG.md             ide yang ditunda
```

---

## 3. FASE 0 — PERBAIKI BUG KRITIS DI SITUS YANG ADA

Baca dulu kode di repo. Lalu:

### 0.1 Bug Malam Imlek
Aturan benar: **Malam Imlek (Cu Sek) = hari TERAKHIR bulan 12 lunar**,
apa pun tanggalnya. Hitung sebagai `(tanggal Imlek tahun berikutnya) - 1 hari`.

Bukti (sudah diverifikasi):
```
Imlek 2026 -> Cu Sek 2026-02-16 = bulan 12 tanggal 29
Imlek 2027 -> Cu Sek 2027-02-05 = bulan 12 tanggal 29
Imlek 2028 -> Cu Sek 2028-01-25 = bulan 12 tanggal 29
Imlek 2029 -> Cu Sek 2029-02-12 = bulan 12 tanggal 29
Imlek 2030 -> Cu Sek 2030-02-02 = bulan 12 tanggal 30
Imlek 2031 -> Cu Sek 2031-01-22 = bulan 12 tanggal 29
Imlek 2032 -> Cu Sek 2032-02-10 = bulan 12 tanggal 29
```

### 0.2 Bug Ti Kong
Ti Kong = tanggal 9 bulan 1. Sembahyang tengah malam.
**Reminder dikirim tanggal 8 bulan 1, jam 22:30 WIB.**
Untuk 2027: acara Minggu 14 Feb, pesan dikirim **Sabtu 13 Feb 22:30**.

Tambah opsi jam khusus per acara. Jam 07/13/17 adalah default, bukan hardcode.

### 0.3 Gabung agenda tanggal sama
2027-02-06 = Ce It + Imlek. 2027-02-20 = Cap Go + Cap Go Meh.
2027-08-02 = Ce It + Buka Pintu Arwah. 2027-09-15 = Cap Go + Tiong Chiu.
Satu tanggal = satu pesan, isi digabung.

### 0.4 Ceng Beng jam pagi
Ceng Beng reminder **05:30 dan 07:00**, bukan 17:00. Orang ke makam pagi.

**Selesai Fase 0 kalau:** golden test Lampiran B lulus semua.

---

## 4. FASE 1 — MESIN KALENDER LUNAR

Port **Lampiran A** (referensi Python, sudah diverifikasi) ke JavaScript.
Jangan cari library lain. Jangan pakai `new Date()` untuk aritmetika lunar.

### API wajib
```js
solarToLunar(date)            -> {year, month, day, isLeapMonth}
lunarToSolar(y, m, d, isLeap) -> Date
lastDayOfLunarMonth(y, m)     -> 29 | 30
leapMonthOf(y)                -> 0 | 1..12
monthLength(y, m)             -> 29 | 30
```

### Aturan zona waktu (penting, sering salah)
- **Batas hari lunar ikut konvensi UTC+8** (Beijing/HK), karena Tong Shu yang
  dipakai keluarga Tionghoa Indonesia mengikuti itu. Kalau dihitung pakai WIB,
  tanggal bisa beda 1 hari dan tidak cocok dengan Tong Shu mereka.
- **Jam kirim pesan ikut zona waktu user** (Asia/Jakarta untuk Medan).
- Simpan dua hal ini terpisah. Jangan dicampur.

### Rentang dukungan
Tabel mendukung 1900–2049. **Dukung resmi 2026–2035 saja.**
Di luar itu tampilkan peringatan. Tahun 2033 punya kasus kabisat bulan 11 yang
banyak library salah — jangan skip test-nya.

### Sumber kebenaran luar (untuk verifikasi manusia)
- Tabel resmi **Hong Kong Observatory** "Gregorian–Lunar Calendar Conversion Table"
- **Tong Shu 2027** cetak

**Selesai Fase 1 kalau:** semua golden test Lampiran B lulus, termasuk Cu Sek
2026–2036 dan bulan kabisat.

---

## 5. FASE 2 — TANGGAL KELUARGA

Ini fitur yang bikin orang bertahan setelah Imlek lewat. Prioritas tinggi.

### 5.1 Jenis tanggal
| kode | jenis | pengulangan |
|---|---|---|
| `ultah_lunar` | Ulang tahun lunar | tahunan lunar |
| `ultah_masehi` | Ulang tahun Masehi | tahunan Masehi |
| `ji_ri` | Tanggal wafat / peringatan leluhur | tahunan (lunar atau Masehi) |
| `berkabung` | 7, 49, 100 hari, 1 tahun, 3 tahun | sekali, dari tanggal wafat |
| `ultah_besar` | 60 / 70 / 80 tahun | sekali |
| `lain` | pernikahan, mulai usaha, pindah rumah | tahunan / sekali |

### 5.2 Konversi dua arah (wajib)
Banyak orang tua Medan cuma tahu tanggal **lunar**. Anaknya cuma tahu tanggal
**KTP (Masehi)** padahal keluarga merayakan lunar. Maka:
- Terima input mana saja
- Kalau input Masehi → hitung tanggal lunar lahirnya → ulang secara **lunar**
- Selalu tampilkan keduanya: *"Ultah Mama: 15 bulan 8 lunar → 15 Sep 2027"*

### 5.3 Edge case yang wajib ditangani

**(a) Lahir tanggal 30, bulan itu cuma 29 hari**
Geser ke **hari terakhir bulan itu**, dan beri catatan di pesan.
Jangan hilangkan acaranya.
```
Panjang bulan lunar 2027:
bln1=30 bln2=30 bln3=29 bln4=30 bln5=29 bln6=29
bln7=30 bln8=29 bln9=29 bln10=30 bln11=30 bln12=29
```
Contoh: ultah lunar 30 bulan 12 → di 2027 jatuh **2028-01-25** (tanggal 29).

**(b) Bulan kabisat**
Default: **ikut bulan biasa**. Lahir di bulan kabisat → tahun tanpa kabisat pakai
bulan biasa. Sediakan 3 opsi (sudah ada di situs sekarang, pertahankan):
- ikut bulan biasa saja (default, paling umum)
- ingatkan di bulan biasa & bulan ganda
- hanya di bulan ganda

Bulan kabisat terverifikasi:
```
2028 kabisat bulan 5 (29 hari)
2031 kabisat bulan 3 (29 hari)
2033 kabisat bulan 11 (29 hari)
2036 kabisat bulan 6 (30 hari)
2026, 2027, 2029, 2030, 2032, 2034, 2035: tidak ada
```

**(c) Usia Tionghoa (虚岁) vs usia KTP**
Untuk ultah besar 60/70/80, banyak keluarga hitung beda 1 tahun.
Simpan dua-duanya, tampilkan yang dipilih user. Default: usia KTP.

**(d) Tanggal wafat tidak diketahui pasti**
Izinkan `perkiraan: true`. Tiap tahun tanya konfirmasi sekali.

### 5.4 Nada pesan berbeda total
Ultah: hangat, boleh emoji.
**Ji ri: tanpa emoji ceria, tanpa kata "selamat".**
Contoh: *"Hari ini peringatan 3 tahun Papa. Sesaji: buah, teh, gin cua, foto Papa."*

### 5.5 Siapa yang diingatkan
Per tanggal, pilih: saya / anak / semua. Anak di Jakarta bisa dapat reminder
ultah Mama di Medan — ini inti produk gift.

### 5.6 Schema tab `Keluarga`
```
id | user_id | nama | hubungan | jenis | bulan_lunar | hari_lunar |
bulan_masehi | hari_masehi | tahun_lahir | tahun_wafat | leap_policy |
usia_tionghoa | penerima | perkiraan | catatan_sesaji | aktif
```

---

## 6. FASE 3 — MESIN PENGINGAT & WHATSAPP

### 6.1 Alur harian
```
06:45  Baca Kalender hari ini → cocokkan Agenda + Keluarga
       → cek Status (stop_hari_ini? sudah_selesai?)
       → gabung agenda tanggal sama → kirim → catat Log
13:00  Hanya ke yang BELUM balas dan BELUM stop
17:00  Sama, versi "kesempatan terakhir"
22:30  Khusus acara tengah malam (Ti Kong), dikirim H-1
```

### 6.2 Aturan penghematan & anti-spam
- Maksimal **3 pesan/user/hari**. Lebih dari itu → gabung.
- Tap `✅ Sudah` → **batalkan semua sisa pesan hari itu**
- Tap `🔕 Stop Hari Ini` → batalkan semua, **reset otomatis tengah malam waktu lokal**
- Tap `⏰ Nanti 1 jam` → snooze, maksimal 2×
- Jam tenang: tidak sebelum 06:00, tidak setelah 21:00 (kecuali acara tengah malam)
- Tidak ada respons sampai 17:00 → berhenti, jangan lanjut besok

### 6.3 Trik biaya (penting untuk margin)
Pesan template berbayar. Tapi begitu user **menekan tombol**, jendela layanan
24 jam terbuka → pesan lanjutan jadi gratis/murah.
**Maka: setiap pesan wajib punya tombol.** Ini keputusan desain, bukan opsional.

Estimasi: ~15 pesan/user/bulan (bukan 90). Jangan kirim tiap hari ke semua orang.

### 6.4 Tombol (maks 3 quick reply)
```
[✅ Sudah sembahyang]  payload: DONE:<agenda_id>:<tanggal>
[⏰ Nanti 1 jam]       payload: SNOOZE:<agenda_id>:<tanggal>
[🔕 Stop hari ini]     payload: STOP:<user_id>:<tanggal>
```
Untuk ultah, ganti label jadi `[✅ Sudah ucapkan] [📞 Ingatkan anak] [🔕 Stop hari ini]`.

### 6.5 Idempotensi & keandalan
- Kunci unik `(user_id, agenda_id, tanggal, jam)` — jangan pernah kirim dobel
- Retry 3× dengan jeda, lalu catat gagal
- Kalau pengiriman gagal >20% dalam satu run → kirim alert ke nomor founder
- Catat setiap kirim ke tab `Log`: waktu, user, agenda, status, error

### 6.6 Schema tab `Status` dan `Log`
```
Status: user_id | tanggal | stop_hari_ini | sudah_selesai | snooze_until
Log:    timestamp | user_id | agenda_id | jam | status | provider | error | biaya
```

### 6.7 Abstraksi provider
```js
kirimPesan(nomor, isi, tombol)  // satu fungsi, bisa ditukar implementasinya
```
Pilot: Fonnte/Watzap. Produksi: Cloud API. Logika pengingat tidak boleh tahu
provider mana yang dipakai.

---

## 7. FASE 4 — LANGGANAN & PEMBAYARAN

- Free trial 14 hari, tanpa kartu
- Batas free: Ce It + Cap Go, 2 tanggal keluarga, 1 pesan/hari
- Checkout Lynk.id/Mayar → webhook → update `subscriptions.expires_at`
- H-14 sebelum kedaluwarsa: kirim pengingat perpanjangan (1× saja, jangan spam)
- **Gift flow:** anak bayar → dapat kode → ibu masukkan kode → akun aktif.
  Laporan bulanan ke anak **hanya kalau ibu mengizinkan** (opt-in eksplisit).
- Founding Member: kuota 50, harga terkunci, tampilkan sisa kuota

Schema `Pelanggan`:
```
id | nama | wa | kota | zona_waktu | tradisi | mode_budaya | paket |
status_bayar | mulai | kedaluwarsa | founding_member | sumber | opt_in_laporan
```

---

## 8. FASE 5 — DITUNDA (tulis di BACKLOG.md, jangan dikerjakan sekarang)

Kartu kalender bulanan (gambar + PDF kulkas) · voice note Hokkien Medan ·
cari hari baik via chat · planner Ceng Beng · silsilah keluarga ·
marketplace sesajen · ICS ke Google Calendar · multi-altar · B2B rumah duka

**Jangan kerjakan sebelum ada 30 pelanggan berbayar.**

---

## 9. YANG HANYA BISA DIKERJAKAN MANUSIA (jangan coba otomatisasi)

Tulis ulang ini di `SETUP.md` dengan bahasa sangat sederhana:

1. Bikin akun Google, GitHub, Fonnte/Watzap
2. Tempel `Code.gs` ke Extensions → Apps Script
3. Atur trigger: ikon jam → Add Trigger → harian → jam 7
4. Beli **Tong Shu 2027**
5. **Verifikasi tanggal Ceng Beng & Tang Cek** ke Tong Shu / tabel HKO
6. **Isi kolom jam baik** dari Tong Shu (Agent dilarang mengarang)
7. Verifikasi bisnis Meta + dokumen usaha (untuk WA resmi)
8. Rekrut 15 orang pilot
9. Terima pembayaran

---

## LAMPIRAN A — REFERENSI MESIN LUNAR (Python, SUDAH DIVERIFIKASI)

Port ke JavaScript. Jangan ubah logikanya.

```python
from datetime import date, timedelta

lunarInfo = [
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
0x0b5a0,0x056d0,0x055b2,0x049b0,0x0a577,0x0a4b0,0x0aa50,0x1b255,0x06d20,0x0ada0]
# indeks 0 = tahun 1900. Mencakup 1900-2049.

def leap_month(y):  return lunarInfo[y-1900] & 0xf
def leap_days(y):
    if leap_month(y): return 30 if (lunarInfo[y-1900] & 0x10000) else 29
    return 0
def month_days(y,m): return 30 if (lunarInfo[y-1900] & (0x10000 >> m)) else 29
def year_days(y):
    s, i = 348, 0x8000
    while i > 0x8:
        if lunarInfo[y-1900] & i: s += 1
        i >>= 1
    return s + leap_days(y)

BASE = date(1900,1,31)   # = lunar 1900 bulan 1 tanggal 1

def solar_to_lunar(d):
    off = (d - BASE).days
    y = 1900
    while y < 2050:
        n = year_days(y)
        if off < n: break
        off -= n; y += 1
    lm = leap_month(y); is_leap = False; m = 1
    while m <= 12:
        if lm and m == lm+1 and not is_leap:
            n = leap_days(y); is_leap = True; m -= 1
        else:
            n = month_days(y,m)
        if is_leap and m == lm+1: is_leap = False
        if off < n: break
        off -= n; m += 1
    return y, m, off+1, is_leap

def lunar_to_solar(y,m,day,is_leap=False):
    off = sum(year_days(yy) for yy in range(1900,y))
    lm = leap_month(y)
    for mm in range(1,m):
        off += month_days(y,mm)
        if lm and mm == lm: off += leap_days(y)
    if is_leap: off += month_days(y,m)
    return BASE + timedelta(days=off+day-1)
```

---

## LAMPIRAN B — GOLDEN TEST (wajib lulus semua)

### B1. Tanggal Imlek
```
lunarToSolar(2024,1,1) == 2024-02-10
lunarToSolar(2025,1,1) == 2025-01-29
lunarToSolar(2026,1,1) == 2026-02-17
lunarToSolar(2027,1,1) == 2027-02-06
lunarToSolar(2028,1,1) == 2028-01-26
lunarToSolar(2029,1,1) == 2029-02-13
lunarToSolar(2030,1,1) == 2030-02-03
```

### B2. Bulan kabisat
```
leapMonthOf(2017)==6   leapMonthOf(2020)==4   leapMonthOf(2023)==2
leapMonthOf(2025)==6   leapMonthOf(2028)==5   leapMonthOf(2031)==3
leapMonthOf(2033)==11  leapMonthOf(2036)==6
leapMonthOf(2026)==0   leapMonthOf(2027)==0
```

### B3. Malam Imlek (paling penting)
```
2026-02-16 -> lunar 12/29
2027-02-05 -> lunar 12/29
2028-01-25 -> lunar 12/29
2029-02-12 -> lunar 12/29
2030-02-02 -> lunar 12/30
2031-01-22 -> lunar 12/29
2032-02-10 -> lunar 12/29
```

### B4. Tanggal yang sudah tampil di situs (harus tetap sama)
```
2026-12-22 -> lunar 11/14   (Tang Cek)
2026-12-23 -> lunar 11/15   (Cap Go)
2027-01-08 -> lunar 12/1    (Ce It)
2027-01-22 -> lunar 12/15   (Cap Go)
2027-01-31 -> lunar 12/24   (Dewa Dapur)
```

### B5. Panjang bulan lunar 2027
```
[30,30,29,30,29,29,30,29,29,30,30,29]
```

### B6. Ultah lunar tanggal 30 di bulan pendek
```
input: ultah lunar bulan 12 tanggal 30, tahun 2027
output: 2028-01-25 (digeser ke tanggal 29) + catatan "bulan ini hanya 29 hari"
```

### B7. Perilaku pengingat
```
- 2 agenda tanggal sama -> 1 pesan
- tap DONE jam 07:00 -> tidak ada kirim jam 13:00 & 17:00
- tap STOP -> tidak ada kirim apa pun hari itu, besok jalan lagi
- Ti Kong 2027 -> kirim 2027-02-13 22:30, BUKAN 2027-02-14 07:00
- agenda sama dijalankan 2× -> hanya 1 pesan terkirim (idempoten)
- tidak ada respons sampai 17:00 -> berhenti
```

---

## LAMPIRAN C — DATA AGENDA TERVERIFIKASI (Des 2026 – Jan 2028)

Simpan sebagai `data/agenda-2026-2028.csv`. Ini **hasil hitungan, bukan sumber
aturan**. Aturan tetap di `events.js`. Kolom `jam_baik` sengaja kosong —
hanya boleh diisi manusia dari Tong Shu.

```csv
tanggal_masehi,hari,nama_agenda,tanggal_imlek,jam_kirim_wib,perlengkapan
2026-12-09,Rabu,Sembahyang Ce It,Bln 11 Tgl 1,07:00;13:00,"Hio, buah, teh. Bersihkan altar H-1."
2026-12-22,Selasa,Tang Cek (Hari Onde),Bln 11 Tgl 14,07:00;13:00,Makan onde/ronde bersama keluarga.
2026-12-23,Rabu,Sembahyang Cap Go,Bln 11 Tgl 15,07:00;13:00,"Hio, buah, teh."
2027-01-08,Jumat,Sembahyang Ce It,Bln 12 Tgl 1,07:00;13:00,"Hio, buah, teh."
2027-01-22,Jumat,Sembahyang Cap Go,Bln 12 Tgl 15,07:00;13:00,"Hio, buah, teh."
2027-01-31,Minggu,Mengantar Dewa Dapur (Sang Ang),Bln 12 Tgl 24,07:00;13:00,Antar Dewa Dapur naik ke langit.
2027-02-05,Jumat,Malam Imlek (Cu Sek),Bln 12 Tgl 29,07:00;13:00;17:00,Sembahyang leluhur + makan bersama. Beli H-3.
2027-02-06,Sabtu,Ce It + IMLEK,Bln 1 Tgl 1,07:00;13:00;17:00,"Buah 5 macam, kue keranjang, hio, lilin merah."
2027-02-09,Selasa,Menyambut Dewa (Ciang Ang),Bln 1 Tgl 4,07:00;13:00,Sambut dewa turun kembali.
2027-02-10,Rabu,Sambut Dewa Rezeki,Bln 1 Tgl 5,07:00;13:00,Umum utk pemilik toko/usaha.
2027-02-14,Minggu,SEMBAYANG TI KONG,Bln 1 Tgl 9,22:30 (kirim 13 Feb),"Tengah malam, pakai tebu. Penting utk Hokkien Medan."
2027-02-20,Sabtu,Cap Go + Cap Go Meh,Bln 1 Tgl 15,07:00;13:00;17:00,Penutup rangkaian Imlek.
2027-03-08,Senin,Sembahyang Ce It,Bln 2 Tgl 1,07:00;13:00,"Hio, buah, teh."
2027-03-09,Selasa,Dewa Bumi (Pek Kong),Bln 2 Tgl 2,07:00;13:00,Juga hari Toa Ya pemilik usaha.
2027-03-22,Senin,Sembahyang Cap Go,Bln 2 Tgl 15,07:00;13:00,"Hio, buah, teh."
2027-03-26,Jumat,Sejit Kwan Im,Bln 2 Tgl 19,07:00;13:00,Sejit Kwan Im bln 2.
2027-04-05,Senin,CENG BENG,Bln 2 Tgl 29,05:30;07:00,"Ke makam. Window H-10 s/d H+10. Pesan bunga H-3. NEEDS_VERIFICATION"
2027-04-07,Rabu,Sembahyang Ce It,Bln 3 Tgl 1,07:00;13:00,"Hio, buah, teh."
2027-04-21,Rabu,Sembahyang Cap Go,Bln 3 Tgl 15,07:00;13:00,"Hio, buah, teh."
2027-05-06,Kamis,Sembahyang Ce It,Bln 4 Tgl 1,07:00;13:00,"Hio, buah, teh."
2027-05-20,Kamis,Sembahyang Cap Go,Bln 4 Tgl 15,07:00;13:00,"Hio, buah, teh."
2027-06-05,Sabtu,Sembahyang Ce It,Bln 5 Tgl 1,07:00;13:00,"Hio, buah, teh."
2027-06-09,Rabu,Peh Cun,Bln 5 Tgl 5,07:00;13:00,Bakcang.
2027-06-19,Sabtu,Sembahyang Cap Go,Bln 5 Tgl 15,07:00;13:00,"Hio, buah, teh."
2027-07-04,Minggu,Sembahyang Ce It,Bln 6 Tgl 1,07:00;13:00,"Hio, buah, teh."
2027-07-18,Minggu,Sembahyang Cap Go,Bln 6 Tgl 15,07:00;13:00,"Hio, buah, teh."
2027-07-22,Kamis,Sejit Kwan Im,Bln 6 Tgl 19,07:00;13:00,Sejit Kwan Im bln 6.
2027-07-27,Selasa,Sejit Kwan Tee,Bln 6 Tgl 24,07:00;13:00,Kwan Kong / Kwan Tee.
2027-08-02,Senin,Ce It + Buka Pintu Arwah,Bln 7 Tgl 1,07:00;13:00;17:00,Awal bulan 7.
2027-08-16,Senin,Cap Go + Cioko / Tiong Goan,Bln 7 Tgl 15,07:00;13:00;17:00,Sembahyang arwah. Gin cua.
2027-09-01,Rabu,Sembahyang Ce It,Bln 8 Tgl 1,07:00;13:00,"Hio, buah, teh."
2027-09-15,Rabu,Cap Go + Tiong Chiu,Bln 8 Tgl 15,07:00;13:00;17:00,Kue bulan / mooncake.
2027-09-30,Kamis,Sembahyang Ce It,Bln 9 Tgl 1,07:00;13:00,"Hio, buah, teh."
2027-10-08,Jumat,Chong Yang,Bln 9 Tgl 9,07:00;13:00,Hari menghormati orang tua.
2027-10-14,Kamis,Sembahyang Cap Go,Bln 9 Tgl 15,07:00;13:00,"Hio, buah, teh."
2027-10-18,Senin,Sejit Kwan Im,Bln 9 Tgl 19,07:00;13:00,Sejit Kwan Im bln 9.
2027-10-29,Jumat,Sembahyang Ce It,Bln 10 Tgl 1,07:00;13:00,"Hio, buah, teh."
2027-11-12,Jumat,Sembahyang Cap Go,Bln 10 Tgl 15,07:00;13:00,"Hio, buah, teh."
2027-11-28,Minggu,Sembahyang Ce It,Bln 11 Tgl 1,07:00;13:00,"Hio, buah, teh."
2027-12-12,Minggu,Sembahyang Cap Go,Bln 11 Tgl 15,07:00;13:00,"Hio, buah, teh."
2027-12-22,Rabu,Tang Cek (Hari Onde),Bln 11 Tgl 25,07:00;13:00,"Makan onde/ronde. NEEDS_VERIFICATION"
2027-12-28,Selasa,Sembahyang Ce It,Bln 12 Tgl 1,07:00;13:00,"Hio, buah, teh."
2028-01-12,Rabu,Wei Ya (Penutup Usaha),Bln 12 Tgl 16,07:00;13:00,Sembahyang penutup tahun utk usaha.
```

**Catatan akurasi:** tanggal lunar (Ce It, Cap Go, Imlek, Cu Sek, sejit) sudah
diverifikasi terhadap tanggal Imlek resmi 2024–2030. Tanggal **Ceng Beng dan
Tang Cek** dihitung dengan rumus pendekatan solar term abad 21 —
**wajib dicek manusia ke Tong Shu/HKO sebelum dipakai jualan.**
Nama sejit per kelenteng bisa berbeda; buat bisa diubah user.

---

## LAMPIRAN D — ATURAN HARI RAYA (untuk events.js)

Jangan hardcode tanggal. Simpan sebagai aturan.

```
ce_it        : lunar bulan=* tanggal=1   jam=07,13
cap_go       : lunar bulan=* tanggal=15  jam=07,13
chi_ji       : lunar bulan=* tanggal=2   jam=07,13   (opsional, mode_usaha)
cap_lak      : lunar bulan=* tanggal=16  jam=07,13   (opsional, mode_usaha)
dewa_dapur   : lunar bulan=12 tanggal=24 jam=07,13
cu_sek       : lunar bulan=12 tanggal=LAST jam=07,13,17
imlek        : lunar bulan=1  tanggal=1  jam=07,13,17
ciang_ang    : lunar bulan=1  tanggal=4  jam=07,13
dewa_rezeki  : lunar bulan=1  tanggal=5  jam=07,13
ti_kong      : lunar bulan=1  tanggal=9  jam=22:30 KIRIM_H-1
cap_go_meh   : lunar bulan=1  tanggal=15 jam=07,13,17
dewa_bumi    : lunar bulan=2  tanggal=2  jam=07,13
kwan_im      : lunar bulan=[2,6,9] tanggal=19 jam=07,13
kwan_tee     : lunar bulan=6  tanggal=24 jam=07,13
cioko_buka   : lunar bulan=7  tanggal=1  jam=07,13
cioko        : lunar bulan=7  tanggal=15 jam=07,13,17
tiong_chiu   : lunar bulan=8  tanggal=15 jam=07,13,17
chong_yang   : lunar bulan=9  tanggal=9  jam=07,13
wei_ya       : lunar bulan=12 tanggal=16 jam=07,13
peh_cun      : lunar bulan=5  tanggal=5  jam=07,13
ceng_beng    : SOLAR_TERM qingming  jam=05:30,07:00  window=H-10..H+10
tang_cek     : SOLAR_TERM dongzhi   jam=07,13
```

`mode_budaya = true` → hanya kirim: ceng_beng, ultah_lunar, ji_ri, tang_cek.

---

## LAMPIRAN E — NASKAH PESAN WA

Bahasa Indonesia santai + istilah Hokkien Medan. Hangat, tidak menggurui,
tidak menakut-nakuti. Maksimal ±400 karakter. Selalu ada 3 tombol.

**E1. Ce It / Cap Go, hari-H 07:00**
```
🌅 Selamat pagi, Bu. Hari ini *Ce It* (tanggal 1 Imlek).

Perlengkapan: hio, buah, teh 3 cup, kue
Bersihkan altar dulu ya.

[✅ Sudah sembahyang] [⏰ Nanti 1 jam] [🔕 Stop hari ini]
```

**E2. H-3 Imlek**
```
🗓️ Sabtu, 6 Feb 2027 = *IMLEK*
3 hari lagi. Belanja dulu yuk, Bu:
• Buah 5 macam • Kue keranjang
• Hio + lilin merah • Kertas emas

[🛒 Kirim ke anak] [✅ Sudah siap] [🔕 Nanti saja]
```

**E3. Ti Kong (kirim H-1 jam 22:30)**
```
🌙 Bu, sebentar lagi tengah malam — *Sembahyang Ti Kong*.

Jangan lupa: tebu, kue keranjang, hong kue, buah, hio besar.
Altar menghadap keluar.

[✅ Sudah sembahyang] [⏰ Nanti 1 jam] [🔕 Stop hari ini]
```

**E4. Ceng Beng (05:30)**
```
🌿 Pagi ini *Ceng Beng*.
Bawa: bunga, buah, kue, kim cua & gin cua, air teh, sumpit.
Berangkat pagi ya, Bu, sebelum panas.

[✅ Sudah ke makam] [⏰ Nanti 1 jam] [🔕 Stop hari ini]
```

**E5. Ulang tahun lunar**
```
🎂 Bu, hari ini *ulang tahun Mama* (15 bulan 8 lunar).
Mama genap 68 tahun.
🍜 Tradisi: mie panjang umur + telur merah

[✅ Sudah ucapkan] [📞 Ingatkan anak] [🔕 Stop hari ini]
```

**E6. Ji ri — tanpa emoji ceria**
```
Bu, hari ini peringatan *3 tahun Papa* (8 bulan 4 lunar).

Sesaji: buah, teh, gin cua, foto Papa.
Bersihkan hio lo dulu.

[✅ Sudah sembahyang] [⏰ Nanti 1 jam] [🔕 Stop hari ini]
```

**E7. Pengingat belanja H-1 (dikirim ke anak)**
```
Halo! Besok *Cap Go* di rumah Mama.
Daftar belanja: buah 5 macam, bunga, hio, kertas emas.
Mau bantu belikan?

[✅ Saya belikan] [📋 Lihat daftar] [🔕 Lewati]
```

---

## LAMPIRAN F — ESTIMASI BIAYA (untuk founder, bukan untuk kode)

| Fase | Biaya/bulan |
|---|---|
| Pilot manual (15–20 orang) | ± Rp 100rb |
| Pilot otomatis (30–50) — Sheets + Apps Script + Fonnte | Rp 50–150rb |
| Produksi (100 pelanggan) — WA resmi + pesan | ± Rp 1,0–1,5jt |
| Produksi (300 pelanggan) | ± Rp 2,3–3,0jt |

Setup sekali: Rp 0 kalau pasang sendiri, Rp 1,5–3jt kalau pakai freelancer
untuk sambungan WA resmi.
Unit economics paket Rp 249rb/tahun: kontribusi ± Rp 16rb/pelanggan/bulan.
**Balik modal operasional di ± 40–60 pelanggan tahunan.**

Angka ini estimasi, bukan hasil cek harga live. Verifikasi sebelum keluar uang.

---

## DEFINITION OF DONE (per fase)

Sebuah fase selesai hanya kalau SEMUA ini benar:
1. Golden test Lampiran B lulus, ditampilkan sebagai `X passed, 0 failed`
2. `SETUP.md` ditulis dengan langkah klik-per-klik, tanpa jargon
3. Tidak ada tanggal lunar yang di-hardcode
4. Tidak ada data 宜忌/jam baik yang dikarang
5. Ada cara bagi founder untuk melihat "pesan apa yang terkirim hari ini"
   tanpa membaca kode
6. Laporan ke founder maksimal 10 baris, bahasa manusia

## URUTAN KERJA

FASE 0 → berhenti, lapor → FASE 1 → berhenti, lapor → FASE 2 → berhenti, lapor
→ FASE 3 (uji ke nomor founder dulu) → berhenti, lapor → FASE 4 → FASE 5 nanti.

**Jangan pernah mengerjakan lebih dari satu fase dalam satu sesi.**