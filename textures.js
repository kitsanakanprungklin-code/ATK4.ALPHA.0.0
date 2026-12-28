'use strict';
/* เท็กซ์เจอร์ทั้งหมดวาดขึ้นเองด้วย canvas (ไม่ใช้รูปถ่ายจากภายนอก) */
const TS = 256;
const T = {};           // ชื่อ -> หมายเลขชั้น
const TEXLIST = [];     // [name, painter]
function deftex(name, fn) { T[name] = TEXLIST.length; TEXLIST.push([name, fn]); }

/* สัญญาณรบกวนแบบต่อขอบได้ */
function valueNoise(seed, size) {
  const r = rng(seed), g = new Float32Array(size * size);
  for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const at = (a, b) => g[((b % size + size) % size) * size + ((a % size + size) % size)];
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return lerp(lerp(at(xi, yi), at(xi + 1, yi), sx), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), sx), sy);
  };
}
const NZ = valueNoise(7, 64);
/* เติมพื้นสีพร้อมเม็ดผิว */
function grain(c, rgb, amp, seed, blotch) {
  const img = c.createImageData(TS, TS), d = img.data, r = rng(seed || 1);
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
    const i = (y * TS + x) * 4;
    const n = (NZ(x / 32, y / 32) - 0.5) * (blotch || 0) + (NZ(x / 4 + 11, y / 4 + 5) - 0.5) * amp + (r() - 0.5) * amp;
    d[i] = clamp(rgb[0] + n, 0, 255); d[i + 1] = clamp(rgb[1] + n, 0, 255); d[i + 2] = clamp(rgb[2] + n, 0, 255); d[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
}
function streaks(c, count, seed, alpha, y0, h) {
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const x = r() * TS, y = (y0 || 0) + r() * (h || TS), w = 1 + r() * 5, l = 20 + r() * 110;
    const gr = c.createLinearGradient(0, y, 0, y + l);
    gr.addColorStop(0, `rgba(70,68,55,${alpha * (0.5 + r())})`);
    gr.addColorStop(1, 'rgba(70,68,55,0)');
    c.fillStyle = gr;
    c.fillRect(x, y, w, l);
  }
}
function rect(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(x, y, w, h); }
function speck(c, n, seed, cols, s0, s1) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    c.fillStyle = cols[(r() * cols.length) | 0];
    const s = s0 + r() * (s1 - s0);
    c.fillRect(r() * TS, r() * TS, s, s);
  }
}

deftex('white', c => rect(c, 0, 0, TS, TS, '#fff'));
deftex('plaster', c => { grain(c, [233, 231, 224], 9, 2, 14); streaks(c, 24, 3, 0.06); });
deftex('stain', c => {
  grain(c, [228, 226, 219], 12, 4, 26); streaks(c, 90, 5, 0.11);
  const r = rng(6);
  for (let i = 0; i < 40; i++) {
    const x = r() * TS, y = r() * TS, s = 6 + r() * 26;
    const gr = c.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, 'rgba(95,92,76,.16)'); gr.addColorStop(1, 'rgba(95,92,76,0)');
    c.fillStyle = gr; c.fillRect(x - s, y - s, s * 2, s * 2);
  }
});
deftex('roof', c => {
  rect(c, 0, 0, TS, TS, '#a8482a');
  const r = rng(8), rows = 8, cols = 10, h = TS / rows, w = TS / cols;
  for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) {
    const x = i * w + (j & 1 ? w / 2 : 0), y = j * h, k = r();
    const gr = c.createLinearGradient(x, 0, x + w, 0);
    const base = k < 0.33 ? [196, 92, 52] : k < 0.66 ? [182, 80, 46] : [206, 104, 60];
    gr.addColorStop(0, `rgb(${base[0] - 40},${base[1] - 26},${base[2] - 18})`);
    gr.addColorStop(0.45, `rgb(${base[0] + 18},${base[1] + 12},${base[2] + 8})`);
    gr.addColorStop(1, `rgb(${base[0] - 26},${base[1] - 18},${base[2] - 12})`);
    c.fillStyle = gr;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h - 6);
    c.quadraticCurveTo(x + w / 2, y + h + 4, x, y + h - 6); c.fill();
    rect(c, x, y, w, 4, 'rgba(50,14,4,.45)');
  }
  speck(c, 500, 9, ['rgba(40,30,20,.25)', 'rgba(255,220,180,.18)'], 1, 3);
});
deftex('concrete', c => {
  grain(c, [158, 155, 147], 14, 10, 30);
  speck(c, 900, 11, ['rgba(60,58,52,.28)', 'rgba(215,212,200,.3)'], 1, 3);
  const r = rng(12);
  c.strokeStyle = 'rgba(55,52,46,.45)'; c.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    let x = r() * TS, y = r() * TS; c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 9; k++) { x += (r() - 0.5) * 30; y += r() * 14 - 4; c.lineTo(x, y); }
    c.stroke();
  }
  rect(c, 0, 0, TS, 2, 'rgba(50,48,42,.5)'); rect(c, 0, 0, 2, TS, 'rgba(50,48,42,.35)');
});
deftex('asphalt', c => { grain(c, [84, 84, 86], 20, 13, 16); speck(c, 1600, 14, ['#6d6d70', '#3f3f42', '#8a8782'], 1, 2.5); });
deftex('grass', c => {
  grain(c, [84, 112, 44], 26, 15, 50);
  const r = rng(16);
  for (let i = 0; i < 2600; i++) {
    const x = r() * TS, y = r() * TS;
    c.strokeStyle = ['#4f7a24', '#7aa636', '#3f6320', '#94b24a', '#6c8f32'][(r() * 5) | 0];
    c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 7, y - 3 - r() * 8); c.stroke();
  }
});
deftex('dirt', c => {
  grain(c, [128, 108, 80], 26, 17, 46);
  speck(c, 800, 18, ['#8a7a5c', '#5d4d38', '#a89877', '#6e7d40'], 2, 5);
});
deftex('paver', c => {
  rect(c, 0, 0, TS, TS, '#8d8176');
  const r = rng(19), n = 8, s = TS / n;
  for (let j = 0; j < n; j++) for (let i = -1; i <= n; i++) {
    const x = i * s + (j & 1 ? s / 2 : 0), y = j * s, k = r() * 22;
    c.fillStyle = `rgb(${166 + k},${104 + k},${88 + k})`;
    c.beginPath();
    c.moveTo(x + 4, y + 2); c.lineTo(x + s - 4, y + 2); c.lineTo(x + s - 1, y + s / 2);
    c.lineTo(x + s - 4, y + s - 2); c.lineTo(x + 4, y + s - 2); c.lineTo(x + 1, y + s / 2); c.fill();
  }
  speck(c, 500, 20, ['rgba(40,30,20,.25)', 'rgba(255,240,220,.2)'], 1, 3);
});
deftex('slab', c => {
  grain(c, [172, 170, 164], 14, 21, 22);
  for (let i = 0; i < 4; i++) { rect(c, i * 64, 0, 2, TS, '#817f78'); rect(c, 0, i * 64, TS, 2, '#817f78'); }
});

/* ---- ช่องหน้าต่างด้านยาวของตึก: กว้าง 3.67 ม. สูง 2.9 ม. ---- */
function bayBase(c, seed, tone) {
  grain(c, tone || [232, 230, 222], 9, seed, 14);
  streaks(c, 14, seed + 1, 0.08);
  rect(c, 0, TS - 8, TS, 8, 'rgba(90,86,72,.18)');
}
function glass(c, m, x, y, w, h, top, bot) {
  const gr = c.createLinearGradient(x, y, x + w * 0.4, y + h);
  gr.addColorStop(0, top || '#5b6b72'); gr.addColorStop(1, bot || '#1f272b');
  rect(c, x, y, w, h, gr);
  c.fillStyle = 'rgba(200,225,235,.14)';
  c.beginPath(); c.moveTo(x + w * 0.15, y); c.lineTo(x + w * 0.45, y); c.lineTo(x + w * 0.15, y + h); c.lineTo(x, y + h); c.lineTo(x, y + h * 0.6); c.fill();
  if (m) rect(m, x, y, w, h, '#fff');
}
function winframe(c, x, y, w, h, col) { c.strokeStyle = col; c.lineWidth = 5; c.strokeRect(x, y, w, h); }
function grille(c, m, x, y, w, h, col, vx, hz) {
  c.fillStyle = col;
  for (let i = 0; i <= vx; i++) { c.fillRect(x + i * w / vx - 1.5, y, 3, h); if (m) { m.fillStyle = '#000'; m.fillRect(x + i * w / vx - 1.5, y, 3, h); } }
  for (let j = 0; j <= hz; j++) { c.fillRect(x, y + j * h / hz - 1.5, w, 3); if (m) { m.fillStyle = '#000'; m.fillRect(x, y + j * h / hz - 1.5, w, 3); } }
}
function sill(c, x, y, w) { rect(c, x - 6, y, w + 12, 7, '#cfccc2'); rect(c, x - 6, y + 7, w + 12, 4, 'rgba(60,55,45,.35)'); streaks(c, 3, x | 0, 0.14, y + 8, 4); }

deftex('bayGrille', (c, m) => {
  bayBase(c, 30);
  glass(c, m, 40, 66, 176, 118); winframe(c, 40, 66, 176, 118, '#8b8e8c'); rect(c, 126, 66, 4, 118, '#8b8e8c');
  grille(c, m, 36, 62, 184, 126, '#4a4c4c', 9, 3); sill(c, 40, 188, 176);
});
deftex('bayPink', (c, m) => {
  bayBase(c, 32);
  glass(c, m, 46, 68, 164, 114);
  rect(c, 46, 68, 74, 114, '#b9737f'); for (let i = 0; i < 9; i++) rect(c, 50 + i * 8, 68, 3, 114, 'rgba(90,30,50,.3)');
  if (m) rect(m, 46, 68, 74, 114, '#bbb');
  winframe(c, 46, 68, 164, 114, '#d8d8d0'); rect(c, 126, 68, 4, 114, '#d8d8d0');
  grille(c, m, 46, 68, 164, 114, 'rgba(230,230,225,.85)', 6, 4); sill(c, 46, 186, 164);
});
deftex('bayBlue', (c, m) => {
  bayBase(c, 34);
  glass(c, m, 38, 62, 180, 124);
  rect(c, 130, 62, 88, 124, '#3c6f9c'); for (let i = 0; i < 40; i++) rect(c, 130 + (i * 23) % 80, 64 + (i * 37) % 112, 9, 6, 'rgba(220,235,250,.35)');
  if (m) rect(m, 130, 62, 88, 124, '#999');
  winframe(c, 38, 62, 180, 124, '#53575a'); rect(c, 126, 62, 5, 124, '#53575a'); rect(c, 38, 96, 180, 4, '#53575a');
  sill(c, 38, 190, 180);
});
deftex('bayGreen', (c, m) => {
  bayBase(c, 36);
  glass(c, m, 44, 70, 168, 110);
  winframe(c, 44, 70, 168, 110, '#8b8e8c');
  grille(c, m, 40, 66, 176, 118, '#e3e1d8', 11, 2);
  rect(c, 36, 120, 184, 66, 'rgba(46,128,78,.88)'); for (let i = 0; i < 23; i++) rect(c, 38 + i * 8, 120, 2, 66, 'rgba(10,60,30,.35)');
  sill(c, 44, 186, 168);
});
deftex('bayLaundry', (c, m) => {
  bayBase(c, 38, [218, 212, 196]);
  glass(c, m, 62, 46, 132, 168, '#3d474b', '#15191b'); winframe(c, 62, 46, 132, 168, '#9a988e'); rect(c, 126, 46, 4, 168, '#9a988e');
  rect(c, 8, 62, 240, 4, '#6e6c64');
  const cols = ['#c94f4f', '#3f6fb5', '#e9e4d8', '#e0a53a', '#4c8f6a', '#35373d', '#c778a8'], r = rng(39);
  let x = 18;
  while (x < 224) {
    const w = 22 + r() * 24, h = 40 + r() * 60, col = cols[(r() * cols.length) | 0];
    c.fillStyle = col; c.beginPath(); c.moveTo(x + 4, 66); c.lineTo(x + w - 4, 66); c.lineTo(x + w, 66 + h); c.lineTo(x, 66 + h - 5); c.fill();
    rect(c, x + w * 0.35, 70, 2, h - 8, 'rgba(0,0,0,.18)');
    if (m) rect(m, x, 66, w, h, '#000');
    x += w + 4 + r() * 12;
  }
});
deftex('bayLouver', (c, m) => {
  bayBase(c, 40);
  rect(c, 52, 70, 152, 108, '#394245'); if (m) rect(m, 52, 70, 152, 108, '#ccc');
  for (let i = 0; i < 8; i++) { rect(c, 52, 72 + i * 13.5, 152, 8, 'rgba(160,190,195,.62)'); rect(c, 52, 80 + i * 13.5, 152, 2, 'rgba(20,30,35,.6)'); }
  winframe(c, 52, 70, 152, 108, '#777a76'); rect(c, 126, 70, 5, 108, '#777a76'); sill(c, 52, 182, 152);
});
deftex('bayNight', (c, m) => {
  bayBase(c, 42);
  glass(c, m, 58, 74, 140, 102, '#66757c', '#242c30'); winframe(c, 58, 74, 140, 102, '#e6e4da'); rect(c, 125, 74, 6, 102, '#e6e4da');
  rect(c, 58, 74, 34, 102, 'rgba(222,200,150,.75)');
  sill(c, 58, 180, 140);
});
deftex('door', c => {
  grain(c, [128, 134, 138], 8, 44, 14);
  c.strokeStyle = '#4c5256'; c.lineWidth = 6; c.strokeRect(6, 6, 244, 250); rect(c, 125, 6, 6, 250, '#4c5256');
  rect(c, 108, 130, 10, 30, '#d6d6d0'); rect(c, 138, 130, 10, 30, '#d6d6d0');
  c.fillStyle = 'rgba(30,60,120,.55)'; c.font = 'bold 26px Sarabun, sans-serif'; c.textAlign = 'center'; c.fillText('ห้องปั๊มน้ำ', 128, 74);
  streaks(c, 30, 45, 0.15);
});
deftex('shutter', c => {
  grain(c, [104, 108, 112], 8, 46, 10);
  for (let i = 0; i < 16; i++) { rect(c, 0, i * 16, TS, 3, '#5a5e62'); rect(c, 0, i * 16 + 3, TS, 3, '#9aa0a4'); }
  rect(c, 122, 210, 12, 20, '#2e3134');
});
deftex('corrugated', c => {
  grain(c, [170, 174, 176], 10, 47, 18);
  for (let x = 0; x < TS; x += 16) {
    const gr = c.createLinearGradient(x, 0, x + 16, 0);
    gr.addColorStop(0, 'rgba(30,35,40,.38)'); gr.addColorStop(0.5, 'rgba(255,255,255,.28)'); gr.addColorStop(1, 'rgba(30,35,40,.38)');
    rect(c, x, 0, 16, TS, gr);
  }
  speck(c, 110, 48, ['rgba(140,80,40,.32)', 'rgba(120,70,30,.22)'], 2, 7);
});
deftex('chain', c => {
  c.strokeStyle = '#8f979c'; c.lineWidth = 4;
  for (let i = -TS; i < TS * 2; i += 32) {
    c.beginPath(); c.moveTo(i, 0); c.lineTo(i + TS, TS); c.stroke();
    c.beginPath(); c.moveTo(i, 0); c.lineTo(i - TS, TS); c.stroke();
  }
});
deftex('rustfence', c => {
  c.strokeStyle = '#8a5a38'; c.lineWidth = 4;
  for (let i = 0; i <= TS; i += 25.6) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, TS); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(TS, i); c.stroke(); }
  c.lineWidth = 14; c.strokeStyle = '#7a4c2e'; c.strokeRect(0, 0, TS, TS);
});
deftex('board', c => {
  rect(c, 0, 0, TS, TS, '#8e2f2a'); rect(c, 14, 14, 228, 228, '#d9d0ba');
  const r = rng(50);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    const x = 26 + i * 72 + r() * 8, y = 26 + j * 72 + r() * 8, w = 52 + r() * 12, h = 56 + r() * 10;
    rect(c, x, y, w, h, ['#fff', '#fdf6c8', '#d9ecff', '#fff'][(r() * 4) | 0]);
    for (let k = 0; k < 6; k++) rect(c, x + 5, y + 8 + k * 8, w - 10 - r() * 18, 3, '#66666e');
  }
});
deftex('mailbox', c => {
  rect(c, 0, 0, TS, TS, '#5d6166');
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
    const x = 4 + i * 42, y = 4 + j * 63;
    rect(c, x, y, 38, 58, '#2f3438'); rect(c, x + 2, y + 2, 34, 54, '#474d52');
    rect(c, x + 8, y + 14, 22, 4, '#15181a'); rect(c, x + 10, y + 34, 18, 10, '#e8e6dc');
    rect(c, x + 29, y + 46, 4, 4, '#c9b36a');
  }
});
deftex('shelves', (c, m) => {
  rect(c, 0, 0, TS, TS, '#35302a');
  const r = rng(52), cols = ['#d63a34', '#f2b632', '#2f74c0', '#3fa35b', '#eeeae0', '#e2762f', '#8a4fb0', '#35b6c4'];
  for (let j = 0; j < 5; j++) {
    const y = 8 + j * 50;
    let x = 6;
    while (x < 244) {
      const w = 8 + r() * 16, h = 20 + r() * 22;
      rect(c, x, y + 42 - h, w, h, cols[(r() * cols.length) | 0]);
      rect(c, x + 2, y + 42 - h + h * 0.35, w - 4, h * 0.22, 'rgba(255,255,255,.6)');
      x += w + 2;
    }
    rect(c, 0, y + 42, TS, 7, '#a98c62');
  }
  if (m) rect(m, 0, 0, TS, TS, '#777');
});
deftex('wood', c => {
  grain(c, [140, 104, 68], 14, 54, 20);
  const r = rng(55);
  for (let i = 0; i < 90; i++) rect(c, r() * TS, r() * TS, 20 + r() * 90, 1 + r() * 2, 'rgba(70,40,20,.4)');
  for (let i = 0; i < 6; i++) rect(c, 0, i * 43, TS, 3, '#4a2f1a');
});
deftex('court', c => {
  grain(c, [66, 122, 128], 12, 56, 26);
  speck(c, 400, 57, ['rgba(255,255,255,.15)', 'rgba(0,0,0,.15)'], 1, 4);
});
deftex('field', c => {
  grain(c, [70, 102, 38], 30, 58, 40);
  const r = rng(59);
  for (let j = 0; j < 8; j++) {
    rect(c, 0, j * 32 + 22, TS, 8, 'rgba(84,66,42,.55)');
    for (let i = 0; i < 90; i++) {
      c.fillStyle = ['#5d8a2c', '#7fae3c', '#476e22'][(r() * 3) | 0];
      c.beginPath(); c.ellipse(r() * TS, j * 32 + 8 + r() * 12, 3 + r() * 4, 2 + r() * 3, r() * 3, 0, TAU); c.fill();
    }
  }
});
deftex('cloth', c => {
  rect(c, 0, 0, TS, TS, '#b3243c');
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    c.fillStyle = '#f6cfd6'; c.beginPath(); c.arc(i * 32 + (j & 1 ? 24 : 8), j * 32 + 16, 6, 0, TAU); c.fill();
  }
  for (let i = 0; i < 16; i++) rect(c, i * 16, 0, 5, TS, 'rgba(0,0,0,.12)');
});
deftex('cream', c => { grain(c, [222, 205, 158], 8, 60, 14); streaks(c, 20, 61, 0.07); });
deftex('cement', c => { grain(c, [176, 173, 164], 18, 62, 40); streaks(c, 80, 63, 0.2); speck(c, 300, 64, ['rgba(50,52,40,.3)'], 2, 7); });
deftex('bark', c => {
  grain(c, [112, 90, 70], 22, 65, 34);
  const r = rng(66);
  for (let i = 0; i < 180; i++) rect(c, r() * TS, r() * TS, 2 + r() * 4, 12 + r() * 44, r() < 0.5 ? 'rgba(45,30,20,.55)' : 'rgba(190,170,140,.3)');
});
deftex('vent', c => {
  grain(c, [222, 219, 210], 8, 67, 10);
  for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) {
    rect(c, i * 64 + 7, j * 42 + 8, 50, 28, '#3a3c39');
    rect(c, i * 64 + 7, j * 42 + 17, 50, 6, '#b9b6aa'); rect(c, i * 64 + 7, j * 42 + 29, 50, 5, '#9a978c');
  }
  streaks(c, 26, 68, 0.14);
});
deftex('tiles', c => {
  grain(c, [186, 174, 150], 10, 69, 16);
  for (let i = 0; i < 4; i++) { rect(c, i * 64, 0, 3, TS, '#8e826a'); rect(c, 0, i * 64, TS, 3, '#8e826a'); }
});

/* ---- ใบไม้และหญ้า (พื้นโปร่งใส) ---- */
function leafShape(c, x, y, len, wid, ang, col, vein) {
  c.save(); c.translate(x, y); c.rotate(ang);
  c.fillStyle = col;
  c.beginPath(); c.moveTo(0, 0);
  c.quadraticCurveTo(len * 0.4, -wid, len, 0);
  c.quadraticCurveTo(len * 0.4, wid, 0, 0); c.fill();
  c.strokeStyle = vein || 'rgba(230,245,160,.45)'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(2, 0); c.lineTo(len * 0.9, 0); c.stroke();
  c.restore();
}
function cluster(c, seed, n, lmin, lmax, wr, cols, radius) {
  const r = rng(seed);
  c.strokeStyle = '#5b4630'; c.lineWidth = 3;
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; c.beginPath(); c.moveTo(128, 128); c.quadraticCurveTo(128 + Math.cos(a + 0.4) * 40, 128 + Math.sin(a + 0.4) * 40, 128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84); c.stroke(); }
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * (radius || 88), len = lmin + r() * (lmax - lmin);
    const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
    const k = i / n;   // ใบชั้นหลังเข้มกว่า
    const col = cols[clamp(Math.floor(k * cols.length + (r() - 0.5) * 1.6), 0, cols.length - 1)];
    let ang = a + (r() - 0.5) * 1.4;
    const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len;
    let L = len;
    const over = Math.hypot(ex - 128, ey - 128) - 124;
    if (over > 0) L = len - over;
    if (L > 8) leafShape(c, x, y, L, L * wr, ang, col);
  }
}
deftex('leafA', c => cluster(c, 70, 190, 28, 50, 0.3, ['#23491a', '#2f5e1f', '#417525', '#57902c', '#72a834', '#97c23f']));
deftex('leafB', c => cluster(c, 71, 430, 13, 24, 0.44, ['#2c4f16', '#43691c', '#5e8723', '#7ea52b', '#a3c138', '#c6d455']));
deftex('leafC', c => cluster(c, 72, 120, 40, 66, 0.2, ['#1d4420', '#28592a', '#357034', '#47893c', '#63a444']));
deftex('flower', c => {
  cluster(c, 73, 230, 16, 26, 0.45, ['#24481a', '#33601f', '#487a27', '#5d9030']);
  const r = rng(74);
  for (let i = 0; i < 36; i++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 92, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
    const col = ['#e8333f', '#ff5a4f', '#d81f5c'][(r() * 3) | 0];
    for (let k = 0; k < 5; k++) { c.fillStyle = col; c.beginPath(); c.arc(x + Math.cos(k / 5 * TAU) * 5, y + Math.sin(k / 5 * TAU) * 5, 4.6, 0, TAU); c.fill(); }
    c.fillStyle = '#ffd34a'; c.beginPath(); c.arc(x, y, 2.6, 0, TAU); c.fill();
  }
});
deftex('frond', c => {
  c.strokeStyle = '#7b8a34'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 128); c.quadraticCurveTo(128, 120, 252, 128); c.stroke();
  const r = rng(75);
  for (let i = 0; i < 30; i++) {
    const x = 10 + i * 7.8, len = 108 * Math.sin((i + 3) / 36 * PI) + 14;
    for (const s of [-1, 1]) leafShape(c, x, 128, len, 7.5, s * (1.05 - i * 0.018 + r() * 0.1), ['#2f6420', '#417c27', '#59962e', '#6fa836'][(r() * 4) | 0]);
  }
});
deftex('banana', c => {
  leafShape(c, 4, 128, 248, 112, 0, '#4c8a2a', '#c9dd7a');
  leafShape(c, 8, 128, 232, 90, 0, '#5c9c31', '#c9dd7a');
  c.strokeStyle = 'rgba(30,70,15,.35)'; c.lineWidth = 2;
  for (let i = 0; i < 20; i++) for (const s of [-1, 1]) { c.beginPath(); c.moveTo(24 + i * 10, 128); c.quadraticCurveTo(44 + i * 10, 128 + s * 26, 62 + i * 10, 128 + s * 52 * Math.sin((i + 4) / 28 * PI)); c.stroke(); }
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000';
  const r = rng(76);
  for (let i = 0; i < 7; i++) { const x = 50 + r() * 160, s = r() < 0.5 ? -1 : 1; c.beginPath(); c.moveTo(x, 128 + s * 14); c.lineTo(x + 26, 128 + s * 80); c.lineTo(x + 34, 128 + s * 76); c.fill(); }
  c.globalCompositeOperation = 'source-over';
});
deftex('tuft', c => {
  const r = rng(77);
  for (let i = 0; i < 70; i++) {
    const x = 40 + r() * 176, h = 90 + r() * 160, lean = (r() - 0.5) * 100;
    c.fillStyle = ['#3f6a1f', '#57852a', '#72a032', '#8fb640', '#a9c354'][(r() * 5) | 0];
    c.beginPath(); c.moveTo(x - 5, 256); c.quadraticCurveTo(x + lean * 0.2 - 3, 256 - h * 0.6, x + lean, 256 - h); c.quadraticCurveTo(x + lean * 0.2 + 5, 256 - h * 0.6, x + 5, 256); c.fill();
  }
});
deftex('leafOne', c => leafShape(c, 20, 128, 216, 74, 0, '#c9a13a', '#7a5a14'));

/* ---- ภาพป้าย (atlas 1024x1024) ---- */
const SIGN = {};   // ชื่อ -> [u0,v0,u1,v1]
function paintSigns() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024;
  const c = cv.getContext('2d');
  const F = 'Kanit, Sarabun, "Noto Sans Thai", sans-serif';
  const put = (name, x, y, w, h, fn) => {
    c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip(); fn(w, h); c.restore();
    SIGN[name] = [(x + 1) / 1024, (y + 1) / 1024, (x + w - 1) / 1024, (y + h - 1) / 1024];
  };
  const text = (s, x, y, size, col, maxw, weight) => {
    c.fillStyle = col; c.font = `${weight || 600} ${size}px ${F}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y, maxw);
  };
  put('village', 0, 0, 384, 576, (w, h) => {
    rect(c, 0, 0, w, h, '#e9ebe6');
    c.fillStyle = '#6f93b8'; c.beginPath(); c.moveTo(0, h); c.lineTo(w, h * 0.55); c.lineTo(w, h); c.fill();
    c.strokeStyle = '#243a5e'; c.lineWidth = 12; c.strokeRect(122, 44, 140, 132);
    c.beginPath(); c.moveTo(136, 130); c.lineTo(192, 78); c.lineTo(248, 130); c.moveTo(160, 118); c.lineTo(160, 160); c.lineTo(224, 160); c.lineTo(224, 118); c.stroke();
    text('บ้านเอื้ออาทร', w / 2, 236, 52, '#1c2e50', w - 24);
    text('ลำลูกกา คลอง 4', w / 2, 300, 46, '#1c2e50', w - 24);
    text('การเคหะแห่งชาติ', w / 2, 362, 34, '#33466b', w - 40, 500);
  });
  for (let i = 1; i <= 10; i++) {
    put('n' + i, 384 + ((i - 1) % 5) * 128, Math.floor((i - 1) / 5) * 128, 128, 128, () => {
      rect(c, 0, 0, 128, 128, '#e4e2da'); text(String(i), 64, 68, 92, '#3b4148', 116, 700);
    });
  }
  put('uturn', 384, 256, 192, 256, (w) => {
    rect(c, 0, 0, w, 256, '#e8e6de');
    c.fillStyle = '#c92f26'; c.beginPath(); c.arc(96, 84, 70, 0, TAU); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 18; c.beginPath(); c.moveTo(68, 70); c.lineTo(68, 100); c.arc(96, 100, 28, PI, 0, true); c.lineTo(124, 72); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(124, 36); c.lineTo(150, 74); c.lineTo(98, 74); c.fill();
    text('เท่านั้น', 96, 200, 56, '#c92f26', 180);
  });
  put('shop', 576, 256, 448, 128, (w, h) => {
    rect(c, 0, 0, w, h, '#1f6fc2'); rect(c, 0, h - 26, w, 26, '#d8342c');
    text('ร้านชำ', w / 2, 52, 72, '#fff', w - 30, 700); text('น้ำแข็ง • เครื่องดื่ม • ของใช้', w / 2, 114, 24, '#fff', w - 20, 500);
  });
  put('ads', 576, 384, 448, 128, (w, h) => {
    rect(c, 0, 0, w, h, '#f4f1e6'); rect(c, 0, 0, 150, h, '#d8342c');
    text('เติมเงิน', 75, 44, 40, '#fff', 140); text('ทุกเครือข่าย', 75, 90, 24, '#fff', 140);
    text('ซักผ้า อบผ้า', 300, 44, 46, '#1f4f9c', 270); text('แก๊ส • ข้าวสาร • น้ำดื่ม', 300, 94, 30, '#333', 280, 500);
  });
  put('office', 0, 576, 512, 128, (w, h) => {
    rect(c, 0, 0, w, h, '#f1ede0'); c.strokeStyle = '#5b3f8c'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8);
    text('จุดประชาสัมพันธ์ (นิติ)', w / 2, 46, 46, '#40296b', w - 30, 700); text('และห้องเรียน กศน.', w / 2, 96, 34, '#40296b', w - 30, 500);
  });
  put('toilet', 512, 576, 256, 96, (w, h) => { rect(c, 0, 0, w, h, '#1f5f9e'); text('ห้องน้ำ', w / 2, h / 2 + 2, 60, '#fff', w - 20); });
  put('skewer', 768, 576, 256, 96, (w, h) => { rect(c, 0, 0, w, h, '#ffd23f'); text('ลูกชิ้นปิ้ง', w / 2, h / 2 + 2, 52, '#b3243c', w - 16, 700); });
  put('pond', 0, 704, 384, 128, (w, h) => { rect(c, 0, 0, w, h, '#fff'); c.strokeStyle = '#c92f26'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); text('บ่อบำบัดน้ำเสีย', w / 2, 44, 46, '#c92f26', w - 24, 700); text('ห้ามทิ้งขยะ', w / 2, 94, 34, '#333', w - 24, 500); });
  put('bin', 384, 704, 256, 128, (w, h) => { rect(c, 0, 0, w, h, '#2f8f45'); text('ทิ้งขยะที่นี่', w / 2, 64, 38, '#fff', w - 20); });
  put('notice', 640, 704, 384, 128, (w, h) => { rect(c, 0, 0, w, h, '#1d55a5'); text('ประชาสัมพันธ์', w / 2, 44, 46, '#fff', w - 20); text('ช่วยกันรักษาความสะอาด', w / 2, 94, 30, '#ffe06a', w - 20, 500); });
  put('clock', 0, 832, 256, 96, (w, h) => { rect(c, 0, 0, w, h, '#f1ede0'); text('ศาลพระภูมิ', w / 2, 48, 40, '#7a5a10', w - 16); });
  return cv;
}

function buildTextures(gl) {
  const arr = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, arr);
  const levels = 9;
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, TS, TS, TEXLIST.length);
  const cv = document.createElement('canvas'); cv.width = cv.height = TS;
  const mv = document.createElement('canvas'); mv.width = mv.height = TS;
  const c = cv.getContext('2d', { willReadFrequently: true }), m = mv.getContext('2d', { willReadFrequently: true });
  TEXLIST.forEach(([name, fn], i) => {
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, TS, TS);
    m.fillStyle = '#000'; m.fillRect(0, 0, TS, TS);
    c.save(); m.save(); fn(c, m); c.restore(); m.restore();
    const img = c.getImageData(0, 0, TS, TS), d = img.data, md = m.getImageData(0, 0, TS, TS).data;
    let cut = false;
    for (let p = 3; p < d.length; p += 4) if (d[p] < 200) { cut = true; break; }
    if (!cut) { for (let p = 0; p < d.length; p += 4) d[p + 3] = 255 - (md[p] >> 1); }
    else {
      /* เติมสีใต้พื้นที่โปร่งใสด้วยสีเฉลี่ย กันขอบดำเวลาย่อ */
      let r = 0, g = 0, b = 0, n = 0;
      for (let p = 0; p < d.length; p += 4) if (d[p + 3] > 200) { r += d[p]; g += d[p + 1]; b += d[p + 2]; n++; }
      for (let p = 0; p < d.length; p += 4) if (d[p + 3] < 8) { d[p] = r / n; d[p + 1] = g / n; d[p + 2] = b / n; }
    }
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, TS, TS, 1, gl.RGBA, gl.UNSIGNED_BYTE, img);
  });
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
  const ext = gl.getExtension('EXT_texture_filter_anisotropic');
  if (ext) gl.texParameterf(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);

  const sign = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, sign);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paintSigns());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  gl.activeTexture(gl.TEXTURE0);
  return { arr, sign };
}
