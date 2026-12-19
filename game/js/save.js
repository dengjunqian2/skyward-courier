/* Skyward Courier — save game (localStorage), XP/levels, achievements. */
'use strict';
const SAVE_KEY = 'skyward-courier-save-v1';

function defaultSave() {
  return {
    version: 1,
    settings: { sensitivity: 1.0, invertY: true, quality: 'mid', volume: 0.8, lang: 'zh', shake: true, muted: false },
    xp: 0,
    stats: {
      flights: 0, takeoffs: 0, landings: 0, crashes: 0, rings: 0,
      routesDone: 0, racesDone: 0, dailiesDone: 0, starsCollected: 0,
      flightSec: 0, distanceKm: 0, maxAlt: 0, maxSpeedKmh: 0,
      bestStunt: 0, rolls: 0, loops: 0,
    },
    flags: {},
    routeStars: {},        /* routeId -> 0..3 */
    routeBest: {},         /* routeId -> seconds */
    raceBest: {},          /* mapId -> seconds */
    ghosts: {},            /* mapId -> {dt, pts:[[x,y,z,heading],...]} */
    dailyBest: {},         /* dateStr -> seconds */
    achievements: {},       /* id -> dateStr unlocked */
    planeUse: {}, mapUse: {},
    lastPlane: 'trainer', lastMap: 'isles', lastMode: 'route', lastRoute: 'isles-1',
  };
}

let SAVE = defaultSave();
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const base = defaultSave();
      SAVE = Object.assign(base, parsed);
      SAVE.settings = Object.assign(base.settings, parsed.settings || {});
      SAVE.stats = Object.assign(base.stats, parsed.stats || {});
    }
  } catch (e) { SAVE = defaultSave(); }
  return SAVE;
}
function persistSave() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { /* storage full/blocked: play on */ }
}
function resetSave() {
  const settings = SAVE.settings;
  SAVE = defaultSave();
  SAVE.settings = settings;
  persistSave();
}

/* Level curve: level n needs 120 * n^1.6 cumulative XP. Max level 12. */
function levelForXp(xp) {
  let lv = 1;
  while (lv < 12 && xp >= xpForLevel(lv + 1)) lv++;
  return lv;
}
function xpForLevel(lv) { return Math.round(120 * Math.pow(lv - 1, 1.6)); }
function pilotLevel() { return levelForXp(SAVE.xp); }
function addXp(amount) {
  const before = pilotLevel();
  SAVE.xp += Math.max(0, Math.round(amount));
  const after = pilotLevel();
  if (after >= 10) SAVE.flags.level10 = true;
  return { gained: Math.round(amount), levelUp: after > before, level: after };
}
function unlockedPlanes() { const lv = pilotLevel(); return PLANES.filter(p => p.unlockLv <= lv); }
function unlockedMaps() { const lv = pilotLevel(); return MAPS.filter(m => m.unlockLv <= lv); }
function totalRouteStars() {
  return Object.values(SAVE.routeStars).reduce((a, b) => a + b, 0);
}
function refreshRouteFlags() {
  const done = ROUTES.filter(r => (SAVE.routeStars[r.id] || 0) > 0).length;
  if (done >= ROUTES.length) SAVE.flags.allRoutes = true;
  const stars = totalRouteStars();
  if (stars >= 36) SAVE.flags.stars36 = true;
  if (stars >= 108) SAVE.flags.stars108 = true;
}

/* Returns list of newly unlocked achievement objects. */
function checkAchievements() {
  refreshRouteFlags();
  const newly = [];
  for (const ach of ACHIEVEMENTS) {
    if (SAVE.achievements[ach.id]) continue;
    const c = ach.check;
    let ok = false;
    if (c.stat) ok = (SAVE.stats[c.stat] || 0) >= c.gte;
    else if (c.flag) ok = !!SAVE.flags[c.flag];
    if (ok) {
      SAVE.achievements[ach.id] = todayStr();
      newly.push(ach);
    }
  }
  if (newly.length) persistSave();
  return newly;
}
function favoriteOf(counter) {
  let best = null, bestN = 0;
  for (const k in counter) if (counter[k] > bestN) { bestN = counter[k]; best = k; }
  return best;
}
