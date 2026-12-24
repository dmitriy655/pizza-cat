'use strict';
/* ===== КОТОПИЦЦА (Спаси пиццу от кота) — AdsGram (боевой блок) + Мяудали + Лавка+ (баланс v2) ===== */
/* Скрипт самодостаточный: строит интерфейс и стили сам. */

// ---------- Баланс ----------
const CONFIG = {
  baseHP: 6, baseWalkTime: 6, minWalkTime: 2.5,
  hpGrowth: 1.15, speedGrowth: 0.97, knockback: 0.05, knockCooldown: 0.15,
  rewardBase: 10, rewardPerWave: 5,
  maxSlices: 8, regenWaves: 3, critMult: 2,
  ninjaFromWave: 5, ninjaChance: 0.3,
  bossEvery: 10,
};

// ---------- Реклама (AdsGram) ----------
const ADS_BLOCK_ID = '67590'; // боевой rewarded-блок платформы Pizza Cat
const ADS_SDK_URL = 'https://sad.adsgram.ai/js/sad.min.js';
const ADS_DEBUG = false; // БОЕВОЙ режим: реальные ролики и реальный доход. Не включать обратно без нужды.

const CAT_TYPES = {
  normal: { name: 'Кот-обжора', emoji: '🐱', hp: 1,   speed: 1,   reward: 1,   size: 56,
            desc: 'Обычный уличный кот. Идёт к пицце напролом.' },
  ninja:  { name: 'Кот-ниндзя', emoji: '🥷', hp: 0.8, speed: 0.8, reward: 1.5, size: 56,
            desc: 'Быстрый и увёртливый: каждый четвёртый удар уходит в молоко. Но два уворота подряд не бывает!' },
  boss:   { name: 'Кот-босс',   emoji: '🐯', hp: 4,   speed: 1.4, reward: 3,   size: 84,
            desc: 'Толстый, медленный и очень злой. Приходит каждая 10-я волна. Награда втрое жирнее.' },
};

const UPGRADES = {
  tap: {
    name: '👊 Пушистобой', baseCost: 25, mult: 1.35, max: 99,
    effect: lvl => 'База урона тапа: ' + (1 + lvl) + ' → ' + (2 + lvl) + '. Валерьянка умножает итог.'
  },
  valerian: {
    name: '🌿 Валерьянка', baseCost: 500, mult: 1.8, max: 4,
    effect: lvl => lvl >= 4
      ? 'Урон тапа усилен на 60% — максимум.'
      : 'Урон тапа +' + (lvl * 15) + '% → +' + ((lvl + 1) * 15) + '%'
  },
  catagon: {
    name: '🛸 Котогон-3000', baseCost: 500, mult: 2.0, max: 3,
    effect: lvl => {
      const cur = 2 / Math.pow(2, lvl), next = 2 / Math.pow(2, lvl + 1);
      return 'Дрон сам бьёт кота каждые ' + (cur >= 1 ? cur : cur.toFixed(1)) + ' с → ' + (next >= 1 ? next : next.toFixed(1)) + ' с. Не провоцирует увороты ниндзя!'
    }
  },
  salmon: {
    name: '🐟 Лососевый тариф', baseCost: 300, mult: 1.7, max: 3,
    effect: lvl => lvl >= 3
      ? 'Награда за волну +30% — максимум.'
      : 'Награда за волну +' + (lvl * 10) + '% → +' + ((lvl + 1) * 10) + '%'
  },
  crit: {
    name: '✨ Тапок правосудия', baseCost: 100, mult: 1.6, max: 3,
    effect: lvl => lvl >= 3
      ? 'Шанс крита: 40% — максимум. Крит бьёт вдвое сильнее.'
      : 'Иногда удар выходит вдвое сильнее. Шанс: ' + (10 + lvl * 10) + '% → ' + (20 + lvl * 10) + '%'
  },
  vacuum: {
    name: '🌀 Мышь-бухгалтер', baseCost: 200, mult: 1.5, max: 99,
    effect: lvl => 'Приносит ' + lvl + ' → ' + (lvl + 1) + ' 💰 в секунду, пока идёт бой'
  },
};

function costOf(u, lvl) { return Math.round(u.baseCost * Math.pow(u.mult, lvl)); }

// ---------- Достижения (Мяудали) ----------
// Чистые условия: только читают прогресс и сравнивают с целью.
// Ничего не меняют в игровых алгоритмах — сбоку пришить можно что угодно.
const ACHIEVEMENTS = [
  { id: 'wave10',  icon: '🐾', name: 'Разминка для лапок', desc: 'Дойти до 10-й волны',              check: () => state.bestWave >= 10 },
  { id: 'wave25',  icon: '🍽️', name: 'Середина застолья',  desc: 'Дойти до 25-й волны',              check: () => state.bestWave >= 25 },
  { id: 'wave50',  icon: '🥈', name: 'Полсотни прогнанных', desc: 'Дойти до 50-й волны',             check: () => state.bestWave >= 50 },
  { id: 'wave100', icon: '⚡', name: 'Быстрые лапки',        desc: 'Дойти до 100-й волны',             check: () => state.bestWave >= 100 },
  { id: 'boss1',   icon: '🎯', name: 'Первый толстяк',      desc: 'Прогнать первого кота-босса',      check: () => state.codex.boss.defeated >= 1 },
  { id: 'boss10',  icon: '👑', name: 'Боссоборец',          desc: 'Прогнать 10 котов-боссов',         check: () => state.codex.boss.defeated >= 10 },
  { id: 'boss25',  icon: '🗿', name: 'Гроза толстяков',     desc: 'Прогнать 25 котов-боссов',         check: () => state.codex.boss.defeated >= 25 },
  { id: 'ninja25', icon: '🥷', name: 'Ловец ниндзя',        desc: 'Прогнать 25 котов-ниндзя',         check: () => state.codex.ninja.defeated >= 25 },
  { id: 'def50',   icon: '🧹', name: 'Массовая оборона',    desc: 'Прогнать 50 котов за всё время',   check: () => totalDefeated() >= 50 },
  { id: 'def250',  icon: '🦸', name: 'Мяумоборец',          desc: 'Прогнать 250 котов за всё время',  check: () => totalDefeated() >= 250 },
  { id: 'upg10',   icon: '🔧', name: 'Мастер апгрейдов',    desc: 'Купить 10 уровней улучшений',      check: () => state.stat.upgradesBought >= 10 },
  { id: 'critmax', icon: '✨', name: 'Тапок века',          desc: 'Прокачать Тапок правосудия до максимума', check: () => state.upgrades.crit >= 3 },
  { id: 'coins1k', icon: '💰', name: 'Жирный кошелёк',      desc: 'Заработать 1000 монет за всё время', check: () => state.stat.totalCoins >= 1000 },
  { id: 'revive1', icon: '💫', name: 'Девятая жизнь',       desc: 'Воспользоваться второй жизнью',    check: () => state.stat.revives >= 1 },
  { id: 'x2five',  icon: '📺', name: 'Двойная порция',      desc: 'Активировать ×2 за волну 5 раз',   check: () => state.stat.x2 >= 5 },
  { id: 'val1',    icon: '🌿', name: 'Первая доза',         desc: 'Купить Валерьянку',                check: () => state.upgrades.valerian >= 1 },
  { id: 'valmax',  icon: '🌿', name: 'Передоз',             desc: 'Валерьянка на максимум (4 ур.)',   check: () => state.upgrades.valerian >= 4 },
  { id: 'drone',   icon: '🛸', name: 'Дрон на смене',       desc: 'Купить Котогон-3000',              check: () => state.upgrades.catagon >= 1 },
];

function totalDefeated() {
  let n = 0;
  for (const id in state.codex) n += state.codex[id].defeated;
  return n;
}

// Возвращает список только что открытых достижений (и помечает их в сейве).
function checkAchievements() {
  const got = [];
  for (const a of ACHIEVEMENTS) {
    if (state.achievements[a.id]) continue;
    let ok = false;
    try { ok = !!a.check(); } catch (e) {}
    if (ok) { state.achievements[a.id] = 1; got.push(a); }
  }
  if (got.length) saveState();
  return got;
}
function achLines(list) {
  let s = '';
  for (const a of list) s += '\n🏆 ' + a.name + '!';
  return s;
}

// ---------- Точки спавна и пицца ----------
const SPAWNS = [
  { x: 6, y: 8 }, { x: 94, y: 8 }, { x: 4, y: 35 }, { x: 96, y: 35 }, { x: 50, y: 6 },
];
const PIZZA = { x: 50, y: 88 };

// ---------- Сохранение ----------
const SAVE_KEY = 'pizza-cat-save';
function num(v, d) { return typeof v === 'number' && isFinite(v) ? v : d; }
function loadState() {
  let s = null;
  try { const raw = localStorage.getItem(SAVE_KEY); if (raw) s = JSON.parse(raw); } catch (e) {}
  s = s || {};
  const up = s.upgrades || {};
  const cx = s.codex || {};
  const st = s.stat || {};
  const achRaw = s.achievements || {};
  const codex = {};
  for (const id in CAT_TYPES) {
    const v = cx[id] || {};
    codex[id] = { met: v.met ? 1 : 0, defeated: Math.max(0, Math.floor(num(v.defeated, 0))) };
  }
  const achievements = {};
  for (const k in achRaw) if (achRaw[k]) achievements[k] = 1;
  const coins = Math.max(0, Math.floor(num(s.coins, 0)));
  const out = {
    coins: coins,
    bestWave: Math.max(0, Math.floor(num(s.bestWave, 0))),
    boostUntil: num(s.boostUntil, 0),
    hintShown: s.hintShown ? 1 : 0,
    stat: {
      upgradesBought: Math.max(0, Math.floor(num(st.upgradesBought, 0))),
      totalCoins: Math.max(0, Math.floor(num(st.totalCoins, 0))),
      revives: Math.max(0, Math.floor(num(st.revives, 0))),
      x2: Math.max(0, Math.floor(num(st.x2, 0))),
    },
    achievements: achievements,
    upgrades: {
      tap: Math.max(0, Math.floor(num(up.tap, 0))),
      crit: Math.min(3, Math.max(0, Math.floor(num(up.crit, 0)))),
      vacuum: Math.max(0, Math.floor(num(up.vacuum, 0))),
      valerian: Math.min(4, Math.max(0, Math.floor(num(up.valerian, 0)))),
      catagon: Math.min(3, Math.max(0, Math.floor(num(up.catagon, 0)))),
      salmon: Math.min(3, Math.max(0, Math.floor(num(up.salmon, 0)))),
    },
    codex: codex,
  };
  // Миграция старых сейвов: всё, что уже в кошельке, засчитываем как заработанное.
  if (out.stat.totalCoins < out.coins) out.stat.totalCoins = out.coins;
  return out;
}
function saveState() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {} }

// Все выдачи монет — только через addCoins, чтобы счётчик «заработано за всё время» не разъезжался.
function addCoins(n) {
  state.coins += n;
  state.stat.totalCoins += n;
}

let state = loadState();

// ---------- Производные показатели ----------
const tapDamage  = () => (1 + state.upgrades.tap) * (1 + 0.15 * state.upgrades.valerian);
const catagonInterval = () => state.upgrades.catagon ? 2 / Math.pow(2, state.upgrades.catagon) : 0;
const salmonMult = () => 1 + 0.1 * state.upgrades.salmon;
const critChance = () => Math.min(0.4, 0.1 + 0.1 * state.upgrades.crit);
const boostActive = () => state.boostUntil > Date.now();
const incomeRate = () => state.upgrades.vacuum * (boostActive() ? 2 : 1);
const fastStartWave = () => Math.max(2, Math.floor(state.bestWave / 2));
const fastStartAvailable = () => state.bestWave >= 10;

// ---------- Состояние игры ----------
const game = {
  running: false, paused: false, catState: 'idle',
  catHP: 0, catMaxHP: 1, walkTime: CONFIG.baseWalkTime,
  progress: 0, retreatTimer: 0, respawnTimer: 0, lastFrame: 0,
  wave: 1, slices: CONFIG.maxSlices, coinFrac: 0, spawn: SPAWNS[0],
  catType: 'normal', hitCount: 0, lastKnock: 0, catagonTimer: 0,
  x2Next: false,   // награда за рекламу: следующая волна даст двойные монеты
};

// ---------- Предупреждения (без спама) ----------
const warned = {};
function warnOnce(msg) { if (!warned[msg]) { warned[msg] = true; console.warn('[pizza-cat] ' + msg); } }
function bind(node, ev, fn) {
  if (node && typeof node.addEventListener === 'function') node.addEventListener(ev, fn);
  else warnOnce('Не удалось повесить обработчик «' + ev + '»: элемент не найден');
}

// ---------- Стили ----------
const CSS = `
*{margin:0;padding:0;box-sizing:border-box}
html,body{height:100%;font-family:"Segoe UI",Arial,sans-serif;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;overflow:hidden;touch-action:manipulation}
.hidden{display:none!important}
.screen{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:20px;z-index:1}
#screen-result{background:linear-gradient(160deg,#ffe9c9 0%,#ffd6a0 100%)}
body{background:#e8c9a0}
h1{font-size:34px;color:#5b3a1e;line-height:1.2;margin-bottom:16px}
#screen-menu{padding:0;justify-content:flex-end;overflow:hidden}
.menu-col{position:relative;width:min(100vw,56.25vh);height:100%;background:#e8c9a0;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;overflow:hidden}
.menu-bg-art{position:absolute;inset:-2%;background-image:url('menu-bg.jpg');background-size:cover;background-position:center top;animation:menuBreath 8s ease-in-out infinite;will-change:transform;z-index:0}
.menu-glow{position:absolute;left:0;right:0;bottom:0;height:46%;background:radial-gradient(ellipse at 50% 100%,rgba(255,170,60,.30),rgba(255,170,60,0) 68%);animation:fireFlicker 2.6s ease-in-out infinite;pointer-events:none;z-index:1}
@keyframes menuBreath{0%,100%{transform:scale(1)}50%{transform:scale(1.022)}}
@keyframes fireFlicker{0%,100%{opacity:.55}18%{opacity:.9}36%{opacity:.62}54%{opacity:.97}72%{opacity:.66}}
.menu-inner{position:relative;display:flex;flex-direction:column;align-items:center;width:100%;padding:0 20px 22px;z-index:2}
.stats{background:rgba(255,243,224,.85);border:2px solid #5d2e0c;border-radius:999px;padding:4px 16px;color:#5b3a1e;font-weight:bold;margin-bottom:14px;font-size:15px}
.big-btn{background:#c0392b;color:#fff3e0;border:3px solid #5d2e0c;border-radius:16px;font-size:22px;font-weight:bold;padding:13px 44px;cursor:pointer;box-shadow:0 4px 0 #8e3b1a;transition:transform .08s,box-shadow .08s,filter .15s}
.big-btn:hover{filter:brightness(1.07);transform:translateY(-2px);box-shadow:0 6px 0 #8e3b1a}
.big-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #8e3b1a}
.big-btn.play{animation:playBreath 2s ease-in-out infinite}
.big-btn.play:hover{animation-play-state:paused}
.big-btn.play:active{animation:none}
@keyframes playBreath{0%,100%{transform:scale(1)}50%{transform:scale(1.035)}}
.fast-btn{background:rgba(255,243,224,.85);color:#5b3a1e;border:2px solid #5d2e0c;border-radius:16px;box-shadow:0 3px 0 rgba(93,46,12,.45);margin-top:12px;font-size:17px;padding:10px 26px;transition:transform .08s,filter .15s}
.fast-btn:hover{filter:brightness(1.05)}
.fast-btn:active{transform:translateY(2px);box-shadow:0 1px 0 rgba(93,46,12,.45)}
.link-btn{background:none;border:none;color:#a06a3c;font-size:14px;margin-top:12px;cursor:pointer;text-decoration:underline;opacity:.8}
.link-btn.danger{color:#c0392b}
#screen-game{justify-content:flex-start;background:repeating-linear-gradient(90deg,#d9a05f 0,#d9a05f 98px,#d2964f 98px,#d2964f 100px)}
#hud{width:100%;display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:rgba(255,255,255,.75);border-radius:0 0 14px 14px;font-weight:bold;color:#5b3a1e;z-index:5}
.hud-left,.hud-right{display:flex;gap:10px;align-items:center}
.chip{background:#fff3bf;border-radius:10px;padding:2px 8px;font-size:13px}
#shop-btn,#ad-btn,#pause-btn{background:#fff;border:1px solid #d9a05f;border-radius:10px;font-size:20px;cursor:pointer;padding:2px 10px}
#field{position:relative;width:100%;flex:1;overflow:hidden}
#pizza{position:absolute;bottom:4%;left:50%;transform:translateX(-50%);font-size:84px;z-index:2;filter:drop-shadow(0 6px 6px rgba(0,0,0,.35))}
#pizza.shake{animation:shake .3s}
@keyframes shake{0%,100%{transform:translateX(-50%)}25%{transform:translateX(-55%) rotate(-6deg)}75%{transform:translateX(-45%) rotate(6deg)}}
#cat{position:absolute;font-size:56px;line-height:1;cursor:pointer;z-index:4;filter:drop-shadow(0 4px 4px rgba(0,0,0,.3));transition:opacity .4s,filter .1s;text-align:center;touch-action:none}
#cat.hit{filter:drop-shadow(0 0 12px #ff5722) brightness(1.4)}
#cat.dodge{animation:dodgeJump .3s}
@keyframes dodgeJump{0%,100%{margin-left:0}40%{margin-left:-28px}}
.cat-face{display:inline-block}
#hp-bar{width:60px;height:8px;background:rgba(0,0,0,.35);border-radius:4px;margin:2px auto 0;overflow:hidden}
#hp-fill{height:100%;width:100%;background:#51cf66;border-radius:4px;transition:width .15s,background .3s}
#hp-fill.warn{background:#ffd43b}
#hp-fill.crit{background:#ff6b6b}
#banner{position:absolute;top:40%;left:50%;transform:translate(-50%,-50%);background:rgba(43,26,8,.85);color:#ffd43b;font-size:20px;font-weight:bold;padding:14px 26px;border-radius:12px;z-index:10;white-space:normal;max-width:86%;line-height:1.35;text-align:center;opacity:0;transition:opacity .3s;pointer-events:none}
#banner.show{opacity:1}
.float-dmg{position:absolute;z-index:9;font-size:20px;font-weight:bold;color:#fff;text-shadow:0 0 3px #3d2410,0 1px 2px #3d2410,0 -1px 2px #3d2410,1px 0 2px #3d2410,-1px 0 2px #3d2410;pointer-events:none;animation:floatUp .8s ease-out forwards}
.float-dmg.crit{font-size:30px;color:#ff1f3d;text-shadow:0 0 10px #ffd43b,0 0 18px #ffd43b,0 2px 3px #3d2410;animation:critPop .9s ease-out forwards}
.float-dmg.miss{font-size:18px;color:#dbe4ff;text-shadow:0 1px 2px #22335d}
@keyframes floatUp{from{transform:translate(-50%,0);opacity:1}to{transform:translate(-50%,-60px);opacity:0}}
@keyframes critPop{0%{transform:translate(-50%,0) scale(1.5);opacity:1}30%{transform:translate(-50%,-10px) scale(1.2)}100%{transform:translate(-50%,-70px) scale(1);opacity:0}}
#shop-overlay,#codex-overlay,#ads-overlay,#pause-overlay{position:fixed;inset:0;background:rgba(43,26,8,.6);display:flex;align-items:center;justify-content:center;z-index:20}
#shop-panel,#ads-panel,#pause-panel{background:#fff8e7;border-radius:18px;padding:22px;max-width:420px;width:92%;max-height:86vh;overflow:auto;box-shadow:0 10px 40px rgba(0,0,0,.4);text-align:center}
#pause-panel{max-width:320px;width:80%}
#shop-panel h2{color:#5b3a1e;margin-bottom:6px}
.shop-coins{color:#a06a3c;font-weight:bold;margin-bottom:14px}
.shop-note{color:#2a9d4c;font-weight:bold;margin-bottom:10px;line-height:1.4}
.shop-item{border:1px solid #e3c9a5;border-radius:12px;padding:12px;margin-bottom:10px;text-align:left}
.shop-item .name{font-weight:bold;color:#5b3a1e}
.shop-item .desc{color:#7a5230;font-size:14px;margin:4px 0 8px}
.shop-item .codex-counter{color:#a06a3c;font-size:13px;font-weight:bold}
.ach-locked{opacity:.55}
.codex-header{font-weight:bold;color:#5b3a1e;text-align:left;margin:10px 0 6px;font-size:16px}
.buy-btn{background:#e8590c;color:#fff;border:none;border-radius:10px;padding:8px 16px;font-weight:bold;cursor:pointer}
.buy-btn:disabled{background:#b0a08c;cursor:default}
.buy-btn.max{background:#f59f00;color:#5b3a1e}
#ads-panel h2,#pause-panel h2{color:#5b3a1e;margin-bottom:6px}
.ads-note{color:#7a5230;font-size:14px;margin-bottom:14px;line-height:1.5}
.reward-btn{background:#34c759;color:#fff;border:none;border-radius:10px;padding:10px 16px;font-weight:bold;cursor:pointer;width:100%;margin-bottom:10px;font-size:16px}
.reward-btn:disabled{background:#b0a08c;cursor:default}
#btn-revive{background:#34c759;box-shadow:0 4px 0 #2a9d4c;margin-top:14px}
#btn-revive:active{box-shadow:0 1px 0 #2a9d4c}
#btn-resume{margin-top:12px}
.result-text{color:#7a5230;font-size:18px;line-height:1.6;margin-bottom:10px}
.new-record{color:#e8590c;font-weight:bold;font-size:20px;margin-bottom:20px}
`;

function injectStyles() {
  const mv = document.createElement('meta');
  mv.name = 'viewport';
  mv.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no';
  document.head.appendChild(mv);
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.appendChild(s);
  const fav = document.createElement('link');
  fav.rel = 'icon';
  fav.href = 'data:,';
  document.head.appendChild(fav);
}

// ---------- DOM ----------
const el = {};
function h(tag, cls, parent) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (parent) parent.appendChild(e);
  return e;
}

function buildUI() {
  // ===== Меню =====
  const menu = h('div', 'screen', document.body); menu.id = 'screen-menu';
  const col = h('div', 'menu-col', menu);
  h('div', 'menu-bg-art', col);
  h('div', 'menu-glow', col);
  const menuInner = h('div', 'menu-inner', col);
  el.menuStats = h('div', 'stats', menuInner);
  el.btnPlay = h('button', 'big-btn play', menuInner); el.btnPlay.textContent = 'Играть';
  el.btnFastMenu = h('button', 'big-btn fast-btn hidden', menuInner);
  el.btnCodex = h('button', 'big-btn fast-btn', menuInner); el.btnCodex.textContent = '🏆 Мяудали';
  el.btnReset = h('button', 'link-btn danger', menuInner); el.btnReset.textContent = 'Сбросить прогресс';

  // ===== Игра =====
  const gs = h('div', 'screen hidden', document.body); gs.id = 'screen-game';
  const hud = h('div', null, gs); hud.id = 'hud';
  const left = h('div', 'hud-left', hud);
  el.coins = h('span', null, left);
  el.income = h('span', 'chip hidden', left);
  const mid = h('div', null, hud);
  el.wave = h('div', null, mid);
  el.slices = h('div', null, mid);
  const right = h('div', 'hud-right', hud);
  el.btnPause = h('button', null, right); el.btnPause.id = 'pause-btn'; el.btnPause.textContent = '⏸'; el.btnPause.title = 'Пауза';
  el.btnAd = h('button', null, right); el.btnAd.id = 'ad-btn'; el.btnAd.textContent = '📺'; el.btnAd.title = 'Бонусы за рекламу';
  el.btnShop = h('button', null, right); el.btnShop.id = 'shop-btn'; el.btnShop.textContent = '🛒';
  const field = h('div', null, gs); field.id = 'field'; el.field = field;
  el.pizza = h('div', null, field); el.pizza.id = 'pizza'; el.pizza.textContent = '🍕';
  el.cat = h('div', null, field); el.cat.id = 'cat';
  el.catFace = h('span', 'cat-face', el.cat); el.catFace.textContent = '🐱';
  el.hpBar = h('div', null, el.cat); el.hpBar.id = 'hp-bar';
  el.hpFill = h('div', null, el.hpBar); el.hpFill.id = 'hp-fill';
  el.banner = h('div', 'hidden', field); el.banner.id = 'banner';

  // ===== Пауза =====
  const pov = h('div', 'hidden', document.body); pov.id = 'pause-overlay'; el.pauseOverlay = pov;
  const ppanel = h('div', null, pov); ppanel.id = 'pause-panel';
  h('h2', null, ppanel).textContent = '⏸ Пауза';
  el.btnResume = h('button', 'big-btn', ppanel); el.btnResume.id = 'btn-resume'; el.btnResume.textContent = 'Продолжить';
  el.btnPauseMenu = h('button', 'link-btn', ppanel); el.btnPauseMenu.textContent = 'В меню';

  // ===== Результат =====
  const rs = h('div', 'screen hidden', document.body); rs.id = 'screen-result';
  h('h1', null, rs).textContent = 'Забег окончен';
  el.resultText = h('div', 'result-text', rs);
  el.resultNew = h('div', 'new-record hidden', rs);
  el.btnRetry = h('button', 'big-btn', rs); el.btnRetry.textContent = 'Ещё раз';
  el.btnRevive = h('button', 'big-btn', rs); el.btnRevive.id = 'btn-revive';
  el.btnRevive.classList.add('hidden');
  el.btnRevive.textContent = '❤️ Вторая жизнь (📺 +3 пиццы)';
  el.btnFastResult = h('button', 'big-btn fast-btn hidden', rs);
  el.btnMenu = h('button', 'link-btn', rs); el.btnMenu.textContent = 'В меню';

  // ===== Магазин =====
  const ov = h('div', 'hidden', document.body); ov.id = 'shop-overlay'; el.shopOverlay = ov;
  const panel = h('div', null, ov); panel.id = 'shop-panel';
  h('h2', null, panel).textContent = '🛒 Лавка';
  el.shopCoins = h('div', 'shop-coins', panel);
  el.shopNote = h('div', 'shop-note hidden', panel);
  el.shopList = h('div', null, panel);
  el.btnCloseShop = h('button', 'big-btn', panel); el.btnCloseShop.textContent = 'Продолжить';
  el.shopItems = {};

  // ===== Мяудали (достижения + коты) =====
  const cov = h('div', 'hidden', document.body); cov.id = 'codex-overlay'; el.codexOverlay = cov;
  const cpanel = h('div', null, cov); cpanel.id = 'shop-panel';
  h('h2', null, cpanel).textContent = '🏆 Мяудали';
  el.codexList = h('div', null, cpanel);
  el.btnCloseCodex = h('button', 'big-btn', cpanel); el.btnCloseCodex.textContent = 'Закрыть';

  // ===== Бонусы за рекламу =====
  const aov = h('div', 'hidden', document.body); aov.id = 'ads-overlay'; el.adsOverlay = aov;
  const apanel = h('div', null, aov); apanel.id = 'ads-panel';
  h('h2', null, apanel).textContent = '📺 Бонусы за рекламу';
  el.adsNote = h('div', 'ads-note', apanel);
  el.adsNote.textContent = 'Посмотри короткий ролик — получи бонус. Досматривай до конца, иначе награда не придёт!';
  el.btnAdX2 = h('button', 'reward-btn', apanel);
  el.btnAdBoost = h('button', 'reward-btn', apanel);
  el.btnCloseAds = h('button', 'big-btn', apanel); el.btnCloseAds.textContent = 'Закрыть';
}

function showScreen(name) {
  const map = { menu: 'screen-menu', game: 'screen-game', result: 'screen-result' };
  for (const k in map) {
    const s = document.getElementById(map[k]);
    if (s) s.classList.toggle('hidden', k !== name);
    else warnOnce('Не найден экран: ' + map[k]);
  }
}

// ---------- Обновление интерфейса ----------
function updateUI() {
  el.coins.textContent = '💰 ' + Math.floor(state.coins);
  el.wave.textContent = 'Волна ' + game.wave;
  el.slices.textContent = '🍕'.repeat(Math.max(0, game.slices)) || '—';
  el.income.classList.toggle('hidden', incomeRate() <= 0);
  el.income.textContent = (boostActive() ? '⚡×2 🌀 +' : '🌀 +') + incomeRate() + '/сек';
  const pct = Math.max(0, (game.catHP / game.catMaxHP) * 100);
  el.hpFill.style.width = pct + '%';
  el.hpFill.className = pct > 50 ? '' : (pct > 20 ? 'warn' : 'crit');
}

function updateMenuButtons() {
  el.menuStats.textContent = '💰 ' + Math.floor(state.coins) + ' · Рекорд: ' + state.bestWave + ' волн';
  const ok = fastStartAvailable(), w = fastStartWave();
  el.btnFastMenu.classList.toggle('hidden', !ok);
  el.btnFastMenu.textContent = '💨 Быстрый старт: с волны ' + w;
  el.btnFastResult.classList.toggle('hidden', !ok);
  el.btnFastResult.textContent = '💨 Быстрый старт: с волны ' + w;
}

// ---------- Кот: не даём уехать за край экрана ----------
function placeCat() {
  const s = game.spawn || SPAWNS[0];
  let x = s.x + (PIZZA.x - s.x) * game.progress;
  const y = s.y + (PIZZA.y - s.y) * game.progress;
  const sizePx = parseFloat(el.cat.style.fontSize) || 56;
  const fieldW = el.field.clientWidth || 360;
  const halfPct = Math.min(12, (sizePx * 0.5 / fieldW) * 100);
  x = Math.min(100 - halfPct, Math.max(halfPct, x));
  el.cat.style.left = x + '%';
  el.cat.style.top = y + '%';
}

function pickCatType() {
  if (game.wave % CONFIG.bossEvery === 0) return 'boss';
  if (game.wave >= CONFIG.ninjaFromWave && Math.random() < CONFIG.ninjaChance) return 'ninja';
  return 'normal';
}

function spawnCat() {
  const w = game.wave - 1;
  const t = pickCatType();
  const def = CAT_TYPES[t];
  game.catType = t;
  game.catMaxHP = Math.max(1, Math.round(CONFIG.baseHP * Math.pow(CONFIG.hpGrowth, w) * def.hp));
  game.catHP = game.catMaxHP;
  game.walkTime = Math.max(CONFIG.minWalkTime, CONFIG.baseWalkTime * Math.pow(CONFIG.speedGrowth, w)) * def.speed;
  game.progress = 0;
  game.catState = 'walking';
  game.hitCount = 0;
  game.catagonTimer = catagonInterval();
  game.spawn = SPAWNS[Math.floor(Math.random() * SPAWNS.length)];
  el.catFace.textContent = def.emoji;
  el.catFace.style.transform = game.spawn.x > 50 ? 'scaleX(-1)' : '';
  el.cat.style.opacity = '1';
  el.cat.style.fontSize = def.size + 'px';
  if (t === 'boss') showBanner('🐯 Босс идёт!');
  updateUI();
}

// ---------- Цифры урона ----------
function spawnFloat(text, cls) {
  const s = h('span', 'float-dmg' + (cls ? ' ' + cls : ''), el.field);
  s.textContent = text;
  s.style.left = el.cat.style.left;
  s.style.top = el.cat.style.top;
  setTimeout(() => s.remove(), 1000);
}

// ---------- Удар ----------
function autoHit() {
  const isCrit = Math.random() < critChance();
  const dmg = tapDamage() * (isCrit ? CONFIG.critMult : 1);
  game.catHP -= dmg;
  el.cat.classList.remove('hit');
  void el.cat.offsetWidth;
  el.cat.classList.add('hit');
  spawnFloat('-' + Math.round(dmg) + ' 🛸', isCrit ? 'crit' : '');
  if (game.catHP <= 0) waveCleared();
  updateUI();
}

function onTap(e) {
  e.preventDefault();
  if (!game.running || game.paused || game.catState !== 'walking') return;
  game.hitCount++;
  if (game.catType === 'ninja' && game.hitCount % 4 === 0) {
    spawnFloat('💨 мимо!', 'miss');
    el.cat.classList.remove('dodge');
    void el.cat.offsetWidth;
    el.cat.classList.add('dodge');
    return;
  }
  const isCrit = Math.random() < critChance();
  game.catHP -= tapDamage() * (isCrit ? CONFIG.critMult : 1);
  const now = performance.now();
  if (now - game.lastKnock >= CONFIG.knockCooldown) {
    game.lastKnock = now;
    game.progress = Math.max(0, game.progress - CONFIG.knockback);
  }
  el.cat.classList.remove('hit');
  void el.cat.offsetWidth;
  el.cat.classList.add('hit');
  spawnFloat('-' + Math.round(tapDamage() * (isCrit ? CONFIG.critMult : 1)), isCrit ? 'crit' : '');
  if (game.catHP <= 0) waveCleared();
  updateUI();
}

// ---------- Волны ----------
function waveCleared() {
  const def = CAT_TYPES[game.catType];
  let reward = Math.round((CONFIG.rewardBase + game.wave * CONFIG.rewardPerWave) * def.reward * salmonMult());
  const doubled = game.x2Next;
  if (doubled) { reward *= 2; game.x2Next = false; }
  addCoins(reward);
  state.bestWave = Math.max(state.bestWave, game.wave);
  const rec = state.codex[game.catType];
  const firstMeet = !rec.met;
  rec.met = 1;
  rec.defeated++;
  saveState();
  const newAch = checkAchievements();
  if (game.wave % CONFIG.regenWaves === 0 && game.slices < CONFIG.maxSlices) game.slices++;
  let txt = '+' + reward + ' 💰  Волна ' + game.wave + ' отбита!';
  if (doubled) txt = '📺 ×2! ' + txt;
  if (firstMeet) txt += '\n🐱 Мяудали пополнены!';
  txt += achLines(newAch);
  showBanner(txt);
  game.catState = 'dying';
  game.respawnTimer = 1.2;
  updateMenuButtons();
  updateUI();
}

function catBites() {
  game.slices--;
  el.pizza.classList.remove('shake');
  void el.pizza.offsetWidth;
  el.pizza.classList.add('shake');
  if (game.slices <= 0) { endRun(); return; }
  game.catState = 'retreating';
  game.retreatTimer = 1.5;
}

function endRun() {
  game.running = false;
  el.cat.style.opacity = '0';
  const reached = game.wave;
  const isNew = reached > state.bestWave;
  if (isNew) {
    state.bestWave = reached;
    saveState();
    console.log('[pizza-cat] Новый рекорд: ' + reached + ' волн');
  }
  checkAchievements(); // тихо: баннер на экране результата не виден, галочки появятся в Мяудалие
  el.resultText.textContent = 'Пицца съедена 😿 Дошёл до волны ' + reached +
    '. Рекорд: ' + state.bestWave + '. Кот обиделся. Кот вернётся.';
  el.resultNew.classList.toggle('hidden', !isNew);
  el.btnRevive.classList.remove('hidden');
  if (isNew) el.resultNew.textContent = '🎉 Новый рекорд: ' + reached + '!';
  updateMenuButtons();
  showScreen('result');
}

function showBanner(text) {
  el.banner.textContent = text;
  el.banner.classList.remove('hidden');
  requestAnimationFrame(() => el.banner.classList.add('show'));
  const dur = text.length > 34 ? 2200 : 1400;
  setTimeout(() => {
    el.banner.classList.remove('show');
    setTimeout(() => el.banner.classList.add('hidden'), 400);
  }, dur);
}

// ---------- Забег ----------
function startRun(startWave) {
  game.wave = Math.max(1, Math.floor(startWave || 1));
  game.slices = CONFIG.maxSlices;
  game.coinFrac = 0;
  game.running = true;
  game.paused = false;
  game.x2Next = false;
  game.lastFrame = performance.now();
  showScreen('game');
  if (!state.hintShown) {
    state.hintShown = 1; saveState();
    setTimeout(function () { showBanner('Кот лезет к пицце! Тапай по нему, чтобы прогнать и заработать монеты 🐾'); }, 350);
  }
  spawnCat();
  if (game.wave > 1 && game.wave % CONFIG.bossEvery !== 0) showBanner('💨 Быстрый старт: волна ' + game.wave);
}

// ---------- Пауза ----------
function openPause() {
  game.paused = true;
  el.pauseOverlay.classList.remove('hidden');
}
function resumeGame() {
  el.pauseOverlay.classList.add('hidden');
  game.paused = false;
  game.lastFrame = performance.now();
}
function toMenuFromPause() {
  el.pauseOverlay.classList.add('hidden');
  game.running = false;
  game.paused = false;
  showScreen('menu');
  updateMenuButtons();
}

// ---------- Магазин ----------
let shopNoteTimer = null;
function openShop() {
  game.paused = true;
  refreshShop();
  const ov = el.shopOverlay || document.getElementById('shop-overlay');
  if (ov) ov.classList.remove('hidden');
  else warnOnce('Магазин не найден на странице');
}
function closeShop() {
  const ov = el.shopOverlay || document.getElementById('shop-overlay');
  if (ov) ov.classList.add('hidden');
  game.paused = false;
  game.lastFrame = performance.now();
}
function refreshShop() {
  el.shopCoins.textContent = '💰 ' + Math.floor(state.coins);
  for (const id in UPGRADES) {
    const u = UPGRADES[id], lvl = state.upgrades[id];
    if (!el.shopItems[id]) {
      const item = h('div', 'shop-item', el.shopList);
      const nm = h('div', 'name', item);
      const ds = h('div', 'desc', item);
      const b = h('button', 'buy-btn', item);
      bind(b, 'click', () => buy(id));
      el.shopItems[id] = { btn: b, name: nm, desc: ds };
    }
    const it = el.shopItems[id];
    const maxed = lvl >= u.max;
    it.name.textContent = u.name + (maxed ? ' — МАКС' : '');
    it.desc.textContent = u.effect(lvl);
    if (maxed) {
      it.btn.textContent = 'Максимум';
      it.btn.disabled = true;
      it.btn.classList.add('max');
    } else {
      const c = costOf(u, lvl);
      it.btn.textContent = 'Купить — ' + c + ' 💰';
      it.btn.disabled = state.coins < c;
      it.btn.classList.remove('max');
    }
  }
}
function buy(id) {
  const u = UPGRADES[id], lvl = state.upgrades[id];
  if (lvl >= u.max) return;
  const c = costOf(u, lvl);
  if (state.coins < c) return;
  state.coins -= c;
  state.upgrades[id] = lvl + 1;
  state.stat.upgradesBought++;
  saveState();
  const newAch = checkAchievements();
  if (newAch.length && el.shopNote) {
    el.shopNote.textContent = '🏆 Открыто: ' + newAch.map(a => a.name).join(', ');
    el.shopNote.classList.remove('hidden');
    if (shopNoteTimer) clearTimeout(shopNoteTimer);
    shopNoteTimer = setTimeout(() => el.shopNote.classList.add('hidden'), 4000);
  }
  refreshShop();
  updateUI();
}

// ---------- Мяудали ----------
function openCodex() { refreshCodex(); el.codexOverlay.classList.remove('hidden'); }
function closeCodex() { el.codexOverlay.classList.add('hidden'); }
function refreshCodex() {
  el.codexList.innerHTML = '';
  const unlocked = ACHIEVEMENTS.filter(a => state.achievements[a.id]).length;
  const headA = h('div', 'codex-header', el.codexList);
  headA.textContent = '🏆 Достижения: ' + unlocked + ' из ' + ACHIEVEMENTS.length;
  for (const a of ACHIEVEMENTS) {
    const got = !!state.achievements[a.id];
    const item = h('div', 'shop-item ach-item' + (got ? '' : ' ach-locked'), el.codexList);
    h('div', 'name', item).textContent = (got ? a.icon : '🔒') + ' ' + a.name;
    h('div', 'desc', item).textContent = got ? 'Получено!' : a.desc;
  }
  const headC = h('div', 'codex-header', el.codexList);
  headC.textContent = '🐱 Коты';
  for (const id in CAT_TYPES) {
    const def = CAT_TYPES[id], rec = state.codex[id];
    const item = h('div', 'shop-item', el.codexList);
    if (rec.met) {
      h('div', 'name', item).textContent = def.emoji + ' ' + def.name;
      h('div', 'desc', item).textContent = def.desc;
      h('div', 'codex-counter', item).textContent = 'Побеждено: ' + rec.defeated;
    } else {
      h('div', 'name', item).textContent = '❓ ???';
      h('div', 'desc', item).textContent = 'Ещё не встречался. Побей его в бою!';
    }
  }
}

// ---------- Сброс прогресса (двухступенчатый) ----------
let resetArmed = false;
function onReset() {
  if (!resetArmed) {
    resetArmed = true;
    el.btnReset.textContent = 'Точно стереть всё? Нажми ещё раз';
  } else {
    resetArmed = false;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    state = loadState();
    el.btnReset.textContent = 'Сбросить прогресс';
    updateMenuButtons();
    showBanner('Прогресс сброшен. С чистого листа!');
  }
}

// ---------- Главный цикл ----------
function tick(ts) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (ts - game.lastFrame) / 1000 || 0);
  game.lastFrame = ts;
  if (!game.running || game.paused) return;

  if (incomeRate() > 0) {
    game.coinFrac += incomeRate() * dt;
    if (game.coinFrac >= 1) {
      const add = Math.floor(game.coinFrac);
      game.coinFrac -= add;
      addCoins(add);
      saveState();
    }
  }

  if (game.catState === 'walking') {
    if (catagonInterval() > 0) {
      game.catagonTimer -= dt;
      if (game.catagonTimer <= 0) { game.catagonTimer = catagonInterval(); autoHit(); }
    }
    game.progress += dt / game.walkTime;
    if (game.progress >= 1) { game.progress = 1; placeCat(); catBites(); }
    else placeCat();
  } else if (game.catState === 'retreating') {
    game.retreatTimer -= dt;
    game.progress = Math.max(0, game.retreatTimer / 1.5);
    placeCat();
    if (game.retreatTimer <= 0) { game.wave++; spawnCat(); }
  } else if (game.catState === 'dying') {
    game.respawnTimer -= dt;
    el.cat.style.opacity = String(Math.max(0, game.respawnTimer / 1.2));
    if (game.respawnTimer <= 0) { game.wave++; spawnCat(); }
  }
  updateUI();
}

// ---------- Реклама AdsGram ----------
let adsController = null;
let adsLoading = false;
let adsLoadWaiters = [];

function tryInitController() {
  if (adsController) return true;
  if (window.Adsgram && typeof window.Adsgram.init === 'function') {
    try {
      const opts = { blockId: ADS_BLOCK_ID, debug: ADS_DEBUG };
      if (ADS_DEBUG) opts.debugBannerType = 'RewardedVideo';
      adsController = window.Adsgram.init(opts);
      console.log('[pizza-cat] AdsGram подключён, блок ' + ADS_BLOCK_ID + (ADS_DEBUG ? ' (тестовый режим)' : ' (боевой режим)'));
      return true;
    } catch (e) {
      console.warn('[pizza-cat] Ошибка создания контроллера:', e);
    }
  }
  return false;
}

function ensureAds() {
  if (tryInitController()) return Promise.resolve(adsController);
  if (!ADS_BLOCK_ID) return Promise.reject(new Error('блок не задан'));
  if (adsLoading) {
    return new Promise((resolve, reject) => adsLoadWaiters.push({ resolve, reject }));
  }
  adsLoading = true;
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = ADS_SDK_URL;
    s.async = true;
    s.onload = () => {
      adsLoading = false;
      if (tryInitController()) {
        adsLoadWaiters.forEach(w => w.resolve(adsController));
        resolve(adsController);
      } else {
        const err = new Error('SDK загрузился, но не смог инициализироваться');
        adsLoadWaiters.forEach(w => w.reject(err));
        reject(err);
      }
      adsLoadWaiters = [];
    };
    s.onerror = () => {
      adsLoading = false;
      const err = new Error('рекламный модуль не скачался — проверь интернет или зайди позже');
      adsLoadWaiters.forEach(w => w.reject(err));
      reject(err);
      adsLoadWaiters = [];
    };
    document.head.appendChild(s);
  });
}

function describeAdError(err) {
  if (!err) return 'без деталей';
  if (typeof err === 'string') return err;
  if (err.message) return err.message;
  if (err.description) return err.description;
  try { const s = JSON.stringify(err); if (s && s !== '{}') return s; } catch (e) {}
  return String(err);
}

function tellUser(msg) {
  try {
    const wa = window.Telegram && window.Telegram.WebApp;
    if (wa && typeof wa.showPopup === 'function') {
      wa.showPopup({ title: 'Реклама', message: msg });
      return;
    }
  } catch (e) {}
  try { alert(msg); } catch (e2) { console.warn('[pizza-cat] ' + msg); }
}

function watchAd(onReward) {
  if (el.adsNote) el.adsNote.textContent = 'Запускаю рекламу…';
  ensureAds().then(ctrl => {
    let settled = false;
    const finish = (rewarded, err) => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      if (rewarded) {
        adsController = ctrl; // рабочий контроллер оставляем на следующие показы
        onReward();
      } else {
        adsController = null; // сброс: следующий тап создаст контроллер заново
        const msg = 'Ролик не показался (' + describeAdError(err) + '). Игра тут ни при чём — рекламный сервер не отдал ролик. Попробуй ещё раз через минуту.';
        if (el.adsNote) el.adsNote.textContent = msg;
        tellUser(msg);
      }
    };
    // Часовой охраняет только ЗАГРУЗКУ ролика. Как только SDK показал первый
    // кадр (onStart) — таймер снимается: дальше ролик может идти сколько угодно.
    const watchdog = setTimeout(() => finish(false, 'нет ответа за 12 сек — вероятно, нет доступной рекламы'), 12000);
    try {
      if (typeof ctrl.addEventListener === 'function') {
        ctrl.addEventListener('onStart', () => clearTimeout(watchdog));
      }
    } catch (e) {}
    ctrl.show().then(
      () => finish(true),
      err => finish(false, err)
    );
  }).catch(err => {
    console.warn('[pizza-cat] Реклама недоступна:', err);
    const msg = 'Реклама сейчас не отвечает (' + describeAdError(err) + '). Подожди пару секунд и попробуй снова.';
    if (el.adsNote) el.adsNote.textContent = msg;
    tellUser(msg);
  });
}

function refreshAdsPanel() {
  el.adsNote.textContent = 'Посмотри короткий ролик — получи бонус. Досматривай до конца, иначе награда не придёт!';
  const boost = boostActive();
  const mins = Math.ceil((state.boostUntil - Date.now()) / 60000);
  el.btnAdX2.textContent = game.x2Next
    ? '✔ ×2 за волну уже активно — просмотри ролик, чтобы активировать снова'
    : '📺 Награда за волну ×2';
  el.btnAdX2.disabled = game.x2Next;
  el.btnAdBoost.textContent = boost
    ? '✔ Буст уже идёт: ещё ' + mins + ' мин'
    : '⚡ Час бухгалтера ×2 (деньги капают вдвое 60 минут)';
  el.btnAdBoost.disabled = boost;
}

function openAds() {
  refreshAdsPanel();
  if (game.running) game.paused = true; // открыл панель — коты замерли сразу
  el.adsOverlay.classList.remove('hidden');
}
function closeAds() {
  el.adsOverlay.classList.add('hidden');
  if (game.running) { game.paused = false; game.lastFrame = performance.now(); }
}

// ---------- Запуск ----------
injectStyles();
buildUI();

bind(el.btnPlay, 'click', () => startRun(1));
bind(el.btnFastMenu, 'click', () => startRun(fastStartWave()));
bind(el.btnFastResult, 'click', () => startRun(fastStartWave()));
bind(el.btnRetry, 'click', () => startRun(1));
bind(el.btnMenu, 'click', () => { showScreen('menu'); updateMenuButtons(); });
bind(el.btnShop, 'click', openShop);
bind(el.btnAd, 'click', openAds);
bind(el.btnPause, 'click', openPause);
bind(el.btnResume, 'click', resumeGame);
bind(el.btnPauseMenu, 'click', toMenuFromPause);
bind(el.btnCloseAds, 'click', closeAds);
bind(el.adsOverlay, 'click', e => { if (e.target === el.adsOverlay) closeAds(); });
bind(el.btnAdX2, 'click', () => watchAd(() => {
  game.x2Next = true;
  state.stat.x2++;
  saveState();
  const newAch = checkAchievements();
  closeAds();
  showBanner('📺 ×2 активно: следующая отбита волна даст двойные монеты!' + achLines(newAch));
}));
bind(el.btnAdBoost, 'click', () => watchAd(() => {
  state.boostUntil = Date.now() + 60 * 60 * 1000;
  saveState();
  closeAds();
  showBanner('⚡ Час бухгалтера ×2 включён!');
}));
bind(el.btnRevive, 'click', () => watchAd(() => {
  game.slices = 3;
  game.catState = 'retreating';
  game.retreatTimer = 1.5;
  game.running = true;
  game.paused = false;
  game.lastFrame = performance.now();
  state.stat.revives++;
  saveState();
  const newAch = checkAchievements();
  showScreen('game');
  showBanner('❤️ Вторая жизнь! +3 пиццы, волна продолжается' + achLines(newAch));
}));
bind(el.btnCloseShop, 'click', closeShop);
bind(el.shopOverlay, 'click', e => { if (e.target === el.shopOverlay) closeShop(); });
bind(el.btnCodex, 'click', openCodex);
bind(el.btnCloseCodex, 'click', closeCodex);
bind(el.codexOverlay, 'click', e => { if (e.target === el.codexOverlay) closeCodex(); });
bind(el.btnReset, 'click', onReset);
bind(el.cat, 'pointerdown', onTap);
document.addEventListener('dblclick', e => e.preventDefault());

// Начальная попытка подгрузить SDK в фоне (не блокирует игру; при неудаче
// попробуем снова при первом тапе по рекламе)
tryInitController();
if (!adsController && !adsLoading) {
  const s = document.createElement('script');
  s.src = ADS_SDK_URL;
  s.async = true;
  s.onload = () => tryInitController();
  document.head.appendChild(s);
}

showScreen('menu');
updateMenuButtons();
updateUI();
requestAnimationFrame(tick);
