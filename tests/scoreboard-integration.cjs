const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { transformSync } = require('esbuild');
for (const ext of ['.ts', '.tsx']) require.extensions[ext] = (m, file) => m._compile(transformSync(fs.readFileSync(file, 'utf8'), { loader: ext === '.tsx' ? 'tsx' : 'ts', jsx: 'automatic', format: 'cjs' }).code, file);
const React = require('react');
const jsx = require('react/jsx-runtime');
const { act, create } = require('react-test-renderer');
const scoreboardRoot = path.resolve(__dirname, '../../../kurash-master-main/kurash-master-main');
test('two apps sync winners, advance brackets, prepare next match, retry and reject reset results', async () => {
  assert.ok(fs.existsSync(scoreboardRoot + '/src/hooks/useScoreboardSync.ts'), 'web scoreboard source must be available beside management');
  const originalLoad = Module._load, originalResolve = Module._resolveFilename;
  const listeners = new Map(), remote = new Map([['.info/connected', true]]);
  let failAck = false, failSave = false, ackWrites = 0;
  const clone = v => v == null ? null : structuredClone(v);
  const emit = key => { for (const cb of listeners.get(key) || []) cb({ val: () => clone(remote.get(key)) }); };
  const firebase = {
    ref: (_, key) => key,
    onValue: (key, cb) => { const set = listeners.get(key) ?? new Set(); set.add(cb); listeners.set(key, set); cb({ val: () => clone(remote.get(key)) }); return () => set.delete(cb); },
    get: async key => ({ val: () => clone(remote.get(key)) }),
    set: async (key, value) => { if (key.startsWith('matchAcknowledgements/')) { if (failAck) throw Error('ack failed'); ackWrites++; } remote.set(key, clone(value)); emit(key); },
    runTransaction: async (key, update) => { const next = update(clone(remote.get(key))); if (next === undefined) return { committed: false, snapshot: { val: () => clone(remote.get(key)) } }; remote.set(key, clone(next)); emit(key); return { committed: true, snapshot: { val: () => clone(next) } }; },
  };
  Module._resolveFilename = function(id, ...args) { return originalResolve.call(this, id.startsWith('@/') ? path.resolve(scoreboardRoot, 'src', id.slice(2)) : id, ...args); };
  Module._load = function(id) {
    if (id === 'react') return React; if (id === 'react/jsx-runtime') return jsx;
    if (id === 'firebase/database') return firebase;
    if (id === '../firebase' || id === '@/firebase') return { db: {} };
    return originalLoad.apply(this, arguments);
  };
  let TournamentProvider, useTournament, ScoreboardSyncProvider, useManagementSync, useKurashMatch, useScoreboardSync, engine;
  try {
    ({ TournamentProvider, useTournament } = require('../src/context/TournamentContext.tsx'));
    ({ ScoreboardSyncProvider, useScoreboardSync: useManagementSync } = require('../src/context/ScoreboardSyncContext.tsx'));
    ({ useKurashMatch } = require(scoreboardRoot + '/src/hooks/useKurashMatch.ts'));
    ({ useScoreboardSync } = require(scoreboardRoot + '/src/hooks/useScoreboardSync.ts'));
    engine = require('../src/lib/tournament.ts');
  } finally { Module._load = originalLoad; Module._resolveFilename = originalResolve; }
  const athletes = Array.from({ length: 8 }, (_, i) => ({ id: 'a' + i, eventId: 'e', name: 'Test Athlete ' + i, club: 'Club ' + i, country: 'ID', province: '', gender: 'Male', ageCategory: 'Senior', weightClass: '-60', categoryKey: 'Senior-Male--60' }));
  const drawing = engine.generateDrawing('e', 'Senior-Male--60', athletes, true, true);
  const local = new Map([['kurash_drawings', JSON.stringify([drawing])]]);
  global.localStorage = { getItem: k => local.get(k) ?? null, setItem: (k,v) => { if (k === 'kurash_drawings' && failSave) throw Error('quota'); local.set(k,v); }, removeItem: k => local.delete(k) };
  global.window = { Event, dispatchEvent: () => {} };
  let context, management, scoreboard, sync, renderer;
  function Organizer() { context = useTournament(); management = useManagementSync(); return null; }
  function Board() { scoreboard = useKurashMatch(); sync = useScoreboardSync(scoreboard.state, scoreboard.loadSession, scoreboard.resetMatch); return null; }
  await act(async () => { renderer = create(React.createElement(React.Fragment, null, React.createElement(TournamentProvider, null, React.createElement(ScoreboardSyncProvider, null, React.createElement(Organizer))), React.createElement(Board))); });
  try {
    const first = context.getAllMatches('e')[0];
    await act(async () => { await management.prepare(first.id); });
    const firstSession = remote.get('liveMatch');
    assert.equal(scoreboard.state.sessionId, firstSession.sessionId);
    assert.equal(context.getMatch(first.id).status, 'pending');
    await act(async () => { scoreboard.toggleTimer(); });
    assert.equal(context.getMatch(first.id).status, 'live');
    failAck = true;
    failSave = true;
    await act(async () => { scoreboard.addScore('blue', 'khalol'); });
    assert.equal(remote.has('matchResults/' + firstSession.sessionId), false, 'unconfirmed result must not update bracket');
    await act(async () => { scoreboard.correctResult(); });
    assert.equal(scoreboard.state.winner, null);
    assert.equal(scoreboard.state.blue.khalol, 0);
    await act(async () => { scoreboard.addScore('blue', 'khalol'); });
    await act(async () => { scoreboard.confirmResult(); });
    assert.equal(context.getMatch(first.id).winner, undefined);
    assert.equal(remote.get('liveMatch').matchId, first.id);
    failSave = false;
    await act(async () => { await management.retry(); });
    assert.equal(context.getMatch(first.id).winner, 'blue');
    assert.equal(remote.get('liveMatch').matchId, first.id, 'ack failure must not prepare next');
    assert.ok(context.getAllMatches('e').some(m => m.sourceMatchIds?.includes(first.id) && [m.blue?.id,m.green?.id].includes(first.blue.id)));
    failAck = false;
    await act(async () => { await management.retry(); });
    assert.notEqual(remote.get('liveMatch').matchId, first.id);
    const next = remote.get('liveMatch');
    assert.equal(scoreboard.state.sessionId, next.sessionId);
    assert.equal(scoreboard.state.winner, null); assert.equal(scoreboard.state.isRunning, false);
    assert.equal(scoreboard.state.timeRemaining, 240); assert.equal(scoreboard.state.blue.khalol, 0);
    assert.equal(ackWrites, 1);
    await act(async () => { emit('matchResults/' + firstSession.sessionId); await management.retry(); });
    assert.equal(remote.get('liveMatch').sessionId, next.sessionId);
    const oldResult = remote.get('matchResults/' + firstSession.sessionId);
    await act(async () => { context.resetMatch(next.matchId); await management.retry(); });
    assert.equal(remote.get('liveMatch'), null);
    assert.throws(() => context.applyScoreboardResult({ ...oldResult, matchId: next.matchId, sessionId: next.sessionId }));
    assert.equal(sync.session, null);
    await act(async () => { await management.retry(); });
    assert.ok(remote.get('liveMatch'), 'pending reset match should receive a fresh session');
    let completed = 1;
    while (remote.get('liveMatch') && completed < 10) {
      const active = remote.get('liveMatch');
      if (completed === 1) {
        await act(async () => { remote.set('.info/connected', false); emit('.info/connected'); });
        await act(async () => { scoreboard.addScore('blue', 'khalol'); });
        await act(async () => { scoreboard.confirmResult(); });
        assert.equal(remote.has('matchResults/' + active.sessionId), false, 'offline result must stay in local outbox');
        await act(async () => { remote.set('.info/connected', true); emit('.info/connected'); });
        await act(async () => { await sync.retry(); await management.retry(); });
      } else {
        await act(async () => { scoreboard.addScore('blue', 'khalol'); });
        await act(async () => { scoreboard.confirmResult(); });
      }
      assert.equal(context.getMatch(active.matchId).status, 'finished');
      assert.notEqual(remote.get('liveMatch')?.sessionId, active.sessionId, 'result must advance or finish queue');
      completed++;
    }
    assert.equal(completed, 7, '8-athlete elimination has 7 played matches');
    assert.equal(remote.get('liveMatch'), null);
    assert.ok(context.calculateTournamentWinners('e')[0].gold);
    assert.equal(sync.session, null);
  } finally { act(() => renderer.unmount()); }
  const protectedSession = { protocolVersion: 1, eventId: 'e', matchId: 'protected', sessionId: 'protected', ownerId: local.get('kurash_management_id'), tatami: 1, category: 'Senior', round: 'Final', matchNumber: 1, matchDuration: 240, status: 'ready', updatedAt: 1, blue: { id: 'b', name: 'B', club: '', country: 'ID', score: 0 }, green: { id: 'g', name: 'G', club: '', country: 'ID', score: 0 } };
  local.set('kurash_drawings', '{broken'); remote.set('liveMatch', protectedSession);
  await act(async () => { renderer = create(React.createElement(TournamentProvider, null, React.createElement(ScoreboardSyncProvider, null, React.createElement(Organizer)))); });
  try {
    await act(async () => { await management.retry(); });
    assert.deepEqual(remote.get('liveMatch'), protectedSession, 'unreadable local data must never invalidate remote session');
  } finally { act(() => renderer.unmount()); }
  assert.ok([...listeners.values()].every(set => set.size === 0), 'listeners must be cleaned up');
});
