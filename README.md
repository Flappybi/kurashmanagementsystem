
# Kurash Tournament Management App

Aplikasi pengelolaan event, pendaftaran atlet, drawing, dan pencatatan hasil pertandingan. Desain awal berasal dari [Figma](https://www.figma.com/design/nptLyiESvf305XhhUxXFqH/Kurash-Tournament-Management-App).

## Menjalankan aplikasi

Jalankan perintah dari folder yang berisi `package.json`:

```powershell
npm ci
npm run dev
```

Buka `http://localhost:3000` (lihat alamat pada terminal jika port tersebut sedang digunakan).

```powershell
npm test
npm run typecheck
npm run build
```

Hasil build tersedia di `build/`. Pemeriksaan TypeScript mencakup kode aplikasi yang digunakan dari `src/main.tsx`, beserta konfigurasi Vite. Komponen template UI yang belum digunakan tidak termasuk pemeriksaan ini.

## Alur panitia

1. Buat event, pilih kategori usia dan gender, lalu atur kelas berat.
2. Daftarkan atlet pada kategori yang sesuai.
3. Buat drawing. Kategori dengan 2–5 atlet memakai round robin; 6 atlet atau lebih memakai single elimination. BYE maju otomatis.
4. Jika ada peringatan klub, tinjau di Drawing Validation. Auto-fix membuat ulang pasangan; konflik yang belum terselesaikan tetap ditampilkan. Panitia dapat menerima pasangan melalui Continue Without Changes.
5. Buka View Contest Order. Urutan laga disusun berdasarkan putaran, tanpa BYE. Drawing baru membagi laga ke jumlah tatami event. Diskualifikasi atlet dilakukan dari halaman Drawing sebelum laga dimulai. Dengan sinkronisasi aktif, pilih Siapkan di scoreboard; hasil dan laga berikutnya diproses otomatis sesuai bagian scoreboard di bawah. Untuk pencatatan lokal, nonaktifkan sinkronisasi, pilih Mulai laga berikutnya, isi skor, lalu pilih Biru menang atau Hijau menang. Pemenang masuk ke babak berikutnya. Atlet yang sedang bertanding atau sudah disiapkan tidak dapat mulai di tatami lain.
6. Juara round robin muncul setelah semua pertandingan selesai: peringkat 1 mendapat emas, peringkat 2 perak, dan peringkat 3 serta 4 mendapat perunggu jika tersedia. Klasemen dan lembar hasil diperbarui otomatis. Pada eliminasi, kalah langsung gugur tanpa repechage; pemenang final mendapat emas, lawannya perak, dan kedua atlet yang kalah di semifinal mendapat perunggu tanpa laga tambahan. Hasil tampil di Drawing dan Contest Order serta ikut dicetak.
7. Cetak jadwal dan hasil melalui tombol cetak.

Reset hasil satu pertandingan menghapus skor, waktu, dan hasilnya serta peserta turunannya yang masih menunggu. Reset satu hasil ditolak jika babak berikutnya sudah dimulai.

Reset Drawing menghapus seluruh drawing dan hasil kelas tersebut setelah konfirmasi; data atlet tetap tersimpan. Regenerate membuat drawing baru dan menghapus hasil lama setelah konfirmasi, termasuk jika pertandingan sudah dimulai. Kedua operasi hanya berlaku pada kelas dan event yang sedang dibuka.

Gunakan Atur Kelas Berat untuk menambah atau menghapus kelas setelah event dibuat. Hapus kelas juga tersedia langsung pada kartu kategori. Setelah konfirmasi jumlah data yang terdampak, kelas beserta atlet dan drawing terkait dihapus dari event tersebut. Penghapusan yang gagal atau terputus dipulihkan melalui catatan transaksi lokal.

Hapus event tersedia pada daftar All Events di halaman utama. Konfirmasi menampilkan nama event, jumlah atlet, dan jumlah pertandingan. Penghapusan mencakup seluruh kelas, atlet, drawing, dan hasil event tersebut; data event lain tetap tersimpan. Kegagalan penyimpanan membatalkan penghapusan melalui mekanisme pemulihan yang sama.

## Penyimpanan dan scoreboard

Data turnamen disimpan di localStorage browser yang digunakan, bukan di Firebase. Gunakan satu browser panitia sebagai sumber data turnamen. Membuka aplikasi di perangkat lain tidak memindahkan seluruh data turnamen.

Penulisan hasil ke localStorage dilakukan sebelum hasil diterapkan di layar. Jika penyimpanan gagal, hasil tidak dianggap tersimpan. Jika JSON tersimpan rusak, data asli dipertahankan dan perubahan diblokir sampai data dipulihkan; aplikasi menampilkan pesan kesalahan.

Drawing lama diberi ID yang menyertakan event dan kategori, dan hubungan antar-babak dipulihkan. Drawing lama yang memiliki pasangan kosong memerlukan regenerasi. Hasil lama yang tidak mencatat pemenang harus direset dan dicatat ulang.

Konfigurasi Firebase berada di `src/firebase.ts`. Management dan web scoreboard memakai database yang sama. Saluran sesi terpisah per event dan matras pada `liveMatches/{eventId}/{tatami}`; hasil final tersimpan di `matchResults/{sessionId}`, dan pengakuan penyimpanan management ada di `matchAcknowledgements/{sessionId}`. Kedua web harus menggunakan protokol versi 1 yang disertakan pada perubahan ini.

Jalankan management pada port 3000 dan scoreboard dari folder `../../kurash-master-main/kurash-master-main` pada port 8080 menggunakan `npm run dev` di masing-masing folder. Buka kedua alamat melalui browser. Untuk perangkat berbeda, kedua aplikasi perlu dapat diakses melalui jaringan atau hosting serta memiliki koneksi ke Firebase.

Pada View Contest Order, aktifkan Sinkronkan scoreboard Firebase, lalu pilih Siapkan di scoreboard atau Siapkan laga berikutnya pada tiap tatami. Di setiap perangkat scoreboard, pilih nomor tatami yang dilayani. Setiap tatami mempunyai saluran independen sehingga pertandingan dapat berlangsung bersamaan. Scoreboard memuat peserta dan timer berhenti. Operator memakai panel scoreboard untuk skor/penalti dan memulai timer. Ketika pemenang ditentukan, management otomatis menyimpan hasil, memperbarui bagan, dan menyiapkan laga berikutnya pada tatami yang sama. Timer laga baru tetap menunggu operator. Setelah final atau saat peserta berikutnya belum lengkap, scoreboard menampilkan menunggu.

Management memantau saluran per event dan matras. Gunakan satu tab management sebagai pengendali; tab itu boleh berpindah halaman dan harus tetap terbuka agar bagan serta antrean diproses. Management tetap menyimpan seluruh turnamen pada browser asal, sehingga membuka management di perangkat lain tidak memindahkan turnamen.

Hasil scoreboard tersimpan di perangkat dan dicoba kirim ulang ketika koneksi kembali. Management mengakui hasil hanya setelah penyimpanan lokal berhasil. Hasil ganda tidak melompati antrean; hasil sesi lama setelah reset/regenerate ditolak. Tombol Sinkronkan dan Coba sinkronkan lagi mencoba ulang pekerjaan tertunda. Reset hasil dilakukan dari management, bukan scoreboard terhubung. Menghapus drawing/event membatalkan sesi terkait saat sinkronisasi aktif kembali.

Sinkronisasi dapat dinonaktifkan untuk pencatatan lokal. Kontrol skor dan pemenang management tetap tersedia untuk laga lokal; mode lokal tidak mengirim sesi baru ke Firebase. Selesaikan atau reset sesi scoreboard aktif sebelum kembali mengelola pertandingan secara lokal.

Jika database menolak akses, aplikasi menampilkan error. Database perlu mengizinkan klien yang sudah digunakan untuk membaca dan menulis `liveMatches/{eventId}/{tatami}`, hasil sesi, dan acknowledgement sesuai peran. Aturan Firebase perlu mencakup struktur jalur baru ini. Sesi lama pada `liveMatch` tidak dipakai oleh alur multi-matras; hapus atau arsipkan node lama secara terpisah jika diperlukan.

Peringkat round robin mengikuti urutan panitia: menang 3 poin, seri 1 poin; poin sama ditentukan oleh rata-rata waktu dari laga yang dimenangkan, lebih cepat di atas. Jika waktunya sama (termasuk sama-sama sampai waktu habis), bandingkan jumlah Khalol pada laga kemenangan, lalu Yonbosh, lalu Chala. Satu Yonbosh lebih tinggi daripada berapa pun Chala pada waktu/poin yang sama; Khalol lebih tinggi daripada Yonbosh. Skor dari laga yang kalah atau seri tidak ikut jumlah skor kemenangan. Jika seluruh kriteria tersebut sama, selisih skor digunakan, lalu ID atlet untuk urutan yang konsisten.

Klasemen menampilkan rata-rata waktu menang dan jumlah Khalol/Yonbosh/Chala, serta menjadi sumber urutan medali. Data lama atau hasil manual yang tidak memiliki jenis skor kemenangan ditandai belum lengkap; jenis skor tidak ditebak dari skor numerik. Waktu kemenangan yang belum lengkap tidak dianggap 0 detik. Hasil dari web scoreboard menyimpan detail skor dan durasi yang dibutuhkan secara otomatis.

## Status verifikasi tahap pertama

Uji otomatis mencakup round robin 2?5 atlet dan eliminasi 6, 7, 8, 9, serta 16 atlet, dua perunggu, pembagian tatami, pemilihan laga berikutnya, lembar skor, dua event, BYE, perpindahan pemenang, skor dan juara, reset, migrasi drawing lama, data rusak, kegagalan penyimpanan, pembukaan kembali data, dan tombol panitia dalam mode lokal.

Tes integrasi baru menjalankan provider management dan hook scoreboard yang sebenarnya, dengan transport Firebase simulasi. Tes mencakup propagasi pemenang, kegagalan acknowledgement, retry, penyiapan laga berikutnya dengan timer berhenti, serta penolakan hasil setelah reset. Tes memerlukan source web scoreboard di lokasi saudara yang disebutkan di atas. Pemeriksaan visual browser dan uji tulis terhadap Firebase nyata belum dilakukan dalam sesi implementasi ini.
