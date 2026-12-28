'use strict';
/* หน้าจอ: แถบสถานะ แผนที่ย่อ กล่องสนทนา และปุ่มควบคุมสัมผัส */
const $ = id => document.getElementById(id);
const Input = { fwd: 0, side: 0, run: false, jump: false, keys: {}, joy: null, look: null, sens: 1 };
const UI = {
  toastT: 0, openedAt: 0, dialogOpen: false, menuOpen: false, mapBig: false, action: null,
  toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(this.toastT); this.toastT = setTimeout(() => t.classList.remove('on'), 2800);
  },
  fade(msg) {
    const f = $('fade'); $('fadeText').textContent = msg; f.classList.add('on'); Rd.lastShadow = null;
    setTimeout(() => f.classList.remove('on'), 1300);
  },
  dialog(d) {
    if (!this.dialogOpen) this.openedAt = performance.now();
    this.dialogOpen = true; Input.fwd = Input.side = 0; Input.keys = {};
    $('dlgWho').textContent = d.who; $('dlgText').textContent = d.text;
    const box = $('dlgOpts'); box.textContent = '';
    for (const [label, fn, stay] of d.opts) {
      const b = document.createElement('button'); b.textContent = label;
      b.onclick = () => { if (performance.now() - this.openedAt < 320) return; if (!stay) this.closeDialog(); fn(); this.hud(); if (stay && this.dialogOpen) this.refresh(d, label); };
      box.appendChild(b);
    }
    const c = document.createElement('button'); c.textContent = 'ปิด'; c.className = 'close'; c.onclick = () => { if (performance.now() - this.openedAt >= 320) this.closeDialog(); }; box.appendChild(c);
    $('dialog').classList.add('on');
  },
  refresh(d) {
    /* อัปเดตตัวเลขในร้านหลังซื้อ โดยไม่ปิดกล่อง */
    if ($('dlgWho').textContent !== d.who || !d.who.includes('ร้านชำ')) return;
    const p = places.find(q => q.name === 'ร้านชำ'); if (p) this.dialog(p.dlg());
  },
  closeDialog() { this.dialogOpen = false; $('dialog').classList.remove('on'); },
  timeLabel() {
    const h = Math.floor(S.time), m = Math.floor((S.time - h) * 60);
    const part = h < 5 ? 'กลางดึก' : h < 11 ? 'เช้า' : h < 13 ? 'เที่ยง' : h < 16 ? 'บ่าย' : h < 19 ? 'เย็น' : 'ค่ำ';
    return `${part} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  },
  hud() {
    if (!S.v) return;
    for (const [k, id] of [['food', 'bFood'], ['energy', 'bEnergy'], ['joy', 'bJoy']]) {
      const e = $(id); e.style.width = S[k] + '%'; e.parentElement.classList.toggle('low', S[k] < 20);
    }
    $('clock').textContent = this.timeLabel(); $('day').textContent = 'วันที่ ' + S.day;
    $('money').textContent = '฿' + S.money;
    $('bag').textContent = `ขวด ${S.bottles} · อาหารแมว ${S.catfood}`;
    let q = '';
    if (S.parcel) { const b = bdBy(S.parcel.to); q = `📦 ส่งตึก ${S.parcel.to} · ${Math.round(Math.hypot(P.x - b.door.x, P.z - b.door.z))} ม.`; }
    else { const g = GOALS.find(g => S.goals[g[0]] < g[1]); q = g ? `◇ ${g[2]} ${Math.min(S.goals[g[0]], g[1])}/${g[1]}` : '✓ ภารกิจวันนี้ครบแล้ว'; }
    $('quest').textContent = q;
  },
  goalsDialog() {
    this.dialog({ who: `ภารกิจวันที่ ${S.day}`, text: GOALS.map(g => `${S.goals[g[0]] >= g[1] ? '✓' : '○'} ${g[2]} ${Math.min(S.goals[g[0]], g[1])}/${g[1]}`).join('\n') + '\n\nครบทุกข้อรับโบนัส 100 บาท', opts: [] });
  }
};

/* ---------- แผนที่ (วางทิศเหมือนภาพถ่ายของหมู่บ้าน) ---------- */
const MAP = { x0: -140, z0: -62, w: 270, h: 124, k: 5 };
let mapBase = null;
function drawMapBase() {
  const c = document.createElement('canvas'); c.width = MAP.w * MAP.k; c.height = MAP.h * MAP.k;
  const g = c.getContext('2d');
  g.scale(MAP.k, MAP.k); g.translate(-MAP.x0, -MAP.z0);
  const fill = (x0, z0, x1, z1, col) => { g.fillStyle = col; g.fillRect(x0, z0, x1 - x0, z1 - z0); };
  fill(MAP.x0, MAP.z0, MAP.x0 + MAP.w, MAP.z0 + MAP.h, '#3f6134');
  fill(-90, -62, 122, -54, '#4d7a3a');
  fill(-190, 57, 190, 80, '#234a42'); fill(124, -62, 140, 57, '#234a42');
  fill(-136, -62, -108, 62, '#6f7072'); fill(-122.8, -62, -121, 62, '#4d7a3a');
  for (const p of paved) if (p[0] > -109 && p[2] - p[0] > 2 && p[3] - p[1] > 2) fill(p[0], p[1], p[2], p[3], '#a7a49b');
  fill(-102, 13, -83, 42, '#2d4a30'); fill(31, 28, 52, 41.5, '#47828a');
  g.fillStyle = 'rgba(28,66,24,.75)';
  for (const f of foliage) if ((f.t === 'big' || f.t === 'mid') && f.x > -110 && f.x < 122 && f.z > -55 && f.z < 57) { g.beginPath(); g.arc(f.x, f.z, f.t === 'big' ? 2.2 : 1.4, 0, TAU); g.fill(); }
  for (const b of BUILDINGS) {
    fill(b.x0, b.z0, b.x1, b.z1, '#c4683f');
    g.strokeStyle = '#8c4327'; g.lineWidth = 0.6; g.strokeRect(b.x0, b.z0, BW, BD);
    g.beginPath(); g.moveTo(b.x0, b.zFar); g.lineTo(b.cx, b.zFar + b.dir * 8); g.lineTo(b.x1, b.zFar); g.moveTo(b.cx, b.zFar + b.dir * 8); g.lineTo(b.cx, b.zEnd); g.stroke();
    fill(b.cx - 3.2, b.zEnd - b.dir * 3.5, b.cx + 3.2, b.zEnd, '#eceae2');
  }
  fill(-97, -23, -78, -5, '#b5553a'); fill(-100.4, -32.4, -97.6, -29.6, '#b5553a'); fill(26, 14, 38, 24, '#c9ced2');
  return c;
}
const MAP_LABELS = [[-87.5, -14, 'นิติ · กศน.'], [-99, -37, 'ห้องน้ำ'], [32, 19, 'ร้านชำ'], [41.5, 35, 'สนาม'], [-92.5, 28, 'บ่อน้ำเสีย'], [9, -3, 'ลูกชิ้น'], [112, 9, 'โต๊ะ'], [-75, -27, 'ศาล'], [0, 55.5, 'คลองสี่']];
function paintMap(cv, big) {
  const g = cv.getContext('2d'), w = cv.width, h = cv.height;
  g.save(); g.clearRect(0, 0, w, h);
  let scale;
  if (big) { scale = Math.min(w / 252, h / 120); g.translate(w / 2, h / 2); g.scale(scale, scale); g.translate(4, -2); }
  else { scale = w / 80; g.translate(w / 2, h / 2); g.scale(scale, scale); g.translate(-P.x, -P.z); }
  g.drawImage(mapBase, MAP.x0, MAP.z0, MAP.w, MAP.h);
  const px = v => v / scale;
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const label = (x, z, s, size) => { g.font = `700 ${size}px Kanit, sans-serif`; g.lineWidth = size * 0.28; g.strokeStyle = 'rgba(20,24,40,.85)'; g.strokeText(s, x, z); g.fillStyle = '#fff'; g.fillText(s, x, z); };
  if (big) { for (const b of BUILDINGS) label(b.cx, (b.z0 + b.z1) / 2, 'ตึก' + b.n, 6.4); for (const [x, z, s] of MAP_LABELS) label(x, z, s, 4.2); }
  else for (const b of BUILDINGS) label(b.cx, (b.z0 + b.z1) / 2, String(b.n), px(18));
  const dot = (x, z, r, col) => { g.beginPath(); g.arc(x, z, r, 0, TAU); g.fillStyle = col; g.fill(); g.lineWidth = r * 0.35; g.strokeStyle = '#fff'; g.stroke(); };
  const unit = big ? 1.8 : px(5);
  dot(bdBy(S.home).door.x, bdBy(S.home).door.z, unit, '#2e9be8');
  if (!P.riding) dot(S.moto.x, S.moto.z, unit * 0.8, '#e0403a');
  if (S.parcel) { const b = bdBy(S.parcel.to); let x = b.door.x, z = b.door.z; if (!big) { const r = 36; x = clamp(x, P.x - r, P.x + r); z = clamp(z, P.z - r, P.z + r); } dot(x, z, unit * 1.3, '#ffc61a'); }
  g.translate(P.x, P.z); g.rotate(P.yaw);
  const a = big ? 4.5 : px(10);
  g.beginPath(); g.moveTo(a, 0); g.lineTo(-a * 0.75, a * 0.7); g.lineTo(-a * 0.35, 0); g.lineTo(-a * 0.75, -a * 0.7); g.closePath();
  g.fillStyle = '#ffe14a'; g.fill(); g.lineWidth = a * 0.18; g.strokeStyle = '#1b1f30'; g.stroke();
  g.restore();
}
function setMapBig(v) {
  UI.mapBig = v; $('bigmap').classList.toggle('on', v);
  if (v) { const c = $('bigcanvas'), d = Math.min(2, devicePixelRatio || 1); c.width = c.clientWidth * d; c.height = c.clientHeight * d; paintMap(c, true); }
}

/* ---------- การควบคุม ---------- */
function initInput(canvas) {
  const joyBase = $('joyBase'), joyKnob = $('joyKnob');
  const R = 56;
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (UI.dialogOpen || UI.menuOpen) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ไม่เป็นไร */ }
    const touch = e.pointerType !== 'mouse';
    if (touch && e.clientX < innerWidth * 0.45 && !Input.joy) {
      Input.joy = { id: e.pointerId, x: e.clientX, y: e.clientY };
      joyBase.style.left = e.clientX + 'px'; joyBase.style.top = e.clientY + 'px'; joyBase.classList.add('on'); joyKnob.style.transform = '';
    } else if (!Input.look) Input.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('pointermove', e => {
    const j = Input.joy, l = Input.look;
    if (j && e.pointerId === j.id) {
      let dx = e.clientX - j.x, dy = e.clientY - j.y; const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      joyKnob.style.transform = `translate(${dx}px,${dy}px)`;
      Input.side = dx / R; Input.fwd = -dy / R;
      Input.joyRun = d > R * 1.55;
    } else if (l && e.pointerId === l.id) {
      const k = (e.pointerType === 'mouse' ? 0.0032 : 0.0052) * Input.sens;
      P.yaw += (e.clientX - l.x) * k; P.pitch = clamp(P.pitch - (e.clientY - l.y) * k, -1.35, 1.35);
      l.x = e.clientX; l.y = e.clientY;
    }
  });
  const up = e => {
    if (Input.joy && e.pointerId === Input.joy.id) { Input.joy = null; Input.fwd = Input.side = 0; Input.joyRun = false; joyBase.classList.remove('on'); }
    if (Input.look && e.pointerId === Input.look.id) Input.look = null;
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    if (!S.v) return;
    const k = e.code;
    if (k === 'Escape') { UI.closeDialog(); setMapBig(false); setMenu(false); return; }
    if (k === 'KeyM') { setMapBig(!UI.mapBig); return; }
    if (UI.dialogOpen || UI.menuOpen) return;
    Input.keys[k] = true;
    if (k === 'KeyE' || k === 'Enter') doAction();
    if (k === 'Space') { Input.jump = true; e.preventDefault(); }
    if (k.startsWith('Arrow')) e.preventDefault();
  });
  addEventListener('keyup', e => { Input.keys[e.code] = false; });
  addEventListener('blur', () => { Input.keys = {}; });

  /* ใช้ pointerdown เพื่อให้กดได้ขณะอีกนิ้วลากจอยสติ๊กอยู่ */
  const press = (id, fn) => {
    const el = $(id);
    el.addEventListener('pointerdown', e => { e.preventDefault(); fn(); });
    el.addEventListener('click', e => { if (e.detail === 0) fn(); });   // คีย์บอร์ด
  };
  press('act', doAction);
  press('jump', () => { Input.jump = true; });
  press('run', () => { Input.run = !Input.run; $('run').classList.toggle('on', Input.run); });
  $('mini').onclick = () => setMapBig(true);
  $('bigmap').onclick = () => setMapBig(false);
  $('quest').onclick = () => UI.goalsDialog();
  $('menuBtn').onclick = () => setMenu(true);
}
function doAction() {
  if (UI.dialogOpen || UI.menuOpen) return;
  const a = findAction();
  if (a) { a.run(); UI.hud(); }
}
function setMenu(v) { UI.menuOpen = v; $('menu').classList.toggle('on', v); if (v) { Input.keys = {}; Input.fwd = Input.side = 0; } }
