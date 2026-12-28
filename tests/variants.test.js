const { test } = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../src/rules');
const coach = require('../src/coach');
const profile = require('../src/profile');

function run(mode, indices) {
  return indices.reduce((g, i) => {
    const next = rules.play(g, { i });
    assert.ok(next, 'illegal move ' + i);
    return next;
  }, rules.start(mode));
}

test('Infinity evicts only the current player’s oldest mark before checking a win', () => {
  const g = run('infinity', [0, 4, 1, 5, 7, 6]);
  const next = rules.play(g, { i: 2 });
  assert.equal(next.board[0], '');
  assert.equal(next.winner, '');
  assert.deepEqual(next.queues, { X: [1, 7, 2], O: [4, 5, 6] });
  assert.equal(g.board[0], 'X');
  assert.equal(rules.play({ ...g, ply: 59 }, { i: 2 }).winner, 'draw');
});

test('5×5 accepts offset and reverse diagonals but never wrapped rows', () => {
  assert.equal(run('big', [3, 10, 4, 12, 5, 14, 6]).winner, '');
  assert.equal(run('big', [1, 4, 7, 0, 13, 3, 19]).winner, 'X');
  assert.deepEqual(run('big', [9, 0, 13, 1, 17, 3, 21]).line, [9, 13, 17, 21]);
  assert.equal(rules.bigLines.length, 28);
});

test('Ultimate sends the next turn to the matching board and frees it for closed targets', () => {
  const g = run('ultimate', [3]);
  assert.deepEqual(rules.moves(g), [27, 28, 29, 30, 31, 32, 33, 34, 35]);
  assert.equal(rules.play(g, { i: 4 }), null);
  g.zones[1] = 'X';
  const next = rules.play(g, { i: 28 });
  assert.equal(next.target, -1);
  assert.equal(rules.canPlay(next, 9), false);
  assert.equal(rules.canPlay(next, 80), true);
});

test('a mini-board win can complete a three-board line, drawn boards cannot win', () => {
  const g = rules.start('ultimate');
  g.zones[0] = g.zones[1] = 'X';
  g.board[18] = g.board[19] = 'X';
  const won = rules.play(g, { i: 20 });
  assert.equal(won.winner, 'X');
  assert.deepEqual(won.line, [0, 1, 2]);
  g.zones[0] = g.zones[1] = g.zones[2] = '-';
  assert.equal(rules.play(g, { i: 40 }).winner, '');
});

test('independent timed clocks charge only the mover, including the last millisecond', () => {
  let g = rules.start('timed', { seconds: 30 });
  g = rules.play(g, { i: 4, elapsed: 18500 });
  assert.deepEqual(g.clocks, { X: 11500, O: 30000 });
  g = rules.play(g, { i: 0, elapsed: 29999 });
  assert.equal(g.clocks.O, 1);
  const timeout = rules.play(g, { i: 8, elapsed: 11500 });
  assert.equal(timeout.winner, 'O');
  assert.equal(timeout.reason, 'timeout');
  assert.equal(timeout.board[8], '');
  assert.equal(timeout.clocks.X, 0);
});

test('Blitz restores five seconds on every move, even for consecutive slow turns', () => {
  let g = rules.start('blitz');
  g = rules.play(g, { i: 4, elapsed: 4950 });
  g = rules.play(g, { i: 0, elapsed: 4950 });
  assert.equal(g.clocks.X, 5000);
  assert.equal(rules.play(g, { i: 1, elapsed: 4999 }).winner, '');
  assert.equal(rules.play(g, { i: 1, elapsed: 5000 }).winner, 'O');
});

test('each power is single-use, cannot stack with Double, and survives replay', () => {
  const initial = rules.start('powerups');
  const moves = [{ i: 0, power: 'double' }, { i: 1 }, { i: 0, power: 'swap' }, { i: 2, power: 'block' }];
  const first = rules.play(initial, moves[0]);
  assert.equal(first.turn, 'X');
  assert.equal(rules.play(first, { i: 2, power: 'block' }), null);
  const after = rules.position({ initial, moves }, 4);
  assert.deepEqual(after.board.slice(0, 3), ['O', 'X', '#']);
  assert.equal(rules.play(after, { i: 1, power: 'swap' }), null);
  assert.equal(rules.play(after, { i: 2 }), null);
  assert.equal(rules.play(rules.start(), { i: 0, power: 'double' }), null);
});

test('the AI uses Swap to finish a line', () => {
  const g = run('powerups', [2, 0, 4, 1, 8]);
  const action = coach.choose(g, 'master', 'attack');
  assert.equal(action.power, 'swap');
  assert.equal(rules.play(g, action).winner, 'O');
});

test('each UTC puzzle has exactly one winning move, including all eight transforms', () => {
  for (let day = 0; day < 160; day++) {
    const key = rules.dateKey(new Date(day * 86400000));
    const g = rules.start('daily', { day: key });
    assert.equal(rules.core.findWin(g.board), null);
    assert.equal(coach.analyse(g).filter(a => a.value === 10).length, 1, key);
  }
});

test('replays are immutable, find missed wins and rate only the reviewed side', () => {
  const initial = rules.start();
  const moves = [0, 3, 1, 4, 8, 5].map(i => ({ i }));
  const record = { initial, moves, player: 'X' };
  const atMistake = rules.position(record, 4);
  const result = coach.review(record);
  assert.equal(result.accuracy, 67);
  assert.equal(result.mistakes[0].step, 4);
  assert.equal(result.mistakes[0].better.i, 2);
  assert.equal(rules.play(atMistake, result.mistakes[0].better).winner, 'X');
  assert.equal(rules.position(record, 6).winner, 'O');
  assert.deepEqual(initial, rules.start());
});

test('a new match preserves XP, rating, history and the changing next-rank target', () => {
  const p = profile.fresh();
  const entry = { mode: 'classic', player: 'X', winner: 'X', duration: 12, opponent: 'ai', moves: [] };
  profile.record(p, entry);
  profile.record(p, entry);
  const before = structuredClone(p);
  profile.resetMatch(p);
  assert.deepEqual(p, { ...before, scores: { X: 0, O: 0, draw: 0 } });
  assert.equal(profile.nextRank(p.xp)[0], 12);
  assert.equal(profile.nextRank(40), undefined);
});

test('daily reward is paid once, progress resets at UTC midnight, history stays bounded', () => {
  const p = profile.fresh();
  const day = '2026-03-19';
  const entry = { mode: 'daily', day, player: 'X', winner: 'X', duration: 12, moves: [] };
  assert.equal(profile.record(p, entry, day), 5);
  assert.equal(profile.record(p, entry, day), 3); // Complete the separate two-wins quest.
  assert.equal(profile.today(p, '2026-03-20').puzzle, 0);
  for (let n = 0; n < 21; n++) profile.record(p, { ...entry, winner: 'draw' });
  assert.equal(p.history.length, 20);
});

test('Survival keeps a draw, ends on a loss and retains the record and streak reward', () => {
  const p = profile.fresh();
  const entry = { mode: 'survival', winner: 'X', player: 'X', duration: 10, moves: [] };
  for (let n = 0; n < 3; n++) profile.record(p, entry);
  assert.ok(p.achievements.includes('streak') && p.achievements.includes('survivor'));
  assert.equal(p.xp, 14);
  profile.record(p, { ...entry, winner: 'draw' });
  assert.equal(p.survival, 3);
  profile.record(p, { ...entry, winner: 'O' });
  assert.equal(p.survival, 0);
  assert.equal(p.record, 3);
});

test('Survival increases the optimal play rate but always allows mistakes', () => {
  assert.equal(coach.survivalDifficulty(0, 0.8), 'rookie');
  assert.equal(coach.survivalDifficulty(1, 0.8), 'balanced');
  assert.equal(coach.survivalDifficulty(6, 0.8), 'master');
  assert.equal(coach.survivalDifficulty(25, 0.01), 'rookie');
});

test('online wins belong to the correct seat and leave the offline match intact', () => {
  const p = profile.fresh();
  profile.record(p, { mode: 'online', winner: 'O', player: 'O', moves: [], duration: 7 });
  assert.equal(p.stats.wins, 1);
  assert.deepEqual(p.scores, { X: 0, O: 0, draw: 0 });
  assert.equal(p.rating, 1000);
});

test('practice replay returns the original state after undo including infinity queues', () => {
  const initial = run('infinity',[0,4,1,5]);
  const record={initial,moves:[{i:7},{i:6},{i:2}]};
  const trial=rules.position(record,3);
  assert.notDeepEqual(trial.board,initial.board);
  assert.deepEqual(rules.position(record,0),initial);
  const back=rules.position(record,2);
  assert.deepEqual(back,run('infinity',[0,4,1,5,7,6]));
});

test('Gomoku requires five contiguous cells and supports diagonal runs', () => {
 assert.equal(run('gomoku',[0,40,8,41,16,42,24]).winner,'');
 assert.equal(run('gomoku',[0,40,8,41,16,42,24,43,32]).winner,'X');
});
test('misere line loses and bot refuses an immediate self-defeat', () => {
 const g=run('misere',[0,3,1,5]);
 assert.equal(rules.play(g,{i:2}).winner,'O');
 assert.notEqual(coach.choose(g,'master').i,2);
});
