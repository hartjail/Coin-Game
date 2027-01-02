const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(__dirname + '/public'));

const W = 800, H = 600, SPEED = 220, ROUND = 60, TICK = 1 / 30;
const players = {};
const spawn = () => ({ x: 30 + Math.random() * (W - 60), y: 30 + Math.random() * (H - 60) });
let coins = Array.from({ length: 12 }, spawn);
let time = ROUND, pause = 0, winner= '';

io.on('connection', (socket) => {
  socket.on('join', (name) => {
    players[socket.id] = {
      ...spawn(), score: 0, keys: {},
      name: String(name || 'Player').slice(0, 12),
      color: [0, 1, 2].map(() => 0.35 + Math.random() * 0.65)
    };
  });
  socket.on('keys', (k) => { if (players[socket.id]) players[socket.id].keys = k || {}; });
  socket.on('disconnect', () => delete players[socket.id]);
});

// The server owns the game loop, so every browser sees the same result
setInterval(() => {
  const list = Object.values(players);
  if (pause > 0) {
    pause -= TICK;
    if (pause <= 0) {
      time = ROUND; winner = '';
      list.forEach((p) => (p.score = 0));
    }
  } else if (list.length) {
    for (const p of list) {
      const k = p.keys;
      p.x = Math.max(15, Math.min(W - 15, p.x + (!!k.right - !!k.left) * SPEED * TICK));
      p.y = Math.max(15, Math.min(H - 15, p.y + (!!k.down - !!k.up) * SPEED * TICK));
      coins.forEach((c, i) => {
        if (Math.hypot(p.x - c.x, p.y - c.y) < 34) { p.score++; coins[i] = spawn(); }
      });
    }
    time -= TICK;
    if (time <= 0) {
      const best = Math.max(...list.map((p) => p.score));
      winner = list.filter((p) => p.score === best).map((p) => p.name).join(' & ');
      pause = 5;
    }
  }
  io.emit('state', {
    players: list.map(({ x, y, name, score, color }) => ({ x, y, name, score, color })),
    coins, time: Math.max(0, Math.ceil(time)), winner
  });
}, TICK * 1000);

server.listen(process.env.PORT || 3000, () => console.log('Running on http://localhost:3000'));
