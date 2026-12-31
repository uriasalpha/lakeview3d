{
const $ = id => document.getElementById(id), D = CAMP, S = SIM, FT = 3.28084, Z0 = 598, narrow = () => innerWidth <= 640;
const el = (t, p = {}, ...c) => { const e = Object.assign(document.createElement(t), p); e.append(...c); return e; };
const ft = (m, d = 0) => (m * FT).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
const uid = () => Math.random().toString(36).slice(2, 10), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V3 = (x, y, z) => new THREE.Vector3(x, z - Z0, -y); // world (east, north, elevation) to scene
const touch = matchMedia('(pointer:coarse)').matches; let dirty = true; const paint = () => dirty = true;

/* ---------- scene ---------- */
const canvas = $('view'); let R;
try { R = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch (e) { $('splash').remove(); $('where').textContent = 'This browser cannot show 3D graphics. Try Chrome, Edge, Firefox or Safari on a computer.'; throw e; }
R.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2)); R.shadowMap.autoUpdate = false; const reshade = () => { R.shadowMap.needsUpdate = true; };
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('where').textContent = 'The 3D view ran out of memory. Close other tabs and reload this page.'; }); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(50, 1, .3, 9000);
scene.fog = new THREE.Fog(0xb9cfdd, 900, 4200);
const sun = new THREE.DirectionalLight(0xffffff, 3), sky = new THREE.HemisphereLight(0xcfe4f5, 0x7d7a55, 1.3);
sun.castShadow = true; sun.shadow.mapSize.set(touch ? 2048 : 4096, touch ? 2048 : 4096); sun.shadow.bias = -.0006; sun.shadow.normalBias = .35; scene.add(sun, sun.target, sky);
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sd: { value: new THREE.Vector3() }, glow: { value: new THREE.Color() } },
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec3 d;uniform vec3 top,low,sd,glow;void main(){vec3 n=normalize(d);float h=clamp(n.y,0.,1.);vec3 c=mix(low,top,pow(h,.55));float s=max(dot(n,sd),0.);c+=glow*(pow(s,8.)*.35+pow(s,900.)*4.);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' });
const dome = new THREE.Mesh(new THREE.SphereGeometry(7000, 32, 16), skyMat); scene.add(dome);

/* ---------- ground ---------- */
const gx = [-7000, ...S.xs, 7000], gy = [-7000, ...S.ys, 7000], GX = gx.length, GY = gy.length, pos = new Float32Array(GX * GY * 3), idx = new Uint32Array((GX - 1) * (GY - 1) * 6);
for (let j = 0, q = 0; j < GY - 1; j++) for (let i = 0; i < GX - 1; i++) { const a = j * GX + i; idx.set([a, a + 1, a + GX, a + 1, a + GX + 1, a + GX], q); q += 6; }
const gGeo = new THREE.BufferGeometry(); gGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gGeo.setIndex(new THREE.BufferAttribute(idx, 1));
function reshape() {
  for (let j = 0, p = 0; j < GY; j++) for (let i = 0; i < GX; i++) { pos[p++] = gx[i]; pos[p++] = S.Z[clamp(j - 1, 0, S.ny - 1) * S.nx + clamp(i - 1, 0, S.nx - 1)] - Z0; pos[p++] = -gy[j]; }
  gGeo.attributes.position.needsUpdate = true; gGeo.computeVertexNormals(); gGeo.computeBoundingSphere(); paint();
}
const load = src => { const t = new THREE.TextureLoader().load(src, paint); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const over = new Uint8Array(S.G.N * 4), overTex = new THREE.DataTexture(over, S.G.W, S.G.H); overTex.magFilter = THREE.LinearFilter; overTex.needsUpdate = true;
const U = { area: { value: load(D.areaImg || 'ground-area.jpg') }, camp: { value: load(D.campImg || 'ground-camp.jpg') }, over: { value: overTex }, contour: { value: 0 }, slope: { value: 0 }, box: { value: new THREE.Vector4(...D.inner) } };
const gMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
gMat.onBeforeCompile = s => {
  Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;varying vec3 wn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=position;wn=normal;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 wp;varying vec3 wn;uniform sampler2D area,camp,over;uniform float contour,slope;uniform vec4 box;
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`)
  .replace('#include <map_fragment>', `
vec2 g=vec2(wp.x,-wp.z);vec3 c=texture2D(area,(g+700.)/1400.).rgb;vec2 uv=(g-box.xz)/(box.yw-box.xz);
vec2 e=min(uv,1.-uv)*(box.yw-box.xz);float k=clamp(min(e.x,e.y)/12.,0.,1.);if(k>0.)c=mix(c,texture2D(camp,uv).rgb,k);
float dist=length(vViewPosition),near=1.-smoothstep(15.,90.,dist);c*=1.+near*((vn(g*9.)-.5)*.22+(vn(g*31.)-.5)*.22);
if(slope>.5){float s=length(wn.xz)/max(wn.y,.01);vec3 q=s<.05?vec3(.05,.27,.11):s<.10?vec3(.76,.53,.07):s<.20?vec3(.74,.2,.03):vec3(.45,.02,.01);c=mix(c,q,.62);}
if(k>0.){vec4 o=texture2D(over,uv);c=mix(c,o.rgb,o.a);}
if(contour>.5){float z=(wp.y+${Z0}.)*3.28084;float w=fwidth(z)*1.1;float a=1.-smoothstep(0.,w,abs(fract(z/2.-.5)-.5)*2.);float b=1.-smoothstep(0.,w*1.6,abs(fract(z/10.-.5)-.5)*10.);float ff=1.-smoothstep(.25,1.2,w);c=mix(c,vec3(.12,.05,.02),smoothstep(.012,.035,length(wn.xz))*max(a*.45*ff,b*.8*(1.-smoothstep(2.,6.,w))));}
diffuseColor.rgb*=c;`);
};
const ground = new THREE.Mesh(gGeo, gMat); ground.receiveShadow = true; ground.frustumCulled = false; scene.add(ground);
const lake = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), new THREE.MeshPhongMaterial({ color: 0x2f5f74, specular: 0x88a0aa, shininess: 90, transparent: true, opacity: .9 })); lake.rotation.x = -Math.PI / 2; lake.receiveShadow = true; scene.add(lake);

/* ---------- buildings ---------- */
const mats = {}, mat = (c, o) => mats[c + JSON.stringify(o || 0)] ||= new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, ...o });
function mesh(tris, m) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3)); g.computeVertexNormals(); const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; }
const quad = (a, b, c, d) => [a, b, c, a, c, d], P3 = (a, t, h) => [a, h, -t];
const boxAt = (a, t, h, la, lt, lh, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(la, lh, lt), m); o.position.set(a, h + lh / 2, -t); o.castShadow = o.receiveShadow = true; return o; };
// One roofed block. Local axes: a along the building, t across it, h up from the floor.
function block(p, wall, roof) {
  const g = new THREE.Group(), { a0, a1, t0, t1, eave: e, ridge: r } = p, o = .35, F = -3, W = mat(wall), Rf = mat(roof), sides = [[a0, t0], [a1, t0], [a1, t1], [a0, t1]], am = (a0 + a1) / 2, tm = (t0 + t1) / 2;
  if (p.type === 'deck') { g.add(boxAt(am, tm, e - .2, a1 - a0, t1 - t0, .2, mat(0x9a8164))); for (const a of [a0 + .2, am, a1 - .2]) for (const t of [t0 + .2, tm, t1 - .2]) g.add(boxAt(a, t, F, .2, .2, e - F - .2, mat(0x7a6750))); for (const [x, y, l, w] of [[a1, tm, .08, t1 - t0], [am, t0, a1 - a0, .08], [am, t1, a1 - a0, .08]]) { g.add(boxAt(x, y, e + .95, l, w, .08, mat(0x7a6750)), boxAt(x, y, e + .5, l, w, .05, mat(0x7a6750))); } return g; }
  const open = p.type === 'canopy' || p.open;
  if (open) { const n = Math.max(1, Math.round((a1 - a0) / 4)), m = Math.max(1, Math.round((t1 - t0) / 4)); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) if (!i || !j || i === n || j === m) g.add(boxAt(a0 + .2 + (a1 - a0 - .4) * i / n, t0 + .2 + (t1 - t0 - .4) * j / m, F, .18, .18, e - F, mat(0x8b745a))); }
  else {
    const tr = sides.map((s, i) => { const n = sides[(i + 1) % 4]; return quad(P3(...s, F), P3(...n, F), P3(...n, e), P3(...s, e)); });
    if (p.type === 'gable') p.axis === 'v' ? tr.push([P3(a0, t0, e), P3(a1, t0, e), P3(am, t0, r)], [P3(a0, t1, e), P3(a1, t1, e), P3(am, t1, r)]) : tr.push([P3(a0, t0, e), P3(a0, t1, e), P3(a0, tm, r)], [P3(a1, t0, e), P3(a1, t1, e), P3(a1, tm, r)]);
    if (p.type === 'shed') tr.push(quad(P3(a0, t0, e), P3(a1, t0, e), P3(a1, t1, r), P3(a0, t1, r)), [P3(a0, t0, e), P3(a0, t1, r), P3(a0, t1, e)], [P3(a1, t0, e), P3(a1, t1, r), P3(a1, t1, e)]);
    if (p.type === 'shed' && r < e) { tr.length = 0; const hh = (a, t) => t === t0 ? e : r; sides.forEach((s, i) => { const n = sides[(i + 1) % 4]; tr.push(quad(P3(...s, F), P3(...n, F), P3(...n, hh(...n)), P3(...s, hh(...s)))); }); }
    g.add(mesh(tr, W));
    const glass = mat(0x2b3a42), door = mat(0x5d4636), hw = Math.min(e, r) - .2;
    if (hw > 2 && !p.blind) for (const [len, place] of [[a1 - a0, (s, sg) => [a0 + s, sg < 0 ? t0 - .03 : t1 + .03, 1.1, .08]], [t1 - t0, (s, sg) => [sg < 0 ? a0 - .03 : a1 + .03, t0 + s, .08, 1.1]]]) {
      const n = Math.max(1, Math.floor(len / 3.4)); for (const sg of [-1, 1]) for (let i = 0; i < n; i++) { const isDoor = i === (n >> 1) && len >= Math.max(a1 - a0, t1 - t0) - .01; const [x, y, la, lt] = place(len * (i + .5) / n, sg); g.add(boxAt(x, y, isDoor ? 0 : 1, la, lt, isDoor ? 2.05 : 1, isDoor ? door : glass)); }
    }
  }
  const th = .18, A0 = a0 - o, A1 = a1 + o, T0 = t0 - o, T1 = t1 + o, up = q => q.map(([x, y, z]) => [x, y + th, z]), slab = q => { const u = up(q), n = q.length; g.add(mesh([n === 4 ? quad(...u) : u, n === 4 ? quad(...q) : q, ...q.map((v, i) => quad(v, q[(i + 1) % n], u[(i + 1) % n], u[i]))], Rf)); };
  if (p.type === 'gable' && p.axis === 'v') { const d = e - o * (r - e) / ((a1 - a0) / 2); slab([P3(A0, T0, d), P3(am, T0, r), P3(am, T1, r), P3(A0, T1, d)]); slab([P3(A1, T0, d), P3(am, T0, r), P3(am, T1, r), P3(A1, T1, d)]); }
  else if (p.type === 'gable') { const d = e - o * (r - e) / ((t1 - t0) / 2); slab([P3(A0, T0, d), P3(A1, T0, d), P3(A1, tm, r), P3(A0, tm, r)]); slab([P3(A0, T1, d), P3(A1, T1, d), P3(A1, tm, r), P3(A0, tm, r)]); }
  else if (p.type === 'hip') { const hw = Math.min(a1 - a0, t1 - t0) / 2, L = a1 - a0 >= t1 - t0, i0 = L ? P3(a0 + hw, tm, r) : P3(am, t0 + hw, r), i1 = L ? P3(a1 - hw, tm, r) : P3(am, t1 - hw, r), c = [P3(A0, T0, e), P3(A1, T0, e), P3(A1, T1, e), P3(A0, T1, e)];
    if (L) { slab([c[0], c[1], i1, i0]); slab([c[2], c[3], i0, i1]); slab([c[0], c[3], i0]); slab([c[1], c[2], i1]); } else { slab([c[1], c[2], i1, i0]); slab([c[3], c[0], i0, i1]); slab([c[0], c[1], i0]); slab([c[2], c[3], i1]); } }
  else slab([P3(A0, T0, e), P3(A1, T0, e), P3(A1, T1, p.type === 'shed' ? r : e), P3(A0, T1, p.type === 'shed' ? r : e)]);
  return g;
}
function polyBlock(p, wall, roof) {
  const g = new THREE.Group(), n = p.pts.length, e = p.eave, big = p.pts.map(([x, y]) => { const d = Math.hypot(x, y) || 1; return new THREE.Vector2(x + x / d * .3, y + y / d * .3); });
  g.add(mesh(p.pts.map((a, i) => { const b = p.pts[(i + 1) % n]; return quad(P3(...a, -3), P3(...b, -3), P3(...b, e), P3(...a, e)); }), mat(wall)));
  const s = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(big), { depth: .25, bevelEnabled: false }), mat(roof)); s.rotation.x = -Math.PI / 2; s.position.y = e; s.castShadow = s.receiveShadow = true; g.add(s);
  p.pts.forEach((a, i) => { const b = p.pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.floor(l / 3); for (let j = 0; j < k; j++) { const f = (j + .5) / k, dr = l > 11 && j === (k >> 1), w = new THREE.Mesh(new THREE.BoxGeometry(1.05, dr ? 2.05 : .95, .1), dr ? mat(0x5d4636) : mat(0x2b3a42)); w.position.set(a[0] + (b[0] - a[0]) * f, dr ? 1.02 : 1.6, -(a[1] + (b[1] - a[1]) * f)); w.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]); g.add(w); } });
  return g;
}
const LOOK = { chapel: [0x8a5a3a, 0x5b4a3e], cabin: [0xc9b48c, 0x77756e], hall: [0xd9cfb8, 0x45484a], service: [0xb9b3a2, 0x6b6e6c], house: [0xcfc8b6, 0x6d5f52], offsite: [0xc2bcae, 0x74716a] };
function drawBuilding(b) { const g = new THREE.Group(), [w, r] = LOOK[b.use], hex = c => parseInt(c.slice(1), 16); for (const p of b.parts) { const f = p.roof || b.roof, c = f ? hex(f) : r; g.add(p.type === 'poly' ? polyBlock(p, w, c) : block(p, w, c)); } g.rotation.y = b.ang * Math.PI / 180; g.position.copy(V3(b.x, b.y, b.base)); return g; }
const site = new THREE.Group(), added = new THREE.Group(), marks = new THREE.Group(), crowd = new THREE.Group(); scene.add(site, added, marks, crowd);
const houses = new Map(); for (const b of D.buildings) { const g = drawBuilding(b); g.userData.b = b; houses.set(b.id, g); site.add(g); }
{ // pool, fence, tower, power line
  const z = Math.max(...D.pool.flatMap(p => [S.height(...p), S.height((p[0] + 10.6) / 2, (p[1] - 100.4) / 2)])) - .1, sh = new THREE.Shape(D.pool.map(p => new THREE.Vector2(...p))), w = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshPhongMaterial({ color: 0x2fa3bf, shininess: 120, specular: 0xffffff })); w.rotation.x = -Math.PI / 2; w.position.y = z - Z0 + .22; site.add(w);
  const m = mat(0x8d9494), f = D.deck; f.forEach((a, i) => { const b = f[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 2.5); for (let j = 0; j < n; j++) { const x = a[0] + (b[0] - a[0]) * j / n, y = a[1] + (b[1] - a[1]) * j / n, p = new THREE.Mesh(new THREE.BoxGeometry(.06, 1.5, .06), m); p.position.copy(V3(x, y, S.height(x, y) + .75)); site.add(p); } for (const h of [.1, .8, 1.5]) { const r = new THREE.Mesh(new THREE.BoxGeometry(l, .03, .03), m), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; r.position.copy(V3(x, y, S.height(x, y) + h)); r.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]); site.add(r); } });
  const X = new THREE.Group(), [cx, cy, ca, ch] = D.cross, cw = mat(0x6a4b33); X.add(boxAt(0, 0, -1, .32, .32, ch + 1, cw), boxAt(0, 0, ch - 1.5, 3.6, .3, .32, cw)); X.position.copy(V3(cx, cy, S.height(cx, cy))); X.rotation.y = ca * Math.PI / 180; X.name = 'Cross'; site.add(X);
  for (const [x, y, r] of D.pits) for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4, w = new THREE.Mesh(new THREE.BoxGeometry(.1, .8, r * .8), mat(0x9b7b55)), u = x + Math.cos(a) * r, v = y + Math.sin(a) * r; w.position.copy(V3(u, v, S.height(u, v) + .35)); w.rotation.y = a; w.castShadow = true; site.add(w); }
  { const [x, y, a, w] = D.net, G = new THREE.Group(); for (const s of [-1, 1]) G.add(boxAt(0, s * w * .4, -.3, .12, .12, 2.8, mat(0x555a5c))); G.add(boxAt(0, 0, 1.5, .03, w * .8, .9, mat(0xd8d8d0, { transparent: true, opacity: .55 }))); G.position.copy(V3(x, y, S.height(x, y))); G.rotation.y = a * Math.PI / 180; site.add(G); }
  { const [x, y, a] = D.swings, G = new THREE.Group(), m = mat(0x9aa1a3); G.add(boxAt(0, 0, 2.5, 8, .1, .1, m)); for (const s of [-4, 0, 4]) for (const k of [-1, 1]) { const l = boxAt(s, k * .6, 0, .08, .08, 2.6, m); l.rotation.x = k * -.44; G.add(l); } for (const s of [-3, -1.3, 1.3, 3]) { G.add(boxAt(s, 0, .5, .5, .2, .05, mat(0x2b3a42))); for (const k of [-.22, .22]) G.add(boxAt(s + k, 0, .5, .02, .02, 2, m)); } G.position.copy(V3(x, y, S.height(x, y))); G.rotation.y = a * Math.PI / 180; site.add(G); }
  const t = new THREE.Group(), wd = mat(0x9b7b55); for (const a of [-1.2, 1.2]) for (const b of [-1.2, 1.2]) t.add(boxAt(a, b, -1, .28, .28, 12, wd)); t.add(boxAt(0, 0, 8.7, 3.2, 3.2, .2, wd), boxAt(0, 0, 11, 3.4, 3.4, .18, mat(0xcfc8b8)), boxAt(0, -1.25, 0, 2.4, .12, 8.7, mat(0xb79a72))); for (const h of [9.3, 9.8]) t.add(boxAt(0, 1.3, h, 2.6, .06, .06, wd), boxAt(1.3, 0, h, .06, 2.6, .06, wd), boxAt(-1.3, 0, h, .06, 2.6, .06, wd)); for (let i = 0; i < 19; i++) t.add(boxAt(-.9 + (i * 7 % 5) * .42, -1.36, .6 + i * .43, .16, .1, .1, mat([0xc8401c, 0x2f6fa8, 0xe0b23a][i % 3]))); t.position.copy(V3(...D.tower, S.height(...D.tower))); t.rotation.y = .5; site.add(t);
  let prev; for (const [x, y, h] of D.poles) { const z = S.height(x, y), p = new THREE.Mesh(new THREE.CylinderGeometry(.11, .16, h + 1, 7), mat(0x6e5b47)); p.position.copy(V3(x, y, z + h / 2 - .5)); p.castShadow = true; site.add(p); const top = V3(x, y, z + h - .2); if (prev) { const q = []; for (let i = 0; i <= 16; i++) { const v = prev.clone().lerp(top, i / 16); v.y -= 1.4 * 4 * (i / 16) * (1 - i / 16); q.push(v); } site.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(q), new THREE.LineBasicMaterial({ color: 0x33302c }))); } prev = top; }
}

/* ---------- trees ---------- */
const merge = gs => { const p = [], n = []; for (const g of gs) { const q = g.index ? g.toNonIndexed() : g; p.push(...q.attributes.position.array); n.push(...q.attributes.normal.array); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return o; };
const rough = (g, a) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + a * (Math.sin(x * 9.1 + y * 5.3) * Math.cos(z * 8.7 - y * 6.1)); p.setXYZ(i, x * n, y * n, z * n); } return g; };
const ball = (x, y, z, s) => rough(new THREE.IcosahedronGeometry(s, 1), .16).translate(x, y, z);
const GE = merge([rough(new THREE.ConeGeometry(1, .62, 8, 2), .1).translate(0, .37, 0), rough(new THREE.ConeGeometry(.8, .5, 8, 2), .1).rotateY(.4).translate(0, .6, 0), rough(new THREE.ConeGeometry(.5, .42, 7, 1), .1).translate(0, .79, 0)]);
const GD = merge([ball(0, .66, 0, .34).scale(1.7, 1, 1.7), ball(.42, .5, .2, .24).scale(1.5, 1, 1.5), ball(-.36, .52, .3, .25).scale(1.5, 1, 1.5), ball(0, .5, -.42, .25).scale(1.5, 1, 1.5), ball(-.1, .8, .05, .2).scale(1.6, 1, 1.6)].map(g => g));
const limb = (x, z, y0, y1, r) => { const v = new THREE.Vector3(x, y1 - y0, z), l = v.length(), g = new THREE.CylinderGeometry(r * .3, r, l, 4).translate(0, l / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())); return g.translate(0, y0, 0); };
const GT = merge([new THREE.CylinderGeometry(.045, .085, .55, 6).translate(0, .24, 0), limb(.5, .2, .4, .75, .04), limb(-.45, .3, .35, .8, .04), limb(.05, -.5, .42, .74, .04), limb(.1, .1, .5, .95, .04), limb(-.3, -.3, .5, .85, .03)]);
const TM = [new THREE.MeshLambertMaterial({ color: 0xffffff }), new THREE.MeshLambertMaterial({ color: 0xffffff }), mat(0x5c4c3c)];
let forest = [], leaves; const mtx = new THREE.Matrix4(), quat = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), tint = new THREE.Color();
function plantAll() {
  for (const f of forest) { scene.remove(f); f.dispose(); } forest = [];
  const gone = new Set([...plan.cut, ...D.gone]), all = S.trees.filter((t, i) => (t.i = i, !gone.has(i))).concat(plan.items.filter(i => i.kind === 'tree')), E = all.filter(t => t.ever), L = all.filter(t => !t.ever);
  for (const [geo, m, list, k] of [[GE, TM[0], E, 0], [GD, TM[1], L, 1], [GT, TM[2], L, 2]]) {
    const o = new THREE.InstancedMesh(geo, m, list.length); o.castShadow = true; o.receiveShadow = k < 2; o.frustumCulled = false; o.userData.trees = list;
    list.forEach((t, i) => { const q = Math.abs(Math.sin(t.x * 12.9 + t.y * 78.2) * 43758.5) % 1; quat.setFromAxisAngle(UP, q * 6.28); mtx.compose(V3(t.x, t.y, S.height(t.x, t.y) - .15), quat, new THREE.Vector3(t.r, t.h, t.r)); o.setMatrixAt(i, mtx); if (k < 2) o.setColorAt(i, k ? tint.setHSL(.2 + q * .05, .42, .19 + q * .08) : tint.setHSL(.205 + q * .06, .32, .12 + q * .06)); });
    forest.push(o); scene.add(o);
  }
  leaves = forest[1]; showTrees(); return all;
}
const showTrees = () => { forest.forEach((f, i) => f.visible = $('s-trees').checked && (i !== 1 || $('s-leaves').checked)); reshade(); paint(); };

/* ---------- sun ---------- */
function light() {
  const n = +$('day').value, mins = +$('time').value, la = D.origin[0] * Math.PI / 180, dst = n >= 67 && n < 305, B = 2 * Math.PI * (n - 81) / 364;
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B), solar = mins - (dst ? 60 : 0) + eot + 4 * (D.origin[1] + 90), ha = (solar / 4 - 180) * Math.PI / 180, de = 23.45 * Math.PI / 180 * Math.sin(2 * Math.PI * (284 + n) / 365);
  const sa = Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(ha), alt = Math.asin(sa), az = Math.atan2(-Math.cos(de) * Math.sin(ha), Math.sin(de) * Math.cos(la) - Math.cos(de) * Math.cos(ha) * Math.sin(la)); // clockwise from north
  const d = new THREE.Vector3(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt)), k = clamp(alt / .35, 0, 1), day = clamp((alt + .12) / .3, 0, 1);
  sun.userData.d = alt > 0.02 ? d : new THREE.Vector3(d.x, .4, d.z).normalize(); sun.intensity = alt > 0 ? .5 + 2.9 * k : .12; sun.color.setHSL(.09 + .03 * k, .95 - .6 * k, .62 + .3 * k); sky.intensity = .25 + 1.35 * day;
  skyMat.uniforms.top.value.setHSL(.58, .52, .05 + .36 * day); const low = tint.setHSL(.57 - .5 * (1 - k) * day, .38, .1 + .68 * day); skyMat.uniforms.low.value.copy(low); scene.fog.color.copy(low); skyMat.uniforms.sd.value.copy(d); skyMat.uniforms.glow.value.copy(sun.color).multiplyScalar(alt > -.05 ? 1 : 0);
  const h = Math.floor(mins / 60), mm = String(mins % 60).padStart(2, '0'); $('o-time').textContent = `${h % 12 || 12}:${mm} ${h < 12 ? 'AM' : 'PM'}`; $('o-day').textContent = new Date(2026, 0, n).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }); reshade(); paint();
}
function setLake() { const v = +$('lake').value; lake.position.y = v / FT - Z0; $('o-lake').textContent = v.toLocaleString('en-US') + ' ft'; paint(); }

/* ---------- camera ---------- */
const view = { mode: 'orbit', x: -20, y: -10, z: 599, dist: 330, az: 2.62, pol: 1.08, ex: -40, ey: -30, yaw: 0, pitch: 0 }; let fly = null;
function place() {
  if (view.mode === 'walk') { const z = Math.max(S.height(view.ex, view.ey), deckAt(view.ex, view.ey)) + 1.68; cam.position.copy(V3(view.ex, view.ey, z)); const c = Math.cos(view.pitch); cam.lookAt(V3(view.ex + Math.sin(view.yaw) * c, view.ey + Math.cos(view.yaw) * c, z + Math.sin(view.pitch))); }
  else { view.z = S.height(view.x, view.y); const s = Math.sin(view.pol) * view.dist, t = V3(view.x, view.y, view.z + 2), p = V3(view.x + Math.sin(view.az) * s, view.y + Math.cos(view.az) * s, view.z + 2 + Math.cos(view.pol) * view.dist); const g = S.height(p.x, -p.z) - Z0 + 1.5; if (p.y < g) p.y = g; cam.position.copy(p); cam.lookAt(t); }
  const w = view.mode === 'walk', c = w ? [view.ex + Math.sin(view.yaw) * 35, view.ey + Math.cos(view.yaw) * 35] : [view.x, view.y], r = w ? 70 : clamp(view.dist * .75, 60, 420), q = r / 20, cx = Math.round(c[0] / q) * q, cy = Math.round(c[1] / q) * q, sc = sun.shadow.camera;
  const sk = [cx, cy, r].join(); if (sk !== place.k) { place.k = sk; reshade(); }
  sun.target.position.copy(V3(cx, cy, S.height(cx, cy))); sun.position.copy(sun.target.position).addScaledVector(sun.userData.d, 700); if (sc.right !== r) { sc.left = sc.bottom = -r; sc.right = sc.top = r; sc.near = 50; sc.far = 1500; sc.updateProjectionMatrix(); }
  dome.position.copy(cam.position);
}
const deckAt = (x, y) => { for (const [b, g] of [...houses].map(([k, g]) => [g.userData.b, g])) if (g.visible && b.use === 'hall') for (const p of b.parts) if (p.type === 'deck' && S.inside(S.footprint({ ...b, parts: [p] })[0], x, y)) return b.base + p.eave; return -1e9; };
function setMode(m) {
  if (m === 'top') { view.mode = 'orbit'; view.pol = .02; view.az = Math.PI; view.dist = Math.max(view.dist, 260); } else if (m === 'walk') { if (view.mode !== 'walk') { const k = S.free(view.x, view.y); view.ex = S.cx(k); view.ey = S.cy(k); view.yaw = view.az + Math.PI; view.pitch = 0; } view.mode = 'walk'; hint(touch ? 'Drag to look around. Hold the arrows to walk.' : 'Drag to look. Move with W A S D or the arrow keys. Hold Shift to run.'); if (touch) setTimeout(() => { if (view.mode === 'walk' && !tool) hint(''); }, 4500); } else { if (view.mode === 'walk') { view.x = view.ex; view.y = view.ey; view.az = view.yaw + Math.PI; view.dist = 90; } view.mode = 'orbit'; view.pol = 1.08; }
  for (const k of ['orbit', 'top', 'walk']) $('v-' + k).setAttribute('aria-pressed', k === m); $('pad').hidden = m !== 'walk'; if (m !== 'walk' && !tool) hint(''); fly = null; paint();
}
for (const k of ['orbit', 'top', 'walk']) $('v-' + k).onclick = () => setMode(k);
function goTo(x, y, d = 85, az = view.az, pol = 1.1) { if (view.mode === 'walk') setMode('orbit'); const n = x => Math.atan2(Math.sin(x), Math.cos(x)); fly = { t: 0, a: { ...view }, b: { x, y, dist: d, az: view.az + n(az - view.az), pol } }; paint(); }
const keys = {}; let last = 0;
addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'checkbox') return; keys[e.key.toLowerCase()] = 1; if (/^arrow/i.test(e.key) && e.target.tagName !== 'BUTTON') e.preventDefault(); if (e.key === 'Escape') setTool(null); if ((e.key === 'Delete' || e.key === 'Backspace') && sel?.item) removeItem(); if (e.key.toLowerCase() === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undo(); } if (sel?.item && (e.key === '[' || e.key === ']')) edit(i => i.ang = (i.ang + (e.key === '[' ? 5 : -5) + 360) % 360); if (e.key === 'Enter' && draft) finish(); paint(); });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
for (const b of $('pad').children) { b.onpointerdown = e => { keys[b.dataset.k] = 1; b.setPointerCapture(e.pointerId); paint(); }; b.onpointerup = b.onpointercancel = () => keys[b.dataset.k] = 0; }
function move(dt) {
  const f = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0), r = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0); if (!f && !r) return;
  if (view.mode === 'walk') { const v = (keys.shift ? 7 : 2.6) * dt, dx = (Math.sin(view.yaw) * f + Math.cos(view.yaw) * r) * v, dy = (Math.cos(view.yaw) * f - Math.sin(view.yaw) * r) * v, open = (x, y) => Math.abs(x) < 690 && Math.abs(y) < 690 && !walls.some(P => S.inside(P, x, y)); if (open(view.ex + dx, view.ey + dy)) { view.ex += dx; view.ey += dy; } else if (open(view.ex + dx, view.ey)) view.ex += dx; else if (open(view.ex, view.ey + dy)) view.ey += dy; }
  else { const v = view.dist * .7 * dt; pan(r * v, f * v); } fly = null; paint();
}
const pan = (r, f) => { const s = Math.sin(view.az), c = Math.cos(view.az); view.x = clamp(view.x - c * r - s * f, -650, 650); view.y = clamp(view.y + s * r - c * f, -650, 650); };

/* ---------- pointer ---------- */
function rayAt(e) { const r = canvas.getBoundingClientRect(), p = new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), c = new THREE.Raycaster(); c.setFromCamera(p, cam); return c; }
function groundAt(e) { const { origin: o, direction: d } = rayAt(e).ray; let t = 0, dt = 1; const gap = t => o.y + d.y * t - (S.height(o.x + d.x * t, -(o.z + d.z * t)) - Z0); while (t < 3000) { const n = t + dt; if (gap(n) < 0) { let a = t, b = n; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; gap(m) < 0 ? b = m : a = m; } return [o.x + d.x * b, -(o.z + d.z * b)]; } t = n; dt = clamp(gap(t) * .4, .5, 30); } return null; }
const pts = new Map(); let press = null, pinch = null, dragItem = null;
canvas.oncontextmenu = e => e.preventDefault();
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, e); if (document.activeElement !== document.body) document.activeElement.blur?.();
  if (pts.size === 1) { press = { x: e.clientX, y: e.clientY, moved: false, pan: e.button === 2 || e.button === 1 || e.shiftKey }; if (!tool && e.button === 0 && sel?.item && view.mode !== 'walk') { const h = pick(e); if (h?.item === sel.item && h.item.kind !== 'path') { dragItem = { g: groundAt(e), x: sel.item.x, y: sel.item.y, before: snap() }; } } } else { press = null; dragItem = null; pinch = null; }
};
canvas.onpointermove = e => {
  const o = pts.get(e.pointerId); if (!o) { if (draft) { draft.ghost = groundAt(e); sketch(); } return; } const dx = e.clientX - o.clientX, dy = e.clientY - o.clientY; pts.set(e.pointerId, e); fly = null;
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) view.dist = clamp(view.dist * pinch / d, 12, 1500); pinch = d; const k = view.dist / canvas.clientHeight / 2; pan(-dx * k, dy * k); return paint(); }
  if (!press) return; if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > (e.pointerType === 'touch' ? 11 : 5)) press.moved = true; if (!press.moved) return;
  if (dragItem) { const g = groundAt(e); if (g && dragItem.g) { sel.item.x = clamp(dragItem.x + g[0] - dragItem.g[0], -690, 690); sel.item.y = clamp(dragItem.y + g[1] - dragItem.g[1], -690, 690); ghostMove(sel.item); } return; }
  if (view.mode === 'walk') { view.yaw -= dx * .004; view.pitch = clamp(view.pitch + dy * .004, -1.2, 1.2); }
  else if (press.pan) { const k = view.dist / canvas.clientHeight; pan(-dx * k, dy * k); }
  else { view.az += dx * .006; view.pol = clamp(view.pol - dy * .005, .02, 1.54); if (view.pol > .1) { $('v-orbit').setAttribute('aria-pressed', true); $('v-top').setAttribute('aria-pressed', false); } } paint();
};
canvas.onpointerup = canvas.onpointercancel = e => {
  pts.delete(e.pointerId); pinch = null; if (dragItem) { const b = dragItem.before, m = press?.moved; dragItem = null; if (m) { history.push(b); changed(); } press = null; return; }
  if (press && !press.moved && e.type === 'pointerup' && e.button === 0) click(e); press = null;
};
canvas.addEventListener('wheel', e => { e.preventDefault(); if (view.mode === 'walk') return; view.dist = clamp(view.dist * Math.exp(clamp(e.deltaY, -120, 120) * .0016), 12, 1500); fly = null; paint(); }, { passive: false });
function pick(e) {
  const hits = rayAt(e).intersectObjects([site, added], true), g = groundAt(e), gd = g ? cam.position.distanceTo(V3(...g, S.height(...g))) : 1e9;
  for (const h of hits) { let o = h.object; while (o && !o.userData.b && !o.userData.item) o = o.parent; if (o && o.visible && h.distance < gd + 4) return o.userData.b ? { b: o.userData.b } : { item: o.userData.item }; } return null;
}
function click(e) {
  const g = groundAt(e); if (tool) { if (g) tool.click(g, e); return; } select(pick(e));
}

/* ---------- plan data ---------- */
const PRE = [
  ['Cabin', { kind: 'building', name: 'New cabin', L: 50, W: 24, wall: 9, pitch: 5, roof: 'gable', level: true }], ['Dining hall', { kind: 'building', name: 'New dining hall', L: 100, W: 60, wall: 12, pitch: 5, roof: 'gable', level: true }],
  ['Pavilion', { kind: 'building', name: 'New pavilion', L: 60, W: 40, wall: 10, pitch: 4, roof: 'open', level: true }], ['Bathhouse', { kind: 'building', name: 'New bathhouse', L: 40, W: 24, wall: 9, pitch: 4, roof: 'hip', level: true }],
  ['Basketball', { kind: 'flat', name: 'Basketball court', L: 94, W: 50, look: 'court', level: true }], ['Volleyball', { kind: 'flat', name: 'Sand volleyball', L: 80, W: 50, look: 'sand', level: true }],
  ['Sports field', { kind: 'flat', name: 'Sports field', L: 180, W: 120, look: 'field', level: false }], ['Parking lot', { kind: 'flat', name: 'Parking lot', L: 120, W: 62, look: 'gravel', level: true }],
  ['Path or road', null], ['Tree', { kind: 'tree', name: 'Tree', h: 9, r: 3.5, ever: false }], ['Cedar', { kind: 'tree', name: 'Cedar', h: 6, r: 1.9, ever: true }], ['Remove trees', 'cut']];
const blank = name => ({ id: uid(), name, items: [], hidden: [], names: {}, cut: [] });
let plans = [blank('My first plan')], plan = plans[0], sel = null, tool = null, draft = null, walls = [], db = null, dbState = 'none'; const history = [];
const snap = () => JSON.stringify({ items: plan.items, hidden: plan.hidden, names: plan.names, cut: plan.cut });
const clean = p => { const n = (v, a, b, d) => Number.isFinite(+v) ? clamp(+v, a, b) : d, s = v => String(v ?? '').slice(0, 60); return { id: /^[\w-]{1,40}$/.test(p.id) ? p.id : uid(), name: s(p.name) || 'Imported plan', hidden: (p.hidden || []).filter(h => houses.has(h)), names: Object.fromEntries(Object.entries(p.names || {}).filter(([k]) => houses.has(k)).map(([k, v]) => [k, s(v)])), cut: (p.cut || []).filter(i => i >= 0 && i < S.trees.length),
  items: (p.items || []).slice(0, 400).map(i => i.kind === 'path' ? { id: uid(), kind: 'path', name: s(i.name), w: n(i.w, 1, 20, 3), pts: (i.pts || []).slice(0, 200).map(q => ({ x: n(q.x, -690, 690, 0), y: n(q.y, -690, 690, 0) })) } : i.kind === 'tree' ? { id: uid(), kind: 'tree', name: s(i.name), x: n(i.x, -690, 690, 0), y: n(i.y, -690, 690, 0), h: n(i.h, 1, 30, 8), r: n(i.r, .5, 9, 3), ever: !!i.ever } : { id: uid(), kind: i.kind === 'flat' ? 'flat' : 'building', name: s(i.name), x: n(i.x, -690, 690, 0), y: n(i.y, -690, 690, 0), ang: n(i.ang, 0, 360, 0), L: n(i.L, 1, 150, 15), W: n(i.W, 1, 150, 8), wall: n(i.wall, 1.5, 15, 3), pitch: n(i.pitch, 0, 24, 5), roof: ['gable', 'hip', 'flat', 'open'].includes(i.roof) ? i.roof : 'gable', look: ['court', 'sand', 'field', 'gravel'].includes(i.look) ? i.look : 'court', level: !!i.level, raise: n(i.raise, -3, 3, 0) }) }; };
function store() {
  try { localStorage.campPlans = JSON.stringify({ plans, cur: plan.id }); $('saved').textContent = 'Saved in this browser. Export the plan to keep a copy or move it to another computer.'; } catch { $('saved').textContent = 'This browser is not saving plans. Export the plan to keep it.'; }
  if (db) { clearTimeout(store.t); const p = plan; store.t = setTimeout(async () => { try { await db.doc('plans/' + p.id).set({ json: JSON.stringify(p), at: Date.now() }); $('saved').textContent = 'Saved to this page. You can open it from any device.'; } catch { $('saved').textContent = 'Could not save to the page, so this copy is only in this browser.'; } }, 900); }
}
try { const s = JSON.parse(localStorage.campPlans); if (s?.plans?.length) { plans = s.plans.map(clean); plan = plans.find(p => p.id === s.cur) || plans[0]; } } catch { }
function listPlans() { $('plan').replaceChildren(...plans.map(p => el('option', { value: p.id, textContent: p.name, selected: p === plan }))); $('p-name').value = plan.name; $('p-del').disabled = plans.length < 2; $('undo').disabled = !history.length; }
const nameOf = b => plan.names[b.id] || b.name;
function record() { history.push(snap()); if (history.length > 60) history.shift(); }
function undo() { if (!history.length) return; Object.assign(plan, JSON.parse(history.pop())); if (sel?.item) { const i = plan.items.find(i => i.id === sel.item.id); sel = i ? { item: i } : null; } changed(); }
$('undo').onclick = undo;
function padOf(i) { const s = S.survey(i); i.pad = s.mean + (i.raise || 0); return s; }
function rebuild() {
  for (const i of plan.items) if (i.L) padOf(i);
  S.pads(plan.items.filter(i => i.L)); reshape(); const all = plantAll();
  for (const [id, g] of houses) g.visible = !plan.hidden.includes(id);
  added.clear(); for (const i of plan.items) { const g = drawItem(i); if (g) { g.userData.item = i; added.add(g); } }
  const live = D.buildings.filter(b => !plan.hidden.includes(b.id)); S.grid(live, plan.items, all);
  walls = live.flatMap(b => S.footprint(b, true)).concat(plan.items.filter(i => i.kind === 'building' && i.roof !== 'open').map(rect)); labels(); reshade(); paint();
}
const rect = i => S.footprint({ x: i.x, y: i.y, ang: i.ang, parts: [{ type: 'flat', a0: -i.L / 2, a1: i.L / 2, t0: -i.W / 2, t1: i.W / 2 }] })[0];
function changed(quiet) { rebuild(); listPlans(); store(); if (!quiet) inspect(); outline(); resetGame(); }
const FLAT = { court: 0x8f4a3a, sand: 0xd9c48f, field: 0x5f8f3f, gravel: 0xb4a98f };
function drape(rows, m) { const t = []; for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < rows[i].length; j++) t.push(quad(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1])); const o = mesh(t, m); o.castShadow = false; return o; }
const lift = (x, y, h) => { const v = V3(x, y, S.height(x, y) + h); return [v.x, v.y, v.z]; };
function strip(p, w, h, m) {
  const q = []; for (let i = 0; i + 1 < p.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y) / 1.5)); for (let j = 0; j < n; j++) q.push([p[i].x + (p[i + 1].x - p[i].x) * j / n, p[i].y + (p[i + 1].y - p[i].y) * j / n]); } const e = p[p.length - 1]; q.push([e.x, e.y]); if (q.length < 2) return new THREE.Group();
  return drape(q.map((c, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; return [-1, -.5, 0, .5, 1].map(k => lift(c[0] + nx * w / 2 * k, c[1] + ny * w / 2 * k, h)); }), m);
}
function drawItem(i) {
  if (i.kind === 'path') return strip(i.pts, i.w, .12, mat(0xb8a988)); if (i.kind === 'tree') return null;
  const c = Math.cos(i.ang * Math.PI / 180), s = Math.sin(i.ang * Math.PI / 180), at = (a, t) => [i.x + a * c - t * s, i.y + a * s + t * c];
  if (i.kind === 'flat') {
    const g = new THREE.Group(), n = Math.ceil(i.L / 1.5), m = Math.ceil(i.W / 1.5), sheet = (a0, a1, t0, t1, h, mt) => { const n = Math.max(1, Math.ceil((a1 - a0) / 1.5)), m = Math.max(1, Math.ceil((t1 - t0) / 1.5)); return drape(Array.from({ length: n + 1 }, (_, p) => Array.from({ length: m + 1 }, (_, q) => lift(...at(a0 + (a1 - a0) * p / n, t0 + (t1 - t0) * q / m), h))), mt); };
    const L = i.L / 2, W = i.W / 2; g.add(sheet(-L, L, -W, W, .1, mat(FLAT[i.look])));
    if (i.look !== 'gravel') { const w = mat(0xf4f1e8), k = .06, a = L - .5, t = W - .5; for (const q of [[-a, a, -t - k, -t + k], [-a, a, t - k, t + k], [-a - k, -a + k, -t, t], [a - k, a + k, -t, t], [-k, k, -t, t]]) g.add(sheet(...q, .15, w)); }
    if (i.look === 'court') for (const sg of [-1, 1]) { const p = boxAt(0, 0, 0, .15, .15, 3.4, mat(0x555a5c)), b = boxAt(0, 0, 2.7, .08, 1.8, 1.1, mat(0xf4f1e8)); for (const o of [p, b]) { const [x, y] = at(sg * (L - .9), 0); o.position.add(V3(x, y, S.height(x, y)).setY(0)); o.position.y += S.height(x, y) - Z0; o.rotation.y = i.ang * Math.PI / 180; g.add(o); } }
    return g;
  }
  const rise = i.roof === 'flat' ? 0 : i.W / 2 * i.pitch / 12, g = block({ type: i.roof === 'open' ? 'gable' : i.roof, open: i.roof === 'open', a0: -i.L / 2, a1: i.L / 2, t0: -i.W / 2, t1: i.W / 2, eave: i.wall, ridge: i.wall + rise, axis: 'u' }, 0xe4d9bf, 0x7c3a2a);
  if (!i.level) { const sv = S.survey(i); i.pad = sv.hi + .15; } g.add(boxAt(0, 0, -2.6, i.L + .3, i.W + .3, 2.65, mat(0xa9a69c))); g.rotation.y = i.ang * Math.PI / 180; g.position.copy(V3(i.x, i.y, i.pad + .05)); return g;
}
function ghostMove(i) { if (i.kind === 'tree') return; const g = added.children.find(o => o.userData.item === i); if (!g) return; const k = added.children.indexOf(g), n = drawItem(i); n.userData.item = i; added.remove(g); added.add(n); if (n.position.lengthSq()) n.position.y = S.height(i.x, i.y) - Z0 + .3; outline(); reshade(); paint(); }

/* ---------- selection ---------- */
const lineMat = new THREE.LineBasicMaterial({ color: 0xff5a2c, depthTest: false, transparent: true });
function loop(P, m = lineMat, h = .4, close = true) { const q = [], n = close ? P.length : P.length - 1; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % P.length], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); for (let j = 0; j <= k; j++) q.push(new THREE.Vector3(...lift(a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k, h))); } const o = new THREE.Line(new THREE.BufferGeometry().setFromPoints(q), m); o.renderOrder = 5; return o; }
const selG = new THREE.Group(); scene.add(selG);
function outline() { selG.clear(); if (sel?.b) for (const P of S.footprint(sel.b)) selG.add(loop(P)); if (sel?.item) selG.add(sel.item.kind === 'path' ? loop(sel.item.pts.map(p => [p.x, p.y]), lineMat, .4, false) : loop(rect(sel.item))); paint(); }
function select(s) { sel = s; if (s && $('t-plan').hidden) tab('plan'); outline(); inspect(); if (s) reveal(); }
function removeItem() { if (!sel?.item) return; record(); plan.items = plan.items.filter(i => i !== sel.item); sel = null; changed(); }
function edit(f) { record(); f(sel.item); changed(); }
const dl = rows => el('dl', {}, ...rows.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })]));
const btn = (t, f, c = '') => el('button', { textContent: t, onclick: f, className: c });
function num(label, v, f, a, b, step = 1) { const i = el('input', { type: 'number', value: Math.round(v * 10) / 10, min: a, max: b, step, id: 'f-' + label.replace(/\W/g, '') }); i.onchange = () => { const n = parseFloat(i.value); if (Number.isFinite(n)) edit(() => f(clamp(n, a, b))); }; return el('label', {}, label, i); }
function nearest(P, skip) { let best = [1e9, '']; const seg = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], t = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1), 0, 1); return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); }; const test = (Q, n) => { for (let i = 0; i < P.length; i++) for (let j = 0; j < Q.length; j++) { const d = S.inside(Q, ...P[i]) || S.inside(P, ...Q[j]) ? 0 : Math.min(seg(P[i], Q[j], Q[(j + 1) % Q.length]), seg(Q[j], P[i], P[(i + 1) % P.length])); if (d < best[0]) best = [d, n]; } }; for (const b of D.buildings) if (!plan.hidden.includes(b.id)) for (const Q of S.footprint(b)) test(Q, nameOf(b)); for (const i of plan.items) if (i !== skip && i.kind === 'building') test(rect(i), i.name); return best; }
function inspect() {
  const I = $('info'); if (!sel) { I.replaceChildren(el('p', { className: 'note', textContent: `${touch ? 'Tap' : 'Click'} a building to see its size, rename it or hide it. Pick something from Add, then ${touch ? 'tap' : 'click'} the ground to place it.` })); return; }
  if (sel.b) {
    const b = sel.b, f = S.footprint(b, true), area = f.reduce((s, P) => s + Math.abs(P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2, 0), n = el('input', { value: nameOf(b), maxLength: 60, id: 'f-bname', ariaLabel: 'Building name' }); n.onchange = () => { record(); plan.names[b.id] = n.value.trim() || b.name; changed(); };
    I.replaceChildren(el('div', { className: 'row' }, n), dl([['Footprint', Math.round(area * FT * FT / 10) * 10 + ' sq ft'], ['Roof peak', ft(Math.max(...b.parts.map(p => Math.max(p.ridge, p.eave)))) + ' ft'], ['Floor elevation', ft(b.base) + ' ft']]), btn(plan.hidden.includes(b.id) ? 'Show building' : 'Hide in this plan', () => { record(); plan.hidden = plan.hidden.includes(b.id) ? plan.hidden.filter(h => h !== b.id) : [...plan.hidden, b.id]; sel = null; changed(); })); return;
  }
  const i = sel.item, nm = el('input', { value: i.name, maxLength: 60, id: 'f-iname', ariaLabel: 'Name' }); nm.onchange = () => edit(i => i.name = nm.value.trim() || i.name);
  const acts = el('div', { className: 'row' }, btn('Duplicate', () => { record(); const c = { ...structuredClone(i), id: uid() }; if (c.pts) c.pts.forEach(p => p.x += 6); else c.x += i.W + 4; plan.items.push(c); sel = { item: c }; changed(); }), btn('Delete', removeItem));
  if (i.kind === 'path') { const p = profile(i.pts); I.replaceChildren(el('div', { className: 'row' }, nm), el('div', { className: 'two' }, num('Width (ft)', i.w * FT, v => i.w = v / FT, 3, 60)), dl([['Length', ft(p.len) + ' ft'], ['Climb end to end', ft(p.z.at(-1) - p.z[0], 1) + ' ft'], ['Steepest stretch', (p.max * 100).toFixed(0) + '%']]), chart(p), acts); return; }
  const s = padOf(i), near = nearest(rect(i), i), yd = v => Math.round(v * 1.30795).toLocaleString('en-US') + ' cu yd'; if (!i.level && i.kind === 'building') i.pad = s.hi + .15;
  const sv = S.survey(i, i.pad), lvl = el('input', { type: 'checkbox', checked: i.level, id: 'f-level' }); lvl.onchange = () => edit(i => i.level = lvl.checked);
  const two = el('div', { className: 'two' }, num('Length (ft)', i.L * FT, v => i.L = v / FT, 4, 490), num('Width (ft)', i.W * FT, v => i.W = v / FT, 4, 490), num('Rotation (°)', i.ang, v => i.ang = (v + 360) % 360, -360, 360, 5));
  if (i.kind === 'building') { const r = el('select', { id: 'f-roof' }, ...[['gable', 'Gable'], ['hip', 'Hip'], ['flat', 'Flat'], ['open', 'Open sides']].map(([v, t]) => el('option', { value: v, textContent: t, selected: i.roof === v }))); r.onchange = () => edit(i => i.roof = r.value); two.append(num('Walls (ft)', i.wall * FT, v => i.wall = v / FT, 5, 48), num('Roof pitch (in 12)', i.pitch, v => i.pitch = v, 0, 24), el('label', {}, 'Roof', r)); }
  if (i.level) two.append(num('Raise pad (ft)', (i.raise || 0) * FT, v => i.raise = v / FT, -9, 9, .5));
  I.replaceChildren(el('div', { className: 'row' }, nm), two, el('label', {}, lvl, 'Level the ground here'), dl([['Area', Math.round(i.L * i.W * FT * FT).toLocaleString('en-US') + ' sq ft'], ['Ground drop across it', ft(s.hi - s.lo, 1) + ' ft'], ['Average slope', (s.slope * 100).toFixed(1) + '%'], ...(i.level ? [['Pad elevation', ft(i.pad, 1) + ' ft'], ['Dirt to cut', yd(sv.cut)], ['Dirt to fill', yd(sv.fill)]] : []), ['Nearest building', near[0] < .1 ? 'Overlaps ' + near[1] : ft(near[0]) + ' ft, ' + near[1]]]), acts, el('p', { className: 'note', textContent: 'Drag it in the view to move it. Dirt amounts cover the footprint only and are for early planning.' }));
}
function profile(P) { const d = [0], z = [S.height(P[0].x, P[0].y)]; let len = 0; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(l / 2)); for (let j = 1; j <= n; j++) { d.push(len + l * j / n); z.push(S.height(a.x + (b.x - a.x) * j / n, a.y + (b.y - a.y) * j / n)); } len += l; } let max = 0; for (let i = 0; i < d.length; i++) { let j = i; while (j < d.length - 1 && d[j] - d[i] < 6) j++; if (d[j] > d[i] + 1) max = Math.max(max, Math.abs(z[j] - z[i]) / (d[j] - d[i])); } return { d, z, len, max }; }
function chart(p) { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), lo = Math.min(...p.z), hi = Math.max(...p.z, lo + 1), W = 290, H = 110, X = v => 2 + v / (p.len || 1) * (W - 4), Y = v => 90 - (v - lo) / (hi - lo) * 66; s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Elevation along the line'); const pt = p.d.map((d, i) => X(d).toFixed(1) + ',' + Y(p.z[i]).toFixed(1)).join(' '); s.innerHTML = `<polygon points="2,92 ${pt} ${W - 2},92" fill="var(--fill)"/><polyline points="${pt}" fill="none" stroke="var(--go)" stroke-width="2.5"/><g fill="var(--ink)" font-size="13"><text x="2" y="14">High ${ft(hi)} ft</text><text x="2" y="107">Low ${ft(lo)} ft</text><text x="${W - 2}" y="107" text-anchor="end">${ft(p.len)} ft long</text></g>`; return s; }

/* ---------- tools ---------- */
const hint = t => {
  $('hint').textContent = touch ? t.replace(' Double-click or press Enter to finish.', ' Tap Done to finish.').replace(' Press Esc when done.', '').replace(/^Click/, 'Tap') : t;
  if (t && tool) { if (draft?.pts.length > 1) $('hint').append(el('button', { id: 'done', textContent: 'Done', className: 'go', onclick: () => finish() })); $('hint').append(el('button', { textContent: draft ? 'Cancel' : 'Close', onclick: () => setTool(null) })); }
};
const peek = () => { if (narrow() && !$('panel').classList.contains('shut')) $('fold').click(); };
const reveal = () => { if (narrow()) { if ($('panel').classList.contains('shut')) $('fold').click(); $('info').scrollIntoView({ block: 'start' }); } };
function setTool(t) { tool = t; draft = null; marks.getObjectByName('draft')?.removeFromParent(); canvas.classList.toggle('aim', !!t); hint(t?.hint || ''); for (const b of document.querySelectorAll('#adds button,[data-tool]')) b.classList.toggle('on', !!t && b === t.btn); paint(); }
function adder(b, d) {
  if (d === null) return { btn: b, hint: 'Click along the route. Double-click or press Enter to finish.', click: liner(p => { if (p.length > 1) { record(); const i = { id: uid(), kind: 'path', name: 'New path', w: 6 / FT, pts: p }; plan.items.push(i); sel = { item: i }; changed(); } }) };
  if (d === 'cut') return { btn: b, hint: 'Click a tree to remove it. Press Esc when done.', click: g => { let bi = -1, bd = 16; const gone = new Set(plan.cut); S.trees.forEach((t, i) => { if (gone.has(i)) return; const q = (t.x - g[0]) ** 2 + (t.y - g[1]) ** 2; if (q < bd && q < (t.r + 1) ** 2) { bd = q; bi = i; } }); const mine = plan.items.find(t => t.kind === 'tree' && Math.hypot(t.x - g[0], t.y - g[1]) < t.r + 1); if (mine) { record(); plan.items = plan.items.filter(i => i !== mine); changed(); } else if (bi >= 0) { record(); plan.cut.push(bi); changed(); } } };
  const tree = d.kind === 'tree'; return { btn: b, hint: tree ? 'Click to plant. Press Esc when done.' : 'Click the ground to place it.', click: g => { record(); const i = { ...d, id: uid(), x: g[0], y: g[1] }; if (!tree) { Object.assign(i, { ang: 0, L: d.L / FT, W: d.W / FT, raise: 0 }); if (d.wall) i.wall = d.wall / FT; } plan.items.push(i); if (!tree) { sel = { item: i }; setTool(null); } changed(); if (!tree) reveal(); } };
}
let finish = () => { };
function liner(done) { let lastT = 0; return g => { const now = performance.now(); if (!draft) { draft = { pts: [] }; finish = () => { const p = draft?.pts || []; setTool(null); done(p); }; } const q = draft.pts.at(-1); if (q && now - lastT < 400 && Math.hypot(q.x - g[0], q.y - g[1]) < view.dist * .03) return finish(); lastT = now; draft.pts.push({ x: g[0], y: g[1] }); sketch(); }; }
function sketch() { marks.getObjectByName('draft')?.removeFromParent(); const p = draft.pts.map(p => [p.x, p.y]); if (draft.ghost) p.push(draft.ghost); if (p.length > 1) { const o = loop(p, lineMat, .4, false); o.name = 'draft'; marks.add(o); let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); hint(ft(l) + ' ft so far. Double-click or press Enter to finish.'); } paint(); }
function clearOver() { over.fill(0); overTex.needsUpdate = true; marks.clear(); paint(); }
const pin = (x, y, c, h = 3) => { const g = new THREE.Group(), p = boxAt(0, 0, 0, .12, .12, h, mat(0xf4f1e8)), f = boxAt(.75, 0, h - 1, 1.5, .06, 1, mat(c)); g.add(p, f); g.position.copy(V3(x, y, S.height(x, y))); return g; };
const stops = [[0, [61, 143, 95]], [60, [158, 184, 80]], [120, [240, 196, 70]], [240, [214, 92, 38]], [420, [120, 24, 30]]];
const TOOLS = {
  measure: b => ({ btn: b, hint: 'Click points on the ground. Double-click or press Enter to finish.', click: liner(p => { if (p.length < 2) return; const o = loop(p.map(q => [q.x, q.y]), lineMat, .4, false); marks.add(o); const r = profile(p); sel = null; outline(); $('info').replaceChildren(el('h3', { textContent: ft(r.len) + ' ft' }), dl([['Climb end to end', ft(r.z.at(-1) - r.z[0], 1) + ' ft'], ['Steepest stretch', (r.max * 100).toFixed(0) + '%'], ['Walking time', Math.max(1, Math.round(r.len / 1.25)) + ' sec']]), chart(r)); reveal(); }) }),
  see: b => ({ btn: b, hint: 'Click where a counselor would stand.', click: g => { clearOver(); const v = S.viewshed(g[0], g[1], 1.65); for (let k = 0; k < S.G.N; k++) if (v.V[k]) over.set([255, 196, 40, 120], k * 4); overTex.needsUpdate = true; marks.add(pin(...g, 0xc8401c)); setTool(null); sel = null; outline(); $('info').replaceChildren(el('h3', { textContent: (v.area / 4046.86).toFixed(1) + ' acres in view' }), el('p', { textContent: 'Yellow ground is where a person standing up can be seen from the flag, at eye height of about 5 ft 5 in. Buildings, cedars and hills block the view.' })); reveal(); } }),
  walkmap: b => ({ btn: b, hint: 'Click a destination.', click: g => { clearOver(); const T = S.field(...g); for (let k = 0; k < S.G.N; k++) { const t = T[k] / 1.25; if (!isFinite(t)) continue; let i = 0; while (i < stops.length - 2 && t > stops[i + 1][0]) i++; const f = clamp((t - stops[i][0]) / (stops[i + 1][0] - stops[i][0]), 0, 1), c = stops[i][1].map((v, q) => ((v + (stops[i + 1][1][q] - v) * f) / 255) ** 2.2 * 255); over.set([...c, 150], k * 4); } overTex.needsUpdate = true; marks.add(pin(...g, 0xc8401c)); setTool(null); sel = null; outline(); const rows = D.buildings.filter(b => b.use !== 'offsite' && b.use !== 'service' && !plan.hidden.includes(b.id)).map(b => [nameOf(b), T[S.free(b.x, b.y)] / 1.25]).sort((a, b) => a[1] - b[1]).map(([n, t]) => [n, isFinite(t) ? Math.floor(t / 60) + ':' + String(Math.round(t % 60)).padStart(2, '0') : 'No route']); $('info').replaceChildren(el('h3', { textContent: 'Walking time to the flag' }), dl(rows), el('p', { className: 'note', textContent: 'Green is under 1 minute, yellow 2 minutes, orange 4 minutes, dark red 7 or more. Slopes and brush slow the pace.' })); reveal(); } })
};
for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => { if (tool?.btn === b) setTool(null); else { setTool(TOOLS[b.dataset.tool](b)); peek(); } }; $('clear').onclick = () => { clearOver(); setTool(null); inspect(); drawGame(); };
$('adds').append(...PRE.map(([n, d]) => { const b = btn(n, () => { if (tool?.btn === b) setTool(null); else { setTool(adder(b, d)); peek(); } }); return b; }));
$('p-new').onclick = () => { plan = blank('Plan ' + (plans.length + 1)); plans.push(plan); history.length = 0; sel = null; changed(); };
$('p-del').onclick = () => { const b = $('p-del'); if (b.textContent !== 'Really delete?') { b.textContent = 'Really delete?'; setTimeout(() => b.textContent = 'Delete', 3000); return; } b.textContent = 'Delete'; const id = plan.id; db?.doc('plans/' + id).delete().catch(() => { }); plans = plans.filter(p => p !== plan); plan = plans[0]; history.length = 0; sel = null; changed(); };
$('plan').onchange = e => { plan = plans.find(p => p.id === e.target.value); history.length = 0; sel = null; changed(); }; $('p-name').onchange = e => { plan.name = e.target.value.trim() || plan.name; listPlans(); store(); };
$('p-save').onclick = async () => { const data = JSON.stringify(plan, null, 1), filename = plan.name.replace(/[^\w -]/g, '').trim().replace(/ +/g, '-') + '.json', d = window.claude?.use ? await claude.use('downloads') : null; try { if (d) await d.save({ filename, data }); else if (window.claude?.use) { $('saved').textContent = 'Export is not available to people opening a shared link.'; } else { const a = el('a', { href: URL.createObjectURL(new Blob([data])), download: filename }); a.click(); } } catch { $('saved').textContent = 'The file was not saved.'; } };
$('p-load').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const p = clean(JSON.parse(await f.text())); p.id = uid(); plans.push(p); plan = p; history.length = 0; sel = null; changed(); } catch { $('saved').textContent = 'That file is not a camp plan.'; } };

/* ---------- games ---------- */
const GAMES = {
  ctf: { about: 'Two teams race for each other’s flag. Tagged players walk back to base. Move the bases, then play many games to see if the layout is fair.', f: [['players', 'Players', 10, 120, 2, 40], ['width', 'Field width (ft)', 80, 500, 10, 200], ['goal', 'Captures to win', 1, 7, 1, 3], ['minutes', 'Time limit (min)', 5, 45, 5, 20]], spots: [['red', 'Move red flag', [-35, 12]], ['blue', 'Move blue flag', [-30, -92]]] },
  tag: { about: 'A few players start as “it”. Everyone they tag joins them until nobody is left.', f: [['players', 'Players', 10, 200, 5, 60], ['its', 'Start as “it”', 1, 10, 1, 2], ['radius', 'Circle radius (ft)', 60, 400, 10, 170], ['minutes', 'Time limit (min)', 2, 30, 1, 10]], spots: [['center', 'Move the circle', [-32, -40]]] },
  gather: { about: 'Everyone leaves the cabins and walks to one place. Use it for meals, assemblies or storm shelter drills. People take up to 45 seconds to get going.', f: [['per', 'People per cabin', 2, 30, 1, 18]], spots: [['target', 'Move the meeting place', [15, -60]]] }
};
let game = { id: 'ctf', v: {}, run: null, E: null, on: false }; for (const [k, g] of Object.entries(GAMES)) { game.v[k] = Object.fromEntries(g.f.map(f => [f[0], f[5]])); for (const s of g.spots) game.v[k][s[0]] = s[2]; }
const opts = () => { const v = { ...game.v[game.id] }; if (v.width) v.width /= FT; if (v.radius) v.radius /= FT; v.sight = 24; if (game.id === 'gather') v.from = D.buildings.filter(b => b.use === 'cabin' && !plan.hidden.includes(b.id)).map(b => [b.x, b.y]); return v; };
const mkGame = seed => game.id === 'ctf' ? S.ctf(game.E, seed) : game.id === 'tag' ? S.tag(game.E, seed) : S.gather(game.E, seed);
const body = merge([new THREE.CylinderGeometry(.24, .2, .85, 8).translate(0, 1.05, 0), new THREE.CylinderGeometry(.17, .13, .65, 6).translate(0, .32, 0)]), head = new THREE.IcosahedronGeometry(.19, 1).translate(0, 1.66, 0); let folk = null; const TEAM = [0xd5341c, 0x1f63c4], RED = new THREE.Color(TEAM[0]), BLUE = new THREE.Color(TEAM[1]), GREY = new THREE.Color(0x8c8c86), GOLD = new THREE.Color(0xffc93a);
const lm = c => new THREE.LineBasicMaterial({ color: c, depthTest: false, transparent: true }), WHITE = lm(0xffffff);
function form() {
  const g = GAMES[game.id], v = game.v[game.id]; $('g-about').textContent = g.about; for (const b of $('games').children) b.setAttribute('aria-pressed', b.dataset.g === game.id);
  $('g-form').replaceChildren(...g.f.map(([k, n, a, b, st]) => { const o = el('output', { textContent: v[k] }), i = el('input', { type: 'range', min: a, max: b, step: st, value: v[k], id: 'g-' + k }); i.oninput = () => { v[k] = +i.value; o.textContent = i.value; resetGame(); }; return el('label', {}, n + ' ', o, i); }), el('div', { className: 'row' }, ...g.spots.map(([k, n]) => { const b = btn(n, () => { if (tool?.btn === b) return setTool(null); setTool({ btn: b, hint: 'Click the new spot inside the camp.', click: p => { if (S.cell(...p) < 0) return hint('That spot is outside the game area. Try closer to camp.'); v[k] = p; setTool(null); resetGame(); } }); }); return b; })));
  $('g-batch').hidden = game.id === 'gather'; $('g-batch').textContent = 'Play 40 games and compare';
}
function resetGame() { game.on = false; game.run = null; $('g-run').textContent = 'Start'; $('g-result').replaceChildren(); if ($('t-play').hidden) { crowd.clear(); folk = null; reshade(); return; } drawGame(); }
function drawGame() {
  if ($('t-play').hidden) return; crowd.clear(); const o = opts(); game.E = game.id === 'ctf' ? S.ctfSetup(o) : game.id === 'tag' ? S.tagSetup(o) : o; game.run ||= mkGame(1 + Math.floor(Math.random() * 1e6)); const E = game.E, acre = a => (a / 4046.86).toFixed(1) + ' acres';
  if (game.id === 'ctf') { crowd.add(loop(E.box, WHITE), loop(E.mid, WHITE, .4, false), pin(...E.red, TEAM[0], 4), pin(...E.blue, TEAM[1], 4)); game.note = E.linked ? [['Field size', acre(E.area)], ['Flag to flag', ft(E.L) + ' ft'], ['Blue flag height vs red', ft(S.height(...E.blue) - S.height(...E.red), 1) + ' ft']] : [['Problem', 'No open route between the flags']]; }
  if (game.id === 'tag') { crowd.add(loop(Array.from({ length: 48 }, (_, i) => [E.center[0] + Math.cos(i * .1309) * E.radius, E.center[1] + Math.sin(i * .1309) * E.radius]), WHITE)); game.note = [['Play area', acre(E.area)], ['Space per player', Math.round(E.area * FT * FT / E.players).toLocaleString('en-US') + ' sq ft']]; }
  if (game.id === 'gather') { crowd.add(pin(...E.target, 0xc8401c, 4)); game.note = [['People', String(game.run.players.length)]]; }
  const n = game.run.players.length; folk = [new THREE.InstancedMesh(body, new THREE.MeshLambertMaterial(), n), new THREE.InstancedMesh(head, new THREE.MeshLambertMaterial({ color: 0xc99470 }), n)]; for (const f of folk) { f.castShadow = true; f.frustumCulled = false; crowd.add(f); } people(); stats();
}
function people() {
  if (!folk || !game.run) return; const s = view.mode === 'walk' ? 1 : clamp(view.dist / 90, 1, 2.6), sc = new THREE.Vector3(s, s, s); game.run.players.forEach((p, i) => { quat.setFromAxisAngle(UP, Math.atan2(p.hx, -p.hy)); mtx.compose(V3(p.x, p.y, S.height(p.x, p.y)), quat, sc); folk[0].setMatrixAt(i, mtx); folk[1].setMatrixAt(i, mtx); folk[0].setColorAt(i, game.id === 'gather' ? (p.st === 3 ? GREY : i % 3 ? BLUE : GOLD) : p.st === 1 ? GREY : p.st === 2 ? GOLD : game.id === 'tag' ? (p.team ? RED : BLUE) : p.team ? BLUE : RED); }); for (const f of folk) f.instanceMatrix.needsUpdate = true; folk[0].instanceColor.needsUpdate = true; if (!touch) reshade(); paint();
}
const clock = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'), mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
function stats() {
  const g = game.run, r = [...game.note]; if (g.t) { r.unshift(['Clock', clock(g.t) + (g.over ? ', finished' : '')]); const d = ['Average distance per player', ft(mean(g.players.map(p => p.dist))) + ' ft']; if (game.id === 'ctf') r.splice(1, 0, ['Score, red to blue', g.score.join(' to ')], ['Tags made, red to blue', g.tags.join(' to ')], d); if (game.id === 'tag') r.splice(1, 0, ['Still free', String(g.players.length - g.its)], d); if (game.id === 'gather') { const t = g.times; r.splice(1, 0, ['Arrived', t.length + ' of ' + g.players.length], ['Half arrived by', t.length >= g.players.length / 2 ? clock(t[Math.floor(g.players.length / 2) - 1]) : 'Not yet'], ['Last arrival', g.over && t.length ? clock(t.at(-1)) : 'Not yet']); if (g.stuck) r.push(['No route found', g.stuck + ' people']); } } $('g-stats').replaceChildren(dl(r));
}
$('g-run').onclick = () => { if (game.run?.over) { game.run = null; drawGame(); } if (game.id === 'ctf' && !game.E.linked) return; game.on = !game.on; $('g-run').textContent = game.on ? 'Pause' : 'Resume'; paint(); }; $('g-reset').onclick = resetGame; for (const b of $('games').children) b.onclick = () => { game.id = b.dataset.g; setTool(null); form(); resetGame(); };
$('g-batch').onclick = async () => {
  const b = $('g-batch'), N = 40, out = [], id = game.id, E = game.E; if (id === 'ctf' && !E.linked) return; b.disabled = true; let t0 = performance.now(); for (let i = 1; i <= N; i++) { const g = id === 'ctf' ? S.ctf(E, i * 7919) : S.tag(E, i * 7919); while (!g.over) g.step(.25); out.push(g); if (performance.now() - t0 > 60) { b.textContent = `Played ${i} of ${N}`; await new Promise(r => setTimeout(r)); t0 = performance.now(); } } b.disabled = false; b.textContent = 'Play 40 games and compare'; if (game.E !== E) return;
  const T = mean(out.map(g => g.t)), dist = ['Average distance per player', ft(mean(out.map(g => mean(g.players.map(p => p.dist))))) + ' ft'];
  if (id === 'ctf') { const w = [0, 0, 0]; for (const g of out) w[g.score[0] > g.score[1] ? 0 : g.score[1] > g.score[0] ? 1 : 2]++; const gap = Math.abs(w[0] - w[1]), say = gap <= 12 ? 'Looks fair to both sides' : `${w[0] > w[1] ? 'Red' : 'Blue'} side has an advantage`; $('g-result').replaceChildren(el('h3', { textContent: say }), el('div', { className: 'bar' }, ...[['Red', w[0], '#c4301a'], ['Tied', w[2], '#77786f'], ['Blue', w[1], '#1f5db8']].filter(x => x[1]).map(([n, v, c]) => { const s = el('span', { textContent: v > 4 ? `${n} ${v}` : v }); s.style.cssText = `width:${v / N * 100}%;background:${c}`; return s; })), dl([['Average game length', clock(T)], ['Captures per game', mean(out.map(g => g.score[0] + g.score[1])).toFixed(1)], ['Tags per game', mean(out.map(g => g.tags[0] + g.tags[1])).toFixed(0)], dist])); }
  else $('g-result').replaceChildren(el('h3', { textContent: 'Average round ' + clock(T) }), dl([['Half are tagged by', clock(mean(out.map(g => g.half ?? g.t)))], ['Rounds with survivors', out.filter(g => g.its < E.players).length + ' of ' + N], dist]));
};

/* ---------- labels, panel, loop ---------- */
let tags = [];
function labels() { const mk = (t, x, y, z) => { const s = el('span', { textContent: t }); return { s, v: V3(x, y, z) }; }; tags = [...D.buildings.filter(b => houses.get(b.id).visible && !(['offsite', 'service'].includes(b.use) && !plan.names[b.id])).map(b => mk(nameOf(b), b.x, b.y, b.base + Math.max(...b.parts.map(p => p.ridge)) + 2)), mk('Pool', 10.7, -100.5, 602), mk('Climbing tower', ...D.tower, 612), mk('Cross', D.cross[0], D.cross[1], 614), mk('Octoball', D.pits[0][0], D.pits[0][1], 602.5), mk('Sand volleyball', D.net[0], D.net[1], 603.5), mk('Sport court', ...D.court, 601), mk('Playground', D.swings[0], D.swings[1], 604), mk('Webster Lake', -480, 480, 578), mk('10th Terrace', 60, 247, 600), ...plan.items.filter(i => i.L).map(i => mk(i.name, i.x, i.y, S.height(i.x, i.y) + (i.wall || 0) + 3))]; $('labels').replaceChildren(...tags.map(t => t.s)); }
const pv = new THREE.Vector3(); function setLabels() { const on = $('s-labels').checked; $('labels').hidden = !on; if (!on) return; const w = canvas.clientWidth, h = canvas.clientHeight, used = []; for (const t of tags.map(t => (t.d = cam.position.distanceTo(t.v), t)).sort((a, b) => a.d - b.d)) { pv.copy(t.v).project(cam); const x = (pv.x + 1) / 2 * w, y = (1 - pv.y) / 2 * h, W = t.w ||= t.s.offsetWidth, ok = pv.z < 1 && t.d < 950 && x > W / 2 && x < w - W / 2 && y > 26 && y < h && !(y < 100 && x - W / 2 < 470) && !used.some(u => Math.abs(u[0] - x) < (u[2] + W) / 2 + 2 && Math.abs(u[1] - y) < 25); t.s.style.visibility = ok ? '' : 'hidden'; if (ok) { used.push([x, y, W]); t.s.style.transform = `translate(${x - W / 2}px,${y - 24}px)`; } } }
function tab(t) { for (const b of document.querySelectorAll('#tabs [role=tab]')) b.setAttribute('aria-selected', b.dataset.t === t); for (const k of ['look', 'plan', 'play']) $('t-' + k).hidden = k !== t; setTool(null); if (t === 'play') { sel = null; outline(); form(); resetGame(); } else { game.on = false; crowd.clear(); folk = null; if (t === 'plan') inspect(); } paint(); }
for (const b of document.querySelectorAll('#tabs [role=tab]')) b.onclick = () => { if ($('panel').classList.contains('shut')) $('fold').click(); tab(b.dataset.t); };
$('fold').onclick = () => { const s = $('panel').classList.toggle('shut'); $('fold').textContent = s ? '+' : '–'; $('fold').ariaLabel = s ? 'Open panel' : 'Collapse panel'; $('fold').ariaExpanded = !s; size(); };
$('places').append(...[['Whole camp', -20, -10, 330, 2.62], ['Cedar Chapel', -70, 62, 62, 2.4], ['Climbing tower', -122, 90, 60, 2.2], ['Cabins', -58, -58, 105, 1.7], ['Pool and courts', 6, -78, 95, 4], ['Entrance', -45, 170, 120, .4], ['Lake shore', -180, 330, 260, 2.6]].map(([n, x, y, d, a]) => btn(n, () => goTo(x, y, d, a))));
for (const k of ['time', 'day']) $(k).oninput = light; $('lake').oninput = setLake; $('s-trees').onchange = $('s-leaves').onchange = showTrees; $('s-labels').onchange = paint; $('s-contour').onchange = e => { U.contour.value = +e.target.checked; paint(); }; $('s-slope').onchange = e => { U.slope.value = +e.target.checked; $('slopekey').hidden = !e.target.checked; paint(); };
function size() { const shut = $('panel').classList.contains('shut'), w = innerWidth - (narrow() || shut ? 0 : 330), h = Math.round(innerHeight * (narrow() && !shut ? .54 : 1)); canvas.style.width = w + 'px'; canvas.style.height = h + 'px'; R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 62 : 50; cam.updateProjectionMatrix(); paint(); } addEventListener('resize', size);
let acc = 0, tick = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000); last = now; move(dt);
  if (fly) { fly.t = Math.min(1, fly.t + dt / (matchMedia('(prefers-reduced-motion:reduce)').matches ? .001 : 1.1)); const k = fly.t * fly.t * (3 - 2 * fly.t); for (const p in fly.b) view[p] = fly.a[p] + (fly.b[p] - fly.a[p]) * k; if (fly.t >= 1) fly = null; paint(); }
  if (game.on && game.run) { acc += dt * +$('g-speed').value; let n = 0; while (acc > .1 && n++ < 40) { game.run.step(.1); acc -= .1; } if (acc > 1) acc = 0; people(); if (now - tick > 250 || game.run.over) { tick = now; stats(); } if (game.run.over) { game.on = false; $('g-run').textContent = 'Play again'; } }
  if (dirty) { dirty = false; place(); R.render(scene, cam); setLabels(); }
}
if (narrow()) { $('panel').classList.add('shut'); $('fold').textContent = '+'; $('fold').ariaLabel = 'Open panel'; $('fold').ariaExpanded = false; }
light(); setLake(); size(); rebuild(); listPlans(); inspect(); $('where').textContent = 'Lakeview Christian Camp, Stockton, Kansas'; requestAnimationFrame(frame);
{ const t0 = performance.now(), lift = () => { const i = [U.area.value.image, U.camp.value.image]; if ((i[0] && i[1]) || performance.now() - t0 > 12000) { $('splash').classList.add('gone'); setTimeout(() => $('splash').remove(), 700); } else setTimeout(lift, 120); }; setTimeout(lift, 500); }
document.fonts?.ready.then(() => { for (const t of tags) t.w = 0; paint(); });
if (window.claude?.use) claude.use('db').then(async d => { if (!d) return; try { const s = await d.collection('plans').get(); if (s.metadata?.fromCache) return; db = d; const got = s.docs.map(x => { try { return clean(JSON.parse(x.data().json)); } catch { return null; } }).filter(Boolean), untouched = plans.length === 1 && !plan.items.length && !plan.hidden.length && !plan.cut.length && !Object.keys(plan.names).length; if (got.length) { const ids = new Set(got.map(p => p.id)); plans = untouched ? got : got.concat(plans.filter(p => !ids.has(p.id))); plan = plans.find(p => p.id === plan.id) || plans[0]; history.length = 0; sel = null; rebuild(); listPlans(); inspect(); } else if (!untouched) store(); } catch { } });
window.CAMPVIEW = { view, paint, goTo, setMode, tab, plan: () => plan, scene, site, forest: () => forest, THREE, click, stats: () => game };
}
