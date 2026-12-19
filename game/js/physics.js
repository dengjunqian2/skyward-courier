/* Skyward Courier — flight physics.
   Semi-realistic point-mass model with orientation:
   lift from airspeed² and angle of attack, induced + parasite drag,
   stall with buffet and nose-drop, banked turns, sideslip damping,
   flaps / gear / brake drag, ground effect, wind + turbulence +
   thermals, graded collision damage and landing judgement.
   Fixed-step friendly: call stepFlight(state, input, env, dt). */
'use strict';

const GRAV = 9.81, RHO = 1.225, GEAR_H = 1.15;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, k) { return a + (b - a) * k; }

function newFlightState(plane, spawn) {
  return {
    plane,
    x: spawn.x, y: spawn.y, z: spawn.z,
    vx: 0, vy: 0, vz: 0,
    heading: spawn.heading || 0, pitch: 0, roll: 0,
    throttle: 0, flaps: 0, flapsTarget: 0,
    gearDown: plane.gear !== 'wheel' ? true : true,
    gearTransit: 0,
    fuel: plane.fuel, damage: 0,
    onGround: spawn.onGround !== false,
    airspeed: 0, aoa: 0, sideslip: 0, stalled: false, buffet: 0,
    gForce: 1, vspeed: 0, agl: 0, groundY: spawn.y - GEAR_H,
    crashed: false, crashReason: null, landed: false, stopped: false,
    airborneTime: 0, rollIntegral: 0, pitchIntegral: 0, invertedTime: 0,
    events: [],
  };
}

/* Orientation basis vectors for heading/pitch/roll. */
function basis(s) {
  const cp = Math.cos(s.pitch), sp = Math.sin(s.pitch);
  const sh = Math.sin(s.heading), ch = Math.cos(s.heading);
  const F = { x: sh * cp, y: sp, z: ch * cp };
  const R0 = { x: ch, y: 0, z: -sh };
  const U0 = { x: -sh * sp, y: cp, z: -ch * sp };
  const cr = Math.cos(s.roll), sr = Math.sin(s.roll);
  const R = { x: R0.x * cr - U0.x * sr, y: R0.y * cr - U0.y * sr, z: R0.z * cr - U0.z * sr };
  const U = { x: U0.x * cr + R0.x * sr, y: U0.y * cr + R0.y * sr, z: U0.z * cr + R0.z * sr };
  return { F, R, U, R0, U0 };
}

function liftCoefficient(s, aoa) {
  const p = s.plane;
  const clAlpha = 5.0;
  const aoaStall = p.clMax / clAlpha;
  let cl = clAlpha * aoa + 0.45 * s.flaps;
  let stalled = false;
  if (aoa > aoaStall) {
    stalled = true;
    const over = Math.min(1, (aoa - aoaStall) / 0.16);
    cl = (p.clMax + 0.45 * s.flaps) * (1 - 0.64 * over);
  } else if (aoa < -aoaStall * 0.8) {
    stalled = true;
    cl = Math.max(cl, -p.clMax * 0.55);
  }
  return { cl, stalled, aoaStall };
}

/* env: { terrainH(x,z), waterY, wind:{x,y,z}, turbulence, thermals:[],
          obstacles:[], runway:{x,z,heading,length,width,y}, time } */
function stepFlight(s, input, env, dt) {
  if (s.crashed) return s;
  const p = s.plane;
  s.events.length = 0;

  /* --- controls --- */
  if (input.throttleSet !== undefined && input.throttleSet !== null) {
    s.throttle = clamp(input.throttleSet, 0, 1);
  } else if (input.throttleDelta) {
    s.throttle = clamp(s.throttle + input.throttleDelta * dt, 0, 1);
  }
  if (s.fuel <= 0) { s.fuel = 0; }
  const thrustAvail = s.fuel > 0 ? s.throttle : 0;
  s.flaps += clamp(s.flapsTarget - s.flaps, -dt * 0.7, dt * 0.7);
  if (s.gearTransit > 0) s.gearTransit = Math.max(0, s.gearTransit - dt);

  const groundY = Math.max(env.terrainH(s.x, s.z), env.waterY);
  s.groundY = groundY;
  s.agl = s.y - groundY;

  /* wind + turbulence (deterministic-ish gusts from env.time) */
  const tb = env.turbulence || 0;
  const tt = env.time || 0;
  const gust = tb * 2.2;
  const wind = {
    x: env.wind.x + Math.sin(tt * 0.9 + s.z * 0.004) * gust,
    y: env.wind.y + Math.sin(tt * 1.7 + s.x * 0.006) * gust * 0.55,
    z: env.wind.z + Math.cos(tt * 0.7 + s.x * 0.004) * gust,
  };
  /* thermals: rising columns over sunlit ground */
  if (env.thermals && !s.onGround) {
    for (const th of env.thermals) {
      const dx = s.x - th.x, dz = s.z - th.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < th.r * th.r && s.y < th.top) {
        const k = 1 - Math.sqrt(d2) / th.r;
        wind.y += th.strength * k;
      }
    }
  }

  const va = { x: s.vx - wind.x, y: s.vy - wind.y, z: s.vz - wind.z };
  const speed = Math.hypot(va.x, va.y, va.z);
  s.airspeed = speed;
  const b = basis(s);
  const vf = va.x * b.F.x + va.y * b.F.y + va.z * b.F.z;
  const vu = va.x * b.U0.x + va.y * b.U0.y + va.z * b.U0.z;
  const vr = va.x * b.R0.x + va.y * b.R0.y + va.z * b.R0.z;
  const aoa = Math.atan2(-vu, Math.max(vf, 1));
  s.aoa = aoa;
  s.sideslip = Math.atan2(vr, Math.max(vf, 1));

  const { cl, stalled } = liftCoefficient(s, aoa);
  s.stalled = stalled && !s.onGround && speed > 4;
  s.buffet = s.stalled ? Math.min(1, s.buffet + dt * 6) : Math.max(0, s.buffet - dt * 4);

  const q = 0.5 * RHO * speed * speed;
  let liftAcc = q * p.wing * cl / p.mass;
  /* ground effect: extra lift, less induced drag near the surface */
  let geFactor = 1;
  if (s.agl < 16 && !s.onGround) geFactor = 1 + 0.32 * Math.exp(-Math.max(s.agl, 0) / 6);
  liftAcc *= geFactor * (1 - s.damage / 260);

  const gearDrag = (s.gearDown || p.gear !== 'wheel') ? 0.016 : 0;
  const cd = p.cd0 + 0.055 * cl * cl / geFactor + gearDrag + 0.05 * s.flaps
    + (s.stalled ? 0.09 : 0) + s.damage / 4000;
  const dragAcc = q * p.wing * cd / p.mass;

  /* thrust with prop efficiency falloff (jets keep thrust) */
  const top = planeTopSpeed(p);
  const eff = p.prop ? clamp(1.12 - speed / (top * 1.5), 0.22, 1) : clamp(1.05 - speed / (top * 2.4), 0.55, 1);
  const thrustAcc = thrustAvail * p.thrust * eff / p.mass * (1 - s.damage / 220);

  /* --- orientation dynamics --- */
  const authority = clamp(speed / Math.max(planeStallSpeed(p), 8), 0.12, 1.25);
  const sens = input.sensitivity || 1;
  if (!s.onGround) {
    let pitchRate = (input.pitch || 0) * p.pitchRate * authority * sens;
    /* longitudinal stability toward trim AoA, capped so loops still work */
    const trimAoa = 0.055;
    pitchRate += clamp((aoa - trimAoa) * -0.9, -0.32, 0.32) * authority;
    if (s.stalled) pitchRate -= 0.55; /* nose drop */
    s.pitch = clamp(s.pitch + pitchRate * dt, -1.45, 1.45);
    s.pitchIntegral += pitchRate * dt;

    let rollRate = (input.roll || 0) * p.rollRate * authority * sens;
    /* gentle spiral stability on docile planes */
    const stability = (p.id === 'trainer' || p.id === 'cargo' || p.id === 'seaplane') ? 0.22 : 0.05;
    if (!input.roll) rollRate += -Math.sin(s.roll) * stability;
    s.roll = wrapAngle(s.roll + rollRate * dt);
    s.rollIntegral += rollRate * dt;
    if (Math.abs(wrapAngle(s.roll)) > 2.4) s.invertedTime += dt; else s.invertedTime = 0;

    /* coordinated turn from bank + weathervane toward velocity heading */
    const bankTurn = GRAV * Math.tan(clamp(s.roll, -1.25, 1.25)) / Math.max(speed, 16);
    s.heading = wrapAngle(s.heading + clamp(bankTurn, -1.1, 1.1) * dt);
    if (speed > 8) {
      const velHeading = Math.atan2(s.vx, s.vz);
      s.heading = wrapAngle(s.heading + wrapAngle(velHeading - s.heading) * Math.min(1, dt * 1.6));
    }
  } else {
    /* ground steering + rotation */
    const groundSpeed = Math.hypot(s.vx, s.vz);
    s.heading = wrapAngle(s.heading + (input.roll || 0) * clamp(groundSpeed / 14, 0, 1) * 0.55 * dt);
    s.roll = lerp(s.roll, 0, Math.min(1, dt * 5));
    const rotateSpeed = planeStallSpeed(p) * (1 - 0.18 * s.flaps);
    if ((input.pitch || 0) > 0 && groundSpeed > rotateSpeed * 0.82) {
      s.pitch = Math.min(0.2, s.pitch + (input.pitch) * 0.5 * dt);
    } else {
      s.pitch = lerp(s.pitch, 0.015, Math.min(1, dt * 4));
    }
  }

  /* --- forces --- */
  let ax = 0, ay = -GRAV, az = 0;
  ax += b.U.x * liftAcc + b.F.x * thrustAcc;
  ay += b.U.y * liftAcc + b.F.y * thrustAcc;
  az += b.U.z * liftAcc + b.F.z * thrustAcc;
  if (speed > 0.1) {
    ax -= va.x / speed * dragAcc;
    ay -= va.y / speed * dragAcc;
    az -= va.z / speed * dragAcc;
  }
  /* sideslip damping (fuselage side force) */
  ax -= b.R.x * vr * 0.85; ay -= b.R.y * vr * 0.85; az -= b.R.z * vr * 0.85;
  s.gForce = liftAcc / GRAV;

  if (s.onGround) {
    /* project onto ground plane along heading */
    const sh = Math.sin(s.heading), ch = Math.cos(s.heading);
    let gs = s.vx * sh + s.vz * ch;
    const thrustGround = thrustAcc * Math.cos(s.pitch);
    const dragGround = dragAcc + (input.brake ? 3.4 : 0.35) * Math.sign(gs || 1)
      + (Math.abs(gs) > 0.2 ? 0.12 : 0);
    gs += (thrustGround - dragGround * Math.sign(gs || 1) * (gs !== 0 || thrustGround > dragGround ? 1 : 0)) * dt;
    if (input.brake && Math.abs(gs) < 0.6 && thrustAvail < 0.15) gs = 0;
    if (gs < 0) gs = input.brake ? 0 : gs; /* no reverse */
    s.vx = sh * gs; s.vz = ch * gs; s.vy = 0;
    s.x += s.vx * dt; s.z += s.vz * dt;
    const gy2 = Math.max(env.terrainH(s.x, s.z), env.waterY);
    s.y = gy2 + GEAR_H;
    s.groundY = gy2; s.agl = GEAR_H;
    s.stopped = Math.abs(gs) < 0.4;
    /* liftoff when lift beats weight with nose up */
    const liftNow = q * p.wing * Math.max(cl, 0) / p.mass;
    if (gs > planeStallSpeed(p) * 0.92 && s.pitch > 0.045 && liftNow > GRAV * 0.92) {
      s.onGround = false;
      s.vy = gs * Math.sin(s.pitch) + 0.6;
      s.events.push({ type: 'takeoff' });
    }
  } else {
    s.vx += ax * dt; s.vy += ay * dt; s.vz += az * dt;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    s.airborneTime += dt;
    /* world bounds: soft turn-back wall */
    const BOUND = 3400;
    if (Math.abs(s.x) > BOUND || Math.abs(s.z) > BOUND) {
      s.x = clamp(s.x, -BOUND, BOUND); s.z = clamp(s.z, -BOUND, BOUND);
      s.events.push({ type: 'bounds' });
    }
    /* touchdown / terrain collision */
    const gy2 = Math.max(env.terrainH(s.x, s.z), env.waterY);
    if (s.y <= gy2 + GEAR_H && s.vy < 1.2) {
      handleTouchdown(s, env, gy2);
    }
  }
  s.vspeed = s.vy;

  /* obstacle collision (spheres) */
  if (!s.crashed && env.obstacles) {
    for (const ob of env.obstacles) {
      const dx = s.x - ob.x, dy = s.y - ob.y, dz = s.z - ob.z;
      const rr = ob.r + 2.2;
      if (dx * dx + dy * dy + dz * dz < rr * rr) {
        const impact = speed;
        if (impact > 42) { crash(s, 'obstacle'); }
        else {
          addDamage(s, 14 + impact * 0.7);
          /* bounce away */
          const d = Math.max(Math.hypot(dx, dy, dz), 0.1);
          s.x = ob.x + dx / d * (rr + 1); s.y = ob.y + dy / d * (rr + 1); s.z = ob.z + dz / d * (rr + 1);
          s.vx += dx / d * 7; s.vy += Math.abs(dy / d) * 5 + 2; s.vz += dz / d * 7;
          s.events.push({ type: 'obstacleHit', damage: s.damage });
        }
        break;
      }
    }
  }

  /* fuel burn */
  if (s.fuel > 0) s.fuel = Math.max(0, s.fuel - (0.004 + thrustAvail * p.burn) * dt);
  return s;
}

function addDamage(s, amount) {
  s.damage = clamp(s.damage + amount, 0, 100);
  if (s.damage >= 100 && !s.crashed) crash(s, 'damage');
}
function crash(s, reason) {
  if (s.crashed) return;
  s.crashed = true; s.crashReason = reason; s.damage = 100;
  s.events.push({ type: 'crash', reason });
}

/* Surface classification + landing judgement. */
function surfaceAt(s, env) {
  const rw = env.runway;
  if (rw) {
    const dx = s.x - rw.x, dz = s.z - rw.z;
    const sh = Math.sin(rw.heading), ch = Math.cos(rw.heading);
    const along = dx * sh + dz * ch;
    const across = dx * ch - dz * sh;
    if (Math.abs(along) <= rw.length / 2 && Math.abs(across) <= rw.width / 2) return 'runway';
  }
  const th = env.terrainH(s.x, s.z);
  if (th <= env.waterY + 0.4) return 'water';
  /* slope estimate */
  const e = 6;
  const slope = Math.abs(env.terrainH(s.x + e, s.z) - th) + Math.abs(env.terrainH(s.x, s.z + e) - th);
  return slope < 2.2 ? 'field' : 'rough';
}

function handleTouchdown(s, env, gy) {
  const p = s.plane;
  const surface = surfaceAt(s, env);
  const sink = -s.vy;
  const rollAbs = Math.abs(wrapAngle(s.roll));
  const speed = s.airspeed;
  s.y = gy + GEAR_H;

  if (surface === 'water' && p.gear !== 'float') {
    crash(s, s.stalled ? 'stall' : 'water'); return;
  }
  if (surface === 'rough') {
    if (sink > 2.2 || speed > planeStallSpeed(p) * 1.5) { crash(s, s.stalled ? 'stall' : 'terrain'); return; }
    addDamage(s, 34); /* rough-field arrival */
  }
  if (p.gear === 'wheel' && !s.gearDown) {
    if (sink > 2.6 || speed > 38) { crash(s, 'hard'); return; }
    addDamage(s, 26); /* belly landing */
    s.events.push({ type: 'belly' });
  }
  if (rollAbs > 0.62) { crash(s, 'hard'); return; }        /* wingtip strike */
  if (s.pitch < -0.16) { crash(s, 'hard'); return; }        /* nose-first */
  if (sink > 7.5) { crash(s, s.stalled ? 'stall' : 'hard'); return; }
  if (sink > 4.6) { addDamage(s, 30 + (sink - 4.6) * 16); s.events.push({ type: 'hardLanding', sink }); }
  else if (sink > 3.2) { addDamage(s, 9); s.events.push({ type: 'firmLanding', sink }); }
  if (s.crashed) return;

  /* successful touchdown: enter rollout */
  const wasAirborne = s.airborneTime > 2;
  s.onGround = true;
  s.landed = true;
  s.vy = 0;
  s.pitch = Math.min(s.pitch, 0.06);
  s.roll = wrapAngle(s.roll) * 0.3;
  s.events.push({ type: 'touchdown', sink, surface, wasAirborne, speed });
}
