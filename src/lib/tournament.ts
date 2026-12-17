import type { Athlete, AthleteRanking, CategoryWinners, Drawing, Match, MatchWinner } from '../context/TournamentContext';
import { isScoreDetails, validScore } from './scoreboardProtocol';

const winnerOf = (m: Match): Athlete | null => m.status === 'finished' ? m.winner === 'blue' ? m.blue : m.winner === 'green' ? m.green : null : null;
const loserOf = (m: Match): Athlete | null => m.status === 'finished' ? m.winner === 'blue' ? m.green : m.winner === 'green' ? m.blue : null : null;

export function normalizeDrawing(drawing: Drawing): Drawing {
  const prefix = `${drawing.eventId}:${drawing.category}:${drawing.system}:`;
  const ids = new Map(drawing.matches.map((m, i) => [m.id, m.id.startsWith(prefix) ? m.id : `${prefix}${i + 1}`]));
  const matches = drawing.matches.map((m, i) => ({ ...m, id: ids.get(m.id)!, matchNumber: m.matchNumber || i + 1, category: drawing.category, status: m.status || 'pending', sourceMatchIds: m.sourceMatchIds?.map(id => ids.get(id) || id) as [string, string] | undefined }));
  if (drawing.system === 'elimination') {
    const rounds = [...new Set(matches.filter(m => !m.round.toLowerCase().includes('bronze')).map(m => m.round))];
    for (let r = 1; r < rounds.length; r++) {
      const previous = matches.filter(m => m.round === rounds[r - 1]);
      const current = matches.filter(m => m.round === rounds[r]);
      if (previous.length === current.length * 2) current.forEach((m, i) => { m.sourceMatchIds ??= [previous[i * 2].id, previous[i * 2 + 1].id]; });
    }
  }
  const warnings = [...(drawing.warnings || [])];
  const empty = drawing.system === 'elimination' && matches.some(m => !m.sourceMatchIds && !m.blue && !m.green);
  if (empty && !warnings.includes('Drawing lama memiliki pasangan kosong. Regenerate drawing sebelum melanjutkan.')) warnings.push('Drawing lama memiliki pasangan kosong. Regenerate drawing sebelum melanjutkan.');
  return { ...drawing, matches: drawing.system === 'elimination' ? advance(matches) : matches, warnings, validated: empty ? false : drawing.validated };
}

function advance(matches: Match[]): Match[] {
  const result = matches.map(m => ({ ...m }));
  for (const m of result) {
    if (m.sourceMatchIds) {
      const [left, right] = m.sourceMatchIds.map(id => result.find(s => s.id === id)!);
      m.blue = winnerOf(left); m.green = winnerOf(right);
    }
    // Only a first-round empty slot is a BYE. Later empty slots await a result.
    if (!m.sourceMatchIds && Boolean(m.blue) !== Boolean(m.green)) {
      m.isBye = true; m.status = 'finished'; m.winner = m.blue ? 'blue' : 'green';
    }
  }
  return result;
}

export function generateDrawing(eventId: string, category: string, athletes: Athlete[], separateClubs: boolean, autoAssignColors: boolean, tatamiCount = 1): Drawing {
  if (athletes.length < 2) throw new Error('Minimal dua atlet diperlukan.');
  if (!Number.isSafeInteger(tatamiCount) || tatamiCount < 1) throw new Error('Jumlah tatami tidak valid.');
  const shuffled = [...athletes];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1)); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  // A two-athlete class has a single championship bout, so represent it as a
  // final in the elimination bracket. Three to five athletes remain round-robin.
  const system = athletes.length === 2 || athletes.length >= 6 ? 'elimination' : 'round-robin';
  const revision = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const matches: Match[] = [];
  const make = (round: string, blue: Athlete | null, green: Athlete | null, sourceMatchIds?: [string, string]): Match => {
    const matchNumber = matches.length + 1;
    const m: Match = { id: `${eventId}:${category}:${system}:${revision}:${matchNumber}`, matchNumber, round, blue, green, status: 'pending', category, sourceMatchIds, tatami: (matchNumber - 1) % tatamiCount + 1 };
    matches.push(m); return m;
  };
  if (system === 'round-robin') {
    const rotation: Array<Athlete | null> = [...shuffled];
    if (rotation.length % 2) rotation.push(null);
    for (let r = 0; r < rotation.length - 1; r++) {
      for (let i = 0; i < rotation.length / 2; i++) {
        const left = rotation[i]; const right = rotation[rotation.length - 1 - i];
        if (!left || !right) continue;
        const reverse = autoAssignColors && (r + i) % 2 === 0;
        make(`Round Robin ${r + 1}`, reverse ? right : left, reverse ? left : right);
      }
      rotation.splice(1, 0, rotation.pop()!);
    }
  } else {
    const size = 2 ** Math.ceil(Math.log2(shuffled.length));
    const byes = size - shuffled.length;
    const pairs: Array<[Athlete | null, Athlete | null]> = [];
    const clubKey = (athlete: Athlete) => athlete.club.trim().toLocaleLowerCase();
    if (separateClubs && shuffled.length > 2) {
      // Deal athletes from each club across the upper and lower halves first.
      // This makes athletes from the same club meet as late as the bracket allows.
      const clubs = new Map<string, Athlete[]>();
      for (const athlete of shuffled) clubs.set(clubKey(athlete), [...(clubs.get(clubKey(athlete)) ?? []), athlete]);
      const halves: [Athlete[], Athlete[]] = [[], []];
      let preferredHalf = 0;
      for (const group of clubs.values()) for (const athlete of group) {
        const half = halves[0].length < halves[1].length ? 0 : halves[1].length < halves[0].length ? 1 : preferredHalf;
        halves[half].push(athlete);
        preferredHalf = 1 - half;
      }
      for (const half of halves) {
        const remaining = [...half];
        const halfPairs: Array<[Athlete | null, Athlete | null]> = Array.from({ length: size / 4 }, () => [null, null]);
        // Place one athlete in each first-round slot before filling opponents,
        // so uneven fields produce BYEs instead of empty-versus-empty matches.
        for (const pair of halfPairs) pair[0] = remaining.shift() ?? null;
        for (const pair of halfPairs) {
          if (!remaining.length) break;
          const different = pair[0] ? remaining.findIndex(a => clubKey(a) !== clubKey(pair[0]!)) : -1;
          pair[1] = remaining.splice(different >= 0 ? different : 0, 1)[0];
        }
        for (const [blue, green] of halfPairs) {
          pairs.push(autoAssignColors && pairs.length % 2 ? [green, blue] : [blue, green]);
        }
      }
    } else {
      const remaining = [...shuffled];
      // Spread BYEs so there is never an empty-versus-empty match.
      for (let i = 0; i < size / 2; i++) {
        const blue = remaining.shift()!;
        let green: Athlete | null = null;
        if (i >= byes) {
          const different = separateClubs ? remaining.findIndex(a => clubKey(a) !== clubKey(blue)) : 0;
          green = remaining.splice(Math.max(0, different), 1)[0];
        }
        pairs.push([blue, green]);
      }
    }
    const roundName = (n: number) => n === 1 ? 'Final' : n === 2 ? 'Semi-Final' : n === 4 ? 'Quarter-Final' : `Round of ${n * 2}`;
    let previous = pairs.map(([blue, green]) => make(roundName(pairs.length), blue, green));
    while (previous.length > 1) {
      const next: Match[] = [];
      for (let i = 0; i < previous.length; i += 2) next.push(make(roundName(previous.length / 2), null, null, [previous[i].id, previous[i + 1].id]));
      previous = next;
    }
  }
  const warnings = separateClubs && system === 'elimination' ? matches.filter(m => !m.sourceMatchIds && m.blue && m.green && m.blue.club.trim().toLowerCase() === m.green.club.trim().toLowerCase()).map(m => `${m.blue!.name} dan ${m.green!.name} berasal dari klub ${m.blue!.club}.`) : [];
  return { eventId, category, system, matches: advance(matches), separateClubs, autoAssignColors, warnings, validated: warnings.length === 0 };
}

export function changeMatch(drawing: Drawing, matchId: string, action: 'start' | 'score' | 'finish' | 'reset' | 'disqualify', value?: { blue: number; green: number } | MatchWinner | 'blue' | 'green'): Drawing {
  const m = drawing.matches.find(x => x.id === matchId);
  if (!m) throw new Error('Pertandingan tidak ditemukan.');
  if (m.isBye) throw new Error('BYE diproses otomatis.');
  const updated = { ...m };
  const resetIds = new Set<string>();
  if (action === 'start') {
    if (!drawing.validated || m.status !== 'pending' || !m.blue || !m.green) throw new Error('Pertandingan belum siap dimulai.');
    if (drawing.matches.some(x => x.status === 'live' && (x.tatami ?? 1) === (m.tatami ?? 1))) throw new Error('Tatami ini sedang digunakan.');
    if (drawing.matches.some(x => x.status === 'live' && [x.blue?.id, x.green?.id].some(id => id && [m.blue?.id, m.green?.id].includes(id)))) throw new Error('Atlet masih bertanding di tatami lain.');
    updated.status = 'live'; updated.startTime = new Date().toISOString(); updated.scores = { blue: 0, green: 0 };
  } else if (action === 'score') {
    const scores = value as { blue: number; green: number };
    if (m.status !== 'live' || !scores || ![scores.blue, scores.green].every(validScore)) throw new Error('Skor harus nol atau positif dalam kelipatan 0,5 pada pertandingan aktif.');
    updated.scores = { ...scores };
  } else if (action === 'finish') {
    if (m.status !== 'live' || !['blue', 'green', 'draw'].includes(value as string) || (drawing.system === 'elimination' && value === 'draw')) throw new Error('Pilih pemenang untuk pertandingan aktif.');
    updated.status = 'finished'; updated.winner = value as MatchWinner; updated.endTime = new Date().toISOString();
    updated.winDuration = Math.max(0, Date.parse(updated.endTime) - Date.parse(m.startTime || updated.endTime));
  } else if (action === 'disqualify') {
    const side = value as 'blue' | 'green';
    if (m.status !== 'pending' || m.scoreboardPrepared || !m.blue || !m.green || !['blue', 'green'].includes(side)) {
      throw new Error('Diskualifikasi hanya dapat dicatat pada pertandingan yang belum dimulai dan memiliki dua atlet.');
    }
    updated.status = 'finished';
    updated.winner = side === 'blue' ? 'green' : 'blue';
    updated.resultReason = 'disqualification';
    updated.disqualifiedAthleteId = m[side]!.id;
    updated.endTime = new Date().toISOString();
  } else {
    const dependent = resetIds; dependent.add(m.id);
    for (const next of drawing.matches) if (next.sourceMatchIds?.some(id => dependent.has(id))) {
      if (next.status !== 'pending') throw new Error('Babak berikutnya sudah dimulai; hasil ini tidak dapat direset.');
      dependent.add(next.id);
    }
    updated.status = 'pending'; updated.scores = undefined; updated.winner = undefined; updated.startTime = undefined; updated.endTime = undefined; updated.winDuration = undefined;
    updated.resultReason = undefined; updated.disqualifiedAthleteId = undefined;
    updated.scoreboardSession = undefined; updated.scoreboardPrepared = undefined; updated.scoreboardResult = undefined;
  }
  return { ...drawing, matches: advance(drawing.matches.map(x => x.id === matchId ? updated : resetIds.has(x.id)
    ? { ...x, scoreboardSession: undefined, scoreboardPrepared: undefined, scoreboardResult: undefined } : x)) };
}

export function groupRankings(drawing: Drawing): AthleteRanking[] {
  const stats = new Map<string, AthleteRanking>();
  for (const m of drawing.matches) for (const athlete of [m.blue, m.green]) if (athlete && !stats.has(athlete.id)) stats.set(athlete.id, {
    athlete, rank: 0, wins: 0, losses: 0, draws: 0, totalScore: 0, totalWinDuration: 0, averageWinTime: null,
    winTimesRecorded: 0, winningScores: { khalol: 0, yonbosh: 0, chala: 0 }, winningScoresRecorded: 0,
    pointsFor: 0, pointsAgainst: 0, pointDifference: 0,
  });
  const finished = drawing.matches.filter(m => m.status === 'finished' && m.winner && m.blue && m.green);
  for (const m of finished) {
    const blue = stats.get(m.blue!.id)!; const green = stats.get(m.green!.id)!;
    blue.pointsFor += m.scores?.blue ?? 0; blue.pointsAgainst += m.scores?.green ?? 0;
    green.pointsFor += m.scores?.green ?? 0; green.pointsAgainst += m.scores?.blue ?? 0;
    if (m.winner === 'draw') { blue.draws++; green.draws++; }
    else {
      const side = m.winner === 'blue' ? 'blue' : 'green';
      const win = side === 'blue' ? blue : green; const lose = side === 'blue' ? green : blue;
      win.wins++; lose.losses++;
      if (typeof m.winDuration === 'number' && Number.isFinite(m.winDuration) && m.winDuration >= 0) {
        win.totalWinDuration += m.winDuration; win.winTimesRecorded++;
      }
      const scores = m.scoreboardResult?.details?.[side];
      if (isScoreDetails(scores)) {
        win.winningScores.khalol += scores.khalol;
        win.winningScores.yonbosh += scores.yonbosh;
        win.winningScores.chala += scores.chala;
        win.winningScoresRecorded++;
      }
    }
  }
  const list = [...stats.values()].map(s => ({ ...s, totalScore: s.wins * 3 + s.draws, pointDifference: s.pointsFor - s.pointsAgainst,
    averageWinTime: s.wins && s.winTimesRecorded === s.wins ? s.totalWinDuration / s.wins : null }));
  // Compare each priority independently: any amount of Chala cannot outrank
  // a Yonbosh at the same points/time. Missing times are never instant wins.
  return list.sort((a, b) => {
    if (a.totalScore !== b.totalScore) return b.totalScore - a.totalScore;
    if (a.averageWinTime !== b.averageWinTime) return (a.averageWinTime ?? Infinity) - (b.averageWinTime ?? Infinity);
    return b.winningScores.khalol - a.winningScores.khalol
      || b.winningScores.yonbosh - a.winningScores.yonbosh
      || b.winningScores.chala - a.winningScores.chala
      || b.pointDifference - a.pointDifference || a.athlete.id.localeCompare(b.athlete.id);
  }).map((s, i) => ({ ...s, rank: i + 1 }));
}

export function getCategoryWinners(drawing: Drawing): CategoryWinners {
  const empty: CategoryWinners = { category: drawing.category, gold: null, silver: null, bronze: null, bronze2: null };
  if (!drawing.matches.length || !drawing.validated) return empty;
  if (drawing.system === 'round-robin') {
    if (!drawing.matches.every(m => m.status === 'finished' && m.winner)) return empty;
    const ranks = groupRankings(drawing);
    return { ...empty, gold: ranks[0]?.athlete ?? null, silver: ranks[1]?.athlete ?? null, bronze: ranks[2]?.athlete ?? null, bronze2: ranks[3]?.athlete ?? null };
  }
  const final = drawing.matches.find(m => m.round.trim().toLowerCase() === 'final');
  if (!final || final.status !== 'finished') return empty;
  const semifinals = final.sourceMatchIds
    ? final.sourceMatchIds.map(id => drawing.matches.find(m => m.id === id)).filter((m): m is Match => Boolean(m))
    : drawing.matches.filter(m => m.round.trim().toLowerCase() === 'semi-final');
  return { ...empty, gold: winnerOf(final), silver: loserOf(final), bronze: semifinals[0] ? loserOf(semifinals[0]) : null, bronze2: semifinals[1] ? loserOf(semifinals[1]) : null };
}

export function getContestOrder(drawings: Drawing[]): Match[] {
  const staged = drawings.filter(d => d.validated).flatMap(d => {
    const rounds = [...new Set(d.matches.map(m => m.round))];
    return d.matches.filter(m => !m.isBye).map(m => ({ match: m, stage: rounds.indexOf(m.round) }));
  });
  return staged.sort((a, b) => a.stage - b.stage || a.match.category.localeCompare(b.match.category) || a.match.matchNumber - b.match.matchNumber).map(item => item.match);
}
