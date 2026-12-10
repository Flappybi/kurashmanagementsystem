# Sinkronisasi Kurash Management dan Web Scoreboard

Tanggal: 9 Oktober 2026
Status: rancangan disetujui pengguna; implementasi dan hasil verifikasi dicatat pada ledger rencana.

## Tujuan yang disepakati

Management app dan web scoreboard berjalan sebagai dua aplikasi terpisah. Saat scoreboard menentukan pemenang, management menyimpan hasil dan memperbarui bagan otomatis. Pertandingan berikutnya yang sudah memiliki dua atlet disiapkan di scoreboard dengan skor dan timer baru. Operator tetap memulai timer.

Lokasi management: `Downloads/Kurashtournamentmanagementapp-main/Kurashtournamentmanagementapp-main`.
Lokasi scoreboard: `Downloads/kurash-master-main/kurash-master-main`.
Port pengembangan tetap 3000 untuk management dan 8080 untuk scoreboard.

## Temuan kode

- Kedua aplikasi memiliki konfigurasi Firebase Realtime Database yang sama.
- Management menerbitkan `liveMatch` menggunakan `matchId`, tetapi belum berlangganan hasil.
- Scoreboard memiliki dua listener `liveMatch`, memakai `matchIndex`, dan menulis objek pemenang ke `tournament/matches`. Format ini tidak sesuai dengan model management.
- Reset scoreboard bergantung pada `matchIndex`, sehingga pergantian `matchId` belum mereset state dengan benar.
- Management sudah memiliki propagasi pemenang, BYE, penjadwalan berdasarkan putaran, dan pemeriksaan atlet/tatami yang sedang dipakai.
- Data event, atlet, drawing, dan hasil tersimpan di localStorage management. localStorage pada port berbeda tidak dibagikan.

## Pilihan pendekatan

1. **Firebase sebagai penghubung pertandingan (dipilih):** gunakan database yang sudah dikonfigurasi, samakan identitas laga, dan tambahkan hasil persisten. Mendukung dua port maupun dua perangkat yang memiliki akses database.
2. Server lokal khusus: memerlukan layanan tambahan dan konfigurasi jaringan. Tidak diperlukan untuk alur yang sudah menggunakan Firebase.
3. localStorage sebagai penghubung: tidak memenuhi kebutuhan dua aplikasi pada origin atau perangkat berbeda.

## Ruang lingkup dan kepemilikan data

Management menjadi sumber event, drawing, peserta, urutan laga, dan hasil bagan. Scoreboard menjadi pengendali skor, penalti, timer, dan penentuan pemenang pada laga yang dikirim management. Mode scoreboard manual tetap tersedia dan tidak mengirim hasil ke turnamen.

Tahap ini menggunakan satu saluran scoreboard `liveMatch`, sesuai sistem yang ada. Panitia memilih tatami yang dilayani ketika mengirim laga pertama. Setelah selesai, laga berikutnya dipilih pada tatami yang sama. Laga dari tatami lain tidak boleh menimpa saluran yang masih aktif. Menjalankan beberapa scoreboard serentak memerlukan saluran per tatami dan berada di luar tahap ini.

Management harus terbuka dalam satu tab pengendali pada browser yang menyimpan turnamen agar bagan dan antrean otomatis diproses. Listener hasil dipasang pada tingkat provider atau bridge global, sehingga tetap aktif ketika panitia berpindah halaman. Firebase tidak dijadikan penyimpanan seluruh turnamen dalam tahap ini.

## Kontrak penghubung

Payload `liveMatch` memakai versi protokol, `eventId`, `matchId`, `sessionId`, `tatami`, kategori, putaran, nomor laga, identitas kedua atlet, durasi, serta status `ready`, `live`, atau `finished`. `sessionId` baru dibuat setiap pengiriman laga baru atau pengulangan setelah reset. Update skor pada sesi yang sama tidak membuat sesi baru.

Management menerbitkan peserta dan sesi. Scoreboard mengirim status mulai, skor, detail poin/penalti, sisa timer, dan hasil pada sesi tersebut. Semua update harus memeriksa bahwa sesi aktif masih cocok, sehingga callback dari laga lama tidak mengubah laga baru.

Hasil final disimpan pada `matchResults/{sessionId}` dengan `eventId`, `matchId`, `sessionId`, ID kedua atlet, pemenang `blue` atau `green`, skor numerik kedua sisi, detail skor Kurash, alasan kemenangan, durasi pertandingan dalam milidetik, dan waktu selesai. Kunci sesi menggunakan ID yang aman untuk path Firebase. Rekaman hasil tetap ada setelah `liveMatch` berganti; hasil tidak hanya bergantung pada snapshot laga aktif.

Skor numerik menggunakan rumus yang sudah dipakai hook scoreboard untuk pembandingan poin; detail khalol, yonbosh, chala, dan penalti ikut disimpan agar informasinya tidak hilang. Pemenang eksplisit dari hook tetap menjadi penentu kemenangan. Integrasi tidak mengubah aturan penentuan pemenang yang sudah ada.

## Alur pertandingan

1. Panitia mengirim laga siap dari management. Peserta harus lengkap, drawing tervalidasi, dan atlet serta tatami tersedia. Management menyimpan identitas sesi sebelum menerbitkan laga.
2. Scoreboard menerima sesi baru dan secara atomik memuat identitas peserta, mereset poin, penalti, riwayat, pemenang, splash, dan timer. Timer berhenti pada durasi awal. Update sesi yang sama tidak mereset pertandingan.
3. Operator memulai timer. Management menandai laga aktif setelah menerima status mulai. Laga yang sudah disiapkan tetap mengunci saluran dan peserta terhadap pengiriman atau start lain yang berbenturan.
4. Saat hook scoreboard menentukan pemenang, scoreboard menyimpan hasil final. Indikator menunjukkan apakah pengiriman berhasil. Hasil disimpan untuk percobaan ulang jika koneksi gagal.
5. Management memvalidasi hasil dan menyimpan perubahan skor, pemenang, waktu, detail hasil, serta propagasi peserta babak berikutnya dalam satu perubahan drawing. Jika penyimpanan gagal, management tidak mengakui hasil dan tidak mengirim laga berikutnya.
6. Setelah hasil tersimpan, management mengakui sesi selesai dan memilih laga pending pertama pada tatami yang sama menggunakan urutan kontes yang sudah ada. BYE, peserta kosong, drawing belum tervalidasi, dan atlet yang sedang dipakai dilewati.
7. Laga berikutnya diterbitkan berstatus `ready`. Pengumuman pemenang sebelumnya tetap dapat ditampilkan dari snapshot hasil yang terpisah, sehingga pergantian peserta tidak mengubah nama pemenang pada splash. Timer baru menunggu operator.
8. Jika tidak ada laga siap, scoreboard menampilkan status menunggu; nama, kontrol, dan hasil lama tidak dianggap sebagai laga aktif baru. Listener management mencoba menyiapkan antrean kembali saat drawing atau ketersediaan peserta berubah.

## Ketahanan dan reset

- Hasil harus cocok dengan event, match, sesi, dan kedua ID peserta. Hasil lama setelah regenerate, reset, penghapusan drawing/event, atau pergantian sesi ditolak.
- Penerimaan hasil bersifat idempotent: hasil sesi yang sudah diterapkan tidak menyelesaikan laga kedua kali atau melompati antrean.
- Setelah reconnect/reload, hasil persisten yang belum diakui diproses kembali. Pengakuan hanya dikirim setelah penyimpanan lokal berhasil.
- Scoreboard menyimpan snapshot sesi dan hasil yang belum berhasil dikirim agar retry tidak mengirim state awal sebagai hasil.
- Reset laga aktif dikelola management dengan sesi baru. Reset lokal scoreboard tidak boleh diam-diam mengubah hasil yang sudah diakui. Aturan reset bagan yang menolak reset ketika babak turunannya sudah dimulai tetap berlaku.
- Mode sinkronisasi nonaktif tetap mendukung pencatatan hasil lokal. Mengaktifkan kembali sinkronisasi tidak boleh menimpa laga Firebase yang masih aktif tanpa tindakan panitia yang jelas.
- Kesalahan koneksi, izin database, atau storage ditampilkan. Klaim pengiriman berhasil menunggu respons Firebase.

## Perubahan kode yang dibutuhkan

Management: bridge sinkronisasi global; validator dan serializer protokol; metode penerimaan hasil atomik pada `TournamentContext`; penyimpanan sesi/acknowledgement; integrasi tombol dan status di `ContestOrder`; detail hasil dalam model serta validasi drawing; dokumentasi penggunaan dua aplikasi.

Scoreboard: satu listener sesi bertipe jelas; pemuatan/reset sesi atomik dalam `useKurashMatch`; pengiriman status, skor, dan hasil; retry dan status koneksi; kontrol skor/timer tetap dapat digunakan saat terhubung, sedangkan identitas peserta berasal dari management; penghapusan penggunaan `matchIndex` serta tombol next yang melewati antrean management.

## Kriteria penerimaan dan verifikasi

- Jalankan dua aplikasi pada port berbeda. Laga pertama tampil dengan peserta yang sama.
- Penentuan pemenang dari scoreboard saja menyimpan hasil dan memajukan atlet di bagan tanpa tombol ambil skor atau konfirmasi pemenang di management.
- Laga berikutnya pada tatami yang dipilih muncul otomatis; skor, penalti, pemenang, dan timer direset; timer belum berjalan.
- Snapshot skor berulang tidak mereset timer; hasil duplikat tidak melompati laga.
- Hasil sesi lama setelah reset/regenerate ditolak, termasuk callback winner yang terlambat.
- Koneksi terputus setelah laga selesai lalu kembali: hasil diterapkan tepat satu kali dan antrean berlanjut.
- Storage gagal: hasil lokal dan bagan tidak berubah sebagian; laga berikutnya belum dikirim.
- Berpindah halaman management tidak menghentikan listener.
- Setelah final atau ketika semua laga berikutnya belum siap, scoreboard menunjukkan menunggu dan tidak memulai laga kosong.
- Pertandingan pada tatami lain dan atlet yang sedang dipakai tidak mengambil alih saluran aktif.
- Uji otomatis mencakup protokol, propagasi hasil atomik, identitas sesi, retry, deduplikasi, dan pilihan laga berikutnya. Jalankan tes management, TypeScript kedua aplikasi, dan build kedua aplikasi. Uji dua browser terhadap Firebase dilakukan bila akses database tersedia; keterbatasan uji nyata dilaporkan secara eksplisit.

## Tahap berikutnya

Pengguna meninjau dokumen ini. Setelah disetujui, susun rencana implementasi dan pilih cara pelaksanaannya sebelum mengubah kode aplikasi.
