/* VESTARA — роли и качество ответов ИИ.
   Чистая логика без DOM: характеры, сборка сообщений для модели, очистка ответа,
   запрет вопросов, сжатие запроса хода и гарантированная сборка результата хода. */
(function (global) {
  'use strict';

  /* ---------- характеры ---------- */
  var COUNTRY_STYLE = [
    [/герман|рейх|фрг|гдр/i, 'точная, деловая и напористая речь, уважение к силе и порядку'],
    [/франц/i, 'изящная и гордая речь, память о чести нации'],
    [/брит|великобрит/i, 'сдержанная, ироничная вежливость и холодный расчёт морской державы'],
    [/росси|ссср/i, 'весомая, уверенная речь великой державы, защита своих интересов'],
    [/сша|америк/i, 'прямая, прагматичная речь, выгода и принципы'],
    [/кита/i, 'неторопливая, образная и очень осторожная речь, долгая перспектива'],
    [/япон/i, 'безупречно вежливая, немногословная и твёрдая речь'],
    [/осман|турц/i, 'торжественная речь, достоинство и гибкий торг'],
    [/австро/i, 'церемонная придворная речь, забота о равновесии'],
    [/итал/i, 'яркая, темпераментная речь, стремление к величию'],
    [/инди/i, 'спокойная, достойная речь, независимость суждений'],
    [/испан/i, 'учтивая и гордая речь'],
    [/польш/i, 'смелая, прямая речь, независимость превыше всего']
  ];

  var MINISTERS = {
    finance: { voice: 'скупой и осторожный казначей: считаешь каждую монету и называешь цену любого решения', stat: 'treasury' },
    military: { voice: 'решительный военный: говоришь коротко, по-солдатски, требуешь сил и средств для армии', stat: 'military' },
    intel: { voice: 'подозрительный глава разведки: говоришь тихо и намёками, везде видишь заговор и предлагаешь слежку', stat: 'stability' },
    interior: { voice: 'жёсткий хранитель порядка: говоришь сухо, думаешь о толпе, полиции и спокойствии в городах', stat: 'stability' },
    foreign: { voice: 'расчётливый дипломат: говоришь гладко, взвешиваешь союзы и уступки', stat: 'prestige' },
    science: { voice: 'увлечённый учёный: говоришь с воодушевлением о заводах, лабораториях и открытиях', stat: 'technology' }
  };

  var NO_QUESTIONS = 'Пиши только повествовательными предложениями. Вопросы и вопросительный знак запрещены: не переспрашивай и не уточняй, сразу давай решение и ответ.';
  var RU = 'Отвечай на чистом грамотном русском языке, без английских слов, списков, заголовков и разметки.';

  function countryStyle(name) {
    for (var i = 0; i < COUNTRY_STYLE.length; i++) if (COUNTRY_STYLE[i][0].test(name)) return COUNTRY_STYLE[i][1];
    return 'достойная дипломатическая речь со своими интересами';
  }

  function addressFor(G) {
    var player = String(G && G.player || '');
    if (/ссср|гдр|кита/i.test(player) && (G.scenario === '1936' || G.scenario === '1945')) return 'товарищ';
    var leader = G && G.leaders && G.leaders[player];
    var title = String(leader && leader.title || '');
    if (/импер|корол|цар|султан/i.test(title)) return 'Ваше Величество';
    return 'господин глава государства';
  }

  function relationWord(v) {
    if (v >= 45) return 'тёплые, союзнические';
    if (v >= 15) return 'дружественные';
    if (v > -15) return 'настороженно-нейтральные';
    if (v > -50) return 'напряжённые';
    return 'враждебные';
  }

  function history(messages, current, mine, theirs) {
    // служебные пометки «⚠️» модели не показываем
    var list = (messages || []).filter(function (m) { return m && m.text && !/^⚠️/.test(String(m.text)); });
    if (list.length && list[list.length - 1].role === mine && String(list[list.length - 1].text).trim() === String(current).trim()) list = list.slice(0, -1);
    var out = [];
    list.slice(-6).forEach(function (m) {
      var role = m.role === theirs ? 'assistant' : (m.role === mine ? 'user' : '');
      if (!role) return;
      var text = String(m.text).slice(0, 320);
      if (!out.length && role === 'assistant') return;           // диалог начинается с реплики игрока
      if (out.length && out[out.length - 1].role === role) out[out.length - 1].content += ' ' + text;
      else out.push({ role: role, content: text });
    });
    if (out.length && out[out.length - 1].role === 'user') out.pop();
    return out;
  }

  /* ---------- дипломатия: решение по предложению ---------- */
  function proposalKind(message) {
    var t = String(message || '').toLowerCase();
    if (/союз|альянс/.test(t)) return 'союз';
    if (/пакт|ненападен|перемири/.test(t)) return 'пакт';
    if (/сближ|дружб|торгов|сотрудни|улучш\S* отношен|договор/.test(t)) return 'сближение';
    return '';
  }
  var DEAL_MIN = { 'сближение': -30, 'пакт': 15, 'союз': 45 };

  /* ---------- сборка роли ---------- */
  function countryRole(G, country, message, messages) {
    var rel = Number(G.relations && G.relations[country]) || 0;
    var leader = G.leaders && G.leaders[country];
    var who = leader && !leader.vacant && leader.name ? leader.name + ', ' + leader.title : 'глава правительства';
    var kind = proposalKind(message);
    var accept = !!kind && rel >= DEAL_MIN[kind];
    var stance = !kind ? 'Отвечай по существу сообщения и обозначь свою позицию.'
      : accept ? 'Твоё решение: СОГЛАСИТЬСЯ (' + kind + '). Объяви согласие и назови выгоду или условие.'
      : 'Твоё решение: ОТКАЗАТЬ (' + kind + '). Откажи твёрдо и вежливо, назови причину и что должно измениться.';
    return {
      kind: 'country', name: country, deal: kind ? { kind: kind, accept: accept } : null,
      system: 'Ты — ' + who + ', и говоришь от имени державы «' + country + '». Сейчас ' + G.date + '. Ты живой правитель этой эпохи, а не помощник и не программа: из роли не выходи, знаний из будущего у тебя нет.\n' +
        'Твоя манера: ' + countryStyle(country) + '.\n' +
        'С державой «' + G.player + '» у вас ' + relationWord(rel) + ' отношения (' + rel + ' из 100).\n' + stance + '\n' +
        'Говори от первого лица множественного числа («мы»), 2–4 предложения. ' + RU + ' ' + NO_QUESTIONS,
      // пример про маяки: если модель его спишет, это легко заметить и отсечь
      example: [
        'Пришлите нам смотрителя маяка.',
        'Мы охотно пришлём опытного смотрителя на ваш маяк. Взамен просим бесплатную стоянку для наших спасательных шлюпок.'
      ],
      history: history(messages, message, 'you', 'them'),
      user: String(message || '').slice(0, 800),
      framed: 'Вам пишет ' + G.player + ': «' + String(message || '').slice(0, 800) + '»\n' +
        (!kind ? 'Дайте свой ответ по существу.' : accept ? 'Вы согласны: объявите согласие и назовите своё условие.' : 'Вы не согласны: откажите и назовите причину.')
    };
  }

  function stateLine(G) {
    var s = G.stats || {};
    return 'казна ' + s.treasury + ', армия ' + s.military + '/100, стабильность ' + s.stability + '/100, технологии ' + s.technology + '/100, престиж ' + s.prestige + '/100' +
      (G.unrest ? ', недовольство народа ' + (G.unrest.level || 0) + '/100' : '');
  }

  function relationsLine(G) {
    var list = Object.keys(G.relations || {}).map(function (k) { return [k, G.relations[k]]; });
    list.sort(function (a, b) { return a[1] - b[1]; });
    var pick = list.slice(0, 3).concat(list.slice(-3));
    var seen = {};
    return pick.filter(function (e) { if (seen[e[0]]) return false; seen[e[0]] = 1; return true; })
      .map(function (e) { return e[0] + ' ' + (e[1] > 0 ? '+' : '') + e[1]; }).join(', ');
  }

  function weakest(G) {
    var s = G.stats || {};
    var items = [
      ['military', s.military, 'армия', 'выделите средства на подготовку и снабжение войск'],
      ['stability', s.stability, 'стабильность', 'проведите умеренные реформы и ослабьте давление на народ'],
      ['technology', s.technology, 'технологии', 'вложите деньги в науку и заводы'],
      ['prestige', s.prestige, 'престиж', 'добейтесь громкого дипломатического успеха']
    ];
    items.sort(function (a, b) { return a[1] - b[1]; });
    return items[0];
  }

  function advisorWorldContext(G) {
    function clean(value, max) {
      if (value === null || typeof value === 'undefined') return '';
      if (typeof value === 'object') return '';
      return String(value).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max || 180);
    }
    function num(value, suffix) {
      if (value === null || typeof value === 'undefined' || value === '') return 'нет данных';
      var n = Number(value);
      return isFinite(n) ? String(Math.round(n * 10) / 10) + (suffix || '') : clean(value, 40);
    }
    function record(item, limit) {
      if (typeof item === 'string') return clean(item, limit || 220);
      if (!item || typeof item !== 'object') return '';
      var date = clean(item.date || item.createdAt || '', 24);
      var title = clean(item.title || item.name || '', 90);
      var body = clean(item.text || item.narrative || item.summary || item.report || item.description || '', limit || 220);
      var events = Array.isArray(item.events) ? item.events.map(function (e) {
        return clean(typeof e === 'string' ? e : (e && (e.text || e.title || e.name)), 90);
      }).filter(Boolean).join('; ') : '';
      var out = [date, title, body, events ? 'События: ' + events : ''].filter(Boolean).join(' — ');
      return out.slice(0, limit || 260);
    }
    function list(value, limit, mapper) {
      if (!Array.isArray(value) || !value.length) return 'нет записей';
      return value.slice(-limit).map(mapper || function (x) { return clean(x, 160); }).filter(Boolean).join('\n');
    }

    var stats = G.stats || {};
    var economy = G.economy || {};
    var resources = economy.resources || {};
    var government = G.gov || {};
    var strategic = G.strategicSystems || {};
    var world = strategic.world || {};
    var politics = strategic.politics || {};
    var out = [];

    out.push('ДАТА И СЦЕНАРИЙ: ' + clean(G.date || 'не указана', 24) + '; сценарий ' + clean(G.scenario || 'не указан', 24) + '; ход ' + num(G.turn, ''));
    out.push('ДЕРЖАВА ИГРОКА: ' + clean(G.player || 'не указана', 100));
    out.push('ПОКАЗАТЕЛИ ДЕРЖАВЫ: казна ' + num(stats.treasury) + '; армия ' + num(stats.military, '/100') + '; стабильность ' + num(stats.stability, '/100') + '; технологии ' + num(stats.technology, '/100') + '; престиж ' + num(stats.prestige, '/100') + '; недовольство ' + num(G.unrest && G.unrest.level, '/100'));

    if (G.unrest) {
      var unrestDetails = [];
      ['level', 'protest', 'protests', 'strikes', 'rebelRisk', 'cause'].forEach(function (k) {
        if (G.unrest[k] !== null && typeof G.unrest[k] !== 'undefined') unrestDetails.push(k + ': ' + clean(G.unrest[k], 100));
      });
      if (unrestDetails.length) out.push('ВНУТРЕННЕЕ НАПРЯЖЕНИЕ: ' + unrestDetails.join('; '));
    }

    if (economy && Object.keys(economy).length) {
      out.push('ЭКОНОМИКА: доход за ход ' + num(economy.income) + '; расходы за ход ' + num(economy.expenses) + '; баланс ' + num(economy.lastBalance) + '; долг ' + num(economy.debt) + '; инфляция ' + num(economy.inflation, '%') + '; занятость ' + num(economy.employment, '%') + '; торговля ' + num(economy.trade));
      out.push('СТРАТЕГИЧЕСКИЕ РЕСУРСЫ: продовольствие ' + num(resources.food, '/100') + '; нефть ' + num(resources.oil, '/100') + '; сталь ' + num(resources.steel, '/100') + '; уголь ' + num(resources.coal, '/100') + (economy.lastEvent ? '; последнее событие экономики: ' + clean(economy.lastEvent, 120) : ''));
      if (Array.isArray(economy.history) && economy.history.length) {
        out.push('ЭКОНОМИЧЕСКАЯ ДИНАМИКА: ' + list(economy.history.slice(0, 4), 4, function (x) {
          return clean(x.date, 24) + ': доход ' + num(x.income) + ', расходы ' + num(x.expenses) + ', баланс ' + num(x.balance);
        }));
      }
    }

    if (government && Object.keys(government).length) {
      var govParts = [];
      ['ind', 'infra', 'trade', 'debt'].forEach(function (k) {
        if (government[k] !== null && typeof government[k] !== 'undefined') govParts.push(k + ': ' + num(government[k]));
      });
      if (government.last) govParts.push('последний бюджетный расчёт: доход ' + num(government.last.rev) + ', расходы ' + num(government.last.exp) + ', проценты ' + num(government.last.int) + ', чистый баланс ' + num(government.last.net));
      var units = government.mil && government.mil.u;
      if (units) govParts.push('армейские формирования: ' + ['inf', 'art', 'arm', 'air', 'nav'].filter(function (k) { return units[k] !== null && typeof units[k] !== 'undefined'; }).map(function (k) { return k + ' ' + num(units[k]); }).join(', '));
      if (govParts.length) out.push('ГОСУДАРСТВЕННОЕ УПРАВЛЕНИЕ: ' + govParts.join('; '));
    }

    var wars = Array.isArray(world.wars) ? world.wars.map(function (x) { return clean(x, 100); }).filter(Boolean) : [];
    var alliances = Array.isArray(world.alliances) ? world.alliances.map(function (x) { return clean(x, 100); }).filter(Boolean) : [];
    out.push('ВОЙНЫ В РЕЕСТРЕ ИГРЫ: ' + (wars.length ? wars.join(', ') : 'активные войны в этом реестре не зарегистрированы'));
    out.push('СОЮЗЫ В РЕЕСТРЕ ИГРЫ: ' + (alliances.length ? alliances.join(', ') : 'союзы в этом реестре не зарегистрированы'));

    var relations = Object.keys(G.relations || {}).map(function (name) {
      return { name: name, value: Number(G.relations[name]) || 0 };
    });
    relations.sort(function (a, b) { return Math.abs(b.value) - Math.abs(a.value); });
    if (relations.length) out.push('ВАЖНЕЙШИЕ ДИПЛОМАТИЧЕСКИЕ ОТНОШЕНИЯ: ' + relations.slice(0, 14).map(function (x) {
      return clean(x.name, 70) + ' ' + (x.value > 0 ? '+' : '') + num(x.value, '/100');
    }).join('; '));

    var countries = world.countries || {};
    var foreign = Object.keys(countries).map(function (name) {
      var c = countries[name] || {};
      var rel = Number(G.relations && G.relations[name]) || 0;
      var threat = Number(c.threat) || 0;
      return { name: name, state: c, relation: rel, score: threat + Math.max(0, -rel) * 0.35 + (Number(c.tension) || 0) * 2 };
    });
    foreign.sort(function (a, b) { return b.score - a.score; });
    if (foreign.length) out.push('СОСТОЯНИЕ ИНОСТРАННЫХ ДЕРЖАВ (наиболее значимые по угрозе и напряжённости):\n' + foreign.slice(0, 9).map(function (x) {
      var c = x.state;
      var parts = [clean(x.name, 70), 'отношения ' + (x.relation > 0 ? '+' : '') + num(x.relation), 'угроза ' + num(c.threat, '/100'), 'мощь ' + num(c.power, '/100'), 'экономика ' + num(c.economy, '/100'), 'стабильность ' + num(c.stability, '/100'), 'готовность ' + num(c.readiness, '/100'), 'напряжённость ' + num(c.tension), clean(c.strategy, 70), clean(c.lastAction, 120)].filter(Boolean);
      return '- ' + parts.join('; ');
    }).join('\n'));

    if (politics && Object.keys(politics).length) {
      var pol = [];
      ['government', 'regime', 'support', 'legitimacy', 'parliament', 'electionIn', 'coupRisk', 'lastEvent'].forEach(function (k) {
        if (politics[k] !== null && typeof politics[k] !== 'undefined' && politics[k] !== '') pol.push(k + ': ' + clean(politics[k], 100));
      });
      if (Array.isArray(politics.crises) && politics.crises.length) pol.push('кризисы: ' + politics.crises.slice(-5).map(function (x) { return record(x, 140); }).join('; '));
      if (Array.isArray(politics.parties) && politics.parties.length) pol.push('партии: ' + politics.parties.slice(0, 8).map(function (x) { return clean(x.name, 70) + ' (' + num(x.support, '%') + ')'; }).join(', '));
      if (pol.length) out.push('ВНУТРЕННЯЯ ПОЛИТИКА: ' + pol.join('; '));
    }

    var globalEvents = Array.isArray(world.events) ? world.events : [];
    if (globalEvents.length) out.push('СИСТЕМНЫЕ СОБЫТИЯ МИРА:\n' + list(globalEvents, 7, function (x) { return '- ' + record(x, 220); }));

    var news = Array.isArray(G.news) ? G.news : [];
    if (news.length) out.push('ПОСЛЕДНИЕ МИРОВЫЕ НОВОСТИ:\n' + news.slice(0, 8).map(function (x) { return '- ' + record(x, 230); }).filter(Boolean).join('\n'));

    var countryNews = strategic.countryNews && strategic.countryNews[G.player];
    if (Array.isArray(countryNews) && countryNews.length) out.push('ПОСЛЕДНИЕ НОВОСТИ ДЕРЖАВЫ ИГРОКА:\n' + countryNews.slice(0, 5).map(function (x) { return '- ' + record(x, 200); }).filter(Boolean).join('\n'));

    var intel = Array.isArray(G.intelReports) ? G.intelReports : [];
    if (intel.length) out.push('ЗАКРЫТЫЕ РАЗВЕДЫВАТЕЛЬНЫЕ СВОДКИ, ДОСТУПНЫЕ ТОЛЬКО ЭТОЙ ДЕРЖАВЕ:\n' + intel.slice(-5).map(function (x) { return '- ' + record(x, 230); }).filter(Boolean).join('\n'));

    var log = Array.isArray(G.log) ? G.log : [];
    if (log.length) out.push('ПОСЛЕДНИЕ ЗАПИСИ ИСТОРИИ ХОДОВ:\n' + log.slice(-7).map(function (x) {
      if (!x || typeof x !== 'object') return '';
      var kind = x.type === 'player' ? 'Действие игрока' : 'Ход мира';
      var body = clean(x.narrative || x.text || '', 230);
      var events = Array.isArray(x.events) ? x.events.map(function (e) { return clean(typeof e === 'string' ? e : (e && e.text), 90); }).filter(Boolean).join('; ') : '';
      return '- ' + clean(x.date, 24) + ' — ' + kind + ': ' + body + (events ? ' [события: ' + events + ']' : '');
    }).filter(Boolean).join('\n'));

    if (Array.isArray(G.regions) && G.regions.length) out.push('РЕГИОНЫ И ИХ ТЕКУЩИЕ ВЛАДЕЛЬЦЫ:\n' + G.regions.slice(0, 22).map(function (x) {
      return '- ' + clean(x && x.name, 90) + ' — ' + clean(x && x.owner, 90);
    }).filter(function (x) { return x !== '-  — '; }).join('\n'));

    var owners = G.countryOwners || {};
    var changes = Object.keys(owners).filter(function (name) {
      return owners[name] && String(name).toLowerCase() !== String(owners[name]).toLowerCase();
    });
    if (changes.length) out.push('ИЗМЕНЕНИЯ КОНТРОЛЯ НАД ТЕРРИТОРИЯМИ:\n' + changes.slice(0, 18).map(function (name) {
      return '- ' + clean(name, 70) + ' → ' + clean(owners[name], 70);
    }).join('\n'));

    var markers = Array.isArray(G.mapMarkers) ? G.mapMarkers.filter(function (m) {
      if (!m || typeof m !== 'object') return false;
      var born = Number(m.turn) || 1, expires = Number(m.expires) || 5, turn = Number(G.turn) || 1;
      return m.type !== 'arrow' && turn - born < expires;
    }) : [];
    if (markers.length) out.push('АКТУАЛЬНЫЕ СОБЫТИЯ И ВОЕННЫЕ МЕТКИ НА КАРТЕ:\n' + markers.slice(-8).map(function (m) {
      return '- ' + clean(m.type, 30) + ': ' + clean(m.label || m.target || 'событие', 100) + '; цель ' + clean(m.target, 70) + '; направление ' + clean(m.toward, 70);
    }).join('\n'));

    return out.join('\n\n').slice(0, 12500);
  }

  function advisorRole(G, question, messages) {
    var w = weakest(G);
    var ask = question ? String(question) : 'Дайте главный совет на ближайшее время.';
    return {
      kind: 'advisor',
      name: 'Советник',
      system: 'Ты выполняешь роль государственного советника державы «' + G.player + '». Ты не отдельный национальный персонаж: у тебя нет национальности, гражданства, имени или биографии. Не представляйся, не начинай с приветствия, не говори «я советник», не описывай собственную личность и не называй себя русским или представителем другой нации. В интерфейсе ты уже обозначен как «Советник».\n' +
        'Твоя задача — внимательно анализировать фактическое состояние этой партии и давать правителю полезные, конкретные и реалистичные рекомендации. Не выдумывай войны, союзы, события, территориальные изменения, ресурсы или намерения государств. Если данных нет, прямо обозначь отсутствие записи, а не додумывай. Отделяй подтверждённые игровые сведения от собственных оценок и прогнозов. Не считай плохие отношения автоматическим доказательством войны.\n' +
        'Используй русский язык интерфейса. Отвечай сразу по существу, обычно в 2–5 предложениях: кратко оцени ситуацию, назови конкретное действие, объясни ожидаемый результат и главный риск. Называй государства, даты и числовые показатели, когда они есть в сводке. Не задавай встречных вопросов.\n\n' +
        'СЛУЖЕБНЫЙ КОНТЕКСТ ПАРТИИ — ЭТИ ДАННЫЕ ПОЛУЧАЕТ ТОЛЬКО МОДЕЛЬ, НЕ ВЫВОДИ ТЕКСТ СВОДКИ В ОТВЕТ:\n' + advisorWorldContext(G) + '\n\n' +
        'Самое слабое текущее направление державы: ' + w[2] + ' (' + String(w[1]) + '/100' + '). Учитывай его, но не своди каждый совет только к этому показателю.',
      history: history(messages, ask, 'user', 'advisor'),
      user: ask.slice(0, 800)
    };
  }

    function secretRole(G, role, message, messages) {
    var m = MINISTERS[role.id] || { voice: role.bias };
    var address = addressFor(G);
    return {
      kind: 'secret', name: role.title,
      system: 'Ты — ' + role.title + ' державы «' + G.player + '», год ' + String(G.date).slice(0, 4) + '. Ты ' + m.voice + '. Твоя забота: ' + role.focus + '. Обращайся к правителю: «' + address + '».\n' +
        'Положение: ' + stateLine(G) + '.\n' +
        'Отвечай от первого лица, 2–4 предложения, строго в своём характере, с конкретным предложением по своему ведомству. ' + RU + ' ' + NO_QUESTIONS,
      example: [
        'Что с крышей вашей канцелярии.',
        address.charAt(0).toUpperCase() + address.slice(1) + ', крышу канцелярии плотники перекроют до первого снега. Бумаги мы пока перенесли в сухой подвал.'
      ],
      history: history(messages, message, 'you', 'them'),
      user: String(message || '').slice(0, 800)
    };
  }

  // Обычный вопрос без роли — для страницы проверки моделей.
  function askRole(question, history) {
    return {
      kind: 'ask', name: 'Помощник',
      system: 'Ты — умный и доброжелательный помощник. Отвечай по-русски ясно, точно и по делу, своими словами, не повторяя вопрос. ' + NO_QUESTIONS,
      history: (history || []).slice(-6),
      user: String(question || '').slice(0, 2000),
      maxTokens: 420, stopAfter: 7, maxChars: 1400, maxSentences: 10, keepLines: true
    };
  }

  // Сообщения для модели. mergeSystem — для моделей без системной роли (Gemma).
  function toMessages(spec, options) {
    options = options || {};
    var msgs = [];
    if (options.example !== false && spec.example) msgs.push({ role: 'user', content: spec.example[0] }, { role: 'assistant', content: spec.example[1] });
    msgs = msgs.concat(spec.history || [], [{ role: 'user', content: spec.framed || spec.user }]);
    return withSystem(spec.system, msgs, options.mergeSystem);
  }

  function withSystem(system, msgs, merge) {
    if (!merge) return [{ role: 'system', content: system }].concat(msgs);
    var copy = msgs.map(function (m) { return { role: m.role, content: m.content }; });
    copy[0].content = system + '\n\n' + copy[0].content;
    return copy;
  }

  /* ---------- очистка ответа ---------- */
  function sentences(text) {
    return String(text || '').match(/[^.!?…\n]+(?:[.!?…]+["»”')\]]*)?|\n+/g) || [];
  }

  // Удаляет все вопросительные предложения. Остальной текст сохраняется.
  function stripQuestions(text) {
    var out = sentences(text).filter(function (s) { return !/[?？]/.test(s); }).join('');
    return out.replace(/[ \t]{2,}/g, ' ').replace(/\s+\n/g, '\n').trim();
  }

  function cleanReply(raw, options) {
    options = options || {};
    var text = String(raw || '')
      .replace(/<think>[\s\S]*?(<\/think>|$)/gi, '')
      .replace(/<\/?think>|<\|[^|>]*\|>|<\/?s>|<end_of_turn>|<start_of_turn>/gi, '');
    var markers = text.match(/\[\[[^\]]*\]\]/g) || [];
    var listStyle = /[^\s.!?…:;,\]][ \t]*\n\s*\S/.test(text.trim());
    text = text.replace(/\[\[[^\]]*\]\]/g, '')
      .replace(/```[a-z]*|```/gi, '')
      .replace(/\*\*|__|^#{1,6}\s*|^\s*[-*•]\s+|^\s*\d{1,2}[.)]\s+/gm, '')
      .replace(/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef\u0900-\u097f\u0600-\u06ff]+/g, '')   // «протечки» чужих алфавитов
      .replace(/([^\s.!?…:;,])[ \t]*(?=\n)/g, '$1.')                      // пункты списка без точки
      .replace(/\n\s*([а-яё])/g, function (m, c) { return '\n' + c.toUpperCase(); })
      .replace(/^\s*(ответ|assistant|ассистент|советник|министр[^:\n]{0,30})\s*:\s*/i, '')
      .trim();
    // ответ списком строк без точек: ставим точку и в конце, чтобы не потерять последний пункт
    if (listStyle) text = text.replace(/([^\s.!?…:;,])$/, '$1.');
    if (options.name) {
      var n = String(options.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      text = text.replace(new RegExp('^\\s*' + n + '\\s*:\\s*', 'i'), '');
    }
    if (/^[«"][\s\S]*[»"]$/.test(text)) text = text.slice(1, -1).trim();

    var seen = {};
    var parts = sentences(text).filter(function (s) {
      var key = s.toLowerCase().replace(/[^а-яёa-z0-9]/g, '');
      if (!key) return true;
      if (seen[key]) return false;                    // зацикливание
      seen[key] = 1;
      return true;
    });
    // оборванное на лимите токенов последнее предложение убираем
    if (parts.length > 1 && !/[.!?…]["»”')\]]*\s*$/.test(parts[parts.length - 1])) parts.pop();
    if (options.maxSentences) parts = parts.filter(function (s) { return s.trim(); }).slice(0, options.maxSentences).map(function (s) { return s.trim() + ' '; });
    text = stripQuestions(parts.join(''));
    if (text && !/[.!?…»”")]$/.test(text)) text += '.';
    return text + (markers.length && text ? ' ' + markers.join(' ') : '');
  }

  /* ---------- защита от эха: ответ не должен повторять вопрос, пример или себя ---------- */
  // Основы слов (первые 5 букв), чтобы «предлагаем» и «предлагаете» считались одним словом.
  function stems(text) {
    return (String(text || '').toLowerCase().replace(/ё/g, 'е').match(/[а-яa-z0-9]+/g) || [])
      .map(function (w) { return w.length > 5 ? w.slice(0, 5) : w; });
  }

  function share(list, has) {
    if (!list.length) return 0;
    return list.filter(has).length / list.length;
  }

  // Самая длинная общая цепочка слов подряд.
  function longestRun(a, b) {
    var best = 0, prev = [];
    a.forEach(function (w) {
      var cur = [];
      b.forEach(function (v, j) { if (w === v) { cur[j] = (prev[j - 1] || 0) + 1; if (cur[j] > best) best = cur[j]; } });
      prev = cur;
    });
    return best;
  }

  // true, если фраза в основном повторяет источник: те же слова в том же порядке.
  function echoes(sentence, source, threshold) {
    var a = stems(sentence), b = stems(source);
    if (!a.length || !b.length) return false;
    // источник процитирован внутри фразы почти целиком («Мы предлагаем …, чтобы …»)
    if (b.length >= 4 && longestRun(a, b) >= Math.max(4, Math.ceil(b.length * 0.9))) return true;
    var joined = ' ' + b.join(' ') + ' ';
    if (a.length >= 3 && joined.indexOf(' ' + a.join(' ') + ' ') >= 0) return true;
    if (a.length < 3) return a.length === b.length && a.join(' ') === b.join(' ');
    var grams = {};
    for (var i = 0; i + 2 < b.length; i++) grams[b[i] + ' ' + b[i + 1] + ' ' + b[i + 2]] = true;
    var mine = [];
    for (var k = 0; k + 2 < a.length; k++) mine.push(a[k] + ' ' + a[k + 1] + ' ' + a[k + 2]);
    return share(mine, function (g) { return grams[g]; }) >= threshold;
  }

  // Пример про маяки/голубятню не связан с игрой: совпадение значимых слов означает списывание.
  function copiesExample(sentence, example) {
    if (!example) return false;
    var known = {};
    stems(example.join(' ')).forEach(function (w) { if (w.length >= 4) known[w] = true; });
    var words = stems(sentence).filter(function (w) { return w.length >= 4; });
    return words.length >= 3 && share(words, function (w) { return known[w]; }) >= 0.6;
  }

  function isEchoSentence(sentence, spec) {
    if (!/[а-яёa-z0-9]/i.test(sentence)) return false;
    if (echoes(sentence, spec.user, 0.6)) return true;
    if (spec.framed && stems(sentence).length >= 4 && echoes(sentence, spec.framed, 0.75)) return true;
    if (copiesExample(sentence, spec.example) || (spec.example && echoes(sentence, spec.example.join(' '), 0.6))) return true;
    if (stems(sentence).length >= 5 && echoes(sentence, spec.system, 0.6)) return true;
    return (spec.history || []).some(function (m) {
      return m.role === 'assistant' && stems(sentence).length >= 4 && echoes(sentence, m.content, 0.85);
    });
  }

  // Убирает из ответа предложения-эхо. Если весь ответ состоит из слов вопроса — возвращает пустую строку.
  function dropEcho(text, spec) {
    var kept = sentences(text).filter(function (s) { return !isEchoSentence(s, spec); }).join('').replace(/\n{3,}/g, '\n\n').trim();
    var mine = stems(kept), asked = {};
    stems(spec.user).forEach(function (w) { asked[w] = true; });
    if (mine.length && mine.length <= stems(spec.user).length + 3 && share(mine, function (w) { return asked[w]; }) >= 0.75) return '';
    return kept;
  }

  // Только целые предложения, не больше нужного числа и длины: реплика должна быть чёткой.
  function limitReply(text, count, chars, keepLines) {
    var out = '', n = 0, brk = false, full = false;
    sentences(text).forEach(function (part) {
      var s = part.trim();
      if (!s) { if (part.indexOf('\n') >= 0) brk = true; return; }
      if (full || n >= count || (n && out.length + s.length + 1 > chars)) { full = true; return; }
      out += (n ? (brk && keepLines ? '\n' : ' ') : '') + s;
      n++; brk = false;
    });
    // заголовок в конце без продолжения («Совет:») выбрасываем
    return out.replace(/(^|[.!?…]\s+|\n)[^.!?…\n]*:\.?\s*$/, '$1').trim();
  }

  // Ответ годится, если он по-русски и не пустой. spec.kind 'ask' — обычный вопрос: ответ может быть коротким.
  function isGoodReply(text, spec) {
    var plain = String(text || '').replace(/\[\[[^\]]*\]\]/g, '').trim();
    var cyr = (plain.match(/[а-яё]/gi) || []).length;
    var lat = (plain.match(/[a-z]/gi) || []).length;
    if (spec && spec.kind === 'ask') return /[а-яё0-9]/i.test(plain) && lat <= cyr * 0.5 + 10;
    if (cyr < 15 || lat > cyr * 0.25) return false;
    if (/я (—|-)?\s*(языков\S+ модел|искусственн|ии\b|ассистент)/i.test(plain)) return false;
    return true;
  }

  // Финальная обработка реплики: чистка, отсев эха и согласованный с решением маркер договора.
  function finishReply(spec, raw) {
    var text = cleanReply(raw, { name: spec.name });
    text = text.replace(/\s*\[\[[^\]]*\]\]/g, '');
    text = dropEcho(text, spec);
    text = limitReply(text, spec.maxSentences || 6, spec.maxChars || 650, spec.keepLines);
    if (!isGoodReply(text, spec)) return '';
    if (spec.kind === 'country' && spec.deal && spec.deal.accept) {
      // маркер ставим, только если текст действительно не является отказом
      var refused = /отклон|отказ|не можем|не готовы|не согласны|невозможн|не принима|не намерены/i.test(text);
      if (!refused) text += ' [[ДОГОВОР: ' + spec.deal.kind + ']]';
    }
    return text;
  }

  // Последняя попытка: короткая инструкция без примера и истории — так маленькие модели меньше путаются.
  function bareMessages(spec, merge) {
    var who = spec.kind === 'country' ? 'правитель державы «' + spec.name + '»' : spec.name;
    var system = 'Ты — ' + who + '. Ответь собеседнику своими словами по-русски в двух-трёх предложениях. ' +
      (spec.deal ? (spec.deal.accept ? 'Ты согласен. ' : 'Ты отказываешь. ') : '') + NO_QUESTIONS;
    return withSystem(system, [{ role: 'user', content: spec.framed || spec.user }], merge);
  }

  /* ---------- ход игры ---------- */
  var STATS = ['treasury', 'military', 'stability', 'technology', 'prestige'];

  function isTurnPrompt(prompt) { return /^=== VESTARA — ХОД/.test(String(prompt || '')); }

  function pick(prompt, re) { var m = String(prompt).match(re); return m ? (m[1] !== undefined ? m[1] : m[0]).trim() : ''; }

  function parseTurn(prompt) {
    var p = String(prompt);
    var info = {
      individual: /У КАЖДОГО ИГРОКА СВОЯ ДЕРЖАВА/.test(p),
      ref: pick(p, /"ref":\s*"([a-z0-9-]+)"/),
      player: pick(p, /- Страна: (.+)/) || pick(p, /управляет одной державой: (.+?)\./),
      date: pick(p, /- Дата: (.+)/) || pick(p, /\nДАТА: (.+)/),
      newDate: pick(p, /НОВАЯ ДАТА: (.+)/),
      jump: pick(p, /ПРОМЕЖУТОК: (.+)/),
      action: pick(p, /ДЕЙСТВИЕ: "([\s\S]*?)"\nПРОМЕЖУТОК/) || pick(p, /ПРЕДЛОЖЕНИЯ:\n([\s\S]*?)\n\nПРОМЕЖУТОК/),
      relations: {},
      nations: []
    };
    var rel = pick(p, /ОТНОШЕНИЯ: (.+)/);
    rel.split(', ').forEach(function (x) { var m = x.match(/^(.+): ([+-]?\d+)$/); if (m) info.relations[m[1]] = +m[2]; });
    if (info.individual) {
      var re = /— ([^\n(]+?)(?: \(игрок [^)]*\))?\n  Казна[\s\S]*?ПРИКАЗ: (.+)/g, m;
      while ((m = re.exec(p))) info.nations.push({ name: m[1].trim(), action: m[2].replace(/^"|"$/g, '') });
      info.action = info.nations.map(function (n) { return n.name + ': ' + n.action; }).join('; ');
    }
    return info;
  }

  // Короткая версия большого запроса хода: помещается в окно небольших моделей.
  function compactTurnPrompt(prompt) {
    var p = String(prompt);
    function block(re, max) { var s = pick(p, re); return s ? s.slice(0, max) : ''; }
    var info = parseTurn(p);
    var parts = [
      p.split('\n')[0],
      block(/(СОСТОЯНИЕ:[\s\S]*?Престиж: \S+)/, 400),
      block(/(НАРОДНОЕ НАСТРОЕНИЕ:.+)/, 200),
      block(/(ИСТОРИЯ \(последние ходы\):[\s\S]*?)\n\nКОНТРОЛЬ/, 700),
      block(/(ОТНОШЕНИЯ: .+)/, 600),
      info.individual ? block(/(ДЕРЖАВЫ ИГРОКОВ:[\s\S]*?)\n\nИСТОРИЯ/, 2200) : '',
      info.individual ? '' : 'ПРИКАЗ ПРАВИТЕЛЯ: ' + String(info.action).slice(0, 900),
      'ПРОМЕЖУТОК: ' + info.jump + '. НОВАЯ ДАТА: ' + info.newDate,
      block(/(РУКОВОДИТЕЛИ ДЕРЖАВ: .+)/, 600),
      block(/(СМЕРТИ ЛИДЕРОВ[^\n]+(\nДля держав[^\n]+)?)/, 600),
      // всё, что модуль армии дописал после служебного поля
      block(/"ref": "[a-z0-9-]+" — [^\n]*\n\n([\s\S]+)$/, 900),
      'Опиши реалистичные последствия приказа. Верни только JSON: "news_report" (репортаж 3–5 предложений), "narrative" (1–2 предложения для правителя), ' +
      '"events" (2–3 объекта {"text","type"}), "changes" (изменения treasury, military, stability, technology, prestige), "relations" (изменения отношений по названиям держав), ' +
      '"unrest_change" (от -30 до 30), "unrest_cause", "territory" (пусто, если земли не переходили), "map_markers", "image_prompt" (по-английски).' +
      (info.individual ? ' Изменения каждой державы пиши в "nations": {"Держава": {"changes": {}, "relations": {}}}.' : ''),
      NO_QUESTIONS + ' Пиши по-русски.'
    ];
    return parts.filter(Boolean).join('\n\n');
  }

  function turnSchema(individual) {
    var str = { type: 'string' }, int = { type: 'integer' };
    var changes = { type: 'object', properties: {}, additionalProperties: false };
    STATS.forEach(function (s) { changes.properties[s] = int; });
    var deltas = { type: 'object', additionalProperties: int };
    var schema = {
      type: 'object',
      properties: {
        news_report: str, narrative: str,
        events: { type: 'array', maxItems: 4, items: { type: 'object', properties: { text: str, type: str }, required: ['text', 'type'], additionalProperties: false } },
        changes: changes, relations: deltas, unrest_change: int, unrest_cause: str,
        territory: { type: 'array', maxItems: 6, items: { type: 'object', properties: { region: str, owner: str }, required: ['region', 'owner'], additionalProperties: false } },
        map_markers: { type: 'array', maxItems: 6, items: { type: 'object', properties: { type: str, target: str, toward: str, label: str }, required: ['type', 'target'], additionalProperties: false } },
        image_prompt: str
      },
      required: ['news_report', 'narrative', 'events', 'changes', 'relations', 'unrest_change', 'unrest_cause', 'territory', 'map_markers', 'image_prompt'],
      additionalProperties: false
    };
    if (individual) {
      schema.properties.nations = { type: 'object', additionalProperties: { type: 'object', properties: { changes: changes, relations: deltas }, required: ['changes', 'relations'] } };
      schema.required.push('nations');
    }
    return schema;
  }

  function parseJsonObject(raw) {
    var text = String(raw || '').replace(/<think>[\s\S]*?<\/think>/gi, '');
    var a = text.indexOf('{'), b = text.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    var chunk = text.slice(a, b + 1);
    var tries = [chunk, chunk.replace(/,\s*([}\]])/g, '$1')];
    for (var i = 0; i < tries.length; i++) {
      try { var v = JSON.parse(tries[i]); if (v && typeof v === 'object') return v; } catch (e) { /* следующий вариант */ }
    }
    return null;
  }

  // Приводит JSON модели к рабочему виду. Возвращает null, если в нём нет содержания.
  // Убирает предложения, которые просто повторяют приказ игрока.
  function dropOrderEcho(text, action) {
    return sentences(text).filter(function (s) { return !s.trim() || !echoes(s, action, 0.6); }).join('').trim();
  }

  function finishTurnJson(raw, prompt) {
    var v = parseJsonObject(raw);
    if (!v) return null;
    var order = parseTurn(prompt).action;
    function clean(s) { return dropOrderEcho(cleanReply(s), order); }
    v.news_report = clean(v.news_report);
    v.narrative = clean(v.narrative);
    if (v.news_report.length < 30) return null;
    if (!v.narrative) v.narrative = sentences(v.news_report)[0].trim();
    v.events = (Array.isArray(v.events) ? v.events : []).map(function (e) {
      return { text: stripQuestions(e && e.text || (typeof e === 'string' ? e : '')), type: e && e.type || 'general' };
    }).filter(function (e) { return e.text && !echoes(e.text, order, 0.6); });
    ['changes', 'relations'].forEach(function (k) {
      var src = v[k] && typeof v[k] === 'object' ? v[k] : {}, out = {};
      Object.keys(src).forEach(function (n) {
        var d = Number(src[n]);
        if (!isFinite(d) || !d) return;
        var limit = n === 'treasury' ? 3000 : 25;
        out[n] = Math.max(-limit, Math.min(limit, Math.round(d)));
      });
      v[k] = out;
    });
    if (v.unrest_cause) v.unrest_cause = stripQuestions(v.unrest_cause);
    ['intelligence_report'].forEach(function (k) { if (typeof v[k] === 'string') v[k] = stripQuestions(v[k]) || null; });
    var ref = parseTurn(prompt).ref;
    if (ref) v.ref = ref;
    return JSON.stringify(v);
  }

  /* --- упрощённый ход для слабых устройств: модель пишет только текст, цифры считает игра --- */
  // Пример про маяк не связан с обычными приказами: списанные из него фразы легко отсечь.
  var TURN_EXAMPLE = [
    'Дата: 1900-05. Приказ: «Починить старый маяк». Прошло: 1 год.',
    'ЗАГОЛОВОК: Маяк снова светит\nРЕПОРТАЖ: Смотрители зажгли огонь на обновлённой башне. Рыбаки выходят в море без прежней опаски. Казна оплатила новые линзы и каменную кладку.\nИТОГ: Побережье стало безопаснее, а порт принимает больше судов.'
  ];

  var TURN_FAILED = 'Модель не смогла описать этот ход, поэтому итоги посчитаны по правилам игры.';

  function turnTextMessages(prompt, mergeSystem) {
    var info = parseTurn(prompt);
    var system = 'Ты — летописец державы «' + (info.player || 'игроков') + '» в исторической стратегии. Пиши ярко, ясно и правдоподобно для эпохи. ' +
      'Опиши своими словами, что произошло после приказа, не переписывая сам приказ. ' +
      'Ответ состоит ровно из трёх строк: ЗАГОЛОВОК, РЕПОРТАЖ (3–4 предложения), ИТОГ (1 предложение правителю). ' + NO_QUESTIONS;
    var msgs = [
      { role: 'user', content: TURN_EXAMPLE[0] },
      { role: 'assistant', content: TURN_EXAMPLE[1] },
      { role: 'user', content: 'Дата: ' + info.date + '. Приказ: «' + String(info.action).slice(0, 500) + '». Прошло: ' + info.jump + '.' }
    ];
    return withSystem(system, msgs, mergeSystem);
  }

  var TOPICS = [
    [/войн|атак|напа[сд]|вторг|наступлен/, 'Держава вступает в полосу боёв', 'Эшелоны с войсками уходят к рубежам, а газеты печатают сводки с первых позиций.'],
    [/арм|войск|мобилиз|флот|оруж|оборон/, 'Армия получает подкрепление', 'На плацах идут учения, а оружейные мастерские работают в две смены.'],
    [/наук|технолог|исследов|образован|университет/, 'Учёные получают поддержку власти', 'Открываются новые лаборатории, и инженеры берутся за смелые проекты.'],
    [/реформ|социал|помощ|хлеб|амнист|налог/, 'Власть объявляет о переменах внутри страны', 'Указы зачитывают на площадях, а горожане оживлённо обсуждают новые порядки.'],
    [/союз|переговор|дипломат|пакт|конференц/, 'Дипломаты отправляются в путь', 'Послы везут предложения в чужие столицы и ведут долгие беседы за закрытыми дверями.'],
    [/эконом|завод|торгов|промышл|строи|дорог|хозяйств/, 'Хозяйство державы набирает ход', 'Строительные артели выходят на объекты, а купцы подсчитывают будущие прибыли.']
  ];
  function topicOf(action) {
    var t = String(action || '').toLowerCase();
    for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i][0].test(t)) return TOPICS[i];
    return [null, 'Приказ правительства исполняется', 'Ведомства развернули работу, и первые результаты уже заметны в столице и провинциях.'];
  }

  function actionEffects(action, relations) {
    var t = String(action || '').toLowerCase();
    var c = {}, unrest = 0, rel = {}, cause = 'спокойный ход дел';
    function add(k, v) { c[k] = (c[k] || 0) + v; }
    var war = /войн|атак|напа[сд]|вторг|захват|наступлен/.test(t) && !/пакт|ненападен|мир[ ,.]|перемири/.test(t);
    if (war) { add('military', -3); add('stability', -3); add('treasury', -500); unrest += 6; cause = 'тяготы военных действий'; }
    if (/арм|войск|мобилиз|флот|оруж|оборон/.test(t)) { add('military', 4); add('treasury', -300); }
    if (/эконом|завод|торгов|промышл|строи|дорог|хозяйств/.test(t)) { add('treasury', 300); add('stability', 1); }
    if (/наук|технолог|исследов|образован|университет/.test(t)) { add('technology', 3); add('treasury', -200); }
    if (/реформ|социал|помощ|хлеб|амнист|(сниз|уменьш)\S* налог/.test(t)) { add('stability', 3); add('treasury', -200); unrest -= 6; cause = 'народ одобряет заботу власти'; }
    if (/(повы|увелич|подня)\S* налог|репресс|расстрел|цензур/.test(t)) { add('treasury', 400); add('stability', -3); unrest += 8; cause = 'недовольство жёсткими мерами'; }
    if (/союз|переговор|дипломат|пакт|конференц/.test(t)) add('prestige', 2);
    if (!Object.keys(c).length) add('stability', 1);
    Object.keys(relations || {}).forEach(function (name) {
      var stem = name.toLowerCase().split(/[\s-]/)[0];
      stem = stem.length > 5 ? stem.slice(0, 5) : stem.slice(0, Math.max(3, stem.length - 1));
      if (t.indexOf(stem) < 0) return;
      if (war) rel[name] = -20;
      else if (/санкц|эмбарго|ультиматум|угро|разорва/.test(t)) rel[name] = -12;
      else if (/союз|торгов|пакт|переговор|дружб|помощ|сотрудни/.test(t)) rel[name] = 7;
    });
    return { changes: c, unrest: unrest, cause: cause, relations: rel };
  }

  function buildTextTurn(raw, prompt) {
    var info = parseTurn(prompt);
    var text = String(raw || '').replace(/\*\*/g, '');
    function field(name) {
      var m = text.match(new RegExp(name + '\\s*:\\s*([\\s\\S]*?)(?=\\n\\s*(?:ЗАГОЛОВОК|РЕПОРТАЖ|ИТОГ)\\s*:|$)', 'i'));
      return m ? m[1].trim() : '';
    }
    // оставляем только свои слова модели: без повтора приказа и без списанного примера
    function own(s) {
      return sentences(dropOrderEcho(s, info.action)).filter(function (x) { return !x.trim() || !copiesExample(x, TURN_EXAMPLE); }).join('').trim();
    }
    var headline = stripQuestions(field('ЗАГОЛОВОК')).replace(/[.«»"]+/g, '').slice(0, 110);
    if (headline && (echoes(headline, info.action, 0.6) || copiesExample(headline, TURN_EXAMPLE))) headline = '';
    var report = own(cleanReply(field('РЕПОРТАЖ') || text.replace(/(ЗАГОЛОВОК|ИТОГ)\s*:.*/gi, '').replace(/РЕПОРТАЖ\s*:/i, ''), { maxSentences: 6 }));
    var summary = own(cleanReply(field('ИТОГ'), { maxSentences: 2 }));
    var topic = topicOf(info.action);
    var written = isGoodReply(report);
    if (!written) report = topic[2] + ' Срок работ — ' + (info.jump || 'прошедшее время') + '. Соседние державы внимательно следят за происходящим.';
    if (!headline) headline = topic[1];
    if (!written) summary = TURN_FAILED;
    else if (!summary) summary = sentences(report)[0].trim();
    var fx = actionEffects(info.action, info.relations);
    var out = {
      news_report: report, narrative: summary,
      events: [{ text: headline, type: 'general' }],
      changes: fx.changes, relations: fx.relations,
      unrest_change: fx.unrest, unrest_cause: fx.cause,
      territory: [], map_markers: [], intelligence_report: null,
      image_prompt: 'historical painting, government officials and city crowd, dramatic light'
    };
    if (info.individual) {
      out.changes = {}; out.relations = {}; out.nations = {};
      info.nations.forEach(function (n) {
        var e = actionEffects(n.action, {});
        out.nations[n.name] = { changes: e.changes, relations: {}, unrest_change: e.unrest, unrest_cause: e.cause };
      });
    }
    if (info.ref) out.ref = info.ref;
    return JSON.stringify(out);
  }

  global.VestaraRoles = {
    countryRole: countryRole, advisorRole: advisorRole, advisorWorldContext: advisorWorldContext, secretRole: secretRole, askRole: askRole,
    toMessages: toMessages, withSystem: withSystem,
    stripQuestions: stripQuestions, cleanReply: cleanReply, isGoodReply: isGoodReply,
    finishReply: finishReply, bareMessages: bareMessages, echoes: echoes,
    isTurnPrompt: isTurnPrompt, parseTurn: parseTurn, compactTurnPrompt: compactTurnPrompt,
    turnSchema: turnSchema, parseJsonObject: parseJsonObject, finishTurnJson: finishTurnJson,
    turnTextMessages: turnTextMessages, buildTextTurn: buildTextTurn,
    NO_QUESTIONS: NO_QUESTIONS, TURN_FAILED: TURN_FAILED
  };
})(typeof window !== 'undefined' ? window : globalThis);