const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { randomInt, createHash } = require('node:crypto');
const { WebSocketServer, WebSocket } = require('ws');
const QRCode = require('qrcode');
const rules = require('./src/rules');

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.json': 'application/json', '.png': 'image/png',
};
const files = /^\/(?:index\.html|manifest\.json|icon\.svg|sw\.js|styles\.css|game-core\.js|script\.js|src\/[a-z-]+\.js|assets\/(?:icon-(?:192|512)\.png|[a-z-]+\.svg|fonts\/[a-z-]+\.woff2))$/;
const makeCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');
const send = (ws, data) => {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
};

function createServer({ directory = process.env.DATA_DIR || path.join(__dirname, '.neotac'), graceMs = 90000 } = {}) {
  const file = path.join(directory, 'ratings.json');
  fs.mkdirSync(directory, { recursive: true });
  const ratings = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const rooms = new Map();
  const membership = new Map();
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  const leaderboard = () => Object.values(ratings).sort((a, b) => b.rating - a.rating || b.wins - a.wins).slice(0, 10);

  const server = http.createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
    const url = req.url.split('?')[0];
    if (url === '/api/leaders') return res.writeHead(200, { 'Content-Type': types['.json'] }).end(JSON.stringify(leaderboard()));
    const name = url === '/' ? '/index.html' : url;
    if (!files.test(name)) return res.writeHead(404).end();
    fs.readFile(path.join(__dirname, name), (err, body) => {
      if (err) return res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': types[path.extname(name)] }).end(body);
    });
  });
  server.on('upgrade', (req, stream, head) => {
    const origin = req.headers.origin;
    if (req.url !== '/ws' || (origin && !['https://' + req.headers.host, 'http://' + req.headers.host].includes(origin))) {
      return stream.destroy();
    }
    sockets.handleUpgrade(req, stream, head, ws => sockets.emit('connection', ws));
  });

  function score(room) {
    const { winner } = room.game;
    const [x, o] = [room.X, room.O].map(p => ({
      name: p.name, avatar: p.avatar, rating: ratings[p.id]?.rating ?? 1000,
      wins: (ratings[p.id]?.wins ?? 0) + Number(winner === p.side),
      games: (ratings[p.id]?.games ?? 0) + 1,
    }));
    const actual = winner === 'draw' ? 0.5 : Number(winner === 'X');
    const delta = Math.round(32 * (actual - 1 / (1 + 10 ** ((o.rating - x.rating) / 400))));
    x.rating += delta;
    o.rating -= delta;
    ratings[room.X.id] = x;
    ratings[room.O.id] = o;
    try {
      fs.writeFileSync(file + '.tmp', JSON.stringify(ratings), { mode: 0o600 });
      fs.renameSync(file + '.tmp', file);
    } catch (error) {
      console.error('Rating persistence failed', error.message);
    }
    room.scores[winner]++;
  }

  function publish(room) {
    const players = {};
    for (const p of [room.X, room.O]) {
      if (!p) continue;
      players[p.side] = {
        name: p.name, avatar: p.avatar, connected: !!p.ws,
        rating: ratings[p.id]?.rating ?? 1000, again: p.again,
      };
    }
    for (const p of [room.X, room.O]) {
      if (p) send(p.ws, {
        type: 'state', side: p.side, code: room.code, players, game: room.game, first: room.first,
        round: room.round, moves: room.moves, scores: room.scores, ended: room.ended,
      });
    }
  }

  function leave(room, player) {
    if (room.ended) return;
    if (room.O && !room.game.winner && room.moves.length) {
      room.game = rules.finish(room.game, rules.other(player.side), 'left');
      score(room);
    }
    room.ended = true;
    rooms.delete(room.code);
    for (const p of [room.X, room.O]) {
      if (!p) continue;
      clearTimeout(p.timer);
      membership.delete(p.id);
      if (p.ws) p.ws.room = null;
    }
    publish(room);
  }

  function seat(ws, msg) {
    if (typeof msg.key !== 'string' || !/^[a-f0-9]{64}$/.test(msg.key) || typeof msg.name !== 'string') return 'invalid';
    const id = createHash('sha256').update(msg.key).digest('hex');
    let room = rooms.get(msg.code);
    if (msg.type === 'resume') {
      if (!room || membership.get(id) !== room) return 'missing';
    } else {
      if (membership.has(id)) return 'busy';
      if (msg.type === 'create') {
        let code;
        do { code = makeCode(); } while (rooms.has(code));
        room = {
          code, game: rules.start(), first: 'X', round: 1, moves: [],
          scores: { X: 0, O: 0, draw: 0 }, ended: false,
        };
        rooms.set(code, room);
      } else if (!room) return 'missing';
      else if (room.O) return 'full';
      const side = room.X ? 'O' : 'X';
      const avatar = ['nova', 'kitty', 'pilot', 'royal'].includes(msg.avatar) ? msg.avatar : 'nova';
      room[side] = { side, id, avatar, name: msg.name.trim().slice(0, 20) || side, again: false };
      membership.set(id, room);
    }
    const p = room.X.id === id ? room.X : room.O;
    clearTimeout(p.timer);
    if (p.ws) { p.ws.room = null; p.ws.close(4001, 'Reconnected'); }
    ws.room = room;
    ws.player = p;
    p.ws = ws;
    publish(room);
    if (typeof msg.origin === 'string' && /^https?:\/\/[a-z0-9.[\]:-]{1,253}$/i.test(msg.origin)) {
      const invite = msg.origin + '/?room=' + room.code;
      QRCode.toDataURL(invite, { margin: 2, width: 240 }).then(url => send(ws, { type: 'qr', url })).catch(() => {});
    }
  }

  function handle(ws, msg) {
    const { room, player } = ws;
    if (!room) {
      if (['create', 'join', 'resume'].includes(msg.type)) return seat(ws, msg);
      return 'invalid';
    }
    if (msg.type === 'leave') return leave(room, player);
    if (!room.X.ws || !room.O?.ws) return 'waiting';
    if (msg.type === 'reaction' && ['🔥', '🤖', '😮', 'GG'].includes(msg.value)) {
      send(room[rules.other(player.side)].ws, { type: 'reaction', value: msg.value });
      return;
    }
    if (msg.round !== room.round) return 'invalid';
    if (msg.type === 'again' && room.game.winner) {
      player.again = true;
      if (room.X.again && room.O.again) {
        room.first = rules.other(room.first);
        room.game = rules.start('classic', { first: room.first });
        room.round++;
        room.moves = [];
        room.X.again = room.O.again = false;
      }
    } else if (msg.type === 'move' && player.side === room.game.turn && msg.ply === room.game.ply) {
      const next = rules.play(room.game, { i: msg.i });
      if (!next) return 'invalid';
      room.game = next;
      room.moves.push({ i: msg.i, player: player.side });
      if (next.winner) score(room);
    } else return 'invalid';
    publish(room);
  }

  sockets.on('connection', ws => {
    let count = 0;
    let tick = Date.now();
    ws.alive = true;
    ws.on('error', () => ws.terminate());
    ws.on('pong', () => { ws.alive = true; });
    ws.on('message', data => {
      if (Date.now() - tick >= 1000) { count = 0; tick = Date.now(); }
      if (++count > 20) return ws.close(1008);
      let msg;
      try { msg = JSON.parse(data); } catch { return ws.close(1007); }
      if (!msg || typeof msg !== 'object') return ws.close(1007);
      const error = handle(ws, msg);
      if (error) send(ws, { type: 'error', error });
    });
    ws.on('close', () => {
      const { room, player } = ws;
      if (!room || player.ws !== ws) return;
      player.ws = null;
      publish(room);
      player.timer = setTimeout(() => leave(room, player), graceMs);
      player.timer.unref();
    });
  });
  const heartbeat = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!ws.alive) ws.terminate();
      else { ws.alive = false; ws.ping(); }
    }
  }, 25000);
  heartbeat.unref();
  server.on('close', () => clearInterval(heartbeat));
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, process.env.HOST || '0.0.0.0', () => console.log('NeoTac listening on port', port));
}
module.exports = { createServer };
