/** Wire protocol shared with the other Kurash app. Keep both copies compatible. */
export interface ScoreDetails { khalol: number; yonbosh: number; chala: number; tanbek: number; dakki: number; girom: number }
export interface SessionAthlete { id: string; name: string; club: string; country: string; score: number }
export interface LiveMatchSession {
  ownerId?: string;
  protocolVersion: 1; eventId: string; matchId: string; sessionId: string;
  tatami: number; category: string; round: string; matchNumber: number; matchDuration: number;
  blue: SessionAthlete; green: SessionAthlete; status: 'ready' | 'live' | 'finished'; updatedAt: number;
  startedAt?: string;
}
export interface ScoreboardResult {
  protocolVersion: 1; eventId: string; matchId: string; sessionId: string;
  blueId: string; greenId: string; winner: 'blue' | 'green';
  scores: { blue: number; green: number }; details: { blue: ScoreDetails; green: ScoreDetails };
  winReason: string; winDuration: number; endTime: string;
}
const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nonempty = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const integer = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
export const validScore = (v: unknown): v is number => typeof v === 'number' && v >= 0 && Number.isSafeInteger(v * 2);
const sessionKey = (v: unknown) => nonempty(v) && /^[A-Za-z0-9_-]{1,100}$/.test(v);
export const emptyDetails = (): ScoreDetails => ({ khalol: 0, yonbosh: 0, chala: 0, tanbek: 0, dakki: 0, girom: 0 });
export const isScoreDetails = (v: unknown): v is ScoreDetails => object(v) && Object.keys(emptyDetails()).every(k => integer(v[k]));
const athlete = (v: unknown) => object(v) && nonempty(v.id) && typeof v.name === 'string' && typeof v.club === 'string' && typeof v.country === 'string' && validScore(v.score);
export function isLiveMatchSession(v: unknown): v is LiveMatchSession {
  return object(v) && v.protocolVersion === 1 && nonempty(v.eventId) && nonempty(v.matchId) && sessionKey(v.sessionId)
    && integer(v.tatami) && v.tatami > 0 && nonempty(v.category) && nonempty(v.round)
    && integer(v.matchNumber) && v.matchNumber > 0 && integer(v.matchDuration) && v.matchDuration > 0
    && athlete(v.blue) && athlete(v.green) && (v.blue as SessionAthlete).id !== (v.green as SessionAthlete).id
    && ['ready', 'live', 'finished'].includes(v.status as string) && integer(v.updatedAt)
    && (v.startedAt === undefined || (typeof v.startedAt === 'string' && Number.isFinite(Date.parse(v.startedAt))));
}
export function isScoreboardResult(v: unknown): v is ScoreboardResult {
  return object(v) && v.protocolVersion === 1 && nonempty(v.eventId) && nonempty(v.matchId) && sessionKey(v.sessionId)
    && nonempty(v.blueId) && nonempty(v.greenId) && v.blueId !== v.greenId && ['blue', 'green'].includes(v.winner as string)
    && object(v.scores) && validScore(v.scores.blue) && validScore(v.scores.green)
    && object(v.details) && isScoreDetails(v.details.blue) && isScoreDetails(v.details.green)
    && typeof v.winReason === 'string' && integer(v.winDuration) && typeof v.endTime === 'string' && Number.isFinite(Date.parse(v.endTime));
}
export function resultMatchesSession(result: ScoreboardResult, session: LiveMatchSession): boolean {
  return result.eventId === session.eventId && result.matchId === session.matchId && result.sessionId === session.sessionId
    && result.blueId === session.blue.id && result.greenId === session.green.id;
}
export function sameScoreboardResult(a: ScoreboardResult, b: ScoreboardResult): boolean {
  const scalars: Array<keyof ScoreboardResult> = ['protocolVersion', 'eventId', 'matchId', 'sessionId', 'blueId', 'greenId', 'winner', 'winReason', 'winDuration', 'endTime'];
  return scalars.every(k => a[k] === b[k]) && (['blue', 'green'] as const).every(side =>
    a.scores[side] === b.scores[side] && (Object.keys(emptyDetails()) as Array<keyof ScoreDetails>).every(k => a.details[side][k] === b.details[side][k]));
}

import type { Drawing, Match } from '../context/TournamentContext';
import { getContestOrder } from './tournament';
export function createSession(eventId: string, match: Match, duration = 240): LiveMatchSession {
  if (!match.blue || !match.green) throw new Error('Peserta pertandingan belum lengkap.');
  const session: LiveMatchSession = {
    protocolVersion: 1, eventId, matchId: match.id, sessionId: crypto.randomUUID(),
    tatami: match.tatami ?? 1, category: match.category, round: match.round,
    matchNumber: match.matchNumber, matchDuration: duration, status: 'ready', updatedAt: Date.now(),
    blue: { id: match.blue.id, name: match.blue.name, club: match.blue.club, country: match.blue.country, score: 0 },
    green: { id: match.green.id, name: match.green.name, club: match.green.club, country: match.green.country, score: 0 },
  };
  if (!isLiveMatchSession(session)) throw new Error('Data pertandingan tidak valid.');
  return session;
}
export function selectNextMatch(drawings: Drawing[], eventId: string, tatami: number): Match | undefined {
  const event = drawings.filter(d => d.eventId === eventId);
  const busy = new Set(event.flatMap(d => d.matches).filter(m => m.status === 'live' || m.scoreboardPrepared).flatMap(m => [m.blue?.id, m.green?.id]));
  return getContestOrder(event).find(m => !m.isBye && m.status === 'pending' && !m.scoreboardPrepared
    && (m.tatami ?? 1) === tatami && m.blue && m.green && !busy.has(m.blue.id) && !busy.has(m.green.id));
}

