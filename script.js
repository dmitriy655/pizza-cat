'use strict';
/* ===== СПАСИ ПИЦЦУ ОТ КОТА — этап 6: Котоспех (достижения) ===== */
/* Скрипт самодостаточный: строит интерфейс и стили сам. */

// ---------- Баланс ----------
const CONFIG = {
  baseHP: 6, baseWalkTime: 6, minWalkTime: 2.5,
  hpGrowth: 1.15, speedGrowth: 0.97, knockback: 0.15,
  rewardBase: 10, rewardPerWave: 5,
  maxSlices: 8, regenWaves: 3, critMult: 2,
  ninjaFromWave: 5, ninjaChance: 0.3,
  bossEvery: 10,
};

// ---------- Реклама (AdsGram) ----------
const ADS_BLOCK_ID = '67568'; // rewarded-блок из кабинета AdsGram
const ADS_SDK_URL = 'https://sad.adsgram.ai/js/sad.min.js';
const ADS_DEBUG = true; // тестовый режим SDK: всегда отдаёт тестовый баннер и пишет логи в консоль.
                        // Когда рекламу проверим и переключимся на рабочий блок — поставить false.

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
    effect: lvl => 'Тап бьёт сильнее. Сейчас урон: ' + (1 + lvl) + ', станет: ' + (2 + lvl)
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
  const codex = {};
  const achOut = {};
  const savedAch = s.ach || {};
  for (const k in savedAch) if (savedAch[k]) achOut[k] = 1;
  for (const id in CAT_TYPES) {
    const v = cx[id] || {};
    codex[id] = { met: v.met ? 1 : 0, defeated: Math.max(0, Math.floor(num(v.defeated, 0))) };
  }
  return {
    coins: Math.max(0, Math.floor(num(s.coins, 0))),
    bestWave: Math.max(0, Math.floor(num(s.bestWave, 0))),
    boostUntil: num(s.boostUntil, 0),
    upgrades: {
      tap: Math.max(0, Math.floor(num(up.tap, 0))),
      crit: Math.min(3, Math.max(0, Math.floor(num(up.crit, 0)))),
      vacuum: Math.max(0, Math.floor(num(up.vacuum, 0))),
    },
    codex: codex,
    ach: achOut,
    revives: Math.max(0, Math.floor(num(s.revives, 0))),
    x2Count: Math.max(0, Math.floor(num(s.x2Count, 0))),
    coinsEarned: Math.max(0, Math.floor(num(s.coinsEarned, 0))),
  };
}
function saveState() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {} }

let state = loadState();

// ---------- Производные показатели ----------
const tapDamage  = () => 1 + state.upgrades.tap;
const critChance = () => Math.min(0.4, 0.1 + 0.1 * state.upgrades.crit);
const boostActive = () => state.boostUntil > Date.now();
const incomeRate = () => state.upgrades.vacuum * (boostActive() ? 2 : 1);
const fastStartWave = () => Math.max(2, Math.floor(state.bestWave / 2));
const fastStartAvailable = () => state.bestWave >= 10;

// ---------- Котоспех (достижения) ----------
// Каждое достижение — только ЧТЕНИЕ состояния игры и запись в свой раздел сейва.
// Никаких побочных эффектов: будущие дополнения ничего не сломают.
function totalDefeated() { let t = 0; for (const id in state.codex) t += state.codex[id].defeated; return t; }
function totalUpgradeLevels() { let t = 0; for (const id in state.upgrades) t += state.upgrades[id]; return t; }

const ACHIEVEMENTS = [
  { id: 'wave10',    emoji: '🐾', name: 'Разминка для лапок',  desc: 'Дойти до волны 10',            goal: 10,  cur: () => state.bestWave },
  { id: 'wave25',    emoji: '🍽️', name: 'Середина застолья',   desc: 'Дойти до волны 25',            goal: 25,  cur: () => state.bestWave },
  { id: 'wave50',    emoji: '🥈', name: 'Полсотни прогнанных', desc: 'Дойти до волны 50',            goal: 50,  cur: () => state.bestWave },
  { id: 'wave100',   emoji: '⚡', name: 'Быстрые лапки',       desc: 'Дойти до волны 100',           goal: 100, cur: () => state.bestWave },
  { id: 'boss1',     emoji: '🎯', name: 'Первый толстяк',      desc: 'Прогнать кота-босса',          goal: 1,   cur: () => state.codex.boss.defeated },
  { id: 'boss10',    emoji: '👑', name: 'Боссоборец',          desc: 'Прогнать 10 боссов',           goal: 10,  cur: () => state.codex.boss.defeated },
  { id: 'boss25',    emoji: '🗿', name: 'Гроза толстяков',     desc: 'Прогнать 25 боссов',           goal: 25,  cur: () => state.codex.boss.defeated },
  { id: 'ninja25',   emoji: '🥷', name: 'Ловец ниндзя',        desc: 'Прогнать 25 котов-ниндзя',     goal: 25,  cur: () => state.codex.ninja.defeated },
  { id: 'cats50',    emoji: '🧹', name: 'Массовая оборона',    desc: 'Прогнать 50 котов за всё время', goal: 50,  cur: totalDefeated },
  { id: 'cats250',   emoji: '🦸', name: 'Мяумоборец',          desc: 'Прогнать 250 котов за всё время', goal: 250, cur: totalDefeated },
  { id: 'upg10',     emoji: '🔧', name: 'Мастер апгрейдов',    desc: 'Купить 10 уровней улучшений',  goal: 10,  cur: totalUpgradeLevels },
  { id: 'critmax',   emoji: '✨', name: 'Тапок века',          desc: 'Прокачать Тапок правосудия до максимума', goal: 3, cur: () => state.upgrades.crit },
  { id: 'coins1000', emoji: '💰', name: 'Жирный кошелёк',      desc: 'Заработать 1000 монет за всё время', goal: 1000, cur: () => state.coinsEarned },
  { id: 'revive1',   emoji: '💫', name: 'Девятая жизнь',       desc: 'Воспользоваться второй жизнью', goal: 1,   cur: () => state.revives },
  { id: 'x2five',    emoji: '📺', name: 'Двойная порция',      desc: 'Активировать ×2 за волну 5 раз', goal: 5,  cur: () => state.x2Count },
];

// Возвращает только что открытые достижения. Молча вызывается где угодно —
// если ничего нового не открылось, не делает вообще ничего.
function checkAchievements() {
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (!state.ach[a.id] && a.cur() >= a.goal) {
      state.ach[a.id] = 1;
      fresh.push(a);
    }
  }
  if (fresh.length) saveState();
  return fresh;
}

// ---------- Состояние игры ----------
const game = {
  running: false, paused: false, catState: 'idle',
  catHP: 0, catMaxHP: 1, walkTime: CONFIG.baseWalkTime,
  progress: 0, retreatTimer: 0, respawnTimer: 0, lastFrame: 0,
  wave: 1, slices: CONFIG.maxSlices, coinFrac: 0, spawn: SPAWNS[0],
  catType: 'normal', hitCount: 0,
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
#screen-menu,#screen-result{background:linear-gradient(160deg,#ffe9c9 0%,#ffd6a0 100%)}
h1{font-size:34px;color:#5b3a1e;line-height:1.2;margin-bottom:16px}
.menu-art{font-size:40px;margin-bottom:16px}
.hint{color:#7a5230;margin-bottom:20px;line-height:1.5;max-width:420px}
.stats{color:#a06a3c;font-weight:bold;margin-bottom:22px}
.big-btn{background:#e8590c;color:#fff;border:none;border-radius:14px;font-size:22px;font-weight:bold;padding:14px 48px;cursor:pointer;box-shadow:0 4px 0 #b34509;transition:transform .05s}
.big-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #b34509}
.fast-btn{background:#f59f00;box-shadow:0 4px 0 #c07f00;margin-top:14px;font-size:18px;padding:12px 32px}
.fast-btn:active{box-shadow:0 1px 0 #c07f00}
.link-btn{background:none;border:none;color:#a06a3c;font-size:15px;margin-top:14px;cursor:pointer;text-decoration:underline}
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
#banner{position:absolute;top:40%;left:50%;transform:translate(-50%,-50%);background:rgba(43,26,8,.85);color:#ffd43b;font-size:20px;font-weight:bold;padding:14px 26px;border-radius:12px;z-index:10;white-space:pre-line;max-width:86%;opacity:0;transition:opacity .3s;pointer-events:none}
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
.shop-item{border:1px solid #e3c9a5;border-radius:12px;padding:12px;margin-bottom:10px;text-align:left}
.shop-item .name{font-weight:bold;color:#5b3a1e}
.shop-item .desc{color:#7a5230;font-size:14px;margin:4px 0 8px}
.shop-item .codex-counter{color:#a06a3c;font-size:13px;font-weight:bold}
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
.menu-btn{background:#ffd43b;color:#5b3a1e;border:none;border-radius:14px;font-size:18px;font-weight:bold;padding:12px 36px;cursor:pointer;box-shadow:0 4px 0 #d9a800;margin-top:14px}
.menu-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #d9a800}
.ach-item.locked{opacity:.6}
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
  h('h1', null, menu).innerHTML = 'Спаси пиццу<br>от кота';
  h('div', 'menu-art', menu).textContent = '🐱 → 🍕 → 😱';
  h('div', 'hint', menu).innerHTML = 'Кот лезет к пицце. Тапай по нему,<br>чтобы прогнать и заработать монеты!';
  el.menuStats = h('div', 'stats', menu);
  el.btnPlay = h('button', 'big-btn', menu); el.btnPlay.textContent = 'Играть';
  el.btnFastMenu = h('button', 'big-btn fast-btn hidden', menu);
  el.btnCodex = h('button', 'menu-btn', menu); el.btnCodex.textContent = '🏆 Котоспех';
  el.btnReset = h('button', 'link-btn danger', menu); el.btnReset.textContent = 'Сбросить прогресс';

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
  el.shopList = h('div', null, panel);
  el.btnCloseShop = h('button', 'big-btn', panel); el.btnCloseShop.textContent = 'Продолжить';
  el.shopItems = {};

  // ===== Котоспех =====
  const cov = h('div', 'hidden', document.body); cov.id = 'codex-overlay'; el.codexOverlay = cov;
  const cpanel = h('div', null, cov); cpanel.id = 'shop-panel';
  h('h2', null, cpanel).textContent = '🏆 Котоспех';
  h('div', 'ads-note', cpanel).textContent = 'Коты и кошачьи достижения';
  el.codexList = h('div', null, cpanel);
  el.btnCloseCodex = h('button', 'big-btn', cpanel); el.btnCloseCodex.textContent = 'Закрыть';
  el.codexItems = {};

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
  // Половина кота в пикселях -> в проценты ширины поля.
  // Учитываем реальный размер emoji (56px у обычных, 84px у босса):
  // на узком телефоне 4% ширины — это всего ~14px, кот вылезал за край.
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
  game.progress = Math.max(0, game.progress - CONFIG.knockback);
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
  let reward = Math.round((CONFIG.rewardBase + game.wave * CONFIG.rewardPerWave) * def.reward);
  const doubled = game.x2Next;
  if (doubled) { reward *= 2; game.x2Next = false; }
  state.coins += reward;
  state.coinsEarned += reward;
  state.bestWave = Math.max(state.bestWave, game.wave);
  const rec = state.codex[game.catType];
  const firstMeet = !rec.met;
  rec.met = 1;
  rec.defeated++;
  saveState();
  if (game.wave % CONFIG.regenWaves === 0 && game.slices < CONFIG.maxSlices) game.slices++;
  const waveAch = checkAchievements();
  let txt = '+' + reward + ' 💰  Волна ' + game.wave + ' отбита!';
  if (doubled) txt = '📺 ×2! ' + txt;
  if (firstMeet) txt += '\n📖 Новый кот в Котоспехе!';
  for (const a of waveAch) txt += '\n🏆 Достижение: ' + a.emoji + ' ' + a.name;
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
  el.resultText.textContent = 'Пицца съедена 😿 Дошёл до волны ' + reached +
    '. Рекорд: ' + state.bestWave + '. Кот обиделся. Кот вернётся.';
  el.resultNew.classList.toggle('hidden', !isNew);
  el.btnRevive.classList.remove('hidden'); // вторая жизнь доступна после каждого проигрыша
  if (isNew) el.resultNew.textContent = '🎉 Новый рекорд: ' + reached + '!';
  updateMenuButtons();
  showScreen('result');
}

function showBanner(text) {
  el.banner.textContent = text;
  el.banner.classList.remove('hidden');
  requestAnimationFrame(() => el.banner.classList.add('show'));
  const dur = text.indexOf('\n') >= 0 ? 2200 : 1400;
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
  saveState();
  const buyAch = checkAchievements();
  refreshShop();
  updateUI();
  if (buyAch.length) showBanner('🏆 Котоспех: ' + buyAch.map(a => a.emoji + ' ' + a.name).join(' · '));
}

// ---------- Котоспех ----------
function openCodex() { refreshCodex(); el.codexOverlay.classList.remove('hidden'); }
function closeCodex() { el.codexOverlay.classList.add('hidden'); }
function refreshCodex() {
  el.codexList.innerHTML = '';
  // Достижения
  const done = ACHIEVEMENTS.filter(a => state.ach[a.id]).length;
  h('div', 'codex-counter', el.codexList).textContent = '🏆 Открыто: ' + done + ' из ' + ACHIEVEMENTS.length;
  for (const a of ACHIEVEMENTS) {
    const unlocked = !!state.ach[a.id];
    const item = h('div', 'shop-item ach-item' + (unlocked ? '' : ' locked'), el.codexList);
    const nm = h('div', 'name', item);
    const ds = h('div', 'desc', item);
    const cn = h('div', 'codex-counter', item);
    if (unlocked) {
      nm.textContent = a.emoji + ' ' + a.name;
      ds.textContent = a.desc;
      cn.textContent = '✅ Получено';
    } else {
      nm.textContent = '🔒 ???';
      ds.textContent = 'Секретно. Подсказка: ' + a.desc;
      cn.textContent = 'Прогресс: ' + Math.min(a.goal, a.cur()) + ' / ' + a.goal;
    }
  }
  // Коты
  h('div', 'codex-counter', el.codexList).textContent = '🐱 Коты';
  el.codexItems = {};
  for (const id in CAT_TYPES) {
    const def = CAT_TYPES[id], rec = state.codex[id];
    const item = h('div', 'shop-item', el.codexList);
    const nm = h('div', 'name', item);
    const ds = h('div', 'desc', item);
    const cn = h('div', 'codex-counter', item);
    el.codexItems[id] = { name: nm, desc: ds, counter: cn };
    if (rec.met) {
      nm.textContent = def.emoji + ' ' + def.name;
      ds.textContent = def.desc;
      cn.textContent = 'Побеждено: ' + rec.defeated;
    } else {
      nm.textContent = '❓ ???';
      ds.textContent = 'Ещё не встречался. Побей его в бою!';
      cn.textContent = '';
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
    refreshCodex();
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
      state.coins += add;
      state.coinsEarned += add;
      saveState();
      const incAch = checkAchievements();
      if (incAch.length) showBanner('🏆 Котоспех: ' + incAch.map(a => a.emoji + ' ' + a.name).join(' · '));
    }
  }

  if (game.catState === 'walking') {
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
// Никакой предварительной проверки «мы в Telegram или нет»: не гадаем,
// а просто пробуем запустить. SDK подгружается лениво и с повтором —
// если в первый раз не дошёл (медленная сеть, кэш), следующий тап попробует снова.
let adsController = null;
let adsLoading = false;
let adsLoadWaiters = [];

function tryInitController() {
  if (adsController) return true;
  if (window.Adsgram && typeof window.Adsgram.init === 'function') {
    try {
      adsController = window.Adsgram.init({ blockId: ADS_BLOCK_ID, debug: ADS_DEBUG, debugBannerType: 'RewardedVideo' });
      console.log('[pizza-cat] AdsGram подключён, блок ' + ADS_BLOCK_ID + (ADS_DEBUG ? ' (тестовый режим)' : ''));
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

// Разворачиваем ошибку AdsGram в читаемый текст: у SDK она приходит
// то строкой, то объектом без message, то вообще нестандартная.
function describeAdError(err) {
  if (!err) return 'без деталей';
  if (typeof err === 'string') return err;
  if (err.message) return err.message;
  if (err.description) return err.description;
  try { const s = JSON.stringify(err); if (s && s !== '{}') return s; } catch (e) {}
  return String(err);
}

// Показываем сообщение там, где пользователь его точно увидит:
// нативный попап Telegram, а вне Telegram — обычный alert.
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
  const wasRunning = game.running;
  let settled = false;  // исход решён: награда или ошибка — второй раз не сработает
  let started = false;  // первый кадр ролика показан

  ensureAds().then(ctrl => {
    if (wasRunning) game.paused = true;
    // Часовой охраняет только ЗАГРУЗКУ: если первый кадр не показался за 12 секунд —
    // считаем сбой. Как только ролик начался, часовой снимается: сам показ длится
    // дольше 12 секунд, и это нормально.
    const watchdog = setTimeout(() => {
      if (started || settled) return;
      settled = true;
      adsController = null; // сброс контроллера: следующий тап начнёт с чистого
      console.warn('[pizza-cat] show() не ответил за 12 сек');
      const msg = 'Ролик не показался (нет ответа за 12 сек — вероятно, нет доступной рекламы). Рекламный сервер не отдал ролик — попробуй ещё раз через минуту.';
      if (el.adsNote) el.adsNote.textContent = msg;
      tellUser(msg);
      if (wasRunning) { game.paused = false; game.lastFrame = performance.now(); }
    }, 12000);

    // onStart приходит от SDK, когда показан первый кадр баннера
    try {
      if (typeof ctrl.addCallbacks === 'function') {
        ctrl.addCallbacks({ onStart: () => { started = true; clearTimeout(watchdog); } });
      }
    } catch (e) {}

    return ctrl.show().then(() => {
      started = true;
      clearTimeout(watchdog);
      if (settled) return; // часовой уже сработал — награду не дублируем
      if (wasRunning) { game.paused = false; game.lastFrame = performance.now(); }
      onReward();
    }).catch(err => {
      started = true;
      clearTimeout(watchdog);
      if (settled) return;
      settled = true;
      adsController = null;
      console.warn('[pizza-cat] Реклама не показана:', err);
      const msg = 'Ролик не показался (' + describeAdError(err) + '). Игра тут ни при чём — рекламный сервер не отдал ролик. Попробуй ещё раз через минуту.';
      if (el.adsNote) el.adsNote.textContent = msg;
      tellUser(msg);
      if (wasRunning) { game.paused = false; game.lastFrame = performance.now(); }
    });
  }).catch(err => {
    console.warn('[pizza-cat] Реклама недоступна:', err);
    const msg = 'Реклама сейчас не отвечает (' + describeAdError(err) + '). Подожди пару секунд и попробуй снова.';
    if (el.adsNote) el.adsNote.textContent = msg;
    tellUser(msg);
    if (wasRunning) { game.paused = false; game.lastFrame = performance.now(); }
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

function openAds() { refreshAdsPanel(); el.adsOverlay.classList.remove('hidden'); }
function closeAds() { el.adsOverlay.classList.add('hidden'); }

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
  state.x2Count++;
  const x2Ach = checkAchievements();
  saveState();
  closeAds();
  let txt = '📺 ×2 активно: следующая отбита волна даст двойные монеты!';
  for (const a of x2Ach) txt += '\n🏆 Достижение: ' + a.emoji + ' ' + a.name;
  showBanner(txt);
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
  state.revives++;
  const reviveAch = checkAchievements();
  saveState();
  showScreen('game');
  let txt = '❤️ Вторая жизнь! +3 пиццы, волна продолжается';
  for (const a of reviveAch) txt += '\n🏆 Достижение: ' + a.emoji + ' ' + a.name;
  showBanner(txt);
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
