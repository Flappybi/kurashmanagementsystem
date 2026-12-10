import type { Drawing } from '../context/TournamentContext';
import { createSession, isLiveMatchSession, isScoreboardResult, resultMatchesSession, selectNextMatch } from './scoreboardProtocol';
import type { LiveMatchSession, ScoreboardResult } from './scoreboardProtocol';

export interface SyncPort {
  readSession(): Promise<unknown>;
  readResult(id: string): Promise<unknown>;
  claim(session: LiveMatchSession, previous?: string, legacy?: unknown): Promise<void>;
  clear(id: string): Promise<void>;
  acknowledge(id: string): Promise<void>;
}
export interface SyncTournament {
  getDrawings(): Drawing[];
  prepare(session: LiveMatchSession): void;
  started(session: LiveMatchSession): void;
  apply(result: ScoreboardResult): 'applied' | 'duplicate';
}
export class ScoreboardManager {
  private running: Promise<void> | null = null;
  private acked = new Set<string>();
  constructor(private port: SyncPort, private tournament: SyncTournament, private owner: string, private eventId: string, private tatami: number, private report: (text: string) => void,
    private backupLegacy?: (value: unknown) => void, private enabled: () => boolean = () => true) {}
  private matches() { return this.tournament.getDrawings().filter(d => d.eventId === this.eventId).flatMap(d => d.matches).filter(m => (m.tatami ?? 1) === this.tatami); }
  private exists(session: LiveMatchSession) {
    return this.matches().some(m => m.id === session.matchId && m.scoreboardSession?.sessionId === session.sessionId);
  }
  private async publish(session: LiveMatchSession, previous?: string, legacy?: unknown) {
    if (!this.exists(session) || !this.enabled()) return;
    await this.port.claim(session, previous, legacy);
    // A local reset/delete may have happened while the network request was pending.
    if (!this.exists(session)) { await this.port.clear(session.sessionId); return; }
    this.report('Laga siap di scoreboard. Operator dapat memulai timer.');
  }
  prepare(matchId: string, replaceLegacy = false): Promise<void> {
    if (this.running) return Promise.reject(new Error('Sinkronisasi masih berlangsung. Coba lagi.'));
    this.running = (async () => {
      const remote = await this.port.readSession();
      if (!this.enabled()) return;
      if (remote != null && (isLiveMatchSession(remote) || !replaceLegacy)) throw new Error('Saluran scoreboard masih terisi. Selesaikan atau reset sesi sebelumnya.');
      if (remote != null) {
        if (!this.backupLegacy) throw new Error('Cadangan sesi lama tidak tersedia.');
        this.backupLegacy(remote);
      }
      const drawing = this.tournament.getDrawings().find(d => d.eventId === this.eventId && d.matches.some(m => m.id === matchId));
      const match = drawing?.matches.find(m => m.id === matchId);
      if (!drawing || !match) throw new Error('Pertandingan tidak ditemukan.');
      if ((match.tatami ?? 1) !== this.tatami) throw new Error('Pertandingan ini berada di matras lain.');
      const session = { ...createSession(drawing.eventId, match), ownerId: this.owner };
      this.tournament.prepare(session);
      await this.publish(session, undefined, remote ?? undefined);
    })().finally(() => { this.running = null; });
    return this.running;
  }
  reconcile(): Promise<void> {
    if (this.running) return this.running;
    this.running = this.cycle().finally(() => { this.running = null; });
    return this.running;
  }
  private async cycle() {
    if (!this.enabled()) return;
    const raw = await this.port.readSession();
    if (!this.enabled()) return;
    let remote = isLiveMatchSession(raw) ? raw : null;
    if (remote?.ownerId === this.owner && !this.exists(remote)) {
      await this.port.clear(remote.sessionId);
      this.report('Sesi lama dibatalkan karena drawing atau hasil telah direset.');
      return;
    }
    for (const match of this.matches()) {
      const session = match.scoreboardSession;
      if (!session || (!match.scoreboardPrepared && !match.scoreboardResult)) continue;
      if (match.scoreboardResult && this.acked.has(session.sessionId)) continue;
      const value = match.scoreboardResult ?? await this.port.readResult(session.sessionId);
      if (!this.enabled()) return;
      if (!isScoreboardResult(value) || !resultMatchesSession(value, session) || !this.exists(session)) continue;
      this.tournament.apply(value);
      await this.port.acknowledge(session.sessionId);
      this.acked.add(session.sessionId);
      if (!this.enabled()) return;
      this.report('Hasil scoreboard tersimpan dan bagan diperbarui.');
    }
    const prepared = this.matches().find(m => m.scoreboardPrepared && m.scoreboardSession);
    if (prepared?.scoreboardSession) {
      const session = prepared.scoreboardSession;
      if (remote?.sessionId === session.sessionId) {
        if (remote.status === 'live') this.tournament.started(remote);
        return;
      }
      // Recover a reserved next match after a failed publication.
      const previous = remote && this.matches().find(m => m.scoreboardSession?.sessionId === remote!.sessionId && m.scoreboardResult);
      if (raw != null && !previous) throw new Error('Scoreboard sedang digunakan oleh sesi lain.');
      await this.publish(session, previous?.scoreboardSession?.sessionId);
      return;
    }
    const completed = this.matches().filter(m => m.scoreboardResult && m.scoreboardSession && this.acked.has(m.scoreboardSession.sessionId))
      .sort((a, b) => Date.parse(b.scoreboardResult!.endTime) - Date.parse(a.scoreboardResult!.endTime));
    const anchor = remote ? completed.find(m => m.scoreboardSession!.sessionId === remote!.sessionId) : raw == null ? completed[0] : undefined;
    if (!anchor?.scoreboardSession) return;
    const session = anchor.scoreboardSession;
    const next = selectNextMatch(this.tournament.getDrawings(), session.eventId, session.tatami);
    if (next) {
      const upcoming = { ...createSession(session.eventId, next, session.matchDuration), ownerId: this.owner };
      this.tournament.prepare(upcoming);
      await this.publish(upcoming, remote?.sessionId);
    } else {
      if (remote) { await this.port.clear(remote.sessionId); remote = null; }
      this.report('Menunggu pertandingan berikutnya yang siap pada tatami ini.');
    }
  }
}

