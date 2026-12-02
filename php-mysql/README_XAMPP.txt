=================================================================
PANDUAN MENJALANKAN HARVESTING.HEALTH DENGAN PHP & MYSQL (XAMPP/LARAGON)
=================================================================

1. UNDUH & EKSTRAK PROYEK
   - Unduh file ZIP proyek dari Google AI Studio melalui tombol Download.
   - Ekstrak file ZIP tersebut, lalu salin seluruh isi folder "php-mysql"
     ke dalam folder web server Anda, misalnya:
     * XAMPP  : C:\xampp\htdocs\harvesting-health\
     * Laragon: C:\laragon\www\harvesting-health\

2. JALANKAN APACHE & MYSQL
   - Buka XAMPP Control Panel (atau Laragon).
   - Klik "Start" pada modul Apache dan MySQL.
   - Pastikan Apache mod_rewrite aktif (aktif secara bawaan di XAMPP/Laragon).

3. IMPOR DATABASE MYSQL
   - Buka browser dan akses: http://localhost/phpmyadmin
   - Klik tab "Import" (Impor), pilih file:
     database/schema.sql (atau php-mysql/database/schema.sql)
   - Klik "Go" / "Import". Database "harvesting_health" dan seluruh
     tabel akan otomatis dibuat dalam keadaan bersih tanpa akun tiruan.

4. KONFIGURASI KONEKSI DATABASE (OPSIONAL)
   - Buka file: config/database.php
   - Pengaturan bawaan sudah cocok dengan XAMPP/Laragon standar:
     * Host: 127.0.0.1
     * Database: harvesting_health
     * User: root
     * Password: (kosong)
   - Jika MySQL Anda menggunakan password, ubah nilai DB_PASS di file tersebut.

5. BUKA APLIKASI DI BROWSER
   - Akses: http://localhost/harvesting-health/
   - Daftarkan akun Pengguna, Petugas Verifikasi, atau Ahli Gizi secara
     langsung untuk mulai menggunakan seluruh fitur.
