'use strict';
/* วงรอบหลักของเกม */
const Game = { started: false, t: 0, last: 0, speed: 1, ft: 16, ftN: 0, uiT: 0, saveT: 0, glare: 0, leaves: [], fov: 62 };
const I4 = M4.ident();

function drawMesh(m, model) {
  const gl = Rd.gl;
  gl.uniformMatrix4fv(Rd.world.u.uModel, false, model);
  gl.bindVertexArray(m.vao);
  gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
}
function drawPerson(n, camx, camz, fr) {
  const d = Math.hypot(n.x - camx, n.z - camz);
  if (d > 110 || n.hidden || !M4.boxVisible(fr, [n.x - 1, 0, n.z - 1], [n.x + 1, 2, n.z + 1])) return;
  const m = DM.people[n.m], s = n.s;
  const sit = n.sit ? 1 : 0;
  const breathe = Math.sin(Game.t * 1.7 + n.phase) * 0.006;
  const base = M4.trs(n.x, sit ? -0.38 : breathe + (n.moving ? Math.abs(Math.sin(n.phase)) * 0.035 : 0), n.z, n.yaw, 0, s);
  drawMesh(m.body, base);
  const sw = n.moving ? Math.sin(n.phase) * 0.6 : 0;
  for (const side of [-1, 1]) {
    drawMesh(m.leg, M4.mul(base, M4.trs(0, 0.88, side * 0.095, 0, sit ? 1.45 : sw * side, 1)));
    drawMesh(m.arm, M4.mul(base, M4.trs(0, 1.38, side * 0.245, 0, sit ? 0.55 : -sw * side * 0.8 + 0.04, 1)));
  }
}
function drawDynamic(fr) {
  for (const n of npcs) drawPerson(n, P.x, P.z, fr);
  for (const c of cats) {
    if (Math.hypot(c.x - P.x, c.z - P.z) > 60) continue;
    const base = M4.trs(c.x, c.moving ? Math.abs(Math.sin(c.phase)) * 0.015 : 0, c.z, c.yaw, 0, 1.05);
    drawMesh(DM.cats[c.m].body, base);
    drawMesh(DM.cats[c.m].tail, M4.mul(base, M4.trs(-0.19, 0.25, 0, 0, Math.sin(Game.t * 2 + c.phase) * 0.35, 1)));
  }
  for (const d of dogs) if (Math.hypot(d.x - P.x, d.z - P.z) < 70) drawMesh(DM.dog, M4.trs(d.x, Math.sin(Game.t * 2) * 0.006, d.z, d.yaw, 0, 1));
  for (const v of traffic) {
    const L = TRAFFIC_LANES[v.lane];
    if (v.lane === 4) {
      if (S.time < 6 || S.time > 21) continue;
      const base = M4.trs(v.z, 0, L[0], 0, 0, 1);
      drawMesh(DM.moto, base);
      const r = DM.people[4];
      const rb = M4.mul(base, M4.trs(-0.22, -0.08, 0, 0, 0, 1));
      drawMesh(r.body, rb);
      for (const s of [-1, 1]) { drawMesh(r.leg, M4.mul(rb, M4.trs(0, 0.88, s * 0.14, 0, 1.25, 0.85))); drawMesh(r.arm, M4.mul(rb, M4.trs(0, 1.36, s * 0.23, 0, 1.05, 1))); }
      continue;
    }
    if (!M4.boxVisible(fr, [L[0] - 4, 0, v.z - 4], [L[0] + 4, 4, v.z + 4])) continue;
    drawMesh(v.m < 0 ? DM.truck : DM.cars[v.m], M4.trs(L[0], 0.02, v.z, L[2], 0, 1));
  }
  if (!P.riding) drawMesh(DM.moto, M4.trs(S.moto.x, 0, S.moto.z, S.moto.yaw, 0, 1));
  else drawMesh(DM.handle, M4.trs(P.x + Math.cos(P.yaw) * 0.1, Math.sin(Game.t * 31) * 0.003 * (1 + P.speed * 0.2), P.z + Math.sin(P.yaw) * 0.1, P.yaw, 0, 1));
  for (const b of bottles) if (!b.got && Math.hypot(b.x - P.x, b.z - P.z) < 60) drawMesh(DM.bottle, M4.trs(b.x, 0.12 + Math.sin(Game.t * 3 + b.x) * 0.04, b.z, Game.t * 1.5 + b.z, 0.25, 1.15));
  if (S.parcel) { const b = bdBy(S.parcel.to); drawMesh(DM.marker, M4.trs(b.door.x, 3.4 + Math.sin(Game.t * 2.5) * 0.25, b.zEnd + b.dir * 0.7, Game.t * 2, 0, 1.3)); }
  for (const b of birds) {
    if (S.time < 5.8 || S.time > 18.3) break;
    const x = b.cx + Math.cos(b.a) * b.r, z = b.cz + Math.sin(b.a) * b.r, yaw = b.a + (b.w > 0 ? PI / 2 : -PI / 2);
    const flap = Math.sin(Game.t * 9 + b.r);
    for (const s of [-1, 1]) {
      const m = M4.trs(x, b.h + flap * 0.1, z, yaw, 0, 1.3);
      const w = M4.ident(); const a = flap * 0.7;
      w[5] = Math.cos(a); w[6] = Math.sin(a) * s; w[9] = -Math.sin(a) * s; w[10] = Math.cos(a) * s; w[10] = s * Math.cos(a); w[9] = -Math.sin(a) * s; w[6] = Math.sin(a);
      drawMesh(DM.bird, M4.mul(m, w));
    }
  }
}

/* ใบไม้ร่วงรอบตัว */
function initLeaves(gl) {
  const n = 70, data = new Float32Array(n * 8);
  for (let i = 0; i < n; i++) Game.leaves.push({ x: 0, y: -1, z: 0, v: 0, ph: Math.random() * TAU });
  const o = instanceVAO(gl, PROTO.leafOne, data, gl.DYNAMIC_DRAW);
  Game.leafVAO = o.vao; Game.leafBuf = o.ib; Game.leafData = data;
  Game.trees = foliage.filter(f => (f.t === 'big' || f.t === 'mid') && Math.abs(f.x) < 125 && Math.abs(f.z) < 58);
}
function updateLeaves(dt) {
  const near = Game.trees.filter(f => Math.abs(f.x - P.x) < 28 && Math.abs(f.z - P.z) < 28);
  Game.leaves.forEach((l, i) => {
    if (l.y <= 0.03) {
      l.rest = (l.rest || 0) - dt;
      if (l.rest <= 0 && near.length) {
        const t = near[(Math.random() * near.length) | 0];
        l.x = t.x + (Math.random() - 0.5) * 4 * t.s; l.z = t.z + (Math.random() - 0.5) * 4 * t.s;
        l.y = (3 + Math.random() * 3) * t.s; l.v = 0.35 + Math.random() * 0.35; l.rest = 2 + Math.random() * 5;
      }
    } else {
      l.y -= l.v * dt;
      l.x += (Math.sin(Game.t * 1.7 + l.ph) * 0.5 + 0.18) * dt; l.z += Math.cos(Game.t * 1.3 + l.ph) * 0.4 * dt;
    }
    Game.leafData.set([l.x, Math.max(0.035, l.y), l.z, l.y < 0 ? 0 : 1, l.y > 0.05 ? Game.t * 2 + l.ph : l.ph, 1, l.ph, 0], i * 8);
  });
  const gl = Rd.gl;
  gl.bindBuffer(gl.ARRAY_BUFFER, Game.leafBuf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, Game.leafData);
}

function sunBlocked(ex, ey, ez, d) {
  for (const b of occluders) {
    let t0 = 0, t1 = 1e9, hit = true;
    const o = [ex, ey, ez];
    for (let a = 0; a < 3; a++) {
      if (Math.abs(d[a]) < 1e-6) { if (o[a] < b[a] || o[a] > b[a + 3]) { hit = false; break; } continue; }
      let p = (b[a] - o[a]) / d[a], q = (b[a + 3] - o[a]) / d[a];
      if (p > q) { const s = p; p = q; q = s; }
      t0 = Math.max(t0, p); t1 = Math.min(t1, q);
      if (t0 > t1) { hit = false; break; }
    }
    if (hit) return true;
  }
  return false;
}

function resize() {
  const c = Rd.canvas, Q = QUALITY[Rd.q];
  const dpr = Math.min(devicePixelRatio || 1, Q.dpr) * Rd.scale;
  const w = Math.max(2, Math.round(c.clientWidth * dpr)), h = Math.max(2, Math.round(c.clientHeight * dpr));
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
}
function setQuality(q) {
  Rd.q = q; Rd.scale = 1;
  if (Rd.shSize !== QUALITY[q].shadow) makeShadowTarget(QUALITY[q].shadow);
  Rd.lastShadow = null;
}

function render(dt) {
  const gl = Rd.gl;
  resize();
  const time = Game.t;
  const L = lighting(S.time);
  const eyeH = P.riding ? 1.42 : 1.6;
  const bob = !P.riding && P.speed > 0.4 && P.y === 0 ? Math.sin(P.bob * 2.4) * 0.035 : 0;
  let ex = P.x, ey = eyeH + P.y + bob, ez = P.z;
  let cy = P.yaw, cp = P.pitch;
  if (!Game.started) {   // กล้องบินชมหมู่บ้านหน้าเมนู
    const a = time * 0.05 + 2.35;
    ex = 8 + Math.cos(a) * 86; ez = Math.sin(a) * 66; ey = 34;
    cy = Math.atan2(-ez, 8 - ex); cp = -Math.atan2(30, Math.hypot(8 - ex, ez));
  }
  if (Game.cam) { [ex, ey, ez, cy, cp] = Game.cam; }
  const dir = [Math.cos(cy) * Math.cos(cp), Math.sin(cp), Math.sin(cy) * Math.cos(cp)];
  const asp = gl.canvas.width / gl.canvas.height;
  const fovy = (asp > 1.2 ? Game.fov : asp > 0.8 ? 68 : 76) * PI / 180;
  const view = M4.lookAt([ex, ey, ez], [ex + dir[0], ey + dir[1], ez + dir[2]], [0, 1, 0]);
  const vp = M4.mul(M4.perspective(fovy, asp, 0.12, 520), view);
  const fr = M4.frustum(vp);

  const lampSorted = lamps.map(l => [l, (l[0] - ex) ** 2 + (l[2] - ez) ** 2]).sort((a, b) => a[1] - b[1]);
  const lampArr = new Float32Array(24);
  for (let i = 0; i < 8; i++) lampArr.set(lampSorted[i] ? lampSorted[i][0] : [0, -99, 0], i * 3);

  renderShadow(L, Game.started ? P.x : 0, Game.started ? P.z : 0, time);

  gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
  gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  gl.clearColor(L.hor[0], L.hor[1], L.hor[2], 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  const cam = [ex, ey, ez];
  /* สิ่งปลูกสร้าง (ใกล้ก่อน) */
  setLight(Rd.world, L, cam, time, lampArr);
  gl.uniformMatrix4fv(Rd.world.u.uVP, false, vp);
  gl.uniformMatrix4fv(Rd.world.u.uModel, false, I4);
  const vis = Rd.chunks.filter(m => M4.boxVisible(fr, m.mn, m.mx)).sort((a, b) => Math.abs((a.mn[0] + a.mx[0]) / 2 - ex) - Math.abs((b.mn[0] + b.mx[0]) / 2 - ex));
  for (const m of vis) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); }
  drawDynamic(fr);

  /* ต้นไม้ใบหญ้า */
  setLight(Rd.fol, L, cam, time, lampArr);
  gl.uniformMatrix4fv(Rd.fol.u.uVP, false, vp);
  gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  const Q = QUALITY[Rd.q];
  for (const c of folCells) {
    const d = Math.hypot(c.cx - ex, c.cz - ez);
    if (c.t === 'tuft' && d > Q.grass + 16) continue;
    if (d > 260 || !M4.boxVisible(fr, c.mn, c.mx)) continue;
    const m = PROTO[c.t];
    let n = m.count;
    if (d > (Rd.q === 2 ? 110 : 68) && m.far < 1) n = m.trunk + Math.floor((m.count - m.trunk) * m.far / 6) * 6;
    gl.bindVertexArray(c.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0, c.count);
  }
  if (Game.started) { updateLeaves(dt); gl.bindVertexArray(Game.leafVAO); gl.drawElementsInstanced(gl.TRIANGLES, PROTO.leafOne.count, gl.UNSIGNED_INT, 0, Game.leaves.length); }
  gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);

  /* น้ำ สายไฟ ท้องฟ้า */
  setLight(Rd.water, L, cam, time, lampArr);
  gl.uniformMatrix4fv(Rd.water.u.uVP, false, vp);
  gl.bindVertexArray(Rd.waterMesh.vao); gl.drawArrays(gl.TRIANGLES, 0, Rd.waterMesh.count);
  setLight(Rd.line, L, cam, time, lampArr);
  gl.uniformMatrix4fv(Rd.line.u.uVP, false, vp);
  gl.bindVertexArray(Rd.wireMesh.vao); gl.drawArrays(gl.LINES, 0, Rd.wireMesh.count);

  setLight(Rd.sky, L, cam, time, lampArr);
  const th = Math.tan(fovy / 2);
  gl.uniform3f(Rd.sky.u.uF, dir[0], dir[1], dir[2]);
  gl.uniform3f(Rd.sky.u.uR, view[0] * th * asp, view[4] * th * asp, view[8] * th * asp);
  gl.uniform3f(Rd.sky.u.uU, view[1] * th, view[5] * th, view[9] * th);
  gl.bindVertexArray(null);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  /* เงานุ่มใต้ตัวละครและรถที่เคลื่อนที่ */
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  gl.useProgram(Rd.blob.p);
  gl.uniformMatrix4fv(Rd.blob.u.uVP, false, vp);
  gl.bindVertexArray(Rd.blobMesh.vao);
  const blob = (x, z, r, a) => { if (Math.hypot(x - ex, z - ez) > 70) return; gl.uniform4f(Rd.blob.u.uB, x, 0.045, z, r); gl.uniform1f(Rd.blob.u.uA, a); gl.drawArrays(gl.TRIANGLES, 0, 6); };
  for (const n of npcs) if (!n.hidden) blob(n.x, n.z, 0.42 * n.s, 0.45);
  for (const c of cats) blob(c.x, c.z, 0.3, 0.4);
  for (const d of dogs) blob(d.x, d.z, 0.55, 0.4);
  for (const v of traffic) if (v.lane < 4) { blob(TRAFFIC_LANES[v.lane][0], v.z - 1.1, 1.5, 0.5); blob(TRAFFIC_LANES[v.lane][0], v.z + 1.1, 1.5, 0.5); }
  if (!P.riding) blob(S.moto.x, S.moto.z, 0.75, 0.45);

  /* แสงแดดฟุ้งเข้าเลนส์ */
  const sx = vp[0] * L.dir[0] + vp[4] * L.dir[1] + vp[8] * L.dir[2];
  const sy = vp[1] * L.dir[0] + vp[5] * L.dir[1] + vp[9] * L.dir[2];
  const sw = vp[3] * L.dir[0] + vp[7] * L.dir[1] + vp[11] * L.dir[2];
  let want = 0;
  if (sw > 0 && L.night < 0.5) {
    const nx = sx / sw, ny = sy / sw;
    if (Math.abs(nx) < 1.5 && Math.abs(ny) < 1.5 && !sunBlocked(ex, ey, ez, L.dir)) want = clamp(1.5 - Math.max(Math.abs(nx), Math.abs(ny)), 0, 1) * (1 - L.night) * (0.55 + L.gold * 0.45);
    Game.sunX = nx; Game.sunY = ny;
  }
  Game.glare += (want - Game.glare) * Math.min(1, dt * 7);
  if (Game.glare > 0.01) {
    gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST);
    gl.useProgram(Rd.glare.p);
    gl.uniform2f(Rd.glare.u.uS, Game.sunX || 0, Game.sunY || 0);
    gl.uniform1f(Rd.glare.u.uI, Game.glare * 0.75);
    gl.uniform1f(Rd.glare.u.uAsp, asp);
    const m = Math.max(...L.sunCol) || 1;
    gl.uniform3f(Rd.glare.u.uC, L.sunCol[0] / m, L.sunCol[1] / m, L.sunCol[2] / m);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
  gl.bindVertexArray(null);
  Game.L = L;
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.min(0.25, (now - Game.last) / 1000 || 0.016);
  Game.last = now;
  const dt = Math.min(raw, 0.05);
  Game.t += dt;
  const paused = UI.dialogOpen || UI.menuOpen || UI.mapBig;
  if (Game.started) {
    if (!paused) {
      const k = Input.keys;
      let fwd = Input.fwd + (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
      let side = Input.side + (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
      if (k.ArrowLeft) P.yaw -= dt * 2; if (k.ArrowRight) P.yaw += dt * 2;
      movePlayer(dt, fwd, side, Input.run || Input.joyRun || k.ShiftLeft || k.ShiftRight, Input.jump);
      updateSim(dt, Game.speed);
    }
    Input.jump = false;
  }
  updateActors(paused ? 0 : dt, Game.t);
  render(dt);
  if (Game.started) {
    Snd.update(Game.L.night, Math.abs(P.x + 122), P.riding, P.speed);
    Game.uiT -= dt; Game.saveT -= dt;
    if (Game.uiT <= 0) {
      Game.uiT = 0.1;
      UI.hud();
      const a = paused ? null : findAction();
      const btn = $('act');
      btn.classList.toggle('on', !!a);
      if (a) { $('actName').textContent = a.name; $('actLabel').textContent = a.label; }
      paintMap($('mini'), false);
    }
    if (Game.saveT <= 0) { Game.saveT = 8; saveGame(); }
    /* ปรับความละเอียดอัตโนมัติให้ลื่น */
    Game.ft += (raw * 1000 - Game.ft) * 0.05;
    if (++Game.ftN > 90) {
      if (Game.ft > 30 && Rd.scale > 0.55) { Rd.scale = Math.max(0.55, Rd.scale - 0.12); Game.ftN = 0; }
      else if (Game.ft < 19 && Rd.scale < 1) { Rd.scale = Math.min(1, Rd.scale + 0.06); Game.ftN = 0; }
      $('fps').textContent = Math.round(1000 / Game.ft) + ' fps';
    }
  }
}

/* ---------- เริ่มเกม ---------- */
function startGame(home, time, saved) {
  Object.assign(S, saved || freshState(home, time));
  spawnBottles();
  places = placeList();
  if (saved && saved.p) { P.x = saved.p.x; P.z = saved.p.z; P.yaw = saved.p.yaw; [P.x, P.z] = collide(P.x, P.z, 0.34); }
  else {
    resetMoto();
    const b = bdBy(S.home);
    P.x = b.door.x - 11; P.z = b.dir > 0 ? 1.4 : -0.6;
    P.yaw = -b.dir * 0.3; P.pitch = 0.14;
  }
  P.riding = false; P.mx = P.mz = 0;
  Game.started = true; Rd.lastShadow = null;
  $('start').classList.remove('on'); document.body.classList.add('playing');
  Snd.start();
  UI.hud();
  UI.toast(saved ? 'ยินดีต้อนรับกลับบ้าน' : `ยินดีต้อนรับ! คุณพักอยู่ตึก ${S.home}`);
}

function boot() {
  const canvas = $('gl');
  initRender(canvas);
  const TX = buildTextures(Rd.gl);
  Rd.tex = TX;
  buildWorld();
  buildStatic();
  makeProtos(Rd.gl);
  buildFoliage(Rd.gl);
  buildModels(Rd.gl);
  initActors();
  initLeaves(Rd.gl);
  mapBase = drawMapBase();
  initInput(canvas);
  Object.assign(S, { time: 16.4, day: 1, home: 1, moto: { x: -30, z: -6, yaw: 0 }, parcel: null });
  spawnBottles();
  setupMenus();
  $('loading').classList.add('off');
  $('start').classList.add('on');
  requestAnimationFrame(t => { Game.last = t; frame(t); });
}

function setupMenus() {
  let home = 1, time = 16.3;
  const saved = loadSave();
  const hb = $('homes');
  for (let i = 1; i <= 10; i++) {
    const b = document.createElement('button'); b.textContent = i; b.setAttribute('aria-pressed', i === 1);
    b.onclick = () => { home = i; [...hb.children].forEach(c => c.setAttribute('aria-pressed', c === b)); };
    hb.appendChild(b);
  }
  const pickGroup = (id, fn) => { const g = $(id); [...g.children].forEach(b => b.onclick = () => { [...g.children].forEach(c => c.setAttribute('aria-pressed', c === b)); fn(+b.dataset.v); }); };
  pickGroup('times', v => { time = v; S.time = v; Rd.lastShadow = null; });
  pickGroup('quals', v => setQuality(v));
  const go = s => { try { document.documentElement.requestFullscreen && matchMedia('(pointer:coarse)').matches && document.documentElement.requestFullscreen().catch(() => {}); } catch (e) { /* บางที่ไม่อนุญาต */ } startGame(home, time, s); };
  $('play').onclick = () => go(null);
  if (saved) { const c = $('cont'); c.hidden = false; c.textContent = `เล่นต่อ (วันที่ ${saved.day} · ตึก ${saved.home})`; c.onclick = () => go(saved); }
  $('mResume').onclick = () => setMenu(false);
  $('mSound').onclick = () => { $('mSound').textContent = 'เสียง: ' + (Snd.toggle() ? 'เปิด' : 'ปิด'); };
  $('mQual').onclick = () => { setQuality((Rd.q + 1) % 3); $('mQual').textContent = 'กราฟิก: ' + QUALITY[Rd.q].name; };
  $('mSpeed').onclick = () => { Game.speed = Game.speed === 1 ? 6 : Game.speed === 6 ? 0.2 : 1; $('mSpeed').textContent = 'เวลาเดิน: ' + (Game.speed === 1 ? 'ปกติ' : Game.speed === 6 ? 'เร็ว' : 'ช้า'); };
  $('mTime').onclick = () => { const t = [7, 12, 16.4, 17.6, 20]; const i = t.findIndex(v => v > S.time + 0.05); S.time = t[i < 0 ? 0 : i]; Rd.lastShadow = null; setMenu(false); UI.toast('เปลี่ยนเวลาเป็น ' + UI.timeLabel()); };
  $('mSens').onclick = () => { Input.sens = Input.sens === 1 ? 1.5 : Input.sens === 1.5 ? 0.65 : 1; $('mSens').textContent = 'ความไวหันมอง: ' + (Input.sens === 1 ? 'ปกติ' : Input.sens > 1 ? 'ไว' : 'ช้า'); };
  $('mMoto').onclick = () => { if (P.riding) dismount(); resetMoto(); setMenu(false); UI.toast(`เรียกมอเตอร์ไซค์กลับหน้าตึก ${S.home} แล้ว`); };
  $('mHome').onclick = () => { if (P.riding) dismount(); const b = bdBy(S.home); P.x = b.door.x; P.z = b.zEnd + b.dir * 1.5; setMenu(false); Rd.lastShadow = null; };
  $('mNew').onclick = () => {
    const b = $('mNew');
    if (b.dataset.ok) { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ไม่มีที่เก็บ */ } S.v = 0; location.reload(); return; }
    b.dataset.ok = '1'; b.textContent = 'แตะอีกครั้งเพื่อลบเซฟและเริ่มใหม่';
  };
}

addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
function fail(e) {
  $('loading').classList.remove('off');
  $('loading').textContent = e && e.message === 'NO_WEBGL2' ? 'อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับ WebGL 2 ลองเปิดด้วย Chrome รุ่นใหม่' : 'เกิดข้อผิดพลาด: ' + (e && e.message);
  console.error(e);
}
addEventListener('load', () => {
  const fonts = document.fonts && document.fonts.load ? Promise.race([Promise.all([document.fonts.load('600 40px Kanit', 'ก'), document.fonts.load('700 40px Kanit', 'ก')]), new Promise(r => setTimeout(r, 2500))]) : Promise.resolve();
  fonts.catch(() => {}).then(() => setTimeout(() => {
    try { if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => { saveGame(); return S.v ? JSON.parse(JSON.stringify(S)) : {}; }); } catch (e) { /* ไม่มีก็ได้ */ }
    try {
      boot();
      const h = window.claude && window.claude.hot;
      if (h) { const use = d => { if (d && d.v === 1) startGame(d.home, d.time, d); }; h.ready ? h.ready(use) : use(h.data); }
    } catch (e) { fail(e); }
  }, 30));
});
