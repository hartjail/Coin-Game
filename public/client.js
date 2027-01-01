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
uniform int kind; // 0 = background, 1 = coin, 2 = player
out vec4 result;
void main() {
  float d = length(local);
  vec3 c;
  if (kind == 0) {
    c = mix(vec3(0.10, 0.36, 0.50), vec3(0.04, 0.09, 0.20), local.y * 0.65 + 0.5);
    vec2 cell = mod(local * 400.0, 50.0) - 25.0;
    if (length(cell) < 2.0) c += 0.08;
  } else {
    if (d > 1.0) discard;
    float shine = max(0.0, 1.0 - length(local + vec2(0.35)) * 2.0);
    if (kind == 1) {
      c = vec3(0.55, 0.25, 0.02);                      // dark edge
      if (d < 0.9) c = vec3(1.0, 0.68, 0.08);          // outer ring
      if (d < 0.72) c = vec3(0.92, 0.42, 0.05);        // groove
      if (d < 0.65) c = vec3(1.0, 0.75, 0.12);         // face
      // five-point star
      float s = 6.28318 / 5.0;
      float a = atan(local.x, -local.y);
      float p = s / 2.0 - abs(mod(a, s) - s / 2.0);
      float edge = 0.58 * 0.28 * sin(s / 2.0) / (0.28 * sin(s / 2.0 - p) + 0.58 * sin(p));
      if (d < edge) c = vec3(1.0, 0.94, 0.4);
    } else {
      c = color * (1.15 - 0.55 * d);                   // 3D shading
      if (d > 0.82) c = vec3(1.0);                     // white rim
    }
    c += shine * 0.5;
  }
  result = vec4(c, 1.0);
}`));
gl.linkProgram(program);
gl.useProgram(program);

// One square (two triangles), reused for the background, players and coins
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
  draw(400, 300, 400, [0, 0, 0], 0); // background
  for (const c of state.coins) draw(c.x, c.y, 15 + Math.sin(t / 200 + c.x) * 2, [0, 0, 0], 1);
  ctx.clearRect(0, 0, 800, 600);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.font = '14px sans-serif';
  for (const p of state.players) {
    draw(p.x, p.y, 16, p.color, 2);
    ctx.fillText(p.name, p.x, p.y - 22);
  }
  ctx.textAlign = 'left';
  ctx.fillText('Time: ' + state.time, 10, 20);
  [...state.players].sort((a, b) => b.score - a.score)
    .forEach((p, i) => ctx.fillText(p.name + ': ' + p.score, 10, 42 + i * 18));.......
  if (state.winner) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText('Winner: ' + state.winner, 400, 300);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);