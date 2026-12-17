import { ReactNode, useEffect, useRef, useState } from 'react';
import { get, onValue, ref, runTransaction, set, update } from 'firebase/database';
import { db } from '../firebase';
import { useTournament } from './TournamentContext';
import { ScoreboardManager } from '../lib/scoreboardManager';
import { isLiveMatchSession } from '../lib/scoreboardProtocol';
import type { LiveMatchSession } from '../lib/scoreboardProtocol';
import { SyncContextStore } from './ScoreboardSyncContextBase';
export { useScoreboardSync } from './ScoreboardSyncContextBase';

const keyOf = (eventId: string, tatami: number) => `${eventId}:${tatami}`;
const pathOf = (eventId: string, tatami: number) => `liveMatches/${eventId}/${tatami}`;
export function ScoreboardSyncProvider({ children }: { children: ReactNode }) {
  const tournament = useTournament();
  const latest = useRef(tournament); latest.current = tournament;
  const [owner] = useState(() => {
    try {
      const existing = localStorage.getItem('kurash_management_id');
      if (existing) return existing;
      const id = crypto.randomUUID(); localStorage.setItem('kurash_management_id', id); return id;
    } catch { return ''; }
  });
  const [connected, setConnected] = useState(false);
  const [syncEnabled, setSyncEnabled] = useState(true);
  const [activeSessions, setActiveSessions] = useState<Record<string, LiveMatchSession | null>>({});
  const [legacySessions, setLegacySessions] = useState<Record<string, boolean>>({});
  const [error, setError] = useState(owner ? '' : 'Identitas management gagal disimpan. Periksa penyimpanan browser.');
  const [notice, setNotice] = useState('');
  const canSync = useRef(false);
  const managers = useRef(new Map<string, ScoreboardManager>());
  const eventSignature = tournament.events.map(event => `${event.id}:${event.tatamiCount}`).join(',');
  canSync.current = connected && syncEnabled && !!owner && !tournament.storageBlocked;
  const getManager = (eventId: string, tatami: number) => {
    const key = keyOf(eventId, tatami);
    let manager = managers.current.get(key);
    if (!manager) {
      manager = new ScoreboardManager({
        readSession: async () => (await get(ref(db, pathOf(eventId, tatami)))).val(),
        readResult: async id => (await get(ref(db, 'matchResults/' + id))).val(),
        claim: async (session, previous) => {
          const result = await runTransaction(ref(db, pathOf(eventId, tatami)), current => {
            if (current?.sessionId === session.sessionId) return current;
            if (current == null || (previous && current.sessionId === previous)) return session;
            return undefined;
          }, { applyLocally: false });
          if (!result.committed) throw new Error(`Scoreboard Tatami ${tatami} sedang digunakan sesi lain.`);
        },
        clear: async id => {
          await runTransaction(ref(db, pathOf(eventId, tatami)), current => current?.sessionId === id ? null : undefined, { applyLocally: false });
        },
        acknowledge: async id => { await set(ref(db, 'matchAcknowledgements/' + id), { saved: true, ownerId: owner, updatedAt: Date.now() }); },
      }, {
        getDrawings: () => latest.current.getLatestDrawings(),
        prepare: session => latest.current.prepareScoreboardMatch(session),
        started: session => latest.current.markScoreboardStarted(session),
        apply: result => latest.current.applyScoreboardResult(result),
      }, owner, eventId, tatami, message => { setNotice(message); setError(''); }, undefined, () => canSync.current);
      managers.current.set(key, manager);
    }
    return manager;
  };
  const allManagers = () => latest.current.events.flatMap(event => Array.from({ length: event.tatamiCount }, (_, i) => getManager(event.id, i + 1)));
  const reconcile = async () => {
    if (!canSync.current) return;
    const results = await Promise.allSettled(allManagers().map(manager => manager.reconcile()));
    const failed = results.find(result => result.status === 'rejected');
    if (failed?.status === 'rejected') setError(failed.reason instanceof Error ? failed.reason.message : 'Sinkronisasi gagal.');
  };
  useEffect(() => {
    const offConnection = onValue(ref(db, '.info/connected'), s => setConnected(s.val() === true), e => setError(e.message));
    const offSessions = onValue(ref(db, 'liveMatches'), s => {
      const value = s.val() ?? {};
      const sessions: Record<string, LiveMatchSession | null> = {};
      const legacy: Record<string, boolean> = {};
      for (const event of latest.current.events) for (let tatami = 1; tatami <= event.tatamiCount; tatami++) {
        const raw = value?.[event.id]?.[String(tatami)];
        const key = keyOf(event.id, tatami);
        sessions[key] = isLiveMatchSession(raw) ? raw : null;
        legacy[key] = raw != null && !isLiveMatchSession(raw);
      }
      setActiveSessions(sessions); setLegacySessions(legacy);
    }, e => setError(e.message));
    return () => { offConnection(); offSessions(); };
  }, [eventSignature]);
  const sessionKeys = tournament.drawings.flatMap(d => d.matches).filter(m => m.scoreboardPrepared)
    .map(m => m.scoreboardSession?.sessionId).filter((id): id is string => !!id).join(',');
  useEffect(() => {
    if (!canSync.current) return;
    const offs = sessionKeys.split(',').filter(Boolean).map(id => onValue(ref(db, 'matchResults/' + id), () => { void reconcile(); }, e => setError(e.message)));
    void reconcile();
    const timer = setInterval(() => { void reconcile(); }, 5000);
    return () => { offs.forEach(off => off()); clearInterval(timer); };
  }, [connected, syncEnabled, sessionKeys, eventSignature]);
  useEffect(() => { void reconcile(); }, [tournament.drawings, activeSessions]);
  const prepare = async (matchId: string) => {
    if (!canSync.current) throw new Error('Firebase belum terhubung atau sinkronisasi dinonaktifkan.');
    const match = latest.current.getLatestDrawings().flatMap(d => d.matches).find(m => m.id === matchId);
    const drawing = latest.current.getLatestDrawings().find(d => d.matches.some(m => m.id === matchId));
    if (!match || !drawing) throw new Error('Pertandingan tidak ditemukan.');
    setError('');
    await getManager(drawing.eventId, match.tatami ?? 1).prepare(matchId);
  };
  const deleteEventData = async (eventId: string, sessionIds: string[]) => {
    if (!connected) throw new Error('Firebase belum terhubung. Event belum dihapus; sambungkan internet lalu coba lagi.');
    const changes: Record<string, null> = {
      [`publicSchedules/${eventId}`]: null,
      [`liveMatches/${eventId}`]: null,
    };
    for (const id of new Set(sessionIds.filter(id => /^[A-Za-z0-9_-]{1,100}$/.test(id)))) {
      changes[`matchResults/${id}`] = null;
      changes[`matchAcknowledgements/${id}`] = null;
    }
    try {
      await update(ref(db), changes);
      for (const key of [...managers.current.keys()]) if (key.startsWith(`${eventId}:`)) managers.current.delete(key);
    } catch (cause) {
      throw new Error(cause instanceof Error ? `Data event gagal dihapus dari Firebase: ${cause.message}` : 'Data event gagal dihapus dari Firebase.');
    }
  };
  return <SyncContextStore.Provider value={{ connected, syncEnabled, error, notice, activeSessions, legacySessions, deleteEventData, prepare, retry: reconcile, setSyncEnabled }}>
    {children}
    {error && <div role="alert" className="fixed bottom-4 left-4 right-4 z-50 border rounded-lg bg-red-50 text-red-800 p-3 print:hidden">
      {error} <button onClick={() => { void reconcile(); }} className="ml-3 underline">Coba sinkronkan lagi</button>
    </div>}
  </SyncContextStore.Provider>;
}
