/* Skyward Courier — Canvas 2.5D renderer.
   Perspective projection + painter's algorithm: procedural terrain
   mesh, water, runway, obstacles, rings, clouds, trees, houses and
   a fully modelled player aircraft. No image assets anywhere. */
'use strict';

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mixColor(a, b, k) {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
function css(c, alpha) {
  return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (alpha === undefined ? 1 : alpha) + ')';
}
function shade(hex, k) {
  const c = hexRgb(hex);
  return css([clamp(c[0] * k, 0, 255), clamp(c[1] * k, 0, 255), clamp(c[2] * k, 0, 255)]);
}

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 1280; this.h = 720;
    this.particles = [];
    this.time = 0;
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.w = this.canvas.width; this.h = this.canvas.height;
    this.dpr = dpr;
  }
  /* view: {pos, F, R, U, fov} */
  setView(view) {
    this.view = view;
    this.focal = (this.h / 2) / Math.tan(view.fov / 2);
  }
  project(p, clampNear) {
    const v = this.view;
    const dx = p.x - v.pos.x, dy = p.y - v.pos.y, dz = p.z - v.pos.z;
    let depth = dx * v.F.x + dy * v.F.y + dz * v.F.z;
    if (depth < 1.2) {
      if (!clampNear) return null;
      depth = 1.2;
    }
    const rx = dx * v.R.x + dy * v.R.y + dz * v.R.z;
    const uy = dx * v.U.x + dy * v.U.y + dz * v.U.z;
    return {
      x: this.w / 2 + rx / depth * this.focal,
      y: this.h / 2 - uy / depth * this.focal,
      depth, scale: this.focal / depth,
    };
  }
  fogBlend(color, depth, map) {
    const k = clamp(depth / map.fogDist, 0, 1);
    if (k <= 0.01) return css(color);
    const fogC = hexRgb(map.sky[1]);
    return css(mixColor(color, fogC, Math.pow(k, 1.4) * 0.92));
  }

  drawSky(map, time) {
    const ctx = this.ctx, w = this.w, h = this.h;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, map.sky[0]);
    g.addColorStop(0.55, map.sky[1]);
    g.addColorStop(1, map.sky[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    /* sun / moon */
    const sunDir = {
      x: Math.sin(map.sunAz) * Math.cos(map.sunEl),
      y: Math.sin(map.sunEl),
      z: Math.cos(map.sunAz) * Math.cos(map.sunEl),
    };
    const sp = this.project({
      x: this.view.pos.x + sunDir.x * 8000,
      y: this.view.pos.y + sunDir.y * 8000,
      z: this.view.pos.z + sunDir.z * 8000,
    });
    if (sp) {
      const r = map.night ? h * 0.035 : h * 0.055;
      const glow = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r * 7);
      glow.addColorStop(0, map.night ? 'rgba(200,220,255,0.5)' : 'rgba(255,240,190,0.75)');
      glow.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sp.x - r * 7, sp.y - r * 7, r * 14, r * 14);
      ctx.fillStyle = map.sunColor;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2); ctx.fill();
      if (map.night) { /* crescent shadow */
        ctx.fillStyle = map.sky[0];
        ctx.beginPath(); ctx.arc(sp.x + r * 0.45, sp.y - r * 0.2, r * 0.85, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (map.night) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 160; i++) {
        const sx = hash2(i, 77, 5) * w, sy = hash2(i, 78, 5) * h * 0.62;
        const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
        ctx.globalAlpha = 0.35 + 0.6 * tw;
        ctx.fillRect(sx, sy, 1.8, 1.8);
      }
      ctx.globalAlpha = 1;
    }
  }

  terrainColor(map, hgt, slope, x, z) {
    const pal = map.palette;
    const t = (hgt - map.waterY) / Math.max(map.amp, 60);
    let c;
    if (hgt < map.waterY - 2.5) c = hexRgb(pal.deep);
    else if (hgt < map.waterY + 1.5) c = hexRgb(pal.shallow);
    else if (hgt < map.waterY + 7) c = hexRgb(pal.sand);
    else if (t < 0.34) c = mixColor(hexRgb(pal.grass), hexRgb(pal.forest), clamp(t / 0.34, 0, 1));
    else if (t < 0.62) c = mixColor(hexRgb(pal.forest), hexRgb(pal.rock), (t - 0.34) / 0.28);
    else c = mixColor(hexRgb(pal.rock), hexRgb(pal.snow), clamp((t - 0.62) / 0.3, 0, 1));
    if (slope > 0.85) c = mixColor(c, hexRgb(pal.rock), clamp((slope - 0.85) * 0.9, 0, 0.8));
    /* subtle checker variation to read speed over ground (not on water) */
    const chk = hgt < map.waterY + 1.5 ? 1.0
      : (Math.floor(x / 48) + Math.floor(z / 48)) % 2 === 0 ? 1.0 : 0.965;
    return [c[0] * chk, c[1] * chk, c[2] * chk];
  }

  drawTerrain(world, quality) {
    const ctx = this.ctx, map = world.map;
    const cam = this.view.pos;
    const altAbove = Math.max(cam.y - world.groundY(cam.x, cam.z), 30);
    const extent = clamp(altAbove * 9, 3000, 7600);
    const N = quality === 'high' ? 72 : quality === 'low' ? 42 : 56;
    const step = extent / N;
    const fx = Math.sin(this.view.heading), fz = Math.cos(this.view.heading);
    const cx = cam.x + fx * extent * 0.3, cz = cam.z + fz * extent * 0.3;
    const x0 = Math.floor((cx - extent / 2) / step) * step;
    const z0 = Math.floor((cz - extent / 2) / step) * step;
    /* vertex grid */
    const verts = new Array((N + 1) * (N + 1));
    for (let j = 0; j <= N; j++) {
      for (let i = 0; i <= N; i++) {
        const x = x0 + i * step, z = z0 + j * step;
        const y = world.height(x, z);
        verts[j * (N + 1) + i] = { x, y, z, p: this.project({ x, y, z }, true) };
      }
    }
    const quads = [];
    const sunDir = { x: Math.sin(map.sunAz), y: 0.85, z: Math.cos(map.sunAz) };
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = verts[j * (N + 1) + i], b = verts[j * (N + 1) + i + 1];
        const c = verts[(j + 1) * (N + 1) + i + 1], d = verts[(j + 1) * (N + 1) + i];
        const depth = (a.p.depth + b.p.depth + c.p.depth + d.p.depth) / 4;
        if (depth > map.fogDist * 1.45) continue;
        /* screen-space cull */
        const minX = Math.min(a.p.x, b.p.x, c.p.x, d.p.x), maxX = Math.max(a.p.x, b.p.x, c.p.x, d.p.x);
        const minY = Math.min(a.p.y, b.p.y, c.p.y, d.p.y), maxY = Math.max(a.p.y, b.p.y, c.p.y, d.p.y);
        if (maxX < -80 || minX > this.w + 80 || maxY < -80 || minY > this.h + 80) continue;
        const hgt = (a.y + b.y + c.y + d.y) / 4;
        const slope = Math.max(Math.abs(b.y - a.y), Math.abs(d.y - a.y)) / step;
        /* simple lambert from height gradient */
        const gx = (b.y - a.y) / step, gz = (d.y - a.y) / step;
        const inv = 1 / Math.hypot(gx, 1, gz);
        const lam = clamp((-gx * sunDir.x + sunDir.y - gz * sunDir.z) * inv, 0.25, 1.25);
        let col = this.terrainColor(map, hgt, slope, a.x, a.z);
        const nightDim = map.night ? 0.42 : 1;
        col = [col[0] * lam * nightDim, col[1] * lam * nightDim, col[2] * lam * nightDim];
        quads.push({ a, b, c, d, depth, col });
      }
    }
    quads.sort((p, q) => q.depth - p.depth);
    for (const qd of quads) {
      ctx.fillStyle = this.fogBlend(qd.col, qd.depth, map);
      ctx.beginPath();
      ctx.moveTo(qd.a.p.x, qd.a.p.y);
      ctx.lineTo(qd.b.p.x, qd.b.p.y);
      ctx.lineTo(qd.c.p.x, qd.c.p.y);
      ctx.lineTo(qd.d.p.x, qd.d.p.y);
      ctx.closePath(); ctx.fill();
    }
    /* water sheen: translucent plane tiles over submerged terrain */
    if (map.waterY > -30) this.drawWater(world, extent, x0, z0);
  }

  drawWater(world, extent, x0, z0) {
    const ctx = this.ctx, map = world.map;
    const N = 18, step = extent / N;
    const tiles = [];
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = x0 + i * step, z = z0 + j * step;
        if (world.height(x + step / 2, z + step / 2) > map.waterY + 0.6) continue;
        const corners = [
          { x, y: map.waterY, z }, { x: x + step, y: map.waterY, z },
          { x: x + step, y: map.waterY, z: z + step }, { x, y: map.waterY, z: z + step },
        ];
        const ps = corners.map(c => this.project(c, true));
        const depth = ps.reduce((s, p) => s + p.depth, 0) / 4;
        if (depth > map.fogDist * 1.3) continue;
        tiles.push({ ps, depth, i, j });
      }
    }
    tiles.sort((a, b) => b.depth - a.depth);
    const base = hexRgb(map.palette.shallow);
    for (const t of tiles) {
      const sparkle = 0.97 + 0.05 * Math.sin(this.time * 1.6 + (t.i * 3 + t.j * 7));
      const col = [base[0] * sparkle, base[1] * sparkle, base[2] * sparkle];
      ctx.fillStyle = this.fogBlend(col, t.depth, map).replace('rgba(', 'rgba(').replace(/,1\)$/, ',0.9)');
      ctx.beginPath();
      ctx.moveTo(t.ps[0].x, t.ps[0].y);
      for (let k = 1; k < 4; k++) ctx.lineTo(t.ps[k].x, t.ps[k].y);
      ctx.closePath(); ctx.fill();
    }
  }

  drawRunway(world, highlight) {
    const ctx = this.ctx, map = world.map, rw = world.runway;
    const sh = Math.sin(rw.heading), ch = Math.cos(rw.heading);
    const pt = (along, across, up) => ({
      x: rw.x + sh * along + ch * across,
      y: rw.y + (up || 0.25),
      z: rw.z + ch * along - sh * across,
    });
    const L = rw.length / 2, W = rw.width / 2;
    const quad = (a, b, c, d, fill) => {
      const ps = [a, b, c, d].map(p => this.project(p, true));
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(ps[0].x, ps[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(ps[i].x, ps[i].y);
      ctx.closePath(); ctx.fill();
    };
    /* apron + strip */
    quad(pt(-L - 26, -W - 14), pt(-L - 26, W + 14), pt(L + 26, W + 14), pt(L + 26, -W - 14), map.night ? '#232c38' : '#6b7683');
    quad(pt(-L, -W), pt(-L, W), pt(L, W), pt(L, -W), map.night ? '#2e3742' : '#454e59');
    /* centreline dashes + thresholds */
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    for (let a = -L + 24; a < L - 20; a += 46) {
      quad(pt(a, -0.9, 0.4), pt(a, 0.9, 0.4), pt(a + 24, 0.9, 0.4), pt(a + 24, -0.9, 0.4), 'rgba(255,255,255,0.92)');
    }
    for (const end of [-L + 6, L - 22]) {
      for (let sIdx = -3; sIdx <= 3; sIdx++) {
        if (sIdx === 0) continue;
        quad(pt(end, sIdx * 4 - 1.1, 0.4), pt(end, sIdx * 4 + 1.1, 0.4),
             pt(end + 16, sIdx * 4 + 1.1, 0.4), pt(end + 16, sIdx * 4 - 1.1, 0.4), 'rgba(255,255,255,0.9)');
      }
    }
    /* edge + approach lights (always, brighter at night / when target) */
    const lightR = map.night || highlight ? 3.2 : 2.0;
    for (let a = -L; a <= L; a += 38) {
      for (const side of [-W - 2.5, W + 2.5]) {
        const p = this.project(pt(a, side, 1.1));
        if (!p) continue;
        const blink = highlight && (Math.floor(this.time * 2.4 + a / 38) % 2 === 0);
        ctx.fillStyle = blink ? '#ffe066' : (map.night ? '#ffd166' : '#fff3b0');
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, lightR * p.scale * 0.16), 0, Math.PI * 2); ctx.fill();
      }
    }
    if (highlight) { /* landing beacon pillar */
      const p1 = this.project(pt(0, 0, 0)), p2 = this.project(pt(0, 0, 260));
      if (p1 && p2) {
        const g = ctx.createLinearGradient(p1.x, p1.y, p2.x, p2.y);
        g.addColorStop(0, 'rgba(255,209,102,0.4)');
        g.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.strokeStyle = g; ctx.lineWidth = Math.max(3, p1.scale * 2.2);
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      }
    }
  }

  /* collect drawable props with depth for painter sorting */
  collectProps(world, time) {
    const props = [];
    const cam = this.view.pos;
    for (const ob of world.obstacles) {
      const pos = world.obstaclePos(ob, time);
      const d = Math.hypot(pos.x - cam.x, pos.y - cam.y, pos.z - cam.z);
      if (d < 4200) props.push({ kind: ob.type, ob, pos, depth: d });
    }
    /* trees + houses: deterministic scatter in cells around camera */
    const cell = 90, R = 1500;
    const ci = Math.floor(cam.x / cell), cj = Math.floor(cam.z / cell);
    const span = Math.ceil(R / cell);
    for (let j = -span; j <= span; j++) {
      for (let i = -span; i <= span; i++) {
        const gx = ci + i, gz = cj + j;
        const h1 = hash2(gx, gz, world.seed + 41);
        if (h1 > 0.34) continue;
        const x = gx * cell + hash2(gx, gz, 1) * cell;
        const z = gz * cell + hash2(gx, gz, 2) * cell;
        const d = Math.hypot(x - cam.x, z - cam.z);
        if (d > R || d < 26) continue;
        const y = world.height(x, z);
        if (y < world.map.waterY + 3 || y > world.map.waterY + world.map.amp * 0.55) continue;
        if (Math.hypot(x - world.runway.x, z - world.runway.z) < 330) continue;
        const slope = Math.abs(world.height(x + 8, z) - y);
        if (slope > 5) continue;
        const isHouse = world.map.id === 'harbor' ? h1 < 0.2 : h1 < 0.045;
        props.push({ kind: isHouse ? 'house' : 'tree', pos: { x, y, z }, depth: d, seed: h1 * 100 });
      }
    }
    props.sort((a, b) => b.depth - a.depth);
    return props;
  }

  drawProp(world, prop, time) {
    const ctx = this.ctx, map = world.map;
    const p = this.project(prop.pos);
    if (!p) return;
    const s = p.scale;
    if (prop.kind === 'tree') {
      const th = (9 + (prop.seed % 7)) * s;
      if (th < 2) return;
      ctx.fillStyle = '#5d4037';
      ctx.fillRect(p.x - th * 0.045, p.y - th * 0.28, th * 0.09, th * 0.28);
      ctx.fillStyle = shade(map.palette.forest, map.night ? 0.55 : 0.95);
      for (let k = 0; k < 3; k++) {
        const wdt = th * (0.62 - k * 0.16), yBase = p.y - th * (0.22 + k * 0.26);
        ctx.beginPath();
        ctx.moveTo(p.x - wdt / 2, yBase);
        ctx.lineTo(p.x + wdt / 2, yBase);
        ctx.lineTo(p.x, yBase - th * 0.42);
        ctx.closePath(); ctx.fill();
      }
    } else if (prop.kind === 'house') {
      const wdt = 15 * s, hgt = 10 * s;
      if (wdt < 3) return;
      ctx.fillStyle = map.night ? '#3a4356' : '#e8dcc8';
      ctx.fillRect(p.x - wdt / 2, p.y - hgt, wdt, hgt);
      ctx.fillStyle = map.night ? '#232b3a' : '#b0552f';
      ctx.beginPath();
      ctx.moveTo(p.x - wdt * 0.58, p.y - hgt);
      ctx.lineTo(p.x + wdt * 0.58, p.y - hgt);
      ctx.lineTo(p.x, p.y - hgt * 1.55);
      ctx.closePath(); ctx.fill();
      if (map.night) {
        ctx.fillStyle = '#ffd166';
        for (let wy = 0; wy < 2; wy++) for (let wx = 0; wx < 3; wx++) {
          if (hash2(wx, wy, prop.seed | 0) > 0.45) {
            ctx.fillRect(p.x - wdt * 0.36 + wx * wdt * 0.28, p.y - hgt * 0.78 + wy * hgt * 0.36, wdt * 0.15, hgt * 0.2);
          }
        }
      }
    } else if (prop.kind === 'tower') {
      const ob = prop.ob;
      const base = this.project({ x: ob.x, y: ob.baseY, z: ob.z });
      const top = this.project({ x: ob.x, y: ob.baseY + ob.h, z: ob.z });
      if (!base || !top) return;
      const wdt = Math.max(2, 7 * s);
      ctx.fillStyle = map.night ? '#46536b' : '#cfd8e3';
      ctx.beginPath();
      ctx.moveTo(base.x - wdt, base.y); ctx.lineTo(base.x + wdt, base.y);
      ctx.lineTo(top.x + wdt * 0.45, top.y); ctx.lineTo(top.x - wdt * 0.45, top.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e84118';
      ctx.fillRect(top.x - wdt * 0.5, top.y - wdt * 0.5, wdt, wdt * 0.5);
      if (Math.sin(time * 3 + ob.seed) > 0.2) {
        ctx.fillStyle = '#ff4757';
        ctx.beginPath(); ctx.arc(top.x, top.y - wdt * 0.8, Math.max(1.6, wdt * 0.32), 0, Math.PI * 2); ctx.fill();
      }
    } else if (prop.kind === 'windmill') {
      const ob = prop.ob;
      const base = this.project({ x: ob.x, y: ob.baseY, z: ob.z });
      const hub = this.project({ x: ob.x, y: ob.baseY + ob.h, z: ob.z });
      if (!base || !hub) return;
      ctx.strokeStyle = map.night ? '#8a97ad' : '#eef2f5';
      ctx.lineWidth = Math.max(1.5, 1.1 * s);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(hub.x, hub.y); ctx.stroke();
      const blade = 17 * s, ang = time * 1.4 + ob.seed;
      ctx.lineWidth = Math.max(1.2, 0.8 * s);
      for (let k = 0; k < 3; k++) {
        const a = ang + k * Math.PI * 2 / 3;
        ctx.beginPath();
        ctx.moveTo(hub.x, hub.y);
        ctx.lineTo(hub.x + Math.cos(a) * blade, hub.y + Math.sin(a) * blade);
        ctx.stroke();
      }
      ctx.fillStyle = '#f39c12';
      ctx.beginPath(); ctx.arc(hub.x, hub.y, Math.max(1.5, 1.2 * s), 0, Math.PI * 2); ctx.fill();
    } else if (prop.kind === 'balloon') {
      const r = 13 * s;
      if (r < 2) return;
      const stripes = ['#e74c3c', '#f7dc6f', '#2e86de', '#f7dc6f'];
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = stripes[k];
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r * (1 - Math.abs(k - 1.5) * 0.22), r * 1.12, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(60,40,20,0.8)'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.4, p.y + r * 0.95); ctx.lineTo(p.x - r * 0.22, p.y + r * 1.5);
      ctx.moveTo(p.x + r * 0.4, p.y + r * 0.95); ctx.lineTo(p.x + r * 0.22, p.y + r * 1.5);
      ctx.stroke();
      ctx.fillStyle = '#8d6e63';
      ctx.fillRect(p.x - r * 0.26, p.y + r * 1.5, r * 0.52, r * 0.42);
    } else if (prop.kind === 'birds') {
      const flap = Math.sin(time * 9 + prop.ob.seed) * 0.5;
      ctx.strokeStyle = map.night ? 'rgba(200,215,235,0.8)' : 'rgba(40,55,75,0.85)';
      ctx.lineWidth = Math.max(1, 0.35 * s);
      for (let k = 0; k < 7; k++) {
        const ox = (k - 3) * 7 * s, oy = Math.abs(k - 3) * 3.2 * s;
        const wdt = 3.4 * s;
        ctx.beginPath();
        ctx.moveTo(p.x + ox - wdt, p.y + oy - flap * wdt * 0.5);
        ctx.lineTo(p.x + ox, p.y + oy);
        ctx.lineTo(p.x + ox + wdt, p.y + oy - flap * wdt * 0.5);
        ctx.stroke();
      }
    }
  }

  drawRings(rings, nextIdx, time) {
    const ctx = this.ctx;
    const order = rings.map((r, i) => ({ r, i })).sort((a, b) => {
      const da = Math.hypot(a.r.x - this.view.pos.x, a.r.z - this.view.pos.z);
      const db = Math.hypot(b.r.x - this.view.pos.x, b.r.z - this.view.pos.z);
      return db - da;
    });
    for (const { r, i } of order) {
      const isNext = i === nextIdx, passed = i < nextIdx;
      const sh = Math.sin(r.heading), ch = Math.cos(r.heading);
      const right = { x: ch, y: 0, z: -sh };
      const segs = 30;
      const pts = [];
      let ok = true;
      for (let k = 0; k <= segs; k++) {
        const a = k / segs * Math.PI * 2;
        const px = r.x + right.x * Math.cos(a) * r.radius;
        const py = r.y + Math.sin(a) * r.radius;
        const pz = r.z + right.z * Math.cos(a) * r.radius;
        const p = this.project({ x: px, y: py, z: pz });
        if (!p) { ok = false; break; }
        pts.push(p);
      }
      if (!ok) continue;
      const centre = this.project(r);
      const depth = centre ? centre.depth : 999;
      const pulse = isNext ? 1 + Math.sin(time * 4) * 0.14 : 1;
      ctx.beginPath();
      pts.forEach((p, k) => k === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      if (isNext) {
        ctx.strokeStyle = 'rgba(255,183,3,0.35)';
        ctx.lineWidth = Math.max(6, 2600 / depth) * pulse;
        ctx.stroke();
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = Math.max(2.6, 1100 / depth) * pulse;
        ctx.stroke();
        /* rotating sparkle markers */
        ctx.fillStyle = '#fff3b0';
        for (let k = 0; k < 8; k++) {
          const p = pts[Math.floor((k / 8 + (time * 0.12) % 1) * segs) % segs];
          ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, 320 / depth), 0, Math.PI * 2); ctx.fill();
        }
        /* light pillar */
        const top = this.project({ x: r.x, y: r.y + 320, z: r.z });
        if (centre && top) {
          const g = ctx.createLinearGradient(centre.x, centre.y, top.x, top.y);
          g.addColorStop(0, 'rgba(255,209,102,0.34)');
          g.addColorStop(1, 'rgba(255,209,102,0)');
          ctx.strokeStyle = g; ctx.lineWidth = Math.max(2, 700 / depth);
          ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        }
      } else if (passed) {
        ctx.strokeStyle = 'rgba(88,214,141,0.4)';
        ctx.lineWidth = Math.max(1.6, 700 / depth);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(76,201,240,0.75)';
        ctx.lineWidth = Math.max(1.8, 800 / depth);
        ctx.stroke();
      }
    }
  }

  drawStars(stars, time) {
    const ctx = this.ctx;
    for (const st of stars) {
      if (st.taken) continue;
      const p = this.project({ x: st.x, y: st.y + Math.sin(time * 1.8 + st.seed) * 4, z: st.z });
      if (!p || p.depth > 2600) continue;
      const r = clamp(900 / p.depth, 3, 30);
      const rot = time * 1.6 + st.seed;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(rot);
      ctx.fillStyle = 'rgba(255,209,102,0.3)';
      ctx.beginPath(); ctx.arc(0, 0, r * 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = k * Math.PI / 5 - Math.PI / 2;
        const rr = k % 2 === 0 ? r : r * 0.45;
        const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
        k === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  drawClouds(world, quality) {
    const ctx = this.ctx, map = world.map;
    const cam = this.view.pos;
    const list = [];
    for (const c of world.clouds) {
      const drift = (this.time * (2 + map.wind)) % 6800;
      let x = c.x + drift * Math.sin(map.windDir);
      let z = c.z + drift * Math.cos(map.windDir);
      x = ((x + 3400) % 6800 + 6800) % 6800 - 3400;
      z = ((z + 3400) % 6800 + 6800) % 6800 - 3400;
      const d = Math.hypot(x - cam.x, c.y - cam.y, z - cam.z);
      if (d < 5600 && d > 60) list.push({ c, x, z, d });
    }
    list.sort((a, b) => b.d - a.d);
    const dark = map.weather === 'rain' ? 0.45 : map.night ? 0.3 : 1;
    for (const { c, x, z, d } of list) {
      const p = this.project({ x, y: c.y, z });
      if (!p) continue;
      const baseR = Math.min(c.r * p.scale, this.h * 0.3);
      if (baseR < 4) continue;
      const alpha = clamp(1.15 - d / 4200, 0.08, 0.52);
      for (let k = 0; k < c.puffs; k++) {
        const ox = (hash2(k, c.seed | 0, 3) - 0.5) * baseR * 1.5;
        const oy = (hash2(k, c.seed | 0, 4) - 0.5) * baseR * 0.34;
        const rr = baseR * (0.34 + hash2(k, c.seed | 0, 5) * 0.3);
        const g = ctx.createRadialGradient(p.x + ox, p.y + oy - rr * 0.3, 0, p.x + ox, p.y + oy, rr);
        const top = Math.round(255 * dark), bot = Math.round(196 * dark);
        g.addColorStop(0, 'rgba(' + top + ',' + top + ',' + Math.min(255, top + 4) + ',' + alpha + ')');
        g.addColorStop(0.75, 'rgba(' + bot + ',' + (bot + 8) + ',' + (bot + 22) + ',' + alpha * 0.75 + ')');
        g.addColorStop(1, 'rgba(200,215,230,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(p.x + ox, p.y + oy, rr * 1.35, rr * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /* ---- aircraft model from projected vertices ---- */
  drawPlane(s, opts) {
    opts = opts || {};
    const ctx = this.ctx;
    const p = s.plane, b = basis(s);
    const ghost = opts.ghost;
    const alpha = ghost ? 0.38 : 1;
    const L = p.id === 'cargo' ? 11.5 : p.glider ? 8.6 : 8.2;   /* length m */
    const span = p.glider ? 17 : p.id === 'cargo' ? 15 : p.id === 'jet' ? 9.5 : 11;
    const at = (fwd, right, up) => ({
      x: s.x + b.F.x * fwd + b.R.x * right + b.U.x * up,
      y: s.y + b.F.y * fwd + b.R.y * right + b.U.y * up,
      z: s.z + b.F.z * fwd + b.R.z * right + b.U.z * up,
    });
    const faces = [];
    const face = (pts, fill) => {
      const ps = pts.map(q => this.project(q));
      if (ps.some(q => !q)) return;
      const depth = ps.reduce((sum, q) => sum + q.depth, 0) / ps.length;
      faces.push({ ps, fill, depth });
    };
    const body = ghost ? '#9fd8ff' : p.colors.body;
    const wingC = ghost ? '#7cc4f5' : p.colors.wing;
    const accent = ghost ? '#cfeeff' : p.colors.accent;
    const nose = at(L * 0.5, 0, 0), tailTop = at(-L * 0.5, 0, 0.55), tailBot = at(-L * 0.5, 0, -0.25);
    const midL = at(L * 0.08, -0.74, 0), midR = at(L * 0.08, 0.74, 0);
    const midTop = at(L * 0.1, 0, 0.7), midBot = at(L * 0.05, 0, -0.6);
    /* fuselage */
    face([nose, midR, midTop], shade(body, 1.02));
    face([nose, midTop, midL], shade(body, 0.94));
    face([nose, midBot, midR], shade(body, 0.78));
    face([nose, midL, midBot], shade(body, 0.86));
    face([midR, tailTop, midTop], shade(body, 0.96));
    face([midL, midTop, tailTop], shade(body, 0.9));
    face([midR, midBot, tailBot], shade(body, 0.72));
    face([midL, tailBot, midBot], shade(body, 0.8));
    face([midR, tailBot, tailTop], shade(body, 0.92));
    face([midL, tailTop, tailBot], shade(body, 0.86));
    /* canopy */
    face([at(L * 0.3, 0, 0.42), at(L * 0.02, 0.4, 0.5), at(-L * 0.14, 0, 0.78), at(L * 0.02, -0.4, 0.5)],
      ghost ? 'rgba(180,225,255,0.8)' : shade(p.colors.canopy, 1.25));
    /* main wing (slight dihedral + taper) */
    const wy = p.biplane ? 0.85 : 0.28;
    const wRoot = 1.5, wTip = 0.95;
    face([at(0.85, -0.4, wy), at(0.85, -span / 2, wy + 0.55), at(0.85 - wTip, -span / 2, wy + 0.55), at(0.85 - wRoot, -0.4, wy)], shade(wingC, 0.92));
    face([at(0.85, 0.4, wy), at(0.85 - wRoot, 0.4, wy), at(0.85 - wTip, span / 2, wy + 0.55), at(0.85, span / 2, wy + 0.55)], shade(wingC, 1.0));
    /* wingtip accents */
    face([at(0.85, -span / 2, wy + 0.55), at(0.85, -span / 2 + 1.3, wy + 0.47), at(0.85 - wTip, -span / 2 + 1.3, wy + 0.47), at(0.85 - wTip, -span / 2, wy + 0.55)], accent);
    face([at(0.85, span / 2 - 1.3, wy + 0.47), at(0.85, span / 2, wy + 0.55), at(0.85 - wTip, span / 2, wy + 0.55), at(0.85 - wTip, span / 2 - 1.3, wy + 0.47)], accent);
    if (p.biplane) {
      const ly = -0.42;
      face([at(0.8, -0.4, ly), at(0.8, -span / 2 * 0.92, ly + 0.3), at(-0.5, -span / 2 * 0.92, ly + 0.3), at(-0.65, -0.4, ly)], shade(wingC, 0.85));
      face([at(0.8, 0.4, ly), at(-0.65, 0.4, ly), at(-0.5, span / 2 * 0.92, ly + 0.3), at(0.8, span / 2 * 0.92, ly + 0.3)], shade(wingC, 0.92));
    }
    /* tailplane + fin */
    face([at(-L * 0.42, -0.2, 0.5), at(-L * 0.44, -2.1, 0.62), at(-L * 0.54, -2.1, 0.62), at(-L * 0.54, -0.2, 0.5)], shade(wingC, 0.9));
    face([at(-L * 0.42, 0.2, 0.5), at(-L * 0.54, 0.2, 0.5), at(-L * 0.54, 2.1, 0.62), at(-L * 0.44, 2.1, 0.62)], shade(wingC, 0.97));
    face([at(-L * 0.36, 0, 0.55), at(-L * 0.52, 0, 0.55), at(-L * 0.55, 0, 1.85), at(-L * 0.44, 0, 1.7)], accent);
    /* gear / floats */
    if (p.gear === 'float') {
      for (const side of [-0.95, 0.95]) {
        face([at(2.2, side, -1.15), at(2.2, side + 0.3, -1.15), at(-1.6, side + 0.3, -1.15), at(-1.6, side, -1.15)], shade(accent, 0.9));
        face([at(2.2, side, -1.15), at(-1.6, side, -1.15), at(-1.6, side, -0.8), at(2.2, side, -0.8)], shade(body, 0.8));
      }
    } else if (s.gearDown || p.gear === 'fixed') {
      for (const side of [-0.85, 0.85]) {
        face([at(0.7, side - 0.16, -1.25), at(0.7, side + 0.16, -1.25), at(0.05, side + 0.16, -1.25), at(0.05, side - 0.16, -1.25)], '#22262b');
        face([at(0.55, side, -0.45), at(0.4, side, -1.15), at(0.25, side, -1.15), at(0.3, side, -0.45)], '#9aa5b1');
      }
      face([at(-L * 0.46, -0.12, -0.5), at(-L * 0.46, 0.12, -0.5), at(-L * 0.56, 0.12, -0.5), at(-L * 0.56, -0.12, -0.5)], '#22262b');
    }
    faces.sort((a, b2) => b2.depth - a.depth);
    ctx.save();
    ctx.globalAlpha = alpha;
    for (const f of faces) {
      ctx.fillStyle = f.fill;
      ctx.beginPath();
      ctx.moveTo(f.ps[0].x, f.ps[0].y);
      for (let i = 1; i < f.ps.length; i++) ctx.lineTo(f.ps[i].x, f.ps[i].y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(20,35,55,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    /* prop disc / jet intake glow */
    const noseP = this.project(nose);
    if (noseP && p.prop) {
      const r = 1.25 * noseP.scale;
      const spin = this.time * (6 + s.throttle * 46);
      ctx.strokeStyle = 'rgba(240,245,250,0.4)';
      ctx.lineWidth = Math.max(1.4, r * 0.16);
      ctx.beginPath(); ctx.ellipse(noseP.x, noseP.y, r * 0.96, r, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(60,60,70,0.75)';
      ctx.lineWidth = Math.max(1.6, r * 0.11);
      for (let k = 0; k < 2; k++) {
        const a = spin + k * Math.PI;
        ctx.beginPath();
        ctx.moveTo(noseP.x - Math.cos(a) * r, noseP.y - Math.sin(a) * r);
        ctx.lineTo(noseP.x + Math.cos(a) * r, noseP.y + Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(noseP.x, noseP.y, Math.max(2, r * 0.16), 0, Math.PI * 2); ctx.fill();
    }
    /* nav lights: red left, green right, white tail strobe */
    const blink = Math.sin(this.time * 5.2) > 0.55;
    const lights = [
      { p: at(0.6, -span / 2, wy + 0.55), c: '#ff3838' },
      { p: at(0.6, span / 2, wy + 0.55), c: '#2ed573' },
      { p: at(-L * 0.55, 0, 1.8), c: blink ? '#ffffff' : '#ffb703' },
    ];
    for (const li of lights) {
      const pp = this.project(li.p);
      if (!pp) continue;
      ctx.fillStyle = li.c;
      ctx.beginPath(); ctx.arc(pp.x, pp.y, Math.max(1.8, 0.09 * pp.scale), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  /* cockpit foreground: nose + panel silhouette */
  drawCockpit(s) {
    const ctx = this.ctx, w = this.w, h = this.h;
    ctx.fillStyle = shade(s.plane.colors.body, 0.82);
    ctx.beginPath();
    ctx.moveTo(w * 0.34, h);
    ctx.quadraticCurveTo(w * 0.44, h * 0.8, w * 0.5, h * 0.79);
    ctx.quadraticCurveTo(w * 0.56, h * 0.8, w * 0.66, h);
    ctx.closePath(); ctx.fill();
    if (s.plane.prop) {
      const r = h * 0.16, spin = this.time * (6 + s.throttle * 46);
      ctx.strokeStyle = 'rgba(240,245,250,0.35)';
      ctx.lineWidth = h * 0.02;
      ctx.beginPath(); ctx.arc(w / 2, h * 0.72, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(50,50,60,0.7)';
      ctx.lineWidth = h * 0.012;
      ctx.beginPath();
      ctx.moveTo(w / 2 - Math.cos(spin) * r, h * 0.72 - Math.sin(spin) * r);
      ctx.lineTo(w / 2 + Math.cos(spin) * r, h * 0.72 + Math.sin(spin) * r);
      ctx.stroke();
    }
    /* panel */
    ctx.fillStyle = 'rgba(16,24,36,0.96)';
    ctx.beginPath();
    ctx.moveTo(0, h); ctx.lineTo(0, h * 0.9);
    ctx.quadraticCurveTo(w / 2, h * 0.82, w, h * 0.9);
    ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(140,190,240,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.9);
    ctx.quadraticCurveTo(w / 2, h * 0.82, w, h * 0.9);
    ctx.stroke();
    /* canopy frame */
    ctx.strokeStyle = 'rgba(16,24,36,0.85)';
    ctx.lineWidth = Math.max(6, h * 0.014);
    ctx.beginPath();
    ctx.moveTo(w * 0.06, h * 0.92);
    ctx.quadraticCurveTo(w * 0.1, h * 0.18, w * 0.42, h * 0.04);
    ctx.moveTo(w * 0.94, h * 0.92);
    ctx.quadraticCurveTo(w * 0.9, h * 0.18, w * 0.58, h * 0.04);
    ctx.stroke();
  }

  /* particles: speed streaks, rain, smoke, ring burst */
  spawnParticles(kind, s, count) {
    for (let i = 0; i < count; i++) {
      if (kind === 'burst') {
        this.particles.push({
          kind, x: s.x, y: s.y, z: s.z,
          vx: (Math.random() - 0.5) * 26, vy: (Math.random() - 0.5) * 26, vz: (Math.random() - 0.5) * 26,
          life: 0.9, maxLife: 0.9,
        });
      } else if (kind === 'smoke') {
        this.particles.push({
          kind, x: s.x, y: s.y, z: s.z,
          vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 2, vz: (Math.random() - 0.5) * 3,
          life: 1.6, maxLife: 1.6,
        });
      }
    }
    if (this.particles.length > 500) this.particles.splice(0, this.particles.length - 500);
  }
  drawParticles(dt) {
    const ctx = this.ctx;
    this.particles = this.particles.filter(pt => (pt.life -= dt) > 0);
    for (const pt of this.particles) {
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      const p = this.project(pt);
      if (!p) continue;
      const k = pt.life / pt.maxLife;
      if (pt.kind === 'burst') {
        ctx.fillStyle = 'rgba(255,209,102,' + (k * 0.9) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.5, 0.22 * p.scale * k), 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(70,74,80,' + (k * 0.4) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, (1.7 - k) * 0.9 * p.scale), 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  drawWeatherFx(map, s, quality) {
    const ctx = this.ctx, w = this.w, h = this.h;
    if (map.weather === 'rain') {
      ctx.strokeStyle = 'rgba(190,215,240,0.5)';
      ctx.lineWidth = 1.4;
      const n = quality === 'low' ? 70 : 150;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const x = (hash2(i, 9, 3) * w + this.time * 320) % w;
        const y = (hash2(i, 10, 3) * h + this.time * 980) % h;
        ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 26);
      }
      ctx.stroke();
    } else if (map.weather === 'snow') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      const n = quality === 'low' ? 60 : 130;
      for (let i = 0; i < n; i++) {
        const x = (hash2(i, 11, 3) * w + Math.sin(this.time + i) * 26 + this.time * 40) % w;
        const y = (hash2(i, 12, 3) * h + this.time * 130) % h;
        ctx.beginPath(); ctx.arc(x, y, 1.8 + hash2(i, 13, 3) * 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    /* speed streaks at high airspeed */
    if (s && s.airspeed > 52 && !s.onGround) {
      const amt = clamp((s.airspeed - 52) / 70, 0, 1);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.16 + amt * 0.3) + ')';
      ctx.lineWidth = 2;
      const cx = w / 2, cy = h / 2;
      ctx.beginPath();
      for (let i = 0; i < 26; i++) {
        const a = hash2(i, 21, 8) * Math.PI * 2;
        const r0 = (0.32 + ((hash2(i, 22, 8) + this.time * 1.4) % 0.6)) * h;
        const len = 26 + amt * 60;
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.72);
        ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len) * 0.72);
      }
      ctx.stroke();
    }
  }
}
