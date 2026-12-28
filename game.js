'use strict';
/* ระบบจำลองชีวิต: ผู้เล่น ตัวละคร สัตว์ รถ ภารกิจ */
const SAVE_KEY = 'ea-klong4-sim-v1';
const P = { x: -84, z: -38, y: 0, vy: 0, yaw: 0.12, pitch: 0.03, speed: 0, bob: 0, stepAcc: 0, riding: false, mx: 0, mz: 0 };
const S = {};
function freshState(home, time) {
  return {
    v: 1, day: 1, time, home, money: 100, food: 70, energy: 85, joy: 60, bottles: 0, catfood: 0, parcel: null,
    goals: { deliver: 0, eat: 0, cat: 0, bottle: 0, pray: 0 }, goalDone: false, prayed: false, quizDay: 0,
    moto: { x: 0, z: 0, yaw: 0 }, total: { delivered: 0 }, p: null
  };
}
const GOALS = [
  ['deliver', 2, 'ส่งพัสดุ (รับที่นิติ)'],
  ['eat', 1, 'ซื้อของกินที่แผงหรือร้านชำ'],
  ['cat', 2, 'ให้อาหารแมว (ซื้อที่ร้านชำ)'],
  ['bottle', 6, 'เก็บขวดรีไซเคิล'],
  ['pray', 1, 'ไหว้ศาลพระภูมิ']
];

function saveGame() {
  if (!S.v) return;
  S.p = { x: P.x, z: P.z, yaw: P.yaw };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* เก็บไม่ได้ก็เล่นต่อได้ */ }
}
function loadSave() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s && s.v === 1 ? s : null; } catch (e) { return null; }
}

/* ---------- แบบจำลองตัวละคร สัตว์ รถ ---------- */
const DM = {};
function buildModels(gl) {
  const make = fn => { const b = new Builder(); b.rand = 255; fn(b); return b.upload(gl); };
  const skin = [214, 160, 122];
  const person = (shirt, pants, hair, opt) => ({
    body: make(b => {
      b.ball(0, 1.17, 0, 0.16, 0.34, 0.23, 10, 8, T.white, shirt);
      b.ball(0, 0.88, 0, 0.14, 0.15, 0.2, 8, 6, T.white, pants);
      b.tube([0, 1.45, 0], [0, 1.55, 0], 0.055, 0.05, 6, T.white, skin);
      b.ball(0.01, 1.66, 0, 0.115, 0.14, 0.115, 10, 8, T.white, skin);
      b.ball(-0.02, 1.71, 0, 0.13, 0.12, 0.13, 10, 6, T.white, hair);
      if (opt === 'long') b.ball(-0.07, 1.6, 0, 0.09, 0.19, 0.13, 8, 6, T.white, hair);
      if (opt === 'vest') b.tube([0, 0.98, 0], [0, 1.34, 0], 0.205, 0.215, 10, T.white, [242, 112, 26]);
    }),
    leg: make(b => { b.tube([0, 0.02, 0], [0, -0.82, 0], 0.085, 0.062, 7, T.white, pants); b.box(-0.07, -0.88, -0.065, 0.17, -0.8, 0.065, T.white, [52, 40, 36]); }),
    arm: make(b => { b.tube([0, 0, 0], [0, -0.3, 0], 0.062, 0.05, 6, T.white, shirt); b.tube([0, -0.3, 0], [0.04, -0.62, 0], 0.045, 0.032, 6, T.white, skin); b.ball(0.045, -0.66, 0, 0.038, 0.055, 0.035, 6, 4, T.white, skin); })
  });
  DM.people = [
    person([224, 90, 130], [50, 60, 90], [30, 24, 22], 'long'),   // 0 ป้าแผงลูกชิ้น
    person([72, 150, 100], [60, 60, 66], [34, 28, 26]),           // 1 พี่ร้านชำ
    person([232, 232, 225], [96, 88, 70], [150, 148, 144]),       // 2 ลุง
    person([124, 92, 168], [40, 40, 56], [28, 22, 22], 'long'),   // 3 นิติ
    person([60, 90, 160], [38, 40, 50], [24, 20, 20], 'vest'),    // 4 วินมอเตอร์ไซค์
    person([220, 62, 52], [74, 104, 150], [30, 22, 20], 'long'),  // 5
    person([245, 190, 50], [44, 46, 52], [28, 22, 20]),           // 6
    person([44, 46, 52], [110, 110, 116], [30, 26, 22]),          // 7
    person([90, 180, 190], [70, 62, 52], [34, 26, 22])            // 8
  ];
  const cat = (c1, c2) => ({
    body: make(b => {
      b.ball(0, 0.22, 0, 0.21, 0.11, 0.1, 10, 6, T.white, c1);
      b.ball(0.2, 0.34, 0, 0.085, 0.08, 0.085, 8, 6, T.white, c1);
      b.ball(0.26, 0.315, 0, 0.035, 0.03, 0.045, 6, 4, T.white, c2);
      for (const s of [-1, 1]) {
        b.tri([0.19, 0.4, s * 0.075], [0.23, 0.4, s * 0.02], [0.2, 0.47, s * 0.07], T.white, c1);
        b.ball(0.278, 0.355, s * 0.03, 0.008, 0.012, 0.012, 4, 3, T.white, [30, 40, 20]);
        for (const x of [-0.13, 0.13]) b.tube([x, 0.2, s * 0.06], [x, 0, s * 0.06], 0.033, 0.026, 5, T.white, x > 0 ? c2 : c1);
      }
    }),
    tail: make(b => { b.tube([0, 0, 0], [-0.12, 0.08, 0], 0.028, 0.024, 5, T.white, c1); b.tube([-0.12, 0.08, 0], [-0.17, 0.24, 0], 0.024, 0.016, 5, T.white, c2); })
  });
  DM.cats = [cat([222, 140, 60], [245, 235, 215]), cat([240, 238, 232], [200, 150, 90]), cat([52, 50, 52], [230, 228, 222]), cat([150, 142, 130], [210, 204, 192]), cat([210, 180, 140], [90, 66, 50])];
  DM.dog = make(b => {
    const c = [176, 128, 80];
    b.ball(0, 0.16, 0, 0.42, 0.15, 0.2, 10, 6, T.white, c);
    b.ball(0.45, 0.14, 0.08, 0.15, 0.11, 0.12, 8, 6, T.white, c);
    b.ball(0.58, 0.1, 0.1, 0.08, 0.055, 0.065, 6, 4, T.white, [120, 86, 58]);
    b.ball(0.42, 0.22, 0.2, 0.06, 0.03, 0.05, 6, 4, T.white, [120, 86, 58]);
    for (const [x, z] of [[0.35, 0.2], [0.3, -0.05], [-0.25, 0.22], [-0.3, 0.1]]) b.tube([x, 0.08, z], [x + 0.25, 0.04, z + 0.04], 0.05, 0.035, 5, T.white, c);
    b.tube([-0.4, 0.14, 0], [-0.65, 0.05, 0.16], 0.04, 0.015, 5, T.white, c);
  });
  DM.cars = [[196, 200, 205], [236, 236, 232], [46, 48, 52], [160, 40, 36], [40, 66, 120]].map((c, i) => make(b => carShape(b, i === 2 ? 'pickup' : i === 3 ? 'hatch' : 'sedan', c)));
  DM.cars.push(make(b => { carShape(b, 'sedan', [48, 140, 72], [246, 204, 40]); b.box(-0.35, 1.46, -0.22, 0.05, 1.66, 0.22, T.white, [255, 236, 120]); }));
  DM.cars.push(make(b => carShape(b, 'sedan', [236, 96, 140])));
  DM.truck = make(b => {
    b.box(1.6, 0.7, -1.15, 3.4, 2.6, 1.15, T.white, [236, 236, 232], { flags: F_METAL });
    b.box(3.38, 1.6, -1.0, 3.43, 2.4, 1.0, T.white, [52, 66, 78], { flags: F_METAL });
    b.box(-3.4, 0.9, -1.2, 1.45, 3.1, 1.2, T.corrugated, [110, 150, 200], { m: 2 });
    for (const x of [-2.4, -1.4, 2.6]) for (const s of [-1, 1]) b.tube([x, 0.48, s * 0.85], [x, 0.48, s * 1.2], 0.48, 0.48, 10, T.white, [28, 28, 30], { cap: true });
  });
  DM.moto = make(b => motoShape(b, [200, 36, 36]));
  DM.handle = make(b => {
    b.tube([0.52, 1.02, -0.34], [0.52, 1.02, 0.34], 0.022, 0.022, 6, T.white, [50, 50, 54]);
    for (const s of [-1, 1]) { b.tube([0.52, 1.02, s * 0.24], [0.52, 1.02, s * 0.36], 0.032, 0.032, 6, T.white, [22, 22, 24], { cap: true }); b.ball(0.54, 1.15, s * 0.3, 0.02, 0.05, 0.075, 8, 6, T.white, [170, 190, 205], { flags: F_METAL }); b.tube([0.52, 1.02, s * 0.2], [0.54, 1.11, s * 0.29], 0.008, 0.008, 4, T.white, [60, 60, 64]); }
    extrude(b, [[0.42, 0.9], [0.72, 0.84], [0.66, 1.0], [0.46, 1.04]], 0.13, T.white, [200, 36, 36], F_METAL);
    b.box(0.46, 1.04, -0.07, 0.56, 1.065, 0.07, T.white, [24, 28, 30], { flags: F_METAL });
  });
  DM.bottle = make(b => { b.tube([0, 0, 0], [0, 0.2, 0], 0.055, 0.055, 8, T.white, [120, 220, 190], { flags: F_METAL }); b.tube([0, 0.2, 0], [0, 0.27, 0], 0.055, 0.022, 8, T.white, [120, 220, 190], { flags: F_METAL }); b.tube([0, 0.27, 0], [0, 0.3, 0], 0.025, 0.025, 6, T.white, [40, 90, 220], { cap: true }); b.tube([0, 0.07, 0], [0, 0.14, 0], 0.058, 0.058, 8, T.white, [230, 60, 50]); });
  DM.marker = make(b => {
    b.tube([0, 0, 0], [0, 0.55, 0], 0.01, 0.4, 4, T.white, [255, 204, 40], { flags: F_GLOW });
    b.tube([0, 0.55, 0], [0, 0.85, 0], 0.4, 0.01, 4, T.white, [255, 232, 110], { flags: F_GLOW });
  });
  DM.bird = make(b => { b.tri([0.14, 0, 0], [-0.1, 0, 0], [-0.04, 0.02, 0.38], T.white, [40, 38, 36]); b.ball(0.02, 0, 0, 0.14, 0.035, 0.035, 6, 4, T.white, [40, 38, 36]); });
}

/* ---------- สิ่งมีชีวิตและการจราจร ---------- */
const npcs = [], cats = [], traffic = [], bottles = [], birds = [], dogs = [];
function initActors() {
  const R = rng(1234), rr = (a, c) => a + R() * (c - a);
  const still = (m, x, z, yaw, o) => npcs.push(Object.assign({ m, x, z, yaw, s: 1, path: null, phase: R() * 9 }, o || {}));
  still(0, 8.2, -8.25, PI / 2);
  still(1, 31.5, 19.0, -PI / 2);
  still(2, 112, 0.55, PI / 2, { sit: true });
  still(3, -87, -23.4, -PI / 2);
  still(4, 4.6, -6.2, 0.9);
  still(5, 5.9, -5.4, -2.2);
  for (const [x, z] of [[44.5, 22], [46, 17]]) npcs.push({ m: x > 45 ? 6 : 5, x, z, yaw: 0, s: 0.66, path: [[x, z], [x + 3, z + 3], [x - 1, z + 4], [x - 2, z + 1]], i: 1, spd: 1.7, phase: R() * 9, wait: 0, hours: [8, 18] });
  const loops = [
    [[-55, 2.5], [30, 3], [104, 2], [104, -1.5], [20, -1], [-55, -1]],
    [[100, 3.5], [-50, 3.6], [-50, 1.5], [100, 1.2]],
    [[-49, -36], [-90, -36.5], [-56, -39], [-49, -20], [-45, -1], [10, 1], [-45, 0]],
    [[31, 12], [31, 4], [-10, 2], [-55, 4], [-68, 6], [-55, 4], [31, 4]],
    [[85, -1], [106, 4], [110, 8], [70, 4], [53, 4], [53, 9.3], [53, 4]],
    [[-110, 20], [-110, -36], [-60, -37.5], [-108, -37], [-110, -60], [-110, 30]]
  ];
  loops.forEach((path, k) => npcs.push({ m: [6, 7, 8, 5, 4, 7][k], x: path[0][0], z: path[0][1], yaw: 0, s: 1, path, i: 1, spd: rr(0.9, 1.3), phase: R() * 9, wait: rr(0, 3), hours: [5.5, 22] }));
  [[-44, 9.0], [10.5, -9.5], [61, 9.3], [-72, -24], [109, 12]].forEach(([x, z], i) => cats.push({ m: i, x, z, hx: x, hz: z, yaw: rr(0, TAU), t: rr(0, 4), tx: x, tz: z, fed: false, phase: R() * 9 }));
  dogs.push({ x: -97, z: -27.5, yaw: 2.4 }, { x: 56, z: 11.5 - 3.2, yaw: 0.5 });
  for (let i = 0; i < 9; i++) traffic.push({ lane: i % 4, z: rr(-150, 150), m: i === 4 ? -1 : (R() * DM.cars.length) | 0, spd: rr(9, 15) });
  traffic.push({ lane: 4, z: -40, m: -2, spd: 4.2 });
  for (let i = 0; i < 7; i++) birds.push({ cx: rr(-60, 80), cz: rr(-60, 60), r: rr(14, 35), h: rr(22, 34), w: rr(0.12, 0.26) * (R() < 0.5 ? -1 : 1), a: rr(0, TAU) });
}
const BOTTLE_SPOTS = [[-55, -5], [-22, 9], [-20, -30], [9, -28], [38, -20], [68, -25], [-32, 28], [-3, 32], [82, 30], [114, -32], [113, 30], [-64, 18], [-70, -2], [-90, -40], [27, 26], [40, 25], [-44, 48], [20, 47], [70, 48], [-30, -42.6], [46, -42.6], [97, -36], [-52, -25], [-95, 6], [55.5, 25], [100, 3], [1, 8.6], [-75, 45]];
function spawnBottles() {
  bottles.length = 0;
  const R = rng(S.day * 77 + 5), spots = BOTTLE_SPOTS.slice();
  for (let i = 0; i < 14; i++) { const [x, z] = spots.splice((R() * spots.length) | 0, 1)[0]; bottles.push({ x, z, got: false }); }
}

function lerpAngle(a, c, t) { const d = ((c - a + PI * 3) % TAU) - PI; return a + d * t; }
function updateActors(dt, time) {
  for (const n of npcs) {
    n.moving = false;
    if (n.hours) n.hidden = S.time < n.hours[0] || S.time > n.hours[1];
    if (!n.path || n.hidden) {
      if (!n.path && !n.sit && Math.hypot(P.x - n.x, P.z - n.z) < 4) n.yaw = lerpAngle(n.yaw, Math.atan2(P.z - n.z, P.x - n.x), dt * 3);
      continue;
    }
    if (n.wait > 0) { n.wait -= dt; continue; }
    const t = n.path[n.i], dx = t[0] - n.x, dz = t[1] - n.z, d = Math.hypot(dx, dz);
    if (d < 0.15) { n.i = (n.i + 1) % n.path.length; n.wait = Math.random() < 0.3 ? 2 + Math.random() * 4 : 0; continue; }
    if (Math.hypot(P.x - n.x, P.z - n.z) < 1.1) continue;   // หยุดรอเมื่อผู้เล่นขวางทาง
    const st = Math.min(d, n.spd * dt);
    n.x += dx / d * st; n.z += dz / d * st; n.moving = true;
    n.yaw = lerpAngle(n.yaw, Math.atan2(dz, dx), dt * 8);
    n.phase += dt * n.spd * 5;
  }
  for (const c of cats) {
    c.t -= dt;
    const near = Math.hypot(P.x - c.x, P.z - c.z) < 2.8;
    if (near) { c.moving = false; c.yaw = lerpAngle(c.yaw, Math.atan2(P.z - c.z, P.x - c.x), dt * 4); continue; }
    if (c.t <= 0) { c.t = 3 + Math.random() * 7; c.tx = c.hx + (Math.random() - 0.5) * 3.5; c.tz = c.hz + (Math.random() - 0.5) * 2; }
    const dx = c.tx - c.x, dz = c.tz - c.z, d = Math.hypot(dx, dz);
    c.moving = d > 0.12;
    if (c.moving) { c.x += dx / d * 0.55 * dt; c.z += dz / d * 0.55 * dt; c.yaw = lerpAngle(c.yaw, Math.atan2(dz, dx), dt * 6); c.phase += dt * 8; }
  }
  for (const v of traffic) {
    const L = TRAFFIC_LANES[v.lane];
    v.z += L[1] * v.spd * dt;
    if (v.lane === 4) {   // มอเตอร์ไซค์ในหมู่บ้าน (แกน z คือระยะตามถนนกลาง)
      if (v.z > 105) v.z = -58;
    } else { if (v.z > 160) v.z = -160; if (v.z < -160) v.z = 160; }
  }
  for (const b of birds) b.a += b.w * dt;
}
/* [ตำแหน่ง, ทิศ, มุมหัน] — ขับชิดซ้ายแบบไทย */
const TRAFFIC_LANES = [[-118.6, 1, PI / 2], [-115, 1, PI / 2], [-125.2, -1, -PI / 2], [-129, -1, -PI / 2], [1.6, 1, 0]];

/* ---------- การเคลื่อนที่และการชน ---------- */
function collide(x, z, r) {
  for (const b of colBoxes) {
    if (x < b[0] - r || x > b[2] + r || z < b[1] - r || z > b[3] + r) continue;
    const nx = clamp(x, b[0], b[2]), nz = clamp(z, b[1], b[3]);
    const dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    if (d > 1e-6) { x = nx + dx / d * r; z = nz + dz / d * r; }
    else {
      const l = x - b[0], rt = b[2] - x, t = z - b[1], bt = b[3] - z, m = Math.min(l, rt, t, bt);
      if (m === l) x = b[0] - r; else if (m === rt) x = b[2] + r; else if (m === t) z = b[1] - r; else z = b[3] + r;
    }
  }
  for (const c of colCircles) {
    const dx = x - c[0], dz = z - c[1], rr = c[2] + r;
    if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
    const d = Math.hypot(dx, dz);
    if (d < rr && d > 1e-6) { x = c[0] + dx / d * rr; z = c[1] + dz / d * rr; }
  }
  return [clamp(x, BOUNDS[0], BOUNDS[2]), clamp(z, BOUNDS[1], BOUNDS[3])];
}
function movePlayer(dt, fwd, side, run, jump) {
  const tired = S.energy < 12 || S.food < 8;
  let max = P.riding ? (run ? 11.5 : 7.5) : (run && !tired ? 6.2 : 3.0);
  if (tired && !P.riding) max = 2.2;
  const mag = Math.min(1, Math.hypot(fwd, side));
  const c = Math.cos(P.yaw), s = Math.sin(P.yaw);
  let tx = 0, tz = 0;
  if (mag > 0.01) {
    const l = Math.hypot(fwd, side);
    tx = (c * fwd - s * side) / l * max * mag; tz = (s * fwd + c * side) / l * max * mag;
  }
  const k = 1 - Math.exp(-dt * (P.riding ? 2.6 : 11));
  P.mx = lerp(P.mx, tx, k); P.mz = lerp(P.mz, tz, k);
  const r = P.riding ? 0.55 : 0.34;
  const steps = Math.ceil(Math.hypot(P.mx, P.mz) * dt / 0.2) || 1;
  const ox = P.x, oz = P.z;
  for (let i = 0; i < steps; i++) [P.x, P.z] = collide(P.x + P.mx * dt / steps, P.z + P.mz * dt / steps, r);
  P.speed = Math.hypot(P.x - ox, P.z - oz) / Math.max(dt, 1e-4);
  if (jump && P.y <= 0.001 && !P.riding) P.vy = 4.1;
  P.vy -= 12 * dt; P.y = Math.max(0, P.y + P.vy * dt); if (P.y === 0) P.vy = 0;
  if (!P.riding && P.y === 0 && P.speed > 0.4) {
    P.bob += P.speed * dt * 2.1;
    P.stepAcc += P.speed * dt;
    if (P.stepAcc > 1.15) { P.stepAcc = 0; Snd.step(insideAny(paved, P.x, P.z, 0)); }
  }
  if (P.speed > 4 && !P.riding) S.energy = Math.max(0, S.energy - dt * 0.12);
}

/* ---------- เวลาและค่าสถานะ ---------- */
function passTime(hours, resting) {
  S.time += hours;
  S.food = clamp(S.food - hours * (resting ? 2 : 4.2), 0, 100);
  if (!resting) { S.energy = clamp(S.energy - hours * 3.2, 0, 100); S.joy = clamp(S.joy - hours * 1.8, 0, 100); }
  while (S.time >= 24) { S.time -= 24; newDay(); }
}
function newDay() {
  S.day++;
  S.goals = { deliver: 0, eat: 0, cat: 0, bottle: 0, pray: 0 }; S.goalDone = false; S.prayed = false;
  for (const c of cats) c.fed = false;
  spawnBottles();
  UI.toast('เริ่มวันที่ ' + S.day + ' — ภารกิจประจำวันใหม่แล้ว');
}
function goal(k, n) {
  S.goals[k] += n || 1;
  if (!S.goalDone && GOALS.every(g => S.goals[g[0]] >= g[1])) {
    S.goalDone = true; S.money += 100; S.joy = clamp(S.joy + 25, 0, 100);
    Snd.coin(); UI.toast('🎉 ทำภารกิจครบทุกข้อ! รับโบนัส 100 บาท');
  }
}
const addStat = (k, v) => { S[k] = clamp(S[k] + v, 0, 100); };

/* ---------- จุดโต้ตอบ ---------- */
function buy(price, fn, msg) {
  if (S.money < price) { Snd.no(); UI.toast('เงินไม่พอ — ลองรับงานส่งพัสดุที่นิติ หรือเก็บขวดมาขาย'); return false; }
  S.money -= price; fn(); Snd.coin(); UI.toast(msg); return true;
}
const open = (a, c) => S.time >= a && S.time < c;
const bdBy = n => BUILDINGS.find(b => b.n === n);

function placeList() {
  const home = bdBy(S.home);
  const L = [
    {
      x: 8.2, z: -6.0, r: 2.6, name: 'แผงลูกชิ้นปิ้ง', verb: 'ซื้อของกิน', dlg: () => open(6, 20.5) ? {
        who: 'ป้าแจ๋ว · แผงลูกชิ้น', text: 'ลูกชิ้นร้อนๆ จ้า เอาอะไรดีลูก', opts: [
          ['ลูกชิ้นปิ้ง — 10 บาท', () => buy(10, () => { addStat('food', 14); addStat('joy', 4); goal('eat'); }, 'ลูกชิ้นน้ำจิ้มเด็ด อร่อย!'), true],
          ['ข้าวเหนียวหมูปิ้ง — 25 บาท', () => buy(25, () => { addStat('food', 36); addStat('joy', 6); goal('eat'); }, 'อิ่มท้องสุดๆ'), true],
          ['น้ำแดง — 10 บาท', () => buy(10, () => { addStat('energy', 8); addStat('joy', 3); }, 'ชื่นใจ'), true]
        ]
      } : { who: 'แผงลูกชิ้น', text: 'แผงปิดแล้ว เปิด 06:00–20:30', opts: [] }
    },
    {
      x: 31.6, z: 16.2, r: 2.8, name: 'ร้านชำ', verb: 'เข้าร้าน', dlg: () => open(6, 22) ? {
        who: 'พี่ต้อย · ร้านชำ', text: `รับอะไรดีครับ (ขวดในกระเป๋า ${S.bottles} ใบ รับซื้อใบละ 3 บาท)`, opts: [
          ['มาม่าต้ม — 15 บาท', () => buy(15, () => { addStat('food', 26); goal('eat'); }, 'มาม่าร้อนๆ คุ้มค่า'), true],
          ['กาแฟเย็น — 25 บาท', () => buy(25, () => { addStat('energy', 24); addStat('joy', 5); }, 'สดชื่น ตาสว่าง'), true],
          ['น้ำดื่ม — 7 บาท', () => buy(7, () => addStat('energy', 6), 'ดื่มน้ำแล้วหายเหนื่อยนิดหนึ่ง'), true],
          ['อาหารแมว 3 ซอง — 15 บาท', () => buy(15, () => { S.catfood += 3; }, 'ได้อาหารแมว 3 ซอง'), true],
          [`ขายขวดรีไซเคิล (${S.bottles * 3} บาท)`, () => { if (!S.bottles) { Snd.no(); UI.toast('ยังไม่มีขวดให้ขาย'); return; } const m = S.bottles * 3; S.money += m; S.bottles = 0; Snd.coin(); UI.toast('ขายขวดได้ ' + m + ' บาท'); }, true]
        ]
      } : { who: 'ร้านชำ', text: 'ร้านปิดแล้ว เปิด 06:00–22:00', opts: [] }
    },
    {
      x: -87.4, z: -26.6, r: 3.4, name: 'จุดประชาสัมพันธ์ (นิติ) · กศน.', verb: 'ติดต่อ', dlg: () => officeDlg()
    },
    {
      x: 112, z: 2.2, r: 3.6, name: 'โต๊ะใต้ต้นไม้', verb: 'นั่งพัก', dlg: () => ({
        who: 'ลุงสมชาย', text: pickTip(), opts: [
          ['นั่งพัก 1 ชั่วโมง', () => { passTime(1, true); addStat('energy', 20); addStat('joy', 10); UI.fade('นั่งรับลมใต้ต้นไม้…'); }],
          ['คุยต่อ', () => UI.dialog(places.find(p => p.name === 'โต๊ะใต้ต้นไม้').dlg()), true]
        ]
      })
    },
    {
      x: -74.8, z: -26.2, r: 2.2, name: 'ศาลพระภูมิ', verb: 'ไหว้', act: () => {
        if (S.prayed) { UI.toast('วันนี้ไหว้แล้ว ขอให้โชคดีนะ'); return; }
        S.prayed = true; addStat('joy', 10); goal('pray'); Snd.ding(); UI.toast('ไหว้ศาลพระภูมิ สบายใจขึ้น 🙏');
      }
    },
    { x: -99, z: -33.4, r: 1.8, name: 'ห้องน้ำ', verb: 'เข้าห้องน้ำ', act: () => { passTime(0.1, true); addStat('joy', 4); UI.fade('โล่งสบาย…'); } },
    {
      x: 43, z: 16.4, r: 2.8, name: 'สนามเด็กเล่น', verb: 'ออกกำลังกาย', act: () => {
        if (S.energy < 15) { Snd.no(); UI.toast('เหนื่อยเกินไป พักก่อนนะ'); return; }
        passTime(0.5, true); addStat('joy', 12); addStat('energy', -8); addStat('food', -5); UI.fade('ยืดเส้นยืดสายครึ่งชั่วโมง…');
      }
    },
    {
      x: 41.5, z: 34.5, r: 5, name: 'สนามกีฬา', verb: 'เตะบอล', act: () => {
        if (S.energy < 20) { Snd.no(); UI.toast('แรงไม่พอเตะบอลแล้ว'); return; }
        passTime(1, true); addStat('joy', 18); addStat('energy', -14); addStat('food', -8); UI.fade('เตะบอลกับเด็กๆ ในหมู่บ้าน ⚽');
      }
    }
  ];
  for (const b of BUILDINGS) {
    L.push({
      x: b.door.x, z: b.door.z, r: 2.4, building: b.n, name: 'ตึก ' + b.n,
      verb: () => S.parcel && S.parcel.to === b.n ? 'ส่งพัสดุ' : b.n === S.home ? 'ขึ้นห้องตัวเอง' : 'ดูบอร์ดประกาศ',
      act: () => {
        if (S.parcel && S.parcel.to === b.n) {
          const pay = S.parcel.pay; S.money += pay; S.parcel = null; S.total.delivered++; addStat('joy', 6); addStat('energy', -4); goal('deliver');
          Snd.coin(); UI.toast(`ส่งพัสดุเรียบร้อย ได้ค่าส่ง ${pay} บาท`); return;
        }
        if (b.n === S.home) { UI.dialog(homeDlg()); return; }
        UI.toast(['ประกาศ: ช่วยกันทิ้งขยะให้ลงถัง', 'ประกาศ: ชำระค่าส่วนกลางได้ที่นิติ', 'ประกาศ: กศน. เปิดเรียนที่จุดประชาสัมพันธ์', 'ประกาศ: ระวังจอดรถขวางทางรถฉุกเฉิน'][b.n % 4]);
      }
    });
  }
  return L;
}
let places = [];
const TIPS = [
  'ลมเย็นดีนะ นั่งพักก่อนสิ',
  'ถ้าอยากได้เงิน ไปรับงานส่งพัสดุที่นิติหน้าหมู่บ้านสิ',
  'ขวดพลาสติกเก็บไปขายร้านชำได้นะ เดินผ่านก็เก็บได้เลย',
  'แมวแถวนี้ชอบกินอาหารซอง ร้านชำมีขาย',
  'ตอนเย็นแดดส่องลอดต้นไม้ริมคลองสวยมาก ลองเดินไปดู',
  'มอเตอร์ไซค์จอดอยู่หน้าตึกเรา ขี่ไปจะเร็วกว่าเดิน'
];
let tipI = 0;
const pickTip = () => TIPS[tipI++ % TIPS.length];
function homeDlg() {
  return {
    who: `ห้องของฉัน · ตึก ${S.home}`, text: 'กลับถึงห้องแล้ว จะทำอะไรดี', opts: [
      ['นอนถึง 6 โมงเช้า', () => {
        const h = S.time < 6 ? 6 - S.time : 30 - S.time;
        passTime(h, true); S.energy = 100; addStat('joy', 8); if (S.food < 30) S.food = 30; UI.fade('หลับสบาย… เช้าวันใหม่'); saveGame();
      }],
      ['งีบ 2 ชั่วโมง', () => { passTime(2, true); addStat('energy', 32); UI.fade('งีบสักหน่อย…'); }],
      ['ทำกับข้าวกินเอง — 15 บาท', () => buy(15, () => { addStat('food', 32); passTime(0.5, true); }, 'ข้าวไข่เจียวฝีมือตัวเอง'), true],
      ['อาบน้ำ', () => { passTime(0.25, true); addStat('joy', 8); addStat('energy', 6); UI.fade('สดชื่น!'); }]
    ]
  };
}
function officeDlg() {
  const opts = [];
  if (open(7, 20)) {
    if (!S.parcel) opts.push(['รับพัสดุไปส่ง', () => {
      const list = BUILDINGS.filter(b => b.n !== S.lastTo);
      const b = list[(Math.random() * list.length) | 0];
      const pay = 30 + Math.round(Math.hypot(b.door.x + 87, b.door.z + 26) / 8);
      S.parcel = { to: b.n, pay }; S.lastTo = b.n; Snd.ding(); UI.toast(`📦 ส่งพัสดุไปที่ตึก ${b.n} (ค่าส่ง ${pay} บาท)`);
    }]);
  }
  if (open(9, 19)) opts.push(['เรียน กศน. (ตอบคำถาม)', () => startQuiz(), true]);
  opts.push(['ถามวิธีเล่น', () => UI.dialog({ who: 'คุณนิติ', text: 'รับพัสดุที่นี่แล้วเดินไปที่โถงชั้นล่างของตึกปลายทาง · ดูหมุดสีทองบนแผนที่ · ซื้อของกินตอนค่าอิ่มต่ำ · กลับห้องไปนอนเมื่อแรงหมด', opts: [] }), true]);
  return { who: 'คุณนิติ · จุดประชาสัมพันธ์', text: S.parcel ? `ยังมีพัสดุต้องไปส่งตึก ${S.parcel.to} อยู่นะคะ` : open(7, 20) ? 'สวัสดีค่ะ มีอะไรให้ช่วยคะ' : 'ตอนนี้นอกเวลาทำการ (รับพัสดุ 07:00–20:00)', opts };
}
const QUIZ = [
  ['ขวดพลาสติกควรทิ้งถังสีอะไรเพื่อรีไซเคิล', ['สีเหลือง', 'สีแดง', 'สีเขียว'], 0],
  ['7 × 8 ได้เท่าไร', ['54', '56', '64'], 1],
  ['ดวงอาทิตย์ขึ้นทางทิศใด', ['ทิศตะวันตก', 'ทิศเหนือ', 'ทิศตะวันออก'], 2],
  ['เบอร์โทรแจ้งเหตุเจ็บป่วยฉุกเฉินในไทยคือ', ['1669', '1112', '1150'], 0],
  ['น้ำบริสุทธิ์เดือดที่กี่องศาเซลเซียส (ที่ระดับน้ำทะเล)', ['80', '100', '120'], 1],
  ['ใช้เงิน 35 บาท จ่ายแบงก์ 100 ได้เงินทอนเท่าไร', ['75', '55', '65'], 2],
  ['ไฟไหม้อาคาร ควรหนีทางใด', ['บันไดหนีไฟ', 'ลิฟต์', 'ซ่อนในห้องน้ำ'], 0]
];
function startQuiz() {
  if (S.quizDay === S.day) { UI.toast('วันนี้เรียนแล้ว พรุ่งนี้มาใหม่นะ'); UI.closeDialog(); return; }
  const set = QUIZ.slice().sort(() => Math.random() - 0.5).slice(0, 3);
  let i = 0, score = 0;
  S.quizDay = S.day;
  const next = () => {
    if (i === set.length) {
      const money = score * 10;
      S.money += money; addStat('joy', score * 5); passTime(1, true); Snd.coin();
      UI.dialog({ who: 'ครู กศน.', text: `ตอบถูก ${score} จาก ${set.length} ข้อ ได้ทุนการเรียน ${money} บาท`, opts: [] });
      return;
    }
    const [q, a, c] = set[i];
    UI.dialog({
      who: `กศน. ข้อ ${i + 1}/${set.length}`, text: q,
      opts: a.map((t, k) => [t, () => { if (k === c) { score++; Snd.ding(); UI.toast('ถูกต้อง!'); } else { Snd.no(); UI.toast('คำตอบคือ: ' + a[c]); } i++; next(); }, true])
    });
  };
  next();
}

/* สิ่งที่โต้ตอบได้ใกล้ตัว */
function findAction() {
  if (P.riding) return { label: 'จอดรถ', name: 'มอเตอร์ไซค์', run: dismount };
  let best = null, bd = 1e9;
  for (const p of places) {
    const d = Math.hypot(P.x - p.x, P.z - p.z);
    if (d < p.r && d < bd) { bd = d; best = { name: p.name, label: typeof p.verb === 'function' ? p.verb() : p.verb, run: p.act || (() => UI.dialog(p.dlg())) }; }
  }
  for (const c of cats) {
    const d = Math.hypot(P.x - c.x, P.z - c.z);
    if (d < 1.9 && d < bd) {
      bd = d;
      const feed = S.catfood > 0 && !c.fed;
      best = {
        name: 'แมว', label: feed ? `ให้อาหาร (${S.catfood})` : 'ลูบหัว', run: () => {
          Snd.meow();
          if (feed) { S.catfood--; c.fed = true; addStat('joy', 8); goal('cat'); UI.toast('เหมียว~ กินใหญ่เลย 🐱'); }
          else { if (!c.petted) addStat('joy', 3); c.petted = true; UI.toast(c.fed ? 'อิ่มแล้ว ครางเสียงพอใจ' : 'แมวคลอเคลียขา (มีอาหารซองจะดีมาก)'); }
        }
      };
    }
  }
  const md = Math.hypot(P.x - S.moto.x, P.z - S.moto.z);
  if (md < 2 && md < bd) best = { name: 'มอเตอร์ไซค์ของฉัน', label: 'ขี่', run: mount };
  return best;
}
function mount() { P.riding = true; P.x = S.moto.x; P.z = S.moto.z; P.yaw = S.moto.yaw; P.mx = P.mz = 0; Snd.ding(); }
function dismount() {
  P.riding = false; P.mx = P.mz = 0;
  S.moto = { x: P.x, z: P.z, yaw: P.yaw };
  [P.x, P.z] = collide(P.x + Math.sin(P.yaw) * 0.8, P.z - Math.cos(P.yaw) * 0.8, 0.34);
}
function resetMoto() {
  const b = bdBy(S.home);
  S.moto = { x: b.door.x + (b.row === 'e' ? -4.5 : 4.5), z: b.zEnd + b.dir * 1.4, yaw: b.row === 'e' ? 0 : PI };
  [S.moto.x, S.moto.z] = collide(S.moto.x, S.moto.z, 0.55);
}

function updateSim(dt, speedMul) {
  passTime(dt / 60 * speedMul, false);
  if (S.energy <= 0) {
    if (P.riding) dismount();
    const b = bdBy(S.home);
    passTime(S.time < 6 ? 6 - S.time : 30 - S.time, true);
    S.energy = 70; S.food = Math.max(S.food, 35); S.money = Math.max(0, S.money - 30);
    P.x = b.door.x; P.z = b.door.z; P.mx = P.mz = 0;
    UI.fade('หมดแรง… เพื่อนบ้านช่วยพาขึ้นห้อง');
  }
  for (const b of bottles) {
    if (!b.got && Math.hypot(P.x - b.x, P.z - b.z) < 0.95) { b.got = true; S.bottles++; goal('bottle'); Snd.ding(); UI.toast(`เก็บขวดได้ (${S.bottles})`); }
  }
}
