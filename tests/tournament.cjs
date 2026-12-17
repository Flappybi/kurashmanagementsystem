const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { transformSync } = require('esbuild');
for (const extension of ['.ts', '.tsx']) require.extensions[extension] = (module, filename) => {
  module._compile(transformSync(fs.readFileSync(filename, 'utf8'), { loader: extension === '.tsx' ? 'tsx' : 'ts', jsx: 'automatic', format: 'cjs' }).code, filename);
};
const engine = fs.existsSync(require('node:path').join(__dirname, '../src/lib/tournament.ts')) ? require('../src/lib/tournament.ts') : {};
const athletes = n => Array.from({ length: n }, (_, i) => ({ id: `a${i}`, eventId: 'event', name: `Athlete ${i}`, gender: 'Male', ageCategory: 'Senior', country: 'Indonesia', province: '', club: `Club ${i}`, weightClass: '-60', categoryKey: 'Senior-Male--60' }));
const eventFixture = { id: 'event', name: 'UI Test', organizer: 'Test organizer', location: 'Test venue', date: '2026-10-08', tatamiCount: 1, ageCategories: ['Senior'], genders: ['Male'], weightClasses: { 'Senior-Male': ['-60'] }, createdAt: '2026-10-08T00:00:00.000Z' };
const draw = (n, eventId = 'event') => engine.generateDrawing(eventId, 'Senior-Male--60', athletes(n), true, true);
for (const count of [6, 7, 8, 9, 16]) test(`${count} athletes award two semifinal bronzes without extra matches`, () => {
  const done = complete(draw(count));
  const medals = engine.getCategoryWinners(done);
  const semifinalLosers = done.matches.filter(m => m.round === 'Semi-Final').map(m => m.winner === 'blue' ? m.green.id : m.blue.id);
  assert.deepEqual([medals.bronze?.id, medals.bronze2?.id].sort(), semifinalLosers.sort());
  assert.equal(new Set([medals.gold.id, medals.silver.id, medals.bronze.id, medals.bronze2.id]).size, 4);
  assert.equal(done.matches.filter(m => !m.isBye).length, count - 1);
});
for (const count of [3, 4, 5]) test(`${count} round-robin athletes meet once in non-overlapping rounds and receive available medals`, () => {
  const d = engine.generateDrawing('event', 'cat', athletes(count), true, true, 2);
  assert.equal(d.matches.length, count * (count - 1) / 2);
  assert.equal(new Set(d.matches.map(m => [m.blue.id, m.green.id].sort().join(':'))).size, d.matches.length);
  for (const round of new Set(d.matches.map(m => m.round))) {
    const ids = d.matches.filter(m => m.round === round).flatMap(m => [m.blue.id, m.green.id]);
    assert.equal(new Set(ids).size, ids.length);
  }
  assert.ok(d.matches.every(m => [1, 2].includes(m.tatami)));
  const done = complete(d); const ranks = engine.groupRankings(done); const medals = engine.getCategoryWinners(done);
  assert.equal(medals.bronze2?.id ?? null, ranks[3]?.athlete.id ?? null);
});
test('an athlete cannot play simultaneously on two tatamis', () => {
  let d = draw(3);
  d.matches = d.matches.map((m, i) => ({ ...m, tatami: i + 1 }));
  d = engine.changeMatch(d, d.matches[0].id, 'start');
  assert.throws(() => engine.changeMatch(d, d.matches[1].id, 'start'), /Atlet/);
});
test('contest order excludes BYEs and places all opening rounds before semifinals and finals', () => {
  const a = draw(6); const b = { ...draw(8), category: 'Other' };
  const order = engine.getContestOrder([a, b]);
  assert.equal(order.length, 12);
  assert.ok(order.slice(0, 6).every(m => m.round === 'Quarter-Final'));
  assert.ok(order.slice(-2).every(m => m.round === 'Final'));
});
function complete(drawing) {
  while (true) {
    const ready = drawing.matches.find(m => m.status === 'pending' && m.blue && m.green);
    if (!ready) return drawing;
    drawing = engine.changeMatch(drawing, ready.id, 'start');
    drawing = engine.changeMatch(drawing, ready.id, 'score', { blue: 5, green: 0 });
    drawing = engine.changeMatch(drawing, ready.id, 'finish', 'blue');
  }
}
test('two athletes play one match and medals remain empty until complete', () => {
  const d = draw(2);
  assert.equal(d.system, 'elimination');
  assert.equal(d.matches.length, 1);
  assert.equal(d.matches[0].round, 'Final');
  assert.equal(engine.getCategoryWinners(d).gold, null);
  const done = complete(d);
  assert.equal(engine.getCategoryWinners(done).gold.id, done.matches[0].blue.id);
});
test('same-club athletes are distributed between the top and bottom bracket halves', () => {
  const roster = athletes(8).map(a => ({ ...a, club: `Club ${Number(a.id.slice(1)) % 4}` }));
  const d = engine.generateDrawing('event', 'cat', roster, true, true);
  const opening = d.matches.filter(m => !m.sourceMatchIds);
  for (const club of new Set(roster.map(a => a.club))) {
    const clubMatches = opening.flatMap((m, i) => [m.blue, m.green].some(a => a?.club === club) ? [i] : []);
    assert.equal(clubMatches.length, 2);
    assert.notEqual(clubMatches[0] < opening.length / 2, clubMatches[1] < opening.length / 2);
  }
});
for (const count of [6, 8]) test(`${count} athletes advance to the final with every athlete represented once`, () => {
  const d = draw(count);
  const first = d.matches.filter(m => !m.sourceMatchIds);
  assert.equal(new Set(first.flatMap(m => [m.blue?.id, m.green?.id]).filter(Boolean)).size, count);
  assert.ok(first.every(m => m.blue || m.green));
  const done = complete(d);
  assert.ok(done.matches.every(m => m.status === 'finished'));
  assert.equal(done.matches.filter(m => !m.isBye).length, count - 1);
  const final = done.matches.find(m => m.round === 'Final');
  assert.equal(engine.getCategoryWinners(done).gold.id, final.blue.id);
  assert.equal(engine.getCategoryWinners(done).silver.id, final.green.id);
});
test('match IDs are isolated between events', () => {
  const a = draw(8, 'event-a'); const b = draw(8, 'event-b');
  assert.ok(a.matches.every(m => !b.matches.some(other => other.id === m.id)));
});
test('semifinal winners do not receive gold before the final', () => {
  let d = draw(8);
  while (!d.matches.find(m => m.round === 'Final').blue || !d.matches.find(m => m.round === 'Final').green) {
    const m = d.matches.find(m => m.status === 'pending' && m.blue && m.green);
    d = engine.changeMatch(d, m.id, 'start'); d = engine.changeMatch(d, m.id, 'finish', 'blue');
  }
  assert.equal(engine.getCategoryWinners(d).gold, null);
});
test('rejects unfinished slots, invalid scores, and elimination draws', () => {
  let d = draw(8); const final = d.matches.find(m => m.round === 'Final');
  assert.throws(() => engine.changeMatch(d, final.id, 'start'));
  const m = d.matches[0]; d = engine.changeMatch(d, m.id, 'start');
  assert.throws(() => engine.changeMatch(d, m.id, 'score', { blue: -1, green: 0 }));
  assert.throws(() => engine.changeMatch(d, m.id, 'finish', 'draw'));
});
test('reset removes downstream participants and refuses to alter an already started next round', () => {
  let d = draw(8); const m = d.matches[0];
  d = engine.changeMatch(d, m.id, 'start'); d = engine.changeMatch(d, m.id, 'finish', 'blue');
  const next = d.matches.find(x => x.sourceMatchIds?.includes(m.id));
  assert.equal(engine.changeMatch(d, m.id, 'reset').matches.find(x => x.id === next.id).blue, null);
  const other = d.matches[1]; d = engine.changeMatch(d, other.id, 'start'); d = engine.changeMatch(d, other.id, 'finish', 'blue');
  d = engine.changeMatch(d, next.id, 'start');
  assert.throws(() => engine.changeMatch(d, m.id, 'reset'));
});
test('legacy drawings regain event-scoped IDs, sources, and preserved completed results', () => {
  const d = draw(8);
  const old = { ...d, matches: d.matches.map((m, i) => ({ ...m, id: `old-${i}`, sourceMatchIds: undefined, isBye: undefined })) };
  old.matches[0] = { ...old.matches[0], status: 'finished', winner: 'green', scores: { blue: 0, green: 7 } };
  const migrated = engine.normalizeDrawing(old);
  assert.equal(migrated.matches[4].blue.id, old.matches[0].green.id);
  assert.deepEqual(migrated.matches[0].scores, { blue: 0, green: 7 });
  assert.deepEqual(engine.normalizeDrawing(migrated), migrated);
  assert.equal(engine.getCategoryWinners(complete(migrated)).gold !== null, true);
});
test('same-club conflicts remain visible and block starting until approved', () => {
  const d = engine.generateDrawing('event', 'cat', athletes(8).map(a => ({ ...a, club: 'Same club' })), true, true);
  assert.equal(d.warnings.length, 4);
  assert.equal(d.validated, false);
  assert.throws(() => engine.changeMatch(d, d.matches[0].id, 'start'));
});
test('all registered round-robin athletes appear before results and cyclic ties sort consistently', () => {
  const d = draw(3);
  assert.equal(engine.groupRankings(d).length, 3);
  const done = { ...d, matches: d.matches.map(m => ({ ...m, status: 'finished', scores: { blue: 1, green: 0 }, winner: (m.blue.id === 'a0' && m.green.id === 'a1') || (m.blue.id === 'a1' && m.green.id === 'a2') || (m.blue.id === 'a2' && m.green.id === 'a0') ? 'blue' : 'green' })) };
  const order = engine.groupRankings(done).map(r => r.athlete.id);
  assert.deepEqual(engine.groupRankings({ ...done, matches: [...done.matches].reverse() }).map(r => r.athlete.id), order);
});
const React = require('react');

function rankingFixture(outcomes) {
  const roster = athletes(4);
  const blank = { khalol: 0, yonbosh: 0, chala: 0, tanbek: 0, dakki: 0, girom: 0 };
  return { eventId: 'event', category: 'Senior-Male--60', system: 'round-robin', validated: true,
    matches: outcomes.map(([left, right, win, duration, type, count = 1], i) => {
      const winning = { ...blank, [type]: count };
      return { id: 'rank-' + i, matchNumber: i + 1, category: 'Senior-Male--60', round: 'Round Robin', blue: roster[left], green: roster[right],
        status: 'finished', winner: win === left ? 'blue' : 'green', winDuration: duration, scores: { blue: win === left ? 9 : 0, green: win === right ? 9 : 0 },
        scoreboardResult: type ? { details: { blue: win === left ? winning : blank, green: win === right ? winning : blank } } : undefined };
    }) };
}
test('equal round-robin wins rank by average winning time before head-to-head and goal difference', () => {
  // A beats B, but B wins two matches faster; both have two wins.
  const d = rankingFixture([[0,1,0,100000,'yonbosh'], [0,2,0,80000,'yonbosh'], [0,3,3,240000,'chala'], [1,2,1,30000,'chala'], [1,3,1,50000,'chala'], [2,3,2,240000,'chala']]);
  d.matches[0].scores.blue = 99; // A's better score difference must not outrank B's faster wins.
  const ranks = engine.groupRankings(d);
  assert.deepEqual(ranks.slice(0,2).map(r => r.athlete.id), ['a1','a0']);
  assert.equal(ranks[0].averageWinTime, 40000);
  assert.equal(engine.getCategoryWinners(d).gold.id, 'a1');
  assert.equal(engine.getCategoryWinners(d).silver.id, 'a0');
});
test('equal time expired victories rank yonbosh above chala even with more chala', () => {
  const d = rankingFixture([[0,1,0,240000,'chala',10], [0,2,0,240000,'chala',10], [0,3,3,240000,'chala'], [1,2,1,240000,'yonbosh'], [1,3,1,240000,'yonbosh'], [2,3,2,240000,'chala']]);
  assert.deepEqual(engine.groupRankings(d).slice(0,2).map(r => r.athlete.id), ['a1','a0']);
  assert.deepEqual(engine.groupRankings(d)[0].winningScores, { khalol: 0, yonbosh: 2, chala: 0 });
});
test('khalol ranks above yonbosh for equal points and equal winning time', () => {
  const d = rankingFixture([[0,1,0,60000,'yonbosh',8], [0,2,0,60000,'yonbosh',8], [0,3,3,60000,'chala'], [1,2,1,60000,'khalol'], [1,3,1,60000,'chala'], [2,3,2,60000,'chala']]);
  assert.equal(engine.groupRankings(d)[0].athlete.id, 'a1');
  assert.equal(engine.groupRankings(d)[0].winningScores.khalol, 1);
});
test('losing-match scores do not improve a tied athlete winning-score hierarchy', () => {
  const d = rankingFixture([[0,1,0,240000,'chala'], [0,2,0,240000,'chala'], [0,3,3,240000,'chala'], [1,2,1,240000,'yonbosh'], [1,3,1,240000,'yonbosh'], [2,3,2,240000,'chala']]);
  d.matches[2].scoreboardResult.details.blue.khalol = 99;
  const ranks = engine.groupRankings(d);
  assert.equal(ranks[0].athlete.id, 'a1'); assert.equal(ranks.find(r => r.athlete.id === 'a0').winningScores.khalol, 0);
  assert.deepEqual(engine.groupRankings({ ...d, matches: [...d.matches].reverse() }).map(r => r.athlete.id), ranks.map(r => r.athlete.id));
});
test('old missing win durations are not treated as instant wins and score types are not guessed', () => {
  const d = rankingFixture([[0,1,0,undefined,undefined], [0,2,0,undefined,undefined], [0,3,3,240000,'chala'], [1,2,1,240000,'yonbosh'], [1,3,1,240000,'yonbosh'], [2,3,2,240000,'chala']]);
  const ranks = engine.groupRankings(d);
  assert.equal(ranks[0].athlete.id, 'a1');
  const old = ranks.find(r => r.athlete.id === 'a0');
  assert.equal(old.averageWinTime, null); assert.equal(old.winningScoresRecorded, 0);
});


const protocol = require('../src/lib/scoreboardProtocol.ts');
function remoteResult(session) { return { protocolVersion: 1, eventId: session.eventId, matchId: session.matchId, sessionId: session.sessionId, blueId: session.blue.id, greenId: session.green.id, winner: 'blue', scores: { blue: 1, green: 0.5 }, details: { blue: protocol.emptyDetails(), green: protocol.emptyDetails() }, winReason: 'POINTS', winDuration: 2000, endTime: '2026-10-09T00:00:02.000Z' }; }
test('scoreboard reservation locks athletes and final result advances atomically and survives reload', () => {
  const d = draw(8); let app = mount({ kurash_drawings: JSON.stringify([d]) });
  const m = app.context.getAllMatches('event')[0]; const session = protocol.createSession('event', m);
  assert.equal(typeof app.context.prepareScoreboardMatch, 'function');
  act(() => app.context.prepareScoreboardMatch(session));
  assert.equal(app.context.getMatch(m.id).status, 'pending');
  assert.throws(() => act(() => app.context.startMatch(m.id)));
  act(() => app.context.markScoreboardStarted({ ...session, status: 'live', startedAt: '2026-10-09T00:00:00.000Z' }));
  let outcome; act(() => { outcome = app.context.applyScoreboardResult(remoteResult(session)); });
  assert.equal(outcome, 'applied');
  assert.equal(app.context.getMatch(m.id).winner, 'blue');
  assert.deepEqual(app.context.getMatch(m.id).scores, { blue: 1, green: 0.5 });
  assert.equal(app.context.getMatch(m.id).winDuration, 2000);
  assert.ok(app.context.getAllMatches('event').some(x => x.sourceMatchIds?.includes(m.id) && [x.blue?.id, x.green?.id].includes(m.blue.id)));
  const saved = app.data.get('kurash_drawings'); app.unmount(); app = mount({ kurash_drawings: saved });
  act(() => { outcome = app.context.applyScoreboardResult(remoteResult(session)); });
  assert.equal(outcome, 'duplicate');
  assert.equal(app.context.applyScoreboardResult(Object.fromEntries(Object.entries(remoteResult(session)).reverse())), 'duplicate');
  assert.throws(() => app.context.applyScoreboardResult({ ...remoteResult(session), winner: 'green' }));
  app.unmount();
});
test('scoreboard rejects stale identities and storage failure leaves complete snapshot unchanged', () => {
  const d = draw(8); const app = mount({ kurash_drawings: JSON.stringify([d]) }); const m = app.context.getAllMatches('event')[0];
  assert.equal(typeof app.context.prepareScoreboardMatch, 'function');
  const session = protocol.createSession('event', m); act(() => app.context.prepareScoreboardMatch(session));
  for (const patch of [{ eventId: 'other' }, { sessionId: 'old' }, { blueId: 'wrong' }]) assert.throws(() => app.context.applyScoreboardResult({ ...remoteResult(session), ...patch }));
  const before = app.data.get('kurash_drawings'); const set = global.localStorage.setItem;
  global.localStorage.setItem = () => { throw new Error('quota'); };
  assert.throws(() => act(() => app.context.applyScoreboardResult(remoteResult(session))));
  assert.equal(app.data.get('kurash_drawings'), before);
  assert.equal(app.context.getMatch(m.id).winner, undefined);
  global.localStorage.setItem = set;
  act(() => app.context.resetMatch(m.id));
  assert.throws(() => app.context.applyScoreboardResult(remoteResult(session)));
  app.unmount();
});
test('manual results support half points but still reject invalid scores', () => {
  let d = draw(2); d = engine.changeMatch(d, d.matches[0].id, 'start');
  d = engine.changeMatch(d, d.matches[0].id, 'score', { blue: 0.5, green: 0 });
  assert.equal(d.matches[0].scores.blue, 0.5);
  assert.throws(() => engine.changeMatch(d, d.matches[0].id, 'score', { blue: 0.1, green: 0 }));
});
test('resetting an ancestor invalidates a reserved descendant with changed participants', () => {
  let d = draw(8);
  for (const m of d.matches.slice(0,2)) { d = engine.changeMatch(d,m.id,'start'); d = engine.changeMatch(d,m.id,'finish','blue'); }
  const next = d.matches.find(m => m.sourceMatchIds?.includes(d.matches[0].id));
  next.scoreboardSession = protocol.createSession('event', next); next.scoreboardPrepared = true;
  const reset = engine.changeMatch(d,d.matches[0].id,'reset');
  const descendant = reset.matches.find(m => m.id === next.id);
  assert.equal(descendant.blue, null);
  assert.equal(descendant.scoreboardPrepared, undefined);
  assert.equal(descendant.scoreboardSession, undefined);
});

const { act, create } = require('react-test-renderer');
const { TournamentProvider, useTournament } = require('../src/context/TournamentContext.tsx');
let scoreboardSnapshot = null;
let scoreboardConnection;
function mount(seed = {}, child = null) {
  const data = new Map(Object.entries(seed));
  global.localStorage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k) };
  global.window = { Event, dispatchEvent: () => {} };
  let context; let renderer;
  function Probe() { context = useTournament(); return null; }
  act(() => { renderer = create(React.createElement(TournamentProvider, null, React.createElement(Probe), child)); });
  return { data, renderer, get context() { return context; }, unmount: () => act(() => renderer.unmount()) };
}
test('score and finish in the same interaction persist the latest scores and broadcast the result', () => {
  const d = draw(2); const app = mount({ kurash_drawings: JSON.stringify([d]) });
  act(() => { app.context.startMatch(d.matches[0].id); app.context.updateMatchScore(d.matches[0].id, { blue: 9, green: 1 }); app.context.finishMatch(d.matches[0].id, 'blue'); });
  assert.deepEqual(JSON.parse(app.data.get('kurash_drawings'))[0].matches[0].scores, { blue: 9, green: 1 });
  assert.equal(JSON.parse(app.data.get('kurash_live_match')).winner, 'blue');
  app.unmount();
});
test('different events do not change each other and one tatami cannot start two categories', () => {
  const a = draw(2, 'event-a'); const b = draw(2, 'event-b'); const c = { ...draw(2, 'event-a'), category: 'other', matches: draw(2, 'event-c').matches };
  const app = mount({ kurash_drawings: JSON.stringify([a, b, c]) });
  act(() => app.context.startMatch(a.matches[0].id));
  assert.equal(app.context.getAllMatches('event-b')[0].status, 'pending');
  assert.throws(() => act(() => app.context.startMatch(app.context.getAllMatches('event-a')[1].id)));
  app.unmount();
});
test('corrupt saved drawings do not blank the app or overwrite the original data', () => {
  const app = mount({ kurash_drawings: '{broken' });
  assert.equal(app.context.drawings.length, 0);
  assert.ok(app.context.storageError);
  assert.equal(app.data.get('kurash_drawings'), '{broken');
  app.unmount();
});
test('failed storage writes do not claim a match result has been recorded', () => {
  const d = draw(2); const app = mount({ kurash_drawings: JSON.stringify([d]) });
  act(() => app.context.startMatch(d.matches[0].id));
  global.localStorage.setItem = () => { throw new Error('Quota exceeded'); };
  assert.throws(() => act(() => app.context.finishMatch(d.matches[0].id, 'blue')));
  assert.equal(app.context.getAllMatches('event')[0].status, 'live');
  app.unmount();
});
test('auto-fix re-pairs a drawing and keeps unavoidable same-club warnings visible', () => {
  const { DrawingValidation } = require('../src/components/DrawingValidation.tsx');
  const roster = athletes(8).map(a => ({ ...a, club: 'Only club' }));
  const d = engine.generateDrawing('event', 'Senior-Male--60', roster, true, true);
  const app = mount({ kurash_drawings: JSON.stringify([d]), kurash_athletes: JSON.stringify(roster), kurash_events: JSON.stringify([eventFixture]) }, React.createElement(DrawingValidation, { eventId: 'event', category: d.category, onNavigate: () => {} }));
  global.alert = () => {};
  const button = app.renderer.root.findAllByType('button').find(b => b.children.includes('Auto-fix Issues'));
  act(() => button.props.onClick());
  assert.equal(app.context.getDrawing('event', d.category).warnings.length, 4);
  assert.equal(app.context.getDrawing('event', d.category).validated, false);
  app.unmount();
});
test('results and advancement survive reopening the tournament', () => {
  const d = draw(6); let app = mount({ kurash_drawings: JSON.stringify([d]) });
  const m = app.context.getAllMatches('event').find(m => m.status === 'pending' && m.blue && m.green);
  act(() => { app.context.startMatch(m.id); app.context.updateMatchScore(m.id, { blue: 3, green: 1 }); app.context.finishMatch(m.id, 'blue'); });
  const saved = app.data.get('kurash_drawings'); app.unmount();
  app = mount({ kurash_drawings: saved });
  assert.equal(app.context.getMatch(m.id).winner, 'blue');
  assert.ok(app.context.getAllMatches('event').some(x => x.sourceMatchIds?.includes(m.id) && [x.blue?.id, x.green?.id].includes(m.blue.id)));
  app.unmount();
});
test('organizer controls record scores and a winner and display the champion in offline mode', async () => {
  // Replace only the external Firebase boundary; React, context, engine and UI are real.
  const Module = require('node:module'); const originalLoad = Module._load;
  Module._load = function(id, parent, main) {
    if (id === 'firebase/database') return { ref: () => ({}), onValue: (_ref, callback) => { scoreboardConnection = callback; return () => {}; }, set: async () => {}, get: async () => ({ val: () => scoreboardSnapshot }) };
    if (id === '../firebase') return { db: {} };
    return originalLoad.apply(this, arguments);
  };
  let ContestOrder;
  try { ({ ContestOrder } = require('../src/components/ContestOrder.tsx')); } finally { Module._load = originalLoad; }
  const d = draw(2);
  const app = mount({ kurash_drawings: JSON.stringify([d]), kurash_events: JSON.stringify([eventFixture]) }, React.createElement(ContestOrder, { eventId: 'event', onNavigate: () => {} }));
  global.window.confirm = () => true;
  const button = text => app.renderer.root.findAllByType('button').find(b => b.children.filter(c => typeof c === 'string').join('').trim() === text);
  await act(async () => button('Mulai pertandingan').props.onClick());
  act(() => app.renderer.root.findAllByType('input').find(i => i.props['aria-label'] === 'Skor biru pertandingan 1').props.onChange({ target: { value: '5' } }));
  await act(async () => button('Biru menang').props.onClick());
  const result = JSON.parse(app.data.get('kurash_drawings'))[0].matches[0];
  assert.deepEqual(result.scores, { blue: 5, green: 0 });
  assert.equal(result.winner, 'blue');
  assert.ok(JSON.stringify(app.renderer.toJSON()).includes('Emas: '));
  assert.ok(JSON.stringify(app.renderer.toJSON()).includes(result.blue.name));
  assert.equal(app.context.calculateTournamentWinners('event')[0].gold.id, result.blue.id);
  app.unmount();
});
test('malformed saved array elements enter the protected storage-error path', () => {
  for (const key of ['kurash_events', 'kurash_athletes', 'kurash_drawings']) {
    const app = mount({ [key]: '[null]' });
    assert.ok(app.context.storageError);
    assert.doesNotThrow(() => app.context.getEvent('event'));
    assert.doesNotThrow(() => app.context.getAthletesByEvent('event'));
    assert.equal(app.data.get(key), '[null]');
    app.unmount();
  }
});
test('failed drawing generation keeps the unsaved bracket off screen and reports an error', () => {
  const { DrawingScreen } = require('../src/components/DrawingScreen.tsx');
  const app = mount({ kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(2)) }, React.createElement(DrawingScreen, { eventId: 'event', category: 'Senior-Male--60', onNavigate: () => {} }));
  let alerted = false; global.alert = () => { alerted = true; };
  global.localStorage.setItem = () => { throw new Error('Quota exceeded'); };
  const generate = () => app.renderer.root.findAllByType('button').find(b => b.children.filter(c => typeof c === 'string').join('').trim() === 'Generate Drawing');
  assert.doesNotThrow(() => act(() => generate().props.onClick()));
  assert.ok(alerted);
  assert.ok(generate());
  assert.equal(app.context.drawings.length, 0);
  app.unmount();
});
function textButton(app, text) {
  return app.renderer.root.findAllByType('button').find(b => b.children.filter(c => typeof c === 'string').join('').trim() === text);
}
test('completed drawings and contest order display both bronze medalists', () => {
  const { DrawingScreen } = require('../src/components/DrawingScreen.tsx');
  const { ContestOrder } = require('../src/components/ContestOrder.tsx');
  for (const count of [4, 8]) {
    const d = complete(draw(count));
    const medals = engine.getCategoryWinners(d);
    for (const child of [React.createElement(DrawingScreen, { eventId: 'event', category: d.category, onNavigate: () => {} }), React.createElement(ContestOrder, { eventId: 'event', onNavigate: () => {} })]) {
      const app = mount({ kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(count)), kurash_drawings: JSON.stringify([d]) }, child);
      const output = JSON.stringify(app.renderer.toJSON());
      assert.ok(output.includes('Perunggu 2: '));
      assert.ok(output.includes(medals.bronze2.name));
      app.unmount();
    }
  }
});
test('drawing generation assigns configured tatamis and contest order offers the next ready match', async () => {
  const { DrawingScreen } = require('../src/components/DrawingScreen.tsx');
  const { ContestOrder } = require('../src/components/ContestOrder.tsx');
  const app = mount({ kurash_events: JSON.stringify([{ ...eventFixture, tatamiCount: 2 }]), kurash_athletes: JSON.stringify(athletes(6)) }, React.createElement(React.Fragment, null, React.createElement(DrawingScreen, { eventId: 'event', category: 'Senior-Male--60', onNavigate: () => {} }), React.createElement(ContestOrder, { eventId: 'event', onNavigate: () => {} })));
  act(() => textButton(app, 'Generate Drawing').props.onClick());
  assert.deepEqual([...new Set(app.context.getAllMatches('event').map(m => m.tatami))].sort(), [1, 2]);
  assert.ok(textButton(app, 'Mulai laga berikutnya · Tatami 1'));
  await act(async () => textButton(app, 'Mulai laga berikutnya · Tatami 1').props.onClick());
  assert.equal(app.context.liveMatches.length, 1);
  assert.equal(app.context.liveMatches[0].tatami, 1);
  await act(async () => textButton(app, 'Mulai laga berikutnya · Tatami 2').props.onClick());
  assert.equal(app.context.liveMatches.length, 2);
  assert.equal(new Set(app.context.liveMatches.flatMap(m => [m.blue.id, m.green.id])).size, 4);
  app.unmount();
});
test('round-robin drawing prints recorded match scores in its result grid', () => {
  const { DrawingScreen } = require('../src/components/DrawingScreen.tsx'); const d = complete(draw(4));
  const app = mount({ kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(4)), kurash_drawings: JSON.stringify([d]) }, React.createElement(DrawingScreen, { eventId: 'event', category: d.category, onNavigate: () => {} }));
  const scores = app.renderer.root.findAllByType('td').filter(cell => ['5–0', '0–5'].includes(cell.children.join('')));
  assert.equal(scores.length, 6);
  app.unmount();
});
test('the context prevents a shared athlete starting another category on a different tatami', () => {
  const first = draw(2); const second = { ...draw(2), category: 'Other' };
  second.matches = second.matches.map(m => ({ ...m, category: 'Other', tatami: 2 }));
  const app = mount({ kurash_drawings: JSON.stringify([first, second]) });
  act(() => app.context.startMatch(first.matches[0].id));
  assert.throws(() => act(() => app.context.startMatch(app.context.getDrawing('event', 'Other').matches[0].id)), /Atlet/);
  app.unmount();
});
test('reset drawing removes completed results but preserves registered athletes and other events', () => {
  const { DrawingScreen } = require('../src/components/DrawingScreen.tsx');
  const d = complete(draw(2)); const other = draw(2, 'other-event');
  const app = mount({ kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(2)), kurash_drawings: JSON.stringify([d, other]) }, React.createElement(DrawingScreen, { eventId: 'event', category: d.category, onNavigate: () => {} }));
  global.confirm = () => true; global.window.confirm = global.confirm;
  act(() => textButton(app, 'Reset Drawing').props.onClick());
  assert.equal(app.context.getDrawing('event', d.category), undefined);
  assert.equal(app.context.athletes.length, 2);
  assert.equal(app.context.getDrawing('other-event', d.category).matches.length, 1);
  assert.ok(textButton(app, 'Generate Drawing'));
  app.unmount();
});
test('regenerate completed drawing clears results after confirmation and cancelling keeps them', () => {
  const { DrawingScreen } = require('../src/components/DrawingScreen.tsx');
  const d = complete(draw(2));
  const app = mount({ kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(2)), kurash_drawings: JSON.stringify([d]) }, React.createElement(DrawingScreen, { eventId: 'event', category: d.category, onNavigate: () => {} }));
  global.confirm = () => false; global.window.confirm = global.confirm;
  act(() => textButton(app, 'Regenerate').props.onClick());
  assert.equal(app.context.getDrawing('event', d.category).matches[0].status, 'finished');
  global.confirm = () => true; global.window.confirm = global.confirm;
  act(() => textButton(app, 'Regenerate').props.onClick());
  assert.equal(app.context.getDrawing('event', d.category).matches[0].status, 'pending');
  assert.equal(app.context.getDrawing('event', d.category).matches[0].winner, undefined);
  assert.equal(app.context.athletes.length, 2);
  app.unmount();
});
test('deleting a weight class removes its athletes and drawing and leaves other classes and events intact', () => {
  const d = draw(2); const other = draw(2, 'other-event');
  const roster = [...athletes(2), { ...athletes(1)[0], id: 'other-class', weightClass: '-66', categoryKey: 'Senior-Male--66' }, { ...athletes(1)[0], id: 'other-event-athlete', eventId: 'other-event' }];
  const app = mount({ kurash_events: JSON.stringify([{ ...eventFixture, weightClasses: { 'Senior-Male': ['-60', '-66'] } }, { ...eventFixture, id: 'other-event' }]), kurash_athletes: JSON.stringify(roster), kurash_drawings: JSON.stringify([d, other]) });
  act(() => app.context.deleteWeightClass('event', 'Senior-Male', '-60'));
  assert.deepEqual(app.context.getEvent('event').weightClasses['Senior-Male'], ['-66']);
  assert.deepEqual(app.context.athletes.map(a => a.id), ['other-class', 'other-event-athlete']);
  assert.equal(app.context.getDrawing('event', d.category), undefined);
  assert.equal(app.context.getDrawing('other-event', d.category).matches.length, 1);
  assert.deepEqual(JSON.parse(app.data.get('kurash_events'))[0].weightClasses['Senior-Male'], ['-66']);
  app.unmount();
});
test('weight class page can delete the last class without a save-effect loop', () => {
  const { SetWeightClasses } = require('../src/components/SetWeightClasses.tsx');
  const app = mount({ kurash_events: JSON.stringify([eventFixture]) }, React.createElement(SetWeightClasses, { eventId: 'event', onNavigate: () => {} }));
  global.window.confirm = () => true;
  const remove = app.renderer.root.findAllByType('button').find(b => b.props['aria-label'] === 'Hapus kelas -60');
  act(() => remove.props.onClick());
  assert.deepEqual(app.context.getEvent('event').weightClasses['Senior-Male'], []);
  assert.ok(JSON.stringify(app.renderer.toJSON()).includes('No weight classes added yet'));
  app.unmount();
});
test('class deletion rolls back all records if one storage write fails', () => {
  const seed = { kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(2)), kurash_drawings: JSON.stringify([draw(2)]) };
  const app = mount(seed); const originalSet = global.localStorage.setItem; let failed = false;
  global.localStorage.setItem = (key, value) => { if (key === 'kurash_drawings' && !failed) { failed = true; throw new Error('Quota exceeded'); } originalSet(key, value); };
  assert.throws(() => act(() => app.context.deleteWeightClass('event', 'Senior-Male', '-60')));
  for (const [key, value] of Object.entries(seed)) assert.equal(app.data.get(key), value);
  assert.equal(app.context.athletes.length, 2);
  assert.deepEqual(app.context.getEvent('event').weightClasses['Senior-Male'], ['-60']);
  app.unmount();
});
test('opening after an interrupted deletion restores its previous records', () => {
  const before = { kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(2)), kurash_drawings: JSON.stringify([draw(2)]) };
  const app = mount({ kurash_events: '[]', kurash_athletes: '[]', kurash_drawings: before.kurash_drawings, kurash_pending_change: JSON.stringify(before) });
  assert.equal(app.context.getEvent('event').name, 'UI Test');
  assert.equal(app.context.athletes.length, 2);
  assert.equal(app.data.has('kurash_pending_change'), false);
  app.unmount();
});
test('regenerate invalidates the old local scoreboard cache', () => {
  const { DrawingScreen } = require('../src/components/DrawingScreen.tsx'); const d = complete(draw(2));
  const app = mount({ kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(2)), kurash_drawings: JSON.stringify([d]), kurash_live_match: JSON.stringify(d.matches[0]) }, React.createElement(DrawingScreen, { eventId: 'event', category: d.category, onNavigate: () => {} }));
  global.window.confirm = () => true;
  act(() => textButton(app, 'Regenerate').props.onClick());
  assert.equal(app.data.has('kurash_live_match'), false);
  app.unmount();
});
test('category cards expose class management and deleting a class respects cancellation', () => {
  const { CategoryView } = require('../src/components/CategoryView.tsx'); let target;
  const app = mount({ kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(2)), kurash_drawings: JSON.stringify([draw(2)]) }, React.createElement(CategoryView, { eventId: 'event', onNavigate: screen => { target = screen; } }));
  act(() => textButton(app, 'Atur Kelas Berat').props.onClick());
  assert.equal(target, 'set-weight-classes');
  global.window.confirm = () => false;
  act(() => textButton(app, 'Hapus kelas').props.onClick());
  assert.equal(app.context.athletes.length, 2);
  global.window.confirm = () => true;
  act(() => textButton(app, 'Hapus kelas').props.onClick());
  assert.equal(app.context.athletes.length, 0);
  assert.equal(app.context.drawings.length, 0);
  assert.deepEqual(app.context.getEvent('event').weightClasses['Senior-Male'], []);
  app.unmount();
});
test('a pending recovery journal is preserved when subsequent writes are attempted', () => {
  const app = mount({ kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(2)), kurash_drawings: JSON.stringify([draw(2)]) });
  const originalSet = global.localStorage.setItem; let blocked = false;
  global.localStorage.setItem = (key, value) => { if (blocked || key === 'kurash_drawings') { blocked = true; throw new Error('Storage blocked'); } originalSet(key, value); };
  assert.throws(() => act(() => app.context.deleteWeightClass('event', 'Senior-Male', '-60')));
  const journal = app.data.get('kurash_pending_change'); assert.ok(journal);
  global.localStorage.setItem = originalSet;
  assert.throws(() => act(() => app.context.deleteWeightClass('event', 'Senior-Male', '-60')));
  assert.throws(() => act(() => app.context.addAthlete({ ...athletes(1)[0], id: 'new' })));
  assert.equal(app.data.get('kurash_pending_change'), journal);
  app.unmount();
});
test('regeneration has distinct match identities that remain stable after saving and migration', () => {
  const old = draw(8); const fresh = draw(8);
  assert.ok(fresh.matches.every(m => !old.matches.some(previous => previous.id === m.id)));
  const restored = engine.normalizeDrawing(JSON.parse(JSON.stringify(fresh)));
  assert.deepEqual(restored.matches.map(m => m.id), fresh.matches.map(m => m.id));
  assert.deepEqual(restored.matches.map(m => m.sourceMatchIds), fresh.matches.map(m => m.sourceMatchIds));
});
test('offline regeneration followed by reconnect rejects scores from the previous drawing', async () => {
  const { DrawingScreen } = require('../src/components/DrawingScreen.tsx');
  const { ContestOrder } = require('../src/components/ContestOrder.tsx');
  const old = complete(draw(2));
  scoreboardSnapshot = { matchId: old.matches[0].id, blue: { score: 99 }, green: { score: 98 } };
  const app = mount({ kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(2)), kurash_drawings: JSON.stringify([old]) }, React.createElement(React.Fragment, null, React.createElement(DrawingScreen, { eventId: 'event', category: old.category, onNavigate: () => {} }), React.createElement(ContestOrder, { eventId: 'event', onNavigate: () => {} })));
  global.window.confirm = () => true;
  act(() => textButton(app, 'Regenerate').props.onClick());
  await act(async () => textButton(app, 'Mulai pertandingan').props.onClick());
  act(() => scoreboardConnection({ val: () => true }));
  await act(async () => textButton(app, 'Ambil skor scoreboard').props.onClick());
  assert.deepEqual(app.context.getAllMatches('event')[0].scores, { blue: 0, green: 0 });
  assert.ok(JSON.stringify(app.renderer.toJSON()).includes('Scoreboard sedang menampilkan pertandingan lain.'));
  app.unmount(); scoreboardSnapshot = null;
});
test('deleting an event removes all its categories, athletes, results, and cache without touching another event', () => {
  const target = complete(draw(2)); const other = draw(2, 'other-event');
  const app = mount({ kurash_events: JSON.stringify([eventFixture, { ...eventFixture, id: 'other-event' }]), kurash_athletes: JSON.stringify([...athletes(2), { ...athletes(1)[0], id: 'other-athlete', eventId: 'other-event' }]), kurash_drawings: JSON.stringify([target, other]), kurash_live_match: JSON.stringify(target.matches[0]) });
  act(() => app.context.deleteEvent('event'));
  assert.deepEqual(app.context.events.map(e => e.id), ['other-event']);
  assert.deepEqual(app.context.athletes.map(a => a.id), ['other-athlete']);
  assert.equal(app.context.drawings.length, 1);
  assert.equal(app.context.drawings[0].eventId, 'other-event');
  assert.equal(app.data.has('kurash_live_match'), false);
  assert.deepEqual(JSON.parse(app.data.get('kurash_events')).map(e => e.id), ['other-event']);
  app.unmount();
});
test('home event deletion can be cancelled and deletion does not open the removed event', async () => {
  const { Home } = require('../src/components/Home.tsx'); let navigated = false; let message;
  const app = mount({ kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(2)), kurash_drawings: JSON.stringify([draw(2)]) }, React.createElement(Home, { onNavigate: () => { navigated = true; } }));
  global.window.confirm = text => { message = text; return false; };
  await act(async () => { await textButton(app, 'Hapus event').props.onClick(); });
  assert.equal(app.context.events.length, 1);
  assert.ok(message.includes('2 atlet') && message.includes('1 pertandingan'));
  global.window.confirm = () => true;
  await act(async () => { await textButton(app, 'Hapus event').props.onClick(); });
  assert.equal(app.context.events.length, 0);
  assert.equal(navigated, false);
  assert.equal(textButton(app, 'Hapus event'), undefined);
  app.unmount();
});
test('event deletion restores all data and stays visible if saving fails', async () => {
  const { Home } = require('../src/components/Home.tsx');
  const seed = { kurash_events: JSON.stringify([eventFixture]), kurash_athletes: JSON.stringify(athletes(2)), kurash_drawings: JSON.stringify([draw(2)]) };
  const app = mount(seed, React.createElement(Home, { onNavigate: () => {} }));
  const originalSet = global.localStorage.setItem; let failed = false;
  global.localStorage.setItem = (key, value) => { if (key === 'kurash_drawings' && !failed) { failed = true; throw new Error('Quota exceeded'); } originalSet(key, value); };
  global.window.confirm = () => true;
  await act(async () => { await textButton(app, 'Hapus event').props.onClick(); });
  for (const [key, value] of Object.entries(seed)) assert.equal(app.data.get(key), value);
  assert.equal(app.context.events.length, 1);
  assert.ok(textButton(app, 'Hapus event'));
  assert.ok(JSON.stringify(app.renderer.toJSON()).includes('Event gagal dihapus'));
  app.unmount();
});

test('contest order shows five upcoming matches, prioritizes active matches, and refills after results', () => {
 const { ContestOrder } = require('../src/components/ContestOrder.tsx');
 const d = draw(16);
 const app = mount({ kurash_drawings: JSON.stringify([d]), kurash_events: JSON.stringify([eventFixture]) }, React.createElement(ContestOrder, { eventId: 'event', onNavigate: () => {} }));
 try {
  const visible = () => app.renderer.root.findAllByType('article').filter(article => article.parent.props.className === 'space-y-4 print:hidden').map(article => Number(article.findByType('h2').children.filter(c => typeof c === 'string').join('').match(/#(\d+)$/)[1]));
  assert.deepEqual(visible(), [1,2,3,4,5]);
  assert.equal(app.renderer.root.findAllByType('article').filter(article => article.parent.props.className === 'hidden print:block space-y-4').length, 15, 'printed schedule retains every match');
  const seventh = d.matches.find(m => m.matchNumber === 7);
  act(() => app.context.startMatch(seventh.id));
  assert.equal(visible()[0], 7, 'an active match beyond the first five must stay visible');
  assert.equal(visible().length, 5);
  act(() => app.context.finishMatch(seventh.id, 'blue'));
  assert.deepEqual(visible(), [1,2,3,4,5]);
  const first = d.matches.find(m => m.matchNumber === 1);
  act(() => { app.context.startMatch(first.id); app.context.finishMatch(first.id, 'blue'); });
  assert.deepEqual(visible(), [2,3,4,5,6]);
  assert.equal(app.context.getAllMatches('event').length, 15, 'display limit must preserve the full tournament queue');
  act(() => app.renderer.root.findByProps({ 'aria-label': 'Filter status pertandingan' }).props.onChange({target:{value:'finished'}}));
  assert.deepEqual(visible().sort((a,b)=>a-b), [1,7], 'finished results remain accessible');
 } finally { app.unmount(); }
});
