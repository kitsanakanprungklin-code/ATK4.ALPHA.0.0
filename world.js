'use strict';
/* ผังหมู่บ้าน อ้างอิงภาพถ่ายทางอากาศ (ประมาณ 1 พิกเซล = 0.21 เมตร) */
const FH = 2.9, BH = FH * 5, BW = 24, BD = 33;
const ZE = -8, ZW = 8;   // ขอบถนนกลางหมู่บ้าน
const BUILDINGS = [
  { n: 1, cx: -34.7, row: 'e' }, { n: 2, cx: -5.3, row: 'e' }, { n: 3, cx: 23.7, row: 'e' }, { n: 4, cx: 53.3, row: 'e' }, { n: 5, cx: 83, row: 'e' },
  { n: 10, cx: -46.6, row: 'w' }, { n: 6, cx: -17.4, row: 'w' }, { n: 7, cx: 11.8, row: 'w' }, { n: 8, cx: 67.4, row: 'w' }, { n: 9, cx: 96.8, row: 'w' }
].map(b => {
  const e = b.row === 'e';
  return Object.assign(b, {
    x0: b.cx - BW / 2, x1: b.cx + BW / 2,
    z0: e ? ZE - BD : ZW, z1: e ? ZE : ZW + BD,
    zEnd: e ? ZE : ZW, zFar: e ? ZE - BD : ZW + BD, dir: e ? 1 : -1,
    door: { x: b.cx + (e ? 2.5 : -2.5), z: (e ? ZE - 1.1 : ZW + 1.1) }
  });
});

const BOUNDS = [-112, -45.3, 121.2, 55.5];
const colBoxes = [], colCircles = [];
const solid = (x0, z0, x1, z1) => colBoxes.push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]);
const post = (x, z, r) => colCircles.push([x, z, r]);
const occluders = [];   // กล่องบังแสงแดด (ใช้กับแสงจ้าเลนส์)
const lamps = [];
const wires = [];
const foliage = [];     // {t,x,y,z,s,yaw,tint}
const paved = [];       // พื้นที่ไม่ให้หญ้าขึ้น

/* แบ่งโมเดลนิ่งเป็นช่วงตามแกน X เพื่อตัดส่วนที่มองไม่เห็น */
const CH_W = 48, CH_N = 8;
const chunkIx = x => clamp(Math.floor((x + 190) / CH_W), 0, CH_N - 1);
let chunks = [];
const B = x => chunks[chunkIx(x)];
const R = rng(2026);
const rr = (a, b) => a + R() * (b - a);
const pick = a => a[(R() * a.length) | 0];
const WHITE = [255, 255, 255];
const shade = (c, k) => [clamp(c[0] * k, 0, 255), clamp(c[1] * k, 0, 255), clamp(c[2] * k, 0, 255)];

/* พื้นราบ ซอยเป็นท่อนตามช่วง X */
function ground(x0, z0, x1, z1, y, layer, col, m) {
  m = m || 4;
  let a = x0;
  while (a < x1 - 1e-3) {
    const nb = Math.min(x1, (Math.floor((a + 190) / CH_W) + 1) * CH_W - 190);
    const b = B((a + nb) / 2); b.reset();
    b.quad([a, y, z1], [nb, y, z1], [nb, y, z0], [a, y, z0], layer, col || WHITE, { uv: [a / m, z0 / m, nb / m, z1 / m], n: [0, 1, 0] });
    a = nb;
  }
}
function road(x0, z0, x1, z1, layer, y, col, m) { paved.push([x0, z0, x1, z1]); ground(x0, z0, x1, z1, y === undefined ? 0.01 : y, layer, col, m); }

/* ---------- ผนังแบบใช้พิกัด (u ไปทางขวา, y ขึ้น, d ยื่นออก) ---------- */
function facade(b, ox, oz, rx, rz) {
  const P = (u, y, d) => [ox + rx * u - rz * d, y, oz + rz * u + rx * d];
  return {
    P,
    panel(u0, u1, y0, y1, d, layer, col, uv, flags) { b.quad(P(u0, y0, d), P(u1, y0, d), P(u1, y1, d), P(u0, y1, d), layer, col || WHITE, { uv: uv || [0, 0, 1, 1], flags }); },
    box(u0, u1, y0, y1, d0, d1, layer, col, o) {
      const p = P(u0, y0, d0), q = P(u1, y1, d1);
      b.box(Math.min(p[0], q[0]), Math.min(y0, y1), Math.min(p[2], q[2]), Math.max(p[0], q[0]), Math.max(y0, y1), Math.max(p[2], q[2]), layer, col || WHITE, o);
    },
    rect(u0, u1, d0, d1) { const p = P(u0, 0, d0), q = P(u1, 0, d1); return [p[0], p[2], q[0], q[2]]; }
  };
}

function dish(b, p, nx, nz, col) {
  b.tube(p, [p[0] + nx * 0.07, p[1] + 0.02, p[2] + nz * 0.07], 0.42, 0.44, 10, T.white, col, { cap: true });
  b.tube([p[0] - nx * 0.4, p[1] - 0.45, p[2] - nz * 0.4], p, 0.03, 0.03, 4, T.white, [90, 92, 95]);
}

/* ---------- ตึก 5 ชั้น ---------- */
const NIGHT_R = rng(99);
function building(bd) {
  const b = B(bd.cx); b.reset(); b.rand = 255;
  const { x0, x1, z0, z1, zEnd, zFar, dir, cx, n } = bd;
  const wallTone = pick([[255, 254, 250], [248, 248, 244], [255, 252, 244]]);
  const bayTex = [T.bayGrille, T.bayGrille, T.bayGrille, T.bayPink, T.bayBlue, T.bayBlue, T.bayGreen, T.bayLouver, T.bayLouver, T.bayNight, T.bayNight];
  const pattern = ['w', 'w', 'r', 'w', 'r', 'w', 'r', 'w', 'w'];
  const bw = BD / pattern.length;
  /* ด้านยาวสองด้าน */
  for (const side of [1, -1]) {
    const F = side > 0 ? facade(b, x1, z1, 0, -1) : facade(b, x0, z0, 0, 1);
    pattern.forEach((type, i) => {
      const u0 = i * bw, u1 = u0 + bw;
      const colTex = pick(bayTex);
      for (let f = 0; f < 5; f++) {
        const y0 = f * FH, y1 = y0 + FH;
        b.rand = (NIGHT_R() * 255) | 0;
        if (type === 'w') {
          F.panel(u0, u1, y0, y1, 0, R() < 0.62 ? colTex : pick(bayTex), wallTone);
          if (f > 0 && R() < 0.1) F.box(u0 + 2.6, u0 + 3.4, y0 + 0.25, y0 + 0.8, 0, 0.3, T.white, [215, 216, 212]);
          if (f > 0 && R() < 0.07) { const p = F.P(u0 + rr(0.6, 3), y0 + rr(1, 2), 0.5); dish(b, p, side, 0, pick([[190, 60, 50], [150, 152, 156], [190, 60, 50]])); }
        } else {
          const D = -0.75, cream = [250, 238, 206];
          F.panel(u0, u1, y0, y1, D, R() < 0.7 ? T.bayLaundry : T.bayNight, shade(cream, 0.96));
          b.rand = 255;
          b.quad(F.P(u0, y0, D), F.P(u0, y0, 0), F.P(u0, y1, 0), F.P(u0, y1, D), T.plaster, cream);
          b.quad(F.P(u1, y0, 0), F.P(u1, y0, D), F.P(u1, y1, D), F.P(u1, y1, 0), T.plaster, cream);
          b.quad(F.P(u0, y1 - 0.01, D), F.P(u1, y1 - 0.01, D), F.P(u1, y1 - 0.01, 0), F.P(u0, y1 - 0.01, 0), T.plaster, cream);
          if (f > 0) {
            F.box(u0, u1, y0, y0 + 0.95, -0.12, 0.02, T.plaster, cream, { m: 3 });
            F.box(u0 + 0.05, u1 - 0.05, y0 + 0.95, y0 + 1.04, -0.14, 0.06, T.white, [170, 170, 164]);
          } else F.panel(u0, u1, 0, 0.05, 0, T.slab, WHITE);
        }
      }
    });
    b.rand = 255;
    for (let f = 1; f <= 5; f++) F.box(0, BD, f * FH - 0.08, f * FH + 0.07, -0.02, 0.14, T.plaster, [228, 224, 212], { m: 3, skip: 'b' });
    for (const u of [bw * 2 - 0.18, bw * 7 + 0.18]) {
      b.tube(F.P(u, 0, 0.2), F.P(u, BH, 0.2), 0.07, 0.07, 6, T.white, [150, 162, 172]);
      b.tube(F.P(u + 0.22, 0, 0.18), F.P(u + 0.22, BH - 1, 0.18), 0.05, 0.05, 5, T.white, [185, 188, 186]);
    }
    /* ท่อน้ำสีฟ้าตามโคนตึก */
    b.tube(F.P(1, 0.22, 0.45), F.P(BD - 4, 0.22, 0.45), 0.09, 0.09, 6, T.white, [80, 122, 165]);
  }

  /* ด้านท้ายตึกฝั่งถนน */
  {
    const F = dir > 0 ? facade(b, x0, zEnd, 1, 0) : facade(b, x1, zEnd, -1, 0);
    const LD = -2.4;
    /* โถงชั้นล่าง */
    F.box(0, BW, 0, 0.14, LD, 0.25, T.slab, [230, 228, 220], { m: 2 });
    F.panel(0, BW, 0.14, 2.7, LD, T.plaster, [240, 234, 214], [0, 0, 6, 1]);
    b.quad(F.P(0, 2.7, LD), F.P(BW, 2.7, LD), F.P(BW, 2.7, 0), F.P(0, 2.7, 0), T.plaster, [222, 220, 210], { uv: [0, 0, 8, 1] });
    F.panel(14, 18.2, 0.85, 2.05, LD + 0.06, T.mailbox);
    F.panel(4.3, 6.6, 0.95, 2.35, LD + 0.06, T.board);
    F.panel(6.9, 8.4, 1.05, 2.25, LD + 0.06, T.board);
    F.panel(9.4, 11.4, 0.14, 2.45, LD + 0.05, T.door, [190, 190, 190]);
    F.box(20.6, 20.9, 1, 1.55, LD, LD + 0.2, T.white, [190, 40, 36]);
    for (const u of [0.22, 6, 12, 18, 23.78]) { F.box(u - 0.22, u + 0.22, 0, FH, -0.45, 0.01, T.plaster, wallTone, { m: 2 }); const p = F.P(u, 0, -0.22); post(p[0], p[2], 0.25); }
    for (const u of [0, BW]) { F.box(u === 0 ? 0 : BW - 0.15, u === 0 ? 0.15 : BW, 0, 2.7, LD, -0.45, T.plaster, wallTone, { m: 3 }); const r = F.rect(u === 0 ? 0 : BW - 0.2, u === 0 ? 0.2 : BW, LD, 0); solid(r[0], r[1], r[2], r[3]); }
    for (const u of [8, 16]) { b.rand = 0; F.box(u - 0.5, u + 0.5, 2.62, 2.7, -1.35, -1.15, T.white, [255, 244, 210], { flags: F_GLOW }); b.rand = 255; const p = F.P(u, 2.4, -1.2); lamps.push([p[0], p[1], p[2]]); }
    /* ราวทางลาด */
    for (const y of [0.62, 1.02]) b.tube(F.P(12.4, y, 0.12), F.P(17.6, y, 0.12), 0.035, 0.035, 5, T.white, [160, 164, 168]);
    for (let u = 12.4; u <= 17.7; u += 1.3) b.tube(F.P(u, 0, 0.12), F.P(u, 1.02, 0.12), 0.035, 0.035, 5, T.white, [160, 164, 168]);
    F.box(0, BW, 2.7, FH + 0.05, -0.12, 0.06, T.plaster, wallTone, { m: 3 });
    /* ผนังชั้นบน */
    F.panel(0, BW, FH + 0.05, BH, 0, T.stain, wallTone, [0, 0, 5, 2.4]);
    for (let f = 2; f < 5; f++) F.box(0, BW, f * FH - 0.04, f * FH + 0.04, 0, 0.05, T.plaster, [205, 202, 192], { m: 3 });
    /* ปล่องบันได + หมายเลขตึก */
    const TH = BH + 3.3;
    F.box(8.8, 15.2, FH + 0.05, TH, -0.2, 1.15, T.stain, wallTone, { m: 4.5 });
    F.box(8.6, 15.4, TH, TH + 0.22, -0.4, 1.35, T.plaster, [222, 218, 206], { m: 3 });
    F.box(9.6, 12.2, TH + 0.22, TH + 1.5, -3.4, -0.9, T.cement, [222, 222, 215], { m: 3 });
    for (let f = 1; f < 5; f++) {
      const y = f * FH;
      F.panel(9.4, 11.3, y + 0.95, y + 2.45, 1.16, T.white, [34, 36, 36]);
      F.box(9.3, 11.4, y + 0.85, y + 0.96, 1.1, 1.3, T.plaster, [205, 202, 192]);
      F.panel(13.2, 14.6, y + 1, y + 2.35, 1.16, T.vent);
    }
    F.panel(10.7, 13.3, BH + 0.5, BH + 3.0, 1.17, T.white, WHITE, SIGN['n' + n], F_SIGN);
    for (let i = 0; i < 4; i++) {
      const u = 9 + i * 1.9 + rr(-0.3, 0.3), h = rr(1.4, 2.8);
      b.tube(F.P(u, TH, 0.4), F.P(u, TH + h, 0.4), 0.025, 0.02, 4, T.white, [95, 97, 100]);
      for (let k = 0; k < 3; k++) b.tube(F.P(u - 0.35, TH + h - k * 0.3, 0.4), F.P(u + 0.35, TH + h - k * 0.3, 0.4), 0.012, 0.012, 3, T.white, [95, 97, 100]);
    }
    /* แถวหน้าต่างมีกันสาดสีแดง */
    const awnU = [17.6];
    if (n % 3 === 0) awnU.push(5.4);
    for (const u of awnU) for (let f = 1; f < 5; f++) {
      const y = f * FH;
      b.rand = (NIGHT_R() * 255) | 0;
      F.panel(u, u + 2, y + 0.9, y + 2.3, 0.02, T.bayNight, WHITE, [0.18, 0.24, 0.82, 0.74]);
      b.rand = 255;
      b.quad(F.P(u - 0.25, y + 2.3, 0.85), F.P(u + 2.25, y + 2.3, 0.85), F.P(u + 2.25, y + 2.75, 0.02), F.P(u - 0.25, y + 2.75, 0.02), T.roof, [225, 150, 140], { uv: [0, 0, 1.2, 0.5] });
      F.box(u - 0.25, u + 2.25, y + 2.24, y + 2.31, 0.78, 0.86, T.white, [110, 46, 40]);
      F.box(u - 0.05, u + 2.05, y + 0.82, y + 0.9, 0, 0.14, T.plaster, [205, 202, 192]);
    }
    if (n % 3 !== 0) for (let f = 1; f < 5; f++) F.panel(3.4, 5.8, f * FH + 0.45, f * FH + 2.45, 0.02, T.vent);
    /* หน้าจั่ว */
    b.tri(F.P(0, BH, 0), F.P(BW, BH, 0), F.P(BW / 2, BH + 3.3, 0), T.stain, wallTone, { uv: [[0, 1], [5, 1], [2.5, 0]] });
    /* ห้องปั๊มน้ำ */
    F.box(0.1, 3.3, 0, 3.0, 0, 1.7, T.cement, WHITE, { m: 3 });
    F.box(0, 3.4, 3.0, 3.14, -0.05, 1.8, T.cement, [200, 198, 190], { m: 3 });
    F.panel(0.8, 2.6, 0.05, 2.35, 1.71, T.door);
    const pr = F.rect(0, 3.4, 0, 1.8); solid(pr[0], pr[1], pr[2], pr[3]);
  }
  /* ด้านท้ายตึกฝั่งนอก */
  {
    const F = dir > 0 ? facade(b, x1, zFar, -1, 0) : facade(b, x0, zFar, 1, 0);
    for (let i = 0; i < 6; i++) for (let f = 0; f < 5; f++) {
      b.rand = (NIGHT_R() * 255) | 0;
      const tex = (i === 2 || i === 3) ? T.bayNight : pick([T.bayLouver, T.bayGrille, T.plaster, T.bayNight]);
      F.panel(i * 4, i * 4 + 4, f * FH, (f + 1) * FH, 0, tex, wallTone);
    }
    b.rand = 255;
    for (let f = 1; f <= 5; f++) F.box(0, BW, f * FH - 0.06, f * FH + 0.06, 0, 0.1, T.plaster, [225, 220, 208], { m: 3 });
  }
  /* หลังคากระเบื้อง */
  {
    const yE = BH + 0.02, yR = BH + 3.55, ex0 = x0 - 0.7, ex1 = x1 + 0.7;
    const zE = zEnd + dir * 0.35, zF = zFar - dir * 0.6, zH = zFar + dir * 8;
    const len = Math.abs(zF - zE) / 3, sl = 13.3 / 3;
    const tint = pick([[232, 232, 236], [224, 220, 218], [236, 228, 224]]);
    b.quad([ex1, yE - 0.18, zE], [ex1, yE - 0.18, zF], [cx, yR, zH], [cx, yR, zE], T.roof, tint, { uv: [0, 0, len, sl] });
    b.quad([ex0, yE - 0.18, zF], [ex0, yE - 0.18, zE], [cx, yR, zE], [cx, yR, zH], T.roof, tint, { uv: [0, 0, len, sl] });
    b.tri([ex0, yE - 0.18, zF], [ex1, yE - 0.18, zF], [cx, yR, zH], T.roof, tint, { uv: [[0, 0], [8.5, 0], [4.25, -3]] });
    b.tube([cx, yR + 0.04, zE], [cx, yR + 0.04, zH], 0.13, 0.13, 5, T.white, [176, 92, 64]);
    for (const s of [ex0, ex1]) {
      b.tube([s, yR + 0.04 - 3.73, zF], [cx, yR + 0.04, zH], 0.11, 0.11, 5, T.white, [176, 92, 64]);
      b.box(Math.min(s, s + (s < cx ? 0.14 : -0.14)), yE - 0.36, Math.min(zE, zF), Math.max(s, s + (s < cx ? 0.14 : -0.14)), yE - 0.16, Math.max(zE, zF), T.white, [215, 210, 200]);
      b.tube([s, yE - 0.16, zE], [cx, yR + 0.02, zE], 0.1, 0.1, 5, T.white, [238, 236, 228]);
    }
    b.box(ex0, yE - 0.36, Math.min(zF, zF + dir * 0.14), ex1, yE - 0.16, Math.max(zF, zF + dir * 0.14), T.white, [215, 210, 200]);
    b.box(x0, BH - 0.02, z0 + 0.02, x1, BH, z1 - 0.02, T.cement, [120, 120, 116], { skip: 'nsewb', m: 4 });
  }
  solid(x0, zFar, x1, zEnd - dir * 2.4);
  occluders.push([x0, 0, z0, x1, BH + 2.5, z1]);
}

/* ---------- รถ ---------- */
function extrude(b, prof, hw, layer, col, flags, taper) {
  const n = prof.length, tz = y => taper ? taper(y) : hw;
  for (let i = 0; i < n; i++) {
    const p = prof[i], q = prof[(i + 1) % n];
    b.quad([p[0], p[1], tz(p[1])], [q[0], q[1], tz(q[1])], [q[0], q[1], -tz(q[1])], [p[0], p[1], -tz(p[1])], layer, col, { flags });
  }
  for (const s of [1, -1]) for (let i = 1; i < n - 1; i++)
    b.tri([prof[0][0], prof[0][1], s * tz(prof[0][1])], [prof[i][0], prof[i][1], s * tz(prof[i][1])], [prof[i + 1][0], prof[i + 1][1], s * tz(prof[i + 1][1])], layer, col, { flags });
}
const CAR_COLORS = [[196, 200, 205], [190, 194, 200], [236, 236, 232], [236, 236, 232], [46, 48, 52], [46, 48, 52], [112, 116, 122], [160, 40, 36], [40, 66, 120], [186, 172, 140]];
function carShape(b, type, col, col2) {
  const M = F_METAL, hw = 0.86, glassCol = [52, 66, 78];
  const tp = y => y > 1.0 ? hw - (y - 1.0) * 0.38 : hw;
  extrude(b, [[-2.18, 0.36], [2.05, 0.36], [2.2, 0.56], [2.16, 0.8], [1.55, 0.94], [-1.7, 1.0], [-2.18, 0.94]], hw, T.white, col, M);
  let roof;
  if (type === 'pickup') {
    roof = [[-0.45, 0.96], [1.35, 0.93], [0.6, 1.62], [-0.38, 1.64]];
    for (const s of [-1, 1]) b.box(-2.18, 0.95, s * hw - 0.05, -0.5, 1.2, s * hw + 0.05, T.white, col, { flags: M });
    b.box(-2.2, 0.95, -hw, -2.12, 1.2, hw, T.white, col, { flags: M });
  } else if (type === 'hatch') roof = [[-2.05, 0.96], [1.15, 0.93], [0.35, 1.5], [-1.75, 1.54]];
  else roof = [[-1.55, 0.98], [1.15, 0.93], [0.3, 1.45], [-0.85, 1.47]];
  extrude(b, roof, hw - 0.03, T.white, col2 || col, M, y => tp(y) - 0.03);
  /* กระจก */
  const a = roof[0], c = roof[1], d = roof[2], e = roof[3];
  const inset = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
  const g = [inset(a, d, 0.13), inset(c, e, 0.13), inset(d, a, 0.11), inset(e, c, 0.11)];
  for (const s of [1, -1]) {
    const z = y => s * (tp(y) - 0.015);
    const mid = (g[0][0] + g[1][0]) / 2;
    b.quad([g[0][0], g[0][1], z(g[0][1])], [mid - 0.05, g[0][1], z(g[0][1])], [mid - 0.05, g[3][1], z(g[3][1])], [g[3][0], g[3][1], z(g[3][1])], T.white, glassCol, { flags: M });
    b.quad([mid + 0.05, g[1][1], z(g[1][1])], [g[1][0], g[1][1], z(g[1][1])], [g[2][0], g[2][1], z(g[2][1])], [mid + 0.05, g[2][1], z(g[2][1])], T.white, glassCol, { flags: M });
  }
  for (const [lo, hi] of [[c, d], [a, e]]) {
    const out = lo === c ? 0.025 : -0.025;
    const p = inset(lo, hi, 0.14), q = inset(lo, hi, 0.9);
    b.quad([p[0] + out, p[1], tp(p[1]) - 0.14], [p[0] + out, p[1], -tp(p[1]) + 0.14], [q[0] + out, q[1], -tp(q[1]) + 0.14], [q[0] + out, q[1], tp(q[1]) - 0.14], T.white, glassCol, { flags: M });
  }
  for (const wx of [-1.42, 1.42]) for (const s of [-1, 1]) {
    b.tube([wx, 0.33, s * 0.66], [wx, 0.33, s * 0.9], 0.33, 0.33, 10, T.white, [28, 28, 30], { cap: true });
    b.tube([wx, 0.33, s * 0.88], [wx, 0.33, s * 0.915], 0.19, 0.19, 8, T.white, [178, 182, 188], { cap: true, flags: M });
  }
  for (const s of [-1, 1]) {
    b.box(2.14, 0.66, s * 0.66 - 0.16, 2.2, 0.8, s * 0.66 + 0.16, T.white, [250, 250, 232], { flags: M });
    b.box(-2.21, 0.74, s * 0.66 - 0.15, -2.16, 0.9, s * 0.66 + 0.15, T.white, [190, 30, 26], { flags: M });
    b.box(0.82, 0.98, s * 0.9 - 0.07, 1.0, 1.12, s * 0.9 + 0.07, T.white, col, { flags: M });
  }
  b.box(2.17, 0.46, -0.3, 2.22, 0.6, 0.3, T.white, [225, 225, 220]);
}
function car(x, z, yaw, type, col, noCol) {
  const b = B(x); b.at(x, 0, z, yaw); b.rand = 255;
  if (type === 'taxi') { carShape(b, 'sedan', [48, 140, 72], [246, 204, 40]); b.box(-0.35, 1.46, -0.22, 0.05, 1.66, 0.22, T.white, [255, 236, 120]); }
  else carShape(b, type, col || pick(CAR_COLORS));
  b.reset();
  if (!noCol) {
    const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
    const hx = c * 2.15 + s * 0.88, hz = s * 2.15 + c * 0.88;
    solid(x - hx, z - hz, x + hx, z + hz);
  }
}
const randCar = (x, z, yaw) => car(x, z, yaw, pick(['sedan', 'sedan', 'sedan', 'hatch', 'pickup', 'pickup']));

function motoShape(b, col) {
  for (const x of [-0.62, 0.64]) {
    b.tube([x, 0.28, -0.07], [x, 0.28, 0.07], 0.28, 0.28, 10, T.white, [26, 26, 28], { cap: true });
    b.tube([x, 0.28, -0.08], [x, 0.28, 0.08], 0.11, 0.11, 6, T.white, [150, 154, 160], { cap: true });
  }
  b.box(-0.55, 0.3, -0.15, 0.2, 0.6, 0.15, T.white, [45, 46, 50]);
  extrude(b, [[-0.75, 0.55], [-0.05, 0.5], [0.05, 0.78], [-0.72, 0.82]], 0.17, T.white, col, F_METAL);
  b.box(-0.68, 0.8, -0.14, 0.02, 0.89, 0.14, T.white, [24, 24, 26]);
  extrude(b, [[0.28, 0.35], [0.52, 0.4], [0.55, 0.95], [0.36, 1.02]], 0.17, T.white, col, F_METAL);
  b.box(0.0, 0.32, -0.16, 0.34, 0.4, 0.16, T.white, [40, 40, 42]);
  b.tube([0.64, 0.3, 0], [0.45, 1.0, 0], 0.045, 0.045, 5, T.white, [120, 122, 128]);
  b.tube([0.45, 1.05, -0.32], [0.45, 1.05, 0.32], 0.025, 0.025, 5, T.white, [40, 40, 42]);
  b.box(0.45, 0.92, -0.08, 0.56, 1.04, 0.08, T.white, [252, 250, 225], { flags: F_METAL });
}
function moto(x, z, yaw, col) { const b = B(x); b.at(x, 0, z, yaw); motoShape(b, col || pick([[180, 34, 34], [28, 30, 36], [34, 70, 160], [226, 226, 222], [30, 30, 34]])); b.reset(); post(x, z, 0.4); }

/* ---------- เสาไฟและสายไฟ ---------- */
function sag(a, c, drop, col) {
  const N = 8;
  let p = a;
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    const q = [lerp(a[0], c[0], t), lerp(a[1], c[1], t) - drop * 4 * t * (1 - t), lerp(a[2], c[2], t)];
    wires.push(p[0], p[1], p[2], q[0], q[1], q[2]);
    p = q;
  }
}
function pole(x, z, lamp, inward) {
  const b = B(x); b.reset();
  b.tube([x, 0, z], [x, 10.2, z], 0.19, 0.13, 8, T.cement, [218, 216, 208], { m: 3 });
  b.box(x - 0.07, 9.7, z - 0.9, x + 0.07, 9.84, z + 0.9, T.cement, [190, 188, 180]);
  b.box(x - 0.07, 8.8, z - 0.6, x + 0.07, 8.92, z + 0.6, T.cement, [190, 188, 180]);
  for (const dz of [-0.75, -0.3, 0.3, 0.75]) b.tube([x, 9.84, z + dz], [x, 10.02, z + dz], 0.05, 0.035, 5, T.white, [120, 80, 60]);
  for (let i = 0; i < 3; i++) b.tube([x, 7.1 - i * 0.28, z], [x, 7.2 - i * 0.28, z], 0.3, 0.3, 8, T.white, [36, 36, 38]);
  post(x, z, 0.25);
  if (lamp) {
    const lz = z + inward * 2.2;
    b.tube([x, 7.8, z], [x, 8.3, lz], 0.05, 0.05, 5, T.white, [160, 164, 168]);
    b.box(x - 0.16, 8.18, lz - 0.35, x + 0.16, 8.36, lz + 0.35, T.white, [168, 172, 176]);
    b.rand = 0; b.box(x - 0.12, 8.12, lz - 0.28, x + 0.12, 8.18, lz + 0.28, T.white, [255, 228, 170], { flags: F_GLOW }); b.rand = 255;
    lamps.push([x, 7.9, lz]);
  }
}
function transformer(x, z) {
  const b = B(x); b.reset();
  for (const dx of [-0.75, 0.75]) { b.tube([x + dx, 0, z], [x + dx, 9.4, z], 0.15, 0.11, 7, T.cement, [210, 208, 200], { m: 3 }); post(x + dx, z, 0.2); }
  b.box(x - 1.1, 5.2, z - 0.35, x + 1.1, 5.42, z + 0.35, T.cement, [186, 184, 176], { m: 2 });
  b.box(x - 1.0, 8.4, z - 0.08, x + 1.0, 8.55, z + 0.08, T.cement, [186, 184, 176]);
  b.box(x - 0.55, 5.42, z - 0.38, x + 0.55, 6.6, z + 0.38, T.white, [138, 148, 156], { flags: F_METAL });
  for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) b.box(x + i * 0.15 - 0.025, 5.5, z + s * 0.38, x + i * 0.15 + 0.025, 6.5, z + s * 0.52, T.white, [120, 130, 140]);
  for (const dx of [-0.3, 0, 0.3]) { b.tube([x + dx, 6.6, z], [x + dx, 6.92, z], 0.07, 0.05, 5, T.white, [100, 62, 44]); sag([x + dx, 6.92, z], [x + dx * 2.2, 8.5, z], -0.15); }
}

/* ---------- ต้นไม้ (ตำแหน่ง) ---------- */
function plant(t, x, z, s, y) { foliage.push({ t, x, y: y || 0, z, s: s || 1, yaw: R() * TAU, tint: 0.82 + R() * 0.34 }); }
function tree(t, x, z, s, trunk) { plant(t, x, z, s); if (trunk !== false) post(x, z, 0.28 * (s || 1)); }
const insideAny = (list, x, z, m) => list.some(r => x > r[0] - m && x < r[2] + m && z > r[1] - m && z < r[3] + m);
function scatterGrass(x0, z0, x1, z1, density, s0, s1, t) {
  const n = ((x1 - x0) * (z1 - z0) * density) | 0;
  for (let i = 0; i < n; i++) {
    const x = rr(x0, x1), z = rr(z0, z1);
    if (insideAny(paved, x, z, 0.15) || BUILDINGS.some(b => x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3)) continue;
    plant(t || 'tuft', x, z, rr(s0, s1));
  }
}

/* ---------- พื้น ถนน น้ำ ---------- */
function buildGround() {
  ground(-190, -140, 124, 57, -0.03, T.grass, WHITE, 3.5);
  ground(140, -140, 190, 57, -0.03, T.grass, [215, 225, 200], 3.5);
  ground(-190, 80, 190, 140, -0.03, T.grass, [220, 228, 205], 3.5);
  /* ตลิ่งคลอง */
  for (let x = -190; x < 190; x += 10) {
    const b = B(x + 5); b.reset();
    if (x < 124) b.quad([x, -1.1, 57.6], [x + 10, -1.1, 57.6], [x + 10, -0.03, 57], [x, -0.03, 57], T.dirt, [150, 140, 110], { uv: [0, 0, 3, 0.5] });
    b.quad([x + 10, -1.1, 79.4], [x, -1.1, 79.4], [x, -0.03, 80], [x + 10, -0.03, 80], T.dirt, [150, 140, 110], { uv: [0, 0, 3, 0.5] });
  }
  for (let z = -140; z < 57; z += 10) {
    const z2 = Math.min(z + 10, 57);
    B(124).reset().quad([124.6, -1.1, z2], [124.6, -1.1, z], [124, -0.03, z], [124, -0.03, z2], T.dirt, [150, 140, 110], { uv: [0, 0, 3, 0.5] });
    B(140).reset().quad([139.4, -1.1, z], [139.4, -1.1, z2], [140, -0.03, z2], [140, -0.03, z], T.dirt, [150, 140, 110], { uv: [0, 0, 3, 0.5] });
  }
  /* ถนนกลางหมู่บ้าน */
  road(-62, ZE, 108.8, ZW, T.concrete);
  road(-62, -41, -46.7, ZE, T.concrete);            // ลานจอดข้างตึก 1
  road(-78, ZW, -58.6, 42, T.concrete);             // ลานจอดข้างตึก 10
  road(-78, 2, -62, ZW, T.concrete);
  road(108.8, -41, 121, 42, T.concrete, 0.01, [235, 232, 224]);
  road(95, -41, 108.8, ZE, T.concrete, 0.012);
  road(-108, -44, -46.7, -33.5, T.concrete, 0.016); // ทางเข้า
  /* ทางเดินรอบตึก + ช่องระหว่างตึก */
  for (const bd of BUILDINGS) {
    for (const [a, c] of [[bd.x0 - 0.9, bd.x0], [bd.x1, bd.x1 + 0.9]]) road(a, bd.z0, c, bd.z1, T.slab, 0.018, [205, 202, 192], 2);
    road(bd.x0 - 0.9, Math.min(bd.zFar, bd.zFar - bd.dir * 1.6), bd.x1 + 0.9, Math.max(bd.zFar, bd.zFar - bd.dir * 1.6), T.slab, 0.017, [190, 188, 178], 2);
  }
  for (const row of ['e', 'w']) {
    const list = BUILDINGS.filter(b => b.row === row).sort((a, b) => a.cx - b.cx);
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i].x1 + 0.9, c = list[i + 1].x0 - 0.9;
      if (c - a > 8) continue;
      const z0 = list[i].z0, z1 = list[i].z1;
      ground(a, z0, c, z1, 0.0, T.dirt, [205, 205, 180], 3);
      const mz = list[i].zEnd;
      road(a, Math.min(mz, mz - list[i].dir * 5), c, Math.max(mz, mz - list[i].dir * 5), T.concrete, 0.014, [214, 210, 200]);
    }
  }
  /* เส้นเหลือง */
  const Y = [255, 196, 30];
  for (const z of [-3.1, 4.9]) ground(-58, z, 108, z + 0.13, 0.024, T.white, Y);
  for (let x = -44; x < 106; x += 2.7) ground(x, -7.9, x + 0.1, -3.1, 0.025, T.white, Y);
  for (let z = -39; z < -9; z += 2.7) ground(-51.6, z, -47, z + 0.1, 0.025, T.white, Y);
  for (let z = 10; z < 41; z += 2.7) ground(-77.6, z, -72.6, z + 0.1, 0.025, T.white, Y);
  for (let x = 24.6; x < 55; x += 2.7) ground(x, 8.2, x + 0.1, 12.8, 0.025, T.white, Y);
  for (let z = -34; z < 38; z += 2.7) ground(116.2, z, 121, z + 0.1, 0.025, T.white, Y);
  /* บริเวณร้านชำ สนาม */
  road(23.8, ZW, 55.4, 13.4, T.concrete, 0.02);
  road(23.8, 13.4, 55.4, 27, T.slab, 0.012, [210, 204, 190], 2.4);
  road(31, 28, 52, 41.5, T.court, 0.02, WHITE, 4);
  const L = [235, 240, 240];
  for (const z of [28.4, 41.0]) ground(31.4, z, 51.6, z + 0.12, 0.03, T.white, L);
  for (const x of [31.4, 41.4, 51.48]) ground(x, 28.4, x + 0.12, 41.1, 0.03, T.white, L);
  /* ลานนิติ */
  road(-100, -30, -74, -2, T.paver, 0.022, [228, 220, 205], 2.5);
  /* ถนนใหญ่ */
  road(-136, -140, -132, 140, T.paver, 0.04, WHITE, 2.5);
  road(-132, -140, -112, 140, T.asphalt, 0.02, WHITE, 5);
  road(-112, -140, -108, 140, T.paver, 0.04, WHITE, 2.5);
  for (const x of [-127.2, -117]) for (let z = -138; z < 138; z += 7) ground(x, z, x + 0.15, z + 3.2, 0.03, T.white, [225, 225, 218]);
  for (const x of [-131.4, -122.9, -121.0, -112.7]) ground(x, -140, x + 0.14, 140, 0.03, T.white, x < -122 || x > -121.5 ? [230, 228, 215] : [255, 196, 30]);
  for (let z = -140; z < 140; z += 5) {
    const b = B(-122); b.reset();
    b.box(-122.8, 0, z, -121.1, 0.3, z + 4.98, T.cement, (z / 5) & 1 ? [255, 255, 250] : [200, 70, 60], { skip: 'tb', m: 2 });
  }
  ground(-122.8, -140, -121.1, 140, 0.28, T.grass, WHITE, 3);
  /* ทุ่งนา/ผักฝั่งตะวันออก */
  ground(-90, -112, 122, -56, 0.0, T.field, WHITE, 9);
  ground(-105, -50, -62, -45.6, 0.0, T.field, [220, 230, 200], 7);
  /* ร่องน้ำในนา */
  for (const [z, w] of [[-74, 9], [-96, 4]]) ground(-60, z, 112, z + w, 0.03, T.white, [62, 88, 62]);
}

/* ---------- จุดประชาสัมพันธ์ (นิติ) ป้อมหน้า ศาลพระภูมิ ป้ายหมู่บ้าน ---------- */
function officeArea() {
  const b = B(-86); b.reset(); b.rand = 255;
  const x0 = -96, x1 = -79, z0 = -22, z1 = -6, h = 3.6;
  const cream = [250, 232, 190], tan = [214, 160, 105];
  b.box(x0, 0, z0, x1, h, z1, T.plaster, cream, { m: 3, skip: 'tb' });
  b.box(x0 - 0.05, 0, z0 - 0.05, x1 + 0.05, 1.15, z1 + 0.05, T.cream, tan, { m: 2.5, skip: 'tb' });
  b.box(x0 - 0.12, 3.15, z0 - 0.12, x1 + 0.12, h, z1 + 0.12, T.plaster, [244, 240, 228], { m: 3 });
  const F = facade(b, x1, z0, -1, 0);  // หน้าหันทิศตะวันออก (-Z)
  for (const u of [1.0, 3.8, 11.2, 14.0]) {
    b.rand = 60 + u * 5;
    F.panel(u, u + 2.1, 0.75, 2.95, 0.07, T.shutter);
    F.box(u - 0.1, u + 2.2, 2.95, 3.08, 0, 0.18, T.plaster, [240, 236, 224]);
    for (let k = 0; k <= 8; k++) F.box(u + k * 0.26, u + k * 0.26 + 0.05, 0.3, 1.25, 0.14, 0.19, T.white, [134, 104, 168]);
    F.box(u - 0.05, u + 2.18, 1.22, 1.3, 0.12, 0.2, T.white, [134, 104, 168]);
  }
  b.rand = 255;
  F.panel(6.9, 10.1, 0.5, 3.0, 0.07, T.shutter);
  F.panel(5.9, 11.1, 3.65, 4.55, 4.06, T.white, WHITE, SIGN.office, F_SIGN);
  /* มุขหน้า */
  F.box(5.4, 11.6, 3.5, 3.7, 0, 4.0, T.plaster, [248, 244, 232], { m: 3 });
  F.box(5.6, 11.4, 3.7, 4.6, 3.6, 4.04, T.plaster, [248, 244, 232], { m: 3 });
  for (const u of [5.9, 7.1, 9.9, 11.1]) {
    F.box(u - 0.2, u + 0.2, 0, 1.1, 3.4, 3.8, T.cream, tan);
    F.box(u - 0.14, u + 0.14, 1.1, 3.5, 3.46, 3.74, T.plaster, [250, 246, 236]);
    const p = F.P(u, 0, 3.6); post(p[0], p[2], 0.24);
  }
  for (let i = 0; i < 3; i++) F.box(7.4, 9.6, 0, 0.45 - i * 0.14, 3.0 + i * 0.45, 3.45 + i * 0.45, T.paver, [230, 170, 150], { m: 1.5 });
  F.box(5.6, 11.4, 0, 0.45, 0, 3.0, T.slab, [220, 214, 200], { m: 2 });
  for (const u of [7.2, 9.8]) { b.tube(F.P(u, 1.3, 3.2), F.P(u, 0.85, 4.6), 0.03, 0.03, 5, T.white, [150, 154, 160]); b.tube(F.P(u, 0, 4.6), F.P(u, 0.85, 4.6), 0.03, 0.03, 4, T.white, [150, 154, 160]); b.tube(F.P(u, 0.4, 3.2), F.P(u, 1.3, 3.2), 0.03, 0.03, 4, T.white, [150, 154, 160]); }
  /* หลังคาปั้นหยาสีแดง */
  hipRoof(b, x0 - 0.9, z0 - 0.9, x1 + 0.9, z1 + 0.9, h - 0.05, 2.3);
  solid(x0, z0, x1, z1);
  solid(-90.2, -25, -84.8, -22);
  occluders.push([x0, 0, z0, x1, 5, z1]);
  lamps.push([-87.5, 3.2, -24.6]);

  /* ป้อมหน้าทางเข้า = ห้องน้ำ */
  {
    const bx0 = -100.4, bx1 = -97.6, bz0 = -32.4, bz1 = -29.6;
    b.box(bx0, 0, bz0, bx1, 2.6, bz1, T.plaster, [246, 234, 204], { m: 2.5, skip: 'tb' });
    b.box(bx0 - 0.06, 0, bz0 - 0.06, bx1 + 0.06, 0.9, bz1 + 0.06, T.cream, tan, { m: 2, skip: 'b' });
    const Fb = facade(b, bx1, bz0, -1, 0);
    Fb.panel(0.35, 1.35, 0.05, 2.15, 0.08, T.door, [160, 150, 140]);
    Fb.panel(1.6, 2.6, 1.2, 2.0, 0.03, T.bayLouver, WHITE, [0.2, 0.27, 0.8, 0.7]);
    Fb.panel(0.55, 2.25, 2.14, 2.55, 0.12, T.white, WHITE, SIGN.toilet, F_SIGN);
    hipRoof(b, bx0 - 0.8, bz0 - 0.9, bx1 + 0.8, bz1 + 0.8, 2.6, 1.15);
    solid(bx0, bz0, bx1, bz1);
  }
  /* ป้ายหมู่บ้าน */
  {
    const sx = -104.5, sz = -30.2;
    for (const dz of [-1.0, 1.0]) b.tube([sx, 0, sz + dz], [sx, 5.0, sz + dz], 0.07, 0.07, 6, T.white, [120, 128, 140]);
    for (const [y, d] of [[0.5, 1], [1.0, -1]]) b.tube([sx, y, sz - d], [sx, y + 0.5, sz + d], 0.04, 0.04, 4, T.white, [120, 128, 140]);
    b.box(sx - 0.07, 1.5, sz - 1.22, sx + 0.07, 5.12, sz + 1.22, T.white, [110, 118, 132]);
    facade(b, sx - 0.085, sz - 1.15, 0, 1).panel(0, 2.3, 1.58, 5.04, 0, T.white, WHITE, SIGN.village, F_SIGN);
    facade(b, sx + 0.085, sz + 1.15, 0, -1).panel(0, 2.3, 1.58, 5.04, 0, T.white, WHITE, SIGN.village, F_SIGN);
    solid(sx - 0.2, sz - 1.2, sx + 0.2, sz + 1.2);
  }
  /* ศาลพระภูมิ */
  for (const [sx, sz, s] of [[-74.8, -24.5, 1], [-74.6, -20.6, 0.8]]) {
    const gold = [236, 182, 56];
    b.box(sx - 0.8 * s, 0, sz - 0.8 * s, sx + 0.8 * s, 0.3, sz + 0.8 * s, T.tiles, [235, 225, 210], { m: 1 });
    b.tube([sx, 0.3, sz], [sx, 1.3 * s, sz], 0.16 * s, 0.13 * s, 8, T.white, [240, 236, 224]);
    b.box(sx - 0.55 * s, 1.3 * s, sz - 0.55 * s, sx + 0.55 * s, 1.45 * s, sz + 0.55 * s, T.white, gold, { flags: F_METAL });
    b.box(sx - 0.32 * s, 1.45 * s, sz - 0.3 * s, sx + 0.32 * s, 2.0 * s, sz + 0.3 * s, T.white, [190, 60, 40]);
    b.box(sx - 0.34 * s, 1.55 * s, sz - 0.12 * s, sx - 0.3 * s, 1.9 * s, sz + 0.12 * s, T.white, [40, 20, 10]);
    b.tube([sx, 2.0 * s, sz], [sx, 2.35 * s, sz], 0.62 * s, 0.24 * s, 4, T.white, gold, { flags: F_METAL });
    b.tube([sx, 2.35 * s, sz], [sx, 3.05 * s, sz], 0.3 * s, 0.01, 4, T.white, gold, { flags: F_METAL });
    for (let k = 0; k < 7; k++) b.ball(sx - 0.55 * s, 1.36 * s, sz - 0.45 * s + k * 0.15 * s, 0.06, 0.06, 0.06, 6, 4, T.white, k & 1 ? [255, 214, 40] : [240, 120, 30]);
    post(sx, sz, 0.7 * s);
  }
  /* ถังขยะเขียวและรถเข็นของเก่า */
  dumpster(-68, -32.6, 0, [52, 140, 70]);
  const c = B(-63); c.reset();
  c.box(-64.6, 0.55, -33.3, -62.4, 0.7, -32.2, T.wood, [200, 170, 140], { m: 1.5 });
  for (const x of [-64.1, -62.9]) for (const z of [-33.35, -32.15]) c.tube([x, 0.36, z - 0.04], [x, 0.36, z + 0.04], 0.36, 0.36, 10, T.white, [40, 40, 42], { cap: true });
  for (let i = 0; i < 9; i++) c.box(-64.4 + R() * 1.5, 0.7, -33.1 + R() * 0.5, -63.8 + R() * 1.5, 0.9 + R() * 0.4, -32.7 + R() * 0.5, T.white, pick([[60, 110, 190], [220, 220, 210], [200, 150, 90], [180, 60, 50]]));
  solid(-64.8, -33.5, -62.2, -32);

  /* สวนหน้านิติ */
  for (let x = -96; x <= -78; x += 0.9) if (x < -91 || x > -84) plant('hedge', x, -24.4, rr(0.85, 1.05));
  for (const [x, z] of [[-93.5, -26.6], [-82.2, -26.4], [-78, -27], [-95.5, -27.5]]) tree('palm', x, z, rr(0.85, 1.05));
  for (const [x, z] of [[-76.5, -15], [-76, -6], [-97.8, -12], [-98.5, -22]]) tree('mid', x, z, rr(0.8, 1.05));
  for (let i = 0; i < 26; i++) plant(R() < 0.4 ? 'hedge' : 'bush', rr(-78, -74), rr(-18, -3), rr(0.6, 1.1));
}
function hipRoof(b, x0, z0, x1, z1, y, h) {
  const w = x1 - x0, d = z1 - z0, red = [228, 160, 140];
  const inset = Math.min(w, d) / 2;
  const alongX = w >= d;
  const r0 = alongX ? [x0 + inset, y + h, (z0 + z1) / 2] : [(x0 + x1) / 2, y + h, z0 + inset];
  const r1 = alongX ? [x1 - inset, y + h, (z0 + z1) / 2] : [(x0 + x1) / 2, y + h, z1 - inset];
  const A = [x0, y, z0], Bq = [x1, y, z0], C = [x1, y, z1], D = [x0, y, z1];
  const uvq = L => ({ uv: [0, 0, L / 2.4, 2] });
  if (alongX) {
    b.quad(D, C, r1, r0, T.roof, red, uvq(w)); b.quad(Bq, A, r0, r1, T.roof, red, uvq(w));
    b.tri(A, D, r0, T.roof, red, { uv: [[0, 2], [d / 2.4, 2], [d / 4.8, 0]] }); b.tri(C, Bq, r1, T.roof, red, { uv: [[0, 2], [d / 2.4, 2], [d / 4.8, 0]] });
  } else {
    b.quad(C, Bq, r0, r1, T.roof, red, uvq(d)); b.quad(A, D, r1, r0, T.roof, red, uvq(d));
    b.tri(Bq, A, r0, T.roof, red, { uv: [[0, 2], [w / 2.4, 2], [w / 4.8, 0]] }); b.tri(D, C, r1, T.roof, red, { uv: [[0, 2], [w / 2.4, 2], [w / 4.8, 0]] });
  }
  b.box(x0, y - 0.14, z0, x1, y, z1, T.white, [232, 226, 212], { skip: 't' });
  b.tube(r0, r1, 0.09, 0.09, 5, T.white, [160, 74, 52]);
  for (const [c, r] of [[A, r0], [D, alongX ? r0 : r1], [Bq, alongX ? r1 : r0], [C, r1]]) b.tube(c, r, 0.07, 0.07, 4, T.white, [160, 74, 52]);
}
function dumpster(x, z, yaw, col) {
  const b = B(x); b.at(x, 0, z, yaw);
  extrude(b, [[-1.1, 0.15], [1.1, 0.15], [1.55, 1.25], [-1.55, 1.25]], 0.75, T.corrugated, col);
  b.box(-1.55, 1.25, -0.8, 1.55, 1.34, 0.8, T.white, shade(col, 0.8));
  b.quad([-1.5, 1.35, 0.02], [0, 1.35, 0.02], [-0.2, 2.0, -0.75], [-1.5, 2.0, -0.75], T.white, col);
  b.reset();
  solid(x - 1.6, z - 0.85, x + 1.6, z + 0.85);
}

/* ---------- ร้านชำ สนามเด็กเล่น สนามบอล ---------- */
function shopArea() {
  const b = B(31); b.reset();
  const x0 = 26.4, x1 = 37.6, z0 = 15.2, z1 = 23.5;
  for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [z0 - 1.4, z0 + 2.8, z1]) {
    if (x === (x0 + x1) / 2 && z < z1) continue;
    b.tube([x, 0, z], [x, z < z0 ? 3.15 : z < z1 ? 3.4 : 3.45, z], 0.07, 0.07, 6, T.white, [90, 100, 112]);
    post(x, z, 0.12);
  }
  b.quad([x0 - 0.5, 3.15, z0 - 1.8], [x1 + 0.5, 3.15, z0 - 1.8], [x1 + 0.5, 3.9, 19], [x0 - 0.5, 3.9, 19], T.corrugated, [225, 232, 236], { uv: [0, 0, 5, 1.6] });
  b.quad([x1 + 0.5, 3.35, z1 + 0.4], [x0 - 0.5, 3.35, z1 + 0.4], [x0 - 0.5, 3.9, 19], [x1 + 0.5, 3.9, 19], T.corrugated, [190, 196, 200], { uv: [0, 0, 5, 1.4] });
  /* ผนังหลัง+ข้าง */
  b.box(x0, 0, z1 - 0.15, x1, 3.05, z1, T.corrugated, [200, 205, 208], { m: 2.4 });
  b.box(x0, 0, 17.5, x0 + 0.12, 2.9, z1, T.corrugated, [200, 205, 208], { m: 2.4 });
  b.box(x1 - 0.12, 0, 19, x1, 2.9, z1, T.corrugated, [200, 205, 208], { m: 2.4 });
  solid(x0, z1 - 0.2, x1, z1); solid(x0, 17.5, x0 + 0.15, z1); solid(x1 - 0.15, 19, x1, z1);
  const F = facade(b, x1, z1 - 0.2, -1, 0);
  b.rand = 20;
  F.panel(0.4, 3.9, 0.1, 2.4, 0.04, T.shelves); F.panel(4.1, 7.6, 0.1, 2.4, 0.04, T.shelves); F.panel(7.8, 10.8, 0.1, 2.4, 0.04, T.shelves);
  /* เคาน์เตอร์ */
  b.box(29.2, 0, 17.4, 34.2, 0.95, 18.2, T.wood, WHITE, { m: 1.5 });
  solid(29.2, 17.4, 34.2, 18.2);
  for (let i = 0; i < 22; i++) { const x = 29.4 + i * 0.22; b.tube([x, 0.95, 17.6], [x, 1.14 + R() * 0.14, 17.6], 0.07, 0.05, 6, T.white, pick([[210, 60, 50], [240, 180, 40], [60, 130, 200], [80, 160, 90], [240, 240, 232]]), { cap: true }); }
  /* ตู้แช่ ชั้นขนม */
  b.box(35.0, 0, 15.6, 36.6, 1.85, 16.4, T.white, [205, 52, 44], { flags: F_METAL });
  b.rand = 0; b.quad([36.45, 0.3, 15.58], [35.15, 0.3, 15.58], [35.15, 1.55, 15.58], [36.45, 1.55, 15.58], T.shelves, [200, 230, 255], { flags: F_GLOW }); b.rand = 255;
  solid(35, 15.6, 36.6, 16.4);
  b.box(26.7, 0, 15.5, 28.3, 1.5, 16.0, T.shelves, WHITE, { m: 1.6 });
  solid(26.7, 15.5, 28.3, 16);
  /* ป้าย */
  const Ff = facade(b, x1, z0 - 1.82, -1, 0);
  Ff.panel(0.3, 6.3, 3.05, 4.2, 0.02, T.white, WHITE, SIGN.shop, F_SIGN);
  Ff.panel(6.6, 11.2, 2.95, 4.05, 0.02, T.white, WHITE, SIGN.ads, F_SIGN);
  for (let i = 0; i < 16; i++) { const x = 27 + i * 0.62; b.box(x, 2.4 + R() * 0.2, z0 - 1.2, x + 0.3, 2.95, z0 - 1.17, T.white, pick([[220, 60, 60], [250, 190, 40], [80, 150, 90], [70, 130, 210], [240, 240, 240]])); }
  lamps.push([31.5, 2.7, 16]);
  /* โต๊ะหน้าร้าน */
  for (const [x, z] of [[24.9, 17], [24.9, 20.5]]) { table(x, z, 0.55); }
  /* กระถาง */
  for (let i = 0; i < 9; i++) { const x = 38.2 + R() * 0.8, z = 15 + i * 0.85; b.tube([x, 0, z], [x, 0.4, z], 0.2, 0.28, 8, T.white, [164, 94, 60], { cap: true }); plant('bush', x, z, rr(0.35, 0.6), 0.3); }

  /* สนามเด็กเล่น */
  const p = B(43); p.reset();
  const Yel = [250, 196, 30], Blue = [36, 108, 200], Red = [212, 60, 48], Grn = [56, 150, 84];
  for (const x of [42, 43.8]) for (const z of [18, 19.8]) p.tube([x, 0, z], [x, 2.9, z], 0.07, 0.07, 6, T.white, Blue);
  p.box(41.9, 1.35, 17.9, 43.9, 1.5, 19.9, T.wood, [255, 214, 130], { m: 1 });
  hipRoof(p, 41.7, 17.7, 44.1, 20.1, 2.9, 0.9);
  for (const dx of [-0.35, 0.35]) {
    p.quad([43.9, 1.45, 18.9 + dx - 0.03], [46.6, 0.3, 18.9 + dx - 0.03], [46.6, 0.55, 18.9 + dx + 0.03], [43.9, 1.75, 18.9 + dx + 0.03], T.white, Yel);
  }
  p.quad([43.9, 1.48, 19.25], [46.6, 0.33, 19.25], [46.6, 0.33, 18.55], [43.9, 1.48, 18.55], T.white, Blue, { flags: F_METAL });
  for (let i = 0; i < 5; i++) p.box(40.8 + i * 0.22, 0.2 + i * 0.27, 18.4, 41.0 + i * 0.22, 0.26 + i * 0.27, 19.4, T.white, Red);
  solid(40.8, 17.8, 46.6, 20.1);
  /* ชิงช้า */
  for (const x of [48.4, 52]) { p.tube([x, 0, 17.2], [x, 2.5, 18], 0.06, 0.06, 6, T.white, Grn); p.tube([x, 0, 18.8], [x, 2.5, 18], 0.06, 0.06, 6, T.white, Grn); }
  p.tube([48.4, 2.5, 18], [52, 2.5, 18], 0.06, 0.06, 6, T.white, Grn);
  for (const x of [49.5, 51]) { for (const dx of [-0.25, 0.25]) p.tube([x + dx, 2.5, 18], [x + dx, 0.6, 18], 0.012, 0.012, 3, T.white, [70, 70, 74]); p.box(x - 0.3, 0.55, 17.85, x + 0.3, 0.62, 18.15, T.white, Red); }
  solid(48.3, 17.4, 52.1, 18.6);
  /* รั้วตาข่ายรอบสนาม */
  const fence = (ax, az, cx, cz, h) => {
    const len = Math.hypot(cx - ax, cz - az), n = Math.ceil(len / 3);
    for (let i = 0; i <= n; i++) { const x = lerp(ax, cx, i / n), z = lerp(az, cz, i / n); B(x).reset().tube([x, 0, z], [x, h, z], 0.05, 0.05, 5, T.white, [140, 148, 154]); }
    const c = B((ax + cx) / 2); c.reset();
    c.quad([ax, 0.05, az], [cx, 0.05, cz], [cx, h, cz], [ax, h, az], T.chain, WHITE, { uv: [0, 0, len / 0.8, h / 0.8], flags: F_CUT });
    c.tube([ax, h, az], [cx, h, cz], 0.04, 0.04, 4, T.white, [140, 148, 154]);
    solid(ax, az, cx === ax ? ax + 0.1 : cx, cz === az ? az + 0.1 : cz);
  };
  fence(30.5, 27.5, 36, 27.5, 3); fence(39, 27.5, 52.5, 27.5, 3); fence(30.5, 42, 52.5, 42, 3); fence(30.5, 27.5, 30.5, 42, 3); fence(52.5, 27.5, 52.5, 42, 3);
  for (const [x, s] of [[31.8, 1], [51.2, -1]]) {
    const g = B(x); g.reset();
    for (const z of [33, 36.5]) g.tube([x, 0, z], [x, 2, z], 0.06, 0.06, 6, T.white, [240, 240, 236]);
    g.tube([x, 2, 33], [x, 2, 36.5], 0.06, 0.06, 6, T.white, [240, 240, 236]);
    g.quad([x - s * 0.7, 0, 33], [x - s * 0.7, 0, 36.5], [x - s * 0.7, 2, 36.5], [x - s * 0.7, 2, 33], T.chain, [240, 240, 240], { uv: [0, 0, 8, 4], flags: F_CUT });
    post(x, 33, 0.1); post(x, 36.5, 0.1);
  }
  for (const [x, z] of [[24.8, 26], [24.8, 33], [25, 39], [54.6, 27], [54.4, 36]]) tree('mid', x, z, rr(0.8, 1.1));
}

/* ---------- แผงลูกชิ้นปิ้ง ---------- */
function stall(x, z) {
  const b = B(x); b.reset();
  b.box(x - 1.5, 0, z - 0.45, x + 1.5, 0.82, z + 0.45, T.cloth, WHITE, { m: 1.2 });
  b.box(x - 1.55, 0.82, z - 0.5, x + 1.55, 0.86, z + 0.5, T.white, [225, 225, 220]);
  for (let i = 0; i < 30; i++) {
    const sx = x - 1.35 + i * 0.075;
    b.tube([sx, 0.9, z + 0.3], [sx, 0.9, z - 0.25], 0.008, 0.008, 3, T.wood, [255, 235, 190]);
    for (let k = 0; k < 4; k++) b.ball(sx, 0.905, z + 0.2 - k * 0.11, 0.032, 0.032, 0.05, 5, 3, T.white, i < 14 ? [196, 104, 52] : [232, 160, 130]);
  }
  b.box(x + 0.95, 0.86, z - 0.3, x + 1.4, 1.02, z + 0.3, T.white, [60, 160, 90]);
  b.box(x - 1.5, 0.86, z - 0.45, x - 1.05, 1.1, z - 0.1, T.white, [240, 244, 250]);
  b.box(x - 2.4, 0, z - 0.4, x - 1.8, 1.0, z + 0.3, T.white, [230, 232, 232], { flags: F_METAL });
  b.tube([x + 0.2, 0, z - 0.7], [x + 0.2, 2.35, z - 0.7], 0.035, 0.035, 5, T.white, [180, 184, 188]);
  for (let i = 0; i < 10; i++) {
    const a0 = i / 10 * TAU, a1 = (i + 1) / 10 * TAU, col = i & 1 ? [228, 62, 52] : [248, 244, 232];
    b.tri([x + 0.2 + Math.cos(a0) * 1.7, 2.05, z - 0.3 + Math.sin(a0) * 1.4], [x + 0.2 + Math.cos(a1) * 1.7, 2.05, z - 0.3 + Math.sin(a1) * 1.4], [x + 0.2, 2.55, z - 0.3], T.white, col);
  }
  facade(b, x + 1.0, z + 0.47, -1, 0); // ป้ายหันหน้าถนน
  facade(b, x - 1.0, z + 0.47, 1, 0).panel(0, 2.0, 0.12, 0.72, 0.03, T.white, WHITE, SIGN.skewer, F_SIGN);
  solid(x - 2.4, z - 0.5, x + 1.55, z + 0.5);
}

function table(x, z, k) {
  const b = B(x); b.reset(); k = k || 1;
  b.box(x - 1.1 * k, 0.72, z - 1.1 * k, x + 1.1 * k, 0.82, z + 1.1 * k, T.wood, WHITE, { m: 1.2 });
  for (const dx of [-0.95, 0.95]) for (const dz of [-0.95, 0.95]) b.box(x + dx * k - 0.05, 0, z + dz * k - 0.05, x + dx * k + 0.05, 0.72, z + dz * k + 0.05, T.wood, [170, 150, 130]);
  for (const s of [-1, 1]) {
    b.box(x - 1.0 * k, 0.4, z + s * 1.55 * k - 0.2, x + 1.0 * k, 0.48, z + s * 1.55 * k + 0.2, T.cement, [235, 232, 222], { m: 1.5 });
    for (const dx of [-0.75, 0.75]) b.box(x + dx * k - 0.1, 0, z + s * 1.55 * k - 0.15, x + dx * k + 0.1, 0.4, z + s * 1.55 * k + 0.15, T.cement, [215, 212, 202]);
    solid(x - 1.0 * k, z + s * 1.55 * k - 0.22, x + 1.0 * k, z + s * 1.55 * k + 0.22);
  }
  solid(x - 1.1 * k, z - 1.1 * k, x + 1.1 * k, z + 1.1 * k);
}

/* ---------- บ่อบำบัดน้ำเสีย ---------- */
function pondArea() {
  const x0 = -102, x1 = -83, z0 = 13, z1 = 42;
  const b = B(-92); b.reset();
  paved.push([x0, z0, x1, z1]);
  for (const [a, c, d, e] of [[x0 - 0.5, z0 - 0.5, x1 + 0.5, z0], [x0 - 0.5, z1, x1 + 0.5, z1 + 0.5], [x0 - 0.5, z0, x0, z1], [x1, z0, x1 + 0.5, z1]]) b.box(a, 0, c, d, 0.45, e, T.cement, WHITE, { m: 2 });
  b.box(-93, 0, z0, -92.4, 0.5, z1, T.cement, [220, 218, 206], { m: 2 });
  for (const z of [20, 30]) { b.tube([x0 - 0.4, 0.55, z], [x1 + 0.4, 0.55, z], 0.11, 0.11, 7, T.white, [90, 130, 170]); b.box(-96.5, 0.2, z - 0.8, -95, 0.9, z + 0.8, T.white, [110, 120, 130], { flags: F_METAL }); }
  solid(x0 - 0.5, z0 - 0.5, x1 + 0.5, z1 + 0.5);
  const F = facade(b, x0 + 14, z0 - 1.6, -1, 0);
  F.panel(0, 2.7, 0.7, 1.6, 0.04, T.white, WHITE, SIGN.pond, F_SIGN);
  F.box(0.15, 0.25, 0, 1.6, -0.02, 0.02, T.white, [130, 134, 140]); F.box(2.45, 2.55, 0, 1.6, -0.02, 0.02, T.white, [130, 134, 140]);
  for (let i = 0; i < 46; i++) plant(pick(['bush', 'bush', 'banana', 'tuft']), R() < 0.5 ? rr(-107, -103) : rr(-82, -79), rr(8, 46), rr(0.6, 1.2));
  for (let i = 0; i < 90; i++) plant('tuft', rr(x0 + 0.5, x0 + 6), rr(z0 + 0.5, z1 - 0.5), rr(0.6, 1.3), 0.02);
  /* จอกแหนและกอผักตบ */
  for (let k = 0; k < 16; k++) {
    const cx = rr(x0 + 1, x1 - 1), cz = rr(z0 + 1, z1 - 1);
    for (let i = 0; i < 9; i++) plant('bush', clamp(cx + rr(-1.6, 1.6), x0 + 0.5, x1 - 0.5), clamp(cz + rr(-1.6, 1.6), z0 + 0.5, z1 - 0.5), rr(0.25, 0.5), -0.12);
  }
  for (let i = 0; i < 14; i++) tree(pick(['mid', 'banana', 'big']), rr(-106, -80), R() < 0.5 ? rr(4, 9) : rr(45, 51), rr(0.7, 1), true);
}

/* ---------- สิ่งรอบนอกหมู่บ้าน ---------- */
function house(x, z, w, d, h, wall, roofCol) {
  const b = B(x); b.reset(); b.rand = (R() * 255) | 0;
  b.box(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, R() < 0.5 ? T.wood : T.plaster, wall, { m: 3, skip: 'b' });
  const yr = h + Math.min(w, d) * 0.28;
  b.quad([x - w / 2 - 0.5, h - 0.1, z + d / 2 + 0.5], [x + w / 2 + 0.5, h - 0.1, z + d / 2 + 0.5], [x + w / 2 + 0.5, yr, z], [x - w / 2 - 0.5, yr, z], T.corrugated, roofCol, { uv: [0, 0, w / 2.5, 2] });
  b.quad([x + w / 2 + 0.5, h - 0.1, z - d / 2 - 0.5], [x - w / 2 - 0.5, h - 0.1, z - d / 2 - 0.5], [x - w / 2 - 0.5, yr, z], [x + w / 2 + 0.5, yr, z], T.corrugated, roofCol, { uv: [0, 0, w / 2.5, 2] });
  for (const s of [-1, 1]) b.tri([x + s * w / 2, h, z - d / 2], [x + s * w / 2, h, z + d / 2], [x + s * w / 2, yr - 0.1, z], T.wood, wall);
  for (let i = -w / 2 + 1; i < w / 2 - 1; i += 2.6) {
    b.quad([x + i, 1, z - d / 2 - 0.03], [x + i + 1.3, 1, z - d / 2 - 0.03], [x + i + 1.3, 2.3, z - d / 2 - 0.03], [x + i, 2.3, z - d / 2 - 0.03], T.bayNight, WHITE, { uv: [0.22, 0.28, 0.78, 0.68] });
  }
  b.rand = 255;
}
function surroundings() {
  for (let x = -100; x < 118; x += rr(9, 14)) house(x, rr(86, 93), rr(6, 10), rr(5, 8), rr(2.8, 4.6), pick([[235, 225, 205], [190, 160, 130], [225, 232, 235], [200, 180, 160]]), pick([[215, 220, 222], [190, 120, 90], [150, 170, 185]]));
  for (let x = -90; x < 120; x += rr(16, 26)) house(x, rr(104, 118), rr(7, 12), rr(6, 9), rr(3, 6), [225, 220, 205], pick([[205, 210, 214], [180, 110, 80]]));
  for (let z = -100; z < 110; z += rr(8, 11)) {
    const b = B(-150); b.reset();
    const h = pick([7, 7, 10]), col = pick([[240, 232, 214], [220, 230, 235], [244, 224, 200], [230, 236, 220]]);
    b.box(-156, 0, z, -144, h, z + 7.6, T.plaster, col, { m: 3 });
    const F = facade(b, -143.98, z + 7.6, 0, -1);
    F.panel(0.3, 7.3, 0, 2.8, 0, T.shutter, pick([[255, 255, 255], [170, 190, 230]]));
    for (let f = 1; f < h / 3 - 0.5; f++) for (const u of [0.8, 4.2]) { b.rand = (R() * 255) | 0; F.panel(u, u + 2.6, f * 3 + 0.6, f * 3 + 2.4, 0.02, T.bayNight, WHITE, [0.2, 0.26, 0.8, 0.7]); }
    b.rand = 255;
    F.box(0, 7.6, 2.85, 3.05, 0, 1.1, T.corrugated, [200, 90, 70], { m: 2 });
  }
  /* โรงงานหลังคาเทา */
  const f = B(20); f.reset();
  for (const [x0, x1, z, h] of [[-52, 8, -136, 8], [22, 66, -132, 6.5], [150, 180, -60, 7]]) {
    f.box(x0, 0, z, x1, h, z + 16, T.corrugated, [206, 212, 216], { m: 4 });
    f.box(x0 - 0.4, h, z - 0.4, x1 + 0.4, h + 0.5, z + 16.4, T.corrugated, [150, 156, 164], { m: 4 });
  }
  /* รั้วฝั่งตะวันออกตามทางเข้า */
  for (let x = -106; x < 122; x += 3) {
    const b = B(x); b.reset();
    b.box(x - 0.12, 0, -46.1, x + 0.12, 1.85, -45.85, T.cement, [225, 222, 210]);
    b.box(x, 0, -46.04, x + 3, 0.7, -45.92, T.cement, [232, 226, 210], { m: 1.6 });
    b.box(x, 1.55, -46.0, x + 3, 1.62, -45.96, T.white, [150, 156, 160]);
    b.quad([x, 0.7, -45.98], [x + 3, 0.7, -45.98], [x + 3, 1.55, -45.98], [x, 1.55, -45.98], T.chain, WHITE, { uv: [0, 0, 3.7, 1.05], flags: F_CUT });
  }
  /* รั้วสนิมสุดซอยทิศใต้ */
  for (let z = -45; z < 56; z += 2.4) {
    const b = B(122); b.reset();
    b.tube([121.8, 0, z], [121.8, 1.75, z], 0.05, 0.05, 5, T.white, [128, 82, 56]);
    b.quad([121.8, 0.1, z], [121.8, 0.1, z + 2.4], [121.8, 1.65, z + 2.4], [121.8, 1.65, z], T.rustfence, WHITE, { uv: [0, 0, 1.5, 1], flags: F_CUT });
  }
}

/* ---------- ต้นไม้ทั่วหมู่บ้าน ---------- */
function vegetation() {
  /* แนวต้นไม้ริมคลองฝั่งตะวันตก */
  for (let x = -76; x < 121; x += rr(2.6, 4.4)) {
    if (x > 30 && x < 53) { tree(pick(['big', 'mid']), x, rr(46.5, 53), rr(0.85, 1.15)); continue; }
    tree(pick(['big', 'big', 'mid', 'mid', 'banana']), x, rr(45.5, 49), rr(0.75, 1.1));
    if (R() < 0.65) tree(pick(['big', 'mid', 'palm', 'banana']), x + rr(-1.5, 1.5), rr(51, 55), rr(0.8, 1.15), false);
    for (let k = 0; k < 2; k++) plant('bush', x + rr(-2, 2), rr(43.8, 56), rr(0.7, 1.4));
  }
  /* แนวต้นไม้ฝั่งตะวันออก */
  for (let x = -54; x < 121; x += rr(3, 5.4)) {
    tree(pick(['big', 'mid', 'mid', 'banana']), x, rr(-45, -43.2), rr(0.65, 0.95));
    if (R() < 0.7) plant(pick(['big', 'mid', 'banana']), x + rr(-1, 1), rr(-55, -48), rr(0.8, 1.15));
    plant('bush', x + rr(-2, 2), rr(-45.2, -42.6), rr(0.6, 1.2));
  }
  for (let x = -90; x < 122; x += rr(2, 5)) plant(pick(['big', 'banana', 'mid', 'bush']), x, rr(-118, -108), rr(0.9, 1.4));
  for (let x = -104; x < -58; x += rr(3, 5)) plant(pick(['banana', 'mid', 'bush']), x, rr(-55, -48), rr(0.7, 1.1));
  /* ริมคลองทิศใต้ */
  for (let z = -100; z < 56; z += rr(2.6, 4)) {
    plant(pick(['bush', 'banana', 'mid']), rr(122.3, 123.4), z, rr(0.6, 0.95));
    plant(pick(['big', 'big', 'mid', 'palm']), rr(142, 150), z, rr(0.9, 1.3));
    if (R() < 0.7) plant(pick(['big', 'mid']), rr(151, 164), z + rr(-2, 2), rr(1, 1.4));
  }
  /* ฝั่งข้ามคลองตะวันตก */
  for (let x = -140; x < 190; x += rr(3.5, 6)) {
    plant(pick(['big', 'mid', 'banana', 'palm']), x, rr(81.5, 83.5), rr(0.7, 1.1));
    plant(pick(['big', 'big', 'mid']), x + rr(-2, 2), rr(97, 101), rr(0.9, 1.3));
    plant('big', x, rr(124, 136), rr(1.2, 1.7));
  }
  for (let z = -130; z < 130; z += rr(5, 8)) { plant('big', rr(-175, -164), z, rr(1.1, 1.6)); plant('big', rr(172, 186), z, rr(1.1, 1.6)); }
  for (let x = -190; x < 190; x += rr(6, 10)) plant('big', x, rr(-139, -137), rr(1.2, 1.8));
  /* เกาะกลางและทางเท้าถนนใหญ่ */
  for (let z = -130; z < 130; z += 11) { plant('mid', -121.9, z + rr(-1, 1), rr(0.55, 0.75), 0.25); if (z < -52 || z > -28) tree('big', -109.3, z + 4, rr(0.6, 0.8)); }
  /* ช่องระหว่างตึก */
  for (const row of ['e', 'w']) {
    const list = BUILDINGS.filter(b => b.row === row).sort((a, b) => a.cx - b.cx);
    for (let i = 0; i < list.length - 1; i++) {
      const g = (list[i].x1 + list[i + 1].x0) / 2;
      if (list[i + 1].x0 - list[i].x1 > 8) continue;
      const a = list[i], d = a.dir;
      for (let k = 0; k < 7; k++) {
        const z = a.zEnd - d * rr(7, 29), x = g + rr(-1.5, 1.5);
        const t = pick(['papaya', 'dracaena', 'bush', 'bush', 'banana', 'papaya']);
        if (t === 'bush') plant(t, x, z, rr(0.6, 1)); else tree(t, x, z, rr(0.6, 0.9));
      }
      for (let k = 0; k < 16; k++) plant('tuft', g + rr(-1.6, 1.6), a.zEnd - d * rr(5.5, 31), rr(0.6, 1.1));
      /* รถจอดปากซอย 1 คัน */
      if (i % 2 === 0) randCar(g + rr(-0.3, 0.3), a.zEnd - d * 3, PI / 2);
    }
  }
  /* ต้นไม้ปลายถนนที่มีโต๊ะนั่ง */
  tree('big', 112, 2.2, 0.82, false);
  table(112, 2.2, 1);
  const b = B(112); b.reset();
  for (let i = 0; i < 28; i++) {
    const a0 = i / 28 * TAU, a1 = (i + 1) / 28 * TAU;
    b.tube([112 + Math.cos(a0) * 2.6, 0.06, 2.2 + Math.sin(a0) * 2.6], [112 + Math.cos(a1) * 2.6, 0.06, 2.2 + Math.sin(a1) * 2.6], 0.13, 0.13, 5, T.white, i & 1 ? [215, 52, 46] : [240, 238, 230]);
  }
  for (const [x, z] of [[118, -30], [119, -18], [119.5, 22], [119, 36], [-64, 25], [-64, 37]]) tree(pick(['big', 'mid']), x, z, rr(0.7, 0.95));
  /* หญ้า */
  scatterGrass(-100, 43, 120, 56.6, 0.5, 0.6, 1.3);
  scatterGrass(-106, -55, 122, -42, 0.4, 0.6, 1.2);
  scatterGrass(-108, 2, -78, 55, 0.35, 0.5, 1.1);
  scatterGrass(-108, -33, -100, 2, 0.4, 0.5, 1);
  scatterGrass(-62, 8, -59, 43, 0.6, 0.5, 0.9);
  scatterGrass(23.8, 23.8, 30, 43, 0.7, 0.5, 1);
  scatterGrass(53, 13, 55.4, 43, 0.7, 0.5, 1);
}

function vehiclesAndPoles() {
  /* หน้าร้านชำ */
  const front = [['sedan', [196, 200, 205]], ['sedan', [112, 116, 122]], ['sedan', [190, 194, 200]], ['sedan', [190, 194, 200]], ['taxi'], ['sedan', [70, 72, 82]], ['sedan', [40, 42, 46]], ['hatch', [226, 110, 44]], null, ['sedan', [46, 48, 52]], null];
  front.forEach((c, i) => { if (c && i !== 2) car(25.9 + i * 2.7, 10.5, -PI / 2, c[0], c[1]); });
  /* ฝั่งตะวันออกของถนนกลาง จอดหัวเข้า */
  for (let x = -42.6; x < 105; x += 2.7) {
    if (x > 4 && x < 15) continue;
    if (BUILDINGS.some(b => b.row === 'e' && Math.abs(x - b.door.x) < 2.6)) continue;
    if (R() < 0.48) R() < 0.12 ? car(x, -5.55, -PI / 2, 'taxi') : randCar(x, -5.55, R() < 0.8 ? -PI / 2 : PI / 2);
  }
  /* ฝั่งตะวันตก จอดขนาน */
  for (let x = -40; x < 104; x += 6.2) {
    if (x > 22 && x < 57) continue;
    if (BUILDINGS.some(b => b.row === 'w' && Math.abs(x - b.door.x) < 3.4)) continue;
    if (R() < 0.55) randCar(x, 6.5, R() < 0.5 ? 0 : PI);
  }
  for (let z = -37.7; z < -10; z += 2.7) if (R() < 0.72) randCar(-49.6, z, R() < 0.8 ? 0 : PI);
  for (let z = 11.4; z < 40; z += 2.7) if (R() < 0.66) R() < 0.15 ? car(-75.2, z, PI, 'taxi') : randCar(-75.2, z, PI);
  for (let z = -32.6; z < 36; z += 2.7) if (R() < 0.5 && Math.abs(z - 2) > 5) randCar(118.5, z, 0);
  car(-92, -36, 0, 'taxi'); car(-72, -41.8, 0.02, 'sedan', [186, 172, 140]);
  /* มอเตอร์ไซค์ในโถง */
  for (const bd of BUILDINGS) {
    const n = 2 + ((R() * 4) | 0);
    for (let i = 0; i < n; i++) moto(bd.x0 + 2.2 + i * 0.85 + (R() < 0.5 ? 16 : 0), bd.zEnd - bd.dir * 1.3, bd.dir * PI / 2 + rr(-0.2, 0.2));
  }
  for (let i = 0; i < 5; i++) moto(-67 + i * 0.9, 9.6, PI / 2 + rr(-0.2, 0.2));
  /* เสาไฟสองฝั่งถนนกลาง */
  const xs = [-61, -46, -31, -13.5, 2, 17, 38, 46, 61, 75.5, 90, 105];
  for (const [z, inward, off] of [[-7.7, 1, 0], [7.7, -1, 6]]) {
    let prev = null;
    xs.forEach((x0, i) => {
      let x = x0 + off;
      if (x > 108) return;
      for (const bd of BUILDINGS) if (Math.abs(x - bd.door.x) < 1.6) x += 2.4;
      pole(x, z, i % 2 === 0, inward);
      if (prev !== null) {
        for (const [y, dz, dr] of [[10.0, -0.75, 0.25], [10.0, 0.3, 0.28], [10.0, 0.75, 0.22], [8.92, -0.5, 0.3], [7.1, 0.1, 0.45], [6.82, -0.1, 0.55], [6.55, 0, 0.35]]) sag([prev, y, z + dz], [x, y, z + dz], dr);
      }
      prev = x;
      if (i % 3 === 1) sag([x, 8.9, z], [x + 3, 8.6, -z], 0.35);
      const bd = BUILDINGS.find(b => (b.zEnd < 0) === (z < 0) && Math.abs(b.cx - x) < 14);
      if (bd) sag([x, 7.1, z], [bd.cx + rr(-6, 6), rr(6, 9), bd.zEnd + bd.dir * 0.1], 0.3);
    });
  }
  /* หม้อแปลงปากซอย */
  for (const x of [-20, 38.5, 68.2]) transformer(x, -8.9);
  for (const x of [-32, -2.8, 82]) transformer(x, 8.9);
  /* เสาตามทางเข้าและถนนใหญ่ */
  let prev = null;
  for (const x of [-106, -88, -70, -55]) { pole(x, -44.6, x !== -106, 1); if (prev !== null) for (const y of [10, 7.1, 6.8]) sag([prev, y, -44.6], [x, y, -44.6], 0.4); prev = x; }
  prev = null;
  for (let z = -130; z <= 130; z += 26) { pole(-111.2, z + 9, false, 1); if (prev !== null) for (const [y, dx] of [[10, -0.3], [10, 0.3], [7.1, 0], [6.8, 0.1]]) sag([-111.2 + dx, y, prev], [-111.2 + dx, y, z + 9], 0.5); prev = z + 9; }
}

/* ป้ายเล็กๆ ตามจุด */
function smallDetails() {
  const b5 = B(95); b5.reset();
  facade(b5, 95.06, -9.6, 0, -1).panel(0, 1.15, 0.9, 2.45, 0, T.white, WHITE, SIGN.uturn, F_SIGN);
  const bn = B(-22); bn.reset();
  facade(bn, -22.64, -15, 0, -1).panel(0, 2.6, 1.4, 2.3, 0, T.white, WHITE, SIGN.notice, F_SIGN);
  dumpster(108.5, 38.5, PI / 2, [52, 140, 70]);
  dumpster(-2.5 + 17.2, -10.6, PI / 2, [86, 116, 92]);
  for (const [x, z] of [[-62, -33], [19, 8.9], [-57.6, 9]]) {
    const b = B(x); b.reset();
    b.tube([x, 0, z], [x, 1.05, z], 0.34, 0.4, 10, T.white, [56, 120, 70], { cap: true });
    post(x, z, 0.42);
  }
  /* กรวยและคันกั้นทางเข้า */
  for (const z of [-43.2, -39.8, -36.4]) {
    const b = B(-95); b.reset();
    b.box(-95.25, 0, z - 0.25, -94.75, 0.05, z + 0.25, T.white, [30, 30, 32]);
    b.tube([-95, 0.05, z], [-95, 0.75, z], 0.18, 0.03, 8, T.white, [240, 96, 26]);
    b.tube([-95, 0.38, z], [-95, 0.5, z], 0.11, 0.085, 8, T.white, [250, 250, 245]);
  }
  const s = B(-97); s.reset();
  for (let i = 0; i < 16; i++) s.box(-97.2, 0, -43.8 + i * 0.6, -96.8, 0.06, -43.2 + i * 0.6, T.white, i & 1 ? [50, 50, 54] : [236, 186, 40]);
}

function buildWorld() {
  chunks = []; for (let i = 0; i < CH_N; i++) chunks.push(new Builder());
  buildGround();
  BUILDINGS.forEach(building);
  officeArea();
  shopArea();
  stall(8.2, -7.2);
  pondArea();
  surroundings();
  vehiclesAndPoles();
  smallDetails();
  vegetation();
}
