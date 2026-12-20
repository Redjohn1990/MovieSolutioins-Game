// ============================================================
// ЭРГОНОМИЧНАЯ КАРТА MOVIE SOLUTIONS RENTAL (72×44 — HUB-AND-SPOKE U-FLOW)
// Склад №1 + Оптика рядом, Склад №2, Склад №3 (Долли),
// Центральный Преп-конвейер, Battery Wall, Офис Вити, PRO Service,
// Приёмка Starwagen, 3 Тест-комнаты, Большой Павильон, 10 Гаджетов персонала
// и 3 докупаемых южных ангара (Склады №4–№6).
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var W = CS.MAP_W; // 72
  var H = CS.MAP_H; // 44
  var T = CS.TILE_SIZE;

  var FLOOR = {
    CONCRETE:     0,
    CARPET:       1,
    PAVING:       2,
    ASPHALT:      3,
    HAZARD:       4,
    WALL_TOP:     5,
    WALL_MID:     6,
    WOOD:         7,
    DOOR_MAT:     8,
    OPTICS_LAB:   9,
    DOLLY_PAD:    10,
    SALES_RUG:    11,
    TEST_CARPET:  12,
    PAVILION:     13,
    CYC_WHITE:    14,
    PRO_SERVICE:  15,
    CLIENT_HALL:  16,
    TOILET_TILE:  17,
  };
  CS.FLOOR = FLOOR;

  var tiles = [];
  var solid = [];
  var stations = [];
  var stationMap = {};
  var zoneLabels = [];

  function fillRect(x1, y1, x2, y2, type, isSolid) {
    for (var y = y1; y <= y2; y++) {
      for (var x = x1; x <= x2; x++) {
        if (x >= 0 && x < W && y >= 0 && y < H) {
          tiles[y][x] = type;
          solid[y][x] = !!isSolid;
        }
      }
    }
  }

  function addStation(st) {
    st.tw = st.tw || 1;
    st.th = st.th || 1;
    st.solid = st.solid !== false;
    st.baseTx = st.tx;
    st.baseTy = st.ty;
    st.baseTw = st.tw;
    st.baseTh = st.th;
    st.baseCapacity = st.capacity || 1;
    st.baseCategory = st.category || null;
    st.baseInteractTx = st.interactTx;
    st.baseInteractTy = st.interactTy;
    st.level = st.level || 1;
    stations.push(st);
    stationMap[st.id] = st;
    return st;
  }

  function isStationVisible(st, upgrades) {
    if (!st) return false;
    var s = CS.State && CS.State.data;
    if (st.requiresWarehouse) {
      if (!s || !s.unlockedWarehouses || !s.unlockedWarehouses[st.requiresWarehouse]) return false;
    }
    if (st.requiresCrewUpgrade) {
      var req = st.requiresCrewUpgrade;
      var curLvl = (CS.State && CS.State.getCrewUpgradeLevel)
        ? CS.State.getCrewUpgradeLevel(req.crewId)
        : ((s && s.crewUpgrades && s.crewUpgrades[req.crewId]) || 1);
      if (curLvl < (req.minLevel || 2)) return false;
    }
    if (st.requiresUpgrade) {
      var upg = upgrades || (s && s.upgrades) || {};
      if (!upg[st.requiresUpgrade]) return false;
    }
    if (s && s.startMode === 'scratch') {
      if (st.type === 'RACK' && !st.requiresWarehouse && !st.requiresUpgrade && !st.isCustom) {
        if (!s.unlockedRacks || !s.unlockedRacks[st.id]) return false;
      }
      if (CS.State && CS.State.isStationTypeLockedByScratch && CS.State.isStationTypeLockedByScratch(st.type)) {
        return false;
      }
    }
    return true;
  }

  function rebuildSolidFromTilesAndStations() {
    var s = CS.State && CS.State.data;
    var upgrades = (s && s.upgrades) || {};
    var uw = (s && s.unlockedWarehouses) || {};

    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var fl = tiles[y][x];
        solid[y][x] = (fl === FLOOR.WALL_TOP || fl === FLOOR.WALL_MID);
      }
    }

    // Южные ворота и проходы между докупаемыми складами №4, №5, №6 (y=34..42)
    if (uw.wh4) {
      fillRect(10, 34, 13, 34, FLOOR.DOOR_MAT, false);
    } else {
      fillRect(10, 34, 13, 34, FLOOR.WALL_MID, true);
      fillRect(1, 35, 23, 42, FLOOR.CONCRETE, true);
    }
    if (uw.wh5) {
      fillRect(34, 34, 37, 34, FLOOR.DOOR_MAT, false);
    } else {
      fillRect(34, 34, 37, 34, FLOOR.WALL_MID, true);
      fillRect(25, 35, 47, 42, FLOOR.CONCRETE, true);
    }
    if (uw.wh6) {
      fillRect(58, 34, 61, 34, FLOOR.DOOR_MAT, false);
    } else {
      fillRect(58, 34, 61, 34, FLOOR.WALL_MID, true);
      fillRect(49, 35, 70, 42, FLOOR.CONCRETE, true);
    }

    // Проходы между смежными открытыми южными ангарами
    if (uw.wh4 && uw.wh5) {
      fillRect(24, 38, 24, 39, FLOOR.DOOR_MAT, false);
    } else {
      fillRect(24, 38, 24, 39, FLOOR.WALL_MID, true);
    }
    if (uw.wh5 && uw.wh6) {
      fillRect(48, 38, 48, 39, FLOOR.DOOR_MAT, false);
    } else {
      fillRect(48, 38, 48, 39, FLOOR.WALL_MID, true);
    }

    stations.forEach(function (st) {
      if (!st.solid) return;
      if (!isStationVisible(st, upgrades)) return;
      for (var sy = st.ty; sy < st.ty + st.th; sy++) {
        for (var sx = st.tx; sx < st.tx + st.tw; sx++) {
          if (sx >= 0 && sx < W && sy >= 0 && sy < H) {
            solid[sy][sx] = true;
          }
        }
      }
    });
  }

  function computeInteractTile(st) {
    var midX = Math.floor(st.tx + st.tw / 2);
    var cand = [
      { tx: midX, ty: st.ty + st.th },
      { tx: midX, ty: st.ty - 1 },
      { tx: st.tx - 1, ty: st.ty },
      { tx: st.tx + st.tw, ty: st.ty },
    ];
    for (var i = 0; i < cand.length; i++) {
      var cx = cand[i].tx, cy = cand[i].ty;
      if (cx >= 1 && cx < W - 1 && cy >= 2 && cy < H - 1) {
        var fl = tiles[cy][cx];
        if (fl !== FLOOR.WALL_TOP && fl !== FLOOR.WALL_MID) {
          return { tx: cx, ty: cy };
        }
      }
    }
    return { tx: midX, ty: Math.min(H - 2, st.ty + st.th) };
  }

  function buildZoneLabels() {
    zoneLabels = [
      { text: 'СКЛАД №1 • КАМЕРЫ И ОПТИКА',           tx: 11.5, ty: 1.55, color: '#f8fafc', bg: 'rgba(15,23,42,0.88)',   accent: '#38bdf8' },
      { text: '🔬 ОПТИЧЕСКАЯ ЛАБОРАТОРИЯ',             tx: 6.5,  ty: 7.95, color: '#e9d5ff', bg: 'rgba(59,7,100,0.88)',   accent: '#c084fc' },
      { text: 'СКЛАД №2 • МОНИТОРЫ И РИГИ',            tx: 18.5, ty: 7.45, color: '#fef08a', bg: 'rgba(30,41,59,0.88)',   accent: '#facc15' },
      { text: 'СКЛАД №3 • ДОЛЛИ И ГРИП (МАКС)',        tx: 9.8,  ty: 13.45, color: '#fed7aa', bg: 'rgba(67,20,7,0.88)',   accent: '#fb923c' },
      { text: '⚡ BATTERY WALL • ЗАРЯДКИ',             tx: 32.0, ty: 1.55, color: '#bbf7d0', bg: 'rgba(6,78,59,0.88)',    accent: '#4ade80' },
      { text: '👔 ОФИС ВИТИ • CCTV',                   tx: 44.5, ty: 1.55, color: '#fef08a', bg: 'rgba(69,26,3,0.88)',    accent: '#f59e0b' },
      { text: '📱 ПРОДАЖИ И 3D-ПРИНТЕРЫ',              tx: 35.0, ty: 4.15, color: '#fecaca', bg: 'rgba(127,29,29,0.88)',  accent: '#ef4444' },
      { text: '🔧 ЦЕНТРАЛЬНЫЙ ПРЕП И МОЙКА',           tx: 36.5, ty: 9.05, color: '#a5f3fc', bg: 'rgba(8,51,68,0.88)',    accent: '#22d3ee' },
      { text: '⚡ PRO SERVICE (ЭЛЕКТР./МЕХ.)',         tx: 55.5, ty: 1.55, color: '#fed7aa', bg: 'rgba(124,45,18,0.88)',  accent: '#f97316' },
      { text: '🚻 WC / КОФЕ',                          tx: 67.0, ty: 1.55, color: '#bae6fd', bg: 'rgba(12,74,110,0.88)',  accent: '#38bdf8' },
      { text: '📥 ПРИЁМКА И ВОЗВРАТЫ',                 tx: 59.5, ty: 9.05, color: '#bbf7d0', bg: 'rgba(20,83,45,0.88)',   accent: '#4ade80' },
      { text: '🛋️ РАЗДЕВАЛКА КЛАДОВЩИКОВ',             tx: 45.5, ty: 15.1, color: '#fde68a', bg: 'rgba(69,26,3,0.90)',    accent: '#f59e0b' },
      { text: '🎥 ТЕСТ-КОМНАТЫ №1–№3 (1AC)',           tx: 12.5, ty: 18.5, color: '#bfdbfe', bg: 'rgba(30,58,138,0.88)',  accent: '#60a5fa' },
      { text: '🎬 БОЛЬШОЙ КИНОПАВИЛЬОН (ЦИКЛОРАМА)',   tx: 13.5, ty: 24.5, color: '#e9d5ff', bg: 'rgba(46,16,101,0.90)',  accent: '#a855f7' },
      { text: '🍽️ КЕЙТЕРИНГ ПАВИЛЬОНА',                tx: 24.0, ty: 30.8, color: '#bbf7d0', bg: 'rgba(6,78,59,0.92)',    accent: '#10b981' },
      { text: '🚐 РАМПА STARWAGEN • ВЫДАЧА / ВОЗВРАТ', tx: 42.0, ty: 18.5, color: '#fef08a', bg: 'rgba(15,23,42,0.90)',   accent: '#facc15' },
      { text: '⛽ ГЕНЕРАТОР / 🚬 КУРИЛКА',             tx: 63.5, ty: 18.5, color: '#fed7aa', bg: 'rgba(67,20,7,0.88)',    accent: '#f97316' },
    ];
    var uw = (CS.State && CS.State.data && CS.State.data.unlockedWarehouses) || {};
    (CS.EXTRA_WAREHOUSES || []).forEach(function (wh) {
      var opened = !!uw[wh.id];
      zoneLabels.push({
        text: (opened ? '✓ ' : '🔒 ') + wh.shortName.toUpperCase() + (opened ? ' (ОТКРЫТ)' : ' • МАГАЗИН'),
        tx: wh.labelPos.tx,
        ty: wh.labelPos.ty,
        color: opened ? '#86efac' : '#fde047',
        bg: opened ? 'rgba(6,78,59,0.88)' : 'rgba(30,41,59,0.9)',
        accent: opened ? '#22c55e' : '#eab308',
      });
    });
  }

  function init() {
    tiles = [];
    solid = [];
    stations = [];
    stationMap = {};

    for (var y = 0; y < H; y++) {
      tiles[y] = [];
      solid[y] = [];
      for (var x = 0; x < W; x++) {
        tiles[y][x] = FLOOR.CONCRETE;
        solid[y][x] = false;
      }
    }

    // ==================== НАРУЖНЫЕ СТЕНЫ (72×44) ====================
    fillRect(0, 0, W - 1, 0, FLOOR.WALL_TOP, true);
    fillRect(0, 1, W - 1, 1, FLOOR.WALL_MID, true);
    fillRect(0, 0, 0, H - 1, FLOOR.WALL_TOP, true);
    fillRect(W - 1, 0, W - 1, H - 1, FLOOR.WALL_TOP, true);
    fillRect(0, H - 1, W - 1, H - 1, FLOOR.WALL_TOP, true);

    // ==================== ЗОНИРОВАНИЕ ПОЛОВ ОСНОВНОГО ЗАЛА (y=2..17) ====================
    // Оптическая лаборатория (прямо под стеллажами оптики!)
    fillRect(1, 8, 12, 13, FLOOR.OPTICS_LAB, false);
    // Склад №3 — Долли и Грип (внизу слева с прямым выкатом к Рампе и Павильону!)
    fillRect(1, 14, 15, 17, FLOOR.DOLLY_PAD, false);
    // Офис Вити (тёплый дубовый паркет с обзором всего центрального хаба)
    fillRect(42, 2, 47, 7, FLOOR.WOOD, false);
    // Уголок продаж Красножона и 3D-принтеров
    fillRect(28, 5, 40, 8, FLOOR.SALES_RUG, false);
    // Цех PRO Service (Электроника + Механика)
    fillRect(49, 2, 62, 7, FLOOR.PRO_SERVICE, false);
    // Санузел (WC)
    fillRect(64, 2, 70, 6, FLOOR.TOILET_TILE, false);
    // Раздевалка для кладовщиков (кровать с TV/пивом для ночной смены Лёши + шкафчики для переодевания)
    fillRect(43, 15, 48, 17, FLOOR.WOOD, false);

    // ==================== ВНУТРЕННИЕ ПЕРЕГОРОДКИ С ШИРОКИМИ ПРОЁМАМИ ====================
    // Оптическая лаборатория: северная стена с широким 5-тайловым проёмом x=4..8 прямо к стеллажам линз!
    fillRect(1, 8, 3, 8, FLOOR.WALL_MID, true);
    fillRect(9, 8, 12, 8, FLOOR.WALL_MID, true);
    fillRect(13, 8, 13, 11, FLOOR.WALL_MID, true); // восточный открытый проход y=12..13

    // PRO Service: стена x=48 (y=2..7), южная стена y=8 с широким 4-тайловым проёмом x=52..55
    fillRect(48, 2, 48, 7, FLOOR.WALL_MID, true);
    fillRect(48, 8, 51, 8, FLOOR.WALL_MID, true);
    fillRect(52, 8, 55, 8, FLOOR.DOOR_MAT, false);
    fillRect(56, 8, 62, 8, FLOOR.WALL_MID, true);

    // Санузел WC: стена x=63 (y=2..7), южная стена y=7 с широким 4-тайловым проёмом x=65..68
    fillRect(63, 2, 63, 7, FLOOR.WALL_MID, true);
    fillRect(63, 7, 64, 7, FLOOR.WALL_MID, true);
    fillRect(65, 7, 68, 7, FLOOR.DOOR_MAT, false);
    fillRect(69, 7, 70, 7, FLOOR.WALL_MID, true);

    // ==================== ГЛАВНАЯ ЮЖНАЯ СТЕНА ОСНОВНОГО СКЛАДА (y=18) ====================
    fillRect(1, 18, W - 2, 18, FLOOR.WALL_MID, true);
    // Проём 1: 4-тайловый широкий вход в Клиентский холл / Тест-комнаты / Павильон!
    fillRect(23, 18, 26, 18, FLOOR.DOOR_MAT, false);
    // Проём 2: 8-тайловые ворота ВЫДАЧИ Starwagen!
    fillRect(29, 18, 36, 18, FLOOR.DOOR_MAT, false);
    // Проём 3: 8-тайловые ворота ПРИЁМКИ / ВОЗВРАТОВ!
    fillRect(50, 18, 57, 18, FLOOR.DOOR_MAT, false);

    // ==================== ТЕСТОВЫЕ КОМНАТЫ №1–№3 + КЛИЕНТСКИЙ ХОЛЛ (x=1..26, y=19..23) ====================
    fillRect(1, 19, 23, 23, FLOOR.TEST_CARPET, false);
    fillRect(24, 19, 26, 23, FLOOR.CLIENT_HALL, false);
    // Перегородки между 3 тест-комнатами (свободный 3-тайловый коридор y=21..23!)
    fillRect(8, 19, 8, 20, FLOOR.WALL_MID, true);
    fillRect(16, 19, 16, 20, FLOOR.WALL_MID, true);

    // ==================== БОЛЬШОЙ КИНОПАВИЛЬОН (x=1..26, y=24..33) ====================
    fillRect(1, 24, 26, 24, FLOOR.WALL_MID, true);
    fillRect(11, 24, 14, 24, FLOOR.DOOR_MAT, false); // Главный 4-тайловый вход из Тест-комнат
    fillRect(23, 24, 25, 24, FLOOR.DOOR_MAT, false); // Правый 3-тайловый вход из Клиентского холла

    fillRect(1, 25, 26, 33, FLOOR.PAVILION, false);
    fillRect(2, 26, 9, 32, FLOOR.CYC_WHITE, false); // Белая кино-циклорама
    // Зона Кейтеринга возле Павильона (тёплый деревянный пол кафе)
    fillRect(22, 31, 26, 33, FLOOR.WOOD, false);

    // Вертикальная стена x=27 между Студийным крылом (Тест-румы + Павильон) и Двором Рампы
    fillRect(27, 19, 27, 33, FLOOR.WALL_MID, true);
    fillRect(27, 21, 27, 22, FLOOR.DOOR_MAT, false); // Прямой вход с Рампы в Тест-румы!
    fillRect(27, 27, 27, 29, FLOOR.DOOR_MAT, false); // Прямые 3-тайловые ворота завоза Долли в Павильон!

    // ==================== РАМПА STARWAGEN И ВНЕШНИЙ ДВОР (x=28..70, y=19..33) ====================
    fillRect(28, 19, 70, 22, FLOOR.PAVING, false);
    fillRect(29, 19, 52, 20, FLOOR.HAZARD, false);  // Разметка зоны погрузки Starwagen
    fillRect(28, 23, 70, 33, FLOOR.ASPHALT, false); // Асфальт парковки бусов

    // ==================== ЮЖНЫЕ ДОКУПАЕМЫЕ АНГАРЫ №4–№6 (y=34..42) ====================
    fillRect(1, 34, W - 2, 34, FLOOR.WALL_MID, true);
    fillRect(1, 35, 23, 42, FLOOR.CONCRETE, false);
    fillRect(24, 35, 24, 42, FLOOR.WALL_MID, true);
    fillRect(25, 35, 47, 42, FLOOR.CONCRETE, false);
    fillRect(48, 35, 48, 42, FLOOR.WALL_MID, true);
    fillRect(49, 35, 70, 42, FLOOR.CONCRETE, false);

    // =========================================================================
    // СТАНЦИИ И СТЕЛЛАЖИ (СБАЛАНСИРОВАННЫЙ U-FLOW МАРШРУТ БЕЗ ЗАТОРОВ!)
    // =========================================================================

    // --- СКЛАД №1: КАМЕРЫ, ОПТИКА, ФОКУСЫ, RONIN, CODEX ---
    addStation({ id: 'rack_cameras_1', type: 'RACK', category: 'CAMERA', name: 'Камеры #1 (ARRI/RED)',     tx: 2,  ty: 2, tw: 5, th: 1, capacity: 70, interactTx: 4,  interactTy: 3 });
    addStation({ id: 'rack_cameras_2', type: 'RACK', category: 'CAMERA', name: 'Камеры #2 (Sony/Phantom)', tx: 8,  ty: 2, tw: 5, th: 1, capacity: 70, interactTx: 10, interactTy: 3 });
    addStation({ id: 'rack_lenses_1',  type: 'RACK', category: 'LENS',   name: 'Оптика #1 (Cooke/Master)', tx: 14, ty: 2, tw: 5, th: 1, capacity: 70, interactTx: 16, interactTy: 3 });

    addStation({ id: 'rack_lenses_2',  type: 'RACK', category: 'LENS',   name: 'Оптика #2 (Zeiss/Zoom)',   tx: 2,  ty: 5, tw: 5, th: 1, capacity: 70, interactTx: 4,  interactTy: 6 });
    addStation({ id: 'rack_focus',     type: 'RACK', category: 'FOCUS',  name: 'Радиофокусы (Hi-5/M)',     tx: 8,  ty: 5, tw: 4, th: 1, capacity: 60, interactTx: 10, interactTy: 6 });
    addStation({ id: 'rack_ronin',     type: 'RACK', category: 'RONIN',  name: 'Ronin 2 / MoVI / SRH-3',   tx: 13, ty: 5, tw: 4, th: 1, capacity: 60, interactTx: 15, interactTy: 6 });
    addStation({ id: 'rack_media',     type: 'RACK', category: 'MEDIA',  name: 'Codex / CFexpress',        tx: 18, ty: 5, tw: 4, th: 1, capacity: 60, interactTx: 20, interactTy: 6 });

    // --- ОПТИЧЕСКАЯ ЛАБОРАТОРИЯ (ПРЯМО ПОД СТЕЛЛАЖАМИ ОПТИКИ!) ---
    addStation({ id: 'service_optics',   type: 'OPTICS',      name: 'Кабинет Оптики #1 (Александр)', tx: 2,  ty: 9, tw: 3, th: 2, capacity: 1, interactTx: 3,  interactTy: 11 });
    addStation({ id: 'service_optics_2', type: 'OPTICS',      name: 'Кабинет Оптики #2 (Козлов)',    tx: 6,  ty: 9, tw: 3, th: 2, capacity: 1, interactTx: 7,  interactTy: 11 });
    addStation({ id: 'warehouse1_drop',  type: 'OPTICS_DROP', name: 'Чистая оптика (На разнос)',     tx: 10, ty: 9, tw: 2, th: 2, capacity: 24, interactTx: 10, interactTy: 11 });

    // --- СКЛАД №2: МОНИТОРЫ, ХЕНДХЕЛДЫ, ИЗИРИГИ, МЭТБОКСЫ, VIP ---
    addStation({ id: 'rack_monitors', type: 'RACK', category: 'MONITOR',  name: 'Teradek / Мониторы', tx: 14, ty: 8,  tw: 4, th: 1, capacity: 65, interactTx: 16, interactTy: 9 });
    addStation({ id: 'rack_handheld', type: 'RACK', category: 'HANDHELD', name: 'Хендхелды ARRI',     tx: 19, ty: 8,  tw: 4, th: 1, capacity: 65, interactTx: 20, interactTy: 9 });
    addStation({ id: 'rack_easyrig',  type: 'RACK', category: 'EASYRIG',  name: 'Изириги / ReadyRig', tx: 14, ty: 11, tw: 4, th: 1, capacity: 65, interactTx: 16, interactTy: 12 });
    addStation({ id: 'rack_mattebox', type: 'RACK', category: 'MATTEBOX', name: 'Мэтбоксы / Фильтры', tx: 19, ty: 11, tw: 4, th: 1, capacity: 65, interactTx: 20, interactTy: 12 });
    addStation({ id: 'rack_vip',      type: 'RACK', category: 'ANY',      name: 'VIP-стеллаж (+150)', tx: 17, ty: 14, tw: 5, th: 1, capacity: 150, requiresUpgrade: 'warehouse_expansion', interactTx: 19, interactTy: 15 });

    // --- СКЛАД №3: ГОЛОВЫ, ШТАТИВЫ И ДОЛЛИ (МАКС) ---
    addStation({ id: 'rack_grip', type: 'RACK',      category: 'GRIP',  name: 'Головы / Штативы',       tx: 2, ty: 14, tw: 4, th: 1, capacity: 70, interactTx: 4, interactTy: 15 });
    addStation({ id: 'dolly_bay', type: 'DOLLY_BAY', category: 'DOLLY', name: 'Стенд Долли / Рельсы',   tx: 7, ty: 14, tw: 5, th: 2, capacity: 45, interactTx: 9, interactTy: 16 });

    // --- ЦЕНТРАЛЬНЫЙ BATTERY WALL (V/B-MOUNT — НАД ПРЕПОМ И ВЫДАЧЕЙ!) ---
    var chargerXs = [25, 26, 27, 28, 30, 31, 32, 33];
    for (var ci = 0; ci < chargerXs.length; ci++) {
      addStation({ id: 'charger_' + (ci + 1), type: 'CHARGER', name: 'Зарядка #' + (ci + 1), tx: chargerXs[ci], ty: 2, tw: 1, th: 1, capacity: 1, interactTx: chargerXs[ci], interactTy: 3 });
    }
    addStation({ id: 'upgrade_fast_chargers', type: 'UPGRADE_PROP', upgradeId: 'fast_chargers', name: 'Блок 6A TURBO', tx: 29, ty: 2, tw: 1, th: 1, capacity: 0, requiresUpgrade: 'fast_chargers', interactTx: 29, interactTy: 3 });
    addStation({ id: 'rack_battery',          type: 'RACK', category: 'BATTERY', name: 'Батареи V/B-Mount', tx: 35, ty: 2, tw: 4, th: 1, capacity: 80, interactTx: 37, interactTy: 3 });
    addStation({ id: 'upgrade_patriot_robot', type: 'UPGRADE_PROP', upgradeId: 'patriot_robot', name: 'Док MS-X1', tx: 40, ty: 2, tw: 1, th: 1, capacity: 0, requiresUpgrade: 'patriot_robot', interactTx: 40, interactTy: 3 });

    // --- ОФИС ВИТИ (CCTV + ПЛАНШЕТ + КОФЕМАШИНА) ---
    addStation({ id: 'office_pc',      type: 'OFFICE', name: 'Стол Вити (CCTV + MOVIE SOLUTIONS OS)', tx: 43, ty: 3, tw: 3, th: 2, capacity: 0, interactTx: 44, interactTy: 5 });
    addStation({ id: 'coffee_machine', type: 'COFFEE', name: 'Кофемашина (Бафф +35%)',        tx: 46, ty: 3, tw: 1, th: 1, capacity: 0, requiresUpgrade: 'crew_coffee', interactTx: 46, interactTy: 4 });

    // --- ОТДЕЛ ПРОДАЖ КРАСНОЖОНА И 3D-ПРИНТЕРЫ ---
    addStation({ id: 'sales_rack',         type: 'SALES_RACK',   name: 'Витрина продаж (Операторам)', tx: 29, ty: 5, tw: 3, th: 1, capacity: 35, interactTx: 30, interactTy: 6 });
    addStation({ id: 'krasnozhon_desk',    type: 'SALES_DESK',   name: 'Стол Красножона (Продажи)',   tx: 33, ty: 5, tw: 3, th: 2, capacity: 1,  interactTx: 34, interactTy: 7 });
    addStation({ id: 'printer_3d_1',       type: 'PRINTER_3D',   name: '3D-Принтер #1 (Teradek)',     tx: 37, ty: 5, tw: 1, th: 2, capacity: 0,  filamentColor: '#facc15', interactTx: 37, interactTy: 7 });
    addStation({ id: 'printer_3d_2',       type: 'PRINTER_3D',   name: '3D-Принтер #2 (Крышки PL)',   tx: 38, ty: 5, tw: 1, th: 2, capacity: 0,  filamentColor: '#f97316', interactTx: 38, interactTy: 7 });
    addStation({ id: 'printer_3d_3',       type: 'PRINTER_3D',   name: '3D-Принтер #3 (Клипсы SDI)',  tx: 39, ty: 5, tw: 1, th: 2, capacity: 0,  filamentColor: '#38bdf8', interactTx: 39, interactTy: 7 });
    addStation({ id: 'upgrade_printer_3d', type: 'UPGRADE_PROP', upgradeId: 'printer_3d', name: 'PRO-Филамент', tx: 40, ty: 5, tw: 1, th: 2, capacity: 0, requiresUpgrade: 'printer_3d', interactTx: 40, interactTy: 7 });

    // --- ЦЕНТРАЛЬНЫЙ КОНВЕЙЕР ПРЕПА, МОЙКИ И ПЕРЕДАЧИ В PRO SERVICE ---
    addStation({ id: 'prep_1',         type: 'PREP',     name: 'Преп-стол #1 (Камеры)',  tx: 28, ty: 10, tw: 3, th: 2, capacity: 1, interactTx: 29, interactTy: 12 });
    addStation({ id: 'prep_2',         type: 'PREP',     name: 'Преп-стол #2 (Общий)',   tx: 32, ty: 10, tw: 3, th: 2, capacity: 1, interactTx: 33, interactTy: 12 });
    addStation({ id: 'prep_3',         type: 'PREP',     name: 'Преп-стол #3 (Общий)',   tx: 36, ty: 10, tw: 3, th: 2, capacity: 1, interactTx: 37, interactTy: 12 });
    addStation({ id: 'prep_4',         type: 'PREP',     name: 'Преп-стол #4 (Фокус)',   tx: 40, ty: 10, tw: 3, th: 2, capacity: 1, interactTx: 41, interactTy: 12 });
    addStation({ id: 'pro_drop',       type: 'PRO_DROP', name: 'Тумба PRO Service',      tx: 44, ty: 10, tw: 3, th: 2, capacity: 24, interactTx: 45, interactTy: 12 });

    addStation({ id: 'prep_5',         type: 'PREP',     name: 'Преп-стол #5 (Экспресс)', tx: 28, ty: 13, tw: 3, th: 2, capacity: 1, interactTx: 29, interactTy: 15 });
    addStation({ id: 'prep_6',         type: 'PREP',     name: 'Преп-стол #6 (Экспресс)', tx: 32, ty: 13, tw: 3, th: 2, capacity: 1, interactTx: 33, interactTy: 15 });
    addStation({ id: 'wash_station',   type: 'WASH',     name: 'Мойка / Сушка #1',        tx: 36, ty: 13, tw: 3, th: 2, capacity: 1, interactTx: 37, interactTy: 15 });
    addStation({ id: 'wash_station_2', type: 'WASH',     name: 'Мойка / Сушка #2',        tx: 40, ty: 13, tw: 3, th: 2, capacity: 1, interactTx: 41, interactTy: 15 });

    // --- ЦЕХ PRO SERVICE (ЭЛЕКТРОНИКА + МЕХАНИКА) ---
    addStation({ id: 'service_electronics',   type: 'ELECTRONICS', name: 'PRO Электроника #1 (Андрей)', tx: 50, ty: 3, tw: 3, th: 2, capacity: 1, interactTx: 51, interactTy: 5 });
    addStation({ id: 'service_mechanics',     type: 'MECHANICS',   name: 'PRO Механика #1 (Миша)',      tx: 54, ty: 3, tw: 3, th: 2, capacity: 1, interactTx: 55, interactTy: 5 });
    addStation({ id: 'service_electronics_2', type: 'ELECTRONICS', name: 'PRO Электроника #2',          tx: 58, ty: 3, tw: 3, th: 2, capacity: 1, interactTx: 59, interactTy: 5 });
    addStation({ id: 'service_mechanics_2',   type: 'MECHANICS',   name: 'PRO Механика #2',             tx: 58, ty: 6, tw: 3, th: 2, capacity: 1, interactTx: 57, interactTy: 6 });

    // --- САНУЗЕЛ (WC) И КОФЕЙНЫЙ АВТОМАТ ---
    addStation({ id: 'urinal_1',       type: 'URINAL',         name: 'Писсуар #1',                tx: 64, ty: 2, tw: 1, th: 1, capacity: 0, interactTx: 64, interactTy: 3 });
    addStation({ id: 'urinal_2',       type: 'URINAL',         name: 'Писсуар #2',                tx: 66, ty: 2, tw: 1, th: 1, capacity: 0, interactTx: 66, interactTy: 3 });
    addStation({ id: 'toilet_stall_1', type: 'TOILET',         name: 'Кабинка WC #1',             tx: 68, ty: 2, tw: 1, th: 2, capacity: 0, interactTx: 68, interactTy: 4 });
    addStation({ id: 'toilet_stall_2', type: 'TOILET',         name: 'Кабинка WC #2',             tx: 70, ty: 2, tw: 1, th: 2, capacity: 0, interactTx: 70, interactTy: 4 });
    addStation({ id: 'coffee_vending', type: 'COFFEE_VENDING', name: 'Кофейный автомат (75 ₴)',   tx: 64, ty: 8, tw: 1, th: 2, capacity: 0, interactTx: 65, interactTy: 9 });

    // --- ТЕРМИНАЛ ПРИЁМКИ И ВОЗВРАТОВ ---
    addStation({ id: 'rack_return_1', type: 'RETURN_RACK', name: 'Стеллаж Приёмки #1', tx: 50, ty: 10, tw: 5, th: 1, capacity: 60, interactTx: 52, interactTy: 11 });
    addStation({ id: 'rack_return_2', type: 'RETURN_RACK', name: 'Стеллаж Приёмки #2', tx: 57, ty: 10, tw: 5, th: 1, capacity: 60, interactTx: 59, interactTy: 11 });
    addStation({ id: 'rack_return_3', type: 'RETURN_RACK', name: 'Стеллаж Приёмки #3', tx: 64, ty: 10, tw: 5, th: 1, capacity: 60, interactTx: 66, interactTy: 11 });
    addStation({ id: 'rack_return_4', type: 'RETURN_RACK', name: 'Стеллаж Приёмки #4', tx: 50, ty: 13, tw: 5, th: 1, capacity: 60, interactTx: 52, interactTy: 14 });
    addStation({ id: 'rack_return_5', type: 'RETURN_RACK', name: 'Стеллаж Приёмки #5', tx: 57, ty: 13, tw: 5, th: 1, capacity: 60, interactTx: 59, interactTy: 14 });
    addStation({ id: 'dock_return_1', type: 'RETURN_ZONE', name: 'Паллета возврата #1', tx: 50, ty: 15, tw: 5, th: 2, capacity: 24, interactTx: 52, interactTy: 14 });
    addStation({ id: 'dock_return_2', type: 'RETURN_ZONE', name: 'Паллета возврата #2', tx: 57, ty: 15, tw: 5, th: 2, capacity: 24, interactTx: 59, interactTy: 14 });
    addStation({ id: 'dock_return',   type: 'RETURN_ZONE', name: 'Паллета возврата #3', tx: 64, ty: 15, tw: 5, th: 2, capacity: 24, interactTx: 66, interactTy: 14 });

    // --- 10 ФИЗИЧЕСКИХ ИНТЕРАКТИВНЫХ ГАДЖЕТОВ ПЕРСОНАЛА (ОТКРЫВАЮТСЯ НА УР. 2+!) ---
    addStation({ id: 'gadget_vitya',      type: 'CREW_GADGET', crewId: 'vitya',      name: '📢 Мегафон + CCTV PRO',     tx: 42, ty: 6,  tw: 2, th: 1, capacity: 0, requiresCrewUpgrade: { crewId: 'vitya', minLevel: 2 },      interactTx: 42, interactTy: 7 });
    addStation({ id: 'gadget_anton',      type: 'CREW_GADGET', crewId: 'anton',      name: '🛒 Зарядка E-Magliner',     tx: 28, ty: 16, tw: 2, th: 1, capacity: 0, requiresCrewUpgrade: { crewId: 'anton', minLevel: 2 },      interactTx: 28, interactTy: 17 });
    addStation({ id: 'gadget_kolobok',    type: 'CREW_GADGET', crewId: 'kolobok',    name: '⚡ Авто-Преп Стенд PRO',    tx: 25, ty: 10, tw: 2, th: 1, capacity: 0, requiresCrewUpgrade: { crewId: 'kolobok', minLevel: 2 },    interactTx: 25, interactTy: 11 });
    addStation({ id: 'gadget_misha',      type: 'CREW_GADGET', crewId: 'misha',      name: '🛴 Док Турбо-Самокатов',    tx: 32, ty: 16, tw: 2, th: 1, capacity: 0, requiresCrewUpgrade: { crewId: 'misha', minLevel: 2 },      interactTx: 32, interactTy: 17 });
    addStation({ id: 'gadget_lesha',      type: 'CREW_GADGET', crewId: 'lesha',      name: '💨 Турбо-Сушка и Калибр.',  tx: 44, ty: 13, tw: 2, th: 1, capacity: 0, requiresCrewUpgrade: { crewId: 'lesha', minLevel: 2 },      interactTx: 44, interactTy: 14 });
    addStation({ id: 'gadget_alexander',  type: 'CREW_GADGET', crewId: 'alexander',  name: '🔬 Лазерный Коллиматор',    tx: 2,  ty: 12, tw: 2, th: 1, capacity: 0, requiresCrewUpgrade: { crewId: 'alexander', minLevel: 2 },  interactTx: 2,  interactTy: 11 });
    addStation({ id: 'gadget_max',        type: 'CREW_GADGET', crewId: 'max',        name: '🦾 Экзо-Тягач Долли',       tx: 13, ty: 14, tw: 2, th: 1, capacity: 0, requiresCrewUpgrade: { crewId: 'max', minLevel: 2 },        interactTx: 13, interactTy: 15 });
    addStation({ id: 'gadget_dima',       type: 'CREW_GADGET', crewId: 'dima',       name: '📡 RFID Спид-Сканер',       tx: 64, ty: 13, tw: 2, th: 1, capacity: 0, requiresCrewUpgrade: { crewId: 'dima', minLevel: 2 },       interactTx: 64, interactTy: 14 });
    addStation({ id: 'gadget_zhenya',     type: 'CREW_GADGET', crewId: 'zhenya',     name: '🔋 Fast-Swap 12A',          tx: 25, ty: 4,  tw: 2, th: 1, capacity: 0, requiresCrewUpgrade: { crewId: 'zhenya', minLevel: 2 },     interactTx: 25, interactTy: 5 });
    addStation({ id: 'gadget_krasnozhon', type: 'CREW_GADGET', crewId: 'krasnozhon', name: '📸 Фото-Бокс PRO',          tx: 29, ty: 7,  tw: 2, th: 1, capacity: 0, requiresCrewUpgrade: { crewId: 'krasnozhon', minLevel: 2 }, interactTx: 29, interactTy: 8 });

    // --- 3 ТЕСТОВЫЕ КОМНАТЫ И БОЛЬШОЙ ПАВИЛЬОН ---
    addStation({ id: 'test_room_1',        type: 'TEST_ROOM',    name: 'Тест-комната №1 (1AC)',      tx: 3,  ty: 19, tw: 3, th: 2, capacity: 12, interactTx: 4,  interactTy: 21 });
    addStation({ id: 'test_room_2',        type: 'TEST_ROOM',    name: 'Тест-комната №2 (1AC)',      tx: 11, ty: 19, tw: 3, th: 2, capacity: 12, interactTx: 12, interactTy: 21 });
    addStation({ id: 'test_room_3',        type: 'TEST_ROOM',    name: 'Тест-комната №3 (1AC)',      tx: 19, ty: 19, tw: 3, th: 2, capacity: 12, interactTx: 20, interactTy: 21 });
    addStation({ id: 'pavilion_set',       type: 'PAVILION_SET', name: 'Кино-площадка Павильона',    tx: 17, ty: 26, tw: 4, th: 2, capacity: 20, interactTx: 18, interactTy: 28 });
    addStation({ id: 'upgrade_vip_lounge', type: 'UPGRADE_PROP', upgradeId: 'vip_lounge', name: 'VIP-лаунж звёзд', tx: 19, ty: 31, tw: 2, th: 1, capacity: 0, requiresUpgrade: 'vip_lounge', interactTx: 19, interactTy: 30 });
    addStation({ id: 'catering_stand',     type: 'CATERING',     name: 'Кейтеринг у Павильона (Еда + Оля)', tx: 23, ty: 32, tw: 3, th: 1, capacity: 0, interactTx: 24, interactTy: 31 });

    // --- РАЗДЕВАЛКА ДЛЯ КЛАДОВЩИКОВ (КРОВАТЬ + TV/ПИВО ЛЁШИ + ШКАФЧИКИ) ---
    addStation({ id: 'locker_bed',      type: 'LOCKER_BED',     name: 'Кровать + TV/Пиво (Раздевалка)', tx: 43, ty: 17, tw: 3, th: 1, capacity: 0, interactTx: 44, interactTy: 16 });
    addStation({ id: 'locker_cabinets', type: 'LOCKER_CABINET', name: 'Шкафчики кладовщиков',           tx: 46, ty: 17, tw: 3, th: 1, capacity: 0, interactTx: 47, interactTy: 16 });

    // --- ЭЛЕКТРОЩИТКИ И ТУМБЛЕРЫ (ДЛЯ ЭЛЕКТРИКА ПРИ ОТКЛЮЧЕНИИ/ВКЛЮЧЕНИИ СВЕТА) ---
    addStation({ id: 'breaker_main',     type: 'BREAKER_PANEL', name: 'Электрощиток (Склад)',     tx: 48, ty: 10, tw: 1, th: 1, capacity: 0, interactTx: 48, interactTy: 11 });
    addStation({ id: 'breaker_optics',   type: 'BREAKER_PANEL', name: 'Электрощиток (Оптика)',    tx: 24, ty: 2,  tw: 1, th: 1, capacity: 0, interactTx: 24, interactTy: 3 });
    addStation({ id: 'breaker_pavilion', type: 'BREAKER_PANEL', name: 'Электрощиток (Павильон)',  tx: 26, ty: 25, tw: 1, th: 1, capacity: 0, interactTx: 26, interactTy: 26 });

    // --- РАМПА STARWAGEN, КУРИЛКА И КИНОГЕНЕРАТОР ВО ДВОРЕ ---
    addStation({ id: 'dock_dispatch',              type: 'DISPATCH_ZONE', name: 'Рампа Starwagen (Выдача)', tx: 29, ty: 19, tw: 24, th: 2, solid: false, capacity: 99, interactTx: 35, interactTy: 19 });
    addStation({ id: 'smoke_zone',                 type: 'SMOKE_ZONE',    name: 'Курилка MOVIE SOLUTIONS',          tx: 59, ty: 19, tw: 2,  th: 2, capacity: 0, interactTx: 59, interactTy: 21 });
    addStation({ id: 'generator',                  type: 'GENERATOR',     name: 'Киногенератор MOVIE SOLUTIONS',    tx: 63, ty: 19, tw: 3,  th: 2, capacity: 0, interactTx: 64, interactTy: 21 });
    addStation({ id: 'upgrade_auto_gen',           type: 'UPGRADE_PROP',  upgradeId: 'auto_gen',           name: 'Щит АВР',            tx: 67, ty: 19, tw: 1, th: 1, capacity: 0, requiresUpgrade: 'auto_gen', interactTx: 67, interactTy: 20 });
    addStation({ id: 'upgrade_solar_roof',         type: 'UPGRADE_PROP',  upgradeId: 'solar_roof',         name: 'Солнечный инвертор', tx: 69, ty: 19, tw: 1, th: 1, capacity: 0, requiresUpgrade: 'solar_roof', interactTx: 69, interactTy: 20 });
    addStation({ id: 'upgrade_patriot_brand_sign', type: 'UPGRADE_PROP',  upgradeId: 'patriot_brand_sign', name: 'Вывеска MOVIE SOLUTIONS',    tx: 42, ty: 18, tw: 2, th: 1, capacity: 0, requiresUpgrade: 'patriot_brand_sign', interactTx: 42, interactTy: 19 });

    // --- СТАРТОВЫЕ СТЕЛЛАЖИ ЮЖНЫХ ДОКУПАЕМЫХ СКЛАДОВ №4–№6 ---
    (CS.EXTRA_WAREHOUSES || []).forEach(function (wh) {
      (wh.starterRacks || []).forEach(function (sr) {
        addStation({
          id: sr.id,
          type: 'RACK',
          category: sr.category || 'ANY',
          name: sr.name,
          tx: sr.tx,
          ty: sr.ty,
          tw: sr.tw || 5,
          th: 1,
          capacity: sr.capacity || 65,
          requiresWarehouse: wh.id,
          interactTx: sr.tx + Math.floor((sr.tw || 5) / 2),
          interactTy: sr.ty + 1,
        });
      });
    });

    buildZoneLabels();
    rebuildSolidFromTilesAndStations();
  }

  function syncFromState() {
    var s = CS.State && CS.State.data;
    if (!s) return;

    // Убираем старые кастомные стеллажи и добавляем актуальные из state
    for (var i = stations.length - 1; i >= 0; i--) {
      if (stations[i].isCustom) {
        delete stationMap[stations[i].id];
        stations.splice(i, 1);
      }
    }

    // Восстанавливаем базовые параметры всех стационарных станций и применяем rackCustom
    var rc = s.rackCustom || {};
    stations.forEach(function (st) {
      st.tx = st.baseTx;
      st.ty = st.baseTy;
      st.tw = st.baseTw;
      st.th = st.baseTh;
      st.capacity = st.baseCapacity;
      st.category = st.baseCategory;
      st.level = 1;
      st.interactTx = st.baseInteractTx;
      st.interactTy = st.baseInteractTy;

      var custom = rc[st.id];
      if (custom) {
        // Безопасная проверка границ при переносе со старой карты 84×48!
        if (typeof custom.tx === 'number' && custom.tx >= 1 && custom.tx + (custom.tw || st.tw) < W) st.tx = custom.tx;
        if (typeof custom.ty === 'number' && custom.ty >= 2 && custom.ty + st.th < H) st.ty = custom.ty;
        if (typeof custom.tw === 'number') st.tw = custom.tw;
        if (typeof custom.capacity === 'number') st.capacity = custom.capacity;
        if (custom.category) st.category = custom.category;
        if (typeof custom.level === 'number') st.level = custom.level;
        var it = computeInteractTile(st);
        st.interactTx = it.tx;
        st.interactTy = it.ty;
      }
    });

    (s.customRacks || []).forEach(function (cr) {
      var st = {
        id: cr.id,
        type: 'RACK',
        category: cr.category || 'ANY',
        name: cr.name || 'Стеллаж',
        tx: Math.max(1, Math.min(W - 6, cr.tx)),
        ty: Math.max(2, Math.min(H - 3, cr.ty)),
        tw: cr.tw || 4,
        th: cr.th || 1,
        capacity: cr.capacity || 60,
        level: cr.level || 1,
        solid: true,
        isCustom: true,
      };
      var it = computeInteractTile(st);
      st.interactTx = it.tx;
      st.interactTy = it.ty;
      stations.push(st);
      stationMap[st.id] = st;
    });

    buildZoneLabels();
    rebuildSolidFromTilesAndStations();
  }

  function isTileSolid(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return true;
    return !!solid[ty][tx];
  }

  function isBlockedAt(wx, wy, halfW, halfH) {
    var hw = halfW || 4;
    var hh = halfH || 3;
    var pts = [
      [wx - hw, wy - hh],
      [wx + hw, wy - hh],
      [wx - hw, wy + hh],
      [wx + hw, wy + hh],
    ];
    for (var i = 0; i < pts.length; i++) {
      var tx = Math.floor(pts[i][0] / T);
      var ty = Math.floor(pts[i][1] / T);
      if (isTileSolid(tx, ty)) return true;
    }
    return false;
  }

  function isStationMovable(st) {
    if (!st) return false;
    var movableTypes = ['RACK', 'RETURN_RACK', 'PREP', 'WASH', 'SALES_RACK', 'OPTICS_DROP', 'PRO_DROP', 'CREW_GADGET'];
    return movableTypes.indexOf(st.type) !== -1;
  }

  function canPlaceRackAt(tx, ty, tw, th, ignoreStationId) {
    tw = tw || 4;
    th = th || 1;
    if (tx < 1 || ty < 2 || tx + tw > W - 1 || ty + th > H - 1) return false;
    var s = CS.State && CS.State.data;
    var upgrades = (s && s.upgrades) || {};
    var uw = (s && s.unlockedWarehouses) || {};

    for (var y = ty; y < ty + th; y++) {
      for (var x = tx; x < tx + tw; x++) {
        var fl = tiles[y][x];
        if (fl === FLOOR.WALL_TOP || fl === FLOOR.WALL_MID || fl === FLOOR.DOOR_MAT ||
            fl === FLOOR.ASPHALT || fl === FLOOR.PAVING || fl === FLOOR.HAZARD ||
            fl === FLOOR.TOILET_TILE || fl === FLOOR.CYC_WHITE) {
          return false;
        }
        // Запрещаем ставить в закрытые южные ангары
        if (y >= 35) {
          if (x <= 23 && !uw.wh4) return false;
          if (x >= 25 && x <= 47 && !uw.wh5) return false;
          if (x >= 49 && !uw.wh6) return false;
        }
        // Запрещаем перегораживать дверные проёмы (соседние тайлы DOOR_MAT)
        if ((y > 0 && tiles[y - 1][x] === FLOOR.DOOR_MAT) || (y < H - 1 && tiles[y + 1][x] === FLOOR.DOOR_MAT)) {
          return false;
        }
      }
    }

    for (var i = 0; i < stations.length; i++) {
      var other = stations[i];
      if (!other || other.id === ignoreStationId || !other.solid) continue;
      if (!isStationVisible(other, upgrades)) continue;
      var overlap = !(tx + tw <= other.tx || tx >= other.tx + other.tw || ty + th <= other.ty || ty >= other.ty + other.th);
      if (overlap) return false;
    }
    return true;
  }

  var STATION_ALIASES = {
    sales_desk: 'krasnozhon_desk',
    rack_batteries: 'rack_battery',
    optics_drop: 'warehouse1_drop',
  };

  function getStation(id) {
    return stationMap[id] || (STATION_ALIASES[id] ? stationMap[STATION_ALIASES[id]] : null) || null;
  }

  function isWallTile(tx, ty) {
    if (tx < 0 || tx >= W || ty < 0 || ty >= H) return true;
    var fl = tiles[ty] && tiles[ty][tx];
    return fl === FLOOR.WALL_TOP || fl === FLOOR.WALL_MID;
  }

  function isRackUpgradeable(st) {
    if (!st) return false;
    return st.type === 'RACK' || st.type === 'RETURN_RACK' || st.type === 'SALES_RACK';
  }

  var lights = [
    { tx: 7,  ty: 4,  r: 6.5 },
    { tx: 17, ty: 4,  r: 6.5 },
    { tx: 7,  ty: 11, r: 5.5 },
    { tx: 18, ty: 11, r: 5.5 },
    { tx: 8,  ty: 15, r: 5.5 },
    { tx: 31, ty: 4,  r: 6.5 },
    { tx: 44, ty: 4,  r: 5.5 },
    { tx: 55, ty: 5,  r: 6.5 },
    { tx: 67, ty: 4,  r: 4.5 },
    { tx: 35, ty: 12, r: 7.5 },
    { tx: 45, ty: 12, r: 6.0 },
    { tx: 58, ty: 13, r: 7.5 },
    { tx: 12, ty: 21, r: 6.5 },
    { tx: 13, ty: 29, r: 8.5 },
    { tx: 42, ty: 20, r: 7.5 },
    { tx: 63, ty: 20, r: 5.5 },
    { tx: 12, ty: 38, r: 6.5 },
    { tx: 36, ty: 38, r: 6.5 },
    { tx: 60, ty: 38, r: 6.5 },
  ];

  function getStationsByType(type) {
    var s = CS.State && CS.State.data;
    var upg = (s && s.upgrades) || {};
    return stations.filter(function (st) {
      return st.type === type && isStationVisible(st, upg);
    });
  }

  function getReturnStations() {
    var s = CS.State && CS.State.data;
    var upg = (s && s.upgrades) || {};
    return stations.filter(function (st) {
      return (st.type === 'RETURN_ZONE' || st.type === 'RETURN_RACK') && isStationVisible(st, upg);
    });
  }

  function getStationAtWorldPos(wx, wy) {
    var s = CS.State && CS.State.data;
    var upg = (s && s.upgrades) || {};
    for (var i = 0; i < stations.length; i++) {
      var st = stations[i];
      if (!isStationVisible(st, upg)) continue;
      var x1 = st.tx * T - 2;
      var y1 = st.ty * T - 4;
      var x2 = (st.tx + st.tw) * T + 2;
      var y2 = (st.ty + st.th) * T + 2;
      if (wx >= x1 && wx <= x2 && wy >= y1 && wy <= y2) return st;
    }
    return null;
  }

  function findNearestStation(wx, wy, maxDist) {
    var s = CS.State && CS.State.data;
    var upg = (s && s.upgrades) || {};
    var best = null;
    var bestD = maxDist || 22;
    for (var i = 0; i < stations.length; i++) {
      var st = stations[i];
      if (!isStationVisible(st, upg)) continue;
      var x1 = st.tx * T, y1 = st.ty * T;
      var x2 = (st.tx + st.tw) * T, y2 = (st.ty + st.th) * T;
      var cx = Math.max(x1, Math.min(wx, x2));
      var cy = Math.max(y1, Math.min(wy, y2));
      var d = Math.hypot(wx - cx, wy - cy);
      if (d < bestD) {
        bestD = d;
        best = st;
      }
    }
    return best;
  }

  // Быстрый A* поиск пути по сетке 72×44
  function findPath(startTx, startTy, goalTx, goalTy) {
    if (!isFinite(startTx) || !isFinite(startTy) || !isFinite(goalTx) || !isFinite(goalTy)) return [];
    var sx = Math.max(1, Math.min(W - 2, Math.floor(startTx)));
    var sy = Math.max(2, Math.min(H - 2, Math.floor(startTy)));
    var gx = Math.max(1, Math.min(W - 2, Math.floor(goalTx)));
    var gy = Math.max(2, Math.min(H - 2, Math.floor(goalTy)));

    if (isTileSolid(gx, gy)) {
      var dirs = [[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,1],[1,-1],[-1,-1],[0,2],[2,0],[-2,0],[0,-2]];
      for (var d = 0; d < dirs.length; d++) {
        var nx = gx + dirs[d][0], ny = gy + dirs[d][1];
        if (!isTileSolid(nx, ny)) { gx = nx; gy = ny; break; }
      }
    }
    if (sx === gx && sy === gy) return [];

    var total = W * H;
    var gScore = new Float32Array(total);
    var fScore = new Float32Array(total);
    var cameFrom = new Int32Array(total);
    var closed = new Uint8Array(total);
    var inOpen = new Uint8Array(total);
    for (var k = 0; k < total; k++) { gScore[k] = 1e9; cameFrom[k] = -1; }

    var startIdx = sy * W + sx;
    var goalIdx = gy * W + gx;
    gScore[startIdx] = 0;
    fScore[startIdx] = Math.abs(gx - sx) + Math.abs(gy - sy);

    var open = [startIdx];
    inOpen[startIdx] = 1;
    var steps = 0;
    var maxSteps = 2200;

    while (open.length > 0 && steps++ < maxSteps) {
      var bestPos = 0;
      var bestF = fScore[open[0]];
      for (var oi = 1; oi < open.length; oi++) {
        var f = fScore[open[oi]];
        if (f < bestF) { bestF = f; bestPos = oi; }
      }
      var cur = open[bestPos];
      open[bestPos] = open[open.length - 1];
      open.pop();
      inOpen[cur] = 0;

      if (cur === goalIdx) {
        var path = [];
        var c = cur;
        while (c !== -1 && c !== startIdx) {
          path.push({ tx: c % W, ty: Math.floor(c / W) });
          c = cameFrom[c];
        }
        path.reverse();
        return path;
      }

      closed[cur] = 1;
      var cx = cur % W;
      var cy = Math.floor(cur / W);

      var nbrs = [[1,0],[-1,0],[0,1],[0,-1]];
      for (var ni = 0; ni < 4; ni++) {
        var ntx = cx + nbrs[ni][0];
        var nty = cy + nbrs[ni][1];
        if (ntx < 1 || nty < 2 || ntx >= W - 1 || nty >= H - 1) continue;
        if (solid[nty][ntx]) continue;
        var nIdx = nty * W + ntx;
        if (closed[nIdx]) continue;
        var tg = gScore[cur] + 1;
        if (tg < gScore[nIdx]) {
          cameFrom[nIdx] = cur;
          gScore[nIdx] = tg;
          fScore[nIdx] = tg + Math.abs(gx - ntx) + Math.abs(gy - nty);
          if (!inOpen[nIdx]) {
            open.push(nIdx);
            inOpen[nIdx] = 1;
          }
        }
      }
    }
    return [];
  }

  function unlockExpansion(upgrades) {
    rebuildSolidFromTilesAndStations();
  }

  CS.Map = {
    W: W,
    H: H,
    T: T,
    FLOOR: FLOOR,
    init: init,
    syncFromState: syncFromState,
    unlockExpansion: unlockExpansion,
    rebuildSolid: rebuildSolidFromTilesAndStations,
    rebuildCollisions: rebuildSolidFromTilesAndStations,
    isStationVisible: isStationVisible,
    isStationMovable: isStationMovable,
    isRackUpgradeable: isRackUpgradeable,
    canPlaceRackAt: canPlaceRackAt,
    isTileSolid: isTileSolid,
    isWallTile: isWallTile,
    isBlockedAt: isBlockedAt,
    getStation: getStation,
    getStationsByType: getStationsByType,
    getReturnStations: getReturnStations,
    getStationAtWorldPos: getStationAtWorldPos,
    findNearestStation: findNearestStation,
    findPath: findPath,
    get tiles() { return tiles; },
    get solid() { return solid; },
    get stations() { return stations; },
    get zoneLabels() { return zoneLabels; },
    get lights() { return lights; },
  };
})(window.CinemaSim);
