/* Skyward Courier — menu screens: home, fly setup, hangar codex,
   maps & routes, achievements, stats, settings, tutorial.
   Plane/map previews are procedural mini-canvases. */
'use strict';

function el(html) {
  const d = document.createElement('div');
  d.innerHTML = html.trim();
  return d.firstElementChild;
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* side-profile aircraft portrait for cards */
function drawPlanePortrait(canvas, plane, map) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width = 360, h = canvas.height = 150;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  const sky = map ? map.sky : ['#7ec8f7', '#cfeefb', '#fff3d6'];
  g.addColorStop(0, sky[0]); g.addColorStop(0.7, sky[1]); g.addColorStop(1, sky[2]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  /* distant hills + clouds */
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const [cx, cy, r] of [[60, 34, 22], [290, 26, 28], [190, 44, 16]]) {
    ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.7, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = map && map.night ? 'rgba(30,60,80,0.9)' : 'rgba(88,179,104,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 30) ctx.lineTo(x, h - 16 - Math.sin(x * 0.03 + plane.id.length) * 12);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  /* aircraft side view, nose right */
  const cy = h * 0.52, L = plane.id === 'cargo' ? 250 : 225;
  const x0 = w / 2 - L / 2, x1 = w / 2 + L / 2;
  ctx.save();
  ctx.translate(0, Math.sin(plane.id.length * 3) * 3);
  /* far wing */
  ctx.fillStyle = shade(plane.colors.wing, 0.75);
  ctx.beginPath();
  ctx.moveTo(w / 2 + 6, cy + 4); ctx.lineTo(w / 2 - 52, cy + 34); ctx.lineTo(w / 2 - 30, cy + 38); ctx.lineTo(w / 2 + 26, cy + 8);
  ctx.closePath(); ctx.fill();
  if (plane.biplane) {
    ctx.fillStyle = shade(plane.colors.wing, 0.85);
    ctx.beginPath();
    ctx.moveTo(w / 2 + 16, cy - 26); ctx.lineTo(w / 2 - 40, cy - 2); ctx.lineTo(w / 2 - 22, cy + 2); ctx.lineTo(w / 2 + 34, cy - 20);
    ctx.closePath(); ctx.fill();
  }
  /* fuselage */
  ctx.fillStyle = plane.colors.body;
  ctx.beginPath();
  ctx.moveTo(x0, cy - 4);
  ctx.quadraticCurveTo(x0 + L * 0.3, cy - 17, x0 + L * 0.62, cy - 15);
  ctx.quadraticCurveTo(x1 - 8, cy - 12, x1, cy - 1);
  ctx.quadraticCurveTo(x1 - 4, cy + 10, x0 + L * 0.6, cy + 13);
  ctx.quadraticCurveTo(x0 + L * 0.25, cy + 12, x0, cy + 6);
  ctx.closePath(); ctx.fill();
  /* cheatline */
  ctx.fillStyle = plane.colors.accent;
  ctx.beginPath();
  ctx.moveTo(x0 + 6, cy + 3);
  ctx.quadraticCurveTo(w / 2, cy + 9, x1 - 12, cy + 2);
  ctx.lineTo(x1 - 14, cy + 8);
  ctx.quadraticCurveTo(w / 2, cy + 14, x0 + 8, cy + 8);
  ctx.closePath(); ctx.fill();
  /* canopy */
  ctx.fillStyle = shade(plane.colors.canopy, 1.3);
  ctx.beginPath();
  ctx.ellipse(w / 2 + L * 0.13, cy - 14, L * 0.11, 10, -0.06, Math.PI, Math.PI * 2);
  ctx.fill();
  /* near wing */
  ctx.fillStyle = plane.colors.wing;
  ctx.beginPath();
  ctx.moveTo(w / 2 + 18, cy + 8); ctx.lineTo(w / 2 - 34, cy + 46); ctx.lineTo(w / 2 - 8, cy + 48); ctx.lineTo(w / 2 + 40, cy + 12);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = plane.colors.accent;
  ctx.beginPath();
  ctx.moveTo(w / 2 - 34, cy + 46); ctx.lineTo(w / 2 - 22, cy + 38); ctx.lineTo(w / 2 - 2, cy + 40); ctx.lineTo(w / 2 - 8, cy + 48);
  ctx.closePath(); ctx.fill();
  /* tail */
  ctx.fillStyle = plane.colors.accent;
  ctx.beginPath();
  ctx.moveTo(x0 + 4, cy - 4); ctx.lineTo(x0 + 34, cy - 34); ctx.lineTo(x0 + 52, cy - 32); ctx.lineTo(x0 + 40, cy - 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(plane.colors.wing, 0.9);
  ctx.beginPath();
  ctx.moveTo(x0 + 2, cy + 4); ctx.lineTo(x0 - 16, cy + 20); ctx.lineTo(x0 + 4, cy + 22); ctx.lineTo(x0 + 26, cy + 8);
  ctx.closePath(); ctx.fill();
  /* gear / floats */
  if (plane.gear === 'float') {
    ctx.fillStyle = shade(plane.colors.accent, 0.92);
    ctx.beginPath(); ctx.roundRect(w / 2 - 62, cy + 34, 150, 11, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(40,50,60,0.8)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 30, cy + 12); ctx.lineTo(w / 2 - 42, cy + 34);
    ctx.moveTo(w / 2 + 42, cy + 12); ctx.lineTo(w / 2 + 34, cy + 34);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(40,50,60,0.85)'; ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(w / 2 + 8, cy + 12); ctx.lineTo(w / 2 + 2, cy + 34);
    ctx.moveTo(w / 2 + 34, cy + 12); ctx.lineTo(w / 2 + 40, cy + 34);
    ctx.stroke();
    ctx.fillStyle = '#22262b';
    for (const wx of [w / 2 + 2, w / 2 + 40]) { ctx.beginPath(); ctx.arc(wx, cy + 38, 8, 0, Math.PI * 2); ctx.fill(); }
  }
  /* prop */
  if (plane.prop) {
    ctx.strokeStyle = 'rgba(50,55,65,0.85)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1 + 3, cy - 34); ctx.lineTo(x1 + 3, cy + 32);
    ctx.stroke();
    ctx.fillStyle = plane.colors.accent;
    ctx.beginPath(); ctx.arc(x1 + 3, cy - 1, 6, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255,140,60,0.75)';
    ctx.beginPath();
    ctx.moveTo(x0 - 2, cy - 2); ctx.lineTo(x0 - 34, cy + 3); ctx.lineTo(x0 - 2, cy + 7);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/* top-down terrain thumbnail for map cards */
function drawMapThumb(canvas, map) {
  const world = new World(map);
  const cells = 72, ch = 44;
  const off = document.createElement('canvas');
  off.width = cells; off.height = ch;
  const octx = off.getContext('2d');
  const img = octx.createImageData(cells, ch);
  const pal = map.palette;
  for (let j = 0; j < ch; j++) {
    for (let i = 0; i < cells; i++) {
      const wx = (i / cells - 0.5) * 6400, wz = (0.5 - j / ch) * 6400;
      const hgt = world.height(wx, wz);
      let c;
      if (hgt < map.waterY - 4) c = hexRgb(pal.deep);
      else if (hgt < map.waterY + 1.5) c = hexRgb(pal.shallow);
      else if (hgt < map.waterY + 7) c = hexRgb(pal.sand);
      else if (hgt < map.waterY + map.amp * 0.34) c = hexRgb(pal.grass);
      else if (hgt < map.waterY + map.amp * 0.62) c = hexRgb(pal.forest);
      else if (hgt < map.waterY + map.amp * 0.85) c = hexRgb(pal.rock);
      else c = hexRgb(pal.snow);
      if (map.night) c = c.map(v => v * 0.62);
      const idx = (j * cells + i) * 4;
      img.data[idx] = c[0]; img.data[idx + 1] = c[1]; img.data[idx + 2] = c[2]; img.data[idx + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  canvas.width = 360; canvas.height = 150;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(off, 0, 0, 360, 150);
  /* runway marker */
  const rx = (world.runway.x / 6400 + 0.5) * 360, ry = (0.5 - world.runway.z / 6400) * 150;
  ctx.save();
  ctx.translate(rx, ry); ctx.rotate(world.runway.heading);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-2.4, -13, 4.8, 26);
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(map.night ? '🌙' : map.weather === 'rain' ? '🌧️' : map.weather === 'snow' ? '❄️' : '☀️', 10, 22);
}

function planeStatBars(plane) {
  const speed = clamp(planeTopSpeed(plane) / 95, 0.08, 1);
  const lift = clamp(plane.clMax / 1.85, 0.08, 1);
  const agility = clamp(plane.rollRate / 3.4, 0.08, 1);
  const range = clamp(plane.fuel / 420, 0.08, 1);
  const row = (label, v) =>
    '<div class="stat-row"><span class="lbl">' + label + '</span>' +
    '<span class="stat-bar"><i style="width:' + Math.round(v * 100) + '%"></i></span></div>';
  return '<div class="stat-bars">' +
    row(t('plane_speed'), speed) + row(t('plane_lift'), lift) +
    row(t('plane_agility'), agility) + row(t('plane_range'), range) + '</div>';
}
function starsHtml(n) {
  let s = '';
  for (let i = 0; i < 3; i++) s += i < n ? '★' : '<span style="opacity:.28">★</span>';
  return s;
}
function controlsTableHtml() {
  const rows = [
    ['<kbd>↑</kbd><kbd>↓</kbd> / <kbd>W</kbd><kbd>S</kbd>', t('ctl_pitch')],
    ['<kbd>←</kbd><kbd>→</kbd> / <kbd>A</kbd><kbd>D</kbd>', t('ctl_roll')],
    ['<kbd>Shift</kbd> / <kbd>Ctrl</kbd>', t('ctl_throttle')],
    ['<kbd>Space</kbd>', t('ctl_brake')],
    ['<kbd>F</kbd>', t('ctl_flaps')],
    ['<kbd>G</kbd>', t('ctl_gear')],
    ['<kbd>C</kbd>', t('ctl_view')],
    ['<kbd>P</kbd> / <kbd>Esc</kbd>', t('ctl_pause')],
    ['<kbd>R</kbd>', t('ctl_restart')],
    ['🖱️', t('ctl_mouse')],
  ];
  return '<table>' + rows.map(r => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') + '</table>';
}

const Menus = {
  app: null,
  init(app) { this.app = app; },
  show(name) {
    document.querySelectorAll('#screens .screen').forEach(s => s.classList.add('hidden'));
    const target = document.getElementById('screen-' + name);
    if (target) target.classList.remove('hidden');
    document.querySelectorAll('#topnav button').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-nav') === name);
    });
    this.render(name);
  },
  render(name) {
    const fn = { home: this.renderHome, fly: this.renderFly, hangar: this.renderHangar,
      maps: this.renderMaps, achieve: this.renderAchieve, stats: this.renderStats,
      settings: this.renderSettings, tutorial: this.renderTutorial }[name];
    if (fn) fn.call(this);
    applyI18n(document.getElementById('topbar'));
  },
  pilotChip() {
    const lv = pilotLevel();
    const cur = SAVE.xp - xpForLevel(lv), need = xpForLevel(lv + 1) - xpForLevel(lv);
    document.getElementById('pilot-chip').textContent =
      '🦅 ' + t('pilot_level', { n: lv }) + ' · ' + cur + '/' + need + ' XP · ★ ' + totalRouteStars();
  },

  renderHome() {
    const app = this.app, s = SAVE.stats;
    const root = document.getElementById('screen-home');
    const dailyBest = SAVE.dailyBest[todayStr()];
    root.innerHTML =
      '<div class="hero"><h1>' + t('title') + '</h1>' +
      '<p class="tagline">' + t('tagline') + '</p>' +
      '<div class="hero-stats">' +
      '<div class="hero-stat"><b>' + t('pilot_level', { n: pilotLevel() }) + '</b>' + SAVE.xp + ' XP</div>' +
      '<div class="hero-stat"><b>' + s.flights + '</b>' + t('stat_flights') + '</div>' +
      '<div class="hero-stat"><b>' + (s.flightSec >= 3600 ? t('hours', { n: (s.flightSec / 3600).toFixed(1) }) : t('minutes', { n: Math.round(s.flightSec / 60) })) + '</b>' + t('stat_hours') + '</div>' +
      '<div class="hero-stat"><b>' + s.rings + '</b>' + t('stat_rings') + '</div>' +
      '<div class="hero-stat"><b>★ ' + totalRouteStars() + ' / 108</b>' + t('stat_stars') + '</div>' +
      '</div>' +
      '<div class="btn-row" style="justify-content:center">' +
      '<button class="primary big" id="home-quick">✈ ' + t('quick_fly') + '</button>' +
      '<button class="big" id="home-tutorial">🎓 ' + t('tutorial') + '</button>' +
      '</div></div>' +
      '<button class="daily-banner" id="home-daily"><span class="icon">📅</span><span>' +
      '<span class="name">' + t('daily_route') + ' · ' + todayStr() + '</span>' +
      '<span class="desc" style="display:block">' + t('daily_desc', { date: todayStr() }) +
      (dailyBest ? ' ' + t('daily_best', { time: fmtTime(dailyBest) }) : '') + '</span></span></button>' +
      '<div class="section-title"><h3>' + t('choose_mode') + '</h3></div>' +
      '<div class="grid grid-3" id="home-modes"></div>';
    const modesBox = root.querySelector('#home-modes');
    MODES.forEach(mode => {
      const card = el('<button class="mode-card"><div class="icon">' + mode.icon + '</div>' +
        '<div class="name">' + t(mode.nameKey) + '</div>' +
        '<div class="desc">' + t(mode.descKey) + '</div></button>');
      card.onclick = () => { AudioSys.click(); app.sel.mode = mode.id; app.goto('fly'); };
      modesBox.appendChild(card);
    });
    root.querySelector('#home-quick').onclick = () => { AudioSys.click(); app.quickFly(); };
    root.querySelector('#home-tutorial').onclick = () => { AudioSys.click(); app.goto('tutorial'); };
    root.querySelector('#home-daily').onclick = () => { AudioSys.click(); app.sel.mode = 'daily'; app.goto('fly'); };
    this.pilotChip();
  },

  renderFly() {
    const app = this.app, sel = app.sel;
    const root = document.getElementById('screen-fly');
    const lv = pilotLevel();
    let html = '<h2>✈ ' + t('nav_fly') + '</h2>' +
      '<div class="section-title"><h3>' + t('choose_mode') + '</h3></div>' +
      '<div class="grid" style="grid-template-columns:repeat(5,1fr)" id="fly-modes"></div>' +
      '<div class="section-title"><h3>' + t('choose_plane') + '</h3><span class="hint">' + t('select_hint_plane') + '</span></div>' +
      '<div class="grid grid-4" id="fly-planes"></div>' +
      '<div class="section-title"><h3>' + t('choose_map') + '</h3><span class="hint">' + t('select_hint_map') + '</span></div>' +
      '<div class="grid grid-3" id="fly-maps"></div>';
    if (sel.mode === 'route' || sel.mode === 'race') {
      html += '<div class="section-title"><h3>' + t('choose_route') + '</h3></div><div id="fly-routes"></div>';
    }
    html += '<div class="btn-row"><button class="primary big" id="fly-start">🛫 ' + t('start_flight') + '</button></div>' +
      '<div class="panel" style="margin-top:16px"><h3 style="margin-top:0">' + t('controls_title') + '</h3>' +
      '<div class="controls-table">' + controlsTableHtml() + '</div></div>';
    root.innerHTML = html;

    const modesBox = root.querySelector('#fly-modes');
    MODES.forEach(mode => {
      const card = el('<button class="mode-card' + (sel.mode === mode.id ? ' selected' : '') + '">' +
        '<div class="icon">' + mode.icon + '</div><div class="name">' + t(mode.nameKey) + '</div>' +
        '<div class="desc">' + t(mode.descKey) + '</div></button>');
      card.onclick = () => { AudioSys.click(); sel.mode = mode.id; this.renderFly(); };
      modesBox.appendChild(card);
    });
    const planesBox = root.querySelector('#fly-planes');
    PLANES.forEach(plane => {
      const locked = plane.unlockLv > lv;
      const card = el('<button class="pick-card' + (sel.planeId === plane.id ? ' selected' : '') + (locked ? ' locked' : '') + '">' +
        '<canvas></canvas><div class="name">' + (locked ? '🔒 ' : '') + esc(L(plane.name)) + '</div>' +
        '<div class="sub">' + esc(L(plane.desc)) + '</div>' + planeStatBars(plane) +
        (locked ? '<div class="lock-note">' + t('locked_plane', { n: plane.unlockLv }) + '</div>' : '') + '</button>');
      drawPlanePortrait(card.querySelector('canvas'), plane, mapById(sel.mapId));
      card.onclick = () => { if (locked) return; AudioSys.click(); sel.planeId = plane.id; this.renderFly(); };
      planesBox.appendChild(card);
    });
    const mapsBox = root.querySelector('#fly-maps');
    MAPS.forEach(map => {
      const locked = map.unlockLv > lv;
      const windTxt = map.wind < 3.5 ? t('wind_calm') : map.wind < 7 ? t('wind_mod') : t('wind_strong');
      const card = el('<button class="pick-card' + (sel.mapId === map.id ? ' selected' : '') + (locked ? ' locked' : '') + '">' +
        '<canvas></canvas><div class="name">' + (locked ? '🔒 ' : '') + esc(L(map.name)) + '</div>' +
        '<div class="sub">' + esc(L(map.desc)) + '</div>' +
        '<div class="sub">' + t('map_weather') + '：' + t('weather_' + map.weather) + ' · ' +
        t('map_wind') + '：' + windTxt + ' ' + map.wind + ' m/s · ' + t('map_routes', { n: 6 }) + '</div>' +
        (locked ? '<div class="lock-note">' + t('locked_map', { n: map.unlockLv }) + '</div>' : '') + '</button>');
      drawMapThumb(card.querySelector('canvas'), map);
      card.onclick = () => {
        if (locked) return;
        AudioSys.click(); sel.mapId = map.id;
        const first = routesOfMap(map.id)[0];
        if (routeById(sel.routeId).mapId !== map.id) sel.routeId = first.id;
        this.renderFly();
      };
      mapsBox.appendChild(card);
    });
    const routesBox = root.querySelector('#fly-routes');
    if (routesBox) {
      routesOfMap(sel.mapId).forEach(route => {
        const stars = SAVE.routeStars[route.id] || 0;
        const best = sel.mode === 'race' ? SAVE.raceBest[sel.mapId] : SAVE.routeBest[route.id];
        const row = el('<button class="route-row' + (sel.routeId === route.id ? ' selected' : '') + '">' +
          '<span class="idx">' + (route.index + 1) + '</span>' +
          '<span><span class="rname">' + esc(L(route.name)) + '</span><br>' +
          '<span class="rmeta">' + t('diff_' + route.diff) + ' · ' + t('route_rings', { n: route.rings }) +
          ' · ' + t('route_par', { time: fmtTimeShort(route.par) }) + '</span></span>' +
          (best ? '<span class="rbest">' + t('route_best', { time: fmtTime(best) }) + '</span>' : '') +
          '<span class="rstars">' + starsHtml(stars) + '</span></button>');
        row.onclick = () => { AudioSys.click(); sel.routeId = route.id; this.renderFly(); };
        routesBox.appendChild(row);
      });
    }
    root.querySelector('#fly-start').onclick = () => { AudioSys.click(); app.startSelected(); };
    this.pilotChip();
  },

  renderHangar() {
    const lv = pilotLevel();
    const root = document.getElementById('screen-hangar');
    root.innerHTML = '<h2>🛩️ ' + t('hangar_title') + '</h2><p class="subtitle">' + t('hangar_sub') + '</p>' +
      '<div class="grid grid-2" id="hangar-grid"></div>';
    const grid = root.querySelector('#hangar-grid');
    PLANES.forEach(plane => {
      const locked = plane.unlockLv > lv;
      const stall = Math.round(planeStallSpeed(plane) * 3.6);
      const top = Math.round(planeTopSpeed(plane) * 3.6);
      const card = el('<div class="pick-card' + (locked ? ' locked' : '') + '" style="cursor:default">' +
        '<canvas></canvas><div class="name">' + (locked ? '🔒 ' : '') + esc(L(plane.name)) + '</div>' +
        '<div class="sub">' + esc(L(plane.desc)) + '</div>' + planeStatBars(plane) +
        '<div class="sub" style="margin-top:6px">' + t('hud_speed') + ' ≤ ' + top + ' km/h · ' +
        (LANG === 'zh' ? '失速' : 'Stall') + ' ' + stall + ' km/h · ' +
        (LANG === 'zh' ? '油箱' : 'Fuel') + ' ' + plane.fuel + ' kg</div>' +
        (locked ? '<div class="lock-note">' + t('locked_plane', { n: plane.unlockLv }) + '</div>' : '') + '</div>');
      drawPlanePortrait(card.querySelector('canvas'), plane, MAPS[plane.unlockLv % MAPS.length]);
      grid.appendChild(card);
    });
    this.pilotChip();
  },

  renderMaps() {
    const app = this.app, lv = pilotLevel();
    const root = document.getElementById('screen-maps');
    root.innerHTML = '<h2>🗺️ ' + t('maps_title') + '</h2><p class="subtitle">' + t('maps_sub') + '</p><div id="maps-list"></div>';
    const list = root.querySelector('#maps-list');
    MAPS.forEach(map => {
      const locked = map.unlockLv > lv;
      const section = el('<div class="panel" style="margin-bottom:16px"></div>');
      const head = el('<div style="display:flex;gap:16px;flex-wrap:wrap"></div>');
      const thumb = document.createElement('canvas');
      thumb.style.cssText = 'width:300px;height:125px;border-radius:10px;flex:none';
      drawMapThumb(thumb, map);
      head.appendChild(thumb);
      const info = el('<div style="flex:1;min-width:240px"><h3 style="margin-top:2px">' +
        (locked ? '🔒 ' : '') + esc(L(map.name)) + '</h3>' +
        '<p class="subtitle" style="margin:4px 0 8px;font-size:14px">' + esc(L(map.desc)) + '</p>' +
        '<p style="font-size:13px;color:#b9d4ee">' + t('map_weather') + '：' + t('weather_' + map.weather) +
        ' · ' + t('map_wind') + ' ' + map.wind + ' m/s' +
        (locked ? ' · <span style="color:#ffb703">' + t('locked_map', { n: map.unlockLv }) + '</span>' : '') + '</p></div>');
      head.appendChild(info);
      section.appendChild(head);
      const routesDiv = document.createElement('div');
      routesDiv.style.marginTop = '12px';
      routesOfMap(map.id).forEach(route => {
        const stars = SAVE.routeStars[route.id] || 0;
        const best = SAVE.routeBest[route.id];
        const row = el('<button class="route-row"><span class="idx">' + (route.index + 1) + '</span>' +
          '<span><span class="rname">' + esc(L(route.name)) + '</span><br>' +
          '<span class="rmeta">' + t('diff_' + route.diff) + ' · ' + t('route_rings', { n: route.rings }) +
          ' · ' + t('route_par', { time: fmtTimeShort(route.par) }) + '</span></span>' +
          (best ? '<span class="rbest">' + t('route_best', { time: fmtTime(best) }) + '</span>' : '') +
          '<span class="rstars">' + starsHtml(stars) + '</span></button>');
        row.onclick = () => {
          if (locked) return;
          AudioSys.click();
          app.sel.mode = 'route'; app.sel.mapId = map.id; app.sel.routeId = route.id;
          app.goto('fly');
        };
        routesDiv.appendChild(row);
      });
      section.appendChild(routesDiv);
      list.appendChild(section);
    });
    this.pilotChip();
  },

  renderAchieve() {
    const root = document.getElementById('screen-achieve');
    const unlocked = Object.keys(SAVE.achievements).length;
    root.innerHTML = '<h2>🏆 ' + t('achieve_title') + '</h2><p class="subtitle">' +
      t('achieve_sub', { a: unlocked, b: ACHIEVEMENTS.length }) + '</p>' +
      '<div class="grid grid-2" id="ach-grid"></div>';
    const grid = root.querySelector('#ach-grid');
    ACHIEVEMENTS.forEach(ach => {
      const date = SAVE.achievements[ach.id];
      const row = el('<div class="ach-row' + (date ? '' : ' locked') + '">' +
        '<div class="aicon">' + ach.icon + '</div><div>' +
        '<div class="aname">' + esc(L(ach.name)) + '</div>' +
        '<div class="adesc">' + esc(L(ach.desc)) + '</div>' +
        (date ? '<div class="adate">' + date + '</div>' : '') + '</div></div>');
      grid.appendChild(row);
    });
    this.pilotChip();
  },

  renderStats() {
    const s = SAVE.stats;
    const root = document.getElementById('screen-stats');
    const favPlane = favoriteOf(SAVE.planeUse);
    const favMap = favoriteOf(SAVE.mapUse);
    const raceBests = Object.values(SAVE.raceBest);
    const rows = [
      [t('stat_level'), t('pilot_level', { n: pilotLevel() })],
      [t('stat_xp'), SAVE.xp],
      [t('stat_total_time'), s.flightSec >= 3600 ? t('hours', { n: (s.flightSec / 3600).toFixed(2) }) : t('minutes', { n: Math.round(s.flightSec / 60) })],
      [t('stat_distance'), t('km', { n: s.distanceKm.toFixed(1) })],
      [t('stat_takeoffs'), s.takeoffs],
      [t('stat_landings'), s.landings],
      [t('stat_crashes'), s.crashes],
      [t('stat_rings_total'), s.rings],
      [t('stat_stars_total'), s.starsCollected],
      [t('stat_best_race'), raceBests.length ? fmtTime(Math.min(...raceBests)) : t('none_yet')],
      [t('stat_best_stunt'), s.bestStunt || t('none_yet')],
      [t('stat_achievements'), Object.keys(SAVE.achievements).length + ' / ' + ACHIEVEMENTS.length],
      [t('stat_favorite_plane'), favPlane ? L(planeById(favPlane).name) : t('none_yet')],
      [t('stat_favorite_map'), favMap ? L(mapById(favMap).name) : t('none_yet')],
    ];
    root.innerHTML = '<h2>📊 ' + t('stats_title') + '</h2>' +
      '<div class="panel"><table class="kv-table">' +
      rows.map(r => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') +
      '</table></div>';
    this.pilotChip();
  },

  renderSettings() {
    const app = this.app, set = SAVE.settings;
    const root = document.getElementById('screen-settings');
    root.innerHTML = '<h2>⚙️ ' + t('settings_title') + '</h2><div class="panel" id="set-panel"></div>';
    const panel = root.querySelector('#set-panel');
    const addRow = (labelKey, descKey, control) => {
      const row = el('<div class="set-row"><div class="set-lbl">' + t(labelKey) +
        '<small>' + t(descKey) + '</small></div></div>');
      row.appendChild(control);
      panel.appendChild(row);
      return row;
    };
    const sens = el('<input type="range" min="0.5" max="1.8" step="0.05">');
    sens.value = set.sensitivity;
    sens.oninput = () => { set.sensitivity = parseFloat(sens.value); persistSave(); };
    addRow('set_sensitivity', 'set_sensitivity_d', sens);

    const invert = el('<button class="toggle' + (set.invertY ? ' on' : '') + '"><i></i></button>');
    invert.onclick = () => { set.invertY = !set.invertY; invert.classList.toggle('on', set.invertY); persistSave(); AudioSys.click(); };
    addRow('set_invert', 'set_invert_d', invert);

    const quality = el('<select><option value="low">' + t('quality_low') + '</option>' +
      '<option value="mid">' + t('quality_mid') + '</option>' +
      '<option value="high">' + t('quality_high') + '</option></select>');
    quality.value = set.quality;
    quality.onchange = () => { set.quality = quality.value; persistSave(); };
    addRow('set_quality', 'set_quality_d', quality);

    const vol = el('<input type="range" min="0" max="1" step="0.05">');
    vol.value = set.volume;
    vol.oninput = () => { set.volume = parseFloat(vol.value); AudioSys.setVolume(set.volume); persistSave(); };
    addRow('set_volume', 'set_volume_d', vol);

    const lang = el('<select><option value="zh">中文</option><option value="en">English</option></select>');
    lang.value = set.lang;
    lang.onchange = () => { app.setLanguage(lang.value); };
    addRow('set_language', 'set_language_d', lang);

    const shake = el('<button class="toggle' + (set.shake ? ' on' : '') + '"><i></i></button>');
    shake.onclick = () => { set.shake = !set.shake; shake.classList.toggle('on', set.shake); persistSave(); AudioSys.click(); };
    addRow('set_shake', 'set_shake_d', shake);

    const reset = el('<button class="btn">' + t('set_reset_btn') + '</button>');
    reset.onclick = () => {
      if (confirm(t('set_reset_confirm'))) { resetSave(); app.refreshAll(); }
    };
    addRow('set_reset', 'set_reset_d', reset);
    this.pilotChip();
  },

  renderTutorial() {
    const app = this.app;
    const root = document.getElementById('screen-tutorial');
    let html = '<h2>🎓 ' + t('tut_title') + '</h2><div class="grid grid-2">';
    for (let i = 1; i <= 5; i++) {
      html += '<div class="panel"><h3 style="margin-top:0">' + t('tut_' + i + '_t') + '</h3>' +
        '<p style="line-height:1.75;color:#d9ecff">' + t('tut_' + i) + '</p></div>';
    }
    html += '<div class="panel"><h3 style="margin-top:0">' + t('controls_title') + '</h3>' +
      '<div class="controls-table">' + controlsTableHtml() + '</div></div></div>' +
      '<div class="btn-row"><button class="primary big" id="tut-start">🛫 ' + t('tut_start') + '</button></div>';
    root.innerHTML = html;
    root.querySelector('#tut-start').onclick = () => {
      AudioSys.click();
      app.sel.mode = 'route'; app.sel.mapId = 'isles'; app.sel.routeId = 'isles-1';
      if (planeById(app.sel.planeId).unlockLv > pilotLevel()) app.sel.planeId = 'trainer';
      app.startSelected();
    };
    this.pilotChip();
  },
};
