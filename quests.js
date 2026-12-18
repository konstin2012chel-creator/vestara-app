/* VESTARA — квесты партии. Чистая логика без DOM: расписание, перезарядка, проверка условий.
   Игра передаёт сюда снимок состояния (ctx) и события хода, модуль возвращает прогресс и награды.
   Валюта: ❄ снежинки (простые, раз в сутки), 🧊 сосульки (средние, раз в 2 дня),
   🎄 ёлки (сложные, раз в неделю). Курс: 1 🧊 = 10 ❄, 1 🎄 = 100 ❄. */
(function (global) {
  'use strict';

  var DAY = 86400000;
  var SEASON_END = Date.UTC(2027, 2, 1); // 1 марта 2027, конец сезона
  var WEIGHTS = { simple: 60, medium: 30, hard: 10 };
  var COOLDOWN_DAYS = { simple: 1, medium: 2, hard: 7 };
  var REWARD = { simple: { cur: 'snow', amount: 5 }, medium: { cur: 'ice', amount: 1 }, hard: { cur: 'tree', amount: 1 } };
  var EMPIRE_TURN = 20;

  /* ---------- Пул: 20 квестов, по 8 / 6 / 6 ---------- */
  var POOL = [
    // простые
    { id: 's_trade', tier: 'simple', title: 'Заключи торговое соглашение с любой страной', kind: 'event', need: 'trade' },
    { id: 's_nowar', tier: 'simple', title: 'Закрой ход без войны (ни с одной страной отношения ниже −50)', kind: 'state', test: function (c) { return c.minRelation > -50; } },
    { id: 's_treasury2k', tier: 'simple', title: 'Закрой ход с казной выше 2000', kind: 'state', test: function (c) { return c.stats.treasury > 2000; } },
    { id: 's_army40', tier: 'simple', title: 'Закрой ход с армией выше 40', kind: 'state', test: function (c) { return c.stats.military > 40; } },
    { id: 's_section', tier: 'simple', title: 'Открой любой раздел нижней панели (на ПК — меню)', kind: 'event', need: 'openSection' },
    { id: 's_pick', tier: 'simple', title: 'Выбери любую страну на карте', kind: 'event', need: 'pickCountry' },
    { id: 's_advisor', tier: 'simple', title: 'Спроси совет у советника', kind: 'event', need: 'askAdvisor' },
    { id: 's_winners', tier: 'simple', title: 'Открой таблицу победителей', kind: 'event', need: 'openWinners' },
    // средние
    { id: 'm_stab70', tier: 'medium', title: 'Подними стабильность выше 70', kind: 'state', test: function (c) { return c.stats.stability > 70; } },
    { id: 'm_ally', tier: 'medium', title: 'Заключи союз с любой страной (отношения от 70)', kind: 'state', test: function (c) { return c.maxRelation >= 70; } },
    { id: 'm_noloss5', tier: 'medium', title: '5 ходов подряд без потери региона', kind: 'streak', need: 5, test: function (c) { return c.regionsLost === 0; } },
    { id: 'm_treasury3k', tier: 'medium', title: 'Казна выше 3000', kind: 'state', test: function (c) { return c.stats.treasury > 3000; } },
    { id: 'm_trade2', tier: 'medium', title: 'Торговые соглашения с двумя разными странами', kind: 'distinct', need: 2, event: 'trade' },
    { id: 'm_army3', tier: 'medium', title: 'Три хода подряд с армией выше 40', kind: 'streak', need: 3, test: function (c) { return c.stats.military > 40; } },
    // сложные
    { id: 'h_empire', tier: 'hard', title: 'Заверши эпоху: после 20 ходов объяви себя Империей и выиграй бросок', kind: 'empire' },
    { id: 'h_capture', tier: 'hard', title: 'Захвати хотя бы один регион', kind: 'event', need: 'regionCaptured' },
    { id: 'h_rel50', tier: 'hard', title: 'Подними отношения с любой страной на 50 и больше', kind: 'delta', need: 50, metric: 'maxRelation' },
    { id: 'h_stab80', tier: 'hard', title: 'Стабильность выше 80 три хода подряд', kind: 'streak', need: 3, test: function (c) { return c.stats.stability > 80; } },
    { id: 'h_prestige100', tier: 'hard', title: 'Заработай 100 очков престижа за квест', kind: 'delta', need: 100, metric: 'prestige' },
    { id: 'h_alliance3', tier: 'hard', title: 'Союз сразу с тремя странами (отношения от 70)', kind: 'state', test: function (c) { return c.alliesCount >= 3; } }
  ];
  var BY_ID = {};
  POOL.forEach(function (q) { BY_ID[q.id] = q; });

  /* ---------- Детерминированный генератор (одинаков у всех игроков) ---------- */
  function hashStr(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rngFrom(seedStr) {
    var a = hashStr(seedStr);
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- Даты: UTC, неделя Пн–Вс ---------- */
  function dayIndex(ts) { return Math.floor(ts / DAY); }
  function dayKey(ts) { return new Date(dayIndex(ts) * DAY).toISOString().slice(0, 10); }
  function weekStartIndex(ts) {
    var d = new Date(dayIndex(ts) * DAY);
    var dow = (d.getUTCDay() + 6) % 7; // 0 = понедельник
    return dayIndex(ts) - dow;
  }
  function weekKey(ts) { return 'w' + weekStartIndex(ts); }
  function seasonActive(ts) { return ts >= Date.UTC(2026, 11, 13) && ts < SEASON_END; }

  /* ---------- Розыгрыш слотов ---------- */
  function rollTier(r) {
    var x = r() * 100;
    if (x < WEIGHTS.simple) return 'simple';
    if (x < WEIGHTS.simple + WEIGHTS.medium) return 'medium';
    return 'hard';
  }
  function pickFrom(tier, r, exclude) {
    var list = POOL.filter(function (q) { return q.tier === tier && exclude.indexOf(q.id) < 0; });
    if (!list.length) return null;
    return list[Math.floor(r() * list.length)];
  }
  /* Сырой розыгрыш одного дня: 3 слота, без повторов внутри дня */
  function rawDay(dIndex) {
    var r = rngFrom('day:' + dIndex), out = [];
    for (var i = 0; i < 3; i++) {
      var tier = rollTier(r), q = pickFrom(tier, r, out.map(function (x) { return x.id; }));
      out.push(q);
    }
    return out;
  }
  /* Гарантия: если за неделю ни одного сложного, последний слот воскресенья — сложный */
  function dayPlan(ts) {
    var idx = dayIndex(ts), wStart = weekStartIndex(ts), days = [], hardSeen = false, i;
    for (i = 0; i < 7; i++) {
      days.push(rawDay(wStart + i));
      if (days[i].some(function (q) { return q.tier === 'hard'; })) hardSeen = true;
    }
    var today = days[idx - wStart].slice();
    if (!hardSeen && idx - wStart === 6) {
      var rr = rngFrom('guarantee:' + wStart);
      today[2] = pickFrom('hard', rr, today.map(function (q) { return q.id; })) || today[2];
    }
    return today;
  }

  /* ---------- Состояние игрока ---------- */
  /* state = { done: { questId: ts }, replaced: { 'dayKey:slot': n }, progress: { questId: {...} } } */
  function emptyState() { return { done: {}, replaced: {}, progress: {}, wallet: { snow: 0, ice: 0, tree: 0 } }; }

  function onCooldown(state, q, ts) {
    var last = state.done[q.id];
    return last != null && ts < last + COOLDOWN_DAYS[q.tier] * DAY;
  }

  /* Слоты на сегодня с учётом перезарядки: если квест на перезарядке, слот занимает другой из пула */
  function slots(state, ts) {
    var base = dayPlan(ts), key = dayKey(ts), result = [];
    base.forEach(function (q, i) {
      var cur = q, guard = 0;
      while (cur && onCooldown(state, cur, ts) && guard < 10) {
        var n = (state.replaced[key + ':' + i] || 0) + 1 + guard;
        var r = rngFrom('alt:' + key + ':' + i + ':' + n);
        var tier = rollTier(r);
        var exclude = result.map(function (x) { return x.id; }).concat([base[i].id]);
        cur = pickFrom(tier, r, exclude);
        guard++;
      }
      result.push(cur || q);
    });
    return result;
  }

  /* ---------- Проверка условий ---------- */
  /* ctx: { stats:{treasury,military,stability,prestige}, turn, minRelation, maxRelation, alliesCount,
            regionsLost, events:[names], tradePartners:[...] } */
  function evaluate(state, q, ctx, ts, rng) {
    var p = state.progress[q.id] || (state.progress[q.id] = { started: ts, startValue: null, count: 0, seen: [] });
    var needDone = false;
    if (q.kind === 'state') {
      needDone = !!q.test(ctx);
    } else if (q.kind === 'streak') {
      p.count = q.test(ctx) ? p.count + 1 : 0;
      needDone = p.count >= q.need;
    } else if (q.kind === 'event') {
      needDone = ctx.events.indexOf(q.need) >= 0;
    } else if (q.kind === 'distinct') {
      ctx.tradePartners.forEach(function (c) { if (p.seen.indexOf(c) < 0) p.seen.push(c); });
      needDone = p.seen.length >= q.need;
    } else if (q.kind === 'delta') {
      if (p.startValue == null) p.startValue = ctx[q.metric] != null ? ctx[q.metric] : ctx.stats[q.metric];
      var now = ctx[q.metric] != null ? ctx[q.metric] : ctx.stats[q.metric];
      needDone = now - p.startValue >= q.need;
    } else if (q.kind === 'empire') {
      // Объявление Империи после 20 хода даёт бросок; шанс зависит от армии и престижа
      if (ctx.turn >= EMPIRE_TURN && ctx.events.indexOf('declareEmpire') >= 0 && !p.rolled) {
        p.rolled = true;
        var chance = Math.min(0.85, Math.max(0.15, (ctx.stats.military * 0.6 + ctx.stats.prestige * 0.4) / 100));
        p.success = rng() < chance;
      }
      needDone = !!p.success;
    }
    if (needDone && !state.done[q.id]) {
      state.done[q.id] = ts;
      var rw = REWARD[q.tier];
      state.wallet[rw.cur] = (state.wallet[rw.cur] || 0) + rw.amount;
      delete state.progress[q.id];
      return { done: true, reward: rw };
    }
    return { done: false, progress: p };
  }

  /* Курс: всё считаем в снежинках, когда показываем таблицу */
  function snowValue(wallet) {
    return (wallet.snow || 0) + (wallet.ice || 0) * 10 + (wallet.tree || 0) * 100;
  }

  /* ---------- Связь с сервером: привязка браузера и награды ---------- */
  var TOKEN_KEY = 'vs_link_token', TOKEN_EXP_KEY = 'vs_link_exp', QUEUE_KEY = 'vs_quest_queue';
  function store(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }

  function linkedToken() {
    var t = store(TOKEN_KEY), exp = Number(store(TOKEN_EXP_KEY) || 0);
    if (!t || exp < Date.now()) { put(TOKEN_KEY, null); put(TOKEN_EXP_KEY, null); return null; }
    return t;
  }
  function isLinked() { return !!linkedToken(); }

  /* Очередь наград: если сервер недоступен, награда ждёт в браузере и уходит при следующем входе */
  function queue() { try { return JSON.parse(store(QUEUE_KEY) || '[]'); } catch (e) { return []; } }
  function saveQueue(q) { put(QUEUE_KEY, q.length ? JSON.stringify(q) : null); }

  function api(base, path, body) {
    return fetch(base + path, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'ngrok-skip-browser-warning': '1' },
      body: JSON.stringify(body), cache: 'no-store'
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) { var e = new Error((d && d.error) || ('HTTP ' + r.status)); e.status = r.status; throw e; }
        return d;
      });
    });
  }

  /* Ввод кода из бота (/link). Возвращает Promise с результатом. */
  function redeemLinkCode(base, code) {
    return api(base, '/api/link/redeem', { code: String(code || '') }).then(function (d) {
      put(TOKEN_KEY, d.token); put(TOKEN_EXP_KEY, String(d.expires));
      return d;
    });
  }

  /* Отвязка в браузере. Полная отвязка всех браузеров делается командой /unlink в боте. */
  function unlinkHere() { put(TOKEN_KEY, null); put(TOKEN_EXP_KEY, null); }

  /* Награда за квест: при ошибке сети или отсутствии привязки уходит в очередь */
  function claim(base, questId) {
    var token = linkedToken();
    if (!token) return Promise.resolve({ ok: false, reason: 'not-linked' });
    return api(base, '/api/quests/claim', { token: token, questId: questId }).then(function (d) {
      return { ok: true, wallet: d };
    }, function (e) {
      if (e.status === 0 || e.status === undefined || e.status >= 500) {
        var q = queue(); q.push({ questId: questId, at: Date.now() }); saveQueue(q);
        return { ok: false, reason: 'queued' };
      }
      return { ok: false, reason: e.message || 'rejected', status: e.status };
    });
  }

  /* Отправить накопленные награды; вызывается при старте и после входа */
  function flushQueue(base) {
    var q = queue(), left = [], chain = Promise.resolve();
    q.forEach(function (item) {
      chain = chain.then(function () {
        return claim(base, item.questId).then(function (r) {
          if (!r.ok && r.reason === 'queued') left.push(item);
        });
      });
    });
    return chain.then(function () { saveQueue(left); return { sent: q.length - left.length, left: left.length }; });
  }

  function wallet(base) {
    var token = linkedToken();
    if (!token) return Promise.resolve(null);
    return api(base, '/api/wallet', { token: token });
  }

  function buyItem(base, itemId) {
    var token = linkedToken();
    if (!token) return Promise.reject(new Error('not-linked'));
    return api(base, '/api/shop/buy', { token: token, itemId: itemId });
  }

  function inventory(base) {
    var token = linkedToken();
    if (!token) return Promise.resolve({ owned: [] });
    return api(base, '/api/inventory', { token: token });
  }

  function shopCatalog(base) { return fetch(base + '/api/shop', { cache: 'no-store', headers: { 'ngrok-skip-browser-warning': '1' } }).then(function (r) { return r.json(); }); }
  function leaderboard(base) { return fetch(base + '/api/leaderboard', { cache: 'no-store', headers: { 'ngrok-skip-browser-warning': '1' } }).then(function (r) { return r.json(); }); }

  global.VESTARA_QUESTS = {
    POOL: POOL, BY_ID: BY_ID, WEIGHTS: WEIGHTS, COOLDOWN_DAYS: COOLDOWN_DAYS, REWARD: REWARD,
    SEASON_END: SEASON_END, EMPIRE_TURN: EMPIRE_TURN,
    emptyState: emptyState, dayPlan: dayPlan, slots: slots, evaluate: evaluate,
    seasonActive: seasonActive, snowValue: snowValue, dayKey: dayKey, weekKey: weekKey, rngFrom: rngFrom,
    isLinked: isLinked, redeemLinkCode: redeemLinkCode, unlinkHere: unlinkHere, claim: claim, flushQueue: flushQueue,
    wallet: wallet, buyItem: buyItem, inventory: inventory, shopCatalog: shopCatalog, leaderboard: leaderboard, queue: queue
  };
})(typeof window !== 'undefined' ? window : globalThis);
