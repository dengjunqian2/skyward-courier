/* Skyward Courier — procedural world: seeded terrain heightfields,
   obstacles, thermals, clouds, ring routes, collectibles.
   Everything derives from seeds; the daily route is identical for
   everyone because its seed comes from the date. */
'use strict';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, z, seed) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263) + Math.imul(seed | 0, 974634211);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function valueNoise(x, z, seed) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed), b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed), d = hash2(xi + 1, zi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, seed, octaves) {
  let sum = 0, amp = 0.55, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, z * freq, seed + i * 131) * amp;
    norm += amp; amp *= 0.52; freq *= 2.13;
  }
  return sum / norm; /* 0..1 */
}
function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

class World {
  constructor(map) {
    this.map = map;
    this.seed = map.seed;
    const rng = mulberry32(map.seed * 7919 + 13);
    /* island / peak centres for island-like terrains */
    this.centers = [];
    const nC = map.terrain === 'islands' ? 16 : map.terrain === 'stacks' ? 22 : 10;
    for (let i = 0; i < nC; i++) {
      this.centers.push({
        x: (rng() - 0.5) * 5600, z: (rng() - 0.5) * 5600,
        r: 420 + rng() * 780, h: 0.45 + rng() * 0.75,
      });
    }
    /* runway plateau height: dry land, gentle */
    const rw = map.runway;
    this.runway = { x: rw.x, z: rw.z, heading: rw.heading, length: 460, width: 34, y: 0 };
    const rawAtRw = this.rawHeight(rw.x, rw.z);
    this.runway.y = clamp(rawAtRw, Math.max(map.waterY + 5, 4), 90);
    if (map.terrain === 'islands' || map.terrain === 'coast' || map.terrain === 'stacks') {
      this.runway.y = Math.max(this.runway.y, 7);
    }
    this.buildObstacles(rng);
    this.buildThermals(rng);
    this.buildClouds(rng);
  }

  rawHeight(x, z) {
    const m = this.map, s = this.seed;
    switch (m.terrain) {
      case 'islands': {
        let h = -26;
        for (const c of this.centers) {
          const d = Math.hypot(x - c.x, z - c.z) / c.r;
          if (d < 1.6) {
            const fall = Math.max(0, 1 - d * d);
            const peak = fall * fall * m.amp * c.h * (0.55 + 0.7 * fbm(x * 0.0016, z * 0.0016, s, 4));
            h = Math.max(h, peak - 18);
          }
        }
        return h;
      }
      case 'canyon': {
        /* winding gorge carved along a sine spine */
        const spine = Math.sin(z * 0.00085 + 1.2) * 620 + Math.sin(z * 0.0021) * 180;
        const dSpine = Math.abs(x - spine);
        const mesa = fbm(x * 0.0009, z * 0.0009, s, 4);
        const plateau = 90 + mesa * m.amp;
        const gorge = smoothstep(90, 520, dSpine);
        const floor = 6 + fbm(x * 0.004, z * 0.004, s + 7, 3) * 14;
        return floor + (plateau - floor) * gorge;
      }
      case 'mountains': {
        const ridge = 1 - Math.abs(fbm(x * 0.00065, z * 0.00065, s, 5) * 2 - 1);
        const detail = fbm(x * 0.003, z * 0.003, s + 3, 4);
        return -10 + Math.pow(ridge, 1.7) * m.amp + detail * 46;
      }
      case 'desert': {
        const dunes = Math.sin(x * 0.006 + fbm(x * 0.001, z * 0.001, s, 3) * 9) * 16
          + fbm(x * 0.0012, z * 0.0012, s + 5, 4) * m.amp;
        /* oasis depression near origin-east */
        const dOasis = Math.hypot(x - 900, z - 500);
        const oasis = smoothstep(520, 140, dOasis);
        return 14 + dunes * (1 - oasis * 0.85) - oasis * 12;
      }
      case 'coast': {
        const shore = Math.sin(z * 0.0007) * 700;
        const land = smoothstep(-500, 900, x - shore);
        const hills = fbm(x * 0.0013, z * 0.0013, s, 4) * m.amp;
        return -22 + land * (26 + hills);
      }
      case 'stacks': {
        let h = -30 + fbm(x * 0.002, z * 0.002, s, 3) * 10;
        for (const c of this.centers) {
          const d = Math.hypot(x - c.x, z - c.z) / (c.r * 0.42);
          if (d < 1.4) {
            const fall = Math.max(0, 1 - d);
            h = Math.max(h, Math.pow(fall, 1.4) * m.amp * c.h - 16);
          }
        }
        return h;
      }
      default: return fbm(x * 0.001, z * 0.001, s, 4) * m.amp;
    }
  }

  height(x, z) {
    let h = this.rawHeight(x, z);
    /* flatten a plateau around the runway */
    const rw = this.runway;
    const d = Math.hypot(x - rw.x, z - rw.z);
    if (d < 620) {
      const k = smoothstep(620, 300, d);
      h = h * (1 - k) + rw.y * k;
    }
    /* oasis water dip */
    if (this.map.terrain === 'desert') {
      const dO = Math.hypot(x - 900, z - 500);
      if (dO < 200) h = Math.min(h, this.map.waterY + 2 - smoothstep(200, 60, dO) * 6);
    }
    return h;
  }
  groundY(x, z) { return Math.max(this.height(x, z), this.map.waterY); }

  buildObstacles(rng) {
    const m = this.map;
    this.obstacles = [];
    let guard = 0;
    while (this.obstacles.length < m.obstacleN && guard++ < 400) {
      const x = (rng() - 0.5) * 5200, z = (rng() - 0.5) * 5200;
      if (Math.hypot(x - this.runway.x, z - this.runway.z) < 700) continue;
      const type = m.obstacles[Math.floor(rng() * m.obstacles.length)];
      const gy = this.height(x, z);
      if (type === 'tower') {
        if (gy < m.waterY - 2 && m.terrain !== 'coast') continue;
        const h = 55 + rng() * 85;
        this.obstacles.push({ type, x, z, baseY: Math.max(gy, m.waterY), y: Math.max(gy, m.waterY) + h * 0.72, r: 13, h, seed: rng() * 10 });
      } else if (type === 'windmill') {
        if (gy < m.waterY + 2) continue;
        const h = 42 + rng() * 22;
        this.obstacles.push({ type, x, z, baseY: gy, y: gy + h, r: 15, h, seed: rng() * 10 });
      } else if (type === 'balloon') {
        const y = Math.max(gy, m.waterY) + 130 + rng() * 170;
        this.obstacles.push({ type, x, z, baseY: y - 26, y, r: 17, h: 34, seed: rng() * 10, drift: rng() * Math.PI * 2 });
      } else if (type === 'birds') {
        const y = Math.max(gy, m.waterY) + 90 + rng() * 160;
        this.obstacles.push({ type, x, z, baseY: y, y, r: 20, h: 8, seed: rng() * 10, drift: rng() * Math.PI * 2 });
      }
    }
  }
  buildThermals(rng) {
    this.thermals = [];
    const strength = this.map.id === 'desert' ? 5.2 : this.map.id === 'isles' ? 3.4 : 2.6;
    for (let i = 0; i < 12; i++) {
      const x = (rng() - 0.5) * 4800, z = (rng() - 0.5) * 4800;
      this.thermals.push({ x, z, r: 130 + rng() * 140, strength: strength * (0.7 + rng() * 0.6), top: 900 });
    }
  }
  buildClouds(rng) {
    this.clouds = [];
    const n = Math.round(90 * this.map.cloudCover) + 14;
    for (let i = 0; i < n; i++) {
      this.clouds.push({
        x: (rng() - 0.5) * 6400, z: (rng() - 0.5) * 6400,
        y: this.map.cloudY + (rng() - 0.5) * 190,
        r: 130 + rng() * 300, seed: rng() * 100, puffs: 4 + Math.floor(rng() * 4),
      });
    }
  }
  /* animated obstacle positions (balloons/birds drift) */
  obstaclePos(ob, time) {
    if (ob.type === 'balloon') {
      return { x: ob.x + Math.sin(time * 0.05 + ob.drift) * 60, y: ob.y + Math.sin(time * 0.23 + ob.seed) * 7, z: ob.z + Math.cos(time * 0.04 + ob.drift) * 60 };
    }
    if (ob.type === 'birds') {
      const a = time * 0.14 + ob.drift;
      return { x: ob.x + Math.cos(a) * 130, y: ob.y + Math.sin(time * 0.5 + ob.seed) * 9, z: ob.z + Math.sin(a) * 130 };
    }
    return ob;
  }
}

/* Generate a ring chain for a route / race / daily.
   Deterministic from seed. Rings curve away from the runway and
   (for delivery routes) loop back toward it for the landing. */
function generateRings(world, opts) {
  const rng = mulberry32(opts.seed * 2654435761 >>> 0);
  const rw = world.runway;
  const rings = [];
  let heading = rw.heading + (rng() - 0.5) * 0.5;
  let x = rw.x + Math.sin(rw.heading) * 520;
  let z = rw.z + Math.cos(rw.heading) * 520;
  let alt = rw.y + 150;
  const n = opts.count;
  for (let i = 0; i < n; i++) {
    const legLen = 520 + rng() * 480;
    /* steer back toward centre when far out; final rings head home */
    const distC = Math.hypot(x, z);
    let turn = (rng() - 0.5) * 1.15;
    if (distC > 1900) {
      const home = Math.atan2(-x, -z);
      turn += clamp(wrapAngle(home - heading), -0.9, 0.9) * 0.75;
    }
    if (opts.loopHome && i >= n - 2) {
      const home = Math.atan2(rw.x - x, rw.z - z);
      turn = clamp(wrapAngle(home - heading), -1.0, 1.0);
    }
    heading = wrapAngle(heading + turn);
    x += Math.sin(heading) * legLen;
    z += Math.cos(heading) * legLen;
    x = clamp(x, -2900, 2900); z = clamp(z, -2900, 2900);
    const gy = world.groundY(x, z);
    const targetAlt = gy + opts.altBand[0] + rng() * (opts.altBand[1] - opts.altBand[0]);
    alt = clamp(targetAlt, alt - 190, alt + 190);
    alt = Math.max(alt, gy + 55);
    rings.push({
      x, y: alt, z, heading,
      radius: opts.radius * (0.92 + rng() * 0.16),
      index: i,
    });
  }
  return rings;
}

/* Free-flight star markers scattered over the map. */
function generateStars(world, seed, count) {
  const rng = mulberry32(seed * 40503 + 7);
  const stars = [];
  for (let i = 0; i < count; i++) {
    const x = (rng() - 0.5) * 5000, z = (rng() - 0.5) * 5000;
    const y = world.groundY(x, z) + 70 + rng() * 260;
    stars.push({ x, y, z, taken: false, seed: rng() * 10 });
  }
  return stars;
}
