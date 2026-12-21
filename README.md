# Activin

Activin adalah aplikasi mobile React Native berbasis Expo, TypeScript, dan Expo Router. Aplikasi ini memuat daftar aktivitas, akun Supabase, fitur perangkat, serta demo notifikasi Modul 6.

## Persiapan

- Node.js dan npm
- Akun Supabase untuk fitur autentikasi dan data aktivitas
- Akun Expo untuk membuat build Android dengan EAS
- HP Android untuk menguji push notification

## Instalasi dan menjalankan aplikasi

Pasang dependensi dari folder proyek:

```bash
npm install
npx expo start
```

Untuk fitur native seperti push notification, gunakan build Android, bukan Expo Go. Lihat bagian **Build Android** di bawah.

## Konfigurasi Supabase

Buat file `.env` di root proyek dan isi dengan Project URL serta publishable/anon key dari Supabase:

```env
EXPO_PUBLIC_SUPABASE_URL=https://PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

Jangan gunakan service role key di aplikasi mobile. Aktifkan Email provider di pengaturan Authentication Supabase jika ingin menggunakan pendaftaran dan login email.

Untuk build EAS, daftarkan kedua variabel pada environment build yang dipakai. Contoh untuk profil `preview`:

```bash
npx eas-cli env:set --name EXPO_PUBLIC_SUPABASE_URL --value "https://PROJECT_REF.supabase.co" --environment preview --visibility plaintext
npx eas-cli env:set --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value "SUPABASE_PUBLISHABLE_OR_ANON_KEY" --environment preview --visibility sensitive
```

Variabel lokal `.env` tidak otomatis tersedia di build cloud EAS. Setelah mengubah environment variable, buat build baru.

## Push notification

Expo Push Token dan notifikasi lokal diuji dari **Lab Perangkat**:

- **Demo Modul 6: notifikasi lokal** untuk mengirim, menjadwalkan 10 detik, dan membatalkan jadwal demo.
- **Demo Modul 6: registrasi push** untuk meminta izin, memperoleh token, dan mengirim push test.
- **Demo Modul 6: receiver & routing** untuk melihat payload saat foreground dan mencoba routing.

Push notification Android membutuhkan:

1. EAS project yang sudah terhubung.
2. `google-services.json` dari Firebase dengan package `com.rizkymaulanav.Activin`, dirujuk melalui `android.googleServicesFile` di `app.json`.
3. Google Service Account key FCM v1 yang ditautkan di Expo project untuk aplikasi Android yang sama.
4. Build Android baru setelah mengubah konfigurasi native.

Jangan commit private key service account Firebase. File tersebut sudah dikecualikan lewat `.gitignore`. `google-services.json` berisi konfigurasi client Firebase dan berbeda dari private key service account.

## Build Android dengan EAS

Login dan hubungkan proyek jika belum dilakukan:

```bash
npx eas-cli login
npx eas-cli init
npx eas-cli build:configure --platform android
```

Profil `preview` menghasilkan build internal yang dapat dipasang untuk pengujian di HP:

```bash
npx eas-cli build --platform android --profile preview
```

Setelah build selesai, buka tautan instalasi dari HP Android. Untuk memeriksa status FCM v1:

```bash
npx eas-cli credentials --platform android
```

Pilih profil yang digunakan oleh build, lalu **Google Service Account → Manage your Google Service Account Key for Push Notifications (FCM V1)**. Pastikan key terpasang pada `com.rizkymaulanav.Activin`.

## Pengujian notifikasi

1. Pasang build terbaru pada HP Android.
2. Buka **Lab Perangkat → Demo Modul 6: registrasi push**, izinkan notifikasi, lalu ambil Expo Push Token.
3. Kirim remote push test dan pastikan notifikasi diterima.
4. Untuk menguji routing ke detail aktivitas, kirim payload berikut melalui Expo Push Tool, lalu ketuk notifikasinya:

   ```json
   {
     "screen": "activity",
     "activityId": 1
   }
   ```

   Ganti `activityId` dengan ID aktivitas yang tersedia. Detail aktivitas memerlukan pengguna yang sudah login.

Jangan membagikan Expo Push Token secara publik. Token dapat digunakan untuk mengirim notifikasi ke perangkat terkait.

## Catatan pengembangan

- Rute aplikasi dikelola melalui file di folder `app` menggunakan Expo Router.
- Konfigurasi Supabase lokal berada di `.env`, sedangkan nilai untuk build EAS dikelola di environment `preview`, `production`, atau `development`.
- Jalankan `npm run lint` untuk pemeriksaan lint.
