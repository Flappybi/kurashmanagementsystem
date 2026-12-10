import { createContext, useContext, useState, ReactNode, useRef } from 'react';
import { changeMatch, getCategoryWinners, groupRankings, normalizeDrawing } from '../lib/tournament';
import { validAthlete, validDrawing, validEvent } from '../lib/validation';
import { persistStorageBatch, recoverStorageChange } from '../lib/storage';
import { isLiveMatchSession, isScoreboardResult, resultMatchesSession, sameScoreboardResult } from '../lib/scoreboardProtocol';
import type { LiveMatchSession, ScoreboardResult } from '../lib/scoreboardProtocol';

export type AgeCategory = 'Cadet' | 'Junior' | 'Senior' | (string & {});
export type Gender = 'Male' | 'Female';
export type MatchStatus = 'pending' | 'live' | 'finished';
export type MatchWinner = 'blue' | 'green' | 'draw';

export interface Event {
  id: string;
  name: string;
  organizer: string;
  location: string;
  date: string;
  tatamiCount: number;
  ageCategories: AgeCategory[];
  genders: Gender[];
  weightClasses: Record<string, string[]>; // key: "Cadet-Male", value: ["-60", "-66", "+100"]
  createdAt: Date;
}

export interface Athlete {
  id: string;
  eventId: string;
  name: string;
  gender: Gender;
  ageCategory: AgeCategory;
  country: string;
  province: string;
  club: string;
  weightClass: string;
  categoryKey: string; // "Cadet-Male--60"
}

export interface Match {
  scoreboardSession?: LiveMatchSession;
  scoreboardPrepared?: boolean;
  scoreboardResult?: ScoreboardResult;
  id: string; // Tambah ID unik untuk setiap match
  matchNumber: number;
  round: string;
  blue: Athlete | null;
  green: Athlete | null;
  tatami?: number;
  status: MatchStatus; // Tambah status
  scores?: { // Tambah skor
    blue: number;
    green: number;
  };
  winner?: MatchWinner; // Tambah pemenang
  startTime?: string; // Waktu mulai match
  endTime?: string; // Waktu selesai match
  winDuration?: number; // Durasi kemenangan dalam milidetik
  category: string; // Kategori match
  sourceMatchIds?: [string, string];
  isBye?: boolean;
  resultReason?: 'disqualification';
  disqualifiedAthleteId?: string;
}

export interface Drawing {
  eventId: string;
  category: string;
  system: 'round-robin' | 'elimination';
  matches: Match[];
  separateClubs: boolean;
  autoAssignColors: boolean;
  warnings: string[];
  validated: boolean;
}

interface TournamentContextType {
  storageBlocked: boolean;
  prepareScoreboardMatch: (session: LiveMatchSession) => void;
  markScoreboardStarted: (session: LiveMatchSession) => void;
  applyScoreboardResult: (result: ScoreboardResult) => 'applied' | 'duplicate';
  getLatestDrawings: () => Drawing[];
  storageError: string;
  // State
  events: Event[];
  athletes: Athlete[];
  drawings: Drawing[];
  liveMatches: Match[]; // Tambah state untuk match live
  
  // Event Methods
  addEvent: (event: Event) => void;
  updateEvent: (id: string, event: Partial<Event>) => void;
  getEvent: (id: string) => Event | undefined;
  deleteEvent: (id: string) => void;
  deleteWeightClass: (eventId: string, group: string, weight: string) => void;
  
  // Athlete Methods
  addAthlete: (athlete: Athlete) => void;
  updateAthlete: (id: string, athlete: Partial<Athlete>) => void;
  deleteAthlete: (id: string) => void;
  getAthletesByEvent: (eventId: string) => Athlete[];
  getAthletesByCategory: (eventId: string, category: string) => Athlete[];
  
  // Drawing Methods
  addDrawing: (drawing: Drawing) => void;
  updateDrawing: (eventId: string, category: string, drawingUpdate: Partial<Drawing>) => void;
  getDrawing: (eventId: string, category: string) => Drawing | undefined;
  deleteDrawing: (eventId: string, category: string) => void;
  
  // Match Methods (NEW) - Untuk kontrol live match
  startMatch: (matchId: string) => void;
  updateMatchScore: (matchId: string, scores: { blue: number; green: number }) => void;
  finishMatch: (matchId: string, winner: MatchWinner) => void;
  disqualifyMatch: (matchId: string, side: 'blue' | 'green') => void;
  resetMatch: (matchId: string) => void;
  getMatch: (matchId: string) => Match | undefined;
  getAllMatches: (eventId: string) => Match[];
  getMatchesByStatus: (eventId: string, status: MatchStatus) => Match[];
  getMatchesByTatami: (eventId: string, tatami: number) => Match[];
  
  // Ranking Methods (NEW) - Untuk perhitungan juara
  calculateGroupRankings: (eventId: string, category: string) => AthleteRanking[];
  calculateTournamentWinners: (eventId: string) => CategoryWinners[];
}

// Interface untuk ranking
export interface AthleteRanking {
  athlete: Athlete;
  rank: number;
  wins: number;
  losses: number;
  draws: number;
  totalScore: number;
  totalWinDuration: number; // Total waktu kemenangan (semakin rendah semakin baik)
  averageWinTime: number | null; // Null jika waktu kemenangan belum lengkap
  winTimesRecorded: number;
  winningScores: { khalol: number; yonbosh: number; chala: number };
  winningScoresRecorded: number;
  pointsFor: number; // Total skor yang dibuat
  pointsAgainst: number; // Total skor yang diterima
  pointDifference: number;
}

export interface CategoryWinners {
  category: string;
  gold: Athlete | null;
  silver: Athlete | null;
  bronze: Athlete | null;
  bronze2?: Athlete | null; // Untuk cabang yang ada 2 perunggu
}

const TournamentContext = createContext<TournamentContextType | undefined>(undefined);

export function TournamentProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(() => {
    let error = '';
    let recovery: Record<string, string | null> | undefined;
    try {
      recovery = recoverStorageChange(localStorage);
      if (recovery) error = 'Perubahan terakhir belum dapat dipulihkan. Periksa penyimpanan browser lalu muat ulang. Data sebelum perubahan ditampilkan.';
    } catch { error = 'Data pemulihan tidak dapat dibaca. Periksa penyimpanan browser sebelum melakukan perubahan.'; }
    const load = <T,>(key: string, validate: (value: unknown) => boolean, convert: (items: T[]) => T[] = items => items): T[] => {
      try {
        const raw = recovery && key in recovery ? recovery[key] : localStorage.getItem(key);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed) || !parsed.every(validate)) throw new Error('Invalid saved data');
        return convert(parsed);
      } catch {
        error = `Data tersimpan tidak dapat dibaca (${key}). Data asli dipertahankan. Pulihkan cadangan sebelum melakukan perubahan.`;
        return [];
      }
    };
    const events = load<Event>('kurash_events', validEvent);
    const athletes = load<Athlete>('kurash_athletes', validAthlete);
    const drawings = load<Drawing>('kurash_drawings', validDrawing, items => items.map(normalizeDrawing));
    return { events, athletes, drawings, error };
  });
  const [storageError, setStorageError] = useState(initial.error);
  const [events, setEvents] = useState<Event[]>(initial.events);
  const [athletes, setAthletes] = useState<Athlete[]>(initial.athletes);
  const [drawings, setDrawings] = useState<Drawing[]>(initial.drawings);
  const liveMatches = drawings.flatMap(d => d.matches).filter(m => m.status === 'live');
  const eventsRef = useRef(events);
  const athletesRef = useRef(athletes);
  const drawingsRef = useRef(drawings);
  const persist = (key: string, next: unknown) => {
    if (initial.error) throw new Error(initial.error);
    try {
      if (localStorage.getItem('kurash_pending_change')) throw new Error('Pemulihan diperlukan.');
      localStorage.setItem(key, JSON.stringify(next)); setStorageError('');
    }
    catch {
      const message = 'Data gagal disimpan. Periksa ruang penyimpanan dan izin browser, lalu ulangi operasi.';
      setStorageError(message); throw new Error(message);
    }
  };

  // ========== EVENT METHODS ==========
  const addEvent = (event: Event) => {
    const next = [...eventsRef.current, event];
    persist('kurash_events', next); eventsRef.current = next; setEvents(next);
  };
  const updateEvent = (id: string, eventUpdate: Partial<Event>) => {
    const next = eventsRef.current.map(event => event.id === id ? { ...event, ...eventUpdate } : event);
    persist('kurash_events', next); eventsRef.current = next; setEvents(next);
  };

  const getEvent = (id: string) => {
    return events.find((event) => event.id === id);
  };

  // ========== ATHLETE METHODS ==========
  const commitAthletes = (next: Athlete[]) => {
    persist('kurash_athletes', next); athletesRef.current = next; setAthletes(next);
  };
  const addAthlete = (athlete: Athlete) => commitAthletes([...athletesRef.current, athlete]);
  const updateAthlete = (id: string, athleteUpdate: Partial<Athlete>) =>
    commitAthletes(athletesRef.current.map(athlete => athlete.id === id ? { ...athlete, ...athleteUpdate } : athlete));
  const deleteAthlete = (id: string) => commitAthletes(athletesRef.current.filter(athlete => athlete.id !== id));

  const getAthletesByEvent = (eventId: string) => {
    return athletes.filter((athlete) => athlete.eventId === eventId);
  };

  const getAthletesByCategory = (eventId: string, category: string) => {
    return athletes.filter(
      (athlete) => athlete.eventId === eventId && athlete.categoryKey === category
    );
  };

  // ========== DRAWING METHODS ==========
  const addDrawing = (drawing: Drawing) => updateDrawing(drawing.eventId, drawing.category, drawing);
  const updateDrawing = (eventId: string, category: string, drawingUpdate: Partial<Drawing>) => {
    const existing = drawingsRef.current.find(d => d.eventId === eventId && d.category === category);
    if (!existing && (!drawingUpdate.system || !drawingUpdate.matches)) throw new Error('Drawing belum lengkap.');
    const updated = normalizeDrawing({ ...existing, ...drawingUpdate, eventId, category } as Drawing);
    commitDrawings([...drawingsRef.current.filter(d => d.eventId !== eventId || d.category !== category), updated]);
    if (existing && drawingUpdate.matches) clearDrawingCache([existing]);
  };

  const getDrawing = (eventId: string, category: string) => {
    return drawings.find((d) => d.eventId === eventId && d.category === category);
  };
  const clearDrawingCache = (removed: Drawing[]) => {
    const ids = new Set(removed.flatMap(d => d.matches.map(m => m.id)));
    try {
      for (const key of ['kurash_live_match', 'kurash_match_finished']) {
        const cached = JSON.parse(localStorage.getItem(key) || 'null');
        if (cached && ids.has(cached.id || cached.matchId)) localStorage.removeItem(key);
      }
    } catch { /* The tournament snapshot is authoritative. */ }
    window.dispatchEvent(new window.Event('storage'));
    window.dispatchEvent(new window.Event('kurash-match-updated'));
  };
  const deleteDrawing = (eventId: string, category: string) => {
    const removed = drawingsRef.current.filter(d => d.eventId === eventId && d.category === category);
    commitDrawings(drawingsRef.current.filter(d => d.eventId !== eventId || d.category !== category));
    clearDrawingCache(removed);
  };
  const deleteEvent = (eventId: string) => {
    if (initial.error) throw new Error(initial.error);
    if (!eventsRef.current.some(e => e.id === eventId)) throw new Error('Event tidak ditemukan.');
    const nextEvents = eventsRef.current.filter(e => e.id !== eventId);
    const nextAthletes = athletesRef.current.filter(a => a.eventId !== eventId);
    const removed = drawingsRef.current.filter(d => d.eventId === eventId);
    const nextDrawings = drawingsRef.current.filter(d => d.eventId !== eventId);
    try {
      persistStorageBatch(localStorage, { kurash_events: nextEvents, kurash_athletes: nextAthletes, kurash_drawings: nextDrawings });
    } catch {
      const message = 'Event gagal dihapus. Data tetap dipertahankan; periksa penyimpanan browser lalu ulangi atau muat ulang untuk pemulihan.';
      setStorageError(message); throw new Error(message);
    }
    eventsRef.current = nextEvents; athletesRef.current = nextAthletes; drawingsRef.current = nextDrawings;
    setEvents(nextEvents); setAthletes(nextAthletes); setDrawings(nextDrawings); setStorageError('');
    clearDrawingCache(removed);
  };
  const deleteWeightClass = (eventId: string, group: string, weight: string) => {
    if (initial.error) throw new Error(initial.error);
    const event = eventsRef.current.find(e => e.id === eventId);
    if (!event) throw new Error('Event tidak ditemukan.');
    const category = `${group}-${weight}`;
    const nextEvents = eventsRef.current.map(e => e.id !== eventId ? e : { ...e, weightClasses: { ...e.weightClasses, [group]: (e.weightClasses[group] || []).filter(w => w !== weight) } });
    const nextAthletes = athletesRef.current.filter(a => a.eventId !== eventId || a.categoryKey !== category);
    const removed = drawingsRef.current.filter(d => d.eventId === eventId && d.category === category);
    const nextDrawings = drawingsRef.current.filter(d => d.eventId !== eventId || d.category !== category);
    try {
      persistStorageBatch(localStorage, { kurash_events: nextEvents, kurash_athletes: nextAthletes, kurash_drawings: nextDrawings });
    } catch {
      const message = 'Kelas gagal dihapus. Data tetap dipertahankan; periksa penyimpanan browser lalu ulangi atau muat ulang untuk pemulihan.';
      setStorageError(message); throw new Error(message);
    }
    eventsRef.current = nextEvents; athletesRef.current = nextAthletes; drawingsRef.current = nextDrawings;
    setEvents(nextEvents); setAthletes(nextAthletes); setDrawings(nextDrawings); setStorageError('');
    clearDrawingCache(removed);
  };

  // Apply updates from the latest snapshot so score and finish in the same
  // interaction never overwrite one another.
  const commitDrawings = (next: Drawing[]) => {
    persist('kurash_drawings', next);
    drawingsRef.current = next;
    setDrawings(next);
  };
  const applyMatch = (matchId: string, action: 'start' | 'score' | 'finish' | 'reset' | 'disqualify', value?: { blue: number; green: number } | MatchWinner | 'blue' | 'green') => {
    const drawing = drawingsRef.current.find(d => d.matches.some(m => m.id === matchId));
    if (!drawing) throw new Error('Pertandingan tidak ditemukan.');
    if (action === 'start') {
      const target = drawing.matches.find(m => m.id === matchId)!;
      const busy = drawingsRef.current.some(d => d.eventId === drawing.eventId && d.matches.some(m => (m.status === 'live' || m.scoreboardPrepared) && (m.tatami ?? 1) === (target.tatami ?? 1)));
      if (busy) throw new Error('Tatami ini sedang digunakan oleh pertandingan lain.');
      const athleteBusy = drawingsRef.current.some(d => d.eventId === drawing.eventId && d.matches.some(m => (m.status === 'live' || m.scoreboardPrepared) && [m.blue?.id, m.green?.id].some(id => id && [target.blue?.id, target.green?.id].includes(id))));
      if (athleteBusy) throw new Error('Atlet masih bertanding di tatami lain.');
    }
    const updated = changeMatch(drawing, matchId, action, value);
    commitDrawings(drawingsRef.current.map(d => d === drawing ? updated : d));
    const match = updated.matches.find(m => m.id === matchId)!;
    // Scoreboard cache is secondary to the durable tournament result.
    try {
      localStorage.setItem('kurash_live_match', JSON.stringify(match));
      if (action === 'finish') localStorage.setItem('kurash_match_finished', JSON.stringify({ matchId, winner: match.winner, timestamp: match.endTime }));
    } catch { /* Tournament snapshot has already been saved. */ }
    window.dispatchEvent(new window.Event('storage'));
    window.dispatchEvent(new window.Event('kurash-match-updated'));
  };
  const startMatch = (id: string) => applyMatch(id, 'start');
  const updateMatchScore = (id: string, scores: { blue: number; green: number }) => applyMatch(id, 'score', scores);
  const finishMatch = (id: string, winner: MatchWinner) => applyMatch(id, 'finish', winner);
  const disqualifyMatch = (id: string, side: 'blue' | 'green') => applyMatch(id, 'disqualify', side);
  const resetMatch = (id: string) => applyMatch(id, 'reset');

  const prepareScoreboardMatch = (session: LiveMatchSession) => {
    if (!isLiveMatchSession(session) || session.status !== 'ready') throw new Error('Sesi scoreboard tidak valid.');
    const all = drawingsRef.current;
    const drawing = all.find(d => d.eventId === session.eventId && d.matches.some(m => m.id === session.matchId));
    const match = drawing?.matches.find(m => m.id === session.matchId);
    if (!drawing || !match || !drawing.validated || match.isBye || match.status !== 'pending'
      || match.blue?.id !== session.blue.id || match.green?.id !== session.green.id
      || (match.tatami ?? 1) !== session.tatami) throw new Error('Pertandingan belum siap untuk scoreboard.');
    if (match.scoreboardSession?.sessionId === session.sessionId && match.scoreboardPrepared) return;
    if (all.some(d => d.eventId === session.eventId && d.matches.some(m => (m.scoreboardPrepared || m.status === 'live')
      && ((m.tatami ?? 1) === session.tatami || [m.blue?.id, m.green?.id].some(id => id && [session.blue.id, session.green.id].includes(id)))))) {
      throw new Error('Scoreboard, tatami, atau atlet masih digunakan.');
    }
    commitDrawings(all.map(d => d !== drawing ? d : { ...d, matches: d.matches.map(m => m !== match ? m : { ...m, scoreboardSession: session, scoreboardPrepared: true }) }));
  };
  const markScoreboardStarted = (session: LiveMatchSession) => {
    if (!isLiveMatchSession(session) || session.status !== 'live') throw new Error('Status scoreboard tidak valid.');
    const drawing = drawingsRef.current.find(d => d.eventId === session.eventId && d.matches.some(m => m.id === session.matchId));
    const match = drawing?.matches.find(m => m.id === session.matchId);
    if (!drawing || !match?.scoreboardPrepared || match.scoreboardSession?.sessionId !== session.sessionId
      || match.blue?.id !== session.blue.id || match.green?.id !== session.green.id) throw new Error('Sesi scoreboard sudah tidak berlaku.');
    if (match.status === 'live') return;
    const updated = changeMatch(drawing, match.id, 'start');
    const started = updated.matches.find(m => m.id === match.id)!;
    started.startTime = session.startedAt ?? started.startTime;
    commitDrawings(drawingsRef.current.map(d => d !== drawing ? d : updated));
  };
  const applyScoreboardResult = (result: ScoreboardResult): 'applied' | 'duplicate' => {
    if (!isScoreboardResult(result)) throw new Error('Hasil scoreboard tidak valid.');
    const drawing = drawingsRef.current.find(d => d.eventId === result.eventId && d.matches.some(m => m.id === result.matchId));
    const match = drawing?.matches.find(m => m.id === result.matchId);
    if (!drawing || !match?.scoreboardSession || !resultMatchesSession(result, match.scoreboardSession)
      || match.blue?.id !== result.blueId || match.green?.id !== result.greenId) throw new Error('Hasil berasal dari sesi lama atau peserta berbeda.');
    if (match.scoreboardResult) {
      if (!sameScoreboardResult(match.scoreboardResult, result)) throw new Error('Hasil sesi ini sudah tersimpan dengan nilai berbeda.');
      return 'duplicate';
    }
    if (!match.scoreboardPrepared || !['pending', 'live'].includes(match.status)) throw new Error('Pertandingan tidak aktif.');
    let updated = match.status === 'pending' ? changeMatch(drawing, match.id, 'start') : drawing;
    updated = changeMatch(updated, match.id, 'score', result.scores);
    updated = changeMatch(updated, match.id, 'finish', result.winner);
    const finished = updated.matches.find(m => m.id === match.id)!;
    Object.assign(finished, { endTime: result.endTime, startTime: new Date(Date.parse(result.endTime) - result.winDuration).toISOString(),
      winDuration: result.winDuration, scoreboardPrepared: false, scoreboardResult: result });
    commitDrawings(drawingsRef.current.map(d => d !== drawing ? d : updated));
    return 'applied';
  };

  const getMatch = (matchId: string) => {
    for (const drawing of drawings) {
      const match = drawing.matches.find(m => m.id === matchId);
      if (match) return match;
    }
    return undefined;
  };

  const getAllMatches = (eventId: string) => {
    const eventDrawings = drawings.filter(d => d.eventId === eventId);
    return eventDrawings.flatMap(d => d.matches);
  };

  const getMatchesByStatus = (eventId: string, status: MatchStatus) => {
    return getAllMatches(eventId).filter(m => m.status === status);
  };

  const getMatchesByTatami = (eventId: string, tatami: number) => {
    return getAllMatches(eventId).filter(m => m.tatami === tatami);
  };

  const calculateGroupRankings = (eventId: string, category: string): AthleteRanking[] => {
    const drawing = drawings.find(d => d.eventId === eventId && d.category === category && d.system === 'round-robin');
    return drawing ? groupRankings(drawing) : [];
  };
  const calculateTournamentWinners = (eventId: string): CategoryWinners[] =>
    drawings.filter(d => d.eventId === eventId).map(getCategoryWinners);

  // ========== CONTEXT VALUE ==========
  const contextValue: TournamentContextType = {
    storageBlocked: !!initial.error,
    prepareScoreboardMatch, markScoreboardStarted, applyScoreboardResult, getLatestDrawings: () => drawingsRef.current,
    storageError,
    // State
    events,
    athletes,
    drawings,
    liveMatches,
    
    // Event Methods
    addEvent,
    updateEvent,
    getEvent,
    deleteEvent,
    deleteWeightClass,
    
    // Athlete Methods
    addAthlete,
    updateAthlete,
    deleteAthlete,
    getAthletesByEvent,
    getAthletesByCategory,
    
    // Drawing Methods
    addDrawing,
    updateDrawing,
    getDrawing,
    deleteDrawing,
    
    // Match Methods
    startMatch,
    updateMatchScore,
    finishMatch,
    disqualifyMatch,
    resetMatch,
    getMatch,
    getAllMatches,
    getMatchesByStatus,
    getMatchesByTatami,
    
    // Ranking Methods
    calculateGroupRankings,
    calculateTournamentWinners
  };

  return (
    <TournamentContext.Provider value={contextValue}>
      {storageError && <div role="alert" className="p-4 bg-red-50 text-red-700 border-b">{storageError}</div>}
      {children}
    </TournamentContext.Provider>
  );
}

export function useTournament() {
  const context = useContext(TournamentContext);
  if (!context) {
    throw new Error('useTournament must be used within TournamentProvider');
  }
  return context;
}
