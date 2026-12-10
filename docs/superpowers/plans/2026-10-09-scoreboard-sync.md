# Kurash Scoreboard Sync Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Dua aplikasi berjalan terpisah; hasil scoreboard memperbarui bagan dan menyiapkan laga berikutnya secara otomatis.

**Architecture:** Firebase membawa satu sesi pertandingan aktif dan hasil persisten per sesi. Management menyimpan hasil secara atomik sebelum mengakui hasil dan menerbitkan sesi berikutnya. Bridge global tetap aktif ketika halaman management berganti.

**Tech Stack:** React 18, TypeScript, Vite, Firebase Realtime Database, localStorage, node:test.

**Spec:** `../specs/2026-10-09-scoreboard-sync-design.md`.

## Global Constraints

- Port pengembangan tetap 3000 untuk management dan 8080 untuk scoreboard.
- Tahap ini menggunakan satu saluran scoreboard `liveMatch`, sesuai sistem yang ada.
- Operator tetap memulai timer.
- Management menjadi sumber event, drawing, peserta, urutan laga, dan hasil bagan.
- Hasil final disimpan pada `matchResults/{sessionId}`.
- Management harus terbuka dalam satu tab pengendali pada browser yang menyimpan turnamen.
- Hasil harus cocok dengan event, match, sesi, dan kedua ID peserta.
- Pengakuan hanya dikirim setelah penyimpanan lokal berhasil.
- Direktori yang diperiksa tidak memiliki repository Git. Jangan membuat repository baru hanya untuk memenuhi langkah commit; dokumentasikan perubahan dan pemeriksaan lokal.

## Review Focus

1. Nilai chala menghasilkan setengah poin; validator management harus menerima skor kelipatan 0,5, tetap menolak NaN, negatif, infinity, dan angka terlalu besar (Task 1).
2. Dua pengiriman laga yang berdekatan atau tab scoreboard lama tidak boleh mengambil alih sesi yang masih aktif (Tasks 3, 4).
3. Reconnect setelah hasil tersimpan tetapi sebelum acknowledgement tidak boleh menggandakan hasil atau melewati laga (Task 3).
4. WinnerSplash harus mempertahankan nama pemenang ketika sesi baru sudah dimuat (Task 4).
5. Menghapus event/drawing ketika sesi aktif lalu menerima callback lama harus membersihkan saluran sendiri dan menolak hasil lama (Tasks 2, 3).

## File Structure

Paths berikut relatif terhadap masing-masing root aplikasi pada spec.

Management:
- Create `src/lib/scoreboardProtocol.ts`: kontrak, validator, pembentukan sesi, dan pemilihan antrean.
- Create `src/context/ScoreboardSyncContext.tsx`: koneksi, publikasi sesi, listener hasil, acknowledgement, retry, reservasi, dan status untuk UI.
- Modify `src/context/TournamentContext.tsx`: metadata sesi/hasil serta operasi penerimaan hasil atomik.
- Modify `src/lib/tournament.ts`, `src/lib/validation.ts`: skor setengah poin dan validasi metadata baru.
- Modify `src/App.tsx`, `src/components/ContestOrder.tsx`: bridge global dan kontrol saluran tunggal.
- Create `tests/scoreboard-sync.cjs`; extend `tests/tournament.cjs`; update `README.md`.

Scoreboard:
- Create `src/lib/scoreboardProtocol.ts`: kontrak wire identik dengan management, tanpa import lintas root.
- Create `src/hooks/useScoreboardSync.ts`: satu listener, snapshot lokal, transaksi sesi, hasil persisten dan retry.
- Modify `src/hooks/useKurashMatch.ts`: pemuatan sesi atomik dan snapshot skor terstruktur.
- Modify `src/components/KurashScoreboard.tsx`: status, kontrol terhubung, snapshot splash, dan mode menunggu.
- Modify `src/components/ControlPanel.tsx` bila dibutuhkan untuk menonaktifkan reset sesi terhubung.
- Create `tests/scoreboard-sync.cjs`; modify `package.json` untuk test runner; update `README.md`.

## Task 1: Kontrak sesi dan hasil, serta kompatibilitas skor

**Interfaces:** `LiveMatchSession` memiliki `protocolVersion: 1`, `eventId`, `matchId`, `sessionId`, `tatami`, `category`, `round`, `matchNumber`, `matchDuration`, `blue`, `green`, `status: 'ready' | 'live' | 'finished'`, `updatedAt`. Peserta memiliki `id`, `name`, `club`, `country`, `score`, dan optional detail poin/penalti. `ScoreboardResult` memiliki identitas sesi dan peserta, `winner: 'blue' | 'green'`, `scores`, `details`, `winReason`, `winDuration`, `endTime`.

**Produces:** `isLiveMatchSession(value: unknown): value is LiveMatchSession`; `isScoreboardResult(value: unknown): value is ScoreboardResult`; `createSession(eventId: string, match: Match, duration?: number): LiveMatchSession`; `selectNextMatch(drawings: Drawing[], eventId: string, tatami: number): Match | undefined`. Default durasi 240 detik sesuai scoreboard saat ini. Session ID memakai UUID aman untuk Firebase.

- [ ] Tulis tes validator: sesi valid diterima, payload lama `matchIndex` ditolak, ID peserta kosong ditolak, winner objek ditolak, skor `0.5` diterima, skor negatif/NaN/infinity ditolak; UUID tidak mengandung karakter path terlarang.
- [ ] Jalankan `node --test tests/scoreboard-sync.cjs` pada management; pastikan gagal karena modul belum tersedia.
- [ ] Implementasikan kontrak pada kedua root. Validasi skor dengan nilai finite, nonnegatif, dan `Number.isSafeInteger(score * 2)`. Sesuaikan pemeriksaan skor di `changeMatch`; input management memakai `step="0.5"` dan pesan validasi sesuai.
- [ ] Implementasikan `selectNextMatch` memakai `getContestOrder`, satu event/tatami, peserta lengkap, dan pengecualian atlet live. Tes BYE, laga belum lengkap, beda event/tatami, dan atlet sedang digunakan.
- [ ] Jalankan tes protokol dan `npm test` management; hasil seluruhnya lulus. Periksa kedua kontrak memiliki struktur wire yang identik.

## Task 2: Penyimpanan hasil dan reservasi atomik di management

**Interfaces:** extend `Match` dengan `scoreboardSessionId?: string`, `scoreboardResult?: ScoreboardResult`, `scoreboardPrepared?: boolean`. Tambahkan context `prepareScoreboardMatch(session: LiveMatchSession): void`, `applyScoreboardResult(result: ScoreboardResult): 'applied' | 'duplicate'`, dan `markScoreboardStarted(session: LiveMatchSession): void`.

- [ ] Tulis tes context untuk hasil valid memajukan peserta, hasil identik menghasilkan `duplicate`, hasil salah event/sesi/peserta ditolak, hasil lama setelah reset/regenerate ditolak, dan storage failure meninggalkan skor, hasil, serta peserta turunan tetap sama.
- [ ] Jalankan `npm test`; tes baru gagal karena metode belum tersedia.
- [ ] Implementasikan reservasi dengan satu perubahan drawing tersimpan. Reservasi mengunci tatami dan atlet terhadap start/persiapan lain. Status `pending` dengan reservasi dibedakan dari `live`; status live dimulai saat scoreboard mengirim mulai.
- [ ] Implementasikan hasil memakai snapshot `drawingsRef.current`, validasi sesi serta peserta, `changeMatch` untuk propagasi, lalu tepat satu `commitDrawings`. Terapkan waktu selesai/durasi scoreboard dan detail hasil sebelum commit. Izinkan hasil ready hanya pada reservasi cocok untuk kasus hasil diterima sebelum status mulai.
- [ ] Reset membersihkan metadata sesi/hasil/reservasi; penghapusan dan regenerate menginvalidasi sesi. Validator drawing memeriksa metadata baru tanpa merusak drawing lama.
- [ ] Jalankan `npm test` dan `npm run typecheck`; seluruh tes lama dan baru lulus.

## Task 3: Bridge management dan antrean otomatis

**Consumes:** Task 1 contracts dan Task 2 context methods.
**Produces:** `useScoreboardSync()` management dengan `connected`, `syncEnabled`, `notice`, `error`, `activeSession`, `prepare(matchId: string): Promise<void>`, `retry(): Promise<void>`, dan `setSyncEnabled(enabled: boolean): void`.

- [ ] Buat mock Firebase dengan callback listener, transaksi, dan kegagalan write. Tes hasil disimpan sebelum acknowledgement, replay setelah reload, duplicate callback, retry publikasi, konflik saluran aktif, dua prepare simultan, dan callback setelah event dihapus.
- [ ] Jalankan `node --test tests/scoreboard-sync.cjs`; tes bridge gagal sebelum implementasi.
- [ ] Pasang provider sync di dalam `TournamentProvider` pada `App`. Listener koneksi, sesi, dan hasil memiliki unsubscribe. Pisahkan metode publikasi dari penerimaan hasil agar tidak terjadi loop.
- [ ] Simpan reservasi sebelum publikasi; gunakan transaksi bersyarat untuk mengambil saluran kosong/selesai. Jika publikasi gagal, sesi tetap bisa dicoba ulang, tidak dianggap berhasil. Gunakan lock lokal untuk operasi berurutan dan transaksi sesi untuk konflik klien.
- [ ] Listener hasil memanggil operasi atomik, lalu menulis `matchAcknowledgements/{sessionId}`. Setelah acknowledgement tersimpan, pilih laga berikutnya pada tatami yang sama dari snapshot terbaru dan publikasikan `ready`. Pulihkan pekerjaan tertunda dari metadata sesi/hasil drawing setelah reload.
- [ ] Ketika tidak ada laga siap, kosongkan hanya sesi sendiri yang sudah selesai dan tampilkan menunggu. Evaluasi ulang antrean pada perubahan drawing. Invalidate saluran sendiri saat reset/delete; callback yang tidak cocok diabaikan dengan status yang jelas.
- [ ] Refactor `ContestOrder` memakai hook bridge, mengganti pengiriman/import langsung. Tampilkan siap versus aktif, retry, koneksi, dan pilihan sinkronisasi; mode lokal mempertahankan kontrol manual.
- [ ] Jalankan `npm test`, `npm run typecheck`, dan `npm run build`; termasuk tes listener tetap hidup setelah navigasi.

## Task 4: Scoreboard memuat sesi dan mengirim hasil

**Interfaces:** tambah `loadSession(session: LiveMatchSession, snapshot?: MatchState): void` pada `useKurashMatch`; satu state update memuat peserta, kategori, putaran, durasi, dan mereset seluruh state pertandingan. `useScoreboardSync` scoreboard menerima state dan callback load; mengembalikan sesi aktif, koneksi, status hasil, error, retry, dan mode manual/menunggu.

- [ ] Tambahkan test runner node:test menggunakan transform TypeScript esbuild yang tersedia dari toolchain. Tulis tes pergantian sesi mereset state sekali, update sesi sama tidak mereset timer, late winner tidak ditulis ke sesi baru, manual winner tidak masuk turnamen, serta snapshot restore dan retry hasil.
- [ ] Jalankan `node --test tests/scoreboard-sync.cjs`; tes gagal sebelum hook diimplementasikan.
- [ ] Implementasikan satu listener `liveMatch`; terapkan sesi baru secara atomik. Bedakan koneksi database dari keberadaan laga. Ketiadaan sesi valid menampilkan menunggu atau mode manual yang dipilih operator, bukan peserta turnamen lama.
- [ ] Kirim status mulai/skor dengan transaksi yang memeriksa sesi aktif. Simpan snapshot lokal per sesi, abaikan event snapshot sesi lama, dan pulihkan skor/timer berhenti setelah reload. Hasil winner dibuat dari snapshot sesi dan state yang sama, lalu disimpan lokal sebelum Firebase write.
- [ ] Tulis hasil persisten per session ID, retry setelah reconnect, dan jangan menganggap berhasil sebelum write selesai. Hindari menimpa hasil sesi yang sudah tercatat dengan payload berbeda.
- [ ] Hapus listener ganda, FORCE_ENABLE_CONTROL, pemakaian `matchIndex`, dan tombol next lama. Kontrol skor/timer berfungsi saat tersambung, identitas peserta dikunci. Reset sesi tersambung diarahkan ke management; mode manual mempertahankan reset lokal.
- [ ] WinnerSplash menggunakan snapshot nama/pemenang/alasan terpisah. Tes splash lama tetap benar ketika laga berikutnya dimuat dan timer baru tetap berhenti.
- [ ] Jalankan `npm test`, `npx tsc --noEmit -p tsconfig.app.json`, dan `npm run build` scoreboard; semua lulus. Jalankan lint dan pisahkan kegagalan lama dari perubahan ini.

## Task 5: Verifikasi dua aplikasi dan petunjuk penggunaan

- [ ] Jalankan pemeriksaan akhir management: `npm test`, `npm run typecheck`, `npm run build`. Jalankan test, typecheck, dan build scoreboard sesuai Task 4.
- [ ] Jalankan kedua dev server dan uji dua tab pada port 3000/8080: buat event/drawing, kirim laga, mulai timer, tentukan pemenang dengan kontrol scoreboard, lihat bagan dan laga berikutnya tanpa tombol manual management.
- [ ] Uji pindah halaman management, reset/regenerate, reconnect, akhir antrean, dan penolakan tatami lain. Gunakan Firebase nyata bila tersedia; jika izin/koneksi menghalangi, laporkan batas uji dan hasil mock secara terpisah.
- [ ] Update README kedua root: perintah dev, port, satu browser management sebagai sumber turnamen, cara memilih tatami, auto-next dengan timer manual, retry koneksi, dan batas satu saluran.
- [ ] Tinjau diff terhadap spec; pastikan tidak ada data turnamen lama terhapus, konfigurasi database tidak berubah tanpa kebutuhan, dan tidak ada klaim lulus tanpa output pemeriksaan.

## Execution Handoff

Rekomendasi: **Native**, implementasi berurutan dalam sesi ini, karena kontrak sesi, penyimpanan atomik, dan retry kedua aplikasi saling bergantung. Review akhir independen dapat dijalankan setelah pengguna memilih cara pelaksanaan yang mengizinkan reviewer.

Alternatif: **Subagent-driven**, implementer dan reviewer terpisah untuk setiap task. Lebih banyak pemeriksaan independen, dengan overhead konteks lebih besar.

Rencana ditinjau dan disetujui pengguna, kemudian dijalankan langsung dalam sesi ini. Hasil pemeriksaan, penyesuaian, dan keterbatasan dicatat pada `2026-10-09-scoreboard-sync-progress.md`.
