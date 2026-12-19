/* Skyward Courier — main: app state, input, game modes, camera,
   settlement, screenshot staging and test hooks. */
'use strict';

const canvas = document.getElementById('game-canvas');
const renderer = new Renderer(canvas);

const App = {
  screen: 'home',
  sel: { mode: 'route', planeId: 'trainer', mapId: 'isles', routeId: 'isles-1' },
  game: null,
  menuWorld: null,
  menuPlane: null,
  keys: {},
  mouseDrag: null,
  viewMode: 'chase',
  paused: false,
  shot: null,

  goto(name) {
    this.screen = name;
    document.getElementById('topbar').classList.remove('hidden');
    document.getElementById('screens').classList.remove('hidden');
    Menus.show(name);
  },
  hideMenus() {
    document.getElementById('topbar').classList.add('hidden');
    document.getElementById('screens').classList.add('hidden');
  },
  setLanguage(lang) {
    SAVE.settings.lang = lang;
    setLang(lang);
    persistSave();
    document.getElementById('lang-btn').textContent = lang === 'zh' ? 'EN' : '中文';
    applyI18n(document);
    Menus.render(this.screen);
  },
  refreshAll() { Menus.render(this.screen); },
  quickFly() {
    const routes = ROUTES.filter(r => mapById(r.mapId).unlockLv <= pilotLevel());
    const unfinished = routes.find(r => !(SAVE.routeStars[r.id] > 0)) || routes[0];
    this.sel.mode = 'route';
    this.sel.mapId = unfinished.mapId;
    this.sel.routeId = unfinished.id;
    if (planeById(this.sel.planeId).unlockLv > pilotLevel()) this.sel.planeId = 'trainer';
    this.startSelected();
  },
  startSelected() {
    SAVE.lastMode = this.sel.mode; SAVE.lastPlane = this.sel.planeId;
    SAVE.lastMap = this.sel.mapId; SAVE.lastRoute = this.sel.routeId;
    persistSave();
    startFlight(this.sel.mode, this.sel.planeId, this.sel.mapId, this.sel.routeId);
  },
};

/* ---------------- flight setup ---------------- */
function buildGame(mode, planeId, mapId, routeId, seedOverride) {
  const plane = planeById(planeId);
  const map = mapById(mapId);
  const world = new World(map);
  const rw = world.runway;
  const game = {
    mode, plane, map, world,
    route: routeId ? routeById(routeId) : null,
    rings: [], nextRing: 0, stars: [], starsCollected: 0,
    score: 0, combo: 1, comboTimer: 0,
    elapsed: 0, timeLeft: 120, started: false, finished: false,
    messages: [], target: null, targetIsRunway: false,
    ghost: null, ghostPos: null, ghostRec: [], ghostTimer: 0,
    smoothAcc: 0, smoothN: 0, maxAlt: 0, maxSpeedKmh: 0, distanceM: 0,
    stunt: { rollAcc: 0, pitchAcc: 0, lowTimer: 0, lowCooldown: 0, nearCooldown: 0, diveArmed: false, invertedAcc: 0 },
    windVec: { x: Math.sin(map.windDir) * map.wind, y: 0, z: Math.cos(map.windDir) * map.wind },
    landTimer: 0, alarmTimer: 0, seedUsed: seedOverride || null,
  };
  if (mode === 'route' || mode === 'race') {
    const r = game.route;
    game.rings = generateRings(world, {
      seed: r.seed + (mode === 'race' ? 555 : 0),
      count: mode === 'race' ? Math.max(6, r.rings) : r.rings,
      radius: mode === 'race' ? Math.max(24, r.radius + 8) : r.radius,
      altBand: r.altBand, loopHome: mode === 'route',
    });
    game.windVec.x *= r.windMul; game.windVec.z *= r.windMul;
    if (mode === 'race' && SAVE.ghosts[mapId]) game.ghost = SAVE.ghosts[mapId];
  } else if (mode === 'daily') {
    const seed = seedOverride !== undefined && seedOverride !== null ? seedOverride : dailySeed(todayStr());
    game.seedUsed = seed;
    const rng = mulberry32(seed * 31 + 7);
    game.rings = generateRings(world, {
      seed, count: 8 + Math.floor(rng() * 5), radius: 26,
      altBand: [80, 300], loopHome: true,
    });
  } else if (mode === 'free') {
    game.stars = generateStars(world, map.seed, 30);
  }
  /* spawn */
  const spawn = {
    x: rw.x - Math.sin(rw.heading) * (rw.length / 2 - 60),
    z: rw.z - Math.cos(rw.heading) * (rw.length / 2 - 60),
    y: rw.y + GEAR_H, heading: rw.heading, onGround: true,
  };
  game.state = newFlightState(plane, spawn);
  if (mode === 'stunt') {
    const s = game.state;
    s.onGround = false;
    s.x = rw.x; s.z = rw.z + 300; s.y = rw.y + 320;
    s.heading = rw.heading;
    s.vx = Math.sin(s.heading) * 46; s.vz = Math.cos(s.heading) * 46;
    s.throttle = 0.75;
    if (plane.gear === 'wheel') s.gearDown = false;
  }
  game.objectiveTitle = objectiveTitle(game);
  updateTarget(game);
  return game;
}
function objectiveTitle(game) {
  if (game.mode === 'route') return '🧭 ' + L(game.route.name);
  if (game.mode === 'race') return '🏁 ' + L(game.map.name);
  if (game.mode === 'daily') return '📅 ' + t('mode_daily') + ' ' + todayStr();
  if (game.mode === 'free') return '🕊️ ' + t('mode_free');
  return '🎪 ' + t('mode_stunt');
}
function updateTarget(game) {
  if (game.rings.length && game.nextRing < game.rings.length) {
    game.target = game.rings[game.nextRing];
    game.targetIsRunway = false;
  } else if (game.mode === 'route' || game.mode === 'daily') {
    const rw = game.world.runway;
    game.target = { x: rw.x, y: rw.y + 6, z: rw.z };
    game.targetIsRunway = true;
  } else if (game.mode === 'free' && game.stars.length) {
    let best = null, bestD = 1e12;
    for (const st of game.stars) {
      if (st.taken) continue;
      const d = Math.hypot(st.x - game.state.x, st.z - game.state.z);
      if (d < bestD) { bestD = d; best = st; }
    }
    game.target = best; game.targetIsRunway = false;
  } else {
    game.target = null; game.targetIsRunway = false;
  }
}
function say(game, txt) {
  game.messages.push({ txt, at: renderer.time });
  if (game.messages.length > 5) game.messages.shift();
}
function toast(txt) {
  const box = document.getElementById('toast-box');
  const div = document.createElement('div');
  div.className = 'toast';
  div.textContent = txt;
  box.appendChild(div);
  setTimeout(() => div.remove(), 4200);
}

function startFlight(mode, planeId, mapId, routeId) {
  AudioSys.unlock();
  App.game = buildGame(mode, planeId, mapId, routeId);
  App.paused = false;
  App.viewMode = 'chase';
  App.hideMenus();
  document.getElementById('pause-overlay').classList.add('hidden');
  document.getElementById('result-overlay').classList.add('hidden');
  SAVE.stats.flights++;
  SAVE.planeUse[planeId] = (SAVE.planeUse[planeId] || 0) + 1;
  SAVE.mapUse[mapId] = (SAVE.mapUse[mapId] || 0) + 1;
  persistSave();
  AudioSys.startEngine();
  showBriefing(App.game);
}
function showBriefing(game) {
  const box = document.getElementById('briefing');
  let body = '';
  if (game.mode === 'route') body = t('brief_route', { n: game.rings.length });
  else if (game.mode === 'race') body = t('brief_race', { n: game.rings.length }) + ' ' +
    (game.ghost ? t('ghost_note') : t('no_ghost'));
  else if (game.mode === 'daily') body = t('brief_daily', { n: game.rings.length });
  else if (game.mode === 'free') body = t('brief_free');
  else body = t('brief_stunt', { sec: 120 });
  if (game.mode !== 'stunt') body += '<br>' + t('brief_takeoff');
  box.innerHTML = '<div class="b-title">' + esc(game.objectiveTitle) + '</div>' +
    '<div class="b-body">' + body + '</div>';
  box.classList.remove('hidden');
  clearTimeout(showBriefing._timer);
  showBriefing._timer = setTimeout(() => box.classList.add('hidden'), 7000);
}

/* ---------------- input ---------------- */
function readInput() {
  const k = App.keys;
  const invert = SAVE.settings.invertY;
  let pitch = 0, roll = 0;
  if (k['arrowup'] || k['w']) pitch += invert ? -1 : 1;
  if (k['arrowdown'] || k['s']) pitch += invert ? 1 : -1;
  if (k['arrowleft'] || k['a']) roll -= 1;
  if (k['arrowright'] || k['d']) roll += 1;
  if (App.mouseDrag) {
    roll += clamp(App.mouseDrag.dx / 130, -1, 1);
    pitch += clamp(App.mouseDrag.dy / 130, -1, 1) * (invert ? 1 : -1);
  }
  let throttleDelta = 0;
  if (k['shift']) throttleDelta += 0.55;
  if (k['control']) throttleDelta -= 0.55;
  return {
    pitch: clamp(pitch, -1, 1), roll: clamp(roll, -1, 1),
    throttleDelta, brake: !!k[' '],
    sensitivity: SAVE.settings.sensitivity,
  };
}
window.addEventListener('keydown', e => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  App.keys[key] = true;
  AudioSys.unlock();
  const game = App.game;
  if (!game || game.finished) return;
  const s = game.state;
  if (key === 'f') {
    s.flapsTarget = s.flapsTarget > 0.5 ? 0 : 1;
    AudioSys.flapServo();
    say(game, t('msg_flaps', { state: Math.round(s.flapsTarget * 100) + '%' }));
  } else if (key === 'g' && s.plane.gear === 'wheel') {
    s.gearDown = !s.gearDown;
    s.gearTransit = 1.6;
    AudioSys.gearClunk();
    say(game, t('msg_gear', { state: s.gearDown ? '▼' : '▲' }));
  } else if (key === 'c') {
    App.viewMode = App.viewMode === 'chase' ? 'cockpit' : App.viewMode === 'cockpit' ? 'top' : 'chase';
    say(game, t('msg_view', { name: t('view_' + App.viewMode) }));
  } else if (key === 'p' || key === 'escape') {
    togglePause();
  } else if (key === 'r') {
    restartFlight();
  }
});
window.addEventListener('keyup', e => { App.keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('pointerdown', e => {
  App.mouseDrag = { x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
  AudioSys.unlock();
});
window.addEventListener('pointermove', e => {
  if (App.mouseDrag) {
    App.mouseDrag.dx = e.clientX - App.mouseDrag.x0;
    App.mouseDrag.dy = e.clientY - App.mouseDrag.y0;
  }
});
window.addEventListener('pointerup', () => { App.mouseDrag = null; });

function togglePause() {
  const game = App.game;
  if (!game || game.finished) return;
  App.paused = !App.paused;
  const overlay = document.getElementById('pause-overlay');
  if (App.paused) {
    document.getElementById('pause-info').innerHTML =
      '<p style="color:#b9d4ee;margin-top:6px">' + esc(game.objectiveTitle) + ' · ' +
      esc(L(game.plane.name)) + ' · ' + esc(L(game.map.name)) + '</p>';
    document.getElementById('pause-controls').innerHTML =
      '<h3 style="color:#ffd166;margin-bottom:4px">' + t('controls_title') + '</h3>' + controlsTableHtml();
    applyI18n(overlay);
    overlay.classList.remove('hidden');
    AudioSys.stopEngine();
  } else {
    overlay.classList.add('hidden');
    AudioSys.startEngine();
  }
}
function restartFlight() {
  const game = App.game;
  if (!game) return;
  startFlight(game.mode, game.plane.id, game.map.id, game.route ? game.route.id : null);
}
function quitToMenu() {
  App.game = null;
  App.paused = false;
  document.getElementById('pause-overlay').classList.add('hidden');
  document.getElementById('result-overlay').classList.add('hidden');
  document.getElementById('briefing').classList.add('hidden');
  AudioSys.stopEngine();
  App.goto('home');
}

/* ---------------- per-step game logic ---------------- */
function stepGame(game, dt, input) {
  const s = game.state;
  const prev = { x: s.x, y: s.y, z: s.z, roll: s.roll, pitch: s.pitch };
  const env = {
    terrainH: (x, z) => game.world.height(x, z),
    waterY: game.map.waterY,
    wind: game.windVec,
    turbulence: game.map.turb,
    thermals: game.world.thermals,
    obstacles: game.world.obstacles.map(ob => {
      const pos = game.world.obstaclePos(ob, renderer.time);
      return { x: pos.x, y: pos.y, z: pos.z, r: ob.r };
    }),
    runway: game.world.runway,
    time: renderer.time,
  };
  stepFlight(s, input, env, dt);
  if (!game.started && (!s.onGround || s.throttle > 0.05)) game.started = true;
  if (game.started && !game.finished) {
    game.elapsed += dt;
    if (game.mode === 'stunt') game.timeLeft -= dt;
  }
  game.distanceM += Math.hypot(s.x - prev.x, s.z - prev.z);
  game.maxAlt = Math.max(game.maxAlt, s.y);
  game.maxSpeedKmh = Math.max(game.maxSpeedKmh, s.airspeed * 3.6);
  if (!s.onGround) {
    const jerk = Math.abs(wrapAngle(s.roll - prev.roll)) / dt + Math.abs(s.pitch - prev.pitch) / dt;
    game.smoothAcc += jerk; game.smoothN++;
  }
  handleEvents(game);
  if (game.finished) return;
  checkRings(game, prev);
  checkStars(game);
  if (game.mode === 'stunt') checkStunts(game, prev, dt);
  if (game.mode === 'race') updateGhost(game, dt);
  if (game.comboTimer > 0) { game.comboTimer -= dt; if (game.comboTimer <= 0) game.combo = 1; }
  /* alarms */
  game.alarmTimer -= dt;
  if ((s.stalled || (s.agl < 40 && s.vspeed < -4 && !s.onGround)) && game.alarmTimer <= 0) {
    AudioSys.alarm();
    game.alarmTimer = 1.15;
  }
  /* finish conditions */
  if (s.crashed) { settle(game, false); return; }
  if ((game.mode === 'route' || game.mode === 'daily') &&
      game.nextRing >= game.rings.length && s.onGround && s.landed) {
    game.landTimer += dt;
    if (Math.hypot(s.vx, s.vz) < 2.5 || game.landTimer > 9) { settle(game, true); return; }
  }
  if (game.mode === 'race' && game.nextRing >= game.rings.length) { settle(game, true); return; }
  if (game.mode === 'stunt' && game.timeLeft <= 0) { settle(game, true); return; }
  updateTarget(game);
}

function handleEvents(game) {
  const s = game.state;
  for (const ev of s.events) {
    if (ev.type === 'takeoff') {
      SAVE.stats.takeoffs++;
      say(game, '🛫');
    } else if (ev.type === 'touchdown') {
      AudioSys.touchdown(ev.sink < 1.6);
      if (ev.wasAirborne) {
        SAVE.stats.landings++;
        if (ev.sink < 0.5) SAVE.flags.featherLanding = true;
        if (ev.surface === 'water') SAVE.flags.waterLanding = true;
        if (game.map.id === 'harbor') SAVE.flags.nightLanding = true;
        if (s.damage > 50) SAVE.flags.survivorLanding = true;
      }
      say(game, '🛬 ' + ev.sink.toFixed(1) + ' m/s');
    } else if (ev.type === 'hardLanding' || ev.type === 'firmLanding' || ev.type === 'belly') {
      AudioSys.scrape();
      say(game, t('msg_damage', { n: Math.round(s.damage) }));
    } else if (ev.type === 'obstacleHit') {
      AudioSys.scrape();
      say(game, t('msg_damage', { n: Math.round(s.damage) }));
    } else if (ev.type === 'crash') {
      AudioSys.crash();
      SAVE.stats.crashes++;
    }
  }
  s.events.length = 0;
}

function checkRings(game, prev) {
  if (!game.rings.length || game.nextRing >= game.rings.length) return;
  const s = game.state, ring = game.rings[game.nextRing];
  const axis = { x: Math.sin(ring.heading), z: Math.cos(ring.heading) };
  const dPrev = (prev.x - ring.x) * axis.x + (prev.z - ring.z) * axis.z;
  const dNow = (s.x - ring.x) * axis.x + (s.z - ring.z) * axis.z;
  let passed = false;
  if ((dPrev <= 0 && dNow > 0) || (dPrev >= 0 && dNow < 0)) {
    const k = Math.abs(dPrev) / Math.max(Math.abs(dPrev) + Math.abs(dNow), 1e-6);
    const cx = prev.x + (s.x - prev.x) * k;
    const cy = prev.y + (s.y - prev.y) * k;
    const cz = prev.z + (s.z - prev.z) * k;
    const off = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
    if (off < ring.radius) passed = true;
  }
  if (!passed) {
    const distC = Math.hypot(s.x - ring.x, s.y - ring.y, s.z - ring.z);
    if (distC < ring.radius * 0.55) passed = true;
  }
  if (passed) {
    game.nextRing++;
    SAVE.stats.rings++;
    renderer.spawnParticles('burst', ring, 26);
    if (game.mode === 'race') {
      AudioSys.checkpoint();
      say(game, '🏁 ' + t('msg_checkpoint', { a: game.nextRing, b: game.rings.length }));
    } else {
      AudioSys.ring(game.combo);
      say(game, '⭕ ' + t('msg_ring', { a: game.nextRing, b: game.rings.length }));
    }
    game.combo = Math.min(8, game.combo + 1);
    game.comboTimer = 9;
    updateTarget(game);
  }
}
function checkStars(game) {
  if (game.mode !== 'free') return;
  const s = game.state;
  for (const st of game.stars) {
    if (st.taken) continue;
    if (Math.hypot(s.x - st.x, s.y - st.y, s.z - st.z) < 30) {
      st.taken = true;
      game.starsCollected++;
      SAVE.stats.starsCollected++;
      AudioSys.star();
      renderer.spawnParticles('burst', st, 18);
      say(game, '⭐ ' + t('msg_star') + ' ' + game.starsCollected);
      updateTarget(game);
    }
  }
}
function stuntPoints(game, base, labelKey) {
  const pts = Math.round(base * game.combo);
  game.score += pts;
  game.combo = Math.min(8, game.combo + 1);
  game.comboTimer = 7;
  AudioSys.stunt();
  say(game, t(labelKey, { n: pts }));
}
function checkStunts(game, prev, dt) {
  const s = game.state, st = game.stunt;
  if (s.onGround) return;
  st.rollAcc += Math.abs(wrapAngle(s.roll - prev.roll));
  if (st.rollAcc >= Math.PI * 2) {
    st.rollAcc -= Math.PI * 2;
    SAVE.stats.rolls++;
    stuntPoints(game, 300, 'stunt_roll');
  }
  st.pitchAcc += Math.abs(s.pitch - prev.pitch);
  if (st.pitchAcc >= Math.PI * 2) {
    st.pitchAcc -= Math.PI * 2;
    SAVE.stats.loops++;
    stuntPoints(game, 400, 'stunt_loop');
  }
  if (Math.abs(wrapAngle(s.roll)) > 2.5) {
    st.invertedAcc += dt;
    if (st.invertedAcc >= 2) { st.invertedAcc = 0; stuntPoints(game, 200, 'stunt_inverted'); }
  } else st.invertedAcc = 0;
  st.lowCooldown -= dt; st.nearCooldown -= dt;
  if (s.agl < 26 && s.airspeed > 40) {
    st.lowTimer += dt;
    if (st.lowTimer > 1.6 && st.lowCooldown <= 0) {
      st.lowTimer = 0; st.lowCooldown = 6;
      stuntPoints(game, 250, 'stunt_lowpass');
    }
  } else st.lowTimer = 0;
  if (s.vspeed < -17) st.diveArmed = true;
  if (st.diveArmed && s.vspeed > 1 && s.agl > 40) {
    st.diveArmed = false;
    stuntPoints(game, 220, 'stunt_dive');
  }
  if (st.nearCooldown <= 0) {
    for (const ob of game.world.obstacles) {
      const pos = game.world.obstaclePos(ob, renderer.time);
      const d = Math.hypot(s.x - pos.x, s.y - pos.y, s.z - pos.z);
      if (d < ob.r + 17 && d > ob.r + 2) {
        st.nearCooldown = 5;
        stuntPoints(game, 180, 'stunt_nearmiss');
        break;
      }
    }
  }
}
function updateGhost(game, dt) {
  const s = game.state;
  game.ghostTimer += dt;
  if (game.ghostTimer >= 0.2 && game.started) {
    game.ghostTimer = 0;
    game.ghostRec.push([Math.round(s.x * 10) / 10, Math.round(s.y * 10) / 10,
      Math.round(s.z * 10) / 10, Math.round(s.heading * 1000) / 1000,
      Math.round(s.pitch * 1000) / 1000, Math.round(s.roll * 1000) / 1000]);
  }
  if (game.ghost && game.ghost.pts.length > 1) {
    const idx = game.elapsed / game.ghost.dt;
    const i0 = Math.floor(idx), i1 = Math.min(i0 + 1, game.ghost.pts.length - 1);
    if (i0 < game.ghost.pts.length) {
      const a = game.ghost.pts[i0], b = game.ghost.pts[i1];
      const k = idx - i0;
      game.ghostPos = {
        x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k,
        heading: a[3], pitch: a[4], roll: a[5],
      };
    } else game.ghostPos = null;
  }
}

/* ---------------- settlement ---------------- */
function settle(game, success) {
  if (game.finished) return;
  game.finished = true;
  const s = game.state;
  AudioSys.stopEngine();
  const stats = SAVE.stats;
  stats.flightSec += game.elapsed;
  stats.distanceKm += game.distanceM / 1000;
  stats.maxAlt = Math.max(stats.maxAlt, game.maxAlt);
  stats.maxSpeedKmh = Math.max(stats.maxSpeedKmh, game.maxSpeedKmh);
  if (game.plane.glider && game.elapsed >= 180) SAVE.flags.glide3min = true;

  const levelBefore = pilotLevel();
  let stars = 0, xp = 10, newBest = false, note = '';
  const smoothness = game.smoothN ? clamp(1 - (game.smoothAcc / game.smoothN) / 1.15, 0, 1) : 0.5;
  const fuelFrac = s.fuel / game.plane.fuel;

  if (!success) {
    xp = Math.round(6 + game.nextRing * 3 + game.starsCollected * 2);
    note = t('crash_' + (s.crashReason === 'damage' ? 'hard' : (s.crashReason || 'terrain')));
    AudioSys.fail();
  } else if (game.mode === 'route' || game.mode === 'daily') {
    const par = game.mode === 'daily' ? 230 : game.route.par;
    const timeScore = clamp(par / Math.max(game.elapsed, 1), 0, 1.25);
    const quality = timeScore * 0.45 + smoothness * 0.25 + fuelFrac * 0.15 + (1 - s.damage / 100) * 0.15;
    stars = quality > 0.82 ? 3 : quality > 0.58 ? 2 : 1;
    xp = Math.round(40 + stars * 35 + game.rings.length * 4);
    if (game.mode === 'route') {
      stats.routesDone++;
      const prevStars = SAVE.routeStars[game.route.id] || 0;
      if (stars > prevStars) SAVE.routeStars[game.route.id] = stars;
      if (!SAVE.routeBest[game.route.id] || game.elapsed < SAVE.routeBest[game.route.id]) {
        SAVE.routeBest[game.route.id] = Math.round(game.elapsed * 10) / 10;
        newBest = true;
      }
    } else {
      stats.dailiesDone++;
      const key = todayStr();
      if (!SAVE.dailyBest[key] || game.elapsed < SAVE.dailyBest[key]) {
        SAVE.dailyBest[key] = Math.round(game.elapsed * 10) / 10;
        newBest = true;
      }
    }
    AudioSys.success();
  } else if (game.mode === 'race') {
    stats.racesDone++;
    const prevBest = SAVE.raceBest[game.map.id];
    if (!prevBest || game.elapsed < prevBest) {
      SAVE.raceBest[game.map.id] = Math.round(game.elapsed * 10) / 10;
      SAVE.ghosts[game.map.id] = { dt: 0.2, pts: game.ghostRec };
      newBest = true;
      if (prevBest) SAVE.flags.ghostBeat = true;
    }
    stars = newBest ? 3 : 2;
    xp = Math.round(45 + (newBest ? 40 : 10));
    AudioSys.success();
  } else if (game.mode === 'free') {
    xp = Math.round(15 + game.starsCollected * 9 + game.elapsed / 12);
    stars = game.starsCollected >= 18 ? 3 : game.starsCollected >= 8 ? 2 : game.starsCollected > 0 ? 1 : 0;
    AudioSys.success();
  } else if (game.mode === 'stunt') {
    if (game.score > stats.bestStunt) { stats.bestStunt = game.score; newBest = true; }
    stars = game.score >= 4200 ? 3 : game.score >= 2000 ? 2 : game.score > 0 ? 1 : 0;
    xp = Math.round(25 + game.score / 45);
    AudioSys.success();
  }

  const xpResult = addXp(xp);
  const newly = checkAchievements();
  persistSave();
  newly.forEach((ach, i) => {
    setTimeout(() => { toast('🏆 ' + t('ach_unlocked', { name: L(ach.name) })); AudioSys.achievement(); }, 500 + i * 900);
  });

  /* result overlay */
  const titleKey = !success ? 'result_crash'
    : game.mode === 'race' ? 'result_race'
    : game.mode === 'daily' ? 'result_daily'
    : game.mode === 'free' ? 'result_free'
    : game.mode === 'stunt' ? 'result_stunt' : 'result_success';
  document.getElementById('result-title').textContent = t(titleKey);
  let starsHtmlStr = '';
  for (let i = 0; i < 3; i++) starsHtmlStr += i < stars ? '★' : '<span class="dim">★</span>';
  document.getElementById('result-stars').innerHTML = starsHtmlStr;
  const rows = [[t('result_time'), fmtTime(game.elapsed)]];
  if (game.rings.length) rows.push([game.mode === 'race' ? t('hud_checkpoint') : t('result_rings'),
    Math.min(game.nextRing, game.rings.length) + ' / ' + game.rings.length]);
  if (game.mode === 'free') rows.push([t('result_stars_collected'), game.starsCollected]);
  if (game.mode === 'stunt') rows.push([t('result_score'), game.score]);
  rows.push([t('result_smooth'), Math.round(smoothness * 100) + '%']);
  rows.push([t('result_fuel'), Math.round(fuelFrac * 100) + '%']);
  rows.push([t('result_damage'), Math.round(s.damage) + '%']);
  if (newBest) rows.push([t('result_best'), '🏆 ' + t('result_new_best')]);
  let html = '<table class="kv-table">' +
    rows.map(r => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') + '</table>';
  if (note) html += '<p class="result-note">' + esc(note) + '</p>';
  html += '<p class="unlock-note">' + t('result_xp', { n: xpResult.gained }) + '</p>';
  if (xpResult.levelUp) {
    html += '<p class="unlock-note">🦅 ' + t('result_levelup', { n: xpResult.level }) + '</p>';
    PLANES.filter(p => p.unlockLv > levelBefore && p.unlockLv <= xpResult.level)
      .forEach(p => { html += '<p class="unlock-note">🛩️ ' + t('result_unlock_plane', { name: L(p.name) }) + '</p>'; });
    MAPS.filter(m => m.unlockLv > levelBefore && m.unlockLv <= xpResult.level)
      .forEach(m => { html += '<p class="unlock-note">🗺️ ' + t('result_unlock_map', { name: L(m.name) }) + '</p>'; });
    AudioSys.levelUp();
  }
  document.getElementById('result-body').innerHTML = html;
  applyI18n(document.getElementById('result-overlay'));
  const nextBtn = document.getElementById('btn-next');
  nextBtn.style.display = (game.mode === 'route' && game.route.index < 5) ? '' : 'none';
  document.getElementById('briefing').classList.add('hidden');
  setTimeout(() => document.getElementById('result-overlay').classList.remove('hidden'), success ? 350 : 900);
  game.result = { success, stars, xp, newBest, smoothness };
}

/* ---------------- camera & rendering ---------------- */
function cameraBasis(F, rollAngle) {
  let upRef = { x: 0, y: 1, z: 0 };
  if (Math.abs(F.y) > 0.94) upRef = { x: 0, y: 0, z: F.y > 0 ? -1 : 1 };
  let R = {
    x: upRef.y * F.z - upRef.z * F.y,
    y: upRef.z * F.x - upRef.x * F.z,
    z: upRef.x * F.y - upRef.y * F.x,
  };
  const rl = Math.hypot(R.x, R.y, R.z) || 1;
  R = { x: R.x / rl, y: R.y / rl, z: R.z / rl };
  let U = {
    x: F.y * R.z - F.z * R.y,
    y: F.z * R.x - F.x * R.z,
    z: F.x * R.y - F.y * R.x,
  };
  if (rollAngle) {
    const cr = Math.cos(rollAngle), sr = Math.sin(rollAngle);
    const R2 = { x: R.x * cr - U.x * sr, y: R.y * cr - U.y * sr, z: R.z * cr - U.z * sr };
    const U2 = { x: U.x * cr + R.x * sr, y: U.y * cr + R.y * sr, z: U.z * cr + R.z * sr };
    R = R2; U = U2;
  }
  return { R, U };
}
function normalize(v) {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
}
function computeView(game, dt) {
  const s = game.state;
  const shakeAmp = SAVE.settings.shake ? (s.buffet * 0.5 + game.map.turb * 0.06) : 0;
  const shake = {
    x: Math.sin(renderer.time * 31) * shakeAmp * 0.35,
    y: Math.cos(renderer.time * 37) * shakeAmp * 0.35,
  };
  let pos, F, rollAngle = 0, fov = 1.12;
  if (App.viewMode === 'cockpit') {
    const b = basis(s);
    pos = { x: s.x + b.F.x * 0.4 + b.U.x * 0.95, y: s.y + b.F.y * 0.4 + b.U.y * 0.95, z: s.z + b.F.z * 0.4 + b.U.z * 0.95 };
    F = b.F; rollAngle = 0; /* basis already rolled via F? apply roll */
    const cb = cameraBasis(F, s.roll);
    return { pos, F, R: cb.R, U: cb.U, fov: 1.18, heading: s.heading };
  } else if (App.viewMode === 'top') {
    pos = { x: s.x, y: s.y + 300, z: s.z - 40 };
    F = normalize({ x: 0, y: -1, z: 0.14 });
    const cb = cameraBasis(F, 0);
    return { pos, F, R: cb.R, U: cb.U, fov: 1.05, heading: 0 };
  }
  /* chase: smooth-follow behind heading */
  const back = 16.5, up = 4.3;
  const desired = {
    x: s.x - Math.sin(s.heading) * back,
    y: s.y + up - Math.sin(s.pitch) * 6,
    z: s.z - Math.cos(s.heading) * back,
  };
  const groundAtCam = game.world.groundY(desired.x, desired.z) + 2.2;
  desired.y = Math.max(desired.y, groundAtCam);
  if (!App.camPos || dt === 0) App.camPos = desired;
  else {
    const k = Math.min(1, dt * 5.5);
    App.camPos.x += (desired.x - App.camPos.x) * k;
    App.camPos.y += (desired.y - App.camPos.y) * k;
    App.camPos.z += (desired.z - App.camPos.z) * k;
  }
  pos = { x: App.camPos.x + shake.x, y: App.camPos.y + shake.y, z: App.camPos.z };
  const look = {
    x: s.x + Math.sin(s.heading) * 34,
    y: s.y + Math.sin(s.pitch) * 20 + 1.2,
    z: s.z + Math.cos(s.heading) * 34,
  };
  F = normalize({ x: look.x - pos.x, y: look.y - pos.y, z: look.z - pos.z });
  rollAngle = wrapAngle(s.roll) * 0.38;
  const cb = cameraBasis(F, rollAngle);
  return { pos, F, R: cb.R, U: cb.U, fov, heading: Math.atan2(F.x, F.z) };
}

function renderScene(game, dt, withHud) {
  const quality = SAVE.settings.quality;
  const view = computeView(game, dt);
  renderer.setView(view);
  renderer.drawSky(game.map, renderer.time);
  renderer.drawTerrain(game.world, quality);
  renderer.drawRunway(game.world, game.targetIsRunway);
  if (game.rings.length) renderer.drawRings(game.rings, game.nextRing, renderer.time);
  if (game.stars.length) renderer.drawStars(game.stars, renderer.time);
  const props = renderer.collectProps(game.world, renderer.time);
  for (const prop of props) renderer.drawProp(game.world, prop, renderer.time);
  if (game.ghostPos) {
    const ghostState = {
      plane: game.plane, x: game.ghostPos.x, y: game.ghostPos.y, z: game.ghostPos.z,
      heading: game.ghostPos.heading, pitch: game.ghostPos.pitch, roll: game.ghostPos.roll,
      throttle: 0.7, gearDown: false,
    };
    renderer.drawPlane(ghostState, { ghost: true });
  }
  renderer.drawClouds(game.world, quality);
  if (App.viewMode === 'cockpit' && withHud) renderer.drawCockpit(game.state);
  else renderer.drawPlane(game.state, {});
  renderer.drawParticles(dt);
  renderer.drawWeatherFx(game.map, game.state, quality);
  if (withHud) drawHUD(renderer, game);
}

/* menu backdrop: demo plane circling the dawn isles */
function renderMenuBackdrop(dt) {
  if (!App.menuWorld) {
    App.menuWorld = new World(MAPS[0]);
    App.menuGame = {
      mode: 'route', plane: PLANES[0], map: MAPS[0], world: App.menuWorld,
      rings: [], stars: [], nextRing: 0, target: null, targetIsRunway: false,
      state: null, ghostPos: null, messages: [],
    };
    App.menuGame.state = newFlightState(PLANES[0], { x: 0, y: 280, z: 0, heading: 0, onGround: false });
  }
  const g = App.menuGame, s = g.state;
  const tNow = renderer.time;
  const ang = tNow * 0.045;
  const R = 1050;
  s.x = Math.cos(ang) * R; s.z = Math.sin(ang) * R;
  s.y = 300 + Math.sin(tNow * 0.24) * 36;
  s.heading = Math.atan2(-Math.sin(ang), Math.cos(ang)) + Math.PI;
  s.heading = Math.atan2(Math.cos(ang + Math.PI / 2) * 1, Math.sin(ang + Math.PI / 2));
  /* tangent heading for counter-clockwise circle */
  const vx = -Math.sin(ang), vz = Math.cos(ang);
  s.heading = Math.atan2(vx, vz);
  s.pitch = Math.cos(tNow * 0.24) * 0.05;
  s.roll = 0.34;
  s.throttle = 0.72; s.airspeed = 47; s.gearDown = false;
  const camAng = ang + 2.5;
  const camPos = {
    x: Math.cos(camAng) * (R + 260), y: 380 + Math.sin(tNow * 0.13) * 50,
    z: Math.sin(camAng) * (R + 260),
  };
  const F = normalize({ x: s.x * 0.55 - camPos.x, y: 190 - camPos.y, z: s.z * 0.55 - camPos.z });
  const cb = cameraBasis(F, 0);
  renderer.setView({ pos: camPos, F, R: cb.R, U: cb.U, fov: 1.08, heading: Math.atan2(F.x, F.z) });
  renderer.drawSky(g.map, tNow);
  renderer.drawTerrain(g.world, SAVE.settings.quality);
  renderer.drawRunway(g.world, false);
  const props = renderer.collectProps(g.world, tNow);
  for (const prop of props) renderer.drawProp(g.world, prop, tNow);
  renderer.drawClouds(g.world, SAVE.settings.quality);
  renderer.drawPlane(s, {});
}

/* ---------------- autopilot (test / demo assist) ---------------- */
function autopilotInput(game) {
  const s = game.state;
  const rw = game.world.runway;
  let target, desiredSpeed = 47, landing = false;
  if (game.rings.length && game.nextRing < game.rings.length) {
    target = game.rings[game.nextRing];
  } else {
    landing = true;
    const sh = Math.sin(rw.heading), ch = Math.cos(rw.heading);
    const along = (s.x - rw.x) * sh + (s.z - rw.z) * ch;
    const across = (s.x - rw.x) * ch - (s.z - rw.z) * sh;
    if (along < -1500 || Math.abs(across) > 300) {
      target = { x: rw.x - sh * 1700, y: rw.y + 200, z: rw.z - ch * 1700 };
      desiredSpeed = 44;
    } else if (Math.abs(across) > 70 && along > -900) {
      /* not aligned: stay high, rejoin the approach gate */
      target = { x: rw.x - sh * 1150, y: rw.y + 150, z: rw.z - ch * 1150 };
      desiredSpeed = 40;
    } else if (along < -420) {
      target = { x: rw.x - sh * 430, y: rw.y + 58, z: rw.z - ch * 430 };
      desiredSpeed = 34;
    } else {
      target = { x: rw.x - sh * 150, y: rw.y + 2, z: rw.z - ch * 150 };
      desiredSpeed = 28.5;
    }
    if (s.plane.gear === 'wheel' && !s.gearDown) { s.gearDown = true; s.gearTransit = 1; }
    s.flapsTarget = along < -300 ? 0.6 : 1;
  }
  if (s.onGround) {
    const gs = Math.hypot(s.vx, s.vz);
    if (landing && game.nextRing >= game.rings.length) {
      return { pitch: 0, roll: 0, throttleSet: 0, brake: true, sensitivity: 1 };
    }
    return {
      pitch: gs > planeStallSpeed(s.plane) * 1.04 ? 0.75 : 0,
      roll: 0, throttleSet: 1, brake: false, sensitivity: 1,
    };
  }
  let bearing = Math.atan2(target.x - s.x, target.z - s.z);
  if (landing && !s.onGround) {
    const sh2 = Math.sin(rw.heading), ch2 = Math.cos(rw.heading);
    const along2 = (s.x - rw.x) * sh2 + (s.z - rw.z) * ch2;
    const across2 = (s.x - rw.x) * ch2 - (s.z - rw.z) * sh2;
    if (along2 > -950 && Math.abs(across2) <= 300) {
      /* final: fly the runway heading with cross-track correction */
      bearing = rw.heading + clamp(-across2 * 0.0045, -0.55, 0.55);
    }
  }
  const headErr = wrapAngle(bearing - s.heading);
  const distH = Math.hypot(target.x - s.x, target.z - s.z);
  let desiredPitch = clamp(Math.atan2(target.y - s.y, Math.max(distH, 60)), -0.32, 0.3);
  if (landing) desiredPitch = clamp(desiredPitch, -0.15, 0.22);
  if (landing && s.agl < 20) desiredPitch = Math.max(desiredPitch, -0.015); /* flare */
  const desiredRoll = clamp(headErr * 1.55, -0.9, 0.9);
  const rollInput = clamp((desiredRoll - wrapAngle(s.roll)) * 2.4, -1, 1);
  let pitchInput = clamp((desiredPitch - s.pitch) * 2.6 + clamp((target.y - s.y) * 0.0016, -0.25, 0.25), -1, 1);
  if (landing && s.agl < 70 && s.vy < -3.1) {
    pitchInput = clamp(pitchInput + (-3.1 - s.vy) * 0.24, -1, 1); /* sink guard */
  }
  let throttleSet = clamp(0.6 + (desiredSpeed - s.airspeed) * 0.07 + Math.max(0, desiredPitch) * 0.9, 0.05, 1);
  if (landing && s.agl < 14 && s.airspeed > 27) throttleSet = Math.min(throttleSet, 0.14);
  return { pitch: pitchInput, roll: rollInput, throttleSet, brake: false, sensitivity: 1 };
}

/* ---------------- screenshot staging ---------------- */
function setupShot(n) {
  App.shot = n;
  const freeze = (game, setup) => {
    App.game = game;
    setup(game);
    App.camPos = null;
    game.objectiveTitle = objectiveTitle(game);
    updateTarget(game);
    renderer.time = 12.9;
    window.__ready = true;
  };
  if (n === 1) {
    const game = buildGame('route', 'trainer', 'isles', 'isles-3');
    freeze(game, g => {
      /* pick the ring with the most land in the view cone ahead */
      let bestIdx = 2, bestScore = -1;
      g.rings.forEach((r, i) => {
        let score = 0;
        const px0 = r.x - Math.sin(r.heading) * 205, pz0 = r.z - Math.cos(r.heading) * 205;
        for (let d = 150; d <= 1900; d += 170) {
          for (const side of [-420, -210, 0, 210, 420]) {
            const px = px0 + Math.sin(r.heading) * d + Math.cos(r.heading) * side;
            const pz = pz0 + Math.cos(r.heading) * d - Math.sin(r.heading) * side;
            const hgt = g.world.height(px, pz);
            if (hgt > 10) score += Math.min(hgt, 90) / 30;
          }
        }
        if (score > bestScore) { bestScore = score; bestIdx = i; }
      });
      const ring = g.rings[bestIdx];
      g.nextRing = bestIdx;
      const s = g.state;
      s.onGround = false;
      s.x = ring.x - Math.sin(ring.heading) * 205;
      s.z = ring.z - Math.cos(ring.heading) * 205;
      s.y = Math.max(ring.y - 16, g.world.groundY(s.x, s.z) + 85);
      s.heading = ring.heading; s.pitch = 0.03; s.roll = 0.12;
      s.vx = Math.sin(s.heading) * 44; s.vz = Math.cos(s.heading) * 44; s.vy = 1.2; s.vspeed = 1.2;
      s.throttle = 0.72; s.gearDown = false; s.airspeed = 44; s.agl = s.y - g.world.groundY(s.x, s.z);
      g.elapsed = 26.4 + bestIdx * 31;
    });
  } else if (n === 2) {
    const game = buildGame('route', 'biplane', 'canyon', 'canyon-4');
    freeze(game, g => {
      const ring = g.rings[3];
      g.nextRing = 3;
      const s = g.state;
      s.onGround = false;
      s.x = ring.x - Math.sin(ring.heading) * 175;
      s.z = ring.z - Math.cos(ring.heading) * 175;
      s.y = g.world.groundY(s.x, s.z) + 36;
      s.heading = ring.heading; s.pitch = -0.06; s.roll = -0.42;
      s.vx = Math.sin(s.heading) * 55; s.vz = Math.cos(s.heading) * 55; s.vy = -5.2; s.vspeed = -5.2;
      s.throttle = 0.85; s.airspeed = 55; s.agl = s.y - g.world.groundY(s.x, s.z);
      g.elapsed = 96.8;
    });
  } else if (n === 3) {
    App.game = null;
    App.sel = { mode: 'route', planeId: 'trainer', mapId: 'isles', routeId: 'isles-1' };
    App.goto('fly');
    window.__ready = true;
  } else if (n === 4) {
    const game = buildGame('route', 'night', 'harbor', 'harbor-2');
    freeze(game, g => {
      g.nextRing = g.rings.length;
      const rw = g.world.runway, s = g.state;
      s.onGround = false;
      s.x = rw.x - Math.sin(rw.heading) * 520;
      s.z = rw.z - Math.cos(rw.heading) * 520;
      s.y = rw.y + 74;
      s.heading = rw.heading; s.pitch = -0.045; s.roll = 0.05;
      s.vx = Math.sin(s.heading) * 33; s.vz = Math.cos(s.heading) * 33; s.vy = -2.4; s.vspeed = -2.4;
      s.throttle = 0.34; s.gearDown = true; s.flaps = 1; s.flapsTarget = 1;
      s.airspeed = 33; s.agl = s.y - g.world.groundY(s.x, s.z);
      g.elapsed = 158.2;
    });
  }
  if (n !== 3) App.hideMenus();
}

/* ---------------- boot & main loop ---------------- */
function boot() {
  loadSave();
  setLang(SAVE.settings.lang || 'zh');
  AudioSys.setVolume(SAVE.settings.volume);
  AudioSys.setMuted(!!SAVE.settings.muted);
  App.sel.mode = SAVE.lastMode || 'route';
  App.sel.planeId = SAVE.lastPlane || 'trainer';
  App.sel.mapId = SAVE.lastMap || 'isles';
  App.sel.routeId = SAVE.lastRoute || 'isles-1';
  if (planeById(App.sel.planeId).unlockLv > pilotLevel()) App.sel.planeId = 'trainer';
  if (mapById(App.sel.mapId).unlockLv > pilotLevel()) { App.sel.mapId = 'isles'; App.sel.routeId = 'isles-1'; }
  Menus.init(App);
  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());
  document.querySelectorAll('#topnav button').forEach(btn => {
    btn.onclick = () => { AudioSys.click(); App.goto(btn.getAttribute('data-nav')); };
  });
  document.getElementById('lang-btn').textContent = SAVE.settings.lang === 'zh' ? 'EN' : '中文';
  document.getElementById('lang-btn').onclick = () => {
    App.setLanguage(SAVE.settings.lang === 'zh' ? 'en' : 'zh');
  };
  const soundBtn = document.getElementById('sound-btn');
  soundBtn.textContent = SAVE.settings.muted ? '🔇' : '🔊';
  soundBtn.onclick = () => {
    SAVE.settings.muted = !SAVE.settings.muted;
    AudioSys.setMuted(SAVE.settings.muted);
    soundBtn.textContent = SAVE.settings.muted ? '🔇' : '🔊';
    persistSave();
  };
  document.getElementById('btn-resume').onclick = () => togglePause();
  document.getElementById('btn-restart').onclick = () => restartFlight();
  document.getElementById('btn-quit').onclick = () => {
    if (App.game && App.game.mode === 'free' && !App.game.finished) {
      document.getElementById('pause-overlay').classList.add('hidden');
      App.paused = false;
      settle(App.game, true);
    } else quitToMenu();
  };
  document.getElementById('btn-again').onclick = () => restartFlight();
  document.getElementById('btn-result-menu').onclick = () => quitToMenu();
  document.getElementById('btn-next').onclick = () => {
    const game = App.game;
    if (game && game.route && game.route.index < 5) {
      const next = routesOfMap(game.map.id)[game.route.index + 1];
      App.sel.routeId = next.id;
      startFlight('route', game.plane.id, game.map.id, next.id);
    }
  };
  applyI18n(document);
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  if (shot) {
    setupShot(parseInt(shot, 10));
  } else {
    App.goto('home');
  }
  requestAnimationFrame(frame);
}

let lastFrame = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;
  renderer.time += dt;
  const game = App.game;
  if (game && !App.shot) {
    if (!App.paused && !game.finished) {
      accumulator += dt;
      const step = 1 / 120;
      let guard = 0;
      while (accumulator >= step && guard++ < 40) {
        stepGame(game, step, readInput());
        accumulator -= step;
        if (game.finished) break;
      }
      if (game.state.damage > 55 && Math.random() < dt * 14) {
        renderer.spawnParticles('smoke', game.state, 1);
      }
    }
    AudioSys.updateEngine(game.state.throttle, game.state.airspeed,
      !game.plane.prop, !App.paused && !game.finished);
    renderScene(game, App.paused ? 0 : dt, true);
  } else if (game && App.shot) {
    renderScene(game, 0, true);
  } else {
    renderMenuBackdrop(dt);
  }
}

/* test hooks: drive the real simulation headlessly */
window.__game = {
  app: App, renderer,
  startFlight, buildGame, stepGame, autopilotInput, settle,
  simAutopilot(seconds) {
    const game = App.game;
    const step = 1 / 120;
    let t = 0;
    while (t < seconds && !game.finished) {
      renderer.time += step;
      stepGame(game, step, autopilotInput(game));
      t += step;
    }
    const s = game.state;
    return {
      finished: game.finished, elapsed: game.elapsed, nextRing: game.nextRing,
      rings: game.rings.length, crashed: s.crashed, crashReason: s.crashReason,
      damage: s.damage, onGround: s.onGround, airspeed: s.airspeed,
      x: s.x, y: s.y, z: s.z, result: game.result || null,
    };
  },
  simInput(seconds, input) {
    const game = App.game;
    const step = 1 / 120;
    let t = 0;
    while (t < seconds && !game.finished) {
      renderer.time += step;
      stepGame(game, step, Object.assign({ pitch: 0, roll: 0, sensitivity: 1 }, input));
      t += step;
    }
    const s = game.state;
    return { finished: game.finished, crashed: s.crashed, crashReason: s.crashReason,
      x: s.x, y: s.y, z: s.z, airspeed: s.airspeed, vy: s.vy, heading: s.heading,
      roll: s.roll, pitch: s.pitch, stalled: s.stalled, fuel: s.fuel, damage: s.damage,
      onGround: s.onGround, agl: s.agl, score: game.score, starsCollected: game.starsCollected };
  },
};

boot();
