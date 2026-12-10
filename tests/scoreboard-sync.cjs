const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { transformSync } = require('esbuild');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (module, filename) => module._compile(transformSync(fs.readFileSync(filename, 'utf8'), { loader: ext === '.tsx' ? 'tsx' : 'ts', jsx: 'automatic', format: 'cjs' }).code, filename);
const p = fs.existsSync(__dirname + '/../src/lib/scoreboardProtocol.ts') ? require('../src/lib/scoreboardProtocol.ts') : {};
const athlete = id => ({ id, name: id, club: 'Club', country: 'ID', score: 0 });
const fixture = () => ({ protocolVersion: 1, eventId: 'event', matchId: 'match', sessionId: 'session-1', tatami: 1, category: 'Senior', round: 'Final', matchNumber: 1, matchDuration: 240, blue: athlete('b'), green: athlete('g'), status: 'ready', updatedAt: 1 });

test('manager saves result before ack and advances exactly once even after ack failure', async () => {
  const file = __dirname + '/../src/lib/scoreboardManager.ts';
  const { ScoreboardManager } = fs.existsSync(file) ? require(file) : {};
  assert.equal(typeof ScoreboardManager, 'function');
  let remote = fixture(); let ackFails = true; let saves = 0; const acknowledgements = [];
  const first = { id: 'match', category: 'Senior', round: 'Final', matchNumber: 1, status: 'pending', tatami: 1, blue: athlete('b'), green: athlete('g'), scoreboardPrepared: true, scoreboardSession: fixture() };
  const next = { ...first, id: 'next', matchNumber: 2, blue: athlete('c'), green: athlete('d'), scoreboardPrepared: false, scoreboardSession: undefined };
  let drawings = [{ eventId: 'event', category: 'Senior', validated: true, matches: [first, next] }];
  const port = {
    readSession: async () => remote,
    readResult: async id => id === 'session-1' ? result() : null,
    claim: async (session, previous) => { if (remote && remote.sessionId !== previous && remote.sessionId !== session.sessionId) throw Error('occupied'); remote = session; },
    clear: async id => { if (remote?.sessionId === id) remote = null; },
    acknowledge: async id => { assert.equal(first.status, 'finished'); if (ackFails) throw Error('ack offline'); acknowledgements.push(id); },
  };
  const tournament = {
    getDrawings: () => drawings,
    prepare: session => { next.scoreboardSession = session; next.scoreboardPrepared = true; },
    started: () => {},
    apply: r => { if (first.scoreboardResult) return 'duplicate'; saves++; first.scoreboardPrepared = false; first.status = 'finished'; first.scoreboardResult = r; return 'applied'; },
  };
  const manager = new ScoreboardManager(port, tournament, 'owner', () => {});
  await assert.rejects(manager.reconcile(), /ack offline/);
  assert.equal(remote.sessionId, 'session-1');
  ackFails = false; await manager.reconcile();
  assert.equal(remote.matchId, 'next'); assert.equal(remote.status, 'ready'); assert.equal(saves, 1);
  await manager.reconcile(); assert.equal(remote.matchId, 'next'); assert.equal(saves, 1);
  assert.deepEqual(acknowledgements, ['session-1']);
});
test('manager does not replace another active channel and removes invalidated own session', async () => {
  const { ScoreboardManager } = fs.existsSync(__dirname + '/../src/lib/scoreboardManager.ts') ? require('../src/lib/scoreboardManager.ts') : {};
  assert.equal(typeof ScoreboardManager, 'function');
  let remote = { ...fixture(), ownerId: 'owner' }; let writes = 0;
  const manager = new ScoreboardManager({
    readSession: async () => remote, readResult: async () => null,
    claim: async () => { writes++; }, clear: async id => { if (remote.sessionId === id) remote = null; }, acknowledge: async () => {},
  }, { getDrawings: () => [], prepare: () => {}, started: () => {}, apply: () => { throw Error('stale'); } }, 'owner', () => {});
  await manager.reconcile(); assert.equal(remote, null); assert.equal(writes, 0);
  remote = { ...fixture(), ownerId: 'another-owner' }; await manager.reconcile();
  assert.equal(remote.ownerId, 'another-owner'); assert.equal(writes, 0);
});
test('migration requires explicit legacy replacement and backs up before reserving', async () => {
  const { ScoreboardManager } = require('../src/lib/scoreboardManager.ts');
  let remote = { blue: { name: 'Legacy blue' }, green: { name: 'Legacy green' } };
  const legacy = structuredClone(remote); let backup;
  const match = { id: 'match', category: 'Senior', round: 'Final', matchNumber: 1, status: 'pending', tatami: 1, blue: athlete('b'), green: athlete('g') };
  const drawings = [{ eventId: 'event', category: 'Senior', validated: true, matches: [match] }];
  const manager = new ScoreboardManager({
    readSession: async () => remote, readResult: async () => null,
    claim: async (session, _previous, expectedLegacy) => { assert.deepEqual(expectedLegacy, legacy); assert.deepEqual(backup, legacy); remote = session; },
    clear: async () => {}, acknowledge: async () => {},
  }, { getDrawings: () => drawings, prepare: session => { assert.deepEqual(backup, legacy); match.scoreboardSession = session; match.scoreboardPrepared = true; }, started: () => {}, apply: () => 'applied' }, 'owner', () => {}, raw => { backup = structuredClone(raw); });
  await assert.rejects(manager.prepare('match'));
  assert.equal(match.scoreboardPrepared, undefined);
  await manager.prepare('match', true);
  assert.equal(remote.protocolVersion, 1); assert.equal(remote.matchId, 'match');
  await assert.rejects(manager.prepare('match', true), /sesi|saluran/i);
});

const result = () => ({ protocolVersion: 1, eventId: 'event', matchId: 'match', sessionId: 'session-1', blueId: 'b', greenId: 'g', winner: 'blue', scores: { blue: 1, green: 0.5 }, details: { blue: p.emptyDetails?.(), green: p.emptyDetails?.() }, winReason: 'POINTS', winDuration: 1000, endTime: '2026-10-09T00:00:01.000Z' });
test('protocol validates identities, safe session paths and half point scores', () => {
  assert.equal(typeof p.isLiveMatchSession, 'function');
  assert.equal(p.isLiveMatchSession(fixture()), true);
  for (const patch of [{ sessionId: 'bad/path' }, { matchId: '' }, { status: 'pending' }, { blue: athlete('') }, { green: athlete('b') }]) assert.equal(p.isLiveMatchSession({ ...fixture(), ...patch }), false);
  assert.equal(p.isScoreboardResult(result()), true);
  for (const scores of [{ blue: -1, green: 0 }, { blue: NaN, green: 0 }, { blue: Infinity, green: 0 }, { blue: 0.1, green: 0 }]) assert.equal(p.isScoreboardResult({ ...result(), scores }), false);
  assert.equal(p.isScoreboardResult({ ...result(), winner: athlete('b') }), false);
});
test('queue excludes byes, missing opponents, other tatamis and busy athletes', () => {
  assert.equal(typeof p.selectNextMatch, 'function');
  const ready = { id: 'ok', category: 'A', round: 'Final', matchNumber: 3, blue: athlete('b'), green: athlete('g'), status: 'pending', tatami: 1 };
  const d = { eventId: 'event', category: 'A', validated: true, matches: [ { ...ready, id: 'bye', isBye: true }, { ...ready, id: 'empty', green: null }, { ...ready, id: 'other', tatami: 2 }, ready ] };
  assert.equal(p.selectNextMatch([d], 'event', 1).id, 'ok');
  const live = { ...ready, id: 'live', status: 'live', tatami: 2 };
  assert.equal(p.selectNextMatch([{ ...d, matches: [...d.matches, live] }], 'event', 1), undefined);
  assert.equal(p.selectNextMatch([d], 'another', 1), undefined);
});
