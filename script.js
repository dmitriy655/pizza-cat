'use strict';
/* ===== СПАСИ ПИЦЦУ ОТ КОТА — этап 6: реклама, бусты, вторая жизнь ===== */
/* Скрипт самодостаточный: строит интерфейс и стили сам. */

// ---------- Баланс ----------
const CONFIG = {
  baseHP: 6, baseWalkTime: 6, minWalkTime: 2.5,
  hpGrowth: 1.15, speedGrowth: 0.97, knockback: 0.15,
  rewardBase: 10, rewardPerWave: 5,
  maxSlices: 8, regenWaves: 3, critMult: 2,
  ninjaFromWave: 5, ninjaChance: 0.3,
  bossEvery: 10,
  // --- реклама ---
  boostMs: 60 * 60 * 1000,      // час бухгалтера
  continueSlices: 3,            // сколько пицц возвращаем за "вторую жизнь"
};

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
  for (const id in CAT_TYPES) {
    const v = cx[id] || {};
    codex[id] = { met: v.met ? 1 : 0, defeated: Math.max(0, Math.floor(num(v.defeated, 0))) };
  }
  return {
    coins: Math.max(0, Math.floor(num(s.coins, 0))),
    bestWave: Math.max(0, Math.floor(num(s.bestWave, 0))),
    sound: num(s.sound, 1) ? 1 : 0,
    vibro: num(s.vibro, 1) ? 1 : 0,
    boostUntil: Math.max(0, Math.floor(num(s.boostUntil, 0))),
    upgrades: {
      tap: Math.max(0, Math.floor(num(up.tap, 0))),
      crit: Math.min(3, Math.max(0, Math.floor(num(up.crit, 0)))),
      vacuum: Math.max(0, Math.floor(num(up.vacuum, 0))),
    },
    codex: codex,
  };
}
function saveState() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) {} }

let state = loadState();

// ---------- Производные показатели ----------
const boostActive = () => state.boostUntil > Date.now();
const boostLeftMin = () => Math.max(1, Math.ceil((state.boostUntil - Date.now()) / 60000));
const tapDamage  = () => 1 + state.upgrades.tap;
const critChance = () => Math.min(0.4, 0.1 + 0.1 * state.upgrades.crit);
const incomeRate = () => state.upgrades.vacuum * (boostActive() ? 2 : 1);
const fastStartWave = () => Math.max(2, Math.floor(state.bestWave / 2));
const fastStartAvailable = () => state.bestWave >= 10;

// ---------- Состояние игры ----------
const game = {
  running: false, paused: false, catState: 'idle',
  catHP: 0, catMaxHP: 1, walkTime: CONFIG.baseWalkTime,
  progress: 0, retreatTimer: 0, respawnTimer: 0, lastFrame: 0,
  wave: 1, slices: CONFIG.maxSlices, coinFrac: 0, spawn: SPAWNS[0],
  catType: 'normal', hitCount: 0,
  x2Armed: false,      // награда за следующую волну удвоена за рекламу
  continueUsed: false, // вторая жизнь в этом забеге уже потрачена
  catSize: 56,
};
let pausedRun = false; // забег приостановлен и ожидает в меню

// ---------- Предупреждения (без спама) ----------
const warned = {};
function warnOnce(msg) { if (!warned[msg]) { warned[msg] = true; console.warn('[pizza-cat] ' + msg); } }
function bind(node, ev, fn) {
  if (node && typeof node.addEventListener === 'function') node.addEventListener(ev, fn);
  else warnOnce('Не удалось повесить обработчик «' + ev + '»: элемент не найден');
}

// ---------- Звук (Web Audio, без файлов) ----------
let audioCtx = null;
function ac() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  }
  return audioCtx;
}
function beep(freq, dur, type, vol, delay) {
  if (!state.sound) return;
  const c = ac(); if (!c) return;
  const t = c.currentTime + (delay || 0);
  const o = c.createOscillator(), g = c.createGain();
  o.type = type || 'square';
  o.frequency.value = freq;
  g.gain.setValueAtTime(vol || 0.05, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(c.destination);
  o.start(t); o.stop(t + dur);
}
const sfx = {
  hit:    () => beep(180, 0.06, 'square', 0.05),
  crit:   () => { beep(660, 0.08, 'square', 0.06); beep(990, 0.1, 'square', 0.06, 0.07); },
  miss:   () => beep(120, 0.12, 'sawtooth', 0.04),
  reward: () => { beep(880, 0.08, 'triangle', 0.06); beep(1320, 0.12, 'triangle', 0.06, 0.08); },
  boss:   () => { beep(110, 0.3, 'sawtooth', 0.07); beep(82, 0.4, 'sawtooth', 0.07, 0.25); },
  bite:   () => { beep(300, 0.1, 'sawtooth', 0.06); beep(150, 0.15, 'sawtooth', 0.06, 0.08); },
  over:   () => { beep(400, 0.2, 'triangle', 0.06); beep(300, 0.2, 'triangle', 0.06, 0.2); beep(200, 0.4, 'triangle', 0.06, 0.4); },
};

// ---------- Вибрация ----------
function vibro(pattern) {
  if (!state.vibro) return;
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
}

// ---------- Реклама (AdsGram) ----------
// 1. Зарегистрируйся на adsgram.com, создай рекламный блок типа Rewarded Interstitial.
// 2. Скопируй Block ID и вставь его ниже в ADS_BLOCK_ID.
// 3. Перед публикацией поставь ADS_DEV_GRANT = false, иначе награды будут выдаваться бесплатно!
const ADS_BLOCK_ID = '';     // ← сюда Block ID из Adsgram
const ADS_DEV_GRANT = true;  // пока true: награда выдаётся без рекламы (для локальных тестов)

let adsgram = null;
function loadAdSdk() {
  if (!ADS_BLOCK_ID) return;
  if (document.getElementById('adsgram-sdk')) return;
  const s = document.createElement('script');
  s.id = 'adsgram-sdk';
  s.src = 'https://sad.adsgram.com/sadx.js';
  s.async = true;
  document.head.appendChild(s);
}
function watchAd() {
  if (ADS_BLOCK_ID) {
    if (!window.Adsgram) { warnOnce('SDK Adsgram ещё не загрузился'); return Promise.resolve(false); }
    if (!adsgram) {
      try { adsgram = window.Adsgram.init({ blockId: ADS_BLOCK_ID }); } catch (e) { warnOnce('Adsgram init: ' + e); }
    }
    if (!adsgram) return Promise.resolve(false);
    return adsgram.show().then(() => true).catch(() => false);
  }
  // dev-режим без blockId: награда сразу, с пометкой в консоли
  warnOnce('ADS_BLOCK_ID не задан: награда выдана без рекламы (ADS_DEV_GRANT=' + ADS_DEV_GRANT + ')');
  return Promise.resolve(ADS_DEV_GRANT);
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
#shop-btn,#pause-btn,#ad-btn{background:#fff;border:1px solid #d9a05f;border-radius:10px;font-size:20px;cursor:pointer;padding:2px 10px}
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
#banner{position:absolute;top:40%;left:50%;transform:translate(-50%,-50%);background:rgba(43,26,8,.85);color:#ffd43b;font-size:20px;font-weight:bold;padding:14px 26px;border-radius:12px;z-index:10;white-space:nowrap;opacity:0;transition:opacity .3s;pointer-events:none}
#banner.show{opacity:1}
.float-dmg{position:absolute;z-index:9;font-size:20px;font-weight:bold;color:#fff;text-shadow:0 0 3px #3d2410,0 1px 2px #3d2410,0 -1px 2px #3d2410,1px 0 2px #3d2410,-1px 0 2px #3d2410;pointer-events:none;animation:floatUp .8s ease-out forwards}
.float-dmg.crit{font-size:30px;color:#ff1f3d;text-shadow:0 0 10px #ffd43b,0 0 18px #ffd43b,0 2px 3px #3d2410;animation:critPop .9s ease-out forwards}
.float-dmg.miss{font-size:18px;color:#dbe4ff;text-shadow:0 1px 2px #22335d}
@keyframes floatUp{from{transform:translate(-50%,0);opacity:1}to{transform:translate(-50%,-60px);opacity:0}}
@keyframes critPop{0%{transform:translate(-50%,0) scale(1.5);opacity:1}30%{transform:translate(-50%,-10px) scale(1.2)}100%{transform:translate(-50%,-70px) scale(1);opacity:0}}
#shop-overlay,#codex-overlay,#pause-overlay,#ad-overlay{position:fixed;inset:0;background:rgba(43,26,8,.6);display:flex;align-items:center;justify-content:center;z-index:20}
.panel{background:#fff8e7;border-radius:18px;padding:22px;max-width:420px;width:92%;max-height:86vh;overflow:auto;box-shadow:0 10px 40px rgba(0,0,0,.4);text-align:center}
.panel h2{color:#5b3a1e;margin-bottom:6px}
.shop-coins{color:#a06a3c;font-weight:bold;margin-bottom:14px}
.shop-item{border:1px solid #e3c9a5;border-radius:12px;padding:12px;margin-bottom:10px;text-align:left}
.shop-item .name{font-weight:bold;color:#5b3a1e}
.shop-item .desc{color:#7a5230;font-size:14px;margin:4px 0 8px}
.buy-btn{background:#51cf66;color:#fff;border:none;border-radius:10px;padding:9px 16px;font-weight:bold;cursor:pointer;width:100%;font-size:15px}
.buy-btn:active{transform:translateY(2px)}
.buy-btn.off{background:#e3c9a5;color:#7a5230}
.buy-btn.max{background:#e3c9a5;color:#7a5230}
.codex-entry{border:1px solid #e3c9a5;border-radius:12px;padding:12px;margin-bottom:10px;text-align:left}
.codex-entry .name{font-weight:bold;color:#5b3a1e;font-size:17px}
.codex-entry .desc{color:#7a5230;font-size:14px;margin:4px 0}
.codex-entry .counter{color:#a06a3c;font-size:13px;font-weight:bold}
.codex-entry.locked{opacity:.55}
.codex-entry .emoji{font-size:30px;margin-right:8px}
.opt-btn{background:#f59f00;color:#5b3a1e;border:none;border-radius:10px;padding:9px 16px;font-weight:bold;cursor:pointer;width:100%;margin-top:10px;font-size:15px}
.opt-btn:active{transform:translateY(2px)}
.opt-btn.off{background:#e3c9a5;color:#7a5230}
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
  h('h1', null, menu).innerHTML = 'Спаси пиццу<br>от кота';
  h('div', 'menu-art', menu).textContent = '🐱 → 🍕 → 😱';
  h('div', 'hint', menu).innerHTML = 'Кот лезет к пицце. Тапай по нему,<br>чтобы прогнать и заработать монеты!';
  el.menuStats = h('div', 'stats', menu);
  el.btnPlay = h('button', 'big-btn', menu); el.btnPlay.textContent = 'Играть';
  el.btnFastMenu = h('button', 'big-btn fast-btn hidden', menu);
  el.btnCodex = h('button', 'link-btn', menu); el.btnCodex.textContent = '📖 Котодекс';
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
  el.btnPause = h('button', null, right); el.btnPause.id = 'pause-btn'; el.btnPause.textContent = '⏸';
  el.btnAd = h('button', null, right); el.btnAd.id = 'ad-btn'; el.btnAd.textContent = '📺';
  el.btnShop = h('button', null, right); el.btnShop.id = 'shop-btn'; el.btnShop.textContent = '🛒';
  const field = h('div', null, gs); field.id = 'field'; el.field = field;
  el.pizza = h('div', null, field); el.pizza.id = 'pizza'; el.pizza.textContent = '🍕';
  el.cat = h('div', null, field); el.cat.id = 'cat';
  el.catFace = h('span', 'cat-face', el.cat); el.catFace.textContent = '🐱';
  el.hpBar = h('div', null, el.cat); el.hpBar.id = 'hp-bar';
  el.hpFill = h('div', null, el.hpBar); el.hpFill.id = 'hp-fill';
  el.banner = h('div', 'hidden', field); el.banner.id = 'banner';

  // ===== Результат =====
  const rs = h('div', 'screen hidden', document.body); rs.id = 'screen-result';
  h('h1', null, rs).textContent = 'Забег окончен';
  el.resultText = h('div', 'result-text', rs);
  el.resultNew = h('div', 'new-record hidden', rs);
  el.btnRetry = h('button', 'big-btn', rs); el.btnRetry.textContent = 'Ещё раз';
  el.btnAdContinue = h('button', 'big-btn fast-btn hidden', rs); el.btnAdContinue.textContent = '📺 Вторая жизнь: +3 🍕';
  el.btnFastResult = h('button', 'big-btn fast-btn hidden', rs);
  el.btnMenu = h('button', 'link-btn', rs); el.btnMenu.textContent = 'В меню';

  // ===== Магазин =====
  const ov = h('div', 'hidden', document.body); ov.id = 'shop-overlay'; el.shopOverlay = ov;
  const panel = h('div', 'panel', ov);
  h('h2', null, panel).textContent = '🛒 Лавка';
  el.shopCoins = h('div', 'shop-coins', panel);
  el.shopList = h('div', null, panel);
  el.btnCloseShop = h('button', 'big-btn', panel); el.btnCloseShop.textContent = 'Продолжить';
  el.shopItems = {};

  // ===== Бонусы за рекламу =====
  const aov = h('div', 'hidden', document.body); aov.id = 'ad-overlay'; el.adOverlay = aov;
  const apanel = h('div', 'panel', aov);
  h('h2', null, apanel).textContent = '📺 Бонусы за рекламу';
  h('div', 'shop-coins', apanel).textContent = 'Посмотри короткий ролик — получи бонус';
  el.adList = h('div', null, apanel);
  el.btnCloseAd = h('button', 'big-btn', apanel); el.btnCloseAd.textContent = 'Продолжить';
  el.adItems = {};

  // ===== Пауза =====
  const pov = h('div', 'hidden', document.body); pov.id = 'pause-overlay'; el.pauseOverlay = pov;
  const ppanel = h('div', 'panel', pov);
  h('h2', null, ppanel).textContent = '⏸ Пауза';
  el.btnResume = h('button', 'big-btn', ppanel); el.btnResume.textContent = 'Продолжить';
  el.btnSound = h('button', 'opt-btn', ppanel);
  el.btnVibro = h('button', 'opt-btn', ppanel);
  el.btnPauseMenu = h('button', 'link-btn', ppanel); el.btnPauseMenu.textContent = 'В меню (забег сохранится)';

  // ===== Котодекс =====
  const cov = h('div', 'hidden', document.body); cov.id = 'codex-overlay'; el.codexOverlay = cov;
  const cpanel = h('div', 'panel', cov);
  h('h2', null, cpanel).textContent = '📖 Котодекс';
  el.codexList = h('div', null, cpanel);
  el.btnCloseCodex = h('button', 'big-btn', cpanel); el.btnCloseCodex.textContent = 'Закрыть';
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
  const rate = incomeRate();
  el.income.classList.toggle('hidden', rate <= 0);
  el.income.textContent = '🌀 +' + rate + '/сек' + (boostActive() ? ' ⚡x2' : '');
  const pct = Math.max(0, (game.catHP / game.catMaxHP) * 100);
  el.hpFill.style.width = pct + '%';
  el.hpFill.className = pct > 50 ? '' : (pct > 20 ? 'warn' : 'crit');
}

function updateMenuButtons() {
  el.menuStats.textContent = '💰 ' + Math.floor(state.coins) + ' · Рекорд: ' + state.bestWave + ' волн';
  const ok = fastStartAvailable(), w = fastStartWave();
  el.btnFastMenu.classList.toggle('hidden', !ok || pausedRun);
  el.btnFastMenu.textContent = '💨 Быстрый старт: с волны ' + w;
  el.btnFastResult.classList.toggle('hidden', !ok);
  el.btnFastResult.textContent = '💨 Быстрый старт: с волны ' + w;
  el.btnPlay.textContent = pausedRun ? '▶ Продолжить с волны ' + game.wave : 'Играть';
}

// ---------- Кот ----------
function placeCat() {
  const s = game.spawn || SPAWNS[0];
  const rawX = s.x + (PIZZA.x - s.x) * game.progress;
  const rawY = s.y + (PIZZA.y - s.y) * game.progress;
  // кот пятится сколько угодно, но не уезжает за край экрана целиком
  const fw = el.field.clientWidth || 360;
  const halfPct = Math.min(45, (game.catSize / 2) / fw * 100);
  const x = Math.min(100 - halfPct, Math.max(halfPct, rawX));
  el.cat.style.left = x + '%';
  el.cat.style.top = rawY + '%';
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
  game.catSize = def.size;
  game.spawn = SPAWNS[Math.floor(Math.random() * SPAWNS.length)];
  el.catFace.textContent = def.emoji;
  el.catFace.style.transform = game.spawn.x > 50 ? 'scaleX(-1)' : '';
  el.cat.style.opacity = '1';
  el.cat.style.fontSize = def.size + 'px';
  if (t === 'boss') { showBanner('🐯 Босс идёт!'); sfx.boss(); vibro([60, 60, 60]); }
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
    sfx.miss(); vibro(40);
    return;
  }
  const isCrit = Math.random() < critChance();
  game.catHP -= tapDamage() * (isCrit ? CONFIG.critMult : 1);
  game.progress = Math.max(0, game.progress - CONFIG.knockback);
  el.cat.classList.remove('hit');
  void el.cat.offsetWidth;
  el.cat.classList.add('hit');
  spawnFloat('-' + Math.round(tapDamage() * (isCrit ? CONFIG.critMult : 1)), isCrit ? 'crit' : '');
  if (isCrit) { sfx.crit(); vibro([20, 30, 20]); } else { sfx.hit(); vibro(15); }
  if (game.catHP <= 0) waveCleared();
  updateUI();
}

// ---------- Волны ----------
function waveCleared() {
  const def = CAT_TYPES[game.catType];
  const doubled = game.x2Armed;
  game.x2Armed = false;
  const reward = Math.round((CONFIG.rewardBase + game.wave * CONFIG.rewardPerWave) * def.reward * (doubled ? 2 : 1));
  state.coins += reward;
  state.bestWave = Math.max(state.bestWave, game.wave);
  const rec = state.codex[game.catType];
  const firstMeet = !rec.met;
  rec.met = 1;
  rec.defeated++;
  saveState();
  if (game.wave % CONFIG.regenWaves === 0 && game.slices < CONFIG.maxSlices) game.slices++;
  let txt = (doubled ? '📺 x2! +' : '+') + reward + ' 💰  Волна ' + game.wave + ' отбита!';
  if (firstMeet) txt += ' Котодекс пополнен!';
  showBanner(txt);
  sfx.reward(); vibro([30, 20, 30]);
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
  sfx.bite(); vibro(80);
  if (game.slices <= 0) { endRun(); return; }
  game.catState = 'retreating';
  game.retreatTimer = 1.5;
}

function endRun() {
  game.running = false;
  pausedRun = false;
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
  if (isNew) el.resultNew.textContent = '🎉 Новый рекорд: ' + reached + '!';
  el.btnAdContinue.classList.toggle('hidden', game.continueUsed);
  sfx.over(); vibro([100, 50, 100]);
  updateMenuButtons();
  showScreen('result');
}

function showBanner(text) {
  el.banner.textContent = text;
  el.banner.classList.remove('hidden');
  requestAnimationFrame(() => el.banner.classList.add('show'));
  setTimeout(() => {
    el.banner.classList.remove('show');
    setTimeout(() => el.banner.classList.add('hidden'), 400);
  }, 1400);
}

// ---------- Забег ----------
function startRun(startWave) {
  pausedRun = false;
  game.wave = Math.max(1, Math.floor(startWave || 1));
  game.slices = CONFIG.maxSlices;
  game.coinFrac = 0;
  game.running = true;
  game.paused = false;
  game.x2Armed = false;
  game.continueUsed = false;
  game.lastFrame = performance.now();
  showScreen('game');
  updateMenuButtons();
  spawnCat();
  if (game.wave > 1 && game.wave % CONFIG.bossEvery !== 0) showBanner('💨 Быстрый старт: волна ' + game.wave);
}

function resumeRun() {
  pausedRun = false;
  game.paused = false;
  game.lastFrame = performance.now();
  showScreen('game');
  updateMenuButtons();
}

// ---------- Пауза ----------
function openPause() {
  if (!game.running || game.paused) return;
  game.paused = true;
  refreshPause();
  el.pauseOverlay.classList.remove('hidden');
}
function closePause() {
  el.pauseOverlay.classList.add('hidden');
  game.paused = false;
  game.lastFrame = performance.now();
}
function pauseToMenu() {
  el.pauseOverlay.classList.add('hidden');
  pausedRun = true;
  showScreen('menu');
  updateMenuButtons();
}
function refreshPause() {
  el.btnSound.textContent = state.sound ? '🔊 Звук: включён' : '🔇 Звук: выключен';
  el.btnSound.classList.toggle('off', !state.sound);
  el.btnVibro.textContent = state.vibro ? '📳 Вибрация: включена' : '📳 Вибрация: выключена';
  el.btnVibro.classList.toggle('off', !state.vibro);
}
function toggleSound() { state.sound = state.sound ? 0 : 1; saveState(); refreshPause(); if (state.sound) sfx.hit(); }
function toggleVibro() { state.vibro = state.vibro ? 0 : 1; saveState(); refreshPause(); if (state.vibro) vibro(50); }

// ---------- Бонусы за рекламу ----------
const AD_ITEMS = {
  x2: {
    name: '📺 Награда за волну x2',
    desc: () => game.x2Armed
      ? 'Уже включено: отбей следующую волну — награда удвоится.'
      : 'Следующая отбитая волна принесёт вдвое больше монет.',
    btn: () => game.x2Armed ? 'Включено ✅'
      : (!game.running ? 'Только во время забега' : 'Смотреть рекламу'),
    ready: () => game.running && !game.x2Armed,
    grant: grantX2,
  },
  hour: {
    name: '⚡ Час бухгалтера',
    desc: () => boostActive()
      ? 'Доход Мыша-бухгалтера x2 ещё ' + boostLeftMin() + ' мин.'
      : 'Доход мыши-бухгалтера x2 на 60 минут, пока игра открыта.',
    btn: () => boostActive() ? 'Активно: ' + boostLeftMin() + ' мин' : 'Смотреть рекламу',
    ready: () => !boostActive(),
    grant: grantHour,
  },
};

function openAdPanel() {
  if (game.running) game.paused = true;
  refreshAds();
  el.adOverlay.classList.remove('hidden');
}
function closeAdPanel() {
  el.adOverlay.classList.add('hidden');
  if (game.running) {
    game.paused = false;
    game.lastFrame = performance.now();
  }
}
function refreshAds() {
  for (const id in AD_ITEMS) {
    const a = AD_ITEMS[id];
    if (!el.adItems[id]) {
      const item = h('div', 'shop-item', el.adList);
      const nm = h('div', 'name', item);
      const ds = h('div', 'desc', item);
      const b = h('button', 'buy-btn', item);
      bind(b, 'click', () => a.grant());
      el.adItems[id] = { btn: b, name: nm, desc: ds };
    }
    const it = el.adItems[id];
    it.name.textContent = a.name;
    it.desc.textContent = a.desc();
    const ready = a.ready();
    it.btn.textContent = a.btn();
    it.btn.disabled = !ready;
    it.btn.classList.toggle('off', !ready);
  }
}
function grantX2() {
  if (!AD_ITEMS.x2.ready()) return;
  watchAd().then(ok => {
    if (!ok) { closeAdPanel(); showBanner('Реклама не показана — награды нет'); return; }
    game.x2Armed = true;
    sfx.reward(); vibro([20, 20]);
    closeAdPanel();
    showBanner('📺 Награда за волну x2!');
    updateUI();
  });
}
function grantHour() {
  if (!AD_ITEMS.hour.ready()) return;
  watchAd().then(ok => {
    if (!ok) { closeAdPanel(); showBanner('Реклама не показана — награды нет'); return; }
    state.boostUntil = Math.max(Date.now(), state.boostUntil) + CONFIG.boostMs;
    saveState();
    sfx.reward(); vibro([20, 20]);
    closeAdPanel();
    showBanner('⚡ Час бухгалтера: доход x2!');
    updateUI();
  });
}
function grantContinue() {
  watchAd().then(ok => {
    if (!ok) { el.btnAdContinue.textContent = 'Реклама не показана. Попробовать ещё?'; return; }
    game.continueUsed = true;
    el.btnAdContinue.classList.add('hidden');
    game.slices = CONFIG.continueSlices;
    game.running = true;
    pausedRun = false;
    game.paused = false;
    game.lastFrame = performance.now();
    showScreen('game');
    updateMenuButtons();
    spawnCat();
    sfx.reward(); vibro([30, 30, 30]);
    showBanner('📺 Вторая жизнь! +' + CONFIG.continueSlices + ' 🍕');
    updateUI();
  });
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
  sfx.reward(); vibro([20, 20]);
  refreshShop();
  updateUI();
}

// ---------- Котодекс ----------
function openCodex() {
  refreshCodex();
  el.codexOverlay.classList.remove('hidden');
}
function closeCodex() {
  el.codexOverlay.classList.add('hidden');
}
function refreshCodex() {
  el.codexList.innerHTML = '';
  for (const id in CAT_TYPES) {
    const def = CAT_TYPES[id], rec = state.codex[id];
    const entry = h('div', 'codex-entry' + (rec.met ? '' : ' locked'), el.codexList);
    const nm = h('div', 'name', entry);
    const ds = h('div', 'desc', entry);
    const ct = h('div', 'counter', entry);
    if (rec.met) {
      nm.innerHTML = '<span class="emoji">' + def.emoji + '</span>' + def.name;
      ds.textContent = def.desc;
      ct.textContent = 'Побеждено: ' + rec.defeated;
    } else {
      nm.innerHTML = '<span class="emoji">❓</span>???';
      ds.textContent = 'Этот кот ещё не встречался. Выйди в бой и познакомься!';
      ct.textContent = ' ';
    }
  }
}

// ---------- Сброс прогресса (двухступенчатый) ----------
let resetArmed = false, resetTimer = null;
function onReset() {
  if (!resetArmed) {
    resetArmed = true;
    el.btnReset.textContent = 'Точно стереть всё? Нажми ещё раз';
    resetTimer = setTimeout(() => {
      resetArmed = false;
      el.btnReset.textContent = 'Сбросить прогресс';
    }, 3000);
  } else {
    clearTimeout(resetTimer);
    resetArmed = false;
    pausedRun = false;
    game.running = false;
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    state = loadState();
    el.btnReset.textContent = 'Сбросить прогресс';
    updateMenuButtons();
    refreshShop();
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
      saveState();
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

// ---------- Запуск ----------
injectStyles();
buildUI();
loadAdSdk();

// разблокировка звука первым касанием (политика браузеров)
document.addEventListener('pointerdown', () => {
  const c = ac();
  if (c && c.state === 'suspended') c.resume();
});

bind(el.btnPlay, 'click', () => { if (pausedRun) resumeRun(); else startRun(1); });
bind(el.btnFastMenu, 'click', () => startRun(fastStartWave()));
bind(el.btnFastResult, 'click', () => startRun(fastStartWave()));
bind(el.btnRetry, 'click', () => startRun(1));
bind(el.btnAdContinue, 'click', grantContinue);
bind(el.btnMenu, 'click', () => { showScreen('menu'); updateMenuButtons(); });
bind(el.btnShop, 'click', openShop);
bind(el.btnCloseShop, 'click', closeShop);
bind(el.btnAd, 'click', openAdPanel);
bind(el.btnCloseAd, 'click', closeAdPanel);
bind(el.btnPause, 'click', openPause);
bind(el.btnResume, 'click', closePause);
bind(el.btnSound, 'click', toggleSound);
bind(el.btnVibro, 'click', toggleVibro);
bind(el.btnPauseMenu, 'click', pauseToMenu);
bind(el.btnCodex, 'click', openCodex);
bind(el.btnCloseCodex, 'click', closeCodex);
bind(el.btnReset, 'click', onReset);
bind(el.cat, 'pointerdown', onTap);
// клик по тёмному фону закрывает оверлеи
bind(el.shopOverlay, 'click', e => { if (e.target === el.shopOverlay) closeShop(); });
bind(el.pauseOverlay, 'click', e => { if (e.target === el.pauseOverlay) closePause(); });
bind(el.codexOverlay, 'click', e => { if (e.target === el.codexOverlay) closeCodex(); });
bind(el.adOverlay, 'click', e => { if (e.target === el.adOverlay) closeAdPanel(); });
document.addEventListener('dblclick', e => e.preventDefault());

showScreen('menu');
updateMenuButtons();
updateUI();
requestAnimationFrame(tick);
