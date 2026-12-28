'use strict';
/* ===== КОТОПИЦЦА — AdsGram (боевой блок) + Мяудали + Лавка: уровни, крит v3 (8 ступеней), стили игры ===== */
/* Скрипт самодостаточный: строит интерфейс и стили сам. */

// ---------- Баланс ----------
const CONFIG = {
  baseHP: 6, baseWalkTime: 6, minWalkTime: 2.5,
  hpGrowth: 1.13, speedGrowth: 0.97, knockback: 0.05, knockCooldown: 0.15,
  rewardBase: 10, rewardPerWave: 5,
  maxSlices: 8, regenWaves: 3, critMult: 2,
  ninjaFromWave: 5, ninjaChance: 0.3,
  bossEvery: 10,
  goldMin: 40, goldMax: 80, goldSpeed: 8, goldMult: 3, // золотая пицца: раз в 40–80 с чистого боя, пробегает 8 с, награда ×3
  guestWalkTime: 16, // Гость дня: фиксированное время пути (сек), не зависит от волны
  offlineCap: 3600, // оффлайн-доход мыши копится максимум 1 час
  guestHpBase: 140, guestHpPerWave: 12, // Гость дня: HP = сила тапа × (140 + 12 × рекорд волн)
  guestReward: 15, // сундук за Гостя: (10 + 5 × рекорд волн) × 15 монет; с первого захода ×1,5
  rewardBoostFromWave: 30, rewardBoostPow: 1.1, // вариант B: после 30-й волны награды растут ×1,1 за волну
  rewardBoost2FromWave: 60, rewardBoost2Pow: 1.15, // ступень 2: после 60-й волны награда дополнительно растёт ×1,15 за волну
  oilIntervals: [180, 120, 90], // ветка пиццы: интервал возврата куска (сек боя) по уровням Масла
  crustTime: 20, // ветка пиццы: длительность «Огрызка» с наградой ×2 (сек)
  branchSwitchMult: 2, // смена стиля боя стоит 2 стоимости следующего уровня Пушистобоя
  finaleSlow: 1.2, finaleLock: 2.0, // финал: 1,2 с slow-mo, кнопки результата активны через 2 с от съедения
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
  guest:  { name: 'Гость дня',  emoji: '😼', hp: 1,   speed: 2,   reward: 0,   size: 105,
            desc: 'Ежедневный толстяк с короной. Не добил за забег — уйдёт и вернётся с оставшимся здоровьем. Победа в том же забеге, где он пришёл: сундук ×1,5. За любую победу: сундук и десертный топпинг.' },
};

// ---------- Топпинги (визуальная мета-прогрессия) ----------
const TOPPINGS_BASE = ['🍄', '🫒', '🌿', '🌶️', '🧅', '🍍', '🥓', '🍤', '🍅', '🧀', '🥒', '🫑'];
const TOPPINGS_UNIQUE = ['🍒', '🍓', '🍩', '🍯', '🫐', '🎂']; // десерты — только за Гостя дня

const UPGRADES = {
  tap: {
    name: '👊 Пушистобой', baseCost: 25, mult: 1.35, max: Infinity,
    effect: lvl => 'Урон тапа: ' + tapBase(lvl) + ' → ' + tapBase(lvl + 1) + '. Валерьянка умножает итог.' + (lvl >= 10 && !state.tapBranch ? ' Дорос до 10 уровня — выбери стиль боя в лавке!' : '')
  },
  valerian: {
    name: '🌿 Валерьянка', baseCost: 500, mult: 1.8, max: 4,
    effect: lvl => lvl >= 4
      ? 'Урон тапа усилен на 60% — максимум.'
      : 'Урон тапа +' + (lvl * 15) + '% → +' + ((lvl + 1) * 15) + '%'
  },
  catagon: {
    name: '🧹 Пылесос «Дружба»', baseCost: 1000, mult: 2.0, max: 3,
    effect: lvl => {
      if (lvl === 0) return 'Не куплен. Кот-курьер дрейфует на пылесосе и таранит врагов раз в 1 с. Урон = 50% твоего тапа: растёт с Пушистобоем и Валерьянкой, критует, ниндзя не уворачивается. Пылесос не возражает — это и называется дружба.';
      const cur = 1 / Math.pow(2, lvl - 1), next = 1 / Math.pow(2, lvl);
      return 'Пылесос бьёт каждые ' + (cur >= 1 ? cur : cur.toFixed(2)) + ' с → ' + (next >= 1 ? next : next.toFixed(2)) + ' с. Урон = 50% твоего тапа: растёт с Пушистобоем и Валерьянкой, критует, ниндзя не уворачивается';
    }
  },
  salmon: {
    name: '🐟 Лососевый тариф', baseCost: 300, mult: 1.7, max: 3,
    effect: lvl => lvl >= 3
      ? 'Награда за волну +30% — максимум.'
      : 'Награда за волну +' + (lvl * 10) + '% → +' + ((lvl + 1) * 10) + '%'
  },
  crit: {
    name: '✨ Тапок правосудия', baseCost: 100, mult: 1.55, max: 8,
    effect: lvl => lvl >= 8
      ? 'Шанс крита: 42% — максимум. Крит бьёт вдвое сильнее.'
      : 'Иногда удар выходит вдвое сильнее. Шанс: ' + (10 + lvl * 4) + '% → ' + (14 + lvl * 4) + '%'
  },
  vacuum: {
    name: '🌀 Мышь-бухгалтер', baseCost: 200, mult: 1.5, max: 99,
    effect: lvl => lvl === 0
      ? 'Не куплен. После покупки: приносит 1 💰 в секунду, пока идёт бой.'
      : 'Приносит ' + lvl + ' → ' + (lvl + 1) + ' 💰 в секунду, пока идёт бой'
  },
  meow: {
    name: '🐾 Мяу-зов', baseCost: 3500, prices: [3500, 12000], max: 2,
    effect: lvl => lvl === 0
      ? 'Не куплен. После покупки: на поле выходят сразу ДВОЕ котов! Награда за каждого дополнительного — 75%. Кнопка 🐾 в бою включает/выключает котов на поле.'
      : lvl === 1
        ? 'Пара на поле! Следующий уровень: на волне сразу ТРОЕ котов (босс придёт с эскортом). Кнопка 🐾 в бою включает/выключает котов.'
        : 'Тройка на поле! Босс идёт с эскортом из двух котов. Максимум мохнатых хлопот. Кнопка 🐾 в бою включает/выключает котов.'
  },
  oil: {
    name: '🧈 Масло', baseCost: 5000, mult: 8, max: 3,
    effect: lvl => lvl === 0
      ? 'Не куплено. Во время боя каждые 3 минуты пицца подмазывается: +1 кусок (до 1 за забег).'
      : lvl >= 3
        ? 'Кусок возвращается каждые 90 с боя — до 3 кусков за забег. Максимум.'
        : 'Кусок возвращается каждые ' + CONFIG.oilIntervals[lvl - 1] + ' с → ' + CONFIG.oilIntervals[lvl] + ' с боя (до ' + (lvl + 1) + ' за забег).'
  },
  tray: {
    name: '🍽️ Поднос', baseCost: 200000, mult: 1, max: 1,
    effect: lvl => lvl >= 1
      ? 'Первый укус каждого забега не в счёт — кусок возвращается на пиццу. Куплено.'
      : 'Раз за забег первый укус кота не наносит урона — кусок возвращается на поднос.'
  },
  mint: {
    name: '🌿 Кошачья мята', baseCost: 40000, mult: 8, max: 2,
    effect: lvl => lvl === 0
      ? 'Не куплено. Коты, добежавшие до пиццы, с шансом 30% отвлекаются на мяту и уходят без укуса.'
      : 'Коты с шансом ' + (lvl * 30) + '% → ' + ((lvl + 1) * 30) + '% отвлекаются на мяту и уходят без укуса.'
  },
  crust: {
    name: '🍕 Огрызок', baseCost: 1000000, mult: 1, max: 1,
    effect: lvl => lvl >= 1
      ? 'Раз за забег вместо проигрыша остаётся огрызок на 20 секунд — награда ×2. Куплено.'
      : 'Раз за забег вместо проигрыша остаётся последний кусок на 20 секунд: всё отбитое за это время идёт с наградой ×2.'
  },
};

function tapBase(lvl) { return Math.round((1 + lvl) * Math.pow(1.06, lvl) * 10) / 10; }
function costOf(u, lvl) {
  if (u.prices) return u.prices[Math.min(lvl, u.prices.length - 1)];
  return Math.round(u.baseCost * Math.pow(u.mult, lvl));
}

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
  { id: 'critmax', icon: '✨', name: 'Тапок века',          desc: 'Прокачать Тапок правосудия до максимума (8 ур.)', check: () => state.upgrades.crit >= 8 },
  { id: 'coins1k', icon: '💰', name: 'Жирный кошелёк',      desc: 'Заработать 1000 монет за всё время', check: () => state.stat.totalCoins >= 1000 },
  { id: 'revive1', icon: '💫', name: 'Девятая жизнь',       desc: 'Воспользоваться Восьмой жизнью',    check: () => state.stat.revives >= 1 },
  { id: 'x2five',  icon: '📺', name: 'Двойная порция',      desc: 'Активировать ×2 за волну 5 раз',   check: () => state.stat.x2 >= 5 },
  { id: 'val1',    icon: '🌿', name: 'Первая доза',         desc: 'Купить Валерьянку',                check: () => state.upgrades.valerian >= 1 },
  { id: 'valmax',  icon: '🌿', name: 'Передоз',             desc: 'Валерьянка на максимум (4 ур.)',   check: () => state.upgrades.valerian >= 4 },
  { id: 'drone',   icon: '🧹', name: 'Верхом на дружбе',    desc: 'Купить Пылесос «Дружба»',          check: () => state.upgrades.catagon >= 1 },
  { id: 'gold10',  icon: '🍕', name: 'Золотой ловец',       desc: 'Поймать 10 золотых пицц',          check: () => state.stat.goldCaught >= 10 },
  { id: 'mut1',    icon: '🧪', name: 'Лаборант',           desc: 'Отбить волну с мутатором',         check: () => state.stat.mutWaves >= 1 },
  { id: 'mut10',   icon: '🧪', name: 'Химик-экспериментатор', desc: 'Отбить 10 волн с мутаторами',    check: () => state.stat.mutWaves >= 10 },
  { id: 'branch1', icon: '⚔️', name: 'Смена амплуа',        desc: 'Сменить стиль боя за монеты',      check: () => state.stat.branchSwitches >= 1 },
  { id: 'trio1',   icon: '🐱', name: 'Тройное угощение',    desc: 'Провести волну с тремя котами',    check: () => state.stat.wave3 >= 1 },
  { id: 'offline1',icon: '🌙', name: 'Ночная смена',        desc: 'Забрать оффлайн-доход мыши',       check: () => state.stat.offlineTaken >= 1 },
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

// ---------- Якорь пиццы: реальная верхняя кромка в % поля (кэш 300 мс) ----------
let pizzaAnchorCache = null, pizzaAnchorAt = 0;
let uiWaveShown = 0;
function pizzaAnchor() {
  const now = Date.now();
  if (!pizzaAnchorCache || now - pizzaAnchorAt > 300) {
    const pr = el.pizza.getBoundingClientRect(), fr = el.field.getBoundingClientRect();
    if (pr.width && fr.width && fr.height) {
      pizzaAnchorCache = {
        cx: (pr.left + pr.width / 2 - fr.left) / fr.width * 100,
        topPct: (pr.top - fr.top) / fr.height * 100
      };
      pizzaAnchorAt = now;
    }
  }
  return pizzaAnchorCache;
}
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
  const tp = s.toppings || {};
  const tpBase = Array.isArray(tp.base) ? tp.base.filter(v => TOPPINGS_BASE.indexOf(v) >= 0) : [];
  const tpUniq = Array.isArray(tp.uniq) ? tp.uniq.filter(v => TOPPINGS_UNIQUE.indexOf(v) >= 0) : [];
  const coins = Math.max(0, Math.floor(num(s.coins, 0)));
  const out = {
    coins: coins,
    lastSeen: num(s.lastSeen, 0),
    tutorial: s.tutorial ? 1 : 0,
    sound: num(s.sound, 1),
    bestWave: Math.max(0, Math.floor(num(s.bestWave, 0))),
    boostUntil: num(s.boostUntil, 0),
    stat: {
      upgradesBought: Math.max(0, Math.floor(num(st.upgradesBought, 0))),
      totalCoins: Math.max(0, Math.floor(num(st.totalCoins, 0))),
      revives: Math.max(0, Math.floor(num(st.revives, 0))),
      x2: Math.max(0, Math.floor(num(st.x2, 0))),
      dailyBoss: Math.max(0, Math.floor(num(st.dailyBoss, 0))),
      goldCaught: Math.max(0, Math.floor(num(st.goldCaught, 0))),
      branchSwitches: Math.max(0, Math.floor(num(st.branchSwitches, 0))),
      wave3: Math.max(0, Math.floor(num(st.wave3, 0))),
      offlineTaken: Math.max(0, Math.floor(num(st.offlineTaken, 0))),
      mutWaves: Math.max(0, Math.floor(num(st.mutWaves, 0))),
    },
    achievements: achievements,
    upgrades: {
      tap: Math.max(0, Math.floor(num(up.tap, 0))),
      crit: Math.min(8, Math.max(0, Math.floor(num(up.crit, 0)))),
      vacuum: Math.max(0, Math.floor(num(up.vacuum, 0))),
      valerian: Math.min(4, Math.max(0, Math.floor(num(up.valerian, 0)))),
      catagon: Math.min(3, Math.max(0, Math.floor(num(up.catagon, 0)))),
      salmon: Math.min(3, Math.max(0, Math.floor(num(up.salmon, 0)))),
      meow: Math.min(2, Math.max(0, Math.floor(num(up.meow, 0)))),
      oil: Math.min(3, Math.max(0, Math.floor(num(up.oil, 0)))),
      tray: Math.min(1, Math.max(0, Math.floor(num(up.tray, 0)))),
      mint: Math.min(2, Math.max(0, Math.floor(num(up.mint, 0)))),
      crust: Math.min(1, Math.max(0, Math.floor(num(up.crust, 0)))),
    },
    codex: codex,
    tapBranch: (s.tapBranch === 'quick' || s.tapBranch === 'heavy') ? s.tapBranch : null,
    meowOn: s.meowOn === 0 ? 0 : 1, // тумблер Мяу-зова: коты на поле (по умолчанию вкл)
    toppings: { seed: num(tp.seed, Math.floor(Math.random() * 997)), base: tpBase, uniq: tpUniq },
    dailyBossDate: typeof s.dailyBossDate === 'string' ? s.dailyBossDate : '',
    dailyBossMax: Math.max(0, Math.floor(num(s.dailyBossMax, 0))),
    dailyBossHp: Math.max(0, Math.floor(num(s.dailyBossHp, 0))),
    dailyBossTries: Math.max(0, Math.floor(num(s.dailyBossTries, 0))), // попыток добить Гостя сегодня (для бонуса «с первого захода»)
    dailyDone: s.dailyDone ? 1 : 0,
    goldRest: Math.max(0, Math.floor(num(s.goldRest, 0))),
  };
  // Миграция старых сейвов: всё, что уже в кошельке, засчитываем как заработанное.
  if (out.stat.totalCoins < out.coins) out.stat.totalCoins = out.coins;
  return out;
}
function saveState() {
  try {
    state.lastSeen = Date.now();
    // Гость дня: фиксируем остаток HP, чтобы он жил весь день между забегами
    try {
      if (state.dailyBossDate && state.dailyBossDate === todayKey() && !state.dailyDone && game.cats) {
        for (const gc of game.cats) {
          if (gc.type === 'guest' && gc.hp > 0) { state.dailyBossHp = Math.max(1, Math.round(gc.hp)); break; }
        }
      }
    } catch (eSync) {}
    try { if (game && typeof game.goldTimer === 'number') state.goldRest = Math.max(0, Math.round(game.goldTimer)); } catch (eGold) {}
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (e) {}
}

// Все выдачи монет — только через addCoins, чтобы счётчик «заработано за всё время» не разъезжался.
function addCoins(n) {
  state.coins += n;
  state.stat.totalCoins += n;
}

// ---------- Оффлайн-доход мыши-бухгалтера ----------
// Пока приложение закрыто, мышь копит монеты по 50% боевой ставки, но не дольше offlineCap (1 час).
// Реклама даёт ×2 к накопленному (потолок копления она не обходит).
let pendingOffline = 0;
function offlineIncome() {
  if (state.upgrades.vacuum <= 0 || !state.lastSeen) return 0;
  const sec = Math.min(CONFIG.offlineCap, Math.max(0, (Date.now() - state.lastSeen) / 1000));
  return Math.floor(state.upgrades.vacuum * sec * 0.5);
}
function showOffline(amount) {
  if (!el.offlineOverlay || amount < 1) return;
  const mins = Math.max(1, Math.round(amount / (state.upgrades.vacuum * 0.5) / 60));
  el.offlineText.textContent = 'Пока тебя не было (' + mins + ' мин), мышь-бухгалтер накопила ' + amount + ' 💰';
  el.btnOfflineTake.textContent = 'Забрать ' + amount + ' 💰';
  el.btnOfflineX3.textContent = '📺 Забрать ×2 (' + (amount * 2) + ' 💰)';
  el.offlineOverlay.classList.remove('hidden');
}
function hideOffline() { if (el.offlineOverlay) el.offlineOverlay.classList.add('hidden'); }

let state = loadState();

// ---------- Производные показатели ----------
const tapDamage  = () => tapBase(state.upgrades.tap) * (1 + 0.15 * state.upgrades.valerian);
const knockNow   = () => CONFIG.knockback * Math.pow(0.97, game.wave);
const catagonInterval = () => state.upgrades.catagon ? 1 / Math.pow(2, state.upgrades.catagon - 1) : 0;
const salmonMult = () => 1 + 0.1 * state.upgrades.salmon;
// Вариант B: множитель наград после 30-й волны — ×1,1 за волну
const rewardBoost = w => Math.pow(CONFIG.rewardBoostPow, Math.max(0, w - CONFIG.rewardBoostFromWave)) *
  Math.pow(CONFIG.rewardBoost2Pow, Math.max(0, w - CONFIG.rewardBoost2FromWave));
const critChance = () => Math.min(state.tapBranch === 'heavy' ? 0.32 : 0.42, 0.1 + 0.04 * state.upgrades.crit);
const critMultNow = () => state.tapBranch === 'heavy' ? 3 : CONFIG.critMult;
const boostActive = () => state.boostUntil > Date.now();
const incomeRate = () => state.upgrades.vacuum * (boostActive() ? 2 : 1);
const fastStartWave = () => Math.max(2, Math.floor(state.bestWave / 2));
const fastStartAvailable = () => state.bestWave >= 10;

// ---------- Состояние игры ----------
const game = {
  running: false, paused: false, catState: 'idle',
  cats: [],             // пакет котов на поле: 1–3 штуки (Мяу-зов)
  walkTime: CONFIG.baseWalkTime,
  retreatTimer: 0, respawnTimer: 0, lastFrame: 0,
  wave: 1, slices: CONFIG.maxSlices, coinFrac: 0,
  catType: 'normal',    // основной кот пакета
  lastKnock: 0, catagonTimer: 0,
  x2Next: false,   // награда за рекламу: следующая волна даст двойные монеты
  reviveUsed: false,   // «Восьмая жизнь»: одно возрождение за забег
  guestPending: false, // Гость дня ждёт своего спавна в этом забеге
  goldTimer: 0, goldEl: null, goldT: 0, goldX: 0, goldY: 0, goldDir: 1, goldReward: 0,
  finaleT: 0, finaleLockUntil: 0, // кинематографичный финал: slow-mo + замок ввода результата
};

// ---------- Гость дня ----------
function todayKey() {
  const d = new Date();
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}
function guestMaxHP() {
  return Math.max(50, Math.round(tapDamage() * (CONFIG.guestHpBase + CONFIG.guestHpPerWave * Math.max(1, state.bestWave))));
}
function dailyCheck() {
  const tk = todayKey();
  if (state.dailyBossDate !== tk) {
    state.dailyBossDate = tk;
    state.dailyBossMax = guestMaxHP();
    state.dailyBossHp = state.dailyBossMax;
    state.dailyDone = 0;
    state.dailyBossTries = 0;
    saveState();
  }
  if (!state.dailyBossMax) { state.dailyBossMax = guestMaxHP(); state.dailyBossHp = state.dailyBossMax; }
  if (!state.dailyDone && state.dailyBossHp < 1) state.dailyBossHp = state.dailyBossMax;
}

// ---------- Топпинги: отрисовка ----------
function renderToppings() {
  if (!el.pizza) return;
  let layer = el.toppings;
  if (!layer) { layer = h('div', null, el.pizza); layer.id = 'toppings'; el.toppings = layer; }
  layer.innerHTML = '';
  const base = state.toppings.base, uniq = state.toppings.uniq;
  const maxShow = 9;
  let shown;
  if (uniq.length >= maxShow) shown = uniq.slice(0, maxShow);
  else shown = uniq.concat(base.slice(0, maxShow - uniq.length));
  const GA = 2.39996; // золотой угол — спираль без наложения
  const rot = ((state.toppings.seed % 997) / 997) * Math.PI * 2;
  for (let i = 0; i < shown.length; i++) {
    const ang = rot + i * GA;
    const rad = 0.10 + 0.56 * Math.sqrt((i + 1) / maxShow); // держимся в пределах ~66% радиуса
    const s = h('span', 'topping', layer);
    s.textContent = shown[i];
    s.style.left = (50 + rad * 50 * Math.cos(ang)).toFixed(2) + '%';
    s.style.top = (50 + rad * 50 * Math.sin(ang)).toFixed(2) + '%';
    s.style.fontSize = '14px';
  }
}
function renderToppingShelf() {
  if (!el.toppingShelf) return;
  el.toppingShelf.innerHTML = '';
  const row = h('div', 'shelf-row', el.toppingShelf);
  for (let i = 0; i < TOPPINGS_BASE.length; i++) {
    const s = h('span', 'shelf-slot' + (i < state.toppings.base.length ? ' got' : ''), row);
    s.textContent = i < state.toppings.base.length ? TOPPINGS_BASE[i] : '·';
  }
  for (const t of TOPPINGS_UNIQUE) {
    if (state.toppings.uniq.indexOf(t) >= 0) { const s = h('span', 'shelf-slot got', row); s.textContent = t; }
  }
  el.toppingCount = h('div', 'shelf-count', el.toppingShelf);
  el.toppingCount.textContent = '🍕 Начинка: ' + (state.toppings.base.length + state.toppings.uniq.length) + '/' + (TOPPINGS_BASE.length + TOPPINGS_UNIQUE.length);
}

// ---------- Предупреждения (без спама) ----------
const warned = {};
function warnOnce(msg) { if (!warned[msg]) { warned[msg] = true; console.warn('[pizza-cat] ' + msg); } }
function bind(node, ev, fn) {
  if (node && typeof node.addEventListener === 'function') node.addEventListener(ev, fn);
  else warnOnce('Не удалось повесить обработчик «' + ev + '»: элемент не найден');
}

// ---------- Звуки (Web Audio, синтез без файлов) ----------
const SFX = (function () {
  let ctx = null;
  function ac() {
    if (!state.sound) return null;
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
    return ctx;
  }
  function tone(freq, dur, type, vol, slideTo) {
    const c = ac(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.15, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g); g.connect(c.destination);
    o.start(); o.stop(c.currentTime + dur + 0.02);
  }
  function noise(dur, vol, freq) {
    const c = ac(); if (!c) return;
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 600;
    const g = c.createGain(); g.gain.value = vol || 0.2;
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start();
  }
  let unlocked = false;
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', function once() { unlocked = true; ac(); }, { once: true });
  }
  return {
    tap(crit) { noise(0.06, 0.25, 300); tone(crit ? 660 : 170, 0.12, 'triangle', 0.22, crit ? 990 : 110); if (crit) tone(1320, 0.18, 'square', 0.1, 1760); },
    miss() { tone(720, 0.16, 'sine', 0.1, 320); },
    drone() { tone(340, 0.08, 'square', 0.08, 260); },
    coins() { tone(880, 0.1, 'square', 0.14); setTimeout(() => tone(1318, 0.12, 'square', 0.14), 90); setTimeout(() => tone(1760, 0.16, 'square', 0.11), 180); },
    bite() { noise(0.22, 0.32, 220); tone(95, 0.22, 'sawtooth', 0.18, 60); },
    waveStart() { tone(392, 0.35, 'triangle', 0.16); setTimeout(() => tone(523, 0.4, 'triangle', 0.16), 120); },
    boss() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'square', 0.14), i * 130)); },
    over() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'triangle', 0.18), i * 200)); },
    buy() { tone(1046, 0.08, 'square', 0.14); setTimeout(() => tone(1568, 0.12, 'square', 0.14), 80); },
  };
})();

// ---------- Спрайты: PNG с прозрачностью или малиновый JPG, вырезанный на лету ----------
const SPRITE_FILES = {
  walk1: ['cat-walk-1.png', 'cat-walk-1.jpg'],
  walk2: ['cat-walk-2.png', 'cat-walk-2.jpg'],
  boss: ['cat-boss.png', 'cat-boss.jpg'],
  ninja: ['cat-ninja.png'],
  pizza: ['pizza-sprite.png', 'pizza.png', 'pizza.jpg'],
};
const SPRITES = {};
function tryFiles(list, i, key, cb) {
  if (i >= list.length) { SPRITES[key] = null; cb(); return; }
  const im = new Image();
  im.onload = () => {
    if (/\.jpg$/.test(list[i])) SPRITES[key] = chromaKey(im);
    else SPRITES[key] = im.src;
    cb();
  };
  im.onerror = () => tryFiles(list, i + 1, key, cb);
  im.src = list[i];
}
function loadSprites(done) {
  const keys = Object.keys(SPRITE_FILES);
  let pending = keys.length;
  if (!pending) { done(); return; }
  keys.forEach(k => tryFiles(SPRITE_FILES[k], 0, k, () => { if (--pending === 0) done(); }));
}
function chromaKey(img) {
  try {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height);
    const p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i], g = p[i + 1], b = p[i + 2];
      if (r > 140 && b > 140 && g < Math.min(r, b) * 0.62) p[i + 3] = 0;
      else if (r > 190 && b > 190 && g < r - 30) p[i + 1] = Math.max(g, r);
    }
    x.putImageData(d, 0, 0);
    return c.toDataURL('image/png');
  } catch (e) { return null; }
}
function applySprites() {
  if (SPRITES.pizza) {
    el.pizzaImg.src = SPRITES.pizza;
    el.pizzaImg.classList.remove('hidden');
    el.pizzaEmoji.classList.add('hidden');
  }
}

// ---------- Реплики котов ----------

// ---------- Голос босса: аудиофайлы, при их отсутствии — Web Speech ----------
const BOSS_VOICE = (function () {
  const files = {
    p1: 'boss-phrase-1.mp3', p2: 'boss-phrase-2.mp3',
    p3: 'boss-phrase-3.mp3', p4: 'boss-phrase-4.mp3', win: 'boss-win.mp3',
  };
  const cache = {}, ok = {};
  for (const k in files) {
    try {
      const a = new Audio(files[k]);
      a.preload = 'auto';
      a.addEventListener('canplaythrough', function () { ok[k] = true; }, { once: true });
      a.addEventListener('error', function () { ok[k] = false; }, { once: true });
      a.load();
      cache[k] = a;
    } catch (e) { ok[k] = false; }
  }
  let speechOk = null, speechWarned = false;
  function voicesReady() {
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return false;
    const vs = window.speechSynthesis.getVoices();
    return !!(vs && vs.length > 0);
  }
  function checkSpeech() {
    if (speechOk !== null) return speechOk;
    if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      speechOk = false;
      if (!speechWarned) { speechWarned = true; console.log('[pizza-cat] Web Speech недоступен: босс молчит голосом'); }
    } else if (voicesReady()) speechOk = true;
    return speechOk === true;
  }
  let primed = false;
  function prime() {
    if (primed) return; primed = true;
    if (!('speechSynthesis' in window)) return;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      window.speechSynthesis.speak(u);
    } catch (e) {}
    try {
      window.speechSynthesis.onvoiceschanged = function () { speechOk = null; checkSpeech(); };
    } catch (e) {}
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', function once() { prime(); checkSpeech(); }, { once: true });
  }
  function speak(text) {
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'ru-RU';
      const vs = window.speechSynthesis.getVoices();
      const ru = vs.find(function (v) { return /^ru/i.test(v.lang); });
      if (ru) u.voice = ru;
      u.pitch = 1.4; u.rate = 1.05; u.volume = 1;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }
  let current = null;
  function isBusy() { return !!(current && !current.paused); }
  function stopCurrent() {
    if (!current) return;
    try { current.pause(); } catch (e) {}
    current = null;
  }
  function say(fileKey, text, force) {
    if (!state.sound) return false;
    if (isBusy() && !force) return false;
    const a = cache[fileKey];
    if (a) {
      try {
        stopCurrent();
        a.currentTime = 0;
        a.volume = 1;
        current = a;
        a.onended = function () { if (current === a) current = null; };
        const p = a.play();
        if (p && p.catch) p.catch(function () { if (current === a) current = null; });
        return true;
      } catch (e) {}
    }
    if (checkSpeech()) { speak(text); return true; }
    return false;
  }
  return { say: say };
})();

const BOSS_WIN_PHRASE = 'Ах ты кожаный! Я ещё вернусь!';

// ---------- Мяу-файлы: WAV поверх синтеза ----------
const MEOW = (function () {
  const files = { sad: 'meow-sad.wav', bite: 'meow-bite.wav', boss: 'meow-boss.wav', soft: 'meow-soft.wav' };
  const cache = {};
  for (const k in files) {
    try {
      const a = new Audio(files[k]);
      a.preload = 'auto';
      cache[k] = a;
    } catch (e) {}
  }
  function play(name) {
    if (!state.sound) return;
    const a = cache[name];
    try {
      a.currentTime = 0;
      a.volume = 0.6;
      const p = a.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }
  return { play: play };
})();

const CAT_PHRASES = [
  'Кожаный, отдай пиццу!',
  'Это моя пицца! Я её нюхал!',
  'Мяу значит мяу!',
  'Ты чё, жадный?',
  'Я просто мимо шёл… мимо пиццы',
  'Лишь один кусочек… ну два…',
  'Пицца без кота — деньги на ветер',
  'Скажи «мяу» — и я уйду. Шучу, не уйду',
  'Я на диете. Диета начнётся после пиццы',
  'У тебя ещё целых восемь кусков!',
];
const HIT_PHRASES = ['Ай!', 'Эй!', 'Мур-р!', 'Опять?!', 'Ай, шершавый тапок!'];
const MISS_PHRASES = ['Промазал, кожаный!', 'Ха! Мимо!', 'Не в этот раз!'];
function showSpeech(text, dur, catEl) {
  if (!el.speech) return;
  const c = catEl || (firstAlive() ? firstAlive().el : null);
  if (!c) return;
  el.speech.textContent = text;
  el.speech.style.left = c.style.left;
  el.speech.style.top = 'calc(' + (c.style.top || '50%') + ' - 46px)';
  el.speech.classList.remove('hidden');
  requestAnimationFrame(() => el.speech.classList.add('show'));
  clearTimeout(el.speech._t);
  el.speech._t = setTimeout(() => {
    el.speech.classList.remove('show');
    setTimeout(() => el.speech.classList.add('hidden'), 300);
  }, dur || 2400);
}
function hideSpeech() {
  if (!el.speech) return;
  el.speech.classList.remove('show');
  el.speech.classList.add('hidden');
}
const BOSS_TALK = [
  'Кожаный, отдай пиццу!',
  'Это моя пицца! Я её нюхал!',
  'Пицца без кота — деньги на ветер!',
  'У тебя ещё целых восемь кусков!'
];
function showRandomPhrase() {
  if (game.catState !== 'walking') return;
  const alive = aliveCats();
  if (!alive.length) return;
  const talker = alive[Math.floor(Math.random() * alive.length)];
  if (talker.type === 'boss' || game.catType === 'boss') {
    const idx = Math.floor(Math.random() * BOSS_TALK.length);
    const text = BOSS_TALK[idx];
    if (!BOSS_VOICE.say('p' + (idx + 1), text)) return;
    showSpeech(text, 2600, talker.el);
    return;
  }
  showSpeech(CAT_PHRASES[Math.floor(Math.random() * CAT_PHRASES.length)], 2600, talker.el);
}

// ---------- Кнопка звука ----------
function toggleSound() {
  state.sound = state.sound ? 0 : 1;
  saveState();
  updateSoundButtons();
}
function updateSoundButtons() {
  if (el.btnSound) el.btnSound.textContent = state.sound ? '🔊 Звук: вкл' : '🔇 Звук: выкл';
}

// ---------- Стили ----------
const CSS = `
*{margin:0;padding:0;box-sizing:border-box}
html,body{height:100%;font-family:"Segoe UI",Arial,sans-serif;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;overflow:hidden;touch-action:manipulation}
.hidden{display:none!important}
.screen{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:20px;z-index:1}
#screen-result{background:linear-gradient(160deg,#ffe9c9 0%,#ffd6a0 100%)}
#screen-menu{background:#e8c9a0;padding:0;justify-content:flex-end;align-items:center}
h1{font-size:34px;color:#5b3a1e;line-height:1.2;margin-bottom:16px}
.big-btn{background:#e8590c;color:#fff;border:none;border-radius:14px;font-size:22px;font-weight:bold;padding:14px 48px;cursor:pointer;box-shadow:0 4px 0 #b34509;transition:transform .05s}
.big-btn:active{transform:translateY(3px);box-shadow:0 1px 0 #b34509}
.fast-btn{background:#f59f00;box-shadow:0 4px 0 #c07f00;margin-top:14px;font-size:18px;padding:12px 32px}
.fast-btn:active{box-shadow:0 1px 0 #c07f00}
.link-btn{background:none;border:none;color:#a06a3c;font-size:15px;margin-top:14px;cursor:pointer;text-decoration:underline}
.link-btn.danger{color:#c0392b}
#screen-game{justify-content:flex-start;padding:0;background:#100d17}
#hud{width:100%;display:flex;justify-content:space-between;align-items:center;padding:6px 12px;background:rgba(255,255,255,.75);border-radius:0 0 14px 14px;font-weight:bold;color:#5b3a1e;z-index:5}
.hud-left{display:flex;flex-direction:column;gap:1px;align-items:flex-start}
.hud-right{display:flex;gap:10px;align-items:center}
.hud-row{display:flex;gap:5px;align-items:center;white-space:nowrap}
.hud-row-sub{font-size:12px;color:#ffd28f;font-weight:600;text-shadow:0 1px 2px rgba(0,0,0,.55)}
.chip{background:#fff3bf;border-radius:10px;padding:0 6px;font-size:11px}
#ads-panel .big-btn{margin-bottom:14px}
.reward-btn.ad-loading{pointer-events:none;animation:adpulse 1s ease-in-out infinite}
.reward-btn.ad-lock{pointer-events:none;opacity:.55}
@keyframes adpulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.25)}}
#ad-toast{position:fixed;left:50%;bottom:18%;transform:translateX(-50%) translateY(8px);background:rgba(40,24,10,.92);color:#ffe9c9;border:1px solid #e8a13c;border-radius:12px;padding:8px 14px;font-size:14px;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;z-index:99;max-width:80vw;text-align:center}
#ad-toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
#shop-btn,#ad-btn,#pause-btn,#meow-btn{background:rgba(255,233,201,.12);border:1px solid rgba(255,169,60,.7);border-radius:10px;font-size:20px;cursor:pointer;padding:2px 10px;color:#ffe9c9}
#share-btn{background:rgba(52,199,89,.16);border:1px solid rgba(76,217,100,.8);border-radius:10px;font-size:20px;cursor:pointer;padding:2px 10px;color:#b9f6ca}
#share-btn:active{transform:translateY(1px)}
#field{position:relative;width:100%;flex:1;overflow:hidden}
#pizza{position:absolute;bottom:4%;left:50%;transform:translateX(-50%);font-size:84px;z-index:2;filter:drop-shadow(0 6px 6px rgba(0,0,0,.35))}
#pizza.shake{animation:shake .3s}
#hud .hud-row-sub{color:#ffd28f}
#hud .flash{animation:waveflash 1.1s ease}
@keyframes waveflash{0%{color:#fff3c4;text-shadow:0 0 12px rgba(255,208,80,.95)}70%{color:#fff3c4;text-shadow:0 0 8px rgba(255,208,80,.6)}100%{color:#ffd28f;text-shadow:0 1px 2px rgba(0,0,0,.55)}}
@keyframes shake{0%,100%{transform:translateX(-50%)}25%{transform:translateX(-55%) rotate(-6deg)}75%{transform:translateX(-45%) rotate(6deg)}}
.cat-unit{position:absolute;font-size:56px;line-height:1;cursor:pointer;z-index:4;filter:drop-shadow(0 4px 4px rgba(0,0,0,.3));transition:opacity .4s,filter .1s;text-align:center;touch-action:none}
.cat-unit::before{content:'';position:absolute;inset:-12px;}
.cat-unit.hit{filter:drop-shadow(0 0 12px #ff5722) brightness(1.4)}
.cat-unit.dodge{animation:dodgeJump .3s}
@keyframes dodgeJump{0%,100%{margin-left:0}40%{margin-left:-28px}}
.cat-face{display:inline-block}
.hp-bar{width:60px;height:8px;background:rgba(0,0,0,.35);border-radius:4px;margin:2px auto 0;overflow:hidden}
.hp-fill{height:100%;width:100%;background:#51cf66;border-radius:4px;transition:width .15s,background .3s}
.hp-fill.warn{background:#ffd43b}
.hp-fill.crit{background:#ff6b6b}
#banner{position:absolute;top:40%;left:50%;transform:translate(-50%,-50%);background:rgba(43,26,8,.85);color:#ffd43b;font-size:20px;font-weight:bold;padding:14px 26px;border-radius:12px;z-index:10;white-space:normal;max-width:86%;line-height:1.35;text-align:center;opacity:0;transition:opacity .3s;pointer-events:none}
#banner.show{opacity:1}
.float-dmg{position:absolute;z-index:9;font-size:20px;font-weight:bold;color:#fff;text-shadow:0 0 3px #3d2410,0 1px 2px #3d2410,0 -1px 2px #3d2410,1px 0 2px #3d2410,-1px 0 2px #3d2410;pointer-events:none;animation:floatUp .8s ease-out forwards}
.float-dmg.crit{font-size:30px;color:#ff1f3d;text-shadow:0 0 10px #ffd43b,0 0 18px #ffd43b,0 2px 3px #3d2410;animation:critPop .9s ease-out forwards}
.float-dmg.miss{font-size:18px;color:#dbe4ff;text-shadow:0 1px 2px #22335d}
@keyframes floatUp{from{transform:translate(-50%,0);opacity:1}to{transform:translate(-50%,-60px);opacity:0}}
@keyframes critPop{0%{transform:translate(-50%,0) scale(1.5);opacity:1}30%{transform:translate(-50%,-10px) scale(1.2)}100%{transform:translate(-50%,-70px) scale(1);opacity:0}}
#share-overlay{position:fixed;inset:0;background:rgba(43,26,8,.72);display:flex;align-items:center;justify-content:center;z-index:20}
#shop-overlay,#codex-overlay,#ads-overlay,#pause-overlay,#offline-overlay,#gold-overlay,#meow-reset-overlay{position:fixed;inset:0;background:rgba(43,26,8,.72);display:flex;align-items:center;justify-content:center;z-index:20}
#gold-pizza{position:absolute;z-index:6;font-size:44px;cursor:pointer;filter:drop-shadow(0 0 8px #ffd54f) drop-shadow(0 0 20px rgba(255,193,7,.8));}
#meow-reset-overlay{z-index:30}
#shop-panel,#ads-panel,#pause-panel{background:#fff3e0;border:3px solid #5d2e0c;border-radius:18px;padding:22px;max-width:420px;width:92%;max-height:86vh;overflow:auto;box-shadow:0 10px 40px rgba(0,0,0,.45);text-align:center}
#pause-panel{max-width:320px;width:80%}
#shop-panel h2{display:inline-block;background:linear-gradient(180deg,#8a5a2e,#6b3f1a);color:#ffe9c9;font-size:20px;padding:6px 24px;border-radius:12px;border:2px solid #5d2e0c;box-shadow:0 3px 0 #3d2410;margin-bottom:10px}
.shop-coins{color:#a06a3c;font-weight:bold;margin-bottom:14px;font-size:16px}
.coin-ico{display:inline-block;animation:coinSway 2.2s ease-in-out infinite}
.shop-note{color:#2a9d4c;font-weight:bold;margin-bottom:10px;line-height:1.4}
.shop-hint{color:#7a5230;font-size:13px;font-style:italic;margin:2px 0 10px;line-height:1.4}
.shop-tabs{display:flex;gap:8px;margin:0 0 10px}
.shop-tab{flex:1;padding:10px 6px;border-radius:12px;border:2px solid #b57b46;background:rgba(255,255,255,.55);font-weight:700;font-size:15px;color:#5a3a1e;cursor:pointer}
.shop-tab.on{background:#e8843c;border-color:#c26a24;color:#fff}
.shop-item{background:rgba(255,255,255,.55);border:2px solid #b57b46;border-radius:14px;padding:12px;margin-bottom:10px;text-align:left}
.item-head{display:flex;justify-content:space-between;align-items:center;gap:8px}
.lvl-badge{flex-shrink:0;background:#5d2e0c;color:#ffd43b;font-size:11px;font-weight:bold;border-radius:999px;padding:3px 10px;white-space:nowrap}
.lvl-badge.max{background:#2a9d4c;color:#fff}
.shop-item .name{font-weight:bold;color:#5b3a1e;font-size:15px}
.shop-item .desc{color:#7a5230;font-size:14px;margin:4px 0 8px}
.shop-item .codex-counter{color:#a06a3c;font-size:13px;font-weight:bold}
.ach-locked{opacity:.55}
.codex-header{display:inline-block;background:linear-gradient(180deg,#8a5a2e,#6b3f1a);color:#ffe9c9;font-weight:bold;border:2px solid #5d2e0c;border-radius:10px;padding:4px 14px;margin:10px 0 6px;font-size:14px;box-shadow:0 2px 0 #3d2410}
.buy-btn{background:#c0392b;color:#fff3e0;border:2px solid #5d2e0c;border-radius:12px;padding:8px 16px;font-weight:bold;cursor:pointer;box-shadow:0 3px 0 #8e3b1a;transition:transform .05s}
.buy-btn:active{transform:translateY(2px);box-shadow:0 1px 0 #8e3b1a}
.buy-btn:disabled{background:rgba(200,180,150,.55);color:#7a5230;box-shadow:none;cursor:default}
.buy-btn.max{background:#f59f00;color:#5b3a1e;box-shadow:0 3px 0 #c07f00}
.btn-row{display:flex;gap:8px;margin-top:2px}
.btn-row .buy-btn,.btn-row .reset-btn{flex:1}
.reset-btn{background:#f39c12;color:#5b3a1e;border:2px solid #5d2e0c;border-radius:12px;padding:8px 16px;font-weight:bold;cursor:pointer;box-shadow:0 3px 0 #b06f0a;transition:transform .05s}
.reset-btn:active{transform:translateY(2px);box-shadow:0 1px 0 #b06f0a}
.reset-btn:disabled{background:rgba(200,180,150,.55);color:#7a5230;box-shadow:none;cursor:default}
.reset-btn:not(:disabled):hover{filter:brightness(1.08)}
.confirm-yes{width:100%;margin-bottom:14px;font-size:16px;padding:12px 16px}
#ads-panel h2,#pause-panel h2{display:inline-block;background:linear-gradient(180deg,#8a5a2e,#6b3f1a);color:#ffe9c9;font-size:20px;padding:6px 24px;border-radius:12px;border:2px solid #5d2e0c;box-shadow:0 3px 0 #3d2410;margin-bottom:10px}
.ads-note{color:#7a5230;font-size:14px;margin-bottom:14px;line-height:1.5}
.reward-btn{background:#34c759;color:#fff;border:none;border-radius:10px;padding:10px 16px;font-weight:bold;cursor:pointer;width:100%;margin-bottom:10px;font-size:16px;box-shadow:0 3px 0 #2a9d4c;transition:transform .05s}
.reward-btn:not(:disabled):active{transform:translateY(3px);box-shadow:0 1px 0 #2a9d4c}
.reward-btn:disabled{background:#b0a08c;cursor:default}
#btn-revive{background:#34c759;box-shadow:0 4px 0 #2a9d4c;margin-top:14px}
#btn-revive:active{box-shadow:0 1px 0 #2a9d4c}
#btn-resume{margin-top:12px}
.result-text{color:#7a5230;font-size:18px;line-height:1.6;margin-bottom:10px}
.new-record{color:#e8590c;font-weight:bold;font-size:20px;margin-bottom:20px}

/* ===== Меню: универсальный фон (одна картинка 9:16) ===== */
.menu-stage{position:relative;width:min(100vw,56.25vh);height:100%;margin:0 auto;overflow:hidden;display:flex;flex-direction:column;justify-content:flex-end;align-items:center}
.menu-bg-img{position:absolute;inset:0;background:url('menu-bg.jpg') center top / cover no-repeat;animation:menuBreath 8s ease-in-out infinite}
.menu-glow{position:absolute;left:50%;bottom:10%;width:80%;height:34%;transform:translateX(-50%);background:radial-gradient(ellipse at center,rgba(255,176,64,.38) 0%,rgba(255,176,64,0) 70%);animation:menuGlow 2.6s ease-in-out infinite;pointer-events:none}
.menu-content{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;gap:10px;padding:0 16px calc(22px + env(safe-area-inset-bottom))}
.stats-capsule{background:rgba(255,243,224,.92);border:2px solid #5d2e0c;border-radius:999px;padding:6px 18px;color:#5d2e0c;font-weight:bold;font-size:15px;box-shadow:0 2px 0 rgba(93,46,12,.35)}
.play-btn{background:#c0392b;color:#fff3e0;border:3px solid #5d2e0c;border-radius:16px;font-size:22px;font-weight:bold;padding:14px 56px;cursor:pointer;box-shadow:0 5px 0 #8e3b1a;animation:playBreath 2.4s ease-in-out infinite}
.play-btn:active{animation:none;transform:translateY(3px);box-shadow:0 1px 0 #8e3b1a}
.share-preview{background:rgba(255,255,255,.65);border:2px dashed #a06a3c;border-radius:12px;padding:10px 12px;font-size:14px;color:#5d2e0c;margin:10px 0;text-align:left;word-break:break-word}
.soft-btn{background:rgba(255,243,224,.85);color:#5d2e0c;border:2px solid #5d2e0c;border-radius:14px;font-size:16px;font-weight:bold;padding:10px 28px;cursor:pointer;box-shadow:0 3px 0 rgba(93,46,12,.45)}
.soft-btn:active{transform:translateY(2px);box-shadow:none}
.link-btn.pale{color:rgba(93,46,12,.5);font-size:13px;text-shadow:0 1px 0 rgba(255,243,224,.4)}
@media (hover:hover){
  .play-btn:hover{filter:brightness(1.08)}
  .soft-btn:hover{filter:brightness(1.06);background:rgba(255,243,224,.95)}
  .buy-btn:not(:disabled):hover{filter:brightness(1.08)}
}
@keyframes menuBreath{0%,100%{transform:scale(1)}50%{transform:scale(1.025)}}
@keyframes menuGlow{0%,100%{opacity:.45}50%{opacity:1}}
@keyframes playBreath{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}
@keyframes coinSway{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(10deg)}}

/* ===== Игровое поле: фон-площадка, спрайты, реплики, звук ===== */
#field{background-color:#100d17;background-image:url('bg-tall.jpg');background-position:center top;background-size:cover;background-repeat:no-repeat}
@media (orientation:landscape){#field{background-image:url('bg-wide.jpg');background-size:cover}}
@media (orientation:portrait){#pizza{bottom:7%}}
#hud{background:rgba(30,18,10,.92);border-bottom:2px solid #e8a13c;box-shadow:0 2px 8px rgba(0,0,0,.45);color:#ffe9c9;padding-top:calc(8px + env(safe-area-inset-top))}
#hud .chip{background:rgba(255,211,59,.2);border:1px solid rgba(255,211,59,.55);color:#ffd43b}
#pizza{width:118px;font-size:0}
#pizza img{width:100%;display:block}
.cat-unit{font-size:0}
.cat-unit img{width:100%;display:block;pointer-events:none}
.cat-speech{position:absolute;z-index:6;transform:translate(-50%,-100%);background:rgba(255,243,224,.96);border:2px solid #5d2e0c;border-radius:12px;padding:5px 10px;font-size:13px;font-weight:bold;color:#5d2e0c;opacity:0;transition:opacity .25s;pointer-events:none;white-space:nowrap;box-shadow:0 2px 0 rgba(93,46,12,.3)}
.cat-speech.show{opacity:1}
.sound-btn{font-size:14px;padding:8px 20px}
.codex-sprite{width:24px;height:24px;object-fit:contain;vertical-align:-6px;margin-right:4px;border-radius:6px}

/* ===== Полировка: крошки, тряска поля, появление котов ===== */
.crumb{position:absolute;z-index:9;border-radius:50% 50% 50% 15%;background:#f6b73c;box-shadow:0 1px 2px rgba(93,46,12,.5);pointer-events:none;animation:crumbFly .7s ease-out forwards}
.crumb.c2{background:#ffd43b}
.crumb.c3{background:#e8912d}
@keyframes crumbFly{from{transform:translate(-50%,-50%);opacity:1}to{transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy)));opacity:0}}
#field.bite-shake{animation:fieldShake .35s}
@keyframes fieldShake{0%,100%{transform:translate(0,0)}20%{transform:translate(-6px,2px)}40%{transform:translate(5px,-3px)}60%{transform:translate(-4px,1px)}80%{transform:translate(3px,2px)}}
.cat-unit.spawn-pop{animation:bossPop .55s cubic-bezier(.34,1.56,.64,1)}
@keyframes bossPop{0%{transform:scale(.25)}60%{transform:scale(1.12)}100%{transform:scale(1)}}
.cat-unit.spawn-pop.mini{animation-name:miniPop}
@keyframes miniPop{0%{transform:scale(.6)}60%{transform:scale(1.07)}100%{transform:scale(1)}}

/* Уплотнение статусной строки */
.hud-right{gap:6px}.hud-right button{padding:6px 10px}
#meow-btn.off{opacity:.45;filter:saturate(.4)}

/* Топпинги на пицце */
#toppings{position:absolute;inset:0;pointer-events:none;z-index:3}
.topping{position:absolute;transform:translate(-50%,-50%);filter:drop-shadow(0 1px 1px rgba(0,0,0,.55));animation:topDrop .55s cubic-bezier(.34,1.56,.64,1)}
@keyframes topDrop{0%{transform:translate(-50%,-300%) scale(.4);opacity:0}70%{transform:translate(-50%,-40%) scale(1.12);opacity:1}100%{transform:translate(-50%,-50%) scale(1)}}
/* Полка начинок в меню */
.topping-shelf{display:flex;flex-direction:column;align-items:center;gap:4px;padding:7px 12px;background:rgba(255,243,224,.8);border:2px solid #b57b46;border-radius:14px;max-width:92%}
.shelf-row{display:flex;flex-wrap:wrap;justify-content:center;gap:4px}
.shelf-slot{width:22px;height:22px;display:flex;align-items:center;justify-content:center;font-size:14px;border-radius:50%;box-sizing:border-box;background:rgba(120,80,40,.14);color:transparent;opacity:.55}
.shelf-slot.got{background:#ffe9c2;border:2px solid #e8a54b;opacity:1;color:#7a4a1f;box-shadow:0 1px 3px rgba(0,0,0,.3)}
.shelf-count{font-size:12px;font-weight:bold;color:#5b3a1e}
/* Гость дня */
.cat-unit.guest{z-index:5}
.hp-bar.wide{width:112px;height:12px;border:2px solid #ffd43b}
.guest-label{position:absolute;top:-22px;left:50%;transform:translateX(-50%);font-size:12px;font-weight:bold;color:#ffd43b;text-shadow:0 1px 3px rgba(0,0,0,.75);white-space:nowrap;z-index:6}
/* Вилка стиля боя */
.branch-wrap{display:flex;gap:8px;margin-top:2px}
.branch-wrap .buy-btn{flex:1}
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
  // ===== Меню (универсальный фон: вертикальная колонка 9:16, по бокам бежевая заливка) =====
  const menu = h('div', 'screen', document.body); menu.id = 'screen-menu';
  const stage = h('div', 'menu-stage', menu);
  h('div', 'menu-bg-img', stage);   // картинка меню-фона (дыхание)
  h('div', 'menu-glow', stage);     // живой свет над столешницей
  const content = h('div', 'menu-content', stage);
  el.menuStats = h('div', 'stats-capsule', content);
  el.btnPlay = h('button', 'play-btn', content); el.btnPlay.textContent = 'Играть';
  el.btnFastMenu = h('button', 'soft-btn hidden', content);
  el.btnCodex = h('button', 'soft-btn', content); el.btnCodex.textContent = '🏆 Мяудали';
  el.btnShareMenu = h('button', 'soft-btn', content); el.btnShareMenu.textContent = '📤 Поделиться';
  el.btnSound = h('button', 'soft-btn sound-btn', content); el.btnSound.textContent = state.sound ? '🔊 Звук: вкл' : '🔇 Звук: выкл';
  bind(el.btnSound, 'click', toggleSound);
bind(el.btnShareMenu, 'click', openShare);
  el.toppingShelf = h('div', 'topping-shelf', content); // полка начинок (к UI, не к фоновой картинке)
  el.btnReset = h('button', 'link-btn danger pale', content); el.btnReset.textContent = 'Сбросить прогресс';

  // ===== Игра =====
  const gs = h('div', 'screen hidden', document.body); gs.id = 'screen-game';
  const hud = h('div', null, gs); hud.id = 'hud';
  const left = h('div', 'hud-left', hud);
  const leftTop = h('div', 'hud-row', left);
  el.coins = h('span', null, leftTop);
  el.income = h('span', 'chip hidden', leftTop);
  const leftBot = h('div', 'hud-row hud-row-sub', left);
  el.wave = h('div', null, leftBot);
  el.slices = h('span', null, leftBot);
  const right = h('div', 'hud-right', hud);
  el.btnPause = h('button', null, right); el.btnPause.id = 'pause-btn'; el.btnPause.textContent = '⏸'; el.btnPause.title = 'Пауза';
  el.btnAd = h('button', null, right); el.btnAd.id = 'ad-btn'; el.btnAd.textContent = '📺'; el.btnAd.title = 'Бонусы за рекламу';
  el.btnShop = h('button', null, right); el.btnShop.id = 'shop-btn'; el.btnShop.textContent = '🛒';
  el.btnShare = h('button', null, right); el.btnShare.id = 'share-btn'; el.btnShare.textContent = '📤'; el.btnShare.title = 'Поделиться';
  el.btnMeow = h('button', null, right); el.btnMeow.id = 'meow-btn'; el.btnMeow.title = '🐾 Мяу-зов на поле: вкл/выкл';
  const field = h('div', null, gs); field.id = 'field'; el.field = field;
  el.pizza = h('div', null, field); el.pizza.id = 'pizza';
  el.pizzaEmoji = h('span', null, el.pizza); el.pizzaEmoji.textContent = '🍕';
  el.pizzaImg = h('img', null, el.pizza); el.pizzaImg.alt = 'Пицца'; el.pizzaImg.classList.add('hidden');
  el.toppings = h('div', null, el.pizza); el.toppings.id = 'toppings'; // слой начинок
  // Коты создаются динамически на каждой волне: их 1–3 (Мяу-зов)
  el.speech = h('div', 'cat-speech hidden', field);
  el.banner = h('div', 'hidden', field); el.banner.id = 'banner';
  loadSprites(applySprites);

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
  el.btnShareResult = h('button', 'big-btn share-btn', rs); el.btnShareResult.textContent = '📤 Поделиться результатом';
  el.btnRevive = h('button', 'big-btn', rs); el.btnRevive.id = 'btn-revive';
  el.btnRevive.classList.add('hidden');
  el.btnRevive.textContent = '📺 Восьмая жизнь: вернуться с волны…';
  el.btnMenu = h('button', 'link-btn', rs); el.btnMenu.textContent = 'В меню';

  // ===== Магазин =====
  const ov = h('div', 'hidden', document.body); ov.id = 'shop-overlay'; el.shopOverlay = ov;
  const panel = h('div', null, ov); panel.id = 'shop-panel';
  h('h2', null, panel).textContent = '🛒 Лавка';
  el.shopCoins = h('div', 'shop-coins', panel);
  el.shopTabs = h('div', 'shop-tabs', panel);
  el.tabCats = h('button', 'shop-tab on', el.shopTabs); el.tabCats.textContent = '🐱 Коты';
  el.tabPizza = h('button', 'shop-tab', el.shopTabs); el.tabPizza.textContent = '🍕 Пицца';
  bind(el.tabCats, 'click', () => setShopTab('cats'));
  bind(el.tabPizza, 'click', () => setShopTab('pizza'));
  el.shopNote = h('div', 'shop-note hidden', panel);
  el.shopList = h('div', null, panel);
  el.shopHint = h('div', 'shop-hint', panel);
  el.shopHint.textContent = '💡 Совет: качай в первую очередь Пушистобой, затем Тапок правосудия и Мышь-бухгалтера — так волны даются легче всего.';
  el.branchCard = h('div', 'shop-item branch-card hidden', panel); // вилка стиля боя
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

  // ===== Оффлайн-доход (мышь спала) =====
  const oov = h('div', 'hidden', document.body); oov.id = 'offline-overlay'; el.offlineOverlay = oov;
  const opanel = h('div', null, oov); opanel.id = 'ads-panel';
  h('h2', null, opanel).textContent = '🌀 Мышь-бухгалтер уснула';
  el.offlineText = h('div', 'ads-note', opanel);
  el.btnOfflineTake = h('button', 'big-btn', opanel);
  el.btnOfflineX3 = h('button', 'reward-btn', opanel);

  // ===== Золотая пицца =====
  const gov = h('div', 'hidden', document.body); gov.id = 'gold-overlay'; el.goldOverlay = gov;
  const gpanel = h('div', null, gov); gpanel.id = 'ads-panel';
  h('h2', null, gpanel).textContent = '🍕 Золотая пицца!';
  el.goldText = h('div', 'ads-note', gpanel);
  el.btnGoldTake = h('button', 'big-btn', gpanel);
  el.btnGoldX2 = h('button', 'reward-btn', gpanel);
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
function fmtShort(n) {
  n = Math.floor(n);
  if (n < 10000) return String(n);
  if (n < 1000000) return (n / 1000).toFixed(1).replace('.', ',').replace(',0', '') + 'К';
  return (n / 1000000).toFixed(2).replace('.', ',').replace(/,?0+$/, '') + 'М';
}
// ---------- Тумблер Мяу-зова ----------
function toggleMeowOn() {
  if (state.upgrades.meow < 1) { showBanner('🐾 Мяу-зов ещё не куплен — загляни в лавку.'); return; }
  state.meowOn = state.meowOn ? 0 : 1;
  saveState();
  SFX.buy();
  updateMeowBtn();
  showBanner(state.meowOn ? '🐾 Мяу-зов: коты выходят на поле (со следующей волны)!' : '🐾 Мяу-зов: один кот в волне (со следующей).');
}
function updateMeowBtn() {
  if (!el.btnMeow) return;
  if (state.upgrades.meow < 1) { el.btnMeow.classList.add('hidden'); return; }
  el.btnMeow.classList.remove('hidden');
  const n = state.meowOn ? 1 + state.upgrades.meow : 1;
  el.btnMeow.textContent = '🐾×' + n;
  el.btnMeow.classList.toggle('off', !state.meowOn);
}
function updateUI() {
  updateMeowBtn();
  el.coins.textContent = '💰 ' + fmtShort(state.coins);
  el.wave.textContent = 'Волна ' + game.wave;
  if (uiWaveShown !== game.wave) {
    uiWaveShown = game.wave;
    el.wave.classList.remove('flash');
    void el.wave.offsetWidth;
    el.wave.classList.add('flash');
  }
  const mini = SPRITES.pizza ? '<img src="' + SPRITES.pizza + '" alt="🍕" style="width:16px;vertical-align:-3px">' : '🍕';
  el.slices.innerHTML = game.slices > 0 ? ' · ' + mini + ' ×' + Math.max(0, game.slices) : '';
  el.income.classList.toggle('hidden', incomeRate() <= 0);
  el.income.textContent = (boostActive() ? '⚡×2 🌀 +' : '🌀 +') + incomeRate() + '/сек';
}

function updateMenuButtons() {
  const gotT = state.toppings.base.length + state.toppings.uniq.length;
  el.menuStats.textContent = '💰 ' + fmtShort(state.coins) + ' · Рекорд: ' + state.bestWave + ' волн · 🍕 ' + gotT + '/' + (TOPPINGS_BASE.length + TOPPINGS_UNIQUE.length);
  const ok = fastStartAvailable(), w = fastStartWave();
  el.btnFastMenu.classList.toggle('hidden', !ok);
  el.btnFastMenu.textContent = '💨 Быстрый старт: с волны ' + w;
  renderToppingShelf();
}

// ---------- Кот: не даём уехать за край экрана ----------
function placeCat(c) {
  if (!c || !c.el) return;
  const s = c.spawnPoint || SPAWNS[0];
  const sizePx = parseFloat(c.el.style.fontSize) || c.size || 56;
  const fieldW = el.field.clientWidth || 360;
  const fieldH = el.field.clientHeight || 600;
  // цель: ноги кота на верхней кромке пиццы; фолбэк — старая константа PIZZA
  const a = pizzaAnchor();
  const tX = a ? a.cx : PIZZA.x;
  const tY = (a ? a.topPct : PIZZA.y) - (sizePx / fieldH) * 100;
  let x = s.x + (tX - s.x) * c.progress;
  const y = s.y + (tY - s.y) * c.progress;
  const halfPct = Math.min(12, (sizePx * 0.5 / fieldW) * 100);
  x = Math.min(100 - halfPct, Math.max(halfPct, x));
  c.el.style.left = x + '%';
  c.el.style.top = y + '%';
}

function pickCatType() {
  if (game.wave % CONFIG.bossEvery === 0) return 'boss';
  if (game.wave >= CONFIG.ninjaFromWave && Math.random() < CONFIG.ninjaChance) return 'ninja';
  return 'normal';
}

function packSize() {
  if (!state.upgrades.meow || !state.meowOn) return 1; // тумблер: 0 котов доп. или навык не куплен
  return 1 + state.upgrades.meow; // 1, 2 или 3
}

function buildCatEl() {
  const box = h('div', 'cat-unit', el.field);
  const img = h('img', 'cat-face', box); img.alt = 'Кот'; img.classList.add('hidden');
  const emoji = h('span', 'cat-face', box); emoji.textContent = '🐱';
  const hpBar = h('div', 'hp-bar', box);
  const hpFill = h('div', 'hp-fill', hpBar);
  return { el: box, img: img, emoji: emoji, hpBar: hpBar, hpFill: hpFill };
}

function makeCat(type, def, w, rewardMult, spawnPoint) {
  const c = buildCatEl();
  c.type = type;
  c.rewardMult = rewardMult;
  c.size = def.size;
  c.maxHP = Math.max(1, Math.round(CONFIG.baseHP * Math.pow(CONFIG.hpGrowth, w) * def.hp));
  if (game.mutator && game.mutator.id === 'armored' && type !== 'guest') { c.maxHP = Math.max(1, Math.round(c.maxHP * 1.6)); }
  c.hp = c.maxHP;
  c.walkTime = Math.max(CONFIG.minWalkTime, CONFIG.baseWalkTime * Math.pow(CONFIG.speedGrowth, w)) * def.speed;
  if (game.mutator && game.mutator.id === 'fast' && type !== 'guest') c.walkTime = Math.max(CONFIG.minWalkTime, c.walkTime * 0.65);
  if (type === 'guest') c.walkTime = CONFIG.guestWalkTime; // Гость: медленно, но неуклонно, без ускорения волн
  c.progress = 0;
  c.spawnPoint = spawnPoint;
  c.hitCount = 0;
  c.dyingT = 0;
  if (type === 'guest') {
    // Гость дня: живёт весь день. maxHP — дневной максимум, hp — остаток из сейва: полоска честная
    c.maxHP = Math.max(1, Math.round(state.dailyBossMax || guestMaxHP()));
    c.hp = Math.max(1, Math.min(c.maxHP, Math.round(state.dailyBossHp || c.maxHP)));
  }
  const flip = spawnPoint.x > 50 ? 'scaleX(-1)' : '';
  const spKey = (type === 'boss' || type === 'guest') ? 'boss' : (type === 'ninja' ? 'ninja' : 'walk1');
  if (SPRITES[spKey]) {
    c.img.src = SPRITES[spKey];
    c.img.classList.remove('hidden');
    c.emoji.classList.add('hidden');
    c.el.style.width = def.size + 'px';
    c.spriteMode = type === 'normal';
  } else {
    c.emoji.textContent = def.emoji;
    c.img.classList.add('hidden');
    c.emoji.classList.remove('hidden');
    c.el.style.width = '';
    c.el.style.fontSize = def.size + 'px';
    c.spriteMode = false;
  }
  c.img.style.transform = flip;
  c.emoji.style.transform = flip;
  c.el.style.opacity = '1';
  c.el.classList.remove('spawn-pop', 'mini');
  void c.el.offsetWidth;
  c.el.classList.add('spawn-pop');
  if (type !== 'boss') c.el.classList.add('mini');
  if (type === 'guest') {
    c.el.classList.add('guest');
    c.hpBar.classList.add('wide');
    const lbl = h('div', 'guest-label', c.el);
    lbl.textContent = '👑 Гость дня';
  }
  bind(c.el, 'pointerdown', function (e) { onTap(c, e); });
  updateCatHP(c);
  return c;
}

function pickEscortType() {
  if (game.wave >= CONFIG.ninjaFromWave && Math.random() < CONFIG.ninjaChance) return 'ninja';
  return 'normal';
}

function syncGuestHp() {
  if (!state.dailyBossDate || state.dailyBossDate !== todayKey() || state.dailyDone || !game.cats) return;
  for (const gc of game.cats) {
    if (gc.type === 'guest' && gc.hp > 0) { state.dailyBossHp = Math.max(1, Math.round(gc.hp)); break; }
  }
}
function clearPack() {
  syncGuestHp(); // остаток HP Гостя сохраняем до того, как пакет покинет поле
  for (const c of game.cats) { try { c.el.remove(); } catch (e) {} }
  game.cats = [];
}

// ---------- Мутаторы волн: каждая 5-я с 10-й — случайный модификатор с повышенной наградой ----------
const MUTATORS = [
  { id: 'escort2', icon: '🐾', name: 'Двойной эскорт', mult: 2, desc: 'Котов в волне вдвое больше' },
  { id: 'ninja', icon: '🥷', name: 'Ниндзя-шторм', mult: 2.5, desc: 'Все коты — ниндзя' },
  { id: 'fast', icon: '⚡', name: 'Спринтеры', mult: 2.5, desc: 'Коты бегут заметно быстрее' },
  { id: 'armored', icon: '🛡️', name: 'Бронированные', mult: 3, desc: 'ХП котов ×1,6' },
];
function pickMutator() { return MUTATORS[Math.floor(Math.random() * MUTATORS.length)]; }

function spawnPack() {
  const w = game.wave - 1;
  clearPack();
  const n = packSize();
  const primary = pickCatType();
  game.catType = primary;
  const types = [primary];
  for (let i = 1; i < n; i++) types.push(primary === 'boss' ? 'normal' : pickEscortType());
  // Мутатор волны: каждая 5-я с 10-й — случайный модификатор с повышенной наградой
  game.mutator = (game.wave >= 10 && game.wave % 5 === 0) ? pickMutator() : null;
  const m = game.mutator;
  if (m && m.id === 'ninja') {
    for (let i = primary === 'boss' ? 1 : 0; i < types.length; i++) types[i] = 'ninja';
  }
  if (m && m.id === 'escort2') {
    const extra = Math.max(1, n - 1);
    for (let i = 0; i < extra; i++) types.push(primary === 'boss' ? 'normal' : pickEscortType());
  }
  const pool = SPAWNS.slice();
  const points = [];
  for (let i = 0; i < types.length; i++) points.push(pool.length ? pool.splice(Math.floor(Math.random() * pool.length), 1)[0] : SPAWNS[i % SPAWNS.length]);
  if (game.guestPending && game.wave >= 2 && primary !== 'boss') {
    game.guestPending = false;
    game.guestSeenRun = true;
    types.unshift('guest');
    const gp = pool.length ? pool.splice(Math.floor(Math.random() * pool.length), 1)[0] : (points[0] || SPAWNS[0]);
    points.unshift(gp);
  }
  if (types.length >= 3) state.stat.wave3++; // Мяудали: волна с тремя котами
  for (let i = 0; i < types.length; i++) {
    game.cats.push(makeCat(types[i], CAT_TYPES[types[i]], w, i === 0 ? 1 : 0.75, points[i]));
  }
  game.catState = 'walking';
  game.catagonTimer = catagonInterval();
  hideSpeech();
  if (primary === 'boss') {
    showBanner('Босс идёт! 🐯' + (n > 1 ? ' И с ним охрана!' : '') + (m ? '\n🧪 ' + m.icon + ' ' + m.name + ' — награда ×' + m.mult : ''));
    SFX.boss(); MEOW.play('boss');
    BOSS_VOICE.say('p1', 'Кожаный, отдай пиццу!', true);
    game.speechT = 4.5 + Math.random() * 2;
  } else if (types[0] === 'guest') {
    showBanner('👑 Гость дня пришёл! Добей его — сундук и десерт.' + (m ? '\n🧪 ' + m.icon + ' ' + m.name + ' — награда ×' + m.mult : ''));
    MEOW.play('boss');
  } else if (primary === 'normal' && Math.random() < 0.6) {
    MEOW.play('soft');
  } else if (m) {
    showBanner('🧪 ' + m.icon + ' ' + m.name + ' — награда ×' + m.mult + '!');
  }
  updateUI();
}

function updateCatHP(c) {
  if (!c || !c.hpFill) return;
  const pct = Math.max(0, (c.hp / c.maxHP) * 100);
  c.hpFill.style.width = pct + '%';
  c.hpFill.className = 'hp-fill' + (pct > 50 ? '' : (pct > 20 ? ' warn' : ' crit'));
}
function aliveCats() {
  const arr = [];
  for (const c of game.cats) if (c.hp > 0) arr.push(c);
  return arr;
}
function firstAlive() { return aliveCats()[0] || null; }

// ---------- Цифры урона ----------
function spawnFloat(text, cls, catEl) {
  const s = h('span', 'float-dmg' + (cls ? ' ' + cls : ''), el.field);
  s.textContent = text;
  s.style.left = catEl ? catEl.style.left : '50%';
  s.style.top = catEl ? catEl.style.top : '60%';
  setTimeout(() => s.remove(), 1000);
}

// ---------- Крошки ----------
function spawnCrumbs(n, x, y, catEl) {
  const count = n || 6;
  for (let i = 0; i < count; i++) {
    const c = h('span', 'crumb c' + (1 + (i % 3)), el.field);
    c.style.left = x || (catEl ? catEl.style.left : '50%');
    c.style.top = y || (catEl ? catEl.style.top : '60%');
    const a = Math.random() * Math.PI * 2, r = 18 + Math.random() * 34;
    c.style.setProperty('--dx', (Math.cos(a) * r).toFixed(1) + 'px');
    c.style.setProperty('--dy', (Math.sin(a) * r * 0.6 - 14).toFixed(1) + 'px');
    const sz = (4 + Math.random() * 4).toFixed(1) + 'px';
    c.style.width = sz; c.style.height = sz;
    setTimeout(() => c.remove(), 750);
  }
}
function pizzaCrumbs() {
  const r = el.pizza.getBoundingClientRect(), fr = el.field.getBoundingClientRect();
  if (!fr.width || !fr.height) return;
  spawnCrumbs(8, ((r.left + r.width / 2 - fr.left) / fr.width * 100).toFixed(1) + '%',
                  ((r.top + r.height / 2 - fr.top) / fr.height * 100).toFixed(1) + '%');
}

// ---------- Золотая пицца ----------
// Раз в 40–80 секунд активного боя по полю пробегает золотая пицца: успел тапнуть — получил монеты.
// После клика выбор: забрать сразу или посмотреть рекламу и забрать ×2.
function scheduleGold() {
  game.goldTimer = CONFIG.goldMin + Math.random() * (CONFIG.goldMax - CONFIG.goldMin);
}
function spawnGold() {
  game.goldEl = h('div', null, el.field);
  game.goldEl.id = 'gold-pizza';
  game.goldEl.textContent = '🍕';
  game.goldDir = Math.random() < 0.5 ? 1 : -1;
  game.goldX = game.goldDir === 1 ? -10 : 110;
  game.goldY = 12 + Math.random() * 45;
  game.goldT = 0;
  adToast('✨ Золотая пицца!');
  bind(game.goldEl, 'pointerdown', function (e) {
    if (e && e.preventDefault) e.preventDefault();
    goldenCaught();
  });
}
function moveGold(dt) {
  if (!game.goldEl) return;
  game.goldT += dt;
  const p = game.goldT / CONFIG.goldSpeed;
  const x = game.goldX + (game.goldDir === 1 ? 1 : -1) * p * 120;
  game.goldEl.style.left = x.toFixed(2) + '%';
  game.goldEl.style.top = game.goldY + '%';
  game.goldEl.style.transform = 'translate(-50%,-50%) rotate(' + Math.round(game.goldT * 140) + 'deg)';
  if (p >= 1) { try { game.goldEl.remove(); } catch (e) {} game.goldEl = null; }
}
function goldenCaught() {
  if (!game.goldEl) return;
  try { game.goldEl.remove(); } catch (e) {}
  game.goldEl = null;
  state.stat.goldCaught++; // Мяудали: ловец золотых пицц
  game.goldReward = Math.round((CONFIG.rewardBase + game.wave * CONFIG.rewardPerWave) * CONFIG.goldMult * rewardBoost(game.wave));
  el.goldText.textContent = 'Ты поймал золотую пиццу — она блестит и пахнет двойным сыром! Внутри ' + game.goldReward + ' 💰!';
  el.btnGoldTake.textContent = 'Забрать ' + game.goldReward + ' 💰';
  el.btnGoldX2.textContent = '📺 Забрать ×2 (' + (game.goldReward * 2) + ' 💰)';
  game.paused = true; // поле замирает, пока выбираешь
  el.goldOverlay.classList.remove('hidden');
}
function closeGold() {
  el.goldOverlay.classList.add('hidden');
  if (game.running) { game.paused = false; game.lastFrame = performance.now(); }
}

// ---------- Удар ----------
function hitAnim(c) {
  if (!c || !c.el) return;
  c.el.classList.remove('hit');
  void c.el.offsetWidth;
  c.el.classList.add('hit');
}

function autoHit() {
  const alive = aliveCats();
  if (!alive.length) return;
  const target = alive.reduce((best, c) => (!best || c.progress > best.progress ? c : best), null);
  const isCrit = Math.random() < critChance();
  const dmg = tapDamage() * 0.5 * (isCrit ? critMultNow() : 1);
  target.hp -= dmg;
  hitAnim(target);
  spawnFloat('-' + Math.round(dmg) + ' 🧹', isCrit ? 'crit' : '', target.el);
  spawnCrumbs(4, null, null, target.el);
  SFX.drone();
  updateCatHP(target);
  if (target.hp <= 0) onCatDown(target);
  updateUI();
}

function onTap(c, e) {
  if (e && e.preventDefault) e.preventDefault();
  if (!game.running || game.paused || game.catState !== 'walking') return;
  if (!c || !c.el || c.hp <= 0) return;
  const strike = function (second) {
    if (c.hp <= 0) return;
    c.hitCount++;
    if (c.type === 'ninja' && c.hitCount % 4 === 0) {
      spawnFloat('💨 мимо!', 'miss', c.el);
      SFX.miss();
      if (Math.random() < 0.4) showSpeech(MISS_PHRASES[Math.floor(Math.random() * MISS_PHRASES.length)], 1600, c.el);
      c.el.classList.remove('dodge');
      void c.el.offsetWidth;
      c.el.classList.add('dodge');
      return;
    }
    const isCrit = Math.random() < critChance();
    const dmg = tapDamage() * (isCrit ? critMultNow() : 1);
    c.hp -= dmg;
    if (c.type === 'guest') state.dailyBossHp = Math.max(1, Math.round(c.hp)); // урон по Гостю не теряется никогда
    const now = performance.now();
    if (!second && c.type !== 'guest' && now - game.lastKnock >= CONFIG.knockCooldown) {
      game.lastKnock = now;
      c.progress = Math.max(0, c.progress - knockNow());
    }
    hitAnim(c);
    spawnFloat('-' + Math.round(dmg) + (second ? ' 👊×2' : ''), isCrit ? 'crit' : '', c.el);
    spawnCrumbs(isCrit ? 9 : 6, null, null, c.el);
    SFX.tap(isCrit);
    if (Math.random() < 0.25) showSpeech(HIT_PHRASES[Math.floor(Math.random() * HIT_PHRASES.length)], 1400, c.el);
    updateCatHP(c);
    if (c.hp <= 0) onCatDown(c);
  };
  strike(false);
  if (state.tapBranch === 'quick' && c.hp > 0 && Math.random() < 0.4) strike(true);
  updateUI();
}

// ---------- Волны ----------
function onCatDown(c) {
  c.hp = 0;
  c.dyingT = 0.6; // секунды на растворение
  if (aliveCats().length === 0) waveCleared();
}

function waveCleared() {
  let reward = 0;
  for (const c of game.cats) {
    const def = CAT_TYPES[c.type];
    reward += Math.round((CONFIG.rewardBase + game.wave * CONFIG.rewardPerWave) * def.reward * salmonMult() * c.rewardMult * rewardBoost(game.wave));
  }
  if (game.mutator) reward = Math.round(reward * game.mutator.mult);
  if (game.crustT > 0) reward *= 2;
  if (game.mutator) state.stat.mutWaves = (state.stat.mutWaves || 0) + 1;
  const doubled = game.x2Next;
  if (doubled) { reward *= 2; game.x2Next = false; }
  addCoins(reward);
  state.bestWave = Math.max(state.bestWave, game.wave);
  let firstMeet = false;
  const seen = {};
  for (const c of game.cats) {
    if (seen[c.type]) continue;
    seen[c.type] = 1;
    const rec = state.codex[c.type];
    if (!rec.met) { firstMeet = true; rec.met = 1; }
    rec.defeated++;
  }
  if (game.catType === 'boss') BOSS_VOICE.say('win', BOSS_WIN_PHRASE, true);
  let topTxt = '', guestTxt = '';
  // Начинка: каждые 10 волн рекорда — новый топпинг на пиццу
  const wantBase = Math.min(TOPPINGS_BASE.length, Math.floor(state.bestWave / 10));
  if (wantBase > state.toppings.base.length) {
    while (state.toppings.base.length < wantBase) state.toppings.base.push(TOPPINGS_BASE[state.toppings.base.length]);
    topTxt = state.toppings.base[state.toppings.base.length - 1];
    renderToppings();
  }
  // Гость дня побеждён: сундук монет + уникальный десертный топпинг
  if (seen.guest && !state.dailyDone) {
    state.dailyDone = 1;
    state.stat.dailyBoss = (state.stat.dailyBoss || 0) + 1;
    const firstTry = (state.dailyBossTries || 0) === 0; // добил в том же забеге, где пришёл
    const chest = Math.round((10 + 5 * Math.max(1, state.bestWave)) * CONFIG.guestReward * rewardBoost(Math.max(1, state.bestWave)) * (firstTry ? 1.5 : 1));
    addCoins(chest);
    const desert = TOPPINGS_UNIQUE.filter(t => state.toppings.uniq.indexOf(t) < 0)[0];
    if (desert) state.toppings.uniq.push(desert);
    guestTxt = '\n🎁 Сундук гостя' + (firstTry ? ' — с первого захода! ×1,5' : '') + ': +' + chest + ' 💰' + (desert ? ' · Десерт: ' + desert : '');
    renderToppings();
  }
  saveState();
  const newAch = checkAchievements();
  if (game.wave % CONFIG.regenWaves === 0 && game.slices < CONFIG.maxSlices) game.slices++;
  let txt = '+' + reward + ' 💰  Волна ' + game.wave + ' отбита!';
  if (doubled) txt = '📺 ×2! ' + txt;
  if (firstMeet) txt += '\n🐱 Мяудали пополнены!';
  if (game.mutator) txt += '\n🧪 Мутатор «' + game.mutator.name + '»: награда ×' + game.mutator.mult;
  if (game.crustT > 0) txt += '\n🍕 Огрызок: награда ×2!';
  if (topTxt) txt += '\n🍕 Новая начинка: ' + topTxt + '!';
  if (guestTxt) txt += guestTxt;
  txt += achLines(newAch);
  showBanner(txt);
  SFX.coins();
  game.catState = 'dying';
  game.respawnTimer = 1.2;
  updateMenuButtons();
  updateUI();
}

function catBites(c) {
  // Кошачья мята: кот отвлекается на мяту и уходит без укуса
  if (state.upgrades.mint > 0 && Math.random() < 0.3 * state.upgrades.mint) {
    if (c) showSpeech('М-м-м, мятка!', 1500, c.el);
    MEOW.play('soft');
    game.catState = 'retreating';
    game.retreatTimer = 1.5;
    return;
  }
  // Поднос: первый укус забега не в счёт
  if (state.upgrades.tray > 0 && !game.trayUsed) {
    game.trayUsed = 1;
    showBanner('🍽️ Поднос: укус не в счёт — кусок вернулся!');
    MEOW.play('soft');
    game.catState = 'retreating';
    game.retreatTimer = 1.5;
    return;
  }
  game.slices--;
  if (c && c.type === 'guest') { try { state.dailyBossHp = Math.max(1, Math.round(c.hp)); saveState(); } catch (eG) {} }
  MEOW.play('bite');
  showSpeech('Ням-ням!', 1500, c ? c.el : null);
  el.field.classList.remove('bite-shake');
  void el.field.offsetWidth;
  el.field.classList.add('bite-shake');
  pizzaCrumbs();
  el.pizza.classList.remove('shake');
  void el.pizza.offsetWidth;
  el.pizza.classList.add('shake');
  if (game.slices <= 0) {
    if (state.upgrades.crust > 0 && !game.crustUsed) {
      game.crustUsed = 1;
      game.slices = 1;
      game.crustT = CONFIG.crustTime;
      showBanner('🍕 Огрызок спасён! Награда ×2, пока он живёт!');
      game.catState = 'retreating';
      game.retreatTimer = 1.5;
      return;
    }
    startFinale();
    return;
  }
  game.catState = 'retreating';
  game.retreatTimer = 1.5;
  MEOW.play('sad');
}

function startFinale() {
  // Последний кусок съеден: slow-mo, затем экран результата; кнопки активны через finaleLock секунд от съедения
  game.catState = 'finale';
  game.finaleT = 0;
  game.finaleLockUntil = performance.now() + CONFIG.finaleLock * 1000;
}
function resultLocked() { return performance.now() < game.finaleLockUntil; }

function endRun() {
  game.running = false;
  // поражение больше НЕ сбрасывает таймер золотой пиццы — он живёт между забегами
  for (const c of game.cats) { try { c.el.style.opacity = '0'; } catch (e) {} }
  if (game.guestSeenRun && !state.dailyDone) state.dailyBossTries = (state.dailyBossTries || 0) + 1; // был Гость и не добит — попытка
  game.guestSeenRun = false;
  const reached = game.wave;
  const isNew = reached > state.bestWave;
  if (isNew) {
    state.bestWave = reached;
    saveState();
    console.log('[pizza-cat] Новый рекорд: ' + reached + ' волн');
  }
  SFX.over();
  saveState(); // фиксируем остаток HP Гостя дня перед экраном результата
  checkAchievements(); // тихо: баннер на экране результата не виден, галочки появятся в Мяудалие
  el.resultText.textContent = 'Коты добрались до пиццы и слопали её! Шеф проиграл эту партию 😿' +
    '\nДошёл до волны ' + reached + '. Рекорд: ' + state.bestWave + '.' +
    '\nКоты довольны. Шеф вернётся за реваншем.';
  el.resultNew.classList.toggle('hidden', !isNew);
  const canRevive = !game.reviveUsed && state.bestWave >= 2;
  el.btnRevive.classList.toggle('hidden', !canRevive);
  if (canRevive) el.btnRevive.textContent = '📺 Восьмая жизнь: вернуться с волны ' + Math.max(2, Math.floor(state.bestWave * 0.8)) + ' (80% рекорда)';
  else el.resultText.textContent += '\nВернуться в забег больше нельзя — продолжение только из меню.';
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
  game.guestSeenRun = false;
  game.oilUsed = 0; game.oilTimer = 0;
  game.trayUsed = 0; game.crustUsed = 0; game.crustT = 0;
  game.mutator = null;
  game.running = true;
  game.paused = false;
  game.x2Next = false;
  game.reviveUsed = false;
  game.finaleLockUntil = 0;
  dailyCheck();
  game.guestPending = !state.dailyDone && state.dailyBossHp > 0;
  if (game.goldEl) { try { game.goldEl.remove(); } catch (e) {} game.goldEl = null; }
  game.goldReward = 0;
  // Золотая пицца: таймер тикает весь активный бой и переживает поражения (лавка/меню — пауза)
  if (state.goldRest > 0) { game.goldTimer = state.goldRest; state.goldRest = 0; }
  else if (game.goldTimer <= 0) scheduleGold();
  game.lastFrame = performance.now();
  showScreen('game');
  SFX.waveStart();
  spawnPack();
  if (!state.tutorial) {
    state.tutorial = 1;
    saveState();
    showBanner('Кот лезет к пицце! Тапай по нему… 🐾');
  } else if (game.wave > 1 && game.wave % CONFIG.bossEvery !== 0) showBanner('💨 Быстрый старт: волна ' + game.wave);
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
  setShopTab(shopTab);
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
// ---------- Табы лавки: «Коты» и «Пицца» — не нужно скроллить длинный список ----------
const SHOP_CATS = { tap: 'cats', valerian: 'cats', catagon: 'cats', salmon: 'cats', crit: 'cats', vacuum: 'cats', meow: 'cats', oil: 'pizza', tray: 'pizza', mint: 'pizza', crust: 'pizza' };
let shopTab = 'cats';
function setShopTab(t) {
  shopTab = t;
  if (el.tabCats) el.tabCats.classList.toggle('on', t === 'cats');
  if (el.tabPizza) el.tabPizza.classList.toggle('on', t === 'pizza');
  refreshShop();
}
function refreshShop() {
  el.shopCoins.innerHTML = '<span class="coin-ico">💰</span> ' + fmtShort(state.coins);
  for (const id in UPGRADES) {
    const u = UPGRADES[id], lvl = state.upgrades[id];
    if (!el.shopItems[id]) {
      const item = h('div', 'shop-item', el.shopList);
      const head = h('div', 'item-head', item);
      const nm = h('div', 'name', head);
      const badge = h('span', 'lvl-badge', head);
      const ds = h('div', 'desc', item);
      const row = (id === 'meow') ? h('div', 'btn-row', item) : null;
      const b = h('button', 'buy-btn', row || item);
      bind(b, 'click', () => buy(id));
      el.shopItems[id] = { item: item, btn: b, name: nm, desc: ds, badge: badge };
      if (id === 'meow') {
        const r = h('button', 'reset-btn', row);
        r.textContent = '🔄 Сброс';
        bind(r, 'click', openMeowReset);
        el.meowReset = r;
      }
    }
    if (id === 'meow' && el.meowReset) el.meowReset.disabled = state.upgrades.meow < 1;
    const it = el.shopItems[id];
    it.item.classList.toggle('hidden', (SHOP_CATS[id] || 'cats') !== shopTab);
    const maxed = lvl >= u.max;
    it.name.textContent = u.name;
    it.badge.textContent = maxed ? 'МАКС' : (!isFinite(u.max) ? 'Ур. ' + lvl : 'Ур. ' + lvl + ' / ' + u.max);
    it.badge.classList.toggle('max', maxed);
    it.desc.textContent = u.effect(lvl);
    if (maxed) {
      it.btn.textContent = 'Максимум';
      it.btn.disabled = true;
      it.btn.classList.add('max');
    } else {
      const c = costOf(u, lvl);
      it.btn.textContent = 'Купить — ' + fmtShort(c) + ' 💰';
      it.btn.disabled = state.coins < c;
      it.btn.classList.remove('max');
    }
  }
  // Вилка: выбор стиля боя на 10-м уровне Пушистобоя
  if (el.branchCard && shopTab !== 'cats') {
    el.branchCard.classList.add('hidden');
  } else if (el.branchCard) {
    if (state.upgrades.tap >= 10 && !state.tapBranch) {
      el.branchCard.classList.remove('hidden');
      el.branchCard.innerHTML = '';
      const bn = h('div', 'name', el.branchCard); bn.textContent = '⚔️ Выбери стиль боя (сменить можно будет за монеты)';
      const bd = h('div', 'desc', el.branchCard);
      bd.innerHTML = 'Пушистобой дорос до 10 уровня — время выбрать судьбу лапы:<br>💨 <b>Быстрые лапы</b> — 40% шанс второго удара тем же уроном (второй удар критует как обычно).<br>💥 <b>Тяжёлая лапа</b> — крит до 32% и ×3 вместо ×2.<br>Стили взаимодополняющие: Быстрые сильнее до середины прокачки крита, Тяжёлая — после.';
      const wrap = h('div', 'branch-wrap', el.branchCard);
      const bq = h('button', 'buy-btn', wrap); bq.textContent = '💨 Быстрые лапы';
      const bh = h('button', 'buy-btn', wrap); bh.textContent = '💥 Тяжёлая лапа';
      bind(bq, 'click', () => chooseBranch('quick'));
      bind(bh, 'click', () => chooseBranch('heavy'));
    } else if (state.tapBranch) {
      el.branchCard.classList.remove('hidden');
      el.branchCard.innerHTML = '';
      const bn2 = h('div', 'name', el.branchCard);
      bn2.textContent = '⚔️ Стиль боя: ' + (state.tapBranch === 'quick' ? '💨 Быстрые лапы' : '💥 Тяжёлая лапа');
      const bd2 = h('div', 'desc', el.branchCard);
      bd2.textContent = state.tapBranch === 'quick' ? 'Каждый второй-третий тап бьёт дважды (40%). Второй удар может критовать.' : 'Криты жирнее: шанс до 32%, урон ×3.';
      const other = state.tapBranch === 'quick' ? 'heavy' : 'quick';
      const sc = branchSwitchCost();
      const wrap2 = h('div', 'branch-wrap', el.branchCard);
      const bs = h('button', 'buy-btn', wrap2);
      bs.textContent = 'Сменить на ' + (other === 'quick' ? '💨 Быстрые лапы' : '💥 Тяжёлая лапа') + ' — ' + fmtShort(sc) + ' 💰';
      bs.disabled = state.coins < sc;
      bind(bs, 'click', () => switchBranch(other));
    } else {
      el.branchCard.classList.add('hidden');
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
  SFX.buy();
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

// ---------- Сброс Мяу-зова (подтверждение) ----------
function buildMeowResetOverlay() {
  if (el.meowResetOverlay) return;
  const ov = h('div', 'hidden', document.body); ov.id = 'meow-reset-overlay'; el.meowResetOverlay = ov;
  const panel = h('div', null, ov); panel.id = 'ads-panel';
  h('h2', null, panel).textContent = '🐾 Сброс Мяу-зова';
  const note = h('div', 'ads-note', panel);
  note.textContent = 'Вы уверены, что сбросите этот навык до нулевого уровня? Потраченные монеты не вернутся, и снова будет один кот в волне.';
  const by = h('button', 'buy-btn confirm-yes', panel); by.textContent = 'Да, сбросить';
  const bn = h('button', 'big-btn', panel); bn.textContent = 'Отмена';
  bind(by, 'click', doMeowReset);
  bind(bn, 'click', closeMeowReset);
  bind(ov, 'click', e => { if (e.target === ov) closeMeowReset(); });
}
function openMeowReset() {
  if (state.upgrades.meow < 1) return;
  buildMeowResetOverlay();
  el.meowResetOverlay.classList.remove('hidden');
}
function closeMeowReset() { if (el.meowResetOverlay) el.meowResetOverlay.classList.add('hidden'); }
function doMeowReset() {
  state.upgrades.meow = 0; // без возврата монет
  saveState();
  SFX.buy();
  closeMeowReset();
  if (el.shopNote) {
    el.shopNote.textContent = '🐾 Мяу-зов сброшен: снова один кот в волне.';
    el.shopNote.classList.remove('hidden');
    if (shopNoteTimer) clearTimeout(shopNoteTimer);
    shopNoteTimer = setTimeout(() => el.shopNote.classList.add('hidden'), 4000);
  }
  refreshShop();
  updateUI();
}

function chooseBranch(br) {
  if (state.tapBranch || state.upgrades.tap < 10) return;
  state.tapBranch = br;
  SFX.buy();
  saveState();
  refreshShop();
}
function branchSwitchCost() {
  return Math.round(costOf(UPGRADES.tap, state.upgrades.tap) * (CONFIG.branchSwitchMult || 2));
}
function switchBranch(br) {
  if (!state.tapBranch || state.upgrades.tap < 10 || br === state.tapBranch) return;
  const c = branchSwitchCost();
  if (state.coins < c) return;
  state.coins -= c;
  state.tapBranch = br;
  state.stat.branchSwitches++; // Мяудали: смена амплуа
  checkAchievements();
  SFX.buy();
  saveState();
  refreshShop();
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
      const nm = h('div', 'name', item);
      if (SPRITES[id] || SPRITES.walk1) {
        const ic = h('img', 'codex-sprite', nm);
        ic.src = SPRITES[id] || (id === 'guest' ? SPRITES.boss : null) || SPRITES.walk1;
        ic.alt = def.name;
        nm.appendChild(document.createTextNode(' ' + def.name));
      } else nm.textContent = def.emoji + ' ' + def.name;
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
    game.goldTimer = 0;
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

  // Ветка пиццы: Масло возвращает куски во время боя
  if (state.upgrades.oil > 0 && game.slices < CONFIG.maxSlices && game.oilUsed < state.upgrades.oil) {
    game.oilTimer = (game.oilTimer || CONFIG.oilIntervals[state.upgrades.oil - 1]) - dt;
    if (game.oilTimer <= 0) {
      game.oilTimer = CONFIG.oilIntervals[state.upgrades.oil - 1];
      game.oilUsed++;
      game.slices++;
      showBanner('🧈 Масло: пицца подмазана — +1 кусок!');
      MEOW.play('soft');
      updateUI();
    }
  }
  // Огрызок: пока таймер живёт, награда ×2
  if (game.crustT > 0) {
    game.crustT -= dt;
    if (game.crustT <= 0) showBanner('🍕 Огрызок кончился — награда обычная.');
  }
  game.goldTimer -= dt;
  if (game.goldTimer <= 0 && !game.goldEl) { spawnGold(); scheduleGold(); }

  if (game.catState === 'walking') {
    moveGold(dt);
    for (const c of game.cats) {
      if (c.hp <= 0) {
        if (c.dyingT > 0) {
          c.dyingT -= dt;
          if (c.el) c.el.style.opacity = String(Math.max(0, c.dyingT / 0.6));
          if (c.dyingT <= 0) { try { c.el.remove(); } catch (e) {} c.el = null; }
        }
        continue;
      }
      c.frameT = (c.frameT || 0) + dt;
      if (c.frameT > 0.3) {
        c.frameT = 0;
        c.walkFrame = !c.walkFrame;
        if (c.spriteMode && SPRITES.walk1 && c.el) c.img.src = c.walkFrame ? SPRITES.walk2 : SPRITES.walk1;
      }
      c.progress += dt / c.walkTime;
      if (c.progress >= 1) { c.progress = 1; placeCat(c); catBites(c); break; }
      else placeCat(c);
    }
    if (game.catState === 'walking') {
      if (game.speechT === undefined) game.speechT = 2.2;
      game.speechT -= dt;
      if (game.speechT <= 0) { showRandomPhrase(); game.speechT = 5 + Math.random() * 4; }
      if (catagonInterval() > 0) {
        game.catagonTimer -= dt;
        if (game.catagonTimer <= 0) { game.catagonTimer = catagonInterval(); autoHit(); }
      }
    }
  } else if (game.catState === 'retreating') {
    game.retreatTimer -= dt;
    const p = Math.max(0, game.retreatTimer / 1.5);
    for (const c of game.cats) { c.progress = p; placeCat(c); }
    if (game.retreatTimer <= 0) { game.wave++; spawnPack(); }
  } else if (game.catState === 'finale') {
    const sd = dt / 4; // slow-mo: всё живое движется в 4 раза медленнее
    game.finaleT += dt;
    moveGold(sd);
    for (const c of game.cats) {
      if (c.hp <= 0) continue;
      c.progress = Math.min(1, c.progress + sd / c.walkTime);
      placeCat(c);
    }
    if (game.finaleT >= CONFIG.finaleSlow) endRun();
  } else if (game.catState === 'dying') {
    game.respawnTimer -= dt;
    for (const c of game.cats) { if (c.el) c.el.style.opacity = String(Math.max(0, game.respawnTimer / 1.2)); }
    if (game.respawnTimer <= 0) { game.wave++; spawnPack(); }
  }
  updateUI();
}

// ---------- Реклама AdsGram ----------
let adsController = null;
let adsLoading = false;
let adBusy = false;
let adsLoadWaiters = [];
let adFailStreak = 0; // подряд неудачных показов рекламы — для «пощады» Восьмой жизни
let adCooldownUntil = 0; // после неудачи даём сети передышку, чтобы не долбить «ролик недоступен»
let adsScriptAdded = false; // тег SDK вставляем осознанно, не дублируем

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
    adsScriptAdded = true;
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

function adToast(msg) {
  let t = document.getElementById('ad-toast');
  if (!t) { t = document.createElement('div'); t.id = 'ad-toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(adToast._tm);
  adToast._tm = setTimeout(() => t.classList.remove('show'), 1800);
}
function adLockUI(btn) {
  document.querySelectorAll('.reward-btn').forEach(b => {
    if (b === btn) {
      if (!b.dataset.adLabel) b.dataset.adLabel = b.innerHTML;
      b.classList.add('ad-loading');
      b.innerHTML = '⏳ Загружаю ролик…';
    } else {
      b.classList.add('ad-lock');
    }
  });
}
function adUnlockUI() {
  document.querySelectorAll('.reward-btn').forEach(b => {
    b.classList.remove('ad-loading', 'ad-lock');
    if (b.dataset.adLabel) { b.innerHTML = b.dataset.adLabel; delete b.dataset.adLabel; }
  });
}
function watchAd(btn, onReward, onFail) {
  if (Date.now() < adCooldownUntil) {
    adToast('Реклама отдыхает — попробуй через ' + Math.ceil((adCooldownUntil - Date.now()) / 1000) + ' с 🙂');
    return;
  }
  if (adBusy) { adToast('Уже загружаю 🙂'); return; }
  adBusy = true;
  adLockUI(btn);
  if (el.adsNote) el.adsNote.textContent = 'Запускаю рекламу…';
  ensureAds().then(ctrl => {
    let settled = false;
    const finish = (rewarded, err) => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      adBusy = false;
      adUnlockUI();
      if (rewarded) {
        adsController = ctrl; // рабочий контроллер оставляем на следующие показы
        adFailStreak = 0;
        adCooldownUntil = 0;
        onReward();
      } else {
        adFailStreak++;
        if (adFailStreak >= 3) { adsController = null; adsScriptAdded = false; } // только после 3 неудач подряд пересоздаём
        adCooldownUntil = Date.now() + 8000; // передышка: повторный тап сейчас всё равно не даст ролик
        if (onFail) onFail(err);
        const msg = 'Ролик не показался (' + describeAdError(err) + '). Игра тут ни при чём — рекламный сервер не отдал ролик. Попробуй ещё раз через минуту.';
        if (el.adsNote) el.adsNote.textContent = msg;
        tellUser(msg);
      }
    };
    const watchdog = setTimeout(() => finish(false, 'нет ответа за 25 сек — вероятно, нет доступной рекламы'), 25000);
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
    adBusy = false;
    adUnlockUI();
    console.warn('[pizza-cat] Реклама недоступна:', err);
    adFailStreak++;
    if (adFailStreak >= 3) { adsController = null; adsScriptAdded = false; }
    adCooldownUntil = Date.now() + 8000;
    if (onFail) onFail(err);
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
bind(el.btnMenu, 'click', () => { if (resultLocked()) return; showScreen('menu'); updateMenuButtons(); });
bind(el.btnShop, 'click', openShop);
bind(el.btnMeow, 'click', toggleMeowOn);
bind(el.btnShare, 'click', openShare);
bind(el.btnAd, 'click', openAds);
bind(el.btnPause, 'click', openPause);
bind(el.btnResume, 'click', resumeGame);
bind(el.btnPauseMenu, 'click', toMenuFromPause);
bind(el.btnCloseAds, 'click', closeAds);
bind(el.btnOfflineTake, 'click', () => {
  const n = pendingOffline;
  pendingOffline = 0;
  hideOffline();
  state.stat.offlineTaken++; // Мяудали: ночная смена
  if (n > 0) { addCoins(n); saveState(); const na = checkAchievements(); showBanner('🌀 +' + n + ' 💰 от мыши-бухгалтера' + achLines(na)); }
  updateMenuButtons(); updateUI();
});
bind(el.btnOfflineX3, 'click', () => watchAd(el.btnOfflineX3, () => {
  const n = pendingOffline * 2;
  pendingOffline = 0;
  hideOffline();
  state.stat.offlineTaken++; // Мяудали: ночная смена
  if (n > 0) { addCoins(n); saveState(); const na = checkAchievements(); showBanner('📺 ×2 от мыши-бухгалтера! +' + n + ' 💰' + achLines(na)); }
  updateMenuButtons(); updateUI();
}));
bind(el.btnGoldTake, 'click', () => {
  const r = game.goldReward;
  game.goldReward = 0;
  closeGold();
  if (r > 0) { addCoins(r); saveState(); const na = checkAchievements(); showBanner('🍕 +' + r + ' 💰 от золотой пиццы!' + achLines(na)); }
  updateUI();
});
bind(el.btnGoldX2, 'click', () => watchAd(el.btnGoldX2, () => {
  const r = game.goldReward * 2;
  game.goldReward = 0;
  closeGold();
  if (r > 0) { addCoins(r); saveState(); const na = checkAchievements(); showBanner('📺🍕 +' + r + ' 💰 — двойная золотая пицца!' + achLines(na)); }
  updateUI();
}));
bind(el.adsOverlay, 'click', e => { if (e.target === el.adsOverlay) closeAds(); });
bind(el.btnAdX2, 'click', () => watchAd(el.btnAdX2, () => {
  game.x2Next = true;
  state.stat.x2++;
  saveState();
  const newAch = checkAchievements();
  closeAds();
  showBanner('📺 ×2 активно: следующая отбита волна даст двойные монеты!' + achLines(newAch));
}));
bind(el.btnAdBoost, 'click', () => watchAd(el.btnAdBoost, () => {
  state.boostUntil = Date.now() + 60 * 60 * 1000;
  saveState();
  closeAds();
  showBanner('⚡ Час бухгалтера ×2 включён!');
}));
function doRevive(free) {
  const wave = Math.max(2, Math.floor(state.bestWave * 0.8));
  game.reviveUsed = true;
  state.stat.revives++;
  saveState();
  const newAch = checkAchievements();
  startRun(wave);
  showBanner((free
    ? '❤️ Пощада: реклама не отвечает — Восьмая жизнь бесплатно! Старт с волны '
    : '❤️ Восьмая жизнь! Старт с волны ') + wave + achLines(newAch));
}
bind(el.btnShareResult, 'click', () => { if (resultLocked()) return; openShare(); });
bind(el.btnRevive, 'click', () => { if (resultLocked()) return; watchAd(el.btnRevive, () => doRevive(false), () => {
  if (adFailStreak >= 2) {
    adFailStreak = 0;
    doRevive(true);
  }
}); });

// ---------- Поделиться результатом ----------
const GAME_URL = 'https://t.me/Savepizzabot/savepizza';
function shareTexts() {
  const lostWave = game.wave || state.bestWave || 1;
  return [
    'Я защищал пиццу до волны ' + lostWave + ', но хвостатые шерстяные звери меня победили и забрали пиццу. Обзывали кожаным 🍕😅 Помоги отомстить: ' + GAME_URL,
    'Я — кот 🐾 У твоего кожаного друга я украл всю пиццу. Сможешь ли ты её защитить? ' + GAME_URL,
    'Мой рекорд в Котопицце — ' + state.bestWave + ' волн! Коты в шоке, пицца цела. Побьёшь? ' + GAME_URL
  ];
}
function tgShare(text) {
  const url = 'https://t.me/share/url?url=' + encodeURIComponent(GAME_URL) + '&text=' + encodeURIComponent(text);
  const wa = window.Telegram && window.Telegram.WebApp;
  if (wa && typeof wa.openTelegramLink === 'function') wa.openTelegramLink(url);
  else window.open(url, '_blank');
}
function nativeShare(text) {
  return navigator.share({ title: 'Котопицца 🍕', text: text }).catch(() => {});
}
function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus(); ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { showBanner('Не удалось скопировать 😿'); }
  document.body.removeChild(ta);
}
function copyShare(text) {
  const done = () => showBanner('📋 Скопировано! Отправь друзьям 🍕');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else fallbackCopy(text, done);
}
function buildShareOverlay() {
  const ov = h('div', 'hidden', document.body); ov.id = 'share-overlay'; el.shareOverlay = ov;
  const panel = h('div', null, ov); panel.id = 'shop-panel';
  const h2 = h('h2', null, panel); h2.textContent = 'Поделиться 📤';
  el.shareText = h('div', 'share-preview', panel);
  el.shareTg = h('button', 'soft-btn', panel); el.shareTg.textContent = '✈️ Переслать в Telegram'; el.shareTg.style.display = 'block'; el.shareTg.style.margin = '8px auto';
  el.shareNative = h('button', 'soft-btn', panel); el.shareNative.textContent = '📱 Меню телефона'; el.shareNative.style.display = 'block'; el.shareNative.style.margin = '8px auto';
  el.shareCopy = h('button', 'soft-btn', panel); el.shareCopy.textContent = '📋 Скопировать текст'; el.shareCopy.style.display = 'block'; el.shareCopy.style.margin = '8px auto';
  el.shareClose = h('button', 'link-btn', panel); el.shareClose.textContent = 'Закрыть';
  bind(el.shareClose, 'click', () => el.shareOverlay.classList.add('hidden'));
  bind(ov, 'click', e => { if (e.target === ov) el.shareOverlay.classList.add('hidden'); });
}
function openShare() {
  const texts = shareTexts();
  const pick = texts[Math.floor(Math.random() * texts.length)];
  if (!el.shareOverlay) buildShareOverlay();
  el.shareText.textContent = pick;
  el.shareTg.onclick = () => tgShare(pick);
  el.shareNative.onclick = () => nativeShare(pick);
  el.shareCopy.onclick = () => copyShare(pick);
  el.shareNative.classList.toggle('hidden', !navigator.share);
  el.shareOverlay.classList.remove('hidden');
}

bind(el.btnCloseShop, 'click', closeShop);
bind(el.shopOverlay, 'click', e => { if (e.target === el.shopOverlay) closeShop(); });
bind(el.btnCodex, 'click', openCodex);
bind(el.btnCloseCodex, 'click', closeCodex);
bind(el.codexOverlay, 'click', e => { if (e.target === el.codexOverlay) closeCodex(); });
bind(el.btnReset, 'click', onReset);
// Тапы вешаются на каждого кота в makeCat()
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
dailyCheck();
renderToppings();
updateMenuButtons();
updateUI();
const offCoins = offlineIncome();
if (offCoins > 0) { pendingOffline = offCoins; showOffline(offCoins); }
requestAnimationFrame(tick);
