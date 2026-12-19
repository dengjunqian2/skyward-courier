/* Skyward Courier — flight HUD drawn on the game canvas:
   airspeed/altitude tapes, compass strip, attitude indicator,
   fuel/throttle/damage bars, target arrow, ring counter, timer,
   warnings and minimap. */
'use strict';

function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  const tenth = Math.floor((sec % 1) * 10);
  return m + ':' + String(s).padStart(2, '0') + '.' + tenth;
}
function fmtTimeShort(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m + ':' + String(s).padStart(2, '0');
}

function hudPanel(ctx, x, y, w, h, r) {
  ctx.fillStyle = 'rgba(8,20,38,0.62)';
  ctx.strokeStyle = 'rgba(140,200,250,0.45)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r || 10);
  ctx.fill(); ctx.stroke();
}

function drawTape(ctx, x, y, w, h, value, step, label, unit, dangerBelow, u) {
  hudPanel(ctx, x, y, w, h, 10 * u);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10 * u); ctx.clip();
  const cy = y + h / 2;
  const pxPerUnit = h / (step * 6);
  ctx.font = '600 ' + Math.round(13 * u) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const start = Math.floor((value - step * 3.4) / step) * step;
  for (let v = start; v <= value + step * 3.4; v += step) {
    if (v < 0) continue;
    const ty = cy - (v - value) * pxPerUnit;
    const danger = dangerBelow !== null && v < dangerBelow;
    ctx.strokeStyle = danger ? 'rgba(255,90,90,0.9)' : 'rgba(190,225,255,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.12, ty); ctx.lineTo(x + w * 0.34, ty);
    ctx.moveTo(x + w * 0.66, ty); ctx.lineTo(x + w * 0.88, ty);
    ctx.stroke();
    ctx.fillStyle = danger ? '#ff8a8a' : '#d9ecff';
    ctx.fillText(String(Math.round(v)), x + w / 2, ty + 4.5 * u);
  }
  ctx.restore();
  /* current value box */
  const bw = w * 1.06, bh = 34 * u;
  ctx.fillStyle = 'rgba(6,16,30,0.92)';
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.roundRect(x + w / 2 - bw / 2, cy - bh / 2, bw, bh, 7 * u); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe9b8';
  ctx.font = '800 ' + Math.round(19 * u) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(value)), x + w / 2, cy + 7 * u);
  ctx.fillStyle = '#9fc3e8';
  ctx.font = '700 ' + Math.round(11.5 * u) + 'px system-ui, sans-serif';
  ctx.fillText(label + ' ' + unit, x + w / 2, y - 7 * u);
}

function drawAttitude(ctx, cx, cy, r, pitch, roll, u) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-roll);
  const pitchPx = clamp(pitch, -0.9, 0.9) * r * 1.15;
  ctx.fillStyle = '#3d8fd1';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.4;
  for (const deg of [-20, -10, 10, 20]) {
    const yy = pitchPx - deg * Math.PI / 180 * r * 1.15;
    const wdt = deg % 20 === 0 ? r * 0.34 : r * 0.2;
    ctx.beginPath(); ctx.moveTo(-wdt, yy); ctx.lineTo(wdt, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(140,200,250,0.7)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  /* fixed aircraft symbol */
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3 * u; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(cx, cy, 3 * u, 0, Math.PI * 2); ctx.fill();
  /* bank pointer */
  const ba = -roll;
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  const px = cx + Math.sin(ba) * (r - 5 * u), py = cy - Math.cos(ba) * (r - 5 * u);
  ctx.moveTo(px, py);
  ctx.lineTo(px - 6 * u, py - 9 * u);
  ctx.lineTo(px + 6 * u, py - 9 * u);
  ctx.closePath(); ctx.fill();
}

function drawCompass(ctx, cx, y, w, headingDeg, targetDeg, u) {
  const h = 34 * u;
  hudPanel(ctx, cx - w / 2, y, w, h, 9 * u);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - w / 2, y, w, h, 9 * u); ctx.clip();
  const pxPerDeg = w / 120;
  ctx.font = '700 ' + Math.round(13 * u) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -75; d <= 75; d += 15) {
    let deg = Math.round((headingDeg + d) / 15) * 15;
    const off = wrapAngle((deg - headingDeg) * Math.PI / 180) * 180 / Math.PI;
    const x = cx + off * pxPerDeg;
    const norm = ((deg % 360) + 360) % 360;
    ctx.strokeStyle = 'rgba(190,225,255,0.8)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x, y + h - 9 * u); ctx.lineTo(x, y + h - 2 * u); ctx.stroke();
    ctx.fillStyle = names[norm] ? '#ffd166' : '#b9d4ee';
    ctx.fillText(names[norm] || String(norm / 10), x, y + 17 * u);
  }
  if (targetDeg !== null && targetDeg !== undefined) {
    const off = clamp(wrapAngle((targetDeg - headingDeg) * Math.PI / 180) * 180 / Math.PI, -58, 58);
    const x = cx + off * pxPerDeg;
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.moveTo(x, y + h - 3 * u);
    ctx.lineTo(x - 7 * u, y + h - 15 * u);
    ctx.lineTo(x + 7 * u, y + h - 15 * u);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#ffe9b8';
  ctx.font = '800 ' + Math.round(14 * u) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(((headingDeg % 360) + 360) % 360)).padStart(3, '0') + '°', cx, y - 6 * u);
}

function drawMinimap(ctx, x, y, size, game, u) {
  hudPanel(ctx, x, y, size, size, 12 * u);
  const s = game.state, world = game.world;
  const range = 3400;
  const toMap = (wx, wz) => [
    x + size / 2 + (wx / range) * size / 2,
    y + size / 2 - (wz / range) * size / 2,
  ];
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 12 * u); ctx.clip();
  ctx.fillStyle = 'rgba(16,52,86,0.85)';
  ctx.fillRect(x, y, size, size);
  /* coarse landmass blobs from terrain samples */
  const cells = 22, cw = size / cells;
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const wx = (i / cells - 0.5) * range * 2, wz = (0.5 - j / cells) * range * 2;
      const hgt = world.height(wx, wz);
      if (hgt > world.map.waterY + 2) {
        ctx.fillStyle = world.map.night ? 'rgba(70,110,90,0.75)' : shade(world.map.palette.grass, 0.92);
        ctx.fillRect(x + i * cw, y + j * cw, cw + 0.5, cw + 0.5);
      }
    }
  }
  /* runway */
  const rw = world.runway;
  const [rx, ry] = toMap(rw.x, rw.z);
  ctx.save();
  ctx.translate(rx, ry); ctx.rotate(rw.heading);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-2.2 * u, -11 * u, 4.4 * u, 22 * u);
  ctx.restore();
  /* rings */
  if (game.rings) {
    game.rings.forEach((r, i) => {
      const [mx, my] = toMap(r.x, r.z);
      ctx.fillStyle = i < game.nextRing ? 'rgba(88,214,141,0.85)'
        : i === game.nextRing ? '#ffb703' : 'rgba(76,201,240,0.9)';
      ctx.beginPath(); ctx.arc(mx, my, i === game.nextRing ? 4.4 * u : 3 * u, 0, Math.PI * 2); ctx.fill();
    });
  }
  if (game.stars) {
    ctx.fillStyle = '#ffd166';
    for (const st of game.stars) {
      if (st.taken) continue;
      const [mx, my] = toMap(st.x, st.z);
      ctx.fillRect(mx - 1.6 * u, my - 1.6 * u, 3.2 * u, 3.2 * u);
    }
  }
  /* ghost */
  if (game.ghostPos) {
    const [gx, gy] = toMap(game.ghostPos.x, game.ghostPos.z);
    ctx.fillStyle = 'rgba(159,216,255,0.9)';
    ctx.beginPath(); ctx.arc(gx, gy, 3.4 * u, 0, Math.PI * 2); ctx.fill();
  }
  /* player arrow */
  const [px, py] = toMap(s.x, s.z);
  ctx.save();
  ctx.translate(px, py); ctx.rotate(s.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(10,30,55,0.8)'; ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -8 * u); ctx.lineTo(5 * u, 6 * u); ctx.lineTo(0, 3 * u); ctx.lineTo(-5 * u, 6 * u);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = '#9fc3e8';
  ctx.font = '700 ' + Math.round(11 * u) + 'px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('N', x + size / 2 - 4 * u, y + 13 * u);
}

function drawHUD(renderer, game) {
  const ctx = renderer.ctx, w = renderer.w, h = renderer.h;
  const u = h / 720;
  const s = game.state;
  const speedKmh = s.airspeed * 3.6;
  const altM = Math.max(0, s.y);
  const headingDeg = ((s.heading * 180 / Math.PI) % 360 + 360) % 360;

  /* tapes */
  const tapeW = 86 * u, tapeH = Math.min(330 * u, h * 0.52);
  const tapeY = h / 2 - tapeH / 2;
  const stallKmh = planeStallSpeed(s.plane) * 3.6;
  drawTape(ctx, 26 * u, tapeY, tapeW, tapeH, speedKmh, 20, t('hud_speed'), 'km/h', stallKmh, u);
  drawTape(ctx, w - 26 * u - tapeW, tapeY, tapeW, tapeH, altM, 50, t('hud_alt'), 'm', null, u);

  /* vertical speed beside altitude */
  const vsX = w - 26 * u - tapeW - 58 * u;
  hudPanel(ctx, vsX, tapeY + tapeH / 2 - 52 * u, 48 * u, 104 * u, 9 * u);
  ctx.fillStyle = '#9fc3e8';
  ctx.font = '700 ' + Math.round(11 * u) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(t('hud_vs'), vsX + 24 * u, tapeY + tapeH / 2 - 36 * u);
  const vsClamped = clamp(s.vspeed, -12, 12);
  const vsMidY = tapeY + tapeH / 2 + 8 * u;
  ctx.strokeStyle = 'rgba(190,225,255,0.6)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(vsX + 8 * u, vsMidY); ctx.lineTo(vsX + 40 * u, vsMidY); ctx.stroke();
  ctx.fillStyle = s.vspeed < -4 ? '#ff8a8a' : '#7bed9f';
  const vsBarY = vsMidY - vsClamped * 3.4 * u;
  ctx.fillRect(vsX + 14 * u, Math.min(vsMidY, vsBarY), 20 * u, Math.max(2.5 * u, Math.abs(vsBarY - vsMidY)));
  ctx.fillStyle = '#eaf2fb';
  ctx.font = '800 ' + Math.round(14 * u) + 'px system-ui, sans-serif';
  ctx.fillText((s.vspeed >= 0 ? '+' : '') + s.vspeed.toFixed(1), vsX + 24 * u, tapeY + tapeH / 2 + 46 * u);

  /* compass */
  let targetDeg = null;
  if (game.target) targetDeg = ((Math.atan2(game.target.x - s.x, game.target.z - s.z) * 180 / Math.PI) + 360) % 360;
  drawCompass(ctx, w / 2, 30 * u, Math.min(460 * u, w * 0.44), headingDeg, targetDeg, u);

  /* attitude indicator bottom centre-left */
  drawAttitude(ctx, 150 * u, h - 118 * u, 62 * u, s.pitch, s.roll, u);

  /* fuel / throttle / damage cluster bottom-left of centre */
  const bx = 232 * u, by = h - 168 * u, bw = 190 * u;
  hudPanel(ctx, bx, by, bw, 108 * u, 11 * u);
  const bar = (yy, frac, color, label, valText) => {
    ctx.fillStyle = '#9fc3e8';
    ctx.font = '700 ' + Math.round(11.5 * u) + 'px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, bx + 12 * u, yy + 4 * u);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.roundRect(bx + 52 * u, yy - 6 * u, bw - 104 * u, 11 * u, 5 * u); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(bx + 52 * u, yy - 6 * u, (bw - 104 * u) * clamp(frac, 0, 1), 11 * u, 5 * u); ctx.fill();
    ctx.fillStyle = '#eaf2fb';
    ctx.textAlign = 'right';
    ctx.fillText(valText, bx + bw - 10 * u, yy + 4 * u);
  };
  const fuelFrac = s.fuel / s.plane.fuel;
  bar(by + 24 * u, fuelFrac, fuelFrac < 0.18 ? '#ff6b6b' : '#ffd166', t('hud_fuel'), Math.round(fuelFrac * 100) + '%');
  bar(by + 50 * u, s.throttle, '#4cc9f0', t('hud_throttle'), Math.round(s.throttle * 100) + '%');
  bar(by + 76 * u, s.damage / 100, s.damage > 55 ? '#ff6b6b' : '#ffa502', t('hud_damage'), Math.round(s.damage) + '%');
  ctx.fillStyle = '#b9d4ee';
  ctx.font = '700 ' + Math.round(11.5 * u) + 'px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const gearTxt = s.plane.gear === 'wheel' ? (s.gearDown ? '▼ ' + t('hud_gear_down') : '▲ ' + t('hud_gear_up')) : '▼ ' + t('hud_gear_down');
  ctx.fillText(gearTxt + '   ' + t('hud_flaps') + ' ' + Math.round(s.flaps * 100) + '%', bx + 12 * u, by + 99 * u);

  /* mission cluster top-left: mode objective + timer */
  const mx = 24 * u, my = 24 * u;
  hudPanel(ctx, mx, my, 252 * u, game.mode === 'stunt' || game.mode === 'free' ? 104 * u : 84 * u, 12 * u);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 ' + Math.round(16 * u) + 'px system-ui, sans-serif';
  ctx.fillText(game.objectiveTitle || '', mx + 14 * u, my + 27 * u);
  ctx.fillStyle = '#eaf2fb';
  ctx.font = '700 ' + Math.round(15 * u) + 'px system-ui, sans-serif';
  if (game.rings && game.rings.length) {
    const label = game.mode === 'race' ? t('hud_checkpoint') : t('hud_ring');
    ctx.fillText(label + '  ' + Math.min(game.nextRing, game.rings.length) + ' / ' + game.rings.length, mx + 14 * u, my + 52 * u);
  } else if (game.mode === 'free') {
    ctx.fillText(t('hud_star') + '  ' + game.starsCollected + ' / ' + (game.stars ? game.stars.length : 0), mx + 14 * u, my + 52 * u);
  } else if (game.mode === 'stunt') {
    ctx.fillText(t('hud_score') + '  ' + game.score, mx + 14 * u, my + 52 * u);
  }
  ctx.fillStyle = '#b9d4ee';
  ctx.font = '700 ' + Math.round(14 * u) + 'px system-ui, sans-serif';
  const timeTxt = game.mode === 'stunt'
    ? t('hud_time') + '  ' + fmtTimeShort(Math.max(0, game.timeLeft))
    : t('hud_time') + '  ' + fmtTime(game.elapsed);
  ctx.fillText(timeTxt, mx + 14 * u, my + 74 * u);
  if (game.mode === 'stunt' && game.combo > 1) {
    ctx.fillStyle = '#ffb703';
    ctx.fillText(t('hud_combo', { n: game.combo }), mx + 130 * u, my + 74 * u);
  }
  if (game.mode === 'free') {
    ctx.fillStyle = '#9fc3e8';
    ctx.font = '600 ' + Math.round(11.5 * u) + 'px system-ui, sans-serif';
    ctx.fillText(t('free_end_hint'), mx + 14 * u, my + 94 * u);
  }

  /* minimap top-right */
  const mapSize = 168 * u;
  drawMinimap(ctx, w - mapSize - 24 * u, 24 * u, mapSize, game, u);

  /* target arrow + distance (screen edge aware) */
  if (game.target && !s.crashed) {
    const tp = renderer.project(game.target);
    const dist = Math.hypot(game.target.x - s.x, game.target.y - s.y, game.target.z - s.z);
    let ax, ay, onScreen = false;
    if (tp && tp.x > 60 * u && tp.x < w - 60 * u && tp.y > 60 * u && tp.y < h - 60 * u) {
      ax = tp.x; ay = tp.y - 56 * u; onScreen = true;
    } else {
      const bearing = Math.atan2(game.target.x - s.x, game.target.z - s.z);
      const rel = wrapAngle(bearing - s.heading);
      const elev = clamp(Math.atan2(game.target.y - s.y, Math.max(dist, 1)), -0.7, 0.7);
      ax = w / 2 + Math.sin(rel) * w * 0.36;
      ay = h / 2 - elev * h * 0.5 - Math.cos(rel) * 0 + (Math.cos(rel) < 0 ? h * 0.3 : 0);
      ay = clamp(ay, 110 * u, h - 190 * u);
      ax = clamp(ax, 90 * u, w - 90 * u);
    }
    const bob = Math.sin(renderer.time * 3.2) * 5 * u;
    ctx.save();
    ctx.translate(ax, ay + bob);
    ctx.fillStyle = '#ffb703';
    ctx.strokeStyle = 'rgba(90,55,0,0.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 16 * u); ctx.lineTo(-13 * u, -6 * u); ctx.lineTo(-4.5 * u, -6 * u);
    ctx.lineTo(-4.5 * u, -17 * u); ctx.lineTo(4.5 * u, -17 * u); ctx.lineTo(4.5 * u, -6 * u);
    ctx.lineTo(13 * u, -6 * u);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(8,20,38,0.75)';
    const distTxt = dist >= 1000 ? (dist / 1000).toFixed(2) + ' km' : Math.round(dist) + ' m';
    ctx.font = '800 ' + Math.round(14 * u) + 'px system-ui, sans-serif';
    const tw = ctx.measureText(distTxt).width + 18 * u;
    ctx.beginPath(); ctx.roundRect(ax - tw / 2, ay + 20 * u + bob, tw, 24 * u, 8 * u); ctx.fill();
    ctx.fillStyle = '#ffe9b8'; ctx.textAlign = 'center';
    ctx.fillText(distTxt, ax, ay + 37 * u + bob);
    if (game.targetIsRunway) {
      ctx.fillStyle = '#ffd166';
      ctx.font = '800 ' + Math.round(15 * u) + 'px system-ui, sans-serif';
      ctx.fillText(t('hud_land_now'), w / 2, 96 * u);
    }
  }

  /* warnings */
  const warnings = [];
  if (s.stalled) warnings.push({ txt: t('hud_stall'), color: '#ff4757' });
  if (!s.onGround && s.agl < 55 && s.vspeed < -3 && !game.targetIsRunway) warnings.push({ txt: t('hud_terrain'), color: '#ff6b6b' });
  else if (!s.onGround && s.agl < 34 && s.vspeed < -1 && game.mode !== 'stunt') warnings.push({ txt: t('hud_terrain'), color: '#ffa502' });
  if (fuelFrac < 0.15 && s.fuel > 0) warnings.push({ txt: t('hud_low_fuel'), color: '#ffa502' });
  if (s.fuel <= 0 && !s.onGround) warnings.push({ txt: t('hud_low_fuel') + '!', color: '#ff4757' });
  warnings.forEach((wn, i) => {
    if (Math.sin(renderer.time * 7) < -0.35 && i === 0) return; /* blink */
    ctx.font = '900 ' + Math.round(27 * u) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(wn.txt).width + 34 * u;
    const wy = h * 0.3 + i * 46 * u;
    ctx.fillStyle = 'rgba(60,8,12,0.72)';
    ctx.strokeStyle = wn.color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2, wy - 30 * u, tw, 42 * u, 10 * u); ctx.fill(); ctx.stroke();
    ctx.fillStyle = wn.color;
    ctx.fillText(wn.txt, w / 2, wy);
  });

  /* transient centre messages */
  if (game.messages && game.messages.length) {
    ctx.textAlign = 'center';
    game.messages.slice(-3).forEach((msg, i, arr) => {
      const age = renderer.time - msg.at;
      const alpha = clamp(1.6 - age * 0.55, 0, 1);
      ctx.font = '800 ' + Math.round(21 * u) + 'px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,233,184,' + alpha + ')';
      ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 8 * u;
      ctx.fillText(msg.txt, w / 2, h * 0.66 - (arr.length - 1 - i) * 30 * u);
      ctx.shadowBlur = 0;
    });
  }

  /* wind readout bottom-right */
  const wind = game.windVec || { x: 0, z: 0 };
  const windSpd = Math.hypot(wind.x, wind.z);
  const windDeg = ((Math.atan2(wind.x, wind.z) * 180 / Math.PI) + 360) % 360;
  ctx.fillStyle = 'rgba(8,20,38,0.62)';
  ctx.beginPath(); ctx.roundRect(w - 196 * u, h - 62 * u, 172 * u, 40 * u, 10 * u); ctx.fill();
  ctx.strokeStyle = 'rgba(140,200,250,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = '#b9d4ee';
  ctx.font = '700 ' + Math.round(13.5 * u) + 'px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(t('hud_wind') + ' ' + windSpd.toFixed(1) + ' m/s · ' + Math.round(windDeg) + '°', w - 110 * u, h - 37 * u);
}
