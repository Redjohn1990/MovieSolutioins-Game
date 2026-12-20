// ============================================================
// СИСТЕМА 5+ КОНТАКТНЫХ АНИМАЦИЙ НА КАЖДЫЙ ОБЪЕКТ (CONTACT FX)
// ИСКРЫ, ШЕСТЕРЁНКИ, ЛАЗЕРЫ, ПУЗЫРИ, СЕРДЕЧКИ, ПАР, ОТДАЧА СТАНЦИЙ
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var effects = [];      // Активные частицы / кольца / лучи / иконки (верхний слой)
  var floorDecals = [];  // Следы лапок Патрона и отметки на полу (нижний слой)
  var stationAnims = {}; // Анимация отдачи/вибрации/свечения/скан-луча конкретной станции

  var MAX_EFFECTS = 260;
  var MAX_DECALS = 60;

  function addFx(obj) {
    if (effects.length >= MAX_EFFECTS) effects.shift();
    effects.push(obj);
  }

  function pulseStation(stationId, opts) {
    if (!stationId) return;
    opts = opts || {};
    stationAnims[stationId] = {
      t: 0,
      dur: opts.dur || 0.55,
      bounce: opts.bounce != null ? opts.bounce : 2.6,
      shake: opts.shake || 0,
      glowColor: opts.glowColor || '#facc15',
      scanColor: opts.scanColor || null,
      flashColor: opts.flashColor || '#ffffff',
    };
  }

  function spawnRing(x, y, color, maxR, dur) {
    addFx({
      kind: 'ring', x: x, y: y, color: color,
      r: 2, maxR: maxR || 14, t: 0, dur: dur || 0.42,
    });
  }

  function spawnSparks(x, y, color, count, speed) {
    var n = count || 6;
    var sp = speed || 34;
    for (var i = 0; i < n; i++) {
      var a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.5;
      var v = sp * (0.55 + Math.random() * 0.7);
      addFx({
        kind: 'spark', x: x, y: y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 12,
        g: 68, color: color, size: Math.random() > 0.45 ? 2 : 1.5,
        t: 0, dur: 0.35 + Math.random() * 0.25,
      });
    }
  }

  function spawnSmoke(x, y, color, count) {
    var n = count || 4;
    for (var i = 0; i < n; i++) {
      addFx({
        kind: 'smoke',
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 4,
        vx: (Math.random() - 0.5) * 10,
        vy: -12 - Math.random() * 14,
        r: 2.2 + Math.random() * 1.5,
        color: color || 'rgba(226,232,240,0.75)',
        t: 0, dur: 0.65 + Math.random() * 0.35,
      });
    }
  }

  function spawnBubbles(x, y, count) {
    var n = count || 5;
    for (var i = 0; i < n; i++) {
      addFx({
        kind: 'bubble',
        x: x + (Math.random() - 0.5) * 12,
        y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 12,
        vy: -14 - Math.random() * 12,
        r: 1.8 + Math.random() * 1.6,
        t: 0, dur: 0.7 + Math.random() * 0.35,
      });
    }
  }

  function spawnWater(x, y, count) {
    var n = count || 6;
    for (var i = 0; i < n; i++) {
      var a = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      var v = 22 + Math.random() * 20;
      addFx({
        kind: 'water', x: x, y: y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 80,
        t: 0, dur: 0.42 + Math.random() * 0.2,
      });
    }
  }

  function spawnDust(x, y, count, color) {
    var n = count || 5;
    for (var i = 0; i < n; i++) {
      addFx({
        kind: 'dust',
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 4,
        vx: (Math.random() - 0.5) * 18,
        vy: -6 - Math.random() * 10,
        r: 1.5 + Math.random() * 1.5,
        color: color || 'rgba(203,213,225,0.6)',
        t: 0, dur: 0.42 + Math.random() * 0.25,
      });
    }
  }

  function spawnStars(x, y, color, count) {
    var n = count || 4;
    for (var i = 0; i < n; i++) {
      addFx({
        kind: 'star',
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 12,
        vx: (Math.random() - 0.5) * 10,
        vy: -14 - Math.random() * 10,
        color: color || '#fde047',
        t: 0, dur: 0.55 + Math.random() * 0.3,
      });
    }
  }

  function spawnHearts(x, y, count) {
    var n = count || 5;
    for (var i = 0; i < n; i++) {
      addFx({
        kind: 'heart',
        x: x + (Math.random() - 0.5) * 14,
        y: y - Math.random() * 6,
        vx: (Math.random() - 0.5) * 12,
        vy: -16 - Math.random() * 12,
        t: 0, dur: 0.8 + Math.random() * 0.35,
      });
    }
  }

  function spawnCoins(x, y, count) {
    var n = count || 5;
    for (var i = 0; i < n; i++) {
      addFx({
        kind: 'coin', x: x, y: y,
        vx: (Math.random() - 0.5) * 32,
        vy: -24 - Math.random() * 18,
        g: 75,
        t: 0, dur: 0.6 + Math.random() * 0.25,
      });
    }
  }

  function spawnGears(x, y, color, count) {
    var n = count || 3;
    for (var i = 0; i < n; i++) {
      addFx({
        kind: 'gear',
        x: x + (i - 1) * 7,
        y: y - 4 + (Math.random() - 0.5) * 6,
        vx: (i - 1) * 7,
        vy: -10 - Math.random() * 8,
        rot: Math.random() * Math.PI,
        rotSpeed: (i % 2 === 0 ? 1 : -1) * 7,
        color: color || '#cbd5e1',
        t: 0, dur: 0.65,
      });
    }
  }

  function spawnBolt(x, y, color) {
    addFx({
      kind: 'bolt', x: x, y: y,
      color: color || '#38bdf8',
      t: 0, dur: 0.34,
    });
  }

  function spawnLaser(x1, y1, x2, y2, color, dur) {
    addFx({
      kind: 'laser', x: x1, y: y1, x2: x2, y2: y2,
      color: color || '#4ade80',
      t: 0, dur: dur || 0.38,
    });
  }

  function spawnTape(x, y, color) {
    addFx({
      kind: 'tape', x: x, y: y,
      vx: (Math.random() - 0.5) * 16, vy: -18,
      color: color || '#facc15',
      t: 0, dur: 0.58,
    });
  }

  function spawnFlash(x, y, color, r) {
    addFx({
      kind: 'flash', x: x, y: y,
      color: color || '#ffffff', r: r || 13,
      t: 0, dur: 0.22,
    });
  }

  function spawnBadge(x, y, text, color) {
    if (!text) return;
    addFx({
      kind: 'badge', x: x, y: y, text: text,
      color: color || '#fde047',
      t: 0, dur: 0.95,
    });
  }

  function spawnConfetti(x, y, count) {
    var palette = ['#facc15', '#4ade80', '#38bdf8', '#f472b6', '#f97316'];
    var n = count || 8;
    for (var i = 0; i < n; i++) {
      addFx({
        kind: 'confetti', x: x, y: y,
        vx: (Math.random() - 0.5) * 44,
        vy: -24 - Math.random() * 22,
        g: 55,
        color: palette[i % palette.length],
        t: 0, dur: 0.75 + Math.random() * 0.35,
      });
    }
  }

  // ==================== 18 ПРЕСЕТОВ КОНТАКТНЫХ АНИМАЦИЙ (МИНИМУМ 5 ЭФФЕКТОВ НА КАЖДЫЙ!) ====================
  function trigger(kind, wx, wy, opts) {
    opts = opts || {};
    var sid = opts.stationId || null;
    var label = opts.label || '';

    switch (kind) {
      case 'RACK_PICK':
      case 'RACK_PLACE':
        // 1) Отдача полки + скан-луч, 2) Кольцо щелчка Pelican, 3) Металлические искры, 4) Пыль, 5) Ярлык
        pulseStation(sid, { bounce: kind === 'RACK_PICK' ? -2.2 : 2.4, glowColor: '#facc15', scanColor: '#38bdf8' });
        spawnRing(wx, wy, '#facc15', 13, 0.36);
        spawnSparks(wx, wy, '#fde047', 6, 30);
        spawnDust(wx, wy + 4, 4);
        spawnFlash(wx, wy, '#fef08a', 9);
        spawnBadge(wx, wy - 10, label || (kind === 'RACK_PICK' ? '📦 ВЗЯТО' : '📦 НА ПОЛКУ'), '#fde047');
        break;

      case 'PREP_TICK':
        // Живой цикл во время проверки: 1) Скан-луч, 2) Лазер к тест-мире, 3) Искры SDI, 4) Кольцо, 5) Вспышка
        pulseStation(sid, { bounce: 0.8, shake: 0.6, glowColor: '#38bdf8', scanColor: '#4ade80', dur: 0.35 });
        spawnLaser(wx, wy, wx + (Math.random() - 0.5) * 20, wy - 12, '#38bdf8', 0.28);
        spawnSparks(wx, wy, '#4ade80', 4, 24);
        spawnRing(wx, wy, '#38bdf8', 11, 0.3);
        spawnFlash(wx, wy, '#bae6fd', 8);
        break;

      case 'PREP_DONE':
        // Завершение препа: 1) Отскок стола, 2) Вспышка затвора, 3) Звёзды готовности, 4) Вылет цветного тейпа, 5) Кольцо + Бейдж
        pulseStation(sid, { bounce: 2.8, glowColor: '#4ade80', scanColor: '#4ade80', dur: 0.6 });
        spawnFlash(wx, wy, '#ffffff', 16);
        spawnStars(wx, wy, '#4ade80', 6);
        spawnTape(wx, wy - 4, opts.color || '#facc15');
        spawnRing(wx, wy, '#4ade80', 18, 0.48);
        spawnBadge(wx, wy - 12, label || '✅ SDI OK!', '#4ade80');
        break;

      case 'CHARGER_PLUG':
      case 'CHARGER_UNPLUG':
        // Зарядная стена: 1) Отдача, 2) Молния, 3) Искры клемм, 4) Голубое/зелёное кольцо, 5) Вспышка + Бейдж
        pulseStation(sid, { bounce: 2.2, glowColor: '#38bdf8', scanColor: '#4ade80' });
        spawnBolt(wx, wy - 4, '#facc15');
        spawnSparks(wx, wy, '#38bdf8', 7, 32);
        spawnRing(wx, wy, kind === 'CHARGER_PLUG' ? '#38bdf8' : '#4ade80', 13, 0.42);
        spawnFlash(wx, wy, '#7dd3fc', 10);
        spawnBadge(wx, wy - 12, label || (kind === 'CHARGER_PLUG' ? '⚡ ЗАРЯДКА' : '🔋 СНЯТО'), '#38bdf8');
        break;

      case 'ELECTRONICS_FIX':
        // PRO Service Электроника: 1) Вибрация верстака, 2) Искры паяльника, 3) Дым канифоли, 4) Молния SDI, 5) Звёзды + Кольцо
        pulseStation(sid, { bounce: 1.5, shake: 1.4, glowColor: '#f97316', scanColor: '#22c55e', dur: 0.6 });
        spawnSparks(wx, wy, '#fb923c', 9, 40);
        spawnSmoke(wx, wy - 3, 'rgba(203,213,225,0.75)', 4);
        spawnBolt(wx, wy - 5, '#4ade80');
        spawnRing(wx, wy, '#f97316', 16, 0.45);
        spawnStars(wx, wy, '#4ade80', 4);
        spawnBadge(wx, wy - 12, label || '⚡ SDI ПАЙКА', '#fb923c');
        break;

      case 'MECHANICS_FIX':
        // PRO Service Механика: 1) Вибрация тисков, 2) Вращающиеся шестерёнки, 3) Металлические искры, 4) Облачко смазки, 5) Кольцо + Звёзды
        pulseStation(sid, { bounce: 2.0, shake: 1.6, glowColor: '#38bdf8', dur: 0.6 });
        spawnGears(wx, wy - 4, '#cbd5e1', 3);
        spawnSparks(wx, wy, '#fde047', 7, 36);
        spawnSmoke(wx, wy, 'rgba(186,230,253,0.65)', 4);
        spawnRing(wx, wy, '#cbd5e1', 15, 0.44);
        spawnStars(wx, wy, '#facc15', 4);
        spawnBadge(wx, wy - 12, label || '🔧 МЕХАНИКА OK', '#e2e8f0');
        break;

      case 'OPTICS_CLEAN':
        // Кабинет оптика Александра: 1) Зелёный луч коллиматора, 2) Воздушный пшик груши, 3) Радужные искры стекла, 4) Звёзды чистоты, 5) Кольцо + Бейдж
        pulseStation(sid, { bounce: 1.8, glowColor: '#c084fc', scanColor: '#38bdf8', dur: 0.6 });
        spawnLaser(wx - 14, wy - 2, wx + 14, wy - 2, '#4ade80', 0.48);
        spawnSmoke(wx, wy, 'rgba(224,242,254,0.8)', 4);
        spawnSparks(wx, wy, '#c084fc', 7, 28);
        spawnStars(wx, wy, '#7dd3fc', 6);
        spawnRing(wx, wy, '#c084fc', 16, 0.46);
        spawnBadge(wx, wy - 12, label || '🔭 ЛИНЗА ИДЕАЛ', '#d8b4fe');
        break;

      case 'WASH_CLEAN':
        // Мойка и сушка: 1) Брызги воды, 2) Мыльные пузырьки, 3) Тёплый пар фена, 4) Покачивание, 5) Звёзды чистоты + Кольцо
        pulseStation(sid, { bounce: 1.8, shake: 1.0, glowColor: '#38bdf8', dur: 0.55 });
        spawnWater(wx, wy, 8);
        spawnBubbles(wx, wy - 2, 6);
        spawnSmoke(wx, wy - 4, 'rgba(240,249,255,0.75)', 4);
        spawnStars(wx, wy, '#38bdf8', 5);
        spawnRing(wx, wy, '#38bdf8', 15, 0.45);
        spawnBadge(wx, wy - 12, label || '💧 ЧИСТО И СУХО', '#7dd3fc');
        break;

      case 'SALES_CONTACT':
        // Стол / стеллаж Красножона: 1) Фотовспышка, 2) Золотые монеты, 3) Красное кольцо SALE, 4) Отскок стола, 5) Конфетти + Бейдж
        pulseStation(sid, { bounce: 2.6, shake: 1.2, glowColor: '#ef4444', flashColor: '#fef08a', dur: 0.55 });
        spawnFlash(wx, wy, '#ffffff', 18);
        spawnCoins(wx, wy - 4, 6);
        spawnRing(wx, wy, '#facc15', 16, 0.44);
        spawnConfetti(wx, wy - 4, 7);
        spawnBadge(wx, wy - 12, label || '💰 ПРОДАЖА!', '#facc15');
        break;

      case 'DOLLY_CONTACT':
        // Стенд Долли Макса: 1) Гидравлический пар, 2) Вращающиеся шестерёнки, 3) Искры фиксации, 4) Отскок стенда, 5) Кольцо + Звёзды
        pulseStation(sid, { bounce: 2.4, shake: 1.1, glowColor: '#f97316', dur: 0.55 });
        spawnSmoke(wx, wy + 2, 'rgba(226,232,240,0.75)', 5);
        spawnGears(wx, wy - 4, '#fb923c', 3);
        spawnSparks(wx, wy, '#facc15', 6, 32);
        spawnRing(wx, wy, '#f97316', 17, 0.46);
        spawnStars(wx, wy, '#fb923c', 4);
        spawnBadge(wx, wy - 12, label || '🛤️ DOLLY OK', '#fb923c');
        break;

      case 'DISPATCH_DELIVER':
        // Выдача клиенту (Рампа / Тест-рум / Павильон): 1) Вспышка, 2) Золотые монеты, 3) Конфетти, 4) Кольцо, 5) Звёзды + Бейдж
        pulseStation(sid, { bounce: 2.5, glowColor: '#4ade80', scanColor: '#facc15', dur: 0.6 });
        spawnFlash(wx, wy, '#fef08a', 17);
        spawnCoins(wx, wy - 4, 7);
        spawnConfetti(wx, wy - 6, 10);
        spawnRing(wx, wy, '#4ade80', 20, 0.52);
        spawnStars(wx, wy, '#fde047', 5);
        spawnBadge(wx, wy - 14, label || '🎬 ВЫДАНО!', '#4ade80');
        break;

      case 'RETURN_UNLOAD':
        // Разгрузка возврата на рампе: 1) Пыль, 2) Монеты, 3) Кольцо, 4) Искры ремней, 5) Звёзды + Бейдж
        spawnDust(wx, wy + 4, 6);
        spawnCoins(wx, wy - 4, 6);
        spawnRing(wx, wy, '#4ade80', 16, 0.45);
        spawnSparks(wx, wy, '#fde047', 6, 30);
        spawnStars(wx, wy, '#4ade80', 4);
        spawnBadge(wx, wy - 12, label || '📦 РАЗГРУЖЕНО!', '#4ade80');
        break;

      case 'CART_CONTACT':
        // Тележка Magliner: 1) Сцепное кольцо, 2) Пыль из-под колёс, 3) Металлические искры, 4) Вспышка, 5) Бейдж
        spawnRing(wx, wy, '#facc15', 14, 0.38);
        spawnDust(wx, wy + 5, 5);
        spawnSparks(wx, wy, '#cbd5e1', 5, 28);
        spawnFlash(wx, wy, '#fde047', 9);
        spawnBadge(wx, wy - 12, label || '🛒 MAGLINER', '#facc15');
        break;

      case 'OFFICE_CONTACT':
        // Стол Вити (Ноутбук / CCTV / Codex / Поставки): 1) Скан CCTV, 2) Отскок стола, 3) Цифровые искры, 4) Пар кофе, 5) Звёзды + Кольцо
        pulseStation(sid, { bounce: 2.0, glowColor: '#38bdf8', scanColor: '#38bdf8', dur: 0.55 });
        spawnRing(wx, wy, '#38bdf8', 16, 0.44);
        spawnSparks(wx, wy, '#7dd3fc', 7, 30);
        spawnSmoke(wx + 12, wy - 4, 'rgba(255,255,255,0.65)', 3);
        spawnStars(wx, wy, '#fde047', 4);
        spawnBadge(wx, wy - 12, label || '💻 MOVIE SOLUTIONS OS', '#7dd3fc');
        break;

      case 'GENERATOR_CONTACT':
        // Киногенератор MOVIE SOLUTIONS: 1) Сильная вибрация, 2) Клубы выхлопа, 3) Электродуги, 4) Ударное кольцо, 5) Вспышка + Искры
        pulseStation(sid, { bounce: 2.6, shake: 2.4, glowColor: '#f97316', flashColor: '#fde047', dur: 0.7 });
        spawnSmoke(wx - 10, wy - 12, 'rgba(148,163,184,0.8)', 7);
        spawnBolt(wx + 6, wy - 4, '#facc15');
        spawnRing(wx, wy, '#f97316', 22, 0.52);
        spawnSparks(wx, wy, '#fb923c', 10, 42);
        spawnFlash(wx, wy, '#fef08a', 18);
        spawnBadge(wx, wy - 14, label || '⚡ ГЕНЕРАТОР!', '#4ade80');
        break;

      case 'PRINTER_COLLECT':
      case 'PRINTER_DONE':
        // 3D-принтеры у Красножона: 1) Отскок столика, 2) Цветные частицы филамента, 3) Вспышка LED, 4) Кольцо, 5) Монеты / Звёзды
        pulseStation(sid, { bounce: 2.0, glowColor: opts.color || '#38bdf8', scanColor: opts.color || '#facc15', dur: 0.5 });
        spawnSparks(wx, wy, opts.color || '#facc15', 7, 28);
        spawnFlash(wx, wy, opts.color || '#7dd3fc', 11);
        spawnRing(wx, wy, opts.color || '#facc15', 14, 0.42);
        if (kind === 'PRINTER_COLLECT') {
          spawnCoins(wx, wy - 4, 6);
          spawnBadge(wx, wy - 12, label || '🖨️ +3D ДЕТАЛЬ!', '#4ade80');
        } else {
          spawnStars(wx, wy - 4, opts.color || '#fde047', 4);
        }
        break;

      case 'COFFEE_DRINK':
        // Кофемашина: 1) Пар эспрессо, 2) Брызги, 3) Звёзды бодрости, 4) Кольцо, 5) Отскок + Бейдж
        pulseStation(sid, { bounce: 2.0, glowColor: '#f59e0b', dur: 0.5 });
        spawnSmoke(wx, wy - 6, 'rgba(255,247,237,0.85)', 6);
        spawnSparks(wx, wy, '#f59e0b', 6, 26);
        spawnStars(wx, wy - 4, '#fde047', 5);
        spawnRing(wx, wy, '#f59e0b', 14, 0.44);
        spawnBadge(wx, wy - 12, label || '☕ ЭСПРЕССО!', '#fde047');
        break;

      case 'DOG_PET':
        // Собака Патрон: 1) Фонтан сердечек, 2) Золотые звёздочки, 3) Тёплое кольцо, 4) Пыль прыжка, 5) Вспышка + Бейдж
        spawnHearts(wx, wy - 4, 6);
        spawnStars(wx, wy - 2, '#facc15', 6);
        spawnRing(wx, wy + 2, '#f472b6', 17, 0.52);
        spawnDust(wx, wy + 6, 5, 'rgba(254,240,138,0.75)');
        spawnFlash(wx, wy, '#fbcfe8', 12);
        spawnBadge(wx, wy - 14, label || '🐾 Гав! ❤️', '#f472b6');
        break;

      case 'SOCIAL_TALK':
        // Общение между персонажами: 1) Кольцо дружбы, 2) Звёздочки, 3) Искры, 4) Вспышка, 5) Бейдж настроения
        spawnRing(wx, wy, '#fde047', 16, 0.46);
        spawnStars(wx, wy - 4, '#4ade80', 5);
        spawnSparks(wx, wy - 2, '#38bdf8', 6, 26);
        spawnFlash(wx, wy - 2, '#fef08a', 12);
        spawnBadge(wx, wy - 14, label || '💬 +НАСТРОЕНИЕ!', '#fde047');
        break;

      case 'SMOKE_BREAK':
        // Перекур на курилке MOVIE SOLUTIONS: 1) Сизый дымок, 2) Искры огонёчка, 3) Отскок курилки + Кольцо релакса, 4) Звёзды +30%, 5) Бейдж
        pulseStation(sid || 'smoke_zone', { bounce: 1.6, glowColor: '#38bdf8', dur: 0.55 });
        spawnSmoke(wx, wy - 6, 'rgba(203,213,225,0.78)', 6);
        spawnSparks(wx, wy - 2, '#f97316', 5, 22);
        spawnRing(wx, wy + 2, '#38bdf8', 16, 0.5);
        spawnStars(wx, wy - 4, '#4ade80', 5);
        spawnBadge(wx, wy - 14, label || '🚬 ПЕРЕКУР +30%!', '#7dd3fc');
        break;

      case 'HIGH_FIVE':
        // Дай пять / Подбодрить коллегу: 1) Яркая вспышка, 2) Искры, 3) Ударное кольцо, 4) Звёзды, 5) Бейдж
        spawnFlash(wx, wy - 4, '#fef08a', 16);
        spawnSparks(wx, wy - 4, '#facc15', 9, 38);
        spawnRing(wx, wy - 2, '#4ade80', 18, 0.44);
        spawnStars(wx, wy - 6, '#fde047', 5);
        spawnBadge(wx, wy - 16, label || '🤝 +30% БОДРОСТЬ!', '#4ade80');
        break;

      case 'NPC_CONTACT':
      default:
        // Контакт с NPC (Красножон / толчок): 1) Кольцо, 2) Искры, 3) Пыль, 4) Вспышка, 5) Звёзды
        spawnRing(wx, wy, '#f97316', 16, 0.42);
        spawnSparks(wx, wy, '#ef4444', 7, 36);
        spawnDust(wx, wy + 5, 5);
        spawnFlash(wx, wy, '#fecaca', 12);
        spawnStars(wx, wy - 4, '#facc15', 4);
        if (label) spawnBadge(wx, wy - 12, label, '#fca5a5');
        break;
    }
  }

  function spawnPaw(wx, wy) {
    if (floorDecals.length >= MAX_DECALS) floorDecals.shift();
    floorDecals.push({ x: wx, y: wy, t: 0, dur: 5.5 });
  }

  function spawnStepDust(wx, wy) {
    addFx({
      kind: 'dust', x: wx + (Math.random() - 0.5) * 4, y: wy + 1,
      vx: (Math.random() - 0.5) * 8, vy: -4 - Math.random() * 5,
      r: 1.4, color: 'rgba(203,213,225,0.45)', t: 0, dur: 0.3,
    });
  }

  function spawnFilamentSpark(wx, wy, color) {
    addFx({
      kind: 'spark', x: wx + (Math.random() - 0.5) * 5, y: wy,
      vx: (Math.random() - 0.5) * 14, vy: -8 - Math.random() * 10,
      g: 28, color: color || '#38bdf8', size: 1.3, t: 0, dur: 0.3,
    });
  }

  function update(dt) {
    for (var i = effects.length - 1; i >= 0; i--) {
      var e = effects[i];
      e.t += dt;
      if (e.t >= e.dur) { effects.splice(i, 1); continue; }
      if (e.vx) e.x += e.vx * dt;
      if (e.vy) e.y += e.vy * dt;
      if (e.g) e.vy += e.g * dt;
      if (e.rotSpeed) e.rot += e.rotSpeed * dt;
      if (e.kind === 'ring') {
        e.r = 2 + (e.maxR - 2) * (e.t / e.dur);
      }
    }

    for (var d = floorDecals.length - 1; d >= 0; d--) {
      floorDecals[d].t += dt;
      if (floorDecals[d].t >= floorDecals[d].dur) floorDecals.splice(d, 1);
    }

    Object.keys(stationAnims).forEach(function (sid) {
      var a = stationAnims[sid];
      a.t += dt;
      if (a.t >= a.dur) delete stationAnims[sid];
    });
  }

  function getStationAnim(stationId) {
    var a = stationAnims[stationId];
    if (!a) return null;
    var p = a.t / a.dur;
    var env = Math.sin(p * Math.PI);
    return {
      offsetY: -Math.sin(p * Math.PI * 2) * a.bounce * (1 - p),
      shakeX: a.shake ? Math.sin(p * 38) * a.shake * (1 - p) : 0,
      glowColor: a.glowColor,
      glowAlpha: env * 0.85,
      scanColor: a.scanColor,
      scanFrac: p,
      flashAlpha: p < 0.25 ? (1 - p / 0.25) * 0.55 : 0,
    };
  }

  function renderFloorDecals(g) {
    for (var i = 0; i < floorDecals.length; i++) {
      var p = floorDecals[i];
      var alpha = Math.max(0, 1 - p.t / p.dur) * 0.42;
      g.fillStyle = 'rgba(120, 53, 15, ' + alpha + ')';
      g.fillRect(Math.round(p.x - 1), Math.round(p.y), 2, 2);
      g.fillRect(Math.round(p.x - 2), Math.round(p.y - 1), 1, 1);
      g.fillRect(Math.round(p.x + 1), Math.round(p.y - 1), 1, 1);
    }
  }

  function render(g) {
    for (var i = 0; i < effects.length; i++) {
      var e = effects[i];
      if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) continue;
      var frac = e.dur > 0 ? (e.t / e.dur) : 1;
      var alpha = Math.max(0, Math.min(1, 1 - frac));
      g.save();
      try {
      g.globalAlpha = alpha;

      if (e.kind === 'ring') {
        var rr = Math.max(1, e.r || 1);
        g.strokeStyle = e.color;
        g.lineWidth = 1.2;
        g.beginPath();
        g.ellipse(e.x, e.y, rr, rr * 0.65, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (e.kind === 'spark' || e.kind === 'confetti') {
        g.fillStyle = e.color;
        g.fillRect(Math.round(e.x), Math.round(e.y), e.size || 2, e.size || 2);
      } else if (e.kind === 'smoke' || e.kind === 'dust') {
        g.fillStyle = e.color;
        var sr = Math.max(0.5, (e.r || 2) * (0.7 + frac * 0.9));
        g.beginPath();
        g.arc(e.x, e.y, sr, 0, Math.PI * 2);
        g.fill();
      } else if (e.kind === 'bubble') {
        var br = Math.max(0.5, e.r || 1.5);
        g.strokeStyle = '#bae6fd';
        g.lineWidth = 0.8;
        g.beginPath();
        g.arc(e.x, e.y, br, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = '#ffffff';
        g.fillRect(Math.round(e.x - br * 0.4), Math.round(e.y - br * 0.4), 1, 1);
      } else if (e.kind === 'water') {
        g.fillStyle = '#38bdf8';
        g.fillRect(Math.round(e.x), Math.round(e.y), 1.6, 2.4);
      } else if (e.kind === 'star') {
        g.fillStyle = e.color;
        var sx = Math.round(e.x), sy = Math.round(e.y);
        g.fillRect(sx - 2, sy, 5, 1);
        g.fillRect(sx, sy - 2, 1, 5);
        g.fillStyle = '#ffffff';
        g.fillRect(sx, sy, 1, 1);
      } else if (e.kind === 'heart') {
        var hx = Math.round(e.x), hy = Math.round(e.y);
        g.fillStyle = '#f43f5e';
        g.fillRect(hx - 2, hy - 1, 2, 2);
        g.fillRect(hx + 1, hy - 1, 2, 2);
        g.fillRect(hx - 1, hy, 3, 2);
        g.fillRect(hx, hy + 2, 1, 1);
        g.fillStyle = '#fda4af';
        g.fillRect(hx - 2, hy - 1, 1, 1);
      } else if (e.kind === 'coin') {
        var cx = Math.round(e.x), cy = Math.round(e.y);
        g.fillStyle = '#b45309';
        g.fillRect(cx - 2, cy - 2, 4, 4);
        g.fillStyle = '#facc15';
        g.fillRect(cx - 1, cy - 1, 2, 2);
      } else if (e.kind === 'gear') {
        g.translate(e.x, e.y);
        g.rotate(e.rot || 0);
        g.fillStyle = e.color;
        g.fillRect(-2.5, -1, 5, 2);
        g.fillRect(-1, -2.5, 2, 5);
        g.fillStyle = '#0f172a';
        g.fillRect(-0.8, -0.8, 1.6, 1.6);
      } else if (e.kind === 'bolt') {
        g.strokeStyle = e.color;
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(e.x + 2, e.y - 6);
        g.lineTo(e.x - 2, e.y - 1);
        g.lineTo(e.x + 2, e.y);
        g.lineTo(e.x - 2, e.y + 6);
        g.stroke();
      } else if (e.kind === 'laser') {
        g.strokeStyle = e.color;
        g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(e.x, e.y);
        g.lineTo(e.x2, e.y2);
        g.stroke();
      } else if (e.kind === 'tape') {
        g.fillStyle = e.color;
        g.fillRect(Math.round(e.x - 3), Math.round(e.y - 1), 6, 2);
        g.fillStyle = 'rgba(255,255,255,0.5)';
        g.fillRect(Math.round(e.x - 2), Math.round(e.y - 1), 2, 1);
      } else if (e.kind === 'flash') {
        var fr = Math.max(2, e.r || 8);
        var grad = g.createRadialGradient(e.x, e.y, 1, e.x, e.y, fr);
        grad.addColorStop(0, e.color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(e.x, e.y, fr, 0, Math.PI * 2);
        g.fill();
      } else if (e.kind === 'badge') {
        g.font = 'bold 4.5px monospace';
        g.textAlign = 'center';
        var by = e.y - frac * 12;
        g.fillStyle = 'rgba(15,20,30,0.85)';
        g.fillText(e.text, e.x + 0.5, by + 0.5);
        g.fillStyle = e.color;
        g.fillText(e.text, e.x, by);
      }
      } finally {
        g.restore();
      }
    }
  }

  CS.FX = {
    trigger: trigger,
    spawnPaw: spawnPaw,
    spawnStepDust: spawnStepDust,
    spawnFilamentSpark: spawnFilamentSpark,
    update: update,
    getStationAnim: getStationAnim,
    renderFloorDecals: renderFloorDecals,
    render: render,
    getCount: function () { return effects.length; },
  };
})(window.CinemaSim);
