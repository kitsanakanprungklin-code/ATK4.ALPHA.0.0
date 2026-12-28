'use strict';
/* ตัวเรนเดอร์: แสงแดด เงา ท้องฟ้า น้ำ ใบไม้ */
const GLSL_LIGHT = `
uniform vec3 uSun, uSunCol, uSkyAmb, uGndAmb, uCam, uZen, uHor, uGlow;
uniform float uFog, uTime, uNight, uShTex;
uniform sampler2DShadow uShadowTex;
uniform mat4 uShadow;
uniform vec3 uLamps[8];
float shadowAt(vec3 w, float ndl){
  vec4 s = uShadow * vec4(w,1.0);
  vec3 p = s.xyz*0.5+0.5;
  if(p.x<=0.0||p.x>=1.0||p.y<=0.0||p.y>=1.0||p.z>=1.0) return 1.0;
  p.z -= 0.0006 + 0.0012*(1.0-ndl);
  float t = uShTex*0.9;
  float r = texture(uShadowTex, p + vec3(-t,-t*0.5,0.0)) + texture(uShadowTex, p + vec3(t*0.5,-t,0.0))
          + texture(uShadowTex, p + vec3(t,t*0.5,0.0)) + texture(uShadowTex, p + vec3(-t*0.5,t,0.0));
  float edge = smoothstep(0.42,0.5,max(abs(p.x-0.5),abs(p.y-0.5)));
  return mix(r*0.25, 1.0, edge);
}
vec3 lampLight(vec3 w, vec3 n){
  if(uNight<0.01) return vec3(0.0);
  vec3 sum = vec3(0.0);
  for(int i=0;i<8;i++){
    vec3 d = uLamps[i]-w; float l = length(d);
    float a = clamp(1.0-l/14.0,0.0,1.0);
    sum += vec3(1.0,0.72,0.38)*a*a*(0.25+0.75*max(dot(n,d/max(l,0.001)),0.0));
  }
  return sum*uNight*1.9;
}
vec3 skyBase(vec3 d){
  float h = clamp(d.y,0.0,1.0);
  vec3 c = mix(uHor, uZen, pow(h,0.55));
  float s = max(dot(d,uSun),0.0);
  c += uGlow*(pow(s,6.0)*0.35 + pow(s,40.0)*0.5)*(1.0-h*0.6);
  return c;
}
vec3 applyFog(vec3 c, vec3 w){
  vec3 v = w-uCam; float d = length(v); vec3 dir = v/max(d,0.001);
  float f = 1.0-exp(-pow(d*uFog,1.5));
  float s = max(dot(dir,uSun),0.0);
  vec3 fc = uHor*0.95 + uGlow*pow(s,5.0)*0.45;
  c = mix(c, fc, f);
  c += uGlow*pow(s,8.0)*0.06*clamp(d/60.0,0.0,1.0);   // ไอแดดฟุ้ง
  return c;
}
vec3 finish(vec3 c){
  c *= 0.9;
  c = clamp((c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14),0.0,1.0);
  c = pow(c, vec3(1.0/2.2));
  float l = dot(c, vec3(0.299,0.587,0.114));
  c = mix(vec3(l), c, 1.1);
  return mix(c, c*c*(3.0-2.0*c), 0.18);
}
`;
const VS_WORLD = `
in vec3 a_pos; in vec3 a_nrm; in vec2 a_uv; in vec4 a_col; in vec4 a_ext;
uniform mat4 uVP, uModel;
out vec3 vW, vN; out vec2 vUV; out vec3 vC; flat out ivec3 vE;
void main(){
  vec4 w = uModel*vec4(a_pos,1.0);
  vW = w.xyz; vN = mat3(uModel)*a_nrm; vUV = a_uv; vC = a_col.rgb;
  vE = ivec3(a_ext.xyz);
  gl_Position = uVP*w;
}`;
const FS_WORLD = `
in vec3 vW, vN; in vec2 vUV; in vec3 vC; flat in ivec3 vE;
uniform sampler2DArray uTex; uniform sampler2D uSign;
out vec4 o;
${GLSL_LIGHT}
void main(){
  int fl = vE.z;
  vec4 tex = (fl&2)!=0 ? texture(uSign, vUV) : texture(uTex, vec3(vUV, float(vE.x)));
  float glass = 0.0;
  if((fl&1)!=0){ if(tex.a<0.4) discard; }
  else if((fl&2)==0) glass = clamp((1.0-tex.a)*2.0,0.0,1.0);
  vec3 alb = pow(tex.rgb*vC, vec3(2.2));
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vW);
  if(dot(N,V) < -0.12) N = -N;
  float ndl = max(dot(N,uSun),0.0);
  float sh = ndl>0.0 ? shadowAt(vW + N*0.05, ndl) : 0.0;
  float ao = mix(1.0, mix(0.62,1.0,smoothstep(0.0,1.6,vW.y)), 1.0-abs(N.y));
  vec3 amb = mix(uGndAmb, uSkyAmb, N.y*0.5+0.5);
  amb += uGndAmb*0.35*(1.0-abs(N.y));
  vec3 c = alb*(uSunCol*ndl*sh + amb*ao + lampLight(vW,N));
  if(glass>0.05 || (fl&8)!=0){
    float g = max(glass, (fl&8)!=0 ? 0.7 : 0.0);
    vec3 R = reflect(-V,N); R.y = abs(R.y);
    float fr = 0.05 + 0.6*pow(1.0-max(dot(N,V),0.0),4.0);
    c += g*(skyBase(R)*fr*0.8 + uSunCol*sh*pow(max(dot(R,uSun),0.0),90.0)*1.2);
    float lit = step(float(vE.y)/255.0, 0.5*uNight);
    if((fl&8)==0) c += glass*lit*vec3(1.5,0.95,0.45)*uNight*(0.35+0.65*tex.r);
  }
  if((fl&4)!=0) c = mix(alb*(uSkyAmb+uSunCol*0.3), alb*3.2, uNight);
  c = applyFog(c, vW);
  o = vec4(finish(c),1.0);
}`;
const VS_FOL_COMMON = `
in vec3 a_pos; in vec3 a_nrm; in vec2 a_uv; in vec4 a_col; in vec4 a_ext; in vec4 i_a; in vec4 i_b;
uniform float uTime;
vec3 place(out vec3 n){
  float c = cos(i_b.x), s = sin(i_b.x);
  vec3 p = a_pos*i_a.w;
  p = vec3(p.x*c - p.z*s, p.y, p.x*s + p.z*c);
  n = vec3(a_nrm.x*c - a_nrm.z*s, a_nrm.y, a_nrm.x*s + a_nrm.z*c);
  float w = a_ext.w/255.0;
  float t = uTime*1.5 + i_b.z;
  float gust = 0.6 + 0.4*sin(uTime*0.37 + i_a.x*0.05);
  p.x += w*gust*(sin(t + p.y*0.6)*0.09 + sin(t*3.1 + p.x*3.0 + p.z*2.0)*0.025);
  p.z += w*gust*(cos(t*0.8 + p.y*0.5)*0.06);
  p.y += w*sin(t*2.7 + p.x*2.5)*0.022;
  return p + i_a.xyz;
}`;
const VS_FOL = VS_FOL_COMMON + `
uniform mat4 uVP;
out vec3 vW, vN; out vec2 vUV; out vec3 vC; flat out ivec3 vE; out float vH;
void main(){
  vec3 n; vec3 w = place(n);
  vW = w; vN = n; vUV = a_uv; vC = a_col.rgb*i_b.y; vE = ivec3(a_ext.xyz); vH = a_pos.y;
  gl_Position = uVP*vec4(w,1.0);
}`;
const FS_FOL = `
in vec3 vW, vN; in vec2 vUV; in vec3 vC; flat in ivec3 vE; in float vH;
uniform sampler2DArray uTex;
out vec4 o;
${GLSL_LIGHT}
void main(){
  vec4 tex = texture(uTex, vec3(vUV, float(vE.x)));
  float a = 1.0;
  bool cut = (vE.z&1)!=0;
  if(cut){
    vec2 dx = dFdx(vUV*256.0), dy = dFdy(vUV*256.0);
    float lod = max(0.0, 0.5*log2(max(dot(dx,dx),dot(dy,dy))));
    a = tex.a*(1.0+lod*0.28);
    a = (a-0.45)/max(fwidth(a),0.02)+0.5;
    if(a<0.05) discard;
  }
  vec3 alb = pow(tex.rgb*vC, vec3(2.2))*(cut?0.82:1.0);
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vW);
  if(!cut && dot(N,V) < -0.12) N = -N;
  float wrap = cut ? clamp((dot(N,uSun)+0.55)/1.55,0.0,1.0) : max(dot(N,uSun),0.0);
  float sh = shadowAt(vW + uSun*0.35, wrap);
  vec3 amb = mix(uGndAmb, uSkyAmb, N.y*0.5+0.5);
  float ao = vH<0.3 ? 0.7 : 1.0;
  vec3 c = alb*(uSunCol*wrap*mix(0.12,1.0,sh) + amb*ao*1.1 + lampLight(vW,N));
  if(cut){
    float back = pow(max(dot(-V,uSun),0.0),3.0);
    c += alb*vec3(1.15,1.3,0.6)*uSunCol*back*(0.2+0.8*sh)*0.5;   // แสงลอดใบ
  }
  c = applyFog(c, vW);
  o = vec4(finish(c), clamp(a,0.0,1.0));
}`;
const VS_DEPTH = `
in vec3 a_pos; in vec2 a_uv; in vec4 a_ext;
uniform mat4 uVP;
out vec2 vUV; flat out ivec2 vE;
void main(){ vUV=a_uv; vE=ivec2(int(a_ext.x), int(a_ext.z)); gl_Position = uVP*vec4(a_pos,1.0); }`;
const VS_DEPTH_FOL = VS_FOL_COMMON + `
uniform mat4 uVP;
out vec2 vUV; flat out ivec2 vE;
void main(){ vec3 n; vec3 w = place(n); vUV=a_uv; vE=ivec2(int(a_ext.x), int(a_ext.z)); gl_Position = uVP*vec4(w,1.0); }`;
const FS_DEPTH = `
in vec2 vUV; flat in ivec2 vE;
uniform sampler2DArray uTex;
void main(){ if((vE.y&1)!=0 && texture(uTex, vec3(vUV,float(vE.x))).a<0.45) discard; }`;
const VS_FULL = `
out vec2 vP;
void main(){ vec2 p = vec2((gl_VertexID<<1&2), gl_VertexID&2)*2.0-1.0; vP=p; gl_Position=vec4(p,0.99999,1.0); }`;
const FS_SKY = `
in vec2 vP; out vec4 o;
uniform vec3 uF, uR, uU;
${GLSL_LIGHT}
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
void main(){
  vec3 d = normalize(uF + uR*vP.x + uU*vP.y);
  vec3 c = skyBase(d);
  float s = dot(d,uSun);
  float day = 1.0-uNight;
  c += uSunCol*smoothstep(0.99955,0.9998,s)*6.0*day;
  c += vec3(0.8,0.85,1.0)*smoothstep(0.9996,0.9998,s)*uNight*1.2;
  if(d.y>0.0){
    vec2 q = d.xz/(d.y+0.14)*1.5 + vec2(uTime*0.006, uTime*0.0025);
    float n = fbm(q);
    float cov = smoothstep(0.5,0.82,n)*smoothstep(0.015,0.14,d.y);
    float n2 = fbm(q + uSun.xz*0.16);
    float lit = clamp(0.55 + (n-n2)*3.2, 0.0, 1.0);
    vec3 cloud = mix(uSkyAmb*0.9 + uHor*0.25, uSunCol*0.5 + uSkyAmb*0.6 + uHor*0.3, lit);
    cloud += uGlow*pow(max(s,0.0),10.0)*0.8;
    c = mix(c, cloud, cov*0.88);
    if(uNight>0.05){
      vec2 sp = d.xz/(d.y+0.3)*190.0;
      float st = step(0.9965, hash(floor(sp)))*smoothstep(0.5,0.1,length(fract(sp)-0.5));
      c += st*uNight*(1.0-cov)*0.9;
    }
  }
  /* แนวทิวไม้ไกลๆ */
  float az = atan(d.z,d.x);
  float ridge = 0.006 + fbm(vec2(az*14.0,1.0))*0.018 + fbm(vec2(az*70.0,3.0))*0.009;
  if(d.y<ridge) c = mix(uHor*0.85, vec3(0.05,0.13,0.07)*(1.0-uNight*0.8), 0.5);
  o = vec4(finish(c),1.0);
}`;
const VS_WATER = `
in vec3 a_pos; uniform mat4 uVP; out vec3 vW;
void main(){ vW=a_pos; gl_Position=uVP*vec4(a_pos,1.0); }`;
const FS_WATER = `
in vec3 vW; out vec4 o;
${GLSL_LIGHT}
void main(){
  vec2 p = vW.xz; float t = uTime;
  vec2 g = vec2(0.0);
  g += vec2(0.8,0.6)*cos(dot(p,vec2(0.8,0.6))*1.9 + t*1.3)*0.035;
  g += vec2(-0.5,0.86)*cos(dot(p,vec2(-0.5,0.86))*3.1 + t*1.9)*0.028;
  g += vec2(0.96,-0.28)*cos(dot(p,vec2(0.96,-0.28))*5.7 + t*2.6 + sin(p.y*0.7))*0.02;
  g += vec2(0.2,0.98)*cos(dot(p,vec2(0.2,0.98))*0.73 + t*0.6 + sin(p.x*0.4))*0.02;
  float far = 1.0/(1.0+length(uCam-vW)*0.03);
  g *= far;
  vec3 N = normalize(vec3(-g.x,1.0,-g.y));
  vec3 V = normalize(uCam-vW);
  vec3 R = reflect(-V,N); R.y = max(R.y,0.02);
  float fr = 0.04 + 0.96*pow(1.0-max(dot(N,V),0.0),4.0);
  float sh = shadowAt(vW, 1.0);
  vec3 refl = skyBase(R);
  float bank = p.y>50.0 ? min(abs(p.y-57.0), abs(p.y-80.0)) : min(abs(p.x-124.0), abs(p.x-140.0));
  refl = mix(vec3(0.02,0.05,0.022)*(uSkyAmb*2.0+uSunCol*0.3), refl, smoothstep(0.0, 0.3, R.y - 0.05 + clamp(bank*0.03,0.0,0.25) + g.x*1.2));
  vec3 deep = vec3(0.02,0.055,0.036)*(uSkyAmb*1.6 + uSunCol*0.45*sh);
  vec3 c = mix(deep, refl, clamp(fr+0.12,0.0,1.0));
  c += uSunCol*sh*pow(max(dot(R,uSun),0.0),260.0)*3.0*far;
  c = applyFog(c, vW);
  o = vec4(finish(c),1.0);
}`;
const FS_LINE = `
in vec3 vW; out vec4 o;
${GLSL_LIGHT}
void main(){ vec3 c = applyFog(vec3(0.012,0.012,0.014)*(uSkyAmb+0.3), vW); o=vec4(finish(c),1.0); }`;
const VS_BLOB = `
in vec3 a_pos; uniform mat4 uVP; uniform vec4 uB; out vec2 vP;
void main(){ vP=a_pos.xz; gl_Position=uVP*vec4(a_pos.x*uB.w+uB.x, uB.y, a_pos.z*uB.w+uB.z, 1.0); }`;
const FS_BLOB = `
in vec2 vP; out vec4 o; uniform float uA;
void main(){ float a = smoothstep(1.0,0.2,length(vP))*uA; o=vec4(0.0,0.0,0.0,a); }`;
const FS_GLARE = `
in vec2 vP; out vec4 o; uniform vec2 uS; uniform float uI, uAsp; uniform vec3 uC;
void main(){
  vec2 d = (vP-uS)*vec2(uAsp,1.0); float r = length(d);
  vec3 c = uC*(exp(-r*7.0)*0.5 + exp(-r*1.8)*0.13);
  float a = atan(d.y,d.x);
  c += uC*pow(abs(cos(a*3.0+0.4)),30.0)*exp(-r*4.5)*0.16;
  for(int i=1;i<=3;i++){
    vec2 g = -uS*(float(i)*0.42-0.15);
    float q = length((vP-g)*vec2(uAsp,1.0));
    c += vec3(0.5,0.8,0.6)*uC*smoothstep(0.02,0.0,abs(q-0.03*float(i)))*0.05 + uC*smoothstep(0.05*float(i),0.0,q)*0.035;
  }
  o = vec4(c*uI,1.0);
}`;

const Rd = { q: 1, scale: 1, sunDir: [0, 1, 0], lastShadow: null, shadowM: M4.ident() };
const QUALITY = [
  { name: 'ประหยัด', dpr: 1.0, shadow: 1024, half: 42, grass: 28 },
  { name: 'สมดุล', dpr: 1.4, shadow: 2048, half: 52, grass: 55 },
  { name: 'สวยสุด', dpr: 2.0, shadow: 2048, half: 46, grass: 90 }
];

function initRender(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('NO_WEBGL2');
  Rd.gl = gl; Rd.canvas = canvas;
  Rd.world = makeProgram(gl, VS_WORLD, FS_WORLD);
  Rd.fol = makeProgram(gl, VS_FOL, FS_FOL);
  Rd.depth = makeProgram(gl, VS_DEPTH, FS_DEPTH);
  Rd.depthFol = makeProgram(gl, VS_DEPTH_FOL, FS_DEPTH);
  Rd.sky = makeProgram(gl, VS_FULL, FS_SKY);
  Rd.water = makeProgram(gl, VS_WATER, FS_WATER);
  Rd.line = makeProgram(gl, VS_WATER, FS_LINE);
  Rd.blob = makeProgram(gl, VS_BLOB, FS_BLOB);
  Rd.glare = makeProgram(gl, VS_FULL, FS_GLARE);
}
function posVAO(gl, data) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return { vao, count: data.length / 3 };
}
function buildStatic() {
  const gl = Rd.gl;
  Rd.chunks = chunks.filter(c => c.n).map(c => c.upload(gl));
  const water = [];
  const q = (x0, z0, x1, z1) => water.push(x0, -0.6, z0, x0, -0.6, z1, x1, -0.6, z1, x0, -0.6, z0, x1, -0.6, z1, x1, -0.6, z0);
  q(-190, 57, 190, 80); q(124, -140, 140, 57);
  { const y = 0.07; water.push(-102, y, 13, -102, y, 42, -83, y, 42, -102, y, 13, -83, y, 42, -83, y, 13); }
  Rd.waterMesh = posVAO(gl, water);
  Rd.wireMesh = posVAO(gl, wires);
  Rd.blobMesh = posVAO(gl, [-1, 0, -1, -1, 0, 1, 1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0, -1]);
  makeShadowTarget(QUALITY[Rd.q].shadow);
}
function makeShadowTarget(size) {
  const gl = Rd.gl;
  if (Rd.shTex) { gl.deleteTexture(Rd.shTex); gl.deleteFramebuffer(Rd.shFB); }
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE0);
  Rd.shTex = t; Rd.shFB = fb; Rd.shSize = size; Rd.lastShadow = null;
}

/* ---------- ดวงอาทิตย์จริง: ละติจูดกรุงเทพฯ ปลายธันวาคม ---------- */
function sunDirection(hours) {
  const lat = 13.93 * PI / 180, dec = -23.3 * PI / 180, H = (hours - 12.28) * 15 * PI / 180;
  const sinEl = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  const az = Math.atan2(-Math.sin(H) * Math.cos(dec), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(H));
  const ce = Math.sqrt(1 - sinEl * sinEl);
  return [-Math.cos(az) * ce, sinEl, -Math.sin(az) * ce];
}
const mix3 = (a, c, t) => [lerp(a[0], c[0], t), lerp(a[1], c[1], t), lerp(a[2], c[2], t)];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
function lighting(hours) {
  let d = sunDirection(hours);
  const e = d[1];
  const night = smooth(0.06, -0.12, e);
  const gold = smooth(0.62, 0.06, e) * (1 - night);
  const day = 1 - night;
  let sunCol = mix3([1.0, 0.91, 0.76], [1.0, 0.48, 0.17], Math.pow(gold, 1.3));
  sunCol = mul3(sunCol, 2.75 * smooth(-0.02, 0.14, e) * lerp(1, 0.84, smooth(0.4, 0.72, e)));
  let zen = mix3([0.11, 0.29, 0.68], [0.14, 0.22, 0.46], gold);
  let hor = mix3([0.54, 0.69, 0.85], [0.92, 0.52, 0.28], Math.pow(gold, 1.4));
  zen = mix3(zen, [0.004, 0.009, 0.028], night);
  hor = mix3(hor, [0.022, 0.032, 0.066], night);
  const skyAmb = mix3(mix3([0.50, 0.61, 0.82], [0.42, 0.40, 0.56], gold), [0.055, 0.085, 0.17], night);
  const gndAmb = mix3(mix3([0.34, 0.29, 0.2], [0.32, 0.2, 0.13], gold), [0.028, 0.03, 0.042], night);
  const glow = mul3(mix3([0.7, 0.62, 0.45], [1.15, 0.45, 0.1], gold), day * smooth(-0.1, 0.05, e));
  if (e < -0.02) { d = [0.45, 0.72, -0.52]; const l = Math.hypot(...d); d = mul3(d, 1 / l); sunCol = mul3([0.3, 0.42, 0.72], 0.34 * smooth(-0.02, -0.14, e)); }
  else if (e < 0.04) { d = [d[0], 0.04, d[2]]; const l = Math.hypot(...d); d = mul3(d, 1 / l); }
  return { dir: d, sunCol, zen, hor, skyAmb, gndAmb, glow, night, gold, fog: 0.0042 + gold * 0.0012 };
}

function setLight(p, L, cam, time, lampArr) {
  const gl = Rd.gl, u = p.u;
  gl.useProgram(p.p);
  if (u.uSun) gl.uniform3fv(u.uSun, L.dir);
  if (u.uSunCol) gl.uniform3fv(u.uSunCol, L.sunCol);
  if (u.uSkyAmb) gl.uniform3fv(u.uSkyAmb, L.skyAmb);
  if (u.uGndAmb) gl.uniform3fv(u.uGndAmb, L.gndAmb);
  if (u.uCam) gl.uniform3fv(u.uCam, cam);
  if (u.uZen) gl.uniform3fv(u.uZen, L.zen);
  if (u.uHor) gl.uniform3fv(u.uHor, L.hor);
  if (u.uGlow) gl.uniform3fv(u.uGlow, L.glow);
  if (u.uFog) gl.uniform1f(u.uFog, L.fog);
  if (u.uTime) gl.uniform1f(u.uTime, time);
  if (u.uNight) gl.uniform1f(u.uNight, L.night);
  if (u.uShTex) gl.uniform1f(u.uShTex, 1 / Rd.shSize);
  if (u.uShadow) gl.uniformMatrix4fv(u.uShadow, false, Rd.shadowM);
  if (u.uShadowTex) gl.uniform1i(u.uShadowTex, 2);
  if (u.uTex) gl.uniform1i(u.uTex, 0);
  if (u.uSign) gl.uniform1i(u.uSign, 1);
  if (u.uLamps) gl.uniform3fv(u.uLamps, lampArr);
}

function renderShadow(L, px, pz, time) {
  const gl = Rd.gl, Q = QUALITY[Rd.q], half = Q.half;
  const last = Rd.lastShadow;
  if (last && Math.hypot(px - last.x, pz - last.z) < 7 && (L.dir[0] * last.d[0] + L.dir[1] * last.d[1] + L.dir[2] * last.d[2]) > 0.99992) return;
  Rd.lastShadow = { x: px, z: pz, d: L.dir.slice() };
  const d = L.dir;
  const view = M4.lookAt([d[0] * 130, d[1] * 130, d[2] * 130], [0, 0, 0], Math.abs(d[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0]);
  /* ยึดจุดกลางกับตารางพิกเซลเงา กันเงาสั่น */
  const tx = 2 * half / Rd.shSize;
  let lx = view[0] * px + view[8] * pz, ly = view[1] * px + view[9] * pz;
  const lz = view[2] * px + view[10] * pz;
  lx = Math.round(lx / tx) * tx; ly = Math.round(ly / tx) * tx;
  const proj = M4.ortho(lx - half, lx + half, ly - half, ly + half, 130 - lz - 110, 130 - lz + 130);
  Rd.shadowM = M4.mul(proj, view);
  const fr = M4.frustum(Rd.shadowM);
  gl.bindFramebuffer(gl.FRAMEBUFFER, Rd.shFB);
  gl.viewport(0, 0, Rd.shSize, Rd.shSize);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.2, 2);
  gl.useProgram(Rd.depth.p);
  gl.uniformMatrix4fv(Rd.depth.u.uVP, false, Rd.shadowM);
  gl.uniform1i(Rd.depth.u.uTex, 0);
  for (const m of Rd.chunks) if (M4.boxVisible(fr, m.mn, m.mx)) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); }
  gl.useProgram(Rd.depthFol.p);
  gl.uniformMatrix4fv(Rd.depthFol.u.uVP, false, Rd.shadowM);
  gl.uniform1i(Rd.depthFol.u.uTex, 0);
  gl.uniform1f(Rd.depthFol.u.uTime, time);
  for (const c of folCells) {
    if (c.t === 'tuft' || !M4.boxVisible(fr, c.mn, c.mx)) continue;
    gl.bindVertexArray(c.vao); gl.drawElementsInstanced(gl.TRIANGLES, PROTO[c.t].count, gl.UNSIGNED_INT, 0, c.count);
  }
  gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
