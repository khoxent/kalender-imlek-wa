# BACKLOG.md — Ide yang Ditunda (Fase 5)

Daftar fitur yang **sengaja ditunda** sesuai `PLAN.md`.
**Aturan:** Jangan kerjakan item di bawah ini sebelum ada **30 pelanggan berbayar**.

1. Kartu kalender bulanan (gambar untuk WA + PDF cetak kulkas)
2. Voice note pengingat dalam bahasa Hokkien Medan
3. Cari hari baik via chat WhatsApp
4. Planner Ceng Beng (daftar belanja, pembagian tugas keluarga, lokasi makam)
5. Silsilah keluarga sederhana
6. Marketplace / rujukan beli sesajen & perlengkapan sembahyang Medan
7. Ekspor jadwal (.ICS) ke Google Calendar
8. Multi-altar (rumah + toko / ruko)
9. Kerja sama B2B dengan rumah duka (pengingat 7, 49, 100 hari, 1 tahun, 3 tahun otomatis)

---

## Catatan Teknis & Produk untuk Fase Berikutnya (jangan dikerjakan sekarang)

10. `resetDate()` di `createReminderDispatcher` saat ini menghapus log (khusus simulasi Fase 0). Di produksi, log kirim wajib **append-only** (tidak pernah dihapus).
11. `getMergedSlotsForEvents` memakai `.slice(0, 3)` yang membuang slot ke-4 tanpa jejak. Di produksi, catat/peringatkan jika ada slot yang dipangkas.
12. Window Ceng Beng `'H-10..H+10'` sudah ditulis di aturan, tetapi belum dipakai untuk pengiriman pengingat bertahap.
13. Nama `dewa_bumi` ("Tua Pek Kong" vs "Hok Tek Ceng Sin") perlu konfirmasi ke vihara Medan; buat nama sejit bisa diubah sendiri oleh user.
14. `readTable_` di `gas/Code.gs` saat ini membaca seluruh tab `Log` setiap kali run. Pada skala ~300 pelanggan ini akan melambat. Rencana: arsip tab `Log` bulanan (mis. `Log-2027-02`) atau filter baca per tanggal.
