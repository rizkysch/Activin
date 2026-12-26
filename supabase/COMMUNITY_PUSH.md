# Aktivasi notifikasi komunitas Activin

## Pembaruan panel admin dan hak hapus

Untuk proyek yang sudah memasang migrasi Tahap E, jalankan dua file baru ini lewat SQL Editor tanpa mengulang migrasi lama.

1. `migrations/20261227090000_owner_delete_activity.sql` menambahkan fungsi khusus pemilik. Admin tetap memakai kebijakan moderasi sebelumnya. Keduanya mengubah status menjadi `deleted` dan mempertahankan data. Trigger Tahap E membatalkan pengiriman otomatis yang masih berstatus `pending`. Pesan yang sudah dikirim atau sedang diproses tidak dapat ditarik kembali.
2. `migrations/20261227100000_admin_custom_push.sql` menambahkan pengumuman dan memperbarui fungsi pengambilan tugas. Jika pekerja lama berjalan, jeda Cron sebelum migrasi dengan perintah pada bagian pemantauan. Setelah migrasi, deploy versi terbaru `dispatch-community-push` dan aktifkan penjadwal sesuai bagian 2. Jangan mulai mengirim pengumuman menggunakan versi pekerja lama.

### Uji terbatas pada satu HP

1. Di HP penerima buka **Profil → Notifikasi** dan aktifkan **Notifikasi komunitas**. Izin perangkat harus aktif. Langganan mencakup pengumuman admin dan rekomendasi sesuai minat.
2. Buka **Profil → Perangkat saya**. Jika token berubah, ketuk **Sinkronkan ulang perangkat**. Pilih **Ambil Expo → Salin token**. Di Android, **Ambil Firebase (FCM)** juga bisa digunakan untuk pengumuman komunitas sesudah sinkronisasi. Server mencocokkan sidik jari SHA-256 token FCM dengan token Expo terdaftar. Jangan memakai private key Firebase atau mengirim token lewat chat.
3. Buka **Profil → Panel Admin → Pengumuman komunitas → Satu perangkat**. Tempel token, isi judul dan pesan, lalu periksa pratinjau. Pratinjau hanya menghitung perangkat. Tekan **Konfirmasi dan kirim** hanya jika siap mengirim pesan nyata. Ketuk notifikasi untuk membuka tab Aktivitas.
4. Untuk pesan berdasarkan minat, pilih kategori. **Semua perangkat** juga mencakup perangkat admin yang berlangganan. Satu pengguna dapat memiliki beberapa perangkat. Jumlah saat pratinjau bisa berbeda dari jumlah akhir jika langganan berubah.
5. Periksa status melalui kueri di bagian 4. Pesan masuk antrean belum berarti sudah diterima. Jika respons konfirmasi terputus, ulangi di pratinjau yang sama supaya ID permintaannya tetap sama.

Untuk menghapus kegiatan sebagai pembuat, buka **Aktivitas Saya → Saya buat → detail → Hapus kegiatan saya**. Untuk admin, gunakan **Panel Admin → Moderasi aktivitas → pilih kegiatan → Hapus**. Uji dengan kegiatan khusus pengujian.

Jalankan dari folder proyek Activin. Tahapan ini mengubah server. Gunakan proyek uji lebih dahulu jika tersedia.

## 1. Periksa jalur persetujuan

- Cari pemanggil fungsi lama `notify-new-activity` pada aplikasi admin, webhook, dan penjadwal. Hentikan pemanggilan lama sebelum pengguna mendaftar. Fungsi tersebut tidak memeriksa minat. Dua jalur aktif bisa mengirim ganda atau mengabaikan pilihan perangkat. Jangan hapus fungsi lama sebelum memeriksa dependensinya.
- Pastikan admin mengubah status kegiatan dari `pending` menjadi `approved` dan menetapkan `reviewed_by` ke ID profil admin dalam transaksi yang sama. Kolom `created_by` harus terisi. Trigger mengandalkan kebijakan moderasi yang membatasi pembaruan aktivitas ke admin.
- Pastikan FCM V1 untuk Android atau APNs untuk iOS sudah dikonfigurasi di EAS proyek yang sama. Gunakan `eas credentials`. Jangan simpan private key di aplikasi. [Panduan FCM Expo](https://docs.expo.dev/push-notifications/fcm-credentials/).

## 2. Aktifkan database dan fungsi

1. Di Supabase SQL Editor, jalankan hanya `migrations/20261226090000_approved_activity_push.sql`. Migrasi mengandalkan tabel dan kebijakan moderasi yang sudah ada di proyek online. Jangan menjalankan seluruh riwayat lokal dengan `db push`. Jika ada token duplikat antar akun, indeks unik akan membatalkan migrasi. Tinjau kepemilikan token dahulu.
2. Di Dashboard, aktifkan ekstensi `pg_cron` dan `pg_net`. Pastikan Vault dan `pgcrypto` di skema `extensions` aktif.
3. Buat nilai acak rahasia menggunakan generator pengelola kata sandi dengan minimal 32 byte acak, misalnya 64 karakter heksadesimal. Gunakan nilai yang sama di Edge Functions → Secrets dengan nama `COMMUNITY_WORKER_SECRET` dan di Vault dengan nama `activin_worker_secret`. Tambahkan `activin_project_url` di Vault dengan nilai `https://<PROJECT_REF>.supabase.co` tanpa garis miring akhir. Jangan masukkan nilai rahasia ke chat, file aplikasi, atau riwayat SQL.
4. Fungsi memakai `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` bawaan server. Jika Expo Push Security diaktifkan, tambahkan `EXPO_ACCESS_TOKEN` di Edge Functions → Secrets. Demo pengiriman langsung dari HP bisa ditolak dalam mode itu. Jangan menyalin access token Expo ke client.
5. Dari PowerShell, jalankan perintah berikut setelah mengganti placeholder dengan project ref Activin.

   ```powershell
   supabase functions deploy dispatch-community-push --project-ref <PROJECT_REF> --no-verify-jwt
   ```

   Fungsi ini hanya untuk penjadwal. JWT gateway dinonaktifkan khusus fungsi ini karena handler memeriksa tanda tangan HMAC-SHA256 dan waktu permintaan dengan toleransi 90 detik. POST tanpa tanda tangan yang valid ditolak dengan HTTP 401. Antrean pg_net hanya menyimpan waktu dan tanda tangan sementara. Rahasia tetap berada di Vault dan Edge Secrets. Jangan menerapkan opsi ini pada endpoint pengguna. Server menentukan penerima dan isi pesan. [Panduan Supabase Cron](https://supabase.com/docs/guides/functions/schedule-functions).
6. Periksa jumlah tugas tertunda sebelum melanjutkan. Jalankan `schedule-community-push.sql` di SQL Editor ketika siap mengirim notifikasi nyata. Cron memeriksa antrean setiap menit. Tidak ada pengiriman untuk aktivitas lama yang sudah disetujui sebelum trigger dipasang.

## 3. Verifikasi di HP

Gunakan development build dengan Metro `npx expo start --dev-client`. Gunakan tiga akun terpisah jika memungkinkan, yaitu penyelenggara, penerima, dan admin.

1. Di HP penerima, buka Akun, pilih Sport, aktifkan “Aktivitas baru sesuai minat”, lalu izinkan notifikasi. Token lama dan registrasi demo tidak otomatis mengaktifkan langganan. Pilihan ini berlaku per perangkat. Keluar akun melepaskan token perangkat.
2. Sebagai penyelenggara, ajukan kegiatan Sport dengan jadwal mendatang. Saat masih pending, belum ada tugas pengiriman. Pemilik kegiatan tidak menerima push untuk kegiatan itu.
3. Setujui kegiatan sebagai admin. Pada siklus Cron berikutnya, periksa HP penerima. Ketuk notifikasi untuk membuka detail kegiatan yang sesuai. Perubahan judul tanpa perubahan status tidak membuat kiriman baru.
4. Ulangi dengan kategori yang tidak dipilih, atau matikan sakelar. Tidak boleh ada push dari jalur ini. Sakelar konfirmasi bergabung terpisah, disimpan di SecureStore per akun di HP itu. Pengingat jadwal manual dan demo praktikum tetap terpisah.

## 4. Pemantauan

Kueri berikut hanya menampilkan agregat.

```sql
select state, error_code, count(*) as total
from public.community_push_jobs
group by state, error_code order by state;

select count(*) as perangkat_aktif
from public.push_tokens where community_enabled;

select jobname, active from cron.job where jobname='activin-community-push';
```

Periksa juga log fungsi di Dashboard. Satu pemanggilan mengambil hingga 100 tiket baru dan 100 tanda terima. Tugas `receipt` diperiksa setelah 15 menit. Status `delivered` berarti penyedia push menerima pesan, tanpa jaminan pengguna sudah melihatnya. HTTP 429/5xx dan pembatasan laju tiket dicoba ulang dengan jeda bertambah. Respons pengiriman yang hilang ditandai `unknown` agar tidak langsung dikirim dua kali. Tugas tertunda kedaluwarsa setelah 23 jam. `DeviceNotRegistered` menghapus token dan riwayat tugas yang terikat padanya. Periksa jumlahnya di log fungsi. [Panduan tiket dan receipt Expo](https://docs.expo.dev/push-notifications/sending-notifications/).

Untuk menjeda pengiriman, jalankan `select cron.unschedule('activin-community-push');`. Tugas baru masih dapat masuk selama trigger aktif. Tinjau antrean sebelum menjadwalkan ulang.
