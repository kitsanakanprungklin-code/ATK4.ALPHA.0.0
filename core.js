'use strict';
/* แกนกลาง: คณิตศาสตร์, WebGL, ตัวสร้างโมเดล
   พิกัด (หน่วยเมตร): +X = ทิศใต้ (ขวาของภาพถ่ายทางอากาศ), +Z = ทิศตะวันตก (ล่างของภาพ), Y = ความสูง */
const G = {};
const PI = Math.PI, TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- เมทริกซ์ 4x4 (column-major) ---------- */
const M4 = {
  ident() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  mul(a, b, o) {
    o = o || new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b0 + a[4 + r] * b1 + a[8 + r] * b2 + a[12 + r] * b3;
    }
    return o;
  },
  perspective(fovy, asp, n, f) {
    const m = new Float32Array(16), t = 1 / Math.tan(fovy / 2);
    m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f);
    return m;
  },
  ortho(l, r, b, t, n, f) {
    const m = new Float32Array(16);
    m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n);
    m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n); m[15] = 1;
    return m;
  },
  lookAt(e, c, up) {
    let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    const m = new Float32Array(16);
    m[0] = xx; m[1] = yx; m[2] = zx; m[4] = xy; m[5] = yy; m[6] = zy; m[8] = xz; m[9] = yz; m[10] = zz;
    m[12] = -(xx * e[0] + xy * e[1] + xz * e[2]);
    m[13] = -(yx * e[0] + yy * e[1] + yz * e[2]);
    m[14] = -(zx * e[0] + zy * e[1] + zz * e[2]);
    m[15] = 1;
    return m;
  },
  /* เลื่อน + หมุนแกน Y (yaw: 0 = หันไป +X) + หมุนแกนเฉพาะที่ Z + ย่อขยาย */
  trs(x, y, z, yaw, pitch, s) {
    const c = Math.cos(yaw || 0), sn = Math.sin(yaw || 0), cp = Math.cos(pitch || 0), sp = Math.sin(pitch || 0);
    s = s || 1;
    const m = new Float32Array(16);
    m[0] = c * cp * s; m[1] = sp * s; m[2] = sn * cp * s;
    m[4] = -c * sp * s; m[5] = cp * s; m[6] = -sn * sp * s;
    m[8] = -sn * s; m[9] = 0; m[10] = c * s;
    m[12] = x; m[13] = y; m[14] = z; m[15] = 1;
    return m;
  },
  frustum(vp) {
    const p = [];
    for (let i = 0; i < 6; i++) {
      const a = i >> 1, s = (i & 1) ? -1 : 1;
      const x = vp[3] + s * vp[a], y = vp[7] + s * vp[4 + a], z = vp[11] + s * vp[8 + a], w = vp[15] + s * vp[12 + a];
      p.push([x, y, z, w]);
    }
    return p;
  },
  boxVisible(planes, mn, mx) {
    for (const p of planes) {
      if (p[0] * (p[0] > 0 ? mx[0] : mn[0]) + p[1] * (p[1] > 0 ? mx[1] : mn[1]) + p[2] * (p[2] > 0 ? mx[2] : mn[2]) + p[3] < 0) return false;
    }
    return true;
  }
};

/* ---------- WebGL ---------- */
function makeProgram(gl, vs, fs) {
  const mk = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2DArray;\nprecision highp sampler2DShadow;\n' + src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  ['a_pos', 'a_nrm', 'a_uv', 'a_col', 'a_ext', 'i_a', 'i_b'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}

/* ---------- ตัวสร้างโมเดล ----------
   จุดยอด 32 ไบต์: pos f32x3 | normal i8x4 | uv f32x2 | color u8x4 | ext u8x4 (layer, random, flags, sway) */
const F_CUT = 1;     // เจาะรูตาม alpha (รั้วตาข่าย)
const F_SIGN = 2;    // ใช้ภาพป้าย
const F_GLOW = 4;    // เรืองแสงตอนกลางคืน (หลอดไฟ)
const F_METAL = 8;   // สะท้อนเงา (รถ)

class Builder {
  constructor() {
    this.cap = 4096; this.n = 0;
    this.buf = new ArrayBuffer(this.cap * 32);
    this.views();
    this.idx = [];
    this.tx = 0; this.ty = 0; this.tz = 0; this.c = 1; this.s = 0;
    this.rand = 0; this.sway = 0;
    this.mn = [1e9, 1e9, 1e9]; this.mx = [-1e9, -1e9, -1e9];
  }
  views() { this.f = new Float32Array(this.buf); this.b = new Int8Array(this.buf); this.u = new Uint8Array(this.buf); }
  grow() {
    this.cap *= 2;
    const nb = new ArrayBuffer(this.cap * 32);
    new Uint8Array(nb).set(this.u);
    this.buf = nb; this.views();
  }
  /* ตั้งจุดอ้างอิงและการหมุนของชิ้นงาน */
  at(x, y, z, yaw) { this.tx = x; this.ty = y; this.tz = z; this.c = Math.cos(yaw || 0); this.s = Math.sin(yaw || 0); return this; }
  reset() { return this.at(0, 0, 0, 0); }
  vert(px, py, pz, nx, ny, nz, u, v, layer, col, flags, sway) {
    if (this.n >= this.cap) this.grow();
    const x = this.tx + px * this.c - pz * this.s, y = this.ty + py, z = this.tz + px * this.s + pz * this.c;
    const wnx = nx * this.c - nz * this.s, wnz = nx * this.s + nz * this.c;
    const o = this.n * 8, ob = this.n * 32;
    this.f[o] = x; this.f[o + 1] = y; this.f[o + 2] = z;
    this.b[ob + 12] = Math.round(wnx * 127); this.b[ob + 13] = Math.round(ny * 127); this.b[ob + 14] = Math.round(wnz * 127);
    this.f[o + 4] = u; this.f[o + 5] = v;
    this.u[ob + 24] = col[0]; this.u[ob + 25] = col[1]; this.u[ob + 26] = col[2]; this.u[ob + 27] = 255;
    this.u[ob + 28] = layer; this.u[ob + 29] = this.rand; this.u[ob + 30] = flags || 0; this.u[ob + 31] = sway === undefined ? this.sway : sway;
    if (x < this.mn[0]) this.mn[0] = x; if (x > this.mx[0]) this.mx[0] = x;
    if (y < this.mn[1]) this.mn[1] = y; if (y > this.mx[1]) this.mx[1] = y;
    if (z < this.mn[2]) this.mn[2] = z; if (z > this.mx[2]) this.mx[2] = z;
    return this.n++;
  }
  /* สี่เหลี่ยม: a=ซ้ายล่าง b=ขวาล่าง c=ขวาบน d=ซ้ายบน (มองจากด้านหน้า) */
  quad(a, b, c, d, layer, col, o) {
    o = o || {};
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (o.n) { nx = o.n[0]; ny = o.n[1]; nz = o.n[2]; }
    const uv = o.uv || [0, 0, 1, 1];
    const f = o.flags || 0;
    const i0 = this.vert(a[0], a[1], a[2], nx, ny, nz, uv[0], uv[3], layer, col, f, o.sw ? o.sw[0] : undefined);
    const i1 = this.vert(b[0], b[1], b[2], nx, ny, nz, uv[2], uv[3], layer, col, f, o.sw ? o.sw[1] : undefined);
    const i2 = this.vert(c[0], c[1], c[2], nx, ny, nz, uv[2], uv[1], layer, col, f, o.sw ? o.sw[2] : undefined);
    const i3 = this.vert(d[0], d[1], d[2], nx, ny, nz, uv[0], uv[1], layer, col, f, o.sw ? o.sw[3] : undefined);
    this.idx.push(i0, i1, i2, i0, i2, i3);
  }
  tri(a, b, c, layer, col, o) {
    o = o || {};
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const uv = o.uv || [[0, 1], [1, 1], [0.5, 0]];
    const i0 = this.vert(a[0], a[1], a[2], nx, ny, nz, uv[0][0], uv[0][1], layer, col, o.flags);
    const i1 = this.vert(b[0], b[1], b[2], nx, ny, nz, uv[1][0], uv[1][1], layer, col, o.flags);
    const i2 = this.vert(c[0], c[1], c[2], nx, ny, nz, uv[2][0], uv[2][1], layer, col, o.flags);
    this.idx.push(i0, i1, i2);
  }
  /* กล่อง จาก (x0,y0,z0) ถึง (x1,y1,z1)  o.m = เมตรต่อการซ้ำลาย, o.skip = 'tbnsew' */
  box(x0, y0, z0, x1, y1, z1, layer, col, o) {
    o = o || {};
    const m = o.m || 0, sk = o.skip || '';
    const uvW = (w, h) => m ? [0, 0, w / m, h / m] : [0, 0, 1, 1];
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, f = o.flags;
    if (!sk.includes('s')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], layer, col, { uv: uvW(dz, dy), flags: f }); // +X
    if (!sk.includes('n')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], layer, col, { uv: uvW(dz, dy), flags: f }); // -X
    if (!sk.includes('w')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], layer, col, { uv: uvW(dx, dy), flags: f }); // +Z
    if (!sk.includes('e')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], layer, col, { uv: uvW(dx, dy), flags: f }); // -Z
    if (!sk.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], layer, col, { uv: uvW(dx, dz), flags: f });
    if (!sk.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], layer, col, { uv: uvW(dx, dz), flags: f });
  }
  /* ทรงกระบอก/กรวย จากจุด p ถึง q รัศมี r0 -> r1 */
  tube(p, q, r0, r1, seg, layer, col, o) {
    o = o || {};
    let ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2];
    const len = Math.hypot(ax, ay, az) || 1; ax /= len; ay /= len; az /= len;
    let sx = -az, sy = 0, sz = ax;
    if (Math.hypot(sx, sz) < 1e-4) { sx = 1; sz = 0; }
    let l = Math.hypot(sx, sy, sz); sx /= l; sz /= l;
    const tx = ay * sz - az * sy, ty = az * sx - ax * sz, tz = ax * sy - ay * sx;
    const base = this.n, vm = o.m ? len / o.m : 1;
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * TAU, c = Math.cos(a), s = Math.sin(a);
      const nx = sx * c + tx * s, ny = sy * c + ty * s, nz = sz * c + tz * s;
      this.vert(p[0] + nx * r0, p[1] + ny * r0, p[2] + nz * r0, nx, ny, nz, i / seg * (o.um || 1), vm, layer, col, o.flags, o.sw0);
      this.vert(q[0] + nx * r1, q[1] + ny * r1, q[2] + nz * r1, nx, ny, nz, i / seg * (o.um || 1), 0, layer, col, o.flags, o.sw1);
    }
    for (let i = 0; i < seg; i++) {
      const k = base + i * 2;
      this.idx.push(k, k + 2, k + 3, k, k + 3, k + 1);
    }
    if (o.cap) {
      const c0 = this.vert(q[0], q[1], q[2], ax, ay, az, 0.5, 0.5, layer, col, o.flags, o.sw1);
      const ring = this.n;
      for (let i = 0; i <= seg; i++) {
        const a = i / seg * TAU, c = Math.cos(a), s = Math.sin(a);
        this.vert(q[0] + (sx * c + tx * s) * r1, q[1] + (sy * c + ty * s) * r1, q[2] + (sz * c + tz * s) * r1, ax, ay, az, 0.5 + c * 0.5, 0.5 + s * 0.5, layer, col, o.flags, o.sw1);
      }
      for (let i = 0; i < seg; i++) this.idx.push(c0, ring + i, ring + i + 1);
    }
  }
  /* ทรงกลมแบบหยาบ (หัวคน พุ่ม) */
  ball(cx, cy, cz, rx, ry, rz, seg, ring, layer, col, o) {
    o = o || {};
    const base = this.n;
    for (let j = 0; j <= ring; j++) {
      const b = -PI / 2 + PI * j / ring, cb = Math.cos(b), sb = Math.sin(b);
      for (let i = 0; i <= seg; i++) {
        const a = i / seg * TAU, x = Math.cos(a) * cb, z = Math.sin(a) * cb;
        this.vert(cx + x * rx, cy + sb * ry, cz + z * rz, x, sb, z, i / seg, 1 - j / ring, layer, col, o.flags);
      }
    }
    for (let j = 0; j < ring; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + seg + 1;
      this.idx.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  upload(gl) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(this.buf, 0, this.n * 32), gl.STATIC_DRAW);
    setAttribs(gl);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(this.idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, vb, ib, count: this.idx.length, mn: this.mn.slice(), mx: this.mx.slice() };
  }
}
function setAttribs(gl) {
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 32, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 32, 16);
  gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 32, 24);
  gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, false, 32, 28);
}
