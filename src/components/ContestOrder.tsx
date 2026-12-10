import { useEffect, useRef, useState } from 'react';
import { useTournament, Match, MatchWinner } from '../context/TournamentContext';
import { ref, set, get, onValue } from 'firebase/database';
import { db } from '../firebase';
import { getContestOrder } from '../lib/tournament';
import { MedalResults } from './MedalResults';
import { useScoreboardSync } from '../context/ScoreboardSyncContext';
import { ArrowLeft, Play, RefreshCw, Printer, Trophy } from 'lucide-react';

interface ContestOrderProps {
  eventId: string;
  onNavigate: (screen: 'category-view', eventId?: string) => void;
}

export function ContestOrder({ eventId, onNavigate }: ContestOrderProps) {
  const sync = useScoreboardSync();
  const { getEvent, drawings, startMatch, updateMatchScore, finishMatch, disqualifyMatch, resetMatch, calculateTournamentWinners } = useTournament();
  const event = getEvent(eventId);
  const [filter, setFilter] = useState('all');
  const [connected, setConnected] = useState(false);
  const [syncEnabled, setSyncEnabled] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [championsPrint, setChampionsPrint] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    const finishPrint = () => setChampionsPrint(false);
    window.addEventListener('afterprint', finishPrint);
    return () => window.removeEventListener('afterprint', finishPrint);
  }, []);
  const printChampions = () => {
    setChampionsPrint(true);
    window.setTimeout(() => window.print(), 50);
  };
  const eventDrawings = drawings.filter(d => d.eventId === eventId);
  const matches = getContestOrder(eventDrawings);
  const winners = calculateTournamentWinners(eventId);
  const athleteBusy = (match: Match) => matches.some(m => (m.status === 'live' || m.scoreboardPrepared) && [m.blue?.id, m.green?.id].some(id => id && [match.blue?.id, match.green?.id].includes(id)));

  useEffect(() => onValue(ref(db, '.info/connected'), snap => setConnected(snap.val() === true), () => setConnected(false)), []);

  const publish = async (match: Match) => {
    if (sync) { setNotice('Hasil dicatat di browser ini. Mode lokal tidak mengirim pertandingan ke scoreboard.'); return; }
    if (!syncEnabled) { setNotice('Hasil dicatat di browser ini. Sinkronisasi scoreboard dinonaktifkan.'); return; }
    if (!connected) { setNotice('Hasil dicatat di browser ini. Firebase belum terhubung; gunakan Sinkronkan saat koneksi tersedia.'); return; }
    try {
      await set(ref(db, `liveMatches/${eventId}/${match.tatami ?? 1}`), {
        eventId, matchId: match.id, matchNumber: match.matchNumber, category: match.category, round: match.round,
        tatami: match.tatami ?? 1, status: match.status === 'finished' ? 'finished' : 'ready', winner: match.winner ?? null,
        blue: { name: match.blue?.name ?? '', club: match.blue?.club ?? '', score: match.scores?.blue ?? 0 },
        green: { name: match.green?.name ?? '', club: match.green?.club ?? '', score: match.scores?.green ?? 0 }, updatedAt: Date.now(),
      });
      setNotice('Scoreboard Firebase diperbarui.');
    } catch { setNotice('Hasil tetap dicatat di browser ini. Sinkronisasi Firebase gagal; periksa koneksi dan izin database, lalu coba Sinkronkan.'); }
  };
  const run = async (operation: () => void | Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(''); setNotice('');
    try { await operation(); } catch (e) { setError(e instanceof Error ? e.message : 'Operasi gagal.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const start = (match: Match) => run(async () => {
    if (sync?.syncEnabled) {
      await sync.prepare(match.id); return;
    }
    startMatch(match.id); await publish({ ...match, status: 'live', scores: { blue: 0, green: 0 } });
  });
  const saveScore = (match: Match, side: 'blue' | 'green', value: string) => {
    if (value === '') return;
    try { updateMatchScore(match.id, { ...(match.scores ?? { blue: 0, green: 0 }), [side]: Number(value) }); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Skor tidak valid.'); }
  };
  const finish = (match: Match, winner: MatchWinner) => {
    const label = winner === 'draw' ? 'seri' : `pemenang ${winner === 'blue' ? match.blue?.name : match.green?.name}`;
    if (!window.confirm(`Selesaikan pertandingan dengan ${label}? Skor ${match.scores?.blue ?? 0}–${match.scores?.green ?? 0}.`)) return;
    return run(async () => { finishMatch(match.id, winner); await publish({ ...match, status: 'finished', winner }); });
  };
  const disqualify = (match: Match, side: 'blue' | 'green') => {
    const athlete = match[side];
    const opponent = match[side === 'blue' ? 'green' : 'blue'];
    if (!athlete || !opponent) return;
    const system = eventDrawings.find(d => d.category === match.category)?.system;
    if (!window.confirm(`Diskualifikasi ${athlete.name} karena berat badan melebihi batas? ${opponent.name} akan dinyatakan menang${system === 'elimination' ? ' dan maju ke babak berikutnya' : ''}.`)) return;
    try { disqualifyMatch(match.id, side); setNotice(`${athlete.name} didiskualifikasi. ${opponent.name} dinyatakan menang dan bagan diperbarui.`); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Diskualifikasi gagal dicatat.'); }
  };
  const importScore = (match: Match) => run(async () => {
    if (!connected) throw new Error('Firebase belum terhubung.');
    const snapshot = await get(ref(db, `liveMatches/${eventId}/${match.tatami ?? 1}`)); const remote = snapshot.val();
    if (!remote || remote.matchId !== match.id) throw new Error('Scoreboard sedang menampilkan pertandingan lain.');
    updateMatchScore(match.id, { blue: remote.blue?.score, green: remote.green?.score });
    setNotice('Skor scoreboard berhasil diambil. Pilih pemenang untuk menyelesaikan pertandingan.');
  });

  if (!event) return <div className="p-8">Event not found</div>;
  const filtered = matches.filter(m => filter === 'all' ? m.status !== 'finished' : m.status === filter);
  const isActive = (m: Match) => m.status === 'live' || m.scoreboardPrepared;
  const matras = Array.from({ length: event.tatamiCount }, (_, i) => i + 1).map(tatami => {
    const grouped = filtered.filter(match => (match.tatami ?? 1) === tatami);
    const ordered = filter === 'finished' ? grouped : [...grouped.filter(isActive), ...grouped.filter(match => !isActive(match))];
    return { tatami, matches: filter === 'finished' ? ordered : ordered.slice(0, 5), total: grouped.length };
  });
  const nomorPerMatras = new Map<number, Map<string, number>>();
  for (let tatami = 1; tatami <= event.tatamiCount; tatami++) {
    nomorPerMatras.set(tatami, new Map(matches.filter(match => (match.tatami ?? 1) === tatami).map((match, index) => [match.id, index + 1])));
  }
  const displayedCount = matras.reduce((total, group) => total + group.matches.length, 0);
  const renderMatch = (match: Match) => {
    const drawing = eventDrawings.find(d => d.category === match.category)!;
    const tatami = match.tatami ?? 1;
    const occupied = matches.some(m => (m.status === 'live' || m.scoreboardPrepared) && (m.tatami ?? 1) === tatami);
    return <article key={match.id} className={`km-match-card bg-white p-3 md:p-4 border rounded-lg ${match.status === 'live' ? 'border-blue-500' : 'border-gray-200'}`}>
      <div className="flex flex-wrap justify-between items-start gap-2 mb-2">
        <div className="min-w-0"><h2 className="text-base font-semibold leading-snug text-gray-800">{nomorPerMatras.get(tatami)?.get(match.id) ?? match.matchNumber}. {match.category.replace(/-/g, ' ')} · {match.round} · #{match.matchNumber}</h2><p className="text-xs text-gray-500">Tatami {tatami}</p></div>
        <span className="shrink-0 rounded bg-slate-100 px-2 py-1 text-xs text-gray-600">{match.isBye ? 'BYE · maju otomatis' : match.status === 'finished' ? 'Selesai' : match.status === 'live' ? 'Aktif' : 'Menunggu'}</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {(['blue', 'green'] as const).map(side => <div key={side} className={`km-player-panel p-2 rounded-lg ${side === 'blue' ? 'bg-blue-50' : 'bg-green-50'}`}>
          <div className="km-player-side">{side === 'blue' ? 'Biru' : 'Hijau'}</div>
          <div className="km-player-name">{match[side]?.name ?? (match.isBye ? 'BYE' : 'Menunggu pemenang babak sebelumnya')}</div>
          <p className="km-player-club">{match[side]?.club}</p>
          {match.status === 'live' ? <label className="block mt-1 text-xs">Skor <input aria-label={`Skor ${side === 'blue' ? 'biru' : 'hijau'} pertandingan ${match.matchNumber}`} type="number" min="0" step="0.5" disabled={busy} value={match.scores?.[side] ?? 0} onChange={e => saveScore(match, side, e.target.value)} className="ml-2 w-20 border rounded px-2 py-1 bg-white" /></label> : match.scores && <p className="mt-1 text-xs">Skor: {match.scores[side]}</p>}
        </div>)}
      </div>
      {match.status === 'finished' && !match.isBye && <p className="mt-3 text-gray-700">{match.resultReason === 'disqualification' ? `Diskualifikasi: ${match.blue?.id === match.disqualifiedAthleteId ? match.blue?.name : match.green?.name}. ${match.winner && match.winner !== 'draw' ? `${match[match.winner]?.name} menang${drawing.system === 'elimination' ? ' dan maju ke babak berikutnya' : ''}.` : ''}` : match.winner === 'draw' ? 'Hasil seri' : match.winner ? `Pemenang: ${match[match.winner]?.name}` : 'Hasil lama belum memiliki pemenang. Reset lalu catat ulang hasil.'}</p>}
      <div className="flex flex-wrap gap-2 mt-2 print:hidden">
        {match.status === 'pending' && !match.scoreboardPrepared && <button disabled={busy || occupied || athleteBusy(match) || !match.blue || !match.green || !!(sync?.syncEnabled && (!sync.connected || sync.activeSessions[`${eventId}:${tatami}`] || sync.legacySessions[`${eventId}:${tatami}`]))} onClick={() => start(match)} className="flex items-center gap-1.5 px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg disabled:opacity-50"><Play size={14} /> {sync?.syncEnabled ? 'Siapkan di scoreboard' : 'Mulai pertandingan'}</button>}
        {match.status === 'pending' && !match.scoreboardPrepared && match.blue && match.green && <>
          <button disabled={busy} onClick={() => disqualify(match, 'blue')} className="px-3 py-1.5 text-sm border border-red-300 text-red-700 rounded-lg disabled:opacity-50">Diskualifikasi {match.blue.name}</button>
          <button disabled={busy} onClick={() => disqualify(match, 'green')} className="px-3 py-1.5 text-sm border border-red-300 text-red-700 rounded-lg disabled:opacity-50">Diskualifikasi {match.green.name}</button>
        </>}
        {match.scoreboardPrepared && <p className="km-match-notice text-blue-700">Hasil ditentukan di scoreboard; laga berikutnya disiapkan otomatis.</p>}
        {match.status === 'live' && !match.scoreboardPrepared && <>
          <button disabled={busy} onClick={() => finish(match, 'blue')} className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg disabled:opacity-50">Biru menang</button>
          <button disabled={busy} onClick={() => finish(match, 'green')} className="px-3 py-1.5 text-sm bg-green-600 text-white rounded-lg disabled:opacity-50">Hijau menang</button>
          {drawing.system === 'round-robin' && <button disabled={busy} onClick={() => finish(match, 'draw')} className="px-3 py-1.5 text-sm border rounded-lg">Seri</button>}
          <button disabled={busy || !connected} onClick={() => importScore(match)} className="px-3 py-1.5 text-sm border rounded-lg disabled:opacity-50">Ambil skor scoreboard</button>
        </>}
        {!match.isBye && (match.status !== 'pending' || match.scoreboardPrepared) && <button disabled={busy} onClick={() => { if (window.confirm('Reset skor dan hasil pertandingan ini?')) run(async () => { resetMatch(match.id); if (sync) await sync.retry(); else await publish({ ...match, status: 'pending', scores: undefined, winner: undefined }); }); }} className="flex items-center gap-1.5 px-3 py-1.5 text-sm border rounded-lg"><RefreshCw size={14} /> Reset hasil</button>}
        {(match.status !== 'pending' || match.scoreboardPrepared) && !match.isBye && <button disabled={busy || !connected || !(sync?.syncEnabled ?? syncEnabled)} onClick={() => run(() => sync ? sync.retry() : publish(match))} className="px-3 py-1.5 text-sm border rounded-lg disabled:opacity-50">Sinkronkan</button>}
      </div>
    </article>;
  };
  return (
    <div className={`km-page km-contests p-4 md:p-8 max-w-6xl mx-auto${championsPrint ? ' km-print-champions-only' : ''}`}>
      <div className="flex flex-wrap gap-4 justify-between items-center mb-6 print:hidden">
        <button onClick={() => onNavigate('category-view', eventId)} className="flex items-center gap-2 px-4 py-2 bg-white border rounded-lg"><ArrowLeft size={18} /> Kembali</button>
        <button onClick={() => window.print()} className="flex items-center gap-2 px-4 py-2 bg-white border rounded-lg"><Printer size={18} /> Cetak jadwal dan hasil</button>
        <button onClick={printChampions} disabled={!winners.some(winner => winner.gold)} className="flex items-center gap-2 px-4 py-2 bg-white border rounded-lg disabled:opacity-50"><Trophy size={18} /> Cetak daftar juara / PDF</button>
      </div>
      <div className="km-tatami-grid grid gap-4 md:grid-cols-2 mb-6 print:hidden">
        {Array.from({ length: event.tatamiCount }, (_, i) => i + 1).map(tatami => {
          const live = matches.find(m => (m.status === 'live' || m.scoreboardPrepared) && (m.tatami ?? 1) === tatami);
          const activeSession = sync?.activeSessions[`${eventId}:${tatami}`];
          const next = matches.find(m => m.status === 'pending' && (m.tatami ?? 1) === tatami && m.blue && m.green && !athleteBusy(m));
          return <section key={tatami} className="border bg-white rounded-lg p-4">
            <h2>Tatami {tatami}</h2>
            {sync?.legacySessions[`${eventId}:${tatami}`] && <p role="status" className="text-amber-700">Data saluran lama ditemukan; kosongkan saluran ini di Firebase sebelum memakai scoreboard matras ini.</p>}
            {live ? <p>{live.status === 'live' ? 'Sedang bertanding' : 'Siap di scoreboard'}: {live.blue?.name} vs {live.green?.name}</p> : activeSession ? <p>Scoreboard aktif: {activeSession.blue.name} vs {activeSession.green.name}</p> : next ? <>
              <p className="my-3">Berikutnya: {next.blue?.name} vs {next.green?.name} · {next.category} · {next.round}</p>
              <button disabled={busy || !!(sync?.syncEnabled && (!sync.connected || activeSession || sync.legacySessions[`${eventId}:${tatami}`]))} onClick={() => start(next)} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50">{sync?.syncEnabled ? 'Siapkan laga berikutnya' : 'Mulai laga berikutnya'} · Tatami {tatami}</button>
            </> : <p>Belum ada laga yang siap. Tunggu hasil babak sebelumnya atau selesainya laga atlet.</p>}
          </section>;
        })}
      </div>
      <h1 className="text-gray-800">Urutan Pertandingan</h1>
      <p className="text-gray-600 mb-6">{event.name} · {event.location} · {event.date}</p>
      <div className="bg-white border rounded-lg p-4 mb-6 print:hidden">
        <div className="flex flex-wrap justify-between gap-4 items-center">
          <label className="flex items-center gap-2"><input type="checkbox" checked={sync?.syncEnabled ?? syncEnabled} onChange={e => { setSyncEnabled(e.target.checked); sync?.setSyncEnabled(e.target.checked); }} /> Sinkronkan scoreboard Firebase</label>
          <span className={connected ? 'text-green-700' : 'text-gray-600'}>{connected ? 'Firebase terhubung' : 'Mode lokal · Firebase belum terhubung'}</span>
        </div>
        <p className="text-sm text-gray-500 mt-2">Setiap tatami memiliki saluran scoreboard sendiri. Beberapa scoreboard dapat bertanding bersamaan; hasil masuk ke bagan dan laga berikutnya disiapkan otomatis pada tatami masing-masing.</p>
        {sync?.notice && <p role="status" className="mt-2 text-blue-800">{sync.notice}</p>}
        <div className="flex flex-wrap gap-3 mt-4">
          <label>Status <select aria-label="Filter status pertandingan" value={filter} onChange={e => setFilter(e.target.value)} className="ml-2 border rounded px-3 py-2"><option value="all">Laga terdekat</option><option value="pending">Menunggu</option><option value="live">Aktif</option><option value="finished">Selesai</option></select></label>
          <span className="p-2 text-gray-600">{matches.filter(m => m.status === 'finished').length}/{matches.length} laga selesai · BYE diproses otomatis</span>
        </div>
      </div>
      {filter !== 'finished' && <p className="text-sm text-gray-600 mb-4 print:hidden">Laga dikelompokkan menurut matras. Menampilkan maksimal 5 laga per matras; laga aktif ditampilkan lebih dulu.</p>}
      {error && <p role="alert" className="p-4 mb-4 bg-red-50 text-red-700 border rounded-lg">{error}</p>}
      {notice && <p role="status" className="p-4 mb-4 bg-blue-50 text-blue-800 border rounded-lg">{notice}</p>}
      {eventDrawings.some(d => d.matches.length && !d.validated) && <p className="p-4 mb-4 bg-yellow-50 text-yellow-800 rounded-lg">Ada drawing yang belum divalidasi. Periksa kategori sebelum memulai pertandingan.</p>}
      {!displayedCount && <div className="bg-white border rounded-lg p-8 text-center text-gray-600 print:hidden">{!matches.length ? 'Belum ada pertandingan. Daftarkan minimal dua atlet, lalu buat dan validasi drawing.' : filter === 'all' ? 'Semua pertandingan sudah selesai. Pilih filter Selesai untuk melihat hasil.' : 'Tidak ada pertandingan pada filter ini.'}</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 print:hidden">
        {matras.map(group => <section key={group.tatami} className="space-y-3 min-w-0">
          <div className="flex items-center justify-between border-b pb-2">
            <h2 className="text-xl font-semibold text-gray-800">Matras {group.tatami}</h2>
            <span className="text-sm text-gray-500">{group.total} pertandingan pada filter ini</span>
          </div>
          {group.matches.length ? group.matches.map(renderMatch) : <p className="rounded border bg-white p-4 text-gray-500">Belum ada pertandingan untuk Matras {group.tatami} pada filter ini.</p>}
        </section>)}
      </div>
      <div className="hidden print:block space-y-8">
        {matras.map(group => <section key={group.tatami} className="space-y-4">
          <h2 className="text-xl font-semibold">Matras {group.tatami}</h2>
          {matches.filter(match => (match.tatami ?? 1) === group.tatami).map(renderMatch)}
        </section>)}
      </div>
      <MedalResults winners={winners} />
    </div>
  );
}
