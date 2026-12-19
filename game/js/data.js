/* Skyward Courier — content data: 8 aircraft, 6 maps, 36 routes,
   5 modes, 30 achievements. All names bilingual {zh, en}. */
'use strict';

/* ---------------- aircraft ----------------
   Physics params: mass kg, wing m², thrust N, clMax, cd0 base drag,
   fuel kg, burn kg/s at full throttle, roll/pitch rad/s authority.
   gear: 'wheel' retracts, 'fixed' always down, 'float' water landing. */
const PLANES = [
  { id: 'trainer', name: { zh: '信天翁教练机', en: 'Albatross Trainer' },
    desc: { zh: '宽容好飞的入门机，失速温和，适合练基本功。', en: 'Forgiving starter plane with a gentle stall.' },
    mass: 750, wing: 16.2, thrust: 4200, clMax: 1.55, cd0: 0.032, fuel: 90, burn: 0.055,
    rollRate: 1.15, pitchRate: 0.85, gear: 'wheel', unlockLv: 1, prop: true,
    colors: { body: '#f4f7fa', wing: '#2e86de', accent: '#ffb703', canopy: '#274b73' } },
  { id: 'biplane', name: { zh: '红蜻蜓双翼机', en: 'Red Dragonfly Biplane' },
    desc: { zh: '低速升力惊人，短距起降，峡谷里如鱼得水。', en: 'Huge low-speed lift and short-field manners for canyons.' },
    mass: 680, wing: 21.0, thrust: 3900, clMax: 1.75, cd0: 0.045, fuel: 75, burn: 0.05,
    rollRate: 1.5, pitchRate: 1.0, gear: 'fixed', unlockLv: 1, prop: true, biplane: true,
    colors: { body: '#c0392b', wing: '#e74c3c', accent: '#f7dc6f', canopy: '#5d2a1a' } },
  { id: 'seaplane', name: { zh: '白鹭水上飞机', en: 'Egret Seaplane' },
    desc: { zh: '浮筒起落架，可在水面起降，群岛航线专属。', en: 'Floats for water takeoffs and landings across the isles.' },
    mass: 980, wing: 18.5, thrust: 5100, clMax: 1.6, cd0: 0.04, fuel: 130, burn: 0.065,
    rollRate: 0.95, pitchRate: 0.75, gear: 'float', unlockLv: 2, prop: true,
    colors: { body: '#eaf6f6', wing: '#16a085', accent: '#f39c12', canopy: '#1a5276' } },
  { id: 'jet', name: { zh: '疾风喷气小飞机', en: 'Gale Mini-Jet' },
    desc: { zh: '速度极快但失速也快，竞速模式的王者。', en: 'Blisteringly fast with a sharp stall — the racer\u2019s choice.' },
    mass: 1150, wing: 12.5, thrust: 9500, clMax: 1.35, cd0: 0.022, fuel: 220, burn: 0.16,
    rollRate: 1.9, pitchRate: 1.1, gear: 'wheel', unlockLv: 4, prop: false,
    colors: { body: '#dfe6ee', wing: '#57606f', accent: '#e84118', canopy: '#192a56' } },
  { id: 'glider', name: { zh: '云雀滑翔机', en: 'Lark Glider' },
    desc: { zh: '几乎没有发动机，靠上升气流与高度换距离。', en: 'Barely an engine — trade height and thermals for distance.' },
    mass: 420, wing: 17.5, thrust: 650, clMax: 1.7, cd0: 0.014, fuel: 12, burn: 0.008,
    rollRate: 0.8, pitchRate: 0.6, gear: 'fixed', unlockLv: 3, prop: true, glider: true,
    colors: { body: '#fdfefe', wing: '#aed6f1', accent: '#8e44ad', canopy: '#2e4053' } },
  { id: 'cargo', name: { zh: '驼队货运机', en: 'Caravan Freighter' },
    desc: { zh: '油箱巨大、稳如老狗，长航线送货不二之选。', en: 'Huge tanks and rock-steady manners for long deliveries.' },
    mass: 2100, wing: 30.0, thrust: 9800, clMax: 1.6, cd0: 0.038, fuel: 420, burn: 0.11,
    rollRate: 0.65, pitchRate: 0.5, gear: 'wheel', unlockLv: 5, prop: true,
    colors: { body: '#7d8a99', wing: '#5d6d7e', accent: '#f39c12', canopy: '#212f3d' } },
  { id: 'stunt', name: { zh: '蜂鸟特技机', en: 'Hummingbird Stunt Plane' },
    desc: { zh: '滚转快得离谱，为特技挑战而生。', en: 'Absurd roll rate, born for the stunt challenge.' },
    mass: 560, wing: 11.5, thrust: 4600, clMax: 1.65, cd0: 0.03, fuel: 70, burn: 0.06,
    rollRate: 3.4, pitchRate: 1.6, gear: 'fixed', unlockLv: 6, prop: true,
    colors: { body: '#f1c40f', wing: '#2c3e50', accent: '#e74c3c', canopy: '#1b2631' } },
  { id: 'night', name: { zh: '夜枭夜航机', en: 'Night Owl' },
    desc: { zh: '全套夜航灯光与仪表，夜幕港湾的常客。', en: 'Full night lighting and instruments for the harbour dark.' },
    mass: 860, wing: 15.5, thrust: 4700, clMax: 1.5, cd0: 0.03, fuel: 150, burn: 0.06,
    rollRate: 1.25, pitchRate: 0.9, gear: 'wheel', unlockLv: 7, prop: true, nightLights: true,
    colors: { body: '#46639f', wing: '#2c4470', accent: '#00d2ff', canopy: '#16263f' } },
];
function planeById(id) { return PLANES.find(p => p.id === id) || PLANES[0]; }
function planeStallSpeed(p) { /* m/s, sea level, clean */
  return Math.sqrt(2 * p.mass * 9.81 / (1.225 * p.wing * p.clMax));
}
function planeTopSpeed(p) { /* rough level-flight top speed m/s */
  return Math.sqrt(2 * p.thrust / (1.225 * p.wing * p.cd0));
}

/* ---------------- maps ----------------
   terrain: generator kind; amp = relief metres; sky/sun/fog palette;
   wind: base m/s + direction rad; runway: x,z,heading (rad, 0 = +Z north). */
const MAPS = [
  { id: 'isles', name: { zh: '晨曦群岛', en: 'Dawn Isles' },
    desc: { zh: '金色晨光洒在翡翠群岛与云海上，新手友好。', en: 'Golden dawn over emerald isles and a sea of cloud.' },
    seed: 1103, terrain: 'islands', amp: 150, waterY: 0, unlockLv: 1,
    sky: ['#7ec8f7', '#cfeefb', '#fff3d6'], sunAz: 0.7, sunEl: 0.42, sunColor: '#fff2c4',
    fog: 'rgba(207,238,251,', fogDist: 5200, weather: 'clear', wind: 2.5, windDir: 0.8, turb: 0.25,
    cloudCover: 0.55, cloudY: 420,
    palette: { deep: '#1b6ca8', shallow: '#3fb6c9', sand: '#e8d8a8', grass: '#58b368', forest: '#2e7d4f', rock: '#8a8f7a', snow: '#ffffff' },
    runway: { x: 0, z: -900, heading: 0 }, obstacles: ['tower', 'balloon', 'birds'], obstacleN: 14 },
  { id: 'canyon', name: { zh: '峡谷走廊', en: 'Canyon Corridor' },
    desc: { zh: '红岩峡谷蜿蜒曲折，低空穿环考验胆量。', en: 'A winding red-rock canyon; low rings test your nerve.' },
    seed: 2207, terrain: 'canyon', amp: 260, waterY: -40, unlockLv: 1,
    sky: ['#7fb8e0', '#f2c184', '#ffe8c9'], sunAz: 2.4, sunEl: 0.3, sunColor: '#ffd9a0',
    fog: 'rgba(242,193,132,', fogDist: 4200, weather: 'wind', wind: 5.5, windDir: 1.9, turb: 0.6,
    cloudCover: 0.25, cloudY: 560,
    palette: { deep: '#6e3f22', shallow: '#9c5c30', sand: '#d99a5b', grass: '#b96a3e', forest: '#8a4a26', rock: '#6e3418', snow: '#c97e4a' },
    runway: { x: -300, z: -1100, heading: 0.15 }, obstacles: ['tower', 'windmill', 'birds'], obstacleN: 18 },
  { id: 'snow', name: { zh: '雪山隘口', en: 'Snowpeak Pass' },
    desc: { zh: '雪峰之间寒风凛冽，能见度时好时坏。', en: 'Biting wind between snow peaks, visibility comes and goes.' },
    seed: 3311, terrain: 'mountains', amp: 420, waterY: -20, unlockLv: 3,
    sky: ['#a8c8e8', '#dbe9f5', '#ffffff'], sunAz: 1.2, sunEl: 0.5, sunColor: '#ffffff',
    fog: 'rgba(219,233,245,', fogDist: 3400, weather: 'snow', wind: 7, windDir: 2.8, turb: 0.8,
    cloudCover: 0.7, cloudY: 640,
    palette: { deep: '#5b7a99', shallow: '#8fb0cc', sand: '#cfdce8', grass: '#7d9b76', forest: '#3d5c48', rock: '#6e7b8a', snow: '#ffffff' },
    runway: { x: 200, z: -1000, heading: -0.1 }, obstacles: ['tower', 'birds'], obstacleN: 12 },
  { id: 'desert', name: { zh: '沙漠绿洲', en: 'Desert Oasis' },
    desc: { zh: '金色沙丘与椰枣绿洲，热气流托着你爬升。', en: 'Golden dunes and palm oases; thermals lift you high.' },
    seed: 4417, terrain: 'desert', amp: 120, waterY: -15, unlockLv: 4,
    sky: ['#6ec6f5', '#bfe9fb', '#fff6da'], sunAz: 0.2, sunEl: 0.85, sunColor: '#fff8dc',
    fog: 'rgba(240,220,170,', fogDist: 4600, weather: 'clear', wind: 4, windDir: 3.6, turb: 0.5,
    cloudCover: 0.18, cloudY: 560,
    palette: { deep: '#2e8b9a', shallow: '#57c4ad', sand: '#ecd29a', grass: '#d9b96a', forest: '#4e9a51', rock: '#b08954', snow: '#fff3d6' },
    runway: { x: -150, z: -950, heading: 0.05 }, obstacles: ['tower', 'balloon', 'windmill'], obstacleN: 14 },
  { id: 'harbor', name: { zh: '夜幕港湾', en: 'Nightfall Harbour' },
    desc: { zh: '灯火与星光倒映海面，靠仪表与跑道灯降落。', en: 'City lights on dark water; land by instruments and runway lights.' },
    seed: 5521, terrain: 'coast', amp: 110, waterY: 0, unlockLv: 5,
    sky: ['#0b1e3f', '#16305e', '#2c4a7c'], sunAz: 4.2, sunEl: 0.55, sunColor: '#e8f1ff', night: true,
    fog: 'rgba(18,38,72,', fogDist: 3800, weather: 'night', wind: 3.5, windDir: 5.1, turb: 0.35,
    cloudCover: 0.35, cloudY: 480,
    palette: { deep: '#0a2a4a', shallow: '#14456e', sand: '#5a6a72', grass: '#2c5a44', forest: '#1d4030', rock: '#46525e', snow: '#cfdce8' },
    runway: { x: 0, z: -900, heading: 0 }, obstacles: ['tower', 'balloon'], obstacleN: 20 },
  { id: 'storm', name: { zh: '风暴云海', en: 'Storm Cloudsea' },
    desc: { zh: '雷雨、乱流与海蚀柱，大师的试炼场。', en: 'Rain, turbulence and sea stacks — the master\u2019s trial.' },
    seed: 6637, terrain: 'stacks', amp: 300, waterY: 0, unlockLv: 7,
    sky: ['#3d4a5c', '#5d6d80', '#93a5b5'], sunAz: 5.3, sunEl: 0.35, sunColor: '#d5dde5',
    fog: 'rgba(93,109,128,', fogDist: 2600, weather: 'rain', wind: 10, windDir: 4.4, turb: 1.6,
    cloudCover: 0.95, cloudY: 380,
    palette: { deep: '#1d3a4a', shallow: '#2c5a6e', sand: '#7a7a68', grass: '#3f6b4a', forest: '#274434', rock: '#4a4f55', snow: '#c8d2da' },
    runway: { x: 100, z: -1000, heading: 0.1 }, obstacles: ['tower', 'birds', 'windmill'], obstacleN: 16 },
];
function mapById(id) { return MAPS.find(m => m.id === id) || MAPS[0]; }

/* ---------------- routes: 6 per map = 36 ----------------
   rings: count, radius: ring radius m, par: seconds, diff 1..5,
   windMul scales map wind, altBand [min,max] ring altitude above terrain. */
const ROUTE_NAMES = {
  isles: [['晨光首航', 'First Light'], ['椰林快递', 'Palm Post'], ['双岛回旋', 'Twin Isle Loop'],
          ['云海邮路', 'Cloudsea Mail'], ['灯塔之约', 'Lighthouse Run'], ['群岛大满贯', 'Isles Grand Tour']],
  canyon: [['峡谷初探', 'Canyon Scout'], ['红岩走廊', 'Red Corridor'], ['蛇形弯道', 'Serpent Bends'],
           ['低空邮差', 'Low Postman'], ['风口险途', 'Windgap Peril'], ['峡谷之王', 'Canyon King']],
  snow: [['隘口初雪', 'First Snow Pass'], ['冰川信使', 'Glacier Courier'], ['雾锁雪峰', 'Fogbound Peaks'],
         ['寒风走廊', 'Cold Corridor'], ['绝壁航线', 'Cliffside Line'], ['雪山王冠', 'Snow Crown']],
  desert: [['绿洲补给', 'Oasis Supply'], ['沙丘巡航', 'Dune Cruise'], ['热浪邮路', 'Heatwave Mail'],
           ['椰枣林上空', 'Over the Palms'], ['沙暴边缘', 'Storm Edge'], ['大漠孤烟', 'Lone Desert Smoke']],
  harbor: [['港湾夜航', 'Harbour Night'], ['灯火快递', 'Lantern Post'], ['星光航线', 'Starlight Line'],
           ['雾港进近', 'Foggy Approach'], ['月下回旋', 'Moonlit Loop'], ['不夜城之约', 'City That Never Sleeps']],
  storm: [['雨幕初探', 'Rain Scout'], ['乱流走廊', 'Turbulence Corridor'], ['海蚀柱林', 'Stack Forest'],
          ['雷暴邮差', 'Thunder Postman'], ['风切变试炼', 'Windshear Trial'], ['风暴之心', 'Heart of the Storm']],
};
const ROUTES = [];
MAPS.forEach(map => {
  for (let i = 0; i < 6; i++) {
    const diff = Math.min(5, 1 + Math.floor(i * 0.9));
    ROUTES.push({
      id: map.id + '-' + (i + 1), mapId: map.id, index: i,
      name: { zh: ROUTE_NAMES[map.id][i][0], en: ROUTE_NAMES[map.id][i][1] },
      rings: 5 + i * 2,                       /* 5..15 */
      radius: Math.max(16, 34 - i * 3.5),     /* shrinking rings */
      par: 95 + i * 42,
      diff, windMul: 0.7 + i * 0.22,
      altBand: [70 + i * 8, 240 + i * 26],
      seed: map.seed * 100 + i * 17 + 5,
    });
  }
});
function routeById(id) { return ROUTES.find(r => r.id === id) || ROUTES[0]; }
function routesOfMap(mapId) { return ROUTES.filter(r => r.mapId === mapId); }

/* ---------------- modes ---------------- */
const MODES = [
  { id: 'route', icon: '🧭', nameKey: 'mode_route', descKey: 'mode_route_desc' },
  { id: 'race', icon: '🏁', nameKey: 'mode_race', descKey: 'mode_race_desc' },
  { id: 'free', icon: '🕊️', nameKey: 'mode_free', descKey: 'mode_free_desc' },
  { id: 'stunt', icon: '🎪', nameKey: 'mode_stunt', descKey: 'mode_stunt_desc' },
  { id: 'daily', icon: '📅', nameKey: 'mode_daily', descKey: 'mode_daily_desc' },
];

/* ---------------- achievements (30) ----------------
   check: {stat, gte} reads save.stats[stat]; {flag} reads save.flags. */
const ACHIEVEMENTS = [
  { id: 'first_takeoff', icon: '🛫', name: { zh: '离地', en: 'Wheels Up' }, desc: { zh: '第一次起飞', en: 'Take off for the first time' }, check: { stat: 'takeoffs', gte: 1 } },
  { id: 'first_landing', icon: '🛬', name: { zh: '稳稳落地', en: 'Touchdown' }, desc: { zh: '第一次成功降落', en: 'Land successfully once' }, check: { stat: 'landings', gte: 1 } },
  { id: 'first_ring', icon: '⭕', name: { zh: '穿环新手', en: 'First Ring' }, desc: { zh: '穿过第一个光环', en: 'Thread your first ring' }, check: { stat: 'rings', gte: 1 } },
  { id: 'rings_50', icon: '🎯', name: { zh: '环环相扣', en: 'Ring Runner' }, desc: { zh: '累计穿环 50 个', en: 'Thread 50 rings in total' }, check: { stat: 'rings', gte: 50 } },
  { id: 'rings_250', icon: '🏹', name: { zh: '百步穿环', en: 'Sharpshooter' }, desc: { zh: '累计穿环 250 个', en: 'Thread 250 rings in total' }, check: { stat: 'rings', gte: 250 } },
  { id: 'route_1', icon: '📦', name: { zh: '首单送达', en: 'First Delivery' }, desc: { zh: '完成一条航线任务', en: 'Complete one route delivery' }, check: { stat: 'routesDone', gte: 1 } },
  { id: 'route_10', icon: '🚚', name: { zh: '金牌邮差', en: 'Golden Postman' }, desc: { zh: '完成 10 条航线任务', en: 'Complete 10 route deliveries' }, check: { stat: 'routesDone', gte: 10 } },
  { id: 'route_36', icon: '👑', name: { zh: '航线全制霸', en: 'Route Royalty' }, desc: { zh: '36 条航线全部完成', en: 'Complete all 36 routes' }, check: { flag: 'allRoutes' } },
  { id: 'stars_36', icon: '⭐', name: { zh: '星光收集者', en: 'Star Collector' }, desc: { zh: '航线星级累计 36 颗', en: 'Earn 36 route stars in total' }, check: { flag: 'stars36' } },
  { id: 'stars_108', icon: '🌟', name: { zh: '满天星', en: 'Full Sky' }, desc: { zh: '36 条航线全部三星', en: 'Three stars on all 36 routes' }, check: { flag: 'stars108' } },
  { id: 'race_1', icon: '🏁', name: { zh: '竞速首秀', en: 'Race Debut' }, desc: { zh: '完成一次竞速', en: 'Finish one checkpoint race' }, check: { stat: 'racesDone', gte: 1 } },
  { id: 'ghost_beat', icon: '👻', name: { zh: '战胜自己', en: 'Beat Yourself' }, desc: { zh: '刷新竞速幽灵最佳圈', en: 'Beat your ghost best lap' }, check: { flag: 'ghostBeat' } },
  { id: 'stunt_1000', icon: '🎪', name: { zh: '特技新星', en: 'Stunt Rookie' }, desc: { zh: '单场特技得分 1000', en: 'Score 1000 in one stunt show' }, check: { stat: 'bestStunt', gte: 1000 } },
  { id: 'stunt_5000', icon: '🤸', name: { zh: '空中杂技团', en: 'Sky Acrobat' }, desc: { zh: '单场特技得分 5000', en: 'Score 5000 in one stunt show' }, check: { stat: 'bestStunt', gte: 5000 } },
  { id: 'roll_first', icon: '🌀', name: { zh: '第一次横滚', en: 'First Roll' }, desc: { zh: '完成一次完整横滚', en: 'Complete a full barrel roll' }, check: { stat: 'rolls', gte: 1 } },
  { id: 'loop_first', icon: '➰', name: { zh: '筋斗云', en: 'Loop the Loop' }, desc: { zh: '完成一次筋斗', en: 'Complete a full loop' }, check: { stat: 'loops', gte: 1 } },
  { id: 'free_stars_25', icon: '✨', name: { zh: '摘星人', en: 'Star Picker' }, desc: { zh: '自由飞行累计收集 25 颗星标', en: 'Collect 25 free-flight stars' }, check: { stat: 'starsCollected', gte: 25 } },
  { id: 'daily_1', icon: '📅', name: { zh: '每日打卡', en: 'Daily Pilot' }, desc: { zh: '完成一次每日航线', en: 'Complete a daily route' }, check: { stat: 'dailiesDone', gte: 1 } },
  { id: 'daily_7', icon: '🗓️', name: { zh: '全勤飞行员', en: 'Perfect Attendance' }, desc: { zh: '完成 7 次每日航线', en: 'Complete 7 daily routes' }, check: { stat: 'dailiesDone', gte: 7 } },
  { id: 'alt_1000', icon: '🏔️', name: { zh: '千米高空', en: 'Kilometre High' }, desc: { zh: '飞到 1000 米高度', en: 'Reach 1000 m altitude' }, check: { stat: 'maxAlt', gte: 1000 } },
  { id: 'speed_300', icon: '🚀', name: { zh: '风驰电掣', en: 'Speed Demon' }, desc: { zh: '空速达到 300 km/h', en: 'Reach 300 km/h airspeed' }, check: { stat: 'maxSpeedKmh', gte: 300 } },
  { id: 'dist_500', icon: '🌍', name: { zh: '环球信使', en: 'World Courier' }, desc: { zh: '累计飞行 500 km', en: 'Fly 500 km in total' }, check: { stat: 'distanceKm', gte: 500 } },
  { id: 'time_5h', icon: '⏱️', name: { zh: '老飞行员', en: 'Old Hand' }, desc: { zh: '累计飞行 5 小时', en: 'Log 5 hours of flight time' }, check: { stat: 'flightSec', gte: 18000 } },
  { id: 'landings_25', icon: '🎖️', name: { zh: '降落专家', en: 'Landing Expert' }, desc: { zh: '成功降落 25 次', en: 'Land successfully 25 times' }, check: { stat: 'landings', gte: 25 } },
  { id: 'smooth_land', icon: '🪶', name: { zh: '羽毛着陆', en: 'Feather Landing' }, desc: { zh: '垂直速度小于 0.5 m/s 的完美降落', en: 'Land with sink under 0.5 m/s' }, check: { flag: 'featherLanding' } },
  { id: 'water_land', icon: '🌊', name: { zh: '水上漂', en: 'Water Walker' }, desc: { zh: '驾驶水上飞机在水面降落', en: 'Land the seaplane on water' }, check: { flag: 'waterLanding' } },
  { id: 'night_land', icon: '🌙', name: { zh: '夜航者', en: 'Night Flyer' }, desc: { zh: '在夜幕港湾完成降落', en: 'Land at Nightfall Harbour' }, check: { flag: 'nightLanding' } },
  { id: 'glide_far', icon: '🕊️', name: { zh: '御风而行', en: 'Wind Rider' }, desc: { zh: '滑翔机单次飞行 3 分钟以上', en: 'Stay up 3 minutes in the glider' }, check: { flag: 'glide3min' } },
  { id: 'crash_survive', icon: '🩹', name: { zh: '大难不死', en: 'Survivor' }, desc: { zh: '带着 50% 以上损伤成功降落', en: 'Land with over 50% damage' }, check: { flag: 'survivorLanding' } },
  { id: 'level_10', icon: '🦅', name: { zh: '王牌飞行员', en: 'Ace Pilot' }, desc: { zh: '飞行员等级达到 10', en: 'Reach Pilot Level 10' }, check: { flag: 'level10' } },
];

/* Daily route seed from a date string YYYY-MM-DD (same for everyone). */
function dailySeed(dateStr) {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i++) { h ^= dateStr.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 100000;
}
function todayStr(d) {
  d = d || new Date();
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
