const gl = document.getElementById('gl').getContext('webgl2');
const ctx = document.getElementById('text').getContext('2d'); // names and scores only
if (!gl) alert('WebGL2 is not supported in this browser');

// Shaders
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
uniform bool round;
out vec4 result;
void main() {
  if (round && length(local) > 1.0) discard;
  result = vec4(color, 1.0);
}`));
gl.linkProgram(program);
gl.useProgram(program);

// One square (two triangles), reused for every player and coin
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
const corner = gl.getAttribLocation(program, 'corner');
gl.enableVertexAttribArray(corner);
gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
const uni = (n) => gl.getUniformLocation(program, n);
const uCenter = uni('center'), uSize = uni('size'), uColor = uni('color'), uRound = uni('round');

function draw(x, y, size, color, round) {
  gl.uniform2f(uCenter, x, y);
  gl.uniform1f(uSize, size);
  gl.uniform3fv(uColor, color);
  gl.uniform1i(uRound, round);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

// Networking
const socket = io();
const name = prompt('Your name?') || 'Player';
let state = { players: [], coins: [], time: 60, winner: '' };
socket.on('connect', () => socket.emit('join', name));
socket.on('state', (s) => (state = s));

const map = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
              ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const keys = {};
function setKey(e, pressed) {
  if (!map[e.code]) return;
  e.preventDefault();
  keys[map[e.code]] = pressed;
  socket.emit('keys', keys);
}
addEventListener('keydown', (e) => setKey(e, true));
addEventListener('keyup', (e) => setKey(e, false));
addEventListener('blur', () => { for (const k in keys) keys[k] = false; socket.emit('keys', keys); });

// Render loop
function frame(t) {
  gl.clear(gl.COLOR_BUFFER_BIT);
  for (const c of state.coins) draw(c.x, c.y, 10 + Math.sin(t / 200) * 2, [1, 0.84, 0.2], true);
  ctx.clearRect(0, 0, 800, 600);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = '14px sans-serif';
  for (const p of state.players) {
    draw(p.x, p.y, 15, p.color, false);
    ctx.fillText(p.name, p.x, p.y - 22);
  }
  ctx.textAlign = 'left';
  ctx.fillText('Time: ' + state.time, 10, 20);
  [...state.players].sort((a, b) => b.score - a.score)
    .forEach((p, i) => ctx.fillText(p.name + ': ' + p.score, 10, 42 + i * 18));
  if (state.winner) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText('Winner: ' + state.winner, 400, 300);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
