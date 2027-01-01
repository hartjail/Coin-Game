const gl = document.getElementById('gl').getContext('webgl2');
const ctx = document.getElementById('text').getContext('2d'); // text and panels
if (!gl) alert('WebGL2 is not supported in this browser');

// ---------- Pixel font (Google Fonts) ----------
const FONT = '"Press Start 2P", monospace';
const link = document.createElement('link');
link.rel = 'stylesheet';
link.href = 'https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap';
link.onload = () => document.fonts.load('16px "Press Start 2P"');
document.head.appendChild(link);

// ---------- Shaders ----------
function compile(type, source) {
  const s = gl.createShader(type);
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
const program = gl.createProgram();
gl.attachShader(program, compile(gl.VERTEX_SHADER, `#version 300 es
in vec2 corner;
uniform vec2 center;
uniform float size;
out vec2 local;
void main() {
  local = corner;
  vec2 p = center + corner * size;
  gl_Position = vec4(p.x / 400.0 - 1.0, 1.0 - p.y / 300.0, 0.0, 1.0);
}`));
gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `#version 300 es
precision mediump float;
in vec2 local;
uniform vec3 color;
uniform int kind; // 0 = background, 1 = coin stack, 2 = player, 3 = sparkle
out vec4 result;

// snaps a position to big square "pixels"
vec2 pixelate(vec2 v, float n) { return (floor(v * n) + 0.5) / n; }

float oval(vec2 q, float y) { return length((q - vec2(0.0, y)) / vec2(1.0, 0.65)); }

bool inStack(vec2 q, float r) {
  return oval(q, -0.25) < r || oval(q, 0.3) < r || (abs(q.x) < r && q.y > -0.25 && q.y < 0.3);
}

void main() {
  vec3 c;
  if (kind == 0) {
    vec2 px = vec2(400.0, 300.0) + local * 400.0;
    vec2 tile = floor(px / 40.0);
    c = mod(tile.x + tile.y, 2.0) < 1.0 ? vec3(0.23, 0.19, 0.29) : vec3(0.21, 0.17, 0.27);
    if (px.x < 8.0 || px.x > 792.0 || px.y < 8.0 || px.y > 592.0) c = vec3(0.95, 0.36, 0.14);
    if (px.x < 4.0 || px.x > 796.0 || px.y < 4.0 || px.y > 596.0) c = vec3(1.0, 0.75, 0.12);
  } else if (kind == 1) {
    vec2 q = pixelate(local, 11.0);
    if (!inStack(q, 0.98)) discard;
    float top = oval(q, -0.25);
    if (!inStack(q, 0.85)) {
      c = vec3(0.18, 0.07, 0.10);                       // dark outline
    } else if (top < 0.86) {
      c = vec3(1.0, 0.80, 0.08);                        // face
      if (top > 0.62) c = vec3(1.0, 0.95, 0.55);        // bright rim
      vec2 u = q - vec2(0.0, -0.25);                    // "S" mark
      bool bars = abs(u.x) < 0.23 && (abs(u.y + 0.27) < 0.07 || abs(u.y) < 0.07 || abs(u.y - 0.27) < 0.07);
      bool sides = (u.x < -0.09 && u.x > -0.27 && u.y < 0.0 && u.y > -0.27) ||
                   (u.x > 0.09 && u.x < 0.27 && u.y > 0.0 && u.y < 0.27);
      if (bars || sides) c = vec3(0.85, 0.36, 0.03);
    } else {
      float curve = 0.65 * sqrt(max(0.0, 1.0 - q.x * q.x));
      float band = mod(q.y - curve + 1.0, 0.28);        // coin edges in the stack
      c = band < 0.09 ? vec3(0.65, 0.20, 0.04) : vec3(0.98, 0.55, 0.05);
      if (q.x < -0.35 && band >= 0.09) c = vec3(1.0, 0.80, 0.15);
    }
  } else if (kind == 2) {
    vec2 q = pixelate(local, 9.0);
    float d = length(q);
    if (d > 1.0) discard;
    c = color;
    if (q.x + q.y > 0.45) c = color * 0.65;             // shadow
    if (length(q - vec2(-0.4, -0.45)) < 0.2) c = mix(color, vec3(1.0), 0.75);
    if (abs(abs(q.x) - 0.28) < 0.17 && abs(q.y + 0.05) < 0.23) c = vec3(1.0);
    if (abs(abs(q.x) - 0.28) < 0.09 && abs(q.y) < 0.12) c = vec3(0.1, 0.05, 0.1);
    if (d > 0.78) c = vec3(0.12, 0.06, 0.12);           // outline
  } else {
    vec2 q = pixelate(local, 5.0);
    vec2 a = abs(q);
    if (a.x + a.y > 1.05 || min(a.x, a.y) > 0.15) discard;
    c = mix(vec3(1.0, 1.0, 0.85), vec3(1.0, 0.65, 0.08), length(q));
  }
  result = vec4(c, 1.0);
}`));
gl.linkProgram(program);
if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
gl.useProgram(program);

// One square (two triangles), reused for everything
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
const corner = gl.getAttribLocation(program, 'corner');
gl.enableVertexAttribArray(corner);
gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
const uni = (n) => gl.getUniformLocation(program, n);
const uCenter = uni('center'), uSize = uni('size'), uColor = uni('color'), uKind = uni('kind');

function draw(x, y, size, color, kind) {
  gl.uniform2f(uCenter, x, y);
  gl.uniform1f(uSize, size);
  gl.uniform3fv(uColor, color);
  gl.uniform1i(uKind, kind);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

// ---------- Text styles ----------
// Big 3D gold lettering: white edge, orange depth, yellow face
function goldText(text, x, y, size, align = 'center') {
  const depth = Math.max(2, Math.round(size / 7));
  ctx.font = size + 'px ' + FONT;
  ctx.textAlign = align;
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 2;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = depth * 2 + 2;
  ctx.strokeText(text, x, y);
  ctx.strokeText(text, x + depth, y + depth);
  ctx.fillStyle = '#f15a24';
  for (let i = depth; i > 0; i--) ctx.fillText(text, x + i, y + i);
  ctx.strokeStyle = '#f7a01d';
  ctx.lineWidth = depth;
  ctx.strokeText(text, x, y);
  const g = ctx.createLinearGradient(0, y - size, 0, y);
  g.addColorStop(0, '#fffbd0');
  g.addColorStop(0.45, '#fff9a0');
  g.addColorStop(0.5, '#fff23a');
  g.addColorStop(1, '#f7d51d');
  ctx.fillStyle = g;
  ctx.fillText(text, x, y);
}

// Small readable text with a dark shadow
function smallText(text, x, y, size, color = '#fff', align = 'center') {
  ctx.font = size + 'px ' + FONT;
  ctx.textAlign = align;
  ctx.fillStyle = '#1c0d18';
  ctx.fillText(text, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(28, 13, 24, 0.75)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#f7a01d';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
}

const rgb = (c) => 'rgb(' + c.map((v) => Math.round(v * 255)).join(',') + ')';

// ---------- Networking ----------
const socket = io();
let name = ''; // set on the name screen
let state = { players: [], coins: [], time: 60, winner: '' };
socket.on('connect', () => { if (name) socket.emit('join', name); });
socket.on('state', (s) => (state = s));

const map = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
              ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const keys = {};
function setKey(e, pressed) {
  if (!name || !map[e.code]) return; // lets W, A, S, D be typed in the name box
  e.preventDefault();
  keys[map[e.code]] = pressed;
  socket.emit('keys', keys);
}
addEventListener('keydown', (e) => setKey(e, true));
addEventListener('keyup', (e) => setKey(e, false));
addEventListener('blur', () => { for (const k in keys) keys[k] = false; socket.emit('keys', keys); });

// ---------- Name screen ----------
const nameStyle = document.createElement('style');
nameStyle.textContent = `
  .name-screen {
    position: fixed; inset: 0; z-index: 100;
    display: flex; align-items: center; justify-content: center;
    background: rgba(28, 13, 40, 0.8);
    font-family: "Press Start 2P", monospace;
  }
  .name-box {
    width: min(420px, 85vw); box-sizing: border-box; padding: 28px; text-align: center;
    background: #2a1b3d; border: 6px solid #f7a01d;
    box-shadow: 0 0 0 6px #f15a24, 0 18px 40px rgba(0,0,0,0.6);
  }
  .name-box label { display: block; color: #fff23a; font-size: 16px; line-height: 1.6; text-shadow: 3px 3px 0 #f15a24; }
  .name-box input, .name-box button { box-sizing: border-box; width: 100%; margin-top: 20px; padding: 14px; font: 14px "Press Start 2P", monospace; text-align: center; }
  .name-box input { color: #fff; background: #1c0d18; border: 4px solid #fff; outline: none; }
  .name-box input:focus { border-color: #fff23a; }
  .name-box button { color: #1c0d18; background: #fff23a; border: 4px solid #f7a01d; box-shadow: 0 6px 0 #f15a24; cursor: pointer; }
`;
document.head.appendChild(nameStyle);

const screenEl = document.createElement('div');
screenEl.className = 'name-screen';
screenEl.innerHTML = `
  <div class="name-box">
    <label for="player-name">Enter your name</label>
    <input id="player-name" maxlength="12" autocomplete="off">
    <button type="button">Play</button>
  </div>`;
document.documentElement.appendChild(screenEl);
const input = screenEl.querySelector('input');

function join() {
  name = input.value.trim() || 'Player';
  screenEl.remove();
  if (socket.connected) socket.emit('join', name);
}
screenEl.querySelector('button').addEventListener('click', join);
input.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
input.focus();

// Background sparkles: [x, y]
const stars = [[90, 250], [230, 90], [360, 480], [520, 140], [680, 330], [140, 520], [610, 540], [730, 110], [440, 300]];

// ---------- Render loop ----------
function frame(t) {
  draw(400, 300, 400, [0, 0, 0], 0);
  stars.forEach(([x, y], i) => draw(x, y, 4 + 5 * Math.abs(Math.sin(t / 600 + i)), [0, 0, 0], 3));

  for (const c of state.coins) {
    const bob = Math.sin(t / 250 + c.x) * 2;
    draw(c.x, c.y + bob, 20, [0, 0, 0], 1);
    draw(c.x + 17, c.y - 16, 8 * Math.abs(Math.sin(t / 300 + c.y)), [0, 0, 0], 3);
  }

  ctx.clearRect(0, 0, 800, 600);
  for (const p of state.players) {
    draw(p.x, p.y, 18, p.color, 2);
    smallText(p.name, p.x, p.y - 25, 9);
  }

  // Timer
  panel(660, 16, 124, 48);
  smallText('TIME', 722, 34, 9);
  smallText(String(state.time), 722, 55, 16, state.time <= 10 ? '#ff5a4a' : '#fff23a');

  // Scoreboard
  const ranked = [...state.players].sort((a, b) => b.score - a.score);
  if (ranked.length) panel(16, 16, 200, 14 + ranked.length * 20);
  ranked.forEach((p, i) => {
    const y = 36 + i * 20;
    ctx.fillStyle = rgb(p.color);
    ctx.fillRect(26, y - 10, 10, 10);
    smallText(p.name.slice(0, 10), 44, y, 10, '#fff', 'left');
    smallText(String(p.score), 206, y, 10, '#fff23a', 'right');
  });

  // Winner screen
  if (state.winner) {
    ctx.fillStyle = 'rgba(28, 13, 24, 0.7)';
    ctx.fillRect(0, 0, 800, 600);
    goldText('WINNER!', 400, 285, 56);
    const text = String(state.winner);
    goldText(text, 400, 360, Math.min(28, Math.floor(680 / text.length)));
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + t / 1500;
      draw(400 + Math.cos(a) * 310, 300 + Math.sin(a) * 180, 14, [0, 0, 0], 3);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- Page design (around the game) ----------
document.title = 'Coin Dash';

// Repeating pixel-art texture: sparkles, tiny coins and dots
const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" shape-rendering="crispEdges">
  <g fill="#ffd23f" opacity="0.35">
    <path d="M28 16h6v12h12v6H34v12h-6V34H16v-6h12z"/>
    <path d="M122 100h4v8h8v4h-8v8h-4v-8h-8v-4h8z"/>
  </g>
  <g opacity="0.3">
    <path fill="#f7a01d" d="M104 30h18v6h6v18h-6v6h-18v-6h-6V36h6z"/>
    <path fill="#fff23a" d="M110 36h6v18h-6z"/>
    <path fill="#f7a01d" d="M36 108h12v4h4v12h-4v4H36v-4h-4v-12h4z"/>
    <path fill="#fff23a" d="M40 112h4v12h-4z"/>
  </g>
  <g fill="#fff" opacity="0.18">
    <path d="M72 72h4v4h-4zM148 140h4v4h-4zM8 80h4v4H8zM80 146h4v4h-4zM146 8h4v4h-4z"/>
  </g>
</svg>`;

const style = document.createElement('style');
style.textContent = `
  html, body {
    min-height: 100%;
    background-color: #2a1b3d !important;
    background-image: url("data:image/svg+xml,${encodeURIComponent(tile)}"),
      radial-gradient(circle at center, #4a2f66 0%, #1c0d28 100%) !important;
    background-attachment: fixed !important;
  }
  #gl { box-shadow: 0 0 0 6px #1c0d18, 0 0 0 10px #f7a01d, 0 0 0 14px #f15a24, 0 18px 45px 10px rgba(0,0,0,0.6); }
  .game-title {
    display: block !important;
    margin: 18px auto 24px !important;
    font: 36px/1.3 "Press Start 2P", monospace !important;
    text-align: center;
    color: #fff23a !important;
    text-shadow: 1px 1px 0 #f7a01d, 2px 2px 0 #f15a24, 3px 3px 0 #f15a24, 4px 4px 0 #f15a24, 5px 5px 0 #f15a24;
    filter: drop-shadow(3px 0 0 #fff) drop-shadow(-3px 0 0 #fff) drop-shadow(0 3px 0 #fff) drop-shadow(0 -3px 0 #fff);
  }
  .game-hint {
    display: block !important;
    width: fit-content !important;
    margin: 26px auto 10px !important;
    padding: 12px 18px !important;
    font: 12px/1.6 "Press Start 2P", monospace !important;
    color: #fff23a !important;
    text-shadow: 3px 3px 0 #f15a24;
    text-align: center;
    background: #1c0d18 !important;
    border: 4px solid #f7a01d;
    box-shadow: 0 6px 0 #f15a24;
  }
`;
document.head.appendChild(style);

// Restyle the "Coin Dash" heading and the controls hint
for (const el of document.querySelectorAll('body *')) {
  if (el.children.length || el.matches('script, style, canvas')) continue;
  const text = el.textContent.trim();
  if (text === 'Coin Dash') el.classList.add('game-title');
  else if (text.includes('WASD')) el.classList.add('game-hint');
}

// ---------- Fit the whole game on any screen ----------
function fitScreen() {
  document.body.style.zoom = 1; // measure at full size first
  const needed = document.documentElement.scrollHeight;
  document.body.style.zoom = Math.min(1, innerHeight / needed, innerWidth / 860);
}
addEventListener('resize', fitScreen);
addEventListener('load', fitScreen);
document.fonts.addEventListener('loadingdone', fitScreen);
fitScreen();