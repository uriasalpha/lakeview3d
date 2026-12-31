/* Terrain lookups, movement grid, path fields and game simulations. No drawing here, so it can be tested on its own.
   World units are metres: x = east, y = north, z = elevation. */
(function (root) {
  const D = root.CAMP, bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const xs = D.xs, ys = D.ys, nx = xs.length, ny = ys.length;
  const dz = new Int16Array(bytes(D.z).buffer), base = new Float32Array(nx * ny);
  for (let j = 0, row = 0; j < ny; j++) {
    row += dz[j * nx]; let v = row; base[j * nx] = 560 + v / 50;
    for (let i = 1; i < nx; i++) { v += dz[j * nx + i]; base[j * nx + i] = 560 + v / 50; }
  }
  const Z = Float32Array.from(base);
  const tr = new Int16Array(bytes(D.trees).buffer), trees = [];
  for (let i = 0; i < tr.length; i += 5) trees.push({ x: tr[i] / 10, y: tr[i + 1] / 10, h: tr[i + 2] / 10, r: tr[i + 3] / 10, ever: !!tr[i + 4] });
  function find(a, v) {
    let lo = 0, hi = a.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= v) lo = m; else hi = m - 1; }
    return lo;
  }
  function height(x, y, A = Z) {
    x = Math.max(xs[0], Math.min(xs[nx - 1], x)); y = Math.max(ys[0], Math.min(ys[ny - 1], y));
    const i = find(xs, x), j = find(ys, y), f = (x - xs[i]) / (xs[i + 1] - xs[i]), g = (y - ys[j]) / (ys[j + 1] - ys[j]), k = j * nx + i;
    return (A[k] * (1 - f) + A[k + 1] * f) * (1 - g) + (A[k + nx] * (1 - f) + A[k + nx + 1] * f) * g;
  }
  const rot = a => { a *= Math.PI / 180; return [Math.cos(a), Math.sin(a)]; };
  // Footprint polygons of a building, in world coordinates
  function footprint(b, solidOnly) {
    const [c, s] = rot(b.ang), w = (a, t) => [b.x + a * c - t * s, b.y + a * s + t * c];
    return b.parts.filter(p => !solidOnly || (p.type !== 'deck' && p.type !== 'canopy')).map(p =>
      p.type === 'poly' ? p.pts.map(q => w(q[0], q[1])) : [w(p.a0, p.t0), w(p.a1, p.t0), w(p.a1, p.t1), w(p.a0, p.t1)]);
  }
  function inside(P, x, y) {
    let r = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++)
      if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) r = !r;
    return r;
  }
  // Level pads for planned items: Z is rebuilt from the scanned ground each time
  function pads(items) {
    Z.set(base);
    for (const it of items) if (it.level) {
      const [c, s] = rot(it.ang), hl = it.L / 2 + .6, hw = it.W / 2 + .6, B = 5, R = Math.hypot(hl, hw) + B;
      const i0 = find(xs, it.x - R), i1 = find(xs, it.x + R) + 1, j0 = find(ys, it.y - R), j1 = find(ys, it.y + R) + 1;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = xs[i] - it.x, dy = ys[j] - it.y, a = Math.abs(dx * c + dy * s) - hl, t = Math.abs(-dx * s + dy * c) - hw;
        const d = Math.hypot(Math.max(a, 0), Math.max(t, 0)); if (d >= B) continue;
        const k = d / B, f = 1 - k * k * (3 - 2 * k); Z[j * nx + i] = Z[j * nx + i] * (1 - f) + it.pad * f;
      }
    }
  }
  // Ground facts under a rectangle: range, average, slope, cut and fill against a pad elevation
  function survey(it, pad) {
    const [c, s] = rot(it.ang), n = Math.max(2, Math.ceil(it.L)), m = Math.max(2, Math.ceil(it.W)), h = [];
    let sum = 0, lo = 1e9, hi = -1e9, sa = 0, st = 0, saa = 0, stt = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = ((i + .5) / n - .5) * it.L, t = ((j + .5) / m - .5) * it.W, z = height(it.x + a * c - t * s, it.y + a * s + t * c, base);
      h.push(z); sum += z; lo = Math.min(lo, z); hi = Math.max(hi, z); sa += a * z; st += t * z; saa += a * a; stt += t * t;
    }
    const mean = sum / h.length, p = pad ?? mean, da = it.L * it.W / h.length; let cut = 0, fill = 0;
    for (const z of h) z > p ? cut += (z - p) * da : fill += (p - z) * da;
    return { mean, lo, hi, slope: Math.hypot(sa / saa, st / stt), cut, fill };
  }

  /* ---- movement grid, 2 m cells over the mapped camp ---- */
  const [X0, X1, Y0, Y1] = D.inner, C = 2, W = Math.round((X1 - X0) / C), H = Math.round((Y1 - Y0) / C), N = W * H;
  const G = { X0, Y0, C, W, H, N, block: new Uint8Array(N), slow: new Float32Array(N), z: new Float32Array(N), top: new Float32Array(N) };
  const cell = (x, y) => { const i = Math.floor((x - X0) / C), j = Math.floor((y - Y0) / C); return i < 0 || j < 0 || i >= W || j >= H ? -1 : j * W + i; };
  const cx = k => X0 + (k % W + .5) * C, cy = k => Y0 + (Math.floor(k / W) + .5) * C;
  function grid(buildings, items, treeList) {
    for (let k = 0; k < N; k++) { G.z[k] = G.top[k] = height(cx(k), cy(k)); G.block[k] = 0; G.slow[k] = 1; }
    const stamp = (P, h) => {
      const px = P.map(p => p[0]), py = P.map(p => p[1]);
      for (let x = Math.min(...px); x <= Math.max(...px) + C; x += 1) for (let y = Math.min(...py); y <= Math.max(...py) + C; y += 1) {
        const k = cell(x, y); if (k >= 0 && !G.block[k] && inside(P, cx(k), cy(k))) { G.block[k] = 1; G.top[k] = G.z[k] + h; }
      }
    };
    for (const b of buildings) for (const P of footprint(b, true)) stamp(P, Math.max(...b.parts.map(p => p.eave)));
    stamp(D.pool, 0);
    for (const it of items) if (it.kind === 'building') {
      if (it.roof === 'open') continue;
      stamp(footprint({ x: it.x, y: it.y, ang: it.ang, parts: [{ type: 'flat', a0: -it.L / 2, a1: it.L / 2, t0: -it.W / 2, t1: it.W / 2 }] })[0], it.wall);
    }
    for (const t of treeList) {
      if (t.x < X0 - 5 || t.x > X1 + 5 || t.y < Y0 - 5 || t.y > Y1 + 5) continue;
      const r = t.ever ? t.r * .9 : .7;
      for (let x = t.x - r; x <= t.x + r; x += 1) for (let y = t.y - r; y <= t.y + r; y += 1) {
        const k = cell(x, y); if (k < 0 || Math.hypot(cx(k) - t.x, cy(k) - t.y) > r + .6) continue;
        G.slow[k] = Math.min(G.slow[k], t.ever ? .4 : .75); if (t.ever) G.top[k] = Math.max(G.top[k], G.z[k] + t.h * .8);
      }
    }
  }
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const pace = s => Math.exp(-3.5 * Math.abs(s + .05)) / Math.exp(-.175); // Tobler hiking function: 1 on the flat
  // Seconds needed to reach the goal from every cell, at 1 m/s on flat ground
  function field(gx, gy, ok) {
    const T = new Float32Array(N).fill(Infinity), hp = [], hk = [];
    const push = (t, k) => { let i = hp.length; hp.push(t); hk.push(k); while (i) { const p = (i - 1) >> 1; if (hp[p] <= t) break; hp[i] = hp[p]; hk[i] = hk[p]; i = p; } hp[i] = t; hk[i] = k; };
    const pop = () => {
      const k = hk[0], t = hp.pop(), q = hk.pop(), n = hp.length; let i = 0;
      if (n) { for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hp[c + 1] < hp[c]) c++; if (hp[c] >= t) break; hp[i] = hp[c]; hk[i] = hk[c]; i = c; } hp[i] = t; hk[i] = q; }
      return k;
    };
    let g = cell(gx, gy); if (g < 0) return T; if (G.block[g]) g = free(gx, gy);
    T[g] = 0; push(0, g); const done = new Uint8Array(N);
    while (hp.length) {
      const k = pop(); if (done[k]) continue; done[k] = 1; const i = k % W, j = (k / W) | 0;
      for (const [a, b] of NB) {
        const p = i + a, q = j + b; if (p < 0 || q < 0 || p >= W || q >= H) continue; const n = q * W + p;
        if (done[n] || G.block[n] || (ok && !ok[n])) continue;
        if (a && b && (G.block[j * W + p] || G.block[q * W + i])) continue;
        const d = a && b ? C * Math.SQRT2 : C, t = T[k] + d / (pace((G.z[k] - G.z[n]) / d) * Math.min(G.slow[k], G.slow[n]));
        if (t < T[n]) { T[n] = t; push(t, n); }
      }
    }
    return T;
  }
  function free(x, y) { // nearest open cell
    let best = -1, bd = 1e9; for (let k = 0; k < N; k++) if (!G.block[k]) { const d = (cx(k) - x) ** 2 + (cy(k) - y) ** 2; if (d < bd) { bd = d; best = k; } } return best;
  }
  // Can someone with eyes at (x,y)+eye see a person standing at (u,v)?
  function sees(x, y, u, v, eye = 1.6, tgt = 1.2) {
    const d = Math.hypot(u - x, v - y), n = Math.ceil(d / 1.5), a = cell(x, y), b = cell(u, v); if (a < 0 || b < 0) return false;
    const z0 = G.z[a] + eye, z1 = G.z[b] + tgt;
    for (let i = 1; i < n; i++) { const f = i / n, k = cell(x + (u - x) * f, y + (v - y) * f); if (k !== a && k !== b && G.top[k] > z0 + (z1 - z0) * f) return false; }
    return true;
  }
  function viewshed(x, y, eye) { const V = new Uint8Array(N); let n = 0; for (let k = 0; k < N; k++) if (!G.block[k] && sees(x, y, cx(k), cy(k), eye)) { V[k] = 1; n++; } return { V, area: n * C * C }; }

  /* ---- games ---- */
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function downhill(T, x, y) { // direction of the quickest route to the goal
    const k = cell(x, y); if (k < 0) return [0, 0]; const i = k % W, j = (k / W) | 0; let b = T[k], u = 0, v = 0;
    for (const [a, c] of NB) {
      const p = i + a, q = j + c; if (p < 0 || q < 0 || p >= W || q >= H) continue; const t = T[q * W + p];
      if (a && c && (G.block[j * W + p] || G.block[q * W + i])) continue;
      if (t < b) { b = t; u = a; v = c; }
    }
    if (!u && !v) return [0, 0];
    const dx = X0 + (i + u + .5) * C - x, dy = Y0 + (j + v + .5) * C - y, d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d];
  }
  // Move a player; slope and brush slow them, walls stop them
  function step(p, dx, dy, speed, dt, ok) {
    const d = Math.hypot(dx, dy); if (d < 1e-6) return; dx /= d; dy /= d;
    p.hx = p.hx * .6 + dx * .4; p.hy = p.hy * .6 + dy * .4; const m = Math.hypot(p.hx, p.hy) || 1; dx = p.hx / m; dy = p.hy / m;
    const k = cell(p.x, p.y), k2 = cell(p.x + dx * 2, p.y + dy * 2), s = k2 < 0 || k < 0 || G.block[k2] ? 0 : (G.z[k2] - G.z[k]) / 2;
    const v = speed * p.fit * pace(Math.max(-.6, Math.min(.6, s))) * (k < 0 ? 1 : G.slow[k]) * dt;
    const can = (x, y) => { const q = cell(x, y); return q >= 0 && !G.block[q] && (!ok || ok[q]); };
    let x = p.x + dx * v, y = p.y + dy * v;
    if (!can(x, y)) { if (can(x, p.y)) y = p.y; else if (can(p.x, y)) x = p.x; else return; }
    p.dist += Math.hypot(x - p.x, y - p.y); p.x = x; p.y = y;
  }
  const spawn = (R, x, y, r, team, ok) => {
    for (let i = 0; i < 60; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * r, u = x + Math.cos(a) * d, v = y + Math.sin(a) * d, k = cell(u, v); if (k >= 0 && !G.block[k] && (!ok || ok[k])) return mk(R, u, v, team); }
    const k = free(x, y); return mk(R, cx(k), cy(k), team);
  };
  const mk = (R, x, y, team) => ({ x, y, team, st: 0, hx: 0, hy: 0, dist: 0, fit: .82 + R() * .36, lane: R() * 2 - 1, wait: R() * 25, ph: R() * 6.28 });

  // o: {red:[x,y], blue:[x,y], players, width, minutes, goal, sight}
  function ctfSetup(o) {
    const ax = o.blue[0] - o.red[0], ay = o.blue[1] - o.red[1], L = Math.hypot(ax, ay) || 1, u = [ax / L, ay / L], m = [(o.red[0] + o.blue[0]) / 2, (o.red[1] + o.blue[1]) / 2];
    const half = L / 2 + 14, ok = new Uint8Array(N), S = (x, y) => (x - m[0]) * u[0] + (y - m[1]) * u[1], V = (x, y) => -(x - m[0]) * u[1] + (y - m[1]) * u[0];
    let area = 0; for (let k = 0; k < N; k++) if (Math.abs(S(cx(k), cy(k))) <= half && Math.abs(V(cx(k), cy(k))) <= o.width / 2) { ok[k] = 1; if (!G.block[k]) area += C * C; }
    const F = [field(...o.red, ok), field(...o.blue, ok)], corner = (s, v) => [m[0] + u[0] * s - u[1] * v, m[1] + u[1] * s + u[0] * v];
    return { ...o, ok, S, V, F, area, L, linked: isFinite(F[0][free(...o.blue)]), box: [corner(-half, -o.width / 2), corner(half, -o.width / 2), corner(half, o.width / 2), corner(-half, o.width / 2)], mid: [corner(0, -o.width / 2), corner(0, o.width / 2)] };
  }
  function ctf(E, seed = 1) {
    const R = rng(seed), A = [], base = [E.red, E.blue], n = Math.floor(E.players / 2);
    for (let t = 0; t < 2; t++) for (let i = 0; i < n; i++) { const p = spawn(R, ...base[t], 9, t, E.ok); p.role = i < Math.ceil(n * .45) ? 1 : 0; A.push(p); }
    const g = { players: A, t: 0, score: [0, 0], tags: [0, 0], flag: [null, null], over: false };
    g.step = dt => {
      if (g.over) return; g.t += dt;
      for (const p of A) {
        const own = p.team, foe = 1 - own, sg = own ? -1 : 1, s = E.S(p.x, p.y) * sg, sp = 3.1; // s < 0: on own side
        if (p.wait > 0 && !p.role) { p.wait -= dt; continue; }
        if (p.st === 1) { step(p, ...downhill(E.F[own], p.x, p.y), 1.6, dt, E.ok); if (Math.hypot(p.x - base[own][0], p.y - base[own][1]) < 6) { p.st = 0; p.wait = 5 + R() * 25; } continue; }
        let dx, dy;
        if (p.role && !p.st) {
          let q = null, bd = E.sight; for (const e of A) if (e.team === foe && e.st !== 1 && E.S(e.x, e.y) * sg < 0) { const d = Math.hypot(e.x - p.x, e.y - p.y) * (e.st === 2 ? .5 : 1); if (d < bd && (d < 4 || sees(p.x, p.y, e.x, e.y))) { bd = d; q = e; } }
          if (q) { dx = q.x - p.x; dy = q.y - p.y; if (Math.hypot(dx, dy) < 1.9) { if (q.st === 2) g.flag[own] = null; q.st = 1; g.tags[own]++; } step(p, dx, dy, sp, dt, E.ok); }
          else { p.ph += dt * .25; const r = 9 + 6 * Math.abs(p.lane), tx = base[own][0] + Math.cos(p.ph) * r, ty = base[own][1] + Math.sin(p.ph) * r; step(p, tx - p.x, ty - p.y, 1.5, dt, E.ok); }
          continue;
        }
        [dx, dy] = downhill(E.F[p.st === 2 ? own : foe], p.x, p.y);
        if (s < 0 && !p.st) { const e = p.lane * E.width * .42 - E.V(p.x, p.y), k = Math.max(-1, Math.min(1, e / 12)), bx = E.blue[0] - E.red[0], by = E.blue[1] - E.red[1]; dx += -by / E.L * k; dy += bx / E.L * k; }
        if (s > 0) for (const e of A) if (e.team === foe && e.role) { const ex = p.x - e.x, ey = p.y - e.y, d = Math.hypot(ex, ey); if (d < 9 && d > .1) { const f = (1 - d / 9) * 1.4 / d; dx += ex * f; dy += ey * f; } }
        step(p, dx, dy, p.st === 2 ? sp * .95 : sp, dt, E.ok);
        if (p.st === 0 && !g.flag[foe] && Math.hypot(p.x - base[foe][0], p.y - base[foe][1]) < 2) { p.st = 2; g.flag[foe] = p; }
        else if (p.st === 2 && s < -1) { p.st = 0; g.flag[foe] = null; g.score[own]++; p.wait = 5; if (g.score[own] >= E.goal) g.over = true; }
      }
      if (g.t >= E.minutes * 60) g.over = true;
    };
    return g;
  }
  // o: {center:[x,y], radius, players, its, minutes}
  function tagSetup(o) { const ok = new Uint8Array(N); let area = 0; for (let k = 0; k < N; k++) if (Math.hypot(cx(k) - o.center[0], cy(k) - o.center[1]) <= o.radius) { ok[k] = 1; if (!G.block[k]) area += C * C; } return { ...o, ok, area }; }
  function tag(E, seed = 1) {
    const R = rng(seed), A = []; for (let i = 0; i < E.players; i++) A.push(spawn(R, ...E.center, i < E.its ? 3 : E.radius * .95, i < E.its ? 1 : 0, E.ok));
    const g = { players: A, t: 0, its: E.its, half: null, over: false };
    g.step = dt => {
      if (g.over) return; g.t += dt;
      for (const p of A) {
        let q = null, bd = p.team ? 60 : 18; if (p.lost > 0) p.lost -= dt;
        for (const e of A) if (e.team !== p.team) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd && (d < 5 || sees(p.x, p.y, e.x, e.y))) { bd = d; q = e; } }
        if (p.team) { if (g.t < 10) continue; if (q) { step(p, q.x - p.x, q.y - p.y, 3.2, dt, E.ok); if (Math.hypot(q.x - p.x, q.y - p.y) < 1.4) { q.team = 1; g.its++; if (g.half === null && g.its >= E.players / 2) g.half = g.t; if (g.its >= E.players) g.over = true; } } else wander(p, R, dt, E, 2); }
        else if (q) { let dx = p.x - q.x, dy = p.y - q.y; const d = Math.hypot(dx, dy) || 1, rx = E.center[0] - p.x, ry = E.center[1] - p.y, r = Math.hypot(rx, ry); dx /= d; dy /= d; if (r > E.radius * .75) { const f = 1.1 * (r / E.radius); dx += rx / r * f + -dy * .5 * Math.sign(p.lane); dy += ry / r * f + dx * .5 * Math.sign(p.lane); } step(p, dx, dy, 3.1, dt, E.ok); }
        else wander(p, R, dt, E, 1);
      }
      if (g.t >= E.minutes * 60) g.over = true;
    };
    return g;
  }
  function wander(p, R, dt, E, v) { p.ph += (R() - .5) * dt * 3; const x = E.center[0] - p.x, y = E.center[1] - p.y, r = Math.hypot(x, y); let dx = Math.cos(p.ph), dy = Math.sin(p.ph); if (r > E.radius * .8) { dx += x / r; dy += y / r; } const a = p.x, b = p.y; step(p, dx, dy, v, dt, E.ok); if (Math.hypot(p.x - a, p.y - b) < .1 * v * dt) p.ph += 1.5; }
  // o: {target:[x,y], from:[[x,y],...], per}
  function gather(o, seed = 1) {
    const R = rng(seed), T = field(...o.target), A = []; o.from.forEach((f, g) => { for (let i = 0; i < o.per; i++) { const p = spawn(R, f[0], f[1], 10, g % 2); p.wait = R() * 45; p.walk = .95 + R() * .55; A.push(p); } });
    const g = { players: A, t: 0, times: [], stuck: 0, over: false }; for (const p of A) if (!isFinite(T[cell(p.x, p.y)])) { p.st = 3; g.stuck++; }
    g.step = dt => {
      if (g.over) return; g.t += dt; let left = 0;
      for (const p of A) { if (p.st) continue; left++; if (p.wait > 0) { p.wait -= dt; continue; } step(p, ...downhill(T, p.x, p.y), p.walk / p.fit, dt); if (Math.hypot(p.x - o.target[0], p.y - o.target[1]) < 4 + Math.sqrt(A.length) * .45 || T[cell(p.x, p.y)] < 2.5) { p.st = 3; g.times.push(g.t); } }
      if (!left || g.t > 3600) g.over = true;
    };
    return g;
  }
  root.SIM = { xs, ys, nx, ny, base, Z, trees, height, footprint, inside, pads, survey, G, cell, cx, cy, grid, field, free, sees, viewshed, ctfSetup, ctf, tagSetup, tag, gather };
})(typeof window === 'undefined' ? globalThis : window);
