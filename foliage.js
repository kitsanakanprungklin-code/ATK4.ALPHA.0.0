'use strict';
/* ต้นแบบต้นไม้: ลำต้นจริง + ใบเป็นการ์ดโปร่งใสจำนวนมาก วาดแบบ instancing */
const PROTO = {};
function makeProtos(gl) {
  const R = rng(515);
  const rr = (a, c) => a + R() * (c - a);
  const bark = [215, 200, 185];
  function card(b, cx, cy, cz, size, layer, col, center, sway) {
    // ระนาบหันสุ่ม แต่ใช้ normal จากใจกลางพุ่ม ให้แสงนุ่มเป็นก้อน
    const a = R() * TAU, t = rr(-0.9, 0.9);
    const ux = Math.cos(a), uz = Math.sin(a);
    const vx = -Math.sin(a) * Math.sin(t), vy = Math.cos(t), vz = Math.cos(a) * Math.sin(t);
    let nx = cx - center[0], ny = cy - center[1] + 0.9, nz = cz - center[2];
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const h = size / 2;
    const P = (i, j) => [cx + ux * h * i + vx * h * j, cy + vy * h * j, cz + uz * h * i + vz * h * j];
    b.quad(P(-1, -1), P(1, -1), P(1, 1), P(-1, 1), layer, col, { n: [nx, ny, nz], flags: F_CUT, sw: [sway, sway, sway, sway] });
  }
  function crown(b, c, rx, ry, rz, n, s0, s1, layers) {
    for (let i = 0; i < n; i++) {
      let x, y, z, d;
      do { x = rr(-1, 1); y = rr(-1, 1); z = rr(-1, 1); d = x * x + y * y + z * z; } while (d > 1 || d < 0.12);
      const k = 0.78 + clamp(y * 0.35 + R() * 0.25, -0.3, 0.45);
      card(b, c[0] + x * rx, c[1] + y * ry, c[2] + z * rz, rr(s0, s1), layers[(R() * layers.length) | 0], [clamp(255 * k, 0, 255), clamp(255 * k + 6, 0, 255), clamp(240 * k, 0, 255)], c, clamp(70 + (y + 1) * 60, 0, 255));
    }
  }
  /* แถบใบโค้ง (ปาล์ม กล้วย) */
  function blade(b, base, yaw, len, wid, rise, droop, layer, col, segs) {
    const cx = Math.cos(yaw), cz = Math.sin(yaw), sx = -cz, sz = cx;
    const at = t => [base[0] + cx * len * t, base[1] + rise * t - droop * t * t, base[2] + cz * len * t];
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs, p = at(t0), q = at(t1), h = wid / 2;
      const s0 = 30 + t0 * 200, s1 = 30 + t1 * 200;
      b.quad([p[0] - sx * h, p[1], p[2] - sz * h], [q[0] - sx * h, q[1], q[2] - sz * h], [q[0] + sx * h, q[1], q[2] + sz * h], [p[0] + sx * h, p[1], p[2] + sz * h], layer, col, { uv: [t0, 0, t1, 1], n: [cx * 0.25, 0.93, cz * 0.25], flags: F_CUT, sw: [s0, s1, s1, s0] });
    }
  }
  const def = (name, fn, far) => {
    const b = new Builder(); b.rand = 0; b.sway = 0;
    const solidCount = fn(b) || 0;
    const m = b.upload(gl);
    m.trunk = solidCount; m.far = far; PROTO[name] = m;
  };
  def('big', b => {
    b.tube([0, 0, 0], [0.1, 3.1, 0], 0.3, 0.19, 9, T.bark, bark, { m: 2, sw0: 0, sw1: 10 });
    b.tube([0, 0, 0], [0, 0.45, 0], 0.46, 0.28, 9, T.bark, bark, { sw0: 0, sw1: 0 });
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.4; b.tube([0.05, rr(2.3, 3), 0], [Math.cos(a) * 1.9, rr(4.2, 5.4), Math.sin(a) * 1.9], 0.13, 0.03, 6, T.bark, bark, { sw0: 6, sw1: 50 }); }
    const n = b.idx.length;
    crown(b, [0, 5.4, 0], 3.1, 2.1, 3.1, 260, 1.0, 1.65, [T.leafA, T.leafA, T.leafC]);
    return n;
  }, 0.55);
  def('mid', b => {
    b.tube([0, 0, 0], [0, 2.3, 0.05], 0.16, 0.11, 7, T.bark, bark, { m: 1.5, sw0: 0, sw1: 12 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; b.tube([0, 1.9, 0], [Math.cos(a) * 1.1, 3.4, Math.sin(a) * 1.1], 0.07, 0.02, 5, T.bark, bark, { sw0: 8, sw1: 55 }); }
    const n = b.idx.length;
    crown(b, [0, 3.8, 0], 2.0, 1.55, 2.0, 160, 0.8, 1.15, [T.leafB, T.leafB, T.leafA]);
    return n;
  }, 0.55);
  def('palm', b => {
    let p = [0, 0, 0];
    for (let i = 1; i <= 6; i++) {
      const q = [Math.sin(i / 6 * 1.3) * 0.35, i * 0.85, 0];
      b.tube(p, q, 0.2 - i * 0.012, 0.19 - i * 0.012, 8, T.bark, [225, 215, 195], { m: 0.6, sw0: i * 3, sw1: i * 3 + 3 });
      b.tube([q[0], q[1] - 0.06, q[2]], q, 0.22 - i * 0.012, 0.22 - i * 0.012, 8, T.bark, [160, 148, 130], { sw0: i * 3, sw1: i * 3 });
      p = q;
    }
    b.tube(p, [p[0], p[1] + 0.9, p[2]], 0.13, 0.07, 7, T.white, [126, 168, 72], { sw0: 20, sw1: 30 });
    const n = b.idx.length;
    for (let i = 0; i < 13; i++) blade(b, [p[0], p[1] + 0.75, p[2]], i / 13 * TAU + rr(-0.2, 0.2), rr(2.3, 2.9), 1.15, rr(0.8, 2.2), rr(1.9, 2.8), T.frond, i < 4 ? [185, 200, 160] : [215, 225, 195], 5);
    return n;
  }, 1);
  def('banana', b => {
    const stems = [[0, 0, 2.2], [0.45, 0.25, 1.6], [-0.3, 0.4, 1.25]];
    for (const [x, z, h] of stems) b.tube([x, 0, z], [x, h, z], 0.12, 0.07, 6, T.white, [128, 150, 82], { sw0: 0, sw1: 25 });
    const n = b.idx.length;
    for (const [x, z, h] of stems) for (let i = 0; i < 6; i++) blade(b, [x, h - 0.15, z], i / 6 * TAU + rr(-0.4, 0.4), rr(1.4, 2.2), rr(0.65, 0.95), rr(1, 2.2), rr(0.8, 1.9), T.banana, i > 3 ? [210, 225, 170] : [255, 255, 250], 4);
    return n;
  }, 1);
  def('papaya', b => {
    b.tube([0, 0, 0], [0, 3.3, 0], 0.11, 0.06, 7, T.bark, [190, 195, 160], { m: 0.8, sw0: 0, sw1: 30 });
    for (let i = 0; i < 6; i++) { const a = i * 2.2; b.ball(Math.cos(a) * 0.13, 2.75 + (i % 3) * 0.13, Math.sin(a) * 0.13, 0.1, 0.15, 0.1, 6, 4, T.white, i & 1 ? [110, 160, 50] : [214, 160, 40]); }
    const n = b.idx.length;
    for (let i = 0; i < 13; i++) {
      const a = i / 13 * TAU + rr(-0.3, 0.3), r = rr(0.7, 1.25), y = rr(3.1, 3.9);
      b.tube([0, 3.2, 0], [Math.cos(a) * r, y, Math.sin(a) * r], 0.02, 0.012, 3, T.white, [140, 168, 90], { sw0: 30, sw1: 120 });
      const s = rr(0.55, 0.8), x = Math.cos(a) * r, z = Math.sin(a) * r;
      b.quad([x - s / 2, y - 0.08, z + s / 2], [x + s / 2, y - 0.08, z + s / 2], [x + s / 2, y + 0.08, z - s / 2], [x - s / 2, y + 0.08, z - s / 2], T.leafC, [235, 255, 210], { n: [Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3], flags: F_CUT, sw: [150, 150, 150, 150] });
    }
    return n;
  }, 1);
  def('dracaena', b => {
    const tops = [[0, 2.1, 0], [0.3, 1.4, 0.15], [-0.22, 1.0, -0.2]];
    for (const [x, h, z] of tops) b.tube([x * 0.3, 0, z * 0.3], [x, h, z], 0.06, 0.045, 5, T.bark, [200, 180, 150], { m: 1, sw0: 0, sw1: 20 });
    const n = b.idx.length;
    for (const [x, h, z] of tops) for (let i = 0; i < 14; i++) blade(b, [x, h, z], R() * TAU, rr(0.5, 0.95), 0.17, rr(0.5, 1.1), rr(0.4, 1.1), T.banana, [190, 215, 150], 3);
    return n;
  }, 1);
  def('bush', b => { crown(b, [0, 0.55, 0], 0.7, 0.45, 0.7, 34, 0.55, 0.9, [T.leafA, T.leafB]); return 0; }, 0.6);
  def('hedge', b => { crown(b, [0, 0.45, 0], 0.55, 0.32, 0.5, 24, 0.45, 0.65, [T.flower]); return 0; }, 0.7);
  def('tuft', b => {
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * PI, c = Math.cos(a) * 0.36, s = Math.sin(a) * 0.36;
      b.quad([-c, -0.02, -s], [c, -0.02, s], [c, 0.55, s], [-c, 0.55, -s], T.tuft, [200, 215, 175], { n: [0, 1, 0], flags: F_CUT, sw: [0, 0, 150, 150] });
    }
    return 0;
  }, 1);
  def('leafOne', b => {
    b.quad([-0.07, 0, 0.04], [0.07, 0, 0.04], [0.07, 0, -0.04], [-0.07, 0, -0.04], T.leafOne, [255, 255, 255], { n: [0, 1, 0], flags: F_CUT });
    return 0;
  }, 1);
}

/* จัดกลุ่ม instance เป็นช่อง 32 ม. เพื่อตัดส่วนที่ไม่เห็น */
const CELL = 32;
let folCells = [];
function buildFoliage(gl) {
  const map = new Map();
  for (const f of foliage) {
    const key = f.t + ':' + Math.floor(f.x / CELL) + ':' + Math.floor(f.z / CELL);
    let c = map.get(key);
    if (!c) { c = { t: f.t, list: [], cx: (Math.floor(f.x / CELL) + 0.5) * CELL, cz: (Math.floor(f.z / CELL) + 0.5) * CELL }; map.set(key, c); }
    c.list.push(f);
  }
  folCells = [];
  for (const c of map.values()) {
    const data = new Float32Array(c.list.length * 8);
    let mn = [1e9, 0, 1e9], mx = [-1e9, 0, -1e9];
    c.list.forEach((f, i) => {
      data.set([f.x, f.y, f.z, f.s, f.yaw, f.tint, (f.x * 0.7 + f.z * 0.9) % TAU, 0], i * 8);
      mn = [Math.min(mn[0], f.x - 5), 0, Math.min(mn[2], f.z - 5)];
      mx = [Math.max(mx[0], f.x + 5), Math.max(mx[1], 11 * f.s), Math.max(mx[2], f.z + 5)];
    });
    c.count = c.list.length; c.mn = mn; c.mx = mx; delete c.list;
    c.vao = instanceVAO(gl, PROTO[c.t], data, gl.STATIC_DRAW).vao;
    folCells.push(c);
  }
}
function instanceVAO(gl, m, data, usage) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); setAttribs(gl);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ib);
  gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(5, 1);
  gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(6, 1);
  gl.bindVertexArray(null);
  return { vao, ib };
}
