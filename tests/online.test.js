const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { WebSocket } = require('ws');
const { createServer } = require('../server');

async function launch(t, graceMs = 10000) {
  const directory = mkdtempSync(join(tmpdir(), 'neo-test-'));
  const server = createServer({ directory, graceMs });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  const clients = [];
  t.after(() => {
    clients.forEach(socket => socket.terminate());
    server.close();
    rmSync(directory, { recursive: true, force: true });
  });

  async function connect(token, name) {
    const ws = new WebSocket(url.replace('http:', 'ws:') + '/ws', { origin: url });
    clients.push(ws);
    const messages = [];
    let notify;
    ws.on('message', raw => { messages.push(JSON.parse(raw)); notify?.(); });
    await once(ws, 'open');
    return {
      send(type, data) {
        ws.send(JSON.stringify({ type, name, key: token.repeat(64), ...data }));
      },
      disconnect: () => ws.terminate(),
      async next(type = 'state') {
        while (!messages.length) {
          await new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('Missing ' + type + ' for ' + name)), 2000);
            notify = () => { clearTimeout(timer); resolve(); };
          });
        }
        const msg = messages.shift();
        assert.equal(msg.type, type);
        return msg;
      },
    };
  }
  return { connect, url, directory };
}

test('online server exposes only game assets and public ranking data', async t => {
  const { url } = await launch(t);
  const html = await fetch(url + '/?room=ABC234').then(res => res.text());
  assert.match(html, /NeoTac/);
  for (const resource of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    assert.equal((await fetch(url + '/' + resource[1])).status, 200);
  }
  for (const name of ['.git/config', '.neotac/ratings.json', 'server.js', 'node_modules/ws/index.js']) {
    assert.equal((await fetch(url + '/' + name)).status, 404);
  }
  assert.deepEqual(await fetch(url + '/api/leaders').then(res => res.json()), []);
});

test('rooms validate seats and moves, reconnect, broadcast reactions, score once and alternate starts', async t => {
  const { connect, url, directory } = await launch(t);
  const x = await connect('a', 'Ada');
  x.send('create', { origin: url });
  const { code } = await x.next();
  assert.match(code, /^[A-Z2-9]{6}$/);
  assert.match((await x.next('qr')).url, /^data:image\/png;base64,/);
  x.send('move', { i: 8, ply: 0, round: 1 });
  assert.equal((await x.next('error')).error, 'waiting');

  let o = await connect('b', 'Bob');
  o.send('join', { code });
  assert.equal((await o.next()).side, 'O');
  assert.equal((await x.next()).players.O.connected, true);
  const stranger = await connect('c', 'Eve');
  stranger.send('resume', { code });
  assert.equal((await stranger.next('error')).error, 'missing');
  stranger.send('join', { code });
  assert.equal((await stranger.next('error')).error, 'full');
  o.send('move', { i: 8, ply: 0, round: 1 });
  assert.equal((await o.next('error')).error, 'invalid');
  x.send('reaction', { value: 'GG' });
  assert.deepEqual(await o.next('reaction'), { type: 'reaction', value: 'GG' });

  const move = async (side, i, ply) => {
    side.send('move', { i, ply, round: 1 });
    const [a, b] = await Promise.all([x.next(), o.next()]);
    assert.deepEqual(a.game, b.game);
    return a.game;
  };
  await move(x, 0, 0);
  o.send('move', { i: 0, ply: 1, round: 1 });
  assert.equal((await o.next('error')).error, 'invalid');
  o.disconnect();
  assert.equal((await x.next()).players.O.connected, false);
  o = await connect('b', 'Bob');
  o.send('resume', { code });
  assert.equal((await o.next()).game.board[0], 'X');
  await x.next();
  await move(o, 3, 1);
  await move(x, 1, 2);
  await move(o, 4, 3);
  assert.equal((await move(x, 2, 4)).winner, 'X');
  o.send('move', { i: 5, ply: 5, round: 1 });
  assert.equal((await o.next('error')).error, 'invalid');
  const leaders = await fetch(url + '/api/leaders').then(res => res.json());
  assert.deepEqual(leaders.map(p => [p.name, p.rating, p.games]), [['Ada', 1016, 1], ['Bob', 984, 1]]);
  assert.ok(leaders.every(player => !player.id && !player.key));
  const stored = JSON.parse(require('node:fs').readFileSync(join(directory, 'ratings.json')));
  assert.deepEqual(Object.values(stored), leaders);
  x.send('again', { round: 1 });
  await Promise.all([x.next(), o.next()]);
  o.send('again', { round: 1 });
  const rematch = await x.next();
  assert.equal(rematch.round, 2);
  assert.equal(rematch.game.turn, 'O');
  assert.equal(rematch.scores.X, 1);
  assert.deepEqual(rematch.moves, []);
  await o.next();
  o.send('move', { round: 1, ply: 0, i: 0 });
  assert.equal((await o.next('error')).error, 'invalid');
});

test('a disconnect after a move forfeits only after the grace period', async t => {
  const { connect } = await launch(t, 75);
  const x = await connect('a', 'Ada');
  const o = await connect('b', 'Bob');
  x.send('create');
  const { code } = await x.next();
  o.send('join', { code });
  await Promise.all([x.next(), o.next()]);
  x.send('move', { i: 0, ply: 0, round: 1 });
  await Promise.all([x.next(), o.next()]);
  x.disconnect();
  assert.equal((await o.next()).ended, false);
  const state = await o.next();
  assert.equal(state.ended, true);
  assert.equal(state.game.winner, 'O');
  assert.equal(state.game.reason, 'left');
});
