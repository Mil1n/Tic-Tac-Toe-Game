const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../game-core');

test('findWin detects winning row', () => {
  assert.deepEqual(core.findWin(['X', 'X', 'X', '', '', '', '', '', '']), { winner: 'X', line: [0, 1, 2] });
});

test('availableMoves excludes occupied and blocked cells', () => {
  assert.deepEqual(core.availableMoves(['X', '', '', '', '', '', '', '', ''], new Set([1, 4])), [2, 3, 5, 6, 7, 8]);
});

test('findTacticalMove returns immediate win', () => {
  const board = ['O', 'O', '', 'X', '', '', '', 'X', ''];
  assert.equal(core.findTacticalMove(board, 'O'), 2);
});

test('chooseStrategicMove prefers center then corners', () => {
  assert.equal(core.chooseStrategicMove(['', '', '', '', '', '', '', '', '']), 4);
  assert.equal(core.chooseStrategicMove(['', '', '', '', 'X', '', '', '', '']), 0);
});

test('minimax blocks a forced human win', () => {
  const board = ['X', 'X', '', '', 'O', '', '', '', ''];
  assert.equal(core.minimax([...board], 'O').index, 2);
});

test('adaptiveDifficulty adjusts to score delta', () => {
  assert.equal(core.adaptiveDifficulty(2, 0), 'master');
  assert.equal(core.adaptiveDifficulty(0, 2), 'rookie');
  assert.equal(core.adaptiveDifficulty(1, 1), 'balanced');
});

test('chooseAiMove uses tactical win before fallback', () => {
  const move = core.chooseAiMove({ board: ['O', 'O', '', 'X', '', '', '', 'X', ''], difficulty: 'balanced' });
  assert.equal(move, 2);
});
