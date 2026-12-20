// ============================================================
// ЗАКАЗЫ MOVIE SOLUTIONS RENTAL v4:
// - СОВМЕСТИМЫЕ ПАКЕТЫ (MOUNT, B-MOUNT/V-MOUNT, CODEX, СВЕТ)
// - 2-ЭТАПНЫЕ ТЕСТ-КОМНАТЫ -> ОТГРУЗКА НА РАМПУ / ПАВИЛЬОН
// - МНОГОДНЕВНЫЕ СМЕНЫ (КИНО 3 ДНЯ, ПРЕДОПЛАТА 50%)
// - ВЫЕЗДНЫЕ МЕХАНИКИ FILM CREW, ФИЛИАЛЫ ЛЬВОВ/UNIVERSAL, ДОСЫЛ
// - НЕДОВОЗ МЕЛОЧЁВКИ, СПАСЕНИЕ CODEX, ГЕНЕРАТОР, СИРЕНА/ПВО
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var T = CS.TILE_SIZE;
  var nextOrderSpawnMin = 545;

  var TAPE_COLORS = ['#f472b6', '#38bdf8', '#facc15', '#4ade80', '#c084fc', '#fb923c'];

  function formatTime(min) {
    var m = Math.floor(min) % (24 * 60);
    if (m < 0) m += 24 * 60;
    var hh = Math.floor(m / 60);
    var mm = m % 60;
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // ==================== ПОЛНОЦЕННЫЙ АВТОПАРК STARWAGEN (ПАРКОВКА ЗА СКЛАДОМ + ПОДЪЕЗД К РАМПЕ) ====================
  var STARWAGEN_STALLS = [
    { idx: 0, code: 'P1', tx: 29.0, ty: 29.8, plate: 'AA 1401 MS', unitName: 'Starwagen #1 · Camera',   stripe: '#f59e0b' },
    { idx: 1, code: 'P2', tx: 34.2, ty: 29.8, plate: 'AA 1402 MS', unitName: 'Starwagen #2 · Optics',   stripe: '#38bdf8' },
    { idx: 2, code: 'P3', tx: 39.4, ty: 29.8, plate: 'AA 1403 MS', unitName: 'Starwagen #3 · Dolly',    stripe: '#ef4444' },
    { idx: 3, code: 'P4', tx: 44.6, ty: 29.8, plate: 'AA 1404 MS', unitName: 'Starwagen #4 · Lighting', stripe: '#22c55e' },
    { idx: 4, code: 'P5', tx: 49.8, ty: 29.8, plate: 'AA 1405 MS', unitName: 'Starwagen #5 · Express',  stripe: '#a855f7' },
    { idx: 5, code: 'P6', tx: 55.0, ty: 29.8, plate: 'AA 1406 MS', unitName: 'Starwagen #6 · Studio',   stripe: '#fb923c' },
    { idx: 6, code: 'P7', tx: 60.2, ty: 29.8, plate: 'AA 1407 MS', unitName: 'Starwagen #7 · PRO',      stripe: '#14b8a6', extra: true },
    { idx: 7, code: 'P8', tx: 65.0, ty: 29.8, plate: 'AA 1408 MS', unitName: 'Starwagen #8 · VIP',      stripe: '#eab308', extra: true },
  ];
  var RAMP_DOCK_BAYS = [
    { bayIdx: 0, tx: 29.2, ty: 22.85 },
    { bayIdx: 1, tx: 35.6, ty: 22.85 },
    { bayIdx: 2, tx: 42.0, ty: 22.85 },
    { bayIdx: 3, tx: 48.4, ty: 22.85 },
    { bayIdx: 4, tx: 54.8, ty: 22.85 },
    { bayIdx: 5, tx: 61.2, ty: 22.85 },
  ];
  var YARD_LANE_Y = 26.35 * T;

  function ensureParkedFleet() {
    var s = CS.State && CS.State.data;
    if (!s) return;
    if (!Array.isArray(s.vans)) s.vans = [];
    var hasExtra = !!(s.fleetUpgrades && s.fleetUpgrades.extraBays);
    var targetCount = hasExtra ? STARWAGEN_STALLS.length : 6;

    // Миграция старых записей фургонов без phase
    for (var m = s.vans.length - 1; m >= 0; m--) {
      var mv = s.vans[m];
      if (!mv || mv.state === 'gone') {
        s.vans.splice(m, 1);
        continue;
      }
      if (!mv.phase) {
        mv.phase = mv.state === 'parked' ? 'DOCKED_LOADING' : (mv.state === 'leaving' ? 'DEPARTING' : 'DRIVING_TO_DOCK');
        mv.dockX = mv.targetX || mv.x;
        mv.dockY = 22.85 * T;
        mv.rampOpen = mv.phase === 'DOCKED_LOADING' ? 1 : 0;
        mv.wheelPhase = 0;
        mv.angle = 0;
        mv.facingDir = 1;
      }
    }

    for (var i = 0; i < targetCount; i++) {
      var st = STARWAGEN_STALLS[i];
      var exists = s.vans.some(function (v) { return v.isFleet && v.stallIdx === st.idx; });
      if (!exists) {
        s.vans.push({
          id: 'fleet_van_' + st.idx,
          isFleet: true,
          stallIdx: st.idx,
          stallCode: st.code,
          unitName: st.unitName,
          plate: st.plate,
          baseStripe: st.stripe,
          stripe: st.stripe,
          ownerId: null,
          label: null,
          dockBayIdx: -1,
          stallX: st.tx * T,
          stallY: st.ty * T,
          x: st.tx * T,
          y: st.ty * T,
          targetX: st.tx * T,
          dockX: st.tx * T,
          dockY: 22.85 * T,
          phase: 'STALL_PARKED', // STALL_PARKED | ENGINE_START | PULLING_OUT | DRIVING_TO_DOCK | DOCKED_LOADING | CLOSING_RAMP | DEPARTING | OFF_SITE | RETURNING_TO_STALL
          state: 'stall',        // stall | arriving | parked | leaving | offsite | returning | gone
          phaseTimer: 0,
          rampOpen: 0,
          wheelPhase: 0,
          angle: 0,
          facingDir: 1,          // 1 = right, -1 = left
          braking: false,
          reversing: false,
          blinker: null,         // 'left' | 'right' | 'hazard' | null
          isReturn: false,
          present: true,
        });
      }
    }
  }

  function pickFreeRampBay(desiredX, excludeVanId) {
    var s = CS.State.data;
    var bestBay = RAMP_DOCK_BAYS[0];
    var bestScore = Infinity;
    for (var i = 0; i < RAMP_DOCK_BAYS.length; i++) {
      var bay = RAMP_DOCK_BAYS[i];
      var busy = (s.vans || []).some(function (v) {
        if (v.id === excludeVanId) return false;
        return v.dockBayIdx === bay.bayIdx &&
          (v.phase === 'ENGINE_START' || v.phase === 'PULLING_OUT' || v.phase === 'DRIVING_TO_DOCK' || v.phase === 'DOCKED_LOADING' || v.phase === 'CLOSING_RAMP');
      });
      var dist = typeof desiredX === 'number' ? Math.abs(bay.tx * T - desiredX) : i * 20;
      var score = dist + (busy ? 10000 : 0);
      if (score < bestScore) {
        bestScore = score;
        bestBay = bay;
      }
    }
    return bestBay;
  }

  function spawnVanForOwner(ownerId, label, opts) {
    var s = CS.State.data;
    ensureParkedFleet();
    opts = opts || {};
    var isReturn = !!opts.isReturn;
    var desiredX = typeof opts.desiredX === 'number' ? opts.desiredX : (isReturn ? 50.6 * T : 34.4 * T);

    // Если за этим владельцем уже закреплён камерваген — возвращаем его
    var existing = s.vans.find(function (v) { return v.ownerId === ownerId && v.state !== 'gone' && v.phase !== 'STALL_PARKED'; });
    if (existing) return existing;

    var bay = pickFreeRampBay(desiredX, null);

    // Для обычного заказа ищем ближайший СВОБОДНЫЙ Starwagen на парковке за складом!
    var chosen = null;
    if (!isReturn) {
      var bestDist = Infinity;
      s.vans.forEach(function (v) {
        if (v.isFleet && v.phase === 'STALL_PARKED' && !v.ownerId) {
          var d = Math.abs(v.x - bay.tx * T);
          if (d < bestDist) { bestDist = d; chosen = v; }
        }
      });
    }

    if (chosen) {
      chosen.ownerId = ownerId;
      chosen.label = label || chosen.unitName;
      chosen.dockBayIdx = bay.bayIdx;
      chosen.dockX = bay.tx * T;
      chosen.dockY = bay.ty * T;
      chosen.targetX = bay.tx * T;
      chosen.isReturn = false;
      chosen.phase = 'ENGINE_START';
      chosen.state = 'arriving';
      chosen.phaseTimer = 0.6;
      chosen.rampOpen = 0;
      chosen.braking = true;
      chosen.reversing = false;
      chosen.blinker = 'hazard';
      chosen.present = true;
      if (CS.Audio && CS.Audio.vanEngine) CS.Audio.vanEngine();
      return chosen;
    }

    // Если это возврат со съёмки ИЛИ вся парковка уже на выезде — приезжает Starwagen с восточного въезда!
    var guestColors = ['#1e3a8a', '#047857', '#b91c1c', '#0ea5e9', '#d97706', '#7c3aed'];
    var van = {
      id: CS.State.genId('van'),
      isFleet: false,
      stallIdx: -1,
      stallCode: isReturn ? 'RET' : 'EXT',
      unitName: isReturn ? 'Starwagen (Возврат)' : 'Starwagen (Заказчик)',
      plate: 'AA ' + (2000 + Math.floor(Math.random() * 7999)) + ' КІ',
      baseStripe: isReturn ? '#38bdf8' : guestColors[s.vans.length % guestColors.length],
      stripe: isReturn ? '#38bdf8' : guestColors[s.vans.length % guestColors.length],
      ownerId: ownerId,
      label: label || 'STARWAGEN',
      dockBayIdx: bay.bayIdx,
      stallX: bay.tx * T,
      stallY: 29.8 * T,
      x: (CS.Map.W + 2) * T,
      y: YARD_LANE_Y,
      targetX: bay.tx * T,
      dockX: bay.tx * T,
      dockY: bay.ty * T,
      phase: 'DRIVING_TO_DOCK',
      state: 'arriving',
      phaseTimer: 0,
      rampOpen: 0,
      wheelPhase: 0,
      angle: 0,
      facingDir: -1,
      braking: false,
      reversing: false,
      blinker: 'right',
      isReturn: isReturn,
      present: true,
    };
    s.vans.push(van);
    if (CS.Audio && CS.Audio.vanEngine) CS.Audio.vanEngine();
    return van;
  }

  function releaseVanForOwner(ownerId) {
    var s = CS.State.data;
    if (!Array.isArray(s.vans)) return;
    s.vans.forEach(function (v) {
      if (v.ownerId === ownerId && v.phase !== 'CLOSING_RAMP' && v.phase !== 'DEPARTING' && v.phase !== 'OFF_SITE' && v.phase !== 'RETURNING_TO_STALL' && v.phase !== 'STALL_PARKED') {
        v.phase = 'CLOSING_RAMP';
        v.state = 'leaving';
        v.phaseTimer = 0.55;
        v.blinker = 'right';
        if (CS.Audio && CS.Audio.vanEngine) CS.Audio.vanEngine();
      }
    });
  }

  function getDestinationSlot(destType) {
    var s = CS.State.data;
    if (destType === 'PAVILION') {
      return { stationId: 'pavilion_set', x: 22.5 * T, y: 27.2 * T, label: 'Большой Павильон' };
    }
    if (destType === 'TEST_ROOM') {
      var rooms = [
        { stationId: 'test_room_1', x: 4.5 * T,  y: 21.3 * T, label: 'Тест-комната №1' },
        { stationId: 'test_room_2', x: 12.5 * T, y: 21.3 * T, label: 'Тест-комната №2' },
        { stationId: 'test_room_3', x: 20.5 * T, y: 21.3 * T, label: 'Тест-комната №3' },
      ];
      for (var r = 0; r < rooms.length; r++) {
        var busy = s.orders.some(function (o) {
          return (o.status === 'ACTIVE' || o.status === 'TESTING_WAIT') && o.targetStationId === rooms[r].stationId;
        });
        if (!busy) return rooms[r];
      }
      return pickRandom(rooms);
    }
    var slots = [
      { stationId: 'dock_dispatch', x: 30.2 * T, y: 21.4 * T, label: 'Рампа Starwagen' },
      { stationId: 'dock_dispatch', x: 32.8 * T, y: 21.4 * T, label: 'Рампа Starwagen' },
      { stationId: 'dock_dispatch', x: 35.4 * T, y: 21.4 * T, label: 'Рампа Starwagen' },
      { stationId: 'dock_dispatch', x: 38.0 * T, y: 21.4 * T, label: 'Рампа Starwagen' },
      { stationId: 'dock_dispatch', x: 40.6 * T, y: 21.4 * T, label: 'Рампа Starwagen' },
      { stationId: 'dock_dispatch', x: 43.2 * T, y: 21.4 * T, label: 'Рампа Starwagen' },
      { stationId: 'dock_dispatch', x: 45.8 * T, y: 21.4 * T, label: 'Рампа Starwagen' },
      { stationId: 'dock_dispatch', x: 48.4 * T, y: 21.4 * T, label: 'Рампа Starwagen' },
      { stationId: 'dock_dispatch', x: 51.0 * T, y: 21.4 * T, label: 'Рампа Starwagen' },
    ];
    for (var i = 0; i < slots.length; i++) {
      var taken = s.orders.some(function (o) {
        return o.status === 'ACTIVE' && o.clientPos && Math.abs(o.clientPos.x - slots[i].x) < 12 && o.targetStationId === 'dock_dispatch';
      });
      if (!taken) return slots[i];
    }
    return slots[0];
  }

  function getAvailableCatalogPool() {
    var s = CS.State.data;
    return s.equipment.filter(function (eq) {
      return eq.status !== CS.STATUS.RENTED &&
        eq.status !== CS.STATUS.TESTING &&
        eq.status !== CS.STATUS.UNLOADING &&
        eq.status !== CS.STATUS.FOR_SALE &&
        !eq.codexUnbacked &&
        eq.defects.length === 0;
    });
  }

  // Сборка РЕАЛЬНО совместимого комплекта (камера + подходящий байонет + правильное питание + носитель/аксессуары)
  function buildCompatiblePackage(usable, opts) {
    var picked = [];
    var chosenIds = {};

    function takeOne(predicate) {
      var list = usable.filter(function (e) { return !chosenIds[e.id] && predicate(e); });
      if (list.length === 0) return null;
      var item = pickRandom(list);
      chosenIds[item.id] = true;
      picked.push(item);
      return item;
    }

    var freeCrew = CS.State.data.fieldCrew.total - CS.State.data.fieldCrew.busy;

    if (opts.isDosyl) {
      // Срочный досыл на площадку: 1-2 позиции камерной техники (батарея / монитор / фильтр / носитель / камера)
      var dosylItem = takeOne(function (e) {
        return e.category === 'BATTERY' || e.category === 'MONITOR' || e.category === 'MATTEBOX' || e.category === 'MEDIA' || e.category === 'FOCUS';
      }) || takeOne(function () { return true; });
      if (dosylItem && Math.random() < 0.45) {
        takeOne(function (e) { return e.category === 'BATTERY' || e.category === 'MEDIA'; });
      }
      return picked;
    }

    if (opts.isBranch) {
      // Переброска на филиал Львов / Universal Studio (оптика, камера или Долли)
      takeOne(function (e) { return e.category === 'LENS' || e.category === 'CAMERA' || e.category === 'DOLLY'; }) || takeOne(function () { return true; });
      if (Math.random() < 0.6) {
        takeOne(function (e) { return e.category === 'FOCUS' || e.category === 'MONITOR' || e.category === 'MATTEBOX'; });
      }
      return picked;
    }

    // Спецзаказ дольщика Фориса (Склад №3, Макс: Долли + Рельсы / Кран + тяжёлые головы OConnor/Cartoni/Ronford)
    if (opts.isForis) {
      takeOne(function (e) { return e.category === 'DOLLY' && e.catalogId !== 'dolly_rails' && e.catalogId !== 'dolly_curved_rails'; }) ||
        takeOne(function (e) { return e.category === 'DOLLY'; });
      takeOne(function (e) { return e.catalogId === 'dolly_rails' || e.catalogId === 'dolly_curved_rails'; }) ||
        takeOne(function (e) { return e.category === 'DOLLY'; });
      takeOne(function (e) { return e.category === 'GRIP'; });
      if (Math.random() < 0.8) takeOne(function (e) { return e.category === 'DOLLY'; });
      if (Math.random() < 0.65) takeOne(function (e) { return e.category === 'GRIP' || e.catalogId === 'block_battery_48v'; });
      return picked;
    }

    // Крупный кино-/рекламный заказ (10–15 позиций — грузится на тележку Magliner!)
    if (opts.isBigOrder) {
      var bigTarget = 10 + Math.floor(Math.random() * 6); // 10..15 позиций!
      var bigCats = [
        'CAMERA', 'CAMERA', 'LENS', 'LENS', 'GRIP', 'GRIP',
        'FOCUS', 'MONITOR', 'MONITOR', 'MATTEBOX', 'MEDIA',
        'BATTERY', 'BATTERY', 'HANDHELD', 'EASYRIG', 'RONIN', 'DOLLY',
      ];
      for (var bi = 0; bi < bigCats.length && picked.length < bigTarget; bi++) {
        var bcat = bigCats[bi];
        takeOne(function (e) {
          if (e.category !== bcat) return false;
          var eDef = CS.CATALOG_MAP[e.catalogId] || {};
          if (eDef.requiresCrew && freeCrew <= 0) return false;
          return true;
        });
      }
      if (picked.length > 0) return picked;
    }

    // Обычный / Павильон / Тест-рум / Полный метр пакет: начинаем с камеры (если есть)
    var cam = takeOne(function (e) {
      if (e.category !== 'CAMERA') return false;
      var def = CS.CATALOG_MAP[e.catalogId] || {};
      if (def.requiresCrew && freeCrew <= 0) return false;
      return true;
    });

    if (cam) {
      var camDef = CS.CATALOG_MAP[cam.catalogId] || {};
      // 1. Совместимая оптика по байонету!
      var lens = takeOne(function (e) {
        if (e.category !== 'LENS') return false;
        var lDef = CS.CATALOG_MAP[e.catalogId] || {};
        return !camDef.mount || !lDef.mount || lDef.mount === camDef.mount;
      }) || takeOne(function (e) { return e.category === 'LENS'; });

      // 2. Совместимое питание (B-Mount для ALEXA 35 / Phantom, V-Mount для остальных)
      if (opts.projectType === 'FEATURE' || Math.random() < 0.6) {
        takeOne(function (e) { return e.catalogId === camDef.batteryType; }) ||
          takeOne(function (e) { return e.category === 'BATTERY'; });
      }

      // 3. Обычным механикам почти всегда нужен штатив / голова (GRIP со Склада №3 Макса!)
      if (opts.destType !== 'TEST_ROOM' && Math.random() < 0.85) {
        takeOne(function (e) { return e.category === 'GRIP'; });
      }

      // 4. Дополнительные позиции под тип проекта
      var targetCount = opts.destType === 'TEST_ROOM' ? 3 : (opts.projectType === 'FEATURE' ? 7 : (opts.destType === 'PAVILION' ? 5 : 5));
      var extraCats = opts.destType === 'PAVILION'
        ? ['GRIP', 'MONITOR', 'FOCUS', 'MEDIA', 'MATTEBOX', 'RONIN', 'DOLLY']
        : ['GRIP', 'MEDIA', 'MONITOR', 'FOCUS', 'MATTEBOX', 'EASYRIG', 'HANDHELD', 'RONIN', 'BATTERY'];

      for (var i = 0; i < extraCats.length && picked.length < targetCount; i++) {
        if (Math.random() < 0.35) continue;
        var cat = extraCats[i];
        takeOne(function (e) {
          if (e.category !== cat) return false;
          if (cat === 'MEDIA' && camDef.mediaType && e.catalogId !== camDef.mediaType) return false;
          var eDef = CS.CATALOG_MAP[e.catalogId] || {};
          if (eDef.requiresCrew && freeCrew <= 0) return false;
          return true;
        });
      }
      if (!lens && picked.length < 2) takeOne(function (e) { return e.category !== 'CAMERA'; });
    } else {
      takeOne(function (e) { return e.category === 'DOLLY' || e.category === 'GRIP' || e.category === 'LENS'; }) || takeOne(function () { return true; });
      takeOne(function (e) { return e.category !== 'CAMERA'; });
    }

    if (picked.length === 0 && usable.length > 0) picked.push(pickRandom(usable));
    return picked;
  }

  function createOrder(opts) {
    opts = opts || {};
    var s = CS.State.data;
    var activeCount = s.orders.filter(function (o) { return o.status === 'ACTIVE' || o.status === 'TESTING_WAIT'; }).length;
    var staffCnt = CS.State.getTotalStaffCount ? CS.State.getTotalStaffCount() : 12;
    var maxActive = Math.min(8, 4 + Math.floor(staffCnt / 10));
    if (activeCount >= maxActive) return null;

    var pool = getAvailableCatalogPool();
    var reservedCounts = {};
    s.orders.forEach(function (o) {
      if (o.status !== 'ACTIVE' && o.status !== 'TESTING_WAIT') return;
      o.requirements.forEach(function (req) {
        if (!req.fulfilled) reservedCounts[req.catalogId] = (reservedCounts[req.catalogId] || 0) + 1;
      });
    });

    var usable = [];
    var tempCounts = {};
    pool.forEach(function (eq) {
      var used = reservedCounts[eq.catalogId] || 0;
      var seen = tempCounts[eq.catalogId] || 0;
      if (seen >= used) usable.push(eq);
      tempCounts[eq.catalogId] = seen + 1;
    });
    if (usable.length === 0) return null;

    var isVip = !!opts.isVip;
    var isDosyl = !!opts.isDosyl;
    var isBranch = !!opts.isBranch;
    var isForis = !!opts.isForis;
    var isBigOrder = !!opts.isBigOrder;

    // Тип проекта и точка назначения
    var projectType = opts.projectType || 'COMMERCIAL';
    var destType = opts.destType || 'DOCK';

    if (!opts.destType && !opts.tutorial && !isDosyl && !isBranch && !isForis && !isBigOrder) {
      var roll = Math.random();
      var hasDolly = (!CS.State.hasDepartment || CS.State.hasDepartment('dept_dolly')) && usable.some(function (e) { return e.category === 'DOLLY'; });
      var hasTestRooms = !CS.State.hasDepartment || CS.State.hasDepartment('dept_test_rooms');
      var hasPavilion = !CS.State.hasDepartment || CS.State.hasDepartment('dept_pavilion');
      if (roll < 0.20 && hasDolly) {
        isForis = true;
        destType = 'DOCK';
        projectType = 'FORIS_DOLLY';
      } else if (roll < 0.40) {
        isBigOrder = true;
        destType = 'DOCK';
        projectType = 'BIG_SHOOT';
      } else if (roll < 0.56 && hasTestRooms) {
        destType = 'TEST_ROOM';
        projectType = 'TEST_TO_SHOOT';
      } else if (roll < 0.72 && hasPavilion) {
        destType = 'PAVILION';
        projectType = 'COMMERCIAL';
      } else if (roll < 0.84 && s.day >= 2) {
        destType = 'DOCK';
        projectType = 'FEATURE';
      } else if (roll < 0.92 && s.day >= 2) {
        destType = 'DOCK';
        isBranch = true;
        projectType = 'BRANCH_TRANSFER';
      } else {
        destType = 'DOCK';
        projectType = 'COMMERCIAL';
      }
    }
    if (isForis) { projectType = 'FORIS_DOLLY'; destType = 'DOCK'; }
    if (isBigOrder) { projectType = 'BIG_SHOOT'; destType = opts.destType || 'DOCK'; }
    if (isDosyl) { projectType = 'URGENT_DOSYL'; destType = 'DOCK'; }
    if (isBranch) { projectType = 'BRANCH_TRANSFER'; destType = 'DOCK'; }

    var slot = getDestinationSlot(destType);
    var reqItems = [];

    if (opts.tutorial) {
      var cam = usable.find(function (e) { return e.catalogId === 'sony_fx6'; }) || usable.find(function (e) { return e.category === 'CAMERA'; }) || usable[0];
      var lens = usable.find(function (e) { return e.catalogId === 'sony_gm_zoom'; }) || usable.find(function (e) { return e.category === 'LENS'; });
      var grip = usable.find(function (e) { return e.category === 'GRIP'; });
      var mon = usable.find(function (e) { return e.category === 'MONITOR'; }) || usable.find(function (e) { return e.category === 'DOLLY'; });
      reqItems.push(cam);
      if (lens && lens.id !== cam.id) reqItems.push(lens);
      if (grip && grip.id !== cam.id) reqItems.push(grip);
      if (mon && mon.id !== cam.id) reqItems.push(mon);
    } else {
      reqItems = buildCompatiblePackage(usable, {
        destType: destType,
        projectType: projectType,
        isDosyl: isDosyl,
        isBranch: isBranch,
        isForis: isForis,
        isBigOrder: isBigOrder,
      });
    }
    if (reqItems.length === 0) return null;

    var basePay = 0;
    var needsFieldCrew = (projectType === 'FEATURE');
    var requirements = reqItems.map(function (eq) {
      var def = CS.CATALOG_MAP[eq.catalogId] || {};
      if (def.requiresCrew) needsFieldCrew = true;
      basePay += eq.rentPrice;
      return {
        catalogId: eq.catalogId,
        name: eq.shortName,
        fullName: eq.name,
        category: eq.category,
        fulfilled: false,
        itemId: null,
      };
    });

    if (isBranch || isDosyl) needsFieldCrew = false;

    var rentalDays = 1;
    if (projectType === 'FEATURE') {
      rentalDays = 3;
      basePay = Math.round(basePay * 2.5); // 3 смены со скидкой за объём!
    } else if (projectType === 'TEST_TO_SHOOT') {
      basePay = Math.round(basePay * 1.45); // 2 этапа: Тест-рум + Отгрузка!
    } else if (isVip) {
      basePay = Math.round(basePay * 2.0);
    } else if (isDosyl) {
      basePay = Math.round(basePay * 1.7);
    } else if (isBranch) {
      basePay = Math.round(basePay * 1.35);
    } else if (destType === 'PAVILION') {
      basePay = Math.round(basePay * 1.25);
    }

    var clientPool = isBranch
      ? CS.CLIENTS.filter(function (c) { return c.role === 'Филиал'; })
      : CS.CLIENTS.filter(function (c) { return c.role !== 'Филиал'; });
    var client = isForis ? CS.FORIS_CLIENT : pickRandom(clientPool.length ? clientPool : CS.CLIENTS);

    var durationMin = opts.tutorial ? 360 : (isBigOrder ? 380 : (isDosyl ? 145 : (isVip ? 210 : (265 + Math.floor(Math.random() * 65)))));
    var deadline = Math.min((s.isNightShift ? CS.NIGHT_END_MIN : CS.DAY_END_MIN) - 10, s.timeMin + durationMin);
    if (deadline - s.timeMin < 60) return null;

    var finalDestAfterTest = Math.random() < 0.45 ? 'PAVILION' : 'DOCK';
    var tapeColor = pickRandom(TAPE_COLORS);

    var title = client.project;
    if (isForis) title = '🛤️ Форис (Долли): ' + reqItems.length + ' поз.';
    else if (isBigOrder) title = '🛒 Большой выезд (' + reqItems.length + ' поз. на Magliner!)';
    else if (projectType === 'FEATURE') title = 'Кино (3 смены): ' + client.project;
    else if (projectType === 'TEST_TO_SHOOT') title = 'Этап 1/2 Тест → ' + (finalDestAfterTest === 'PAVILION' ? 'Павильон' : 'Starwagen');
    else if (isBranch) title = 'Филиал: ' + client.project;
    else if (isDosyl) title = 'ДОСЫЛ: ' + client.project;
    else if (destType === 'PAVILION') title = 'Павильон: ' + client.project;
    else if (isVip) title = 'VIP: ' + client.project;

    var order = {
      id: CS.State.genId('ord'),
      client: client,
      title: title,
      projectType: projectType,
      rentalDays: rentalDays,
      prepaidPaid: 0,
      remainingPay: 0,
      requiresFieldCrew: needsFieldCrew,
      fieldCrewAssigned: false,
      tapeColor: tapeColor,
      stage: projectType === 'TEST_TO_SHOOT' ? 'TEST' : 'DISPATCH',
      finalDestAfterTest: finalDestAfterTest,
      testTimer: 0,
      testRoomStationId: projectType === 'TEST_TO_SHOOT' ? slot.stationId : null,
      targetStationId: slot.stationId,
      targetLabel: slot.label,
      isTestRoom: destType === 'TEST_ROOM',
      isPavilion: destType === 'PAVILION',
      isBranch: isBranch,
      isDosyl: isDosyl,
      isForis: isForis,
      isBigOrder: isBigOrder,
      requirements: requirements,
      deliveredIds: [],
      basePay: basePay,
      penaltyRatio: 0,
      penaltyReasons: [],
      createdMin: s.timeMin,
      deadlineMin: deadline,
      status: 'ACTIVE',
      isVip: isVip,
      isHotSwap: isDosyl,
      clientArrived: true,
      clientPos: { x: slot.x, y: slot.y },
    };

    s.orders.push(order);
    s.daySpawnedOrders = (s.daySpawnedOrders || 0) + 1;

    // Каждому выездному заказчику — Starwagen с парковки за складом подъезжает прямо к его месту на рампе!
    if (destType === 'DOCK') {
      var myVan = spawnVanForOwner(order.id, isForis ? 'DOLLY VAN' : client.name, { desiredX: slot.x - 24 });
      order.vanId = myVan.id;
    }

    CS.Audio.newOrder();
    var names = requirements.map(function (r) { return r.name; }).join(' + ');
    CS.State.pushRadio(
      isBranch ? client.name : (isDosyl ? '🚨 ДОСЫЛ' : 'Клиент-сервис'),
      '[' + slot.label + '] ' + names + (needsFieldCrew ? ' (+механик Film Crew)' : '') + ' до ' + formatTime(deadline),
      (isDosyl || isVip) ? 'warn' : 'info'
    );
    if (CS.UI) {
      CS.UI.toast('📋 [' + slot.label + '] ' + names, (isDosyl || projectType === 'FEATURE') ? 'warn' : 'info');
    }
    return order;
  }

  // ==================== SMS ОТ КУЗЬМЕНКО НА ТЕЛЕФОН КРАСНОЖОНА ====================
  function spawnKuzmenkoOrder() {
    var s = CS.State.data;
    if (s.kuzmenkoOrder) return;
    var pool = s.equipment.filter(function (eq) {
      return eq.status !== CS.STATUS.RENTED && eq.status !== CS.STATUS.TESTING &&
        eq.status !== CS.STATUS.UNLOADING && eq.status !== CS.STATUS.FOR_SALE &&
        eq.category !== 'DOLLY' && !eq.codexUnbacked;
    });
    if (pool.length === 0) return;

    var pickItem = pickRandom(pool);
    var salePrice = Math.round(pickItem.buyPrice * 1.25);

    s.kuzmenkoOrder = {
      id: CS.State.genId('kuz'),
      catalogId: pickItem.catalogId,
      name: pickItem.name,
      shortName: pickItem.shortName,
      salePrice: salePrice,
      createdMin: s.timeMin,
    };

    CS.Audio.smsPing();
    var kr = CS.State.getCrewById('krasnozhon');
    var kuzSmsQuote = pickRandom([
      'Де відправка?! Терміново підготуй ' + pickItem.shortName + ' на продаж!',
      'Сергію Я не Розумію! Де відправка ' + pickItem.shortName + ' на продаж?!',
      'Ти шо дикий? Швидко оформи ' + pickItem.shortName + ' на продаж!',
    ]);
    if (kr && CS.NPC) {
      CS.NPC.say(kr, '📱 Кузьменко пише: «' + kuzSmsQuote + '»', 4.4);
    }
    CS.State.pushRadio('👑 Кузьменко', '📱 SMS Красножону: «' + kuzSmsQuote + '» (+' + salePrice.toLocaleString('ru-RU') + ' ₴)', 'danger');
    CS.UI && CS.UI.toast(
      '📱 SMS от Кузьменко → Красножону: «' + kuzSmsQuote + '» (+' + salePrice.toLocaleString('ru-RU') + ' ₴)',
      'danger'
    );
  }

  function completeKuzmenkoSale(eq, worldX, worldY) {
    var s = CS.State.data;
    if (!s.kuzmenkoOrder || eq.catalogId !== s.kuzmenkoOrder.catalogId) return false;

    // Перк Красножона: +20% к марже продажи!
    var bonusMult = (s.activeCrewId === 'krasnozhon') ? 1.20 : 1.0;
    var pay = Math.round(s.kuzmenkoOrder.salePrice * bonusMult);
    var itemName = eq.name;

    CS.State.removeEquipmentPermanently(eq.id);
    s.kuzmenkoOrder = null;
    s.kuzmenkoCooldown = 58;

    CS.State.addMoney(pay, 'salesIncome', worldX, worldY);
    CS.State.recordStaffCompanyEarning && CS.State.recordStaffCompanyEarning(s.activeCrewId || 'krasnozhon', pay);
    CS.State.addStaffPersonalEarning && CS.State.addStaffPersonalEarning(s.activeCrewId || 'krasnozhon', Math.round(pay * 0.04), worldX, worldY - 12);
    CS.Audio.cashRegister();
    var bonusNote = bonusMult > 1 ? ' (перк Красножона +20%!)' : '';
    CS.State.pushRadio('Красножон', 'Выполнил распоряжение Кузьменко: ' + itemName + ' продана за ' + pay.toLocaleString('ru-RU') + ' ₴!' + bonusNote, 'ok');
    CS.UI && CS.UI.toast('💸 Сделка по распоряжению Кузьменко закрыта (' + itemName + ')! +' + pay.toLocaleString('ru-RU') + ' ₴' + bonusNote, 'success');
    return true;
  }

  function scheduleReturn(itemIds, order) {
    var s = CS.State.data;
    var days = (order && order.rentalDays) ? order.rentalDays : 1;
    // Большинство однодневных смен успевают вернуться в этот же день (до 25 возвратов в день!)
    var sameDay = (days === 1 && s.timeMin < 16.6 * 60);
    var retDelay = 48 + Math.floor(Math.random() * 34);
    s.pendingReturns.push({
      id: CS.State.genId('ret'),
      itemIds: itemIds.slice(),
      orderId: order ? order.id : null,
      rentalDays: days,
      remainingPay: order ? (order.remainingPay || 0) : 0,
      hadFieldCrew: order ? !!order.fieldCrewAssigned : false,
      returnDay: sameDay ? s.day : (s.day + (days > 1 ? days - 1 : 1)),
      returnMin: sameDay ? Math.min(CS.DAY_END_MIN - 20, s.timeMin + retDelay) : (CS.DAY_START_MIN + 15 + Math.floor(Math.random() * 60)),
      forceWet: false,
      forceCodexRescue: false,
    });
  }

  // Выбираем наименее заполненную паллету или стеллаж приёмки/возвратов (3 паллеты + 4 стеллажа = 340 мест!)
  function pickReturnStation() {
    var list = CS.Map.getReturnStations ? CS.Map.getReturnStations() : [CS.Map.getStation('dock_return')];
    var valid = list.filter(function (st) {
      return st && CS.State.getItemsOnStation(st.id).length < (st.capacity || 40);
    });
    if (valid.length === 0) return list[0] || CS.Map.getStation('dock_return');
    valid.sort(function (a, b) {
      return CS.State.getItemsOnStation(a.id).length - CS.State.getItemsOnStation(b.id).length;
    });
    return valid[0];
  }

  // Возврат техники: равномерное распределение по 3 паллетам и 4 стеллажам приёмки/возвратов!
  function processReturnArrival(ret, unloadedImmediately) {
    var s = CS.State.data;
    var firstRetSt = pickReturnStation();
    if (!firstRetSt) return;
    s.returnsProcessedToday = (s.returnsProcessedToday || 0) + 1;

    // Возврат выездного механика Film Crew + доплата 50% за многодневное кино!
    if (ret.hadFieldCrew && s.fieldCrew.busy > 0) {
      s.fieldCrew.busy = Math.max(0, s.fieldCrew.busy - 1);
      CS.State.pushRadio('Film Crew', 'Механик вернулся со смены вместе с техникой! Свободно: ' + (s.fieldCrew.total - s.fieldCrew.busy) + '/' + s.fieldCrew.total, 'ok');
    }
    if (ret.remainingPay > 0) {
      CS.State.addMoney(ret.remainingPay, 'rentalIncome', firstRetSt.tx * T + 16, firstRetSt.ty * T - 6);
      CS.State.pushRadio('Бухгалтерия', 'Закрыт акт по кино-проекту (вторые 50%): +' + ret.remainingPay.toLocaleString('ru-RU') + ' ₴!', 'ok');
    }

    var wetCount = 0;
    var codexAlerted = false;
    var isMultiDay = (ret.rentalDays || 1) > 1;

    ret.itemIds.forEach(function (id) {
      var eq = CS.State.getEquipmentById(id);
      if (!eq) return;

      var targetSt = pickReturnStation() || firstRetSt;
      eq.status = unloadedImmediately ? CS.STATUS.RETURNED : CS.STATUS.UNLOADING;
      eq.unloadTimer = unloadedImmediately ? 0 : (7 + Math.random() * 5);
      eq.stationId = targetSt.id;
      eq.prepped = false;
      eq.tapeColor = null;
      eq.testOrderId = null;
      eq.inspectedReturn = false;
      eq.claimedByNpc = null;
      eq.condition = Math.max(30, eq.condition - (isMultiDay ? (12 + Math.floor(Math.random() * 14)) : (5 + Math.floor(Math.random() * 9))));

      // Деградация ячеек батарей после смен (лаборатория battery_recell_lab защищает ячейки!)
      if (eq.charge !== null) {
        // Износ не должен делать батарею непригодной к выдаче (порог выдачи 80%): пол 84%, перепаковка возвращает 100%
        var minCap = (s.upgrades && s.upgrades.battery_recell_lab) ? 95 : 84;
        var wear = (s.upgrades && s.upgrades.battery_recell_lab) ? 1 : (isMultiDay ? 8 : 4);
        eq.maxCharge = Math.max(minCap, (eq.maxCharge || 100) - wear);
        eq.charge = Math.min(eq.maxCharge, 5 + Math.floor(Math.random() * 25));
      }

      if (ret.forceWet) {
        if (eq.defects.indexOf('wet') === -1) eq.defects.push('wet');
        eq.wetTimer = 95;
        wetCount++;
      } else if (ret.forceCodexRescue && eq.category === 'MEDIA') {
        eq.codexUnbacked = true;
        eq.inspectedReturn = true;
        codexAlerted = true;
      } else {
        // Сбалансированные пыль, влага и скрытые дефекты после смен (без лавины на каждом кейсе!)
        var climateMult = (s.upgrades && s.upgrades.climate_vault) ? 0.6 : 1.0;
        if (Math.random() < (isMultiDay ? 0.38 : 0.26) * climateMult && eq.defects.indexOf('dusty') === -1) {
          eq.defects.push('dusty');
        }
        if (Math.random() < (isMultiDay ? 0.16 : 0.10) * climateMult && eq.defects.indexOf('wet') === -1) {
          eq.defects.push('wet');
          eq.wetTimer = 110;
          wetCount++;
        }
        var hr = Math.random();
        if (eq.category === 'MEDIA') {
          if (!codexAlerted && Math.random() < 0.14 && (!s.activeEvent || s.activeEvent.id !== 'CODEX_RESCUE')) {
            eq.codexUnbacked = true;
            eq.inspectedReturn = true;
            codexAlerted = true;
          } else if (hr < 0.35 && eq.hiddenDefects.indexOf('unformatted') === -1) {
            eq.hiddenDefects.push('unformatted');
          }
        } else if ((eq.category === 'CAMERA' || eq.category === 'MONITOR') && hr < (isMultiDay ? 0.28 : 0.18)) {
          var ed = Math.random() < 0.45 ? 'sdi_burn' : (Math.random() < 0.72 ? 'lemo_break' : 'mount_play');
          if (eq.hiddenDefects.indexOf(ed) === -1) eq.hiddenDefects.push(ed);
        } else if ((eq.category === 'GRIP' || eq.category === 'DOLLY' || eq.category === 'HANDHELD' || eq.category === 'EASYRIG' || eq.category === 'MATTEBOX') && hr < (isMultiDay ? 0.26 : 0.16)) {
          var md = Math.random() < 0.55 ? 'mech_jam' : 'mount_play';
          if (eq.hiddenDefects.indexOf(md) === -1) eq.hiddenDefects.push(md);
        } else if (eq.category === 'LENS' && hr < (isMultiDay ? 0.36 : 0.26)) {
          var rL = Math.random();
          var ld = rL < 0.45 ? 'dirty_lens' : (rL < 0.78 ? 'ffd_shift' : 'stiff_ring');
          if (eq.hiddenDefects.indexOf(ld) === -1) eq.hiddenDefects.push(ld);
        } else if ((eq.category === 'RONIN' || eq.category === 'FOCUS') && hr < 0.22) {
          if (eq.hiddenDefects.indexOf('ronin_calib') === -1) eq.hiddenDefects.push('ronin_calib');
        }

        // Реалистичный недовоз мелочёвки (кабель SDI, крышка PL, антенна Teradek и т.д.)
        if (eq.category !== 'BATTERY' && eq.category !== 'DOLLY' && !eq.codexUnbacked && Math.random() < (isMultiDay ? 0.15 : 0.09)) {
          if (eq.hiddenDefects.indexOf('missing_acc') === -1) {
            eq.hiddenDefects.push('missing_acc');
            eq.missingAccName = pickRandom(CS.MISSING_ACC_NAMES);
          }
        }
        // Спорная ситуация для камер видеонаблюдения (CCTV) Вити!
        if (eq.hiddenDefects.length > 0 && s.cctvDisputes && s.cctvDisputes.length < 3 && Math.random() < 0.42) {
          s.cctvDisputes.push({
            id: CS.State.genId('cctv'),
            itemName: eq.shortName,
            defectShort: CS.DEFECTS[eq.hiddenDefects[0]] ? CS.DEFECTS[eq.hiddenDefects[0]].short : 'дефект',
            bonus: 2400 + Math.floor(Math.random() * 2200),
          });
        }
      }
    });

    CS.Audio.pelicanLatch();
    if (codexAlerted) {
      var ev = CS.EVENTS.CODEX_RESCUE;
      s.activeEvent = { id: ev.id, title: ev.title, desc: ev.desc, icon: ev.icon, color: ev.color };
      CS.Audio.eventAlert();
      CS.State.pushRadio('Продюсер (ПАНИКА)', 'СТОП! НЕ ФОРМАТИРУЙТЕ карту с возврата — забыли слить дубли! Отнесите на Стол Вити (+7 000 ₴)!', 'danger');
      CS.UI && CS.UI.toast('💾 СТОП! Карта с неслитыми дублями! Отнесите её на СТОЛ ВИТИ (+7 000 ₴)!', 'danger');
    } else if (wetCount > 0) {
      CS.State.pushRadio('Рампа', 'Приехал мокрый возврат после ночной смены под дождём! Срочно на сушку!', 'danger');
      CS.UI && CS.UI.toast('🌧️ Мокрый возврат на разгрузке! Выгрузите за +600 ₴ и сушите!', 'danger');
    } else {
      CS.State.pushRadio('Рампа', 'Вернулся Starwagen (' + ret.itemIds.length + ' кейсов). Можно разгрузить за +600 ₴/шт.', 'info');
      CS.UI && CS.UI.toast('🚚 Возврат (' + ret.itemIds.length + ' шт.) на рампе! Выгрузите за +600 ₴/шт.', 'info');
    }
  }

  // ==================== СИРЕНА ВОЗДУШНОЙ ТРЕВОГИ И ПВО (СБАЛАНСИРОВАННО!) ====================
  function chooseAirAlertAction(mode) {
    var s = CS.State.data;
    var sh = s.shahed;
    if (!sh || !sh.active || sh.phase !== 'SIREN') return;
    sh.choiceMade = mode;
    if (mode === 'SHELTER') {
      s.shelterTimer = 10.0;
      sh.phase = 'INCOMING';
      sh.phaseTimer = 1.4;
      CS.State.pushRadio('Витя', 'Всі в укриття на 10 сек! Таймери заморожено, техніка в безпеці.', 'ok');
      CS.UI && CS.UI.toast('🛡️ Команда в укритті — таймеры заказов на паузе 10 сек!', 'success');
    } else {
      s.braveBonusActive = true;
      sh.phase = 'INCOMING';
      sh.phaseTimer = 1.2;
      CS.State.pushRadio('Антон', 'Довантажуємо Starwagen під ППО! +15% бонус за сміливість до кінця зміни!', 'warn');
      CS.UI && CS.UI.toast('⚡ Продолжаем работу (+15% бонус к выдаче до конца дня)!', 'warn');
    }
    CS.Audio.click();
  }

  function updateShahedEvent(realDt) {
    var s = CS.State.data;
    var sh = s.shahed;
    if (!sh) return;

    if (s.shelterTimer > 0) {
      s.shelterTimer = Math.max(0, s.shelterTimer - realDt);
    }
    if (sh.shakePower > 0) {
      sh.shakePower = Math.max(0, sh.shakePower - realDt * 4.2);
    }

    if (!sh.active) {
      sh.timer -= realDt;
      if (sh.timer <= 0) {
        sh.active = true;
        sh.phase = 'SIREN';
        sh.phaseTimer = 11.0;
        sh.choiceMade = null;
        sh.x = (40 + Math.random() * 4) * T;
        sh.y = (23 + Math.random() * 3) * T;
        if (CS.Audio.airAlert) CS.Audio.airAlert();
        CS.State.pushRadio('⚠️ ТРИВОГА', 'Повітряна тривога в Києві! Оберіть: в укриття або продовжити відвантаження.', 'danger');
        CS.UI && CS.UI.toast('🚨 Повітряна тривога! Оберіть дію зверху ліворуч!', 'danger');
      }
      return;
    }

    sh.phaseTimer -= realDt;
    if (sh.phase === 'SIREN' && sh.phaseTimer <= 0) {
      sh.phase = 'INCOMING';
      sh.phaseTimer = 1.3;
      CS.Audio.shahedBoom();
    } else if (sh.phase === 'INCOMING' && sh.phaseTimer <= 0) {
      sh.phase = 'EXPLODING';
      sh.phaseTimer = 1.8;
      sh.shakePower = (sh.choiceMade === 'SHELTER') ? 2.5 : 6.5;

      if (CS.Player) {
        CS.Player.spawnParticles(sh.x, sh.y, '#facc15', 14);
        CS.Player.spawnParticles(sh.x, sh.y, '#ef4444', 12);
        CS.Player.spawnParticles(sh.x, sh.y, '#94a3b8', 10);
      }

      var reactions = ['Збили Шахед! ППО сила!', 'Ого, як трусонуло!', 'Тримаємось, працюємо далі!', 'Дякуємо ППО!'];
      s.crew.forEach(function (c, idx) {
        if (CS.NPC && idx % 2 === 0) {
          var line = c.id === 'krasnozhon' ? 'ААА! ВСЕ ПРОПАЛО!!' : pickRandom(reactions);
          CS.NPC.say(c, line, 3.2);
        }
      });
      if (s.celebrities && CS.NPC) {
        var cel = pickRandom(s.celebrities);
        if (cel) CS.NPC.say(cel, 'ППО збили! Продовжуємо зйомку!', 3.4);
      }

      // 35% шанс блэкаута — но теперь его можно решить запуском Киногенератора MOVIE SOLUTIONS во дворе!
      if ((!s.activeEvent || s.activeEvent.id !== 'BLACKOUT') && Math.random() < 0.38) {
        triggerBlackout();
      }
    } else if (sh.phase === 'EXPLODING' && sh.phaseTimer <= 0) {
      sh.active = false;
      sh.phase = 'NONE';
      sh.choiceMade = null;
      // Реалистичный интервал: ~1 раз в 1-2 игровых дня!
      sh.timer = 260 + Math.random() * 180;
    }
  }

  // ==================== УДАР БАЛЛИСТИКИ (МОЩНЕЕ ШАХЕДА + ДО 1 РАЗБИТОГО ПРИБОРА В НЕДЕЛЮ!) ====================
  function getGameWeek(day) {
    return Math.floor((Math.max(1, day || 1) - 1) / 7);
  }

  function pickBallisticSmashCandidate(s) {
    if (!s || !Array.isArray(s.equipment)) return null;
    var candidates = s.equipment.filter(function (eq) {
      return (
        eq.stationId &&
        (eq.status === CS.STATUS.SHELF || eq.status === CS.STATUS.CHARGING ||
         eq.status === CS.STATUS.PREP || eq.status === CS.STATUS.RETURNED) &&
        !eq.codexUnbacked
      );
    });
    if (candidates.length === 0) return null;
    // Стараемся не разбивать единственную камеру на складе, если есть другая техника
    var cameras = s.equipment.filter(function (e) { return e.category === 'CAMERA'; });
    var safer = candidates.filter(function (eq) {
      return !(eq.category === 'CAMERA' && cameras.length <= 1);
    });
    var pool = safer.length > 0 ? safer : candidates;
    return pickRandom(pool);
  }

  function triggerBallisticStrike(opts) {
    var s = CS.State.data;
    if (!s) return false;
    if (!s.ballistic) {
      s.ballistic = {
        timer: 330, active: false, phase: 'NONE', phaseTimer: 0,
        x: 36 * T, y: 22 * T, shakePower: 0, flashAlpha: 0, fallingItem: null,
      };
    }
    var b = s.ballistic;
    if (b.active && !(opts && opts.force)) return false;

    b.active = true;
    b.phase = 'WARNING';
    b.phaseTimer = (opts && typeof opts.warningSec === 'number') ? opts.warningSec : 4.2;
    b.x = (32 + Math.random() * 12) * T;
    b.y = (18 + Math.random() * 7) * T;
    b.shakePower = 0;
    b.flashAlpha = 0;
    b.fallingItem = null;

    if (CS.Audio && CS.Audio.ballisticWarning) CS.Audio.ballisticWarning();
    else if (CS.Audio && CS.Audio.airAlert) CS.Audio.airAlert();

    CS.State.pushRadio('🚀 БАЛЛИСТИКА!', 'УГРОЗА БАЛЛИСТИЧЕСКОГО УДАРА ПО КИЕВУ! Держитесь за стеллажи!', 'danger');
    CS.UI && CS.UI.toast('🚀 БАЛЛИСТИКА! Срочно в укрытие — сейчас сильно тряхнёт склад!', 'danger');

    if (Array.isArray(s.crew) && CS.NPC) {
      s.crew.forEach(function (c, idx) {
        if (idx % 3 === 0 || c.id === 'krasnozhon') {
          var line = c.id === 'krasnozhon' ? 'ААА! БАЛІСТИКА!! ВСЕ ПРОПАЛО!!' : '🚀 Балістика! Тримайте стелажі!';
          CS.NPC.say(c, line, 3.6);
        }
      });
    }
    return true;
  }

  function executeBallisticImpact(b) {
    var s = CS.State.data;
    b.phase = 'IMPACT';
    b.phaseTimer = 2.6;
    // Гораздо мощнее Шахеда (у Шахеда 6.5 — у баллистики 16.0 и дольше затухание!)
    b.shakePower = (s.shelterTimer > 0) ? 9.5 : 16.0;
    b.flashAlpha = 0.85;

    if (CS.Audio && CS.Audio.ballisticBoom) CS.Audio.ballisticBoom();
    else if (CS.Audio && CS.Audio.shahedBoom) CS.Audio.shahedBoom();

    if (CS.Player) {
      CS.Player.spawnParticles(b.x, b.y, '#ffffff', 22);
      CS.Player.spawnParticles(b.x, b.y, '#fb923c', 26);
      CS.Player.spawnParticles(b.x, b.y, '#ef4444', 20);
      CS.Player.spawnParticles(b.x, b.y, '#cbd5e1', 18);
    }

    // 1 раз в игровую неделю (7 дней) от мощной волны падает со стеллажа и разбивается 1 ед. оборудования!
    var currentWeek = getGameWeek(s.day);
    var smashedItem = null;
    b.smashedItemName = null;
    if (s.lastBallisticSmashWeek !== currentWeek) {
      var victim = pickBallisticSmashCandidate(s);
      if (victim) {
        s.lastBallisticSmashWeek = currentWeek;
        smashedItem = victim;
        b.smashedItemName = victim.name;
        var st = CS.Map && CS.Map.getStation ? CS.Map.getStation(victim.stationId) : null;
        var fxX = st ? ((st.tx + st.tw / 2) * T) : (35 * T);
        var fxY = st ? ((st.ty + 0.5) * T) : (16 * T);

        b.fallingItem = {
          id: victim.id,
          name: victim.name,
          shortName: victim.shortName || victim.name,
          icon: victim.icon || '📦',
          x: fxX,
          y: fxY - 12,
          startY: fxY - 12,
          targetY: fxY + 14,
          progress: 0,
          smashed: false,
        };

        // Если на складе мало техники (старт с нуля) — не ломаем игру, делаем критический дефект; иначе разбивается насовсем!
        if (s.equipment.length <= 4) {
          victim.defects = ['broken', 'dusty'];
          victim.prepped = false;
          CS.State.pushRadio('💥 БАЛЛИСТИКА', 'От ударной волны упала техника «' + victim.name + '» и серьёзно повредилась — срочно в PRO Service!', 'danger');
          CS.UI && CS.UI.toast('💥 От волны баллистики упала и разбилась «' + victim.shortName + '» (нужен ремонт в PRO Service)!', 'danger');
        } else {
          CS.State.removeEquipmentPermanently(victim.id);
          CS.State.pushRadio('💥 БАЛЛИСТИКА', 'Ударной волной со стеллажа сбросило и РАЗБИЛО вдребезги: ' + victim.name + ' (-1 шт.)!', 'danger');
          CS.UI && CS.UI.toast('💥 От взрыва баллистики со стеллажа упала и разбилась 1 ед.: ' + victim.name + '!', 'danger');
        }

        if (CS.Player && CS.Player.spawnFloatingText) {
          CS.Player.spawnFloatingText(fxX, fxY - 16, '💥 -1 ' + (victim.shortName || victim.name) + ' РАЗБИТО!', '#f87171');
        }
      }
    }

    if (!smashedItem) {
      CS.State.pushRadio('🚀 БАЛЛИСТИКА', 'Мощный прилёт рядом! Склад сильно тряхнуло, но стеллажи выдержали — техника цела!', 'warn');
      CS.UI && CS.UI.toast('💥 Мощнейший взрыв баллистики! Склад содрогнулся, но стеллажи устояли!', 'warn');
    }

    if (Array.isArray(s.crew) && CS.NPC) {
      var bLines = ['ОГО!! Аж стелажі підстрибнули!!', 'Це була балістика! Всі цілі?!', 'Тримайтеся, хвиля нереальна!', 'Сергію, перевір стелажі!'];
      s.crew.forEach(function (c, idx) {
        if (idx % 2 === 0) {
          var l = c.id === 'krasnozhon' ? 'МАМОЧКИ! БАЛІСТИКА! ВСЕ ПОСИПАЛОСЬ!!' : pickRandom(bLines);
          CS.NPC.say(c, l, 3.8);
        }
      });
    }

    // Высокий шанс отключения света при баллистике (50%)
    if ((!s.activeEvent || s.activeEvent.id !== 'BLACKOUT') && Math.random() < 0.50) {
      triggerBlackout();
    }
    CS.State.save();
  }

  function updateBallisticEvent(realDt) {
    var s = CS.State.data;
    if (!s || !s.ballistic) return;
    var b = s.ballistic;

    if (b.shakePower > 0) {
      // Баллистика затухает медленнее, чем Шахед — склад дольше дрожит!
      b.shakePower = Math.max(0, b.shakePower - realDt * 3.4);
    }
    if (b.flashAlpha > 0) {
      b.flashAlpha = Math.max(0, b.flashAlpha - realDt * 1.15);
    }

    // Анимация падающего со стеллажа и разбивающегося оборудования
    if (b.fallingItem) {
      var fi = b.fallingItem;
      if (fi.progress < 1) {
        fi.progress = Math.min(1, fi.progress + realDt * 2.6);
        var ease = fi.progress * fi.progress;
        fi.y = fi.startY + (fi.targetY - fi.startY) * ease;
        if (fi.progress >= 1 && !fi.smashed) {
          fi.smashed = true;
          if (CS.Audio && CS.Audio.equipmentShatter) CS.Audio.equipmentShatter();
          if (CS.Player) {
            CS.Player.spawnParticles(fi.x, fi.y, '#f87171', 16);
            CS.Player.spawnParticles(fi.x, fi.y, '#e2e8f0', 14);
            CS.Player.spawnParticles(fi.x, fi.y, '#facc15', 10);
          }
        }
      }
    }

    if (!b.active) {
      // Не накладываем баллистику прямо поверх активного Шахеда или ночной смены
      if ((s.shahed && s.shahed.active) || s.isNightShift) return;
      b.timer -= realDt;
      if (b.timer <= 0) {
        triggerBallisticStrike();
      }
      return;
    }

    b.phaseTimer -= realDt;
    if (b.phase === 'WARNING' && b.phaseTimer <= 0) {
      executeBallisticImpact(b);
    } else if (b.phase === 'IMPACT' && b.phaseTimer <= 0) {
      b.phase = 'AFTERSHOCK';
      b.phaseTimer = 1.6;
    } else if (b.phase === 'AFTERSHOCK' && b.phaseTimer <= 0) {
      b.active = false;
      b.phase = 'NONE';
      b.fallingItem = null;
      b.smashedItemName = null;
      b.timer = 320 + Math.random() * 210;
    }
  }

  function triggerBlackout() {
    var s = CS.State.data;
    var ev = CS.EVENTS.BLACKOUT;
    s.activeEvent = { id: ev.id, title: ev.title, desc: ev.desc, icon: ev.icon, color: ev.color };
    s.blackoutTimer = 55 + Math.random() * 25; // Через 55-80с городская сеть возвращается!
    if (s.upgrades.auto_gen && s.generator.fuel > 0) {
      s.generator.running = true;
      CS.Audio.generatorStart && CS.Audio.generatorStart();
      CS.State.pushRadio('Макс', 'Світло пропало, але АВР сам запустив кіногенератор MOVIE SOLUTIONS!', 'ok');
      CS.UI && CS.UI.toast('⚡ Відключення світла — АВР автоматично запустив генератор! Толик побіг на щитки!', 'warn');
    } else {
      CS.State.pushRadio('Макс', 'Вибило світло! Біжіть у двір праворуч — запускайте кіногенератор MOVIE SOLUTIONS!', 'danger');
      CS.UI && CS.UI.toast('🔌 Відключення світла! Електрик Толик біжить перемикати тумблери на генератор!', 'warn');
    }
    if (CS.NPC && CS.NPC.startElectricianBlackout) CS.NPC.startElectricianBlackout();
    var vit = CS.State.getCrewById && CS.State.getCrewById('vitya');
    if (vit && !vit.offDuty && CS.NPC && CS.NPC.say) {
      CS.NPC.say(vit, 'При Руслані такої хуйні не було', 4.0);
    }
  }

  function restorePower() {
    var s = CS.State.data;
    if (!s) return false;
    var wasBlackout = !!(s.activeEvent && s.activeEvent.id === 'BLACKOUT');
    if (wasBlackout) s.activeEvent = null;
    s.blackoutTimer = 0;
    if (s.generator && s.generator.running) {
      s.generator.running = false;
    }
    if (CS.Audio && CS.Audio.chargeBeep) CS.Audio.chargeBeep();
    CS.State.pushRadio('⚡ Світло є!', 'Міську електромережу відновлено! Електрик Толик перемикає тумблери назад — можна вмикати кондиціонери!', 'ok');
    CS.UI && CS.UI.toast('💡 Свет дали! Электрик переключает тумблеры — можно включать кондиционеры!', 'success');
    if (CS.NPC && CS.NPC.startElectricianRestore) CS.NPC.startElectricianRestore();
    return true;
  }

  function maybeTriggerRandomEvent() {
    var s = CS.State.data;
    if (s.day < 2 || s.activeEvent) return;
    if (s.day - s.lastEventDay < 1) return;
    if (Math.random() > 0.72) return;

    var keys = ['RAIN_SHIFT', 'VIP_DOP', 'BLACKOUT', 'URGENT_DOSYL', 'BRANCH_LVIV', 'CODEX_RESCUE'];
    var evKey = pickRandom(keys);
    var ev = CS.EVENTS[evKey];
    s.lastEventDay = s.day;

    if (evKey === 'BLACKOUT') {
      triggerBlackout();
      return;
    }

    s.activeEvent = { id: ev.id, title: ev.title, desc: ev.desc, icon: ev.icon, color: ev.color };
    CS.Audio.eventAlert();
    CS.UI && CS.UI.toast(ev.icon + ' СОБЫТИЕ: ' + ev.title, 'warn');

    if (evKey === 'RAIN_SHIFT') {
      var candidates = s.equipment.filter(function (eq) { return eq.status === CS.STATUS.SHELF && eq.defects.length === 0; }).slice(0, 2);
      if (candidates.length > 0) processReturnArrival({ itemIds: candidates.map(function (c) { return c.id; }), orderId: null, forceWet: true });
    } else if (evKey === 'VIP_DOP') {
      createOrder({ isVip: true });
    } else if (evKey === 'URGENT_DOSYL') {
      createOrder({ isDosyl: true });
    } else if (evKey === 'BRANCH_LVIV') {
      createOrder({ isBranch: true });
    } else if (evKey === 'CODEX_RESCUE') {
      var mediaEq = s.equipment.find(function (eq) { return eq.category === 'MEDIA' && eq.status === CS.STATUS.SHELF && !eq.codexUnbacked; });
      if (mediaEq) {
        processReturnArrival({ itemIds: [mediaEq.id], orderId: null, forceCodexRescue: true });
      }
    }
  }

  // ==================== ОБНОВЛЕНИЕ 2-ЭТАПНЫХ ТЕСТ-КОМНАТ ====================
  function updateTestRooms(realDt) {
    var s = CS.State.data;
    s.orders.forEach(function (ord) {
      if (ord.status !== 'TESTING_WAIT') return;
      ord.testTimer -= realDt * (s.upgrades && s.upgrades.test_room_4k ? 2.0 : 1.0);
      if (ord.testTimer <= 0) {
        // Тест в тест-комнате завершён! Переходим к Этапу 2: Отгрузка помеченного комплекта!
        var finalSlot = getDestinationSlot(ord.finalDestAfterTest || 'DOCK');
        ord.status = 'ACTIVE';
        ord.stage = 'DISPATCH';
        ord.isTestRoom = false;
        ord.isPavilion = (ord.finalDestAfterTest === 'PAVILION');
        ord.targetStationId = finalSlot.stationId;
        ord.targetLabel = finalSlot.label;
        ord.clientPos = { x: finalSlot.x, y: finalSlot.y };
        ord.title = 'Этап 2/2 Отгрузка → ' + finalSlot.label;
        ord.deadlineMin = Math.min((s.isNightShift ? CS.NIGHT_END_MIN : CS.DAY_END_MIN) - 10, s.timeMin + 140);

        // Помечаем кейсы на столе тест-комнаты готовыми к вывозу (prepped = true + цветной тейп!)
        ord.requirements.forEach(function (r) {
          r.fulfilled = false;
          var eq = CS.State.getEquipmentById(r.itemId);
          if (eq) {
            eq.status = CS.STATUS.SHELF;
            eq.prepped = true;
            eq.tapeColor = ord.tapeColor;
            eq.claimedByNpc = null;
          }
          r.itemId = null;
        });
        ord.deliveredIds = [];

        if (finalSlot.stationId === 'dock_dispatch') {
          var vTest = spawnVanForOwner(ord.id, ord.client ? ord.client.name : 'STARWAGEN', { desiredX: finalSlot.x - 24 });
          ord.vanId = vTest.id;
        }

        CS.Audio.prepDone();
        CS.State.pushRadio('Тест-рум', 'Тест по мире пройден! Заберите тейпованный комплект и отгрузите → ' + finalSlot.label + '!', 'ok');
        CS.UI && CS.UI.toast('✅ Тест пройден! Отнесите комплект из тест-комнаты → ' + finalSlot.label + '!', 'success');
      }
    });
  }

  CS.Orders = {
    formatTime: formatTime,
    // Сброс «часов спавна» после загрузки/импорта сейва — иначе заказы не появляются до конца дня
    resetSpawnClock: function () {
      var st = CS.State && CS.State.data;
      nextOrderSpawnMin = st ? (st.timeMin + 6) : (CS.DAY_START_MIN + 10);
    },
    completeKuzmenkoSale: completeKuzmenkoSale,
    chooseAirAlertAction: chooseAirAlertAction,
    ensureParkedFleet: ensureParkedFleet,
    spawnVanForOwner: spawnVanForOwner,
    releaseVanForOwner: releaseVanForOwner,
    triggerBlackout: triggerBlackout,
    restorePower: restorePower,
    STARWAGEN_STALLS: STARWAGEN_STALLS,
    RAMP_DOCK_BAYS: RAMP_DOCK_BAYS,
    createOrder: createOrder,

    findActiveOrderNeeding: function (catalogId, preferredStationId) {
      var s = CS.State.data;
      if (!s) return null;
      var active = s.orders.filter(function (o) { return o.status === 'ACTIVE'; });
      if (preferredStationId) {
        var exact = active.find(function (o) {
          return o.targetStationId === preferredStationId &&
            o.requirements.some(function (r) { return !r.fulfilled && r.catalogId === catalogId; });
        });
        if (exact) return exact;
      }
      return active.find(function (o) {
        return o.requirements.some(function (r) { return !r.fulfilled && r.catalogId === catalogId; });
      }) || null;
    },

    isCatalogNeededForActiveOrder: function (catalogId) {
      return !!this.findActiveOrderNeeding(catalogId);
    },

    startDay: function () {
      var s = CS.State.data;
      s.timeMin = CS.DAY_START_MIN;
      s.dayOver = false;
      s.isNightShift = false;
      s.nightWarnedToday = false;
      s.nightFade = 0;
      s.completedOrdersToday = 0;
      s.failedOrdersToday = 0;
      s.activeEvent = null;
      s.braveBonusActive = false;
      s.generator.running = false;
      s.vans = [];
      ensureParkedFleet();
      s.departing1ACs = [];

      // Утром вся команда возвращается на посты (кроме переведённых в филиал СЕО!)
      var poachedIds = (s.ceo && Array.isArray(s.ceo.poachedCrewIds)) ? s.ceo.poachedCrewIds : [];
      s.crew.forEach(function (c) {
        var rDef = CS.CREW_ROSTER.find(function (r) { return r.id === c.id; });
        if (poachedIds.indexOf(c.id) !== -1) {
          c.offDuty = true;
          c.homeLeft = true;
          c.statusText = 'Перешёл в филиал СЕО 🏆';
          c.path = [];
          return;
        }
        c.offDuty = false;
        c.homeLeft = false;
        c.isNightChilling = false;
        if (rDef) {
          c.x = rDef.spawnTx * T + 8;
          c.y = rDef.spawnTy * T + 8;
        }
        c.aiState = (c.id === s.activeCrewId) ? 'PLAYER' : (c.id === 'krasnozhon' ? 'ROAM' : 'IDLE');
        c.path = [];
      });
      s.nightAutoWatch = false;
      s.blackoutTimer = 0;
      if (s.cateringVendor) {
        s.cateringVendor.chatsToday = 0;
        s.cateringVendor.chatCooldown = 0;
      }
      if (s.electrician) {
        s.electrician.mode = 'IDLE';
        s.electrician.queue = [];
        s.electrician.path = [];
        s.electrician.breakerStates = { breaker_main: 'GRID', breaker_optics: 'GRID', breaker_pavilion: 'GRID' };
      }
      if (CS.Player) CS.Player.syncFromActiveActor();

      if (s.dog) {
        s.dog.present = false;
        s.dog.visitedToday = false;
        s.dog.pettedToday = false;
        s.dog.aiState = 'AWAY';
        s.dog.path = [];
        s.dog.waypointIdx = 0;
        s.dog.visitTimeMin = (s.day === 1)
          ? (CS.DAY_START_MIN + 16)
          : (CS.DAY_START_MIN + 35 + Math.floor(Math.random() * 370));
      }
      if (s.kozlov) {
        if (s.kozlov.carryingId) {
          var kzEq = CS.State.getEquipmentById(s.kozlov.carryingId);
          if (kzEq) {
            var optRack = CS.State.findRackForCategory(kzEq.category);
            kzEq.stationId = optRack ? optRack.id : null;
            kzEq.status = CS.STATUS.SHELF;
            kzEq.claimedByNpc = null;
          }
          s.kozlov.carryingId = null;
        }
        s.kozlov.present = false;
        s.kozlov.aiState = 'AWAY';
        s.kozlov.path = [];
        s.kozlov.targetItemId = null;
        s.kozlov.visitTimer = 22 + Math.random() * 30;
        s.kozlov.stayTimer = 0;
      }
      // Утренний сброс PRO Service и Робота + снятие всех устаревших блокировок claimedByNpc
      if (Array.isArray(s.proServiceCrew)) {
        s.proServiceCrew.forEach(function (pm) {
          if (pm.carryingId) {
            var pmEq = CS.State.getEquipmentById(pm.carryingId);
            if (pmEq) {
              var pmRack = CS.State.findRackForCategory(pmEq.category);
              pmEq.stationId = pmRack ? pmRack.id : null;
              pmEq.status = (pmRack && pmRack.type === 'CHARGER') ? CS.STATUS.CHARGING : CS.STATUS.SHELF;
            }
            pm.carryingId = null;
          }
          pm.targetItemId = null;
          pm.aiState = 'IDLE';
          pm.path = [];
        });
      }
      if (s.patriotRobot) {
        if (s.patriotRobot.carryingId) {
          var rbEq = CS.State.getEquipmentById(s.patriotRobot.carryingId);
          if (rbEq) {
            var rbRack = CS.State.findRackForCategory(rbEq.category);
            rbEq.stationId = rbRack ? rbRack.id : null;
            rbEq.status = (rbRack && rbRack.type === 'CHARGER') ? CS.STATUS.CHARGING : CS.STATUS.SHELF;
          }
          s.patriotRobot.carryingId = null;
        }
        s.patriotRobot.targetItemId = null;
        s.patriotRobot.aiState = 'IDLE';
        s.patriotRobot.path = [];
      }
      if (Array.isArray(s.equipment)) {
        s.equipment.forEach(function (eq) {
          eq.claimedByNpc = null;
          if (eq.status === CS.STATUS.CARRIED) {
            var eqRack = CS.State.findRackForCategory(eq.category);
            eq.stationId = eqRack ? eqRack.id : null;
            eq.status = (eqRack && eqRack.type === 'CHARGER') ? CS.STATUS.CHARGING : CS.STATUS.SHELF;
          }
        });
      }
      // Новый день — снова можно общаться со звёздами в Павильоне и 1AC в Тест-комнатах за крупные бонусы!
      if (Array.isArray(s.testRoom1ACs)) {
        s.testRoom1ACs.forEach(function (ac) { ac.talkCount = 0; ac.bonusGivenToday = false; ac.talkCooldown = 0; });
      }
      if (Array.isArray(s.celebrities)) {
        s.celebrities.forEach(function (cel) { cel.talkCount = 0; cel.bonusGivenToday = false; cel.talkCooldown = 0; });
      }
      if (s.kuzmenkoBoss) {
        s.kuzmenkoBoss.talkCountToday = 0;
        s.kuzmenkoBoss.raiseAskedToday = false;
      }
      s.todayFinance = {
        rentalIncome: 0, salesIncome: 0, unloadIncome: 0, compensationIncome: 0,
        printerIncome: 0, penalties: 0, partsExpense: 0, purchasesExpense: 0,
        rentExpense: 0, electricityExpense: 0, salaryExpense: 0,
      };
      nextOrderSpawnMin = CS.DAY_START_MIN + 10;

      // Дневной план: масштабируется от размера штата (больше людей -> больше заказов, от 6 до 45/день!)
      s.returnsProcessedToday = 0;
      var totalStaffStart = CS.State.getTotalStaffCount ? CS.State.getTotalStaffCount() : 12;
      s.dayTargetOrders = Math.min(18, Math.max(6, 5 + (s.day - 1) + Math.floor(totalStaffStart * 0.22)));
      s.daySpawnedOrders = 0;

      if (s.orders.filter(function (o) { return o.status === 'ACTIVE' || o.status === 'TESTING_WAIT'; }).length === 0) {
        createOrder({ tutorial: !s.tutorialDone, destType: 'DOCK' });
        createOrder({ isForis: true }); // Заказ дольщика Фориса на Долли/рельсы со Склада №3!
        createOrder({ isBigOrder: true, destType: 'DOCK' }); // Большой заказ 10–15 поз. на тележку Magliner!
        createOrder({ destType: 'PAVILION' });
        createOrder({ destType: 'TEST_ROOM', projectType: 'TEST_TO_SHOOT' });
        nextOrderSpawnMin = CS.DAY_START_MIN + 28;
      }
      CS.State.pushRadio('Планирование', '📋 План выездов на День ' + s.day + ': ' + s.dayTargetOrders + ' заказов! Камервагены уже на рампе!', 'info');

      if (s.day % 7 === 0) {
        var weeklyPool = ['arri_alexa_mini', 'angenieux_ez', 'teradek_bolt_4k', 'oconnor_2575d', 'dji_ronin_2', 'arri_hi5'];
        s.suppliers.pendingCatalogIds.push(pickRandom(weeklyPool));
        s.suppliers.isWeeklyGift = true;
        CS.NPC && CS.NPC.triggerSuppliersDelivery(true);
      }

      if (s.day > 1 && (!CS.State.hasDepartment || CS.State.hasDepartment('dept_sales'))) CS.State.restockSalesRack();

      maybeTriggerRandomEvent();
    },

    deliverItem: function (eq, worldX, worldY, stationId, deliverActorId) {
      var s = CS.State.data;
      if (eq.codexUnbacked) {
        return { ok: false, msg: 'На карте неслитые дубли! Отнесите её на СТОЛ ВИТИ!' };
      }

      var targetOrder = this.findActiveOrderNeeding(eq.catalogId, stationId);
      if (!targetOrder) {
        return { ok: false, msg: eq.shortName + ' не требуется здесь!' };
      }

      // Проверка Film Crew при финальной отгрузке (если это последняя позиция заказа с требованием механика)
      var remainingBefore = targetOrder.requirements.filter(function (r) { return !r.fulfilled; }).length;
      if (targetOrder.stage === 'DISPATCH' && targetOrder.requiresFieldCrew && !targetOrder.fieldCrewAssigned && remainingBefore === 1) {
        if (s.fieldCrew.busy >= s.fieldCrew.total) {
          return { ok: false, msg: 'Нет свободного механика Film Crew! Наймите в Планшете → Персонал или дождитесь возврата!' };
        }
      }

      var targetReq = targetOrder.requirements.find(function (r) { return !r.fulfilled && r.catalogId === eq.catalogId; });

      if (eq.charge !== null && eq.charge < 80) {
        targetOrder.penaltyRatio += 0.30;
        targetOrder.penaltyReasons.push('Разряженная батарея');
      }
      if (eq.defects.length > 0 || eq.hiddenDefects.length > 0) {
        targetOrder.penaltyRatio += 0.35;
        targetOrder.penaltyReasons.push('Неисправная техника / недовоз');
        if (eq.hiddenDefects.indexOf('sdi_burn') !== -1) {
          CS.State.addMoney(-CS.DEFECTS.sdi_burn.fineIfMissed, 'penalties', worldX, worldY);
        }
      } else if (!eq.prepped) {
        if (Math.random() < 0.45) {
          targetOrder.penaltyRatio += 0.25;
          targetOrder.penaltyReasons.push('Без проверки');
        }
      }

      targetReq.fulfilled = true;
      targetReq.itemId = eq.id;
      targetOrder.deliveredIds.push(eq.id);
      eq.lastOrderId = targetOrder.id;
      eq.claimedByNpc = null;
      if (CS.FX) {
        CS.FX.trigger('DISPATCH_DELIVER', worldX, worldY, { stationId: targetOrder.targetStationId, label: eq.shortName });
      }

      // Если это 1-й этап (Тест-комната) — кладём кейсы на стол Тест-комнаты и клеим цветной тейп!
      if (targetOrder.stage === 'TEST') {
        eq.status = CS.STATUS.TESTING;
        eq.stationId = targetOrder.targetStationId;
        eq.tapeColor = targetOrder.tapeColor;
        eq.testOrderId = targetOrder.id;
      } else {
        eq.status = CS.STATUS.RENTED;
        eq.stationId = null;
        eq.prepped = false;
      }

      CS.Audio.barcodeScan ? CS.Audio.barcodeScan() : CS.Audio.pelicanLatch();

      if (!s.tutorialDone && s.tutorialStep === 2) {
        s.tutorialStep = 3;
        s.tutorialDone = true;
        CS.State.addMoney(1000, 'rentalIncome', worldX, worldY - 14);
      }

      var allDone = targetOrder.requirements.every(function (r) { return r.fulfilled; });
      if (allDone) {
        if (targetOrder.stage === 'TEST') {
          targetOrder.status = 'TESTING_WAIT';
          targetOrder.testTimer = 14.0; // ~14 сек реального времени на тест по мире Siemens Star!
          CS.Audio.prepDone();
          CS.State.pushRadio('Тест-рум', 'Комплект собран в ' + targetOrder.targetLabel + '! 1AC тестирует по мире и клеит тейп...', 'info');
          CS.UI && CS.UI.toast('🧪 ' + targetOrder.targetLabel + ': идёт тест оптики и камеры (14 сек)...', 'info');
        } else {
          this.completeOrder(targetOrder, worldX, worldY, deliverActorId);
        }
      } else {
        CS.Player && CS.Player.spawnFloatingText(worldX, worldY - 12, 'Скан ✓: ' + eq.shortName, '#4ade80');
      }
      return { ok: true, completed: allDone, order: targetOrder };
    },

    completeOrder: function (order, worldX, worldY, deliverActorId) {
      var s = CS.State.data;
      order.status = 'COMPLETED';
      s.completedOrdersToday++;

      if (order.requiresFieldCrew && !order.fieldCrewAssigned && s.fieldCrew.busy < s.fieldCrew.total) {
        order.fieldCrewAssigned = true;
        s.fieldCrew.busy += 1;
      }

      var penaltyCap = Math.min(0.65, order.penaltyRatio);
      var totalPayout = Math.round(order.basePay * (1 - penaltyCap));

      // Перк Антона: +15% чаевых при идеальной выдаче!
      var actId = deliverActorId || s.activeCrewId;
      var antonBonus = (actId === 'anton' && penaltyCap === 0) ? Math.round(totalPayout * 0.15) : 0;
      // Бонус за смелость под тревогой (+15%)
      var braveBonus = s.braveBonusActive ? Math.round(totalPayout * 0.15) : 0;
      totalPayout += antonBonus + braveBonus;

      // Бонусы от апгрейдов базы, обучения персонала и специализаций!
      var upgMult = 1.0;
      if (s.upgrades.laser_scanner) upgMult += 0.15;
      if (s.upgrades.crm_patriot_ai) upgMult += 0.18;
      if (s.upgrades.patriot_brand_sign) upgMult += 0.12;
      if (order.isPavilion && s.upgrades.vip_lounge) upgMult += 0.20;
      if (order.isForis && s.upgrades.dolly_winch) upgMult += 0.20;
      if ((order.isDosyl || order.isBranch) && s.upgrades.express_couriers) upgMult += 0.25;
      if (order.fieldCrewAssigned && CS.State.getStaffTrainingBonus) {
        upgMult += CS.State.getStaffTrainingBonus('staff_film_academy');
      }
      if (CS.State.getCrewSpec) {
        if (CS.State.getCrewSpec('vitya') === 'dispatcher') upgMult += 0.10;
        if (actId === 'anton' && penaltyCap === 0 && CS.State.getCrewSpec('anton') === 'vip_tips') upgMult += 0.12;
      }
      if (upgMult > 1.0) totalPayout = Math.round(totalPayout * upgMult);

      if (order.basePay - Math.round(order.basePay * (1 - penaltyCap)) > 0) {
        s.todayFinance.penalties += (order.basePay - Math.round(order.basePay * (1 - penaltyCap)));
      }

      // Для многодневного кино: предоплата 50% сейчас + вторые 50% при возврате!
      var payNow = totalPayout;
      if (order.projectType === 'FEATURE') {
        payNow = Math.round(totalPayout * 0.5);
        order.prepaidPaid = payNow;
        order.remainingPay = totalPayout - payNow;
      }

      CS.State.addMoney(payNow, 'rentalIncome', worldX, worldY);
      var earnerId = deliverActorId || s.activeCrewId;
      CS.State.recordStaffCompanyEarning && CS.State.recordStaffCompanyEarning(earnerId, payNow);
      if (penaltyCap === 0) {
        var earnerAct = CS.State.findAnyStaffById ? CS.State.findAnyStaffById(earnerId) : null;
        var raiseMult = 1 + ((earnerAct && earnerAct.salaryRaiseLevel) ? earnerAct.salaryRaiseLevel * 0.15 : 0);
        var personalTip = Math.round(Math.max(250, Math.round(payNow * 0.05)) * raiseMult);
        CS.State.addStaffPersonalEarning && CS.State.addStaffPersonalEarning(earnerId, personalTip, worldX, worldY - 14);
        // Ускоренный многофакторный рост рейтинга MOVIE SOLUTIONS!
        var repGain = (order.isVip || order.isForis || order.targetStationId === 'pavilion_set') ? 0.40 : 0.30;
        var totalDur = Math.max(10, (order.deadlineMin || 0) - (order.createdMin || (order.deadlineMin - 120)));
        if ((order.deadlineMin - s.timeMin) > totalDur * 0.45) repGain += 0.15; // Быстрая выдача!
        CS.State.changeReputation(repGain, worldX, worldY);
      } else {
        CS.State.changeReputation(-0.18, worldX, worldY);
      }
      CS.Audio.cashRegister();

      var extraTxt = '';
      if (order.projectType === 'FEATURE') extraTxt = ' (50% предоплата, ещё +' + order.remainingPay.toLocaleString('ru-RU') + ' ₴ при возврате!)';
      else if (antonBonus > 0) extraTxt = ' (+15% перк Антона!)';

      CS.State.pushRadio('Выдача', 'Отгружен заказ [' + order.targetLabel + '] +' + payNow.toLocaleString('ru-RU') + ' ₴' + extraTxt, 'ok');
      CS.UI && CS.UI.toast('✅ [' + order.targetLabel + '] Выдано! +' + payNow.toLocaleString('ru-RU') + ' ₴' + extraTxt, 'success');

      scheduleReturn(order.deliveredIds, order);

      // Анимация: 1AC (или Форис) берёт кейс, идёт именно к СВОЕМУ камервагену, садится внутрь и уезжает!
      if (order.targetStationId === 'dock_dispatch') {
        if (!Array.isArray(s.departing1ACs)) s.departing1ACs = [];
        var myVan = spawnVanForOwner(order.id, order.isForis ? 'DOLLY VAN' : order.client.name, { desiredX: order.clientPos.x - 24 });
        if (myVan.state === 'arriving') {
          myVan.x = myVan.dockX;
          myVan.y = myVan.dockY;
          myVan.phase = 'DOCKED_LOADING';
          myVan.state = 'parked';
          myVan.rampOpen = 1;
          myVan.angle = 0;
        }
        var lastCat = (order.requirements[0] && order.requirements[0].catalogId) || 'sony_fx6';
        s.departing1ACs.push({
          id: CS.State.genId('dep1ac'),
          ownerId: order.id,
          name: order.client.name,
          shirt: order.client.shirt,
          hat: order.client.hat,
          pants: '#1e293b',
          hair: '#3b2417',
          skin: '#f4c4a0',
          x: order.clientPos.x,
          y: order.clientPos.y,
          targetX: myVan.dockX + 42,
          targetY: myVan.dockY + 2,
          carryingSpriteId: lastCat,
          facing: 'down',
          walkFrame: 0,
          phase: 'WALK_TO_VAN',
          timer: 0,
          speech: order.isForis ? 'Дякую, Максе! Доллі на базі, погнали!' : 'Дякую! Сідаю в камерваген, поїхали!',
          speechTimer: 3.4,
        });
      }
    },

    // Полная механика возврата: 1AC приезжает на камервагене и предлагает выгрузить за ₴ (требует 3 сек работы!) или выгрузит сам!
    chooseReturnUnload: function (choice) {
      var s = CS.State.data;
      var ra = s.returnArrival;
      if (!ra || ra.phase !== 'OFFERING') return false;

      if (choice === 'PLAYER') {
        ra.choice = 'PLAYER';
        ra.phase = 'PLAYER_UNLOADING';
        ra.workTimer = 3.0;
        ra.workDuration = 3.0;
        ra.actor.speech = 'Супер! Давай разом вивантажимо кейси на палету!';
        ra.actor.speechTimer = 3.2;
        CS.Audio.click();
        CS.UI && CS.UI.toast('📦 Выгружаем возврат (' + ra.ret.itemIds.length + ' шт.) на паллету (~3 сек)...', 'info');
      } else {
        ra.choice = 'SELF';
        ra.phase = 'SELF_UNLOADING';
        ra.workTimer = 5.0;
        ra.workDuration = 5.0;
        ra.actor.speech = 'Добре, я сам вивантажу в зону прийомки!';
        ra.actor.speechTimer = 3.6;
        CS.Audio.click();
        CS.State.pushRadio('Возврат', '🔧 1AC сам выгружает возврат (' + ra.ret.itemIds.length + ' шт.) в зону приёмки.', 'info');
        CS.UI && CS.UI.toast('🔧 1AC сам выгружает ' + ra.ret.itemIds.length + ' кейсов в зону приёмки...', 'info');
      }
      return true;
    },

    // Быстрое завершение ночной смены Лёши (если нет срочных задач, до 08:00 + полная зарядка батарей!)
    skipNightShift: function () {
      var s = CS.State.data;
      if (!s || !s.isNightShift || s.dayOver) return false;
      // Дозаряжаем все батареи, стоящие на Battery Wall за ночь!
      s.equipment.forEach(function (eq) {
        if (eq.status === CS.STATUS.CHARGING && eq.charge !== null) {
          eq.charge = eq.maxCharge || 100;
        }
      });
      if (CS.Audio && CS.Audio.morningRooster) CS.Audio.morningRooster();
      CS.State.pushRadio('🌙 Ночная смена', '⏭ Лёша завершил ночное дежурство — батареи заряжены, наступает 08:00!', 'ok');
      this.endDay();
      return true;
    },

    update: function (dt) {
      var s = CS.State.data;
      if (s.paused || s.dayOver) return;

      var realDt = dt * s.speedMultiplier;

      // Пока команда в укрытии — игровое время и дедлайны заморожены!
      var timeFrozen = s.shelterTimer > 0;
      if (!timeFrozen) {
        s.timeMin += realDt * CS.GAME_MINUTES_PER_SEC;
      }

      // Воздушная тревога / ПВО (Шахеды) + Баллистика
      updateShahedEvent(realDt);
      updateBallisticEvent(realDt);

      // 2-этапные тест-комнаты
      updateTestRooms(realDt);

      // Киногенератор MOVIE SOLUTIONS: расход дизеля при работе (АВР и подземный бак 500л экономят топливо!)
      if (s.generator && s.generator.running) {
        var burnRate = (s.upgrades.auto_gen ? 0.75 : 1.5) * (s.upgrades.diesel_tank_xl ? 0.34 : 1.0);
        s.generator.fuel = Math.max(0, s.generator.fuel - burnRate * realDt);
        if (s.generator.fuel <= 0) {
          s.generator.running = false;
          CS.Audio.error();
          CS.State.pushRadio('Макс', '⛽ В киногенераторе MOVIE SOLUTIONS кончился дизель! Дозаправьте во дворе!', 'danger');
          CS.UI && CS.UI.toast('⛽ Генератор заглох — долейте дизель во дворе у рампы!', 'danger');
        }
      }

      // SMS-заказ от Кузьменко на телефон Красножона
      if (!s.kuzmenkoOrder && !timeFrozen) {
        s.kuzmenkoCooldown -= realDt;
        if (s.kuzmenkoCooldown <= 0) {
          spawnKuzmenkoOrder();
        }
      }

      // Пассивный доход от акустики Большого Павильона (+3 500 ₴ каждый игровой час!)
      if (!timeFrozen && s.upgrades && s.upgrades.sound_acoustics) {
        if (!CS.State.hasDepartment || CS.State.hasDepartment('dept_pavilion')) {
        s.pavilionPassiveTimer = (s.pavilionPassiveTimer || 0) + realDt;
      }
        if (s.pavilionPassiveTimer >= 42) {
          s.pavilionPassiveTimer = 0;
          CS.State.addMoney(3500, 'rentalIncome', 22 * T, 28 * T);
          CS.State.pushRadio('🎙️ Павильон', 'Пассивный доход от аренды акустики Большого Павильона: +3 500 ₴!', 'ok');
        }
      }

      // Сбалансированная генерация потока заказов (6–18 в день, прекращаем спавн за 80 мин до 18:00!)
      var dynStaff = CS.State.getTotalStaffCount ? CS.State.getTotalStaffCount() : 12;
      var crmExtra = (s.upgrades && s.upgrades.crm_patriot_ai) ? 3 : 0;
      var dynTarget = Math.min(18, Math.max(6, 5 + (s.day - 1) + Math.floor(dynStaff * 0.22) + crmExtra));
      if (dynTarget > (s.dayTargetOrders || 7)) s.dayTargetOrders = dynTarget;

      if (!timeFrozen && s.timeMin >= nextOrderSpawnMin && s.timeMin < CS.DAY_END_MIN - 80 && (s.daySpawnedOrders || 0) < (s.dayTargetOrders || 7)) {
        createOrder();
        var remOrders = Math.max(1, (s.dayTargetOrders || 7) - (s.daySpawnedOrders || 0));
        var remMin = Math.max(25, (CS.DAY_END_MIN - 85) - s.timeMin);
        var interval = Math.max(18, Math.min(48, Math.floor(remMin / remOrders)));
        nextOrderSpawnMin = s.timeMin + interval;
      }

      // Проверка дедлайнов
      if (!timeFrozen) {
        s.orders.forEach(function (ord) {
          if (ord.status !== 'ACTIVE') return;
          if (s.timeMin >= ord.deadlineMin) {
            ord.status = 'FAILED';
            s.failedOrdersToday++;
            CS.State.changeReputation(-0.3, ord.clientPos.x, ord.clientPos.y);
            CS.Audio.error();
            if (ord.deliveredIds.length > 0) {
              processReturnArrival({ itemIds: ord.deliveredIds, orderId: ord.id, forceWet: false });
            }
            CS.State.pushRadio('Клиент-сервис', '❌ Сорван дедлайн по заказу: ' + ord.title, 'danger');
            CS.UI && CS.UI.toast('❌ Просрочен заказ: ' + ord.title, 'danger');
          }
        });
      }

      // Прибытие возвратов (до 25 партий в день!) — камерваген с 1AC и выбором выгрузки за ₴!
      var maxRetDay = CS.MAX_RETURNS_PER_DAY || 25;
      var dueCount = 0;
      for (var rc = 0; rc < s.pendingReturns.length; rc++) {
        var rItem = s.pendingReturns[rc];
        if (s.day > rItem.returnDay || (s.day === rItem.returnDay && s.timeMin >= rItem.returnMin)) dueCount++;
      }
      for (var r = s.pendingReturns.length - 1; r >= 0; r--) {
        if ((s.returnsProcessedToday || 0) >= maxRetDay) break;
        var ret = s.pendingReturns[r];
        if (s.day > ret.returnDay || (s.day === ret.returnDay && s.timeMin >= ret.returnMin)) {
          if (!s.returnArrival && !ret.forceCodexRescue && !ret.forceWet) {
            var cli = pickRandom(CS.CLIENTS);
            var offerSum = ret.itemIds.length * 600;
            var raId = CS.State.genId('ra');
            var retVan = spawnVanForOwner(raId, 'ВОЗВРАТ', { isReturn: true, desiredX: 50.6 * T });
            s.returnArrival = {
              id: raId,
              vanId: retVan.id,
              ret: ret,
              offerMoney: offerSum + ((s.fleetUpgrades && s.fleetUpgrades.hydrolift) ? 450 : 0),
              phase: 'VAN_ARRIVING',
              offerTimer: 26.0,
              workTimer: 0,
              workDuration: 0,
              choice: null,
              actor: {
                id: 'return_1ac',
                name: cli.name,
                shirt: cli.shirt,
                hat: cli.hat,
                pants: '#1e293b',
                hair: '#3b2417',
                skin: '#f4c4a0',
                x: retVan.targetX + 54,
                y: retVan.y + 4,
                facing: 'up',
                walkFrame: 0,
                visible: false,
                speech: null,
                speechTimer: 0,
              },
            };
            CS.Audio.newOrder();
            CS.State.pushRadio('Возврат', '🚐 Камерваген з поверненням #' + ((s.returnsProcessedToday || 0) + 1) + ' (' + ret.itemIds.length + ' поз.) під’їжджає до рампи!', 'info');
            s.pendingReturns.splice(r, 1);
            dueCount--;
            break;
          } else if (ret.forceCodexRescue || ret.forceWet || (s.returnArrival && dueCount > 2)) {
            // Если один возврат уже оформляется у рампы, избыточные возвраты сразу разгружаются в расширенный Терминал Приёмки!
            processReturnArrival(ret, true);
            CS.State.pushRadio('Возврат', '📦 Дополнительный возврат (' + ret.itemIds.length + ' поз.) разгружен на стеллажи Терминала Приёмки!', 'info');
            s.pendingReturns.splice(r, 1);
            dueCount--;
          }
        }
      }

      // Обновление анимации 1AC / Фориса, садящихся в СВОЙ камерваген!
      if (Array.isArray(s.departing1ACs) && s.departing1ACs.length > 0) {
        for (var d1 = s.departing1ACs.length - 1; d1 >= 0; d1--) {
          var dep = s.departing1ACs[d1];
          if (dep.speechTimer > 0) { dep.speechTimer -= realDt; if (dep.speechTimer <= 0) dep.speech = null; }
          if (dep.phase === 'WALK_TO_VAN') {
            var ddx = dep.targetX - dep.x, ddy = dep.targetY - dep.y;
            var ddist = Math.hypot(ddx, ddy);
            if (ddist < 3.5) {
              dep.phase = 'BOARDING';
              dep.timer = 0.65;
              dep.walkFrame = 0;
              dep.carryingSpriteId = null;
              if (CS.Audio && CS.Audio.vanDoorSlam) CS.Audio.vanDoorSlam(); else CS.Audio.pelicanLatch();
              if (CS.Player) CS.Player.spawnParticles(dep.x, dep.y - 6, '#facc15', 5);
            } else {
              var dsp = 50 * dt;
              dep.x += (ddx / ddist) * Math.min(dsp, ddist);
              dep.y += (ddy / ddist) * Math.min(dsp, ddist);
              dep.walkFrame += dt * 7;
              dep.facing = Math.abs(ddx) > Math.abs(ddy) ? (ddx > 0 ? 'right' : 'left') : (ddy > 0 ? 'down' : 'up');
            }
          } else if (dep.phase === 'BOARDING') {
            dep.timer -= dt;
            if (dep.timer <= 0) {
              releaseVanForOwner(dep.ownerId);
              s.departing1ACs.splice(d1, 1);
            }
          }
        }
      }

      // Обновление полного возврата заказа (1AC на СВОЁМ камервагене!)
      if (s.returnArrival) {
        var ra = s.returnArrival;
        var act = ra.actor;
        var raVan = (s.vans || []).find(function (v) { return v.id === ra.vanId || v.ownerId === ra.id; });
        if (act.speechTimer > 0) { act.speechTimer -= dt; if (act.speechTimer <= 0) act.speech = null; }

        if (ra.phase === 'VAN_ARRIVING') {
          if (!raVan || raVan.state === 'parked') {
            ra.phase = 'WALK_TO_DOCK';
            act.visible = true;
            if (raVan) { act.x = raVan.targetX + 54; act.y = raVan.y + 4; }
            act.speech = 'Привезли повернення зі зміни!';
            act.speechTimer = 3.0;
            if (CS.Audio && CS.Audio.vanDoorSlam) CS.Audio.vanDoorSlam(); else CS.Audio.pelicanLatch();
          }
        } else if (ra.phase === 'WALK_TO_DOCK') {
          var gx = 41.2 * T, gy = 21.8 * T;
          var rdx = gx - act.x, rdy = gy - act.y;
          var rdist = Math.hypot(rdx, rdy);
          if (rdist < 3.5) {
            ra.phase = 'OFFERING';
            act.walkFrame = 0;
            act.facing = 'up';
            act.speech = 'Вивантажите за +' + ra.offerMoney.toLocaleString('ru-RU') + ' ₴, чи я сам?';
            act.speechTimer = 26.0;
            CS.UI && CS.UI.toast('🚐 1AC вернулся с заказа (' + ra.ret.itemIds.length + ' шт.): выгрузите за +' + ra.offerMoney.toLocaleString('ru-RU') + ' ₴ или пусть сам!', 'warn');
          } else {
            var rsp = 46 * dt;
            act.x += (rdx / rdist) * Math.min(rsp, rdist);
            act.y += (rdy / rdist) * Math.min(rsp, rdist);
            act.walkFrame += dt * 7;
            act.facing = Math.abs(rdx) > Math.abs(rdy) ? (rdx > 0 ? 'right' : 'left') : (rdy > 0 ? 'down' : 'up');
          }
        } else if (ra.phase === 'OFFERING') {
          ra.offerTimer -= dt;
          if (ra.offerTimer <= 0) {
            CS.Orders.chooseReturnUnload('SELF');
          } else if (CS.Mode1AC && CS.Mode1AC.isActive && CS.Mode1AC.isActive() && ra.offerTimer <= 23.5) {
            // Пока игрок снимает клип в Павильоне (1AC), команда склада сама выгружает возврат и зарабатывает!
            CS.Orders.chooseReturnUnload('PLAYER');
          }
        } else if (ra.phase === 'PLAYER_UNLOADING') {
          ra.workTimer -= realDt;
          act.walkFrame = (Math.floor(ra.workTimer * 8) % 2) ? 1 : 0;
          if (Math.random() < 0.22 && CS.Player) CS.Player.spawnParticles(act.x, act.y - 8, '#4ade80', 1);
          if (ra.workTimer <= 0) {
            var payP = ra.offerMoney || (ra.ret.itemIds.length * 600);
            var companyPay = Math.round(payP * 0.75);
            var personalPay = payP - companyPay;
            var actHero = CS.State.getActiveActor();
            var heroName = actHero ? actHero.name : 'Сотрудник';
            CS.State.addMoney(companyPay, 'unloadIncome', ra.actor.x, ra.actor.y - 16);
            CS.State.addStaffPersonalEarning && CS.State.addStaffPersonalEarning(s.activeCrewId, personalPay, ra.actor.x, ra.actor.y - 26);
            processReturnArrival(ra.ret, true);
            act.speech = 'Дякую за допомогу! Ось оплата +' + payP.toLocaleString('ru-RU') + ' ₴!';
            act.speechTimer = 3.2;
            CS.Audio.cashRegister();
            if (CS.FX) CS.FX.trigger('RETURN_UNLOAD', ra.actor.x, ra.actor.y - 10, { label: '💰 +' + payP.toLocaleString('ru-RU') + ' ₴!' });
            CS.State.pushRadio('Возврат', '💰 ' + heroName + ' выгрузил ' + ra.ret.itemIds.length + ' кейсов: +' + companyPay.toLocaleString('ru-RU') + ' ₴ в кассу и +' + personalPay.toLocaleString('ru-RU') + ' ₴ чаевых!', 'ok');
            CS.UI && CS.UI.toast('💰 Выгрузили возврат! +' + payP.toLocaleString('ru-RU') + ' ₴!', 'success');
            ra.phase = 'BOARDING_BACK';
          }
        } else if (ra.phase === 'SELF_UNLOADING') {
          ra.workTimer -= realDt;
          act.walkFrame = (Math.floor(ra.workTimer * 6) % 2) ? 1 : 0;
          if (Math.random() < 0.15 && CS.Player) CS.Player.spawnParticles(act.x, act.y - 8, '#facc15', 1);
          if (ra.workTimer <= 0) {
            processReturnArrival(ra.ret, true);
            act.speech = 'Все вивантажив на палету! Бувайте!';
            act.speechTimer = 3.0;
            ra.phase = 'BOARDING_BACK';
          }
        } else if (ra.phase === 'BOARDING_BACK') {
          var bx = raVan ? (raVan.targetX + 54) : (32 * T + 54);
          var by = raVan ? (raVan.y + 4) : (24.2 * T);
          var bdx = bx - act.x, bdy = by - act.y;
          var bdist = Math.hypot(bdx, bdy);
          if (bdist < 3.5) {
            act.visible = false;
            if (CS.Audio && CS.Audio.vanDoorSlam) CS.Audio.vanDoorSlam(); else CS.Audio.pelicanLatch();
            releaseVanForOwner(ra.id);
            s.returnArrival = null;
          } else {
            var bsp = 48 * dt;
            act.x += (bdx / bdist) * Math.min(bsp, bdist);
            act.y += (bdy / bdist) * Math.min(bsp, bdist);
            act.walkFrame += dt * 7;
            act.facing = Math.abs(bdx) > Math.abs(bdy) ? (bdx > 0 ? 'right' : 'left') : (bdy > 0 ? 'down' : 'up');
          }
        }
      }

      // Зарядка (учитывает генератор, солнечные панели, fast_chargers, battery_recell_lab и обучение персонала!)
      var powerOut = CS.State.isPowerOut();
      var battCertMult = 1 + (CS.State.getStaffTrainingBonus ? CS.State.getStaffTrainingBonus('staff_battery_cert') : 0) + ((CS.State.getCrewSpec && CS.State.getCrewSpec('zhenya') === 'fast_cell') ? 0.25 : 0);
      var chargeRate = 5.2 * (s.upgrades.fast_chargers ? 2.0 : 1.0) * (s.upgrades.battery_recell_lab ? 1.5 : 1.0) * battCertMult * (powerOut && !s.upgrades.solar_roof ? 0.45 : 1.0);

      s.equipment.forEach(function (eq) {
        if (eq.status === CS.STATUS.CHARGING && eq.charge !== null) {
          var cap = eq.maxCharge || 100;
          if (eq.charge < cap) {
            var prev = eq.charge;
            eq.charge = Math.min(cap, eq.charge + chargeRate * realDt);
            if (prev < cap && eq.charge >= cap) CS.Audio.chargeFull();
          }
        }
        if (eq.defects.indexOf('wet') !== -1 && eq.wetTimer > 0 && !timeFrozen) {
          eq.wetTimer -= realDt;
          if (eq.wetTimer <= 0) {
            eq.wetTimer = 0;
            eq.condition = Math.max(10, eq.condition - 50);
            CS.Audio.error();
            CS.State.pushRadio('PRO Service', '⚠️ Мокрый ' + eq.shortName + ' окислился! Нужно срочно сушить!', 'danger');
          }
        }
      });

      if (s.upgrades.printer_3d && !timeFrozen) {
        s.printerTimer += realDt;
        if (s.printerTimer >= 50) {
          s.printerTimer = 0;
          var pst = CS.Map.getStation('printer_3d_1');
          CS.State.addMoney(500, 'printerIncome', pst ? (pst.tx + 1) * T : 380, pst ? pst.ty * T : 230);
        }
      }

      // Полноценная многофазная анимация автопарка Starwagen (парковка → выезд → рампа → гидроборт → выезд → возврат на стоянку!)
      ensureParkedFleet();
      var turboMult = (s.fleetUpgrades && s.fleetUpgrades.turbo) ? 1.45 : 1.0;
      var liftMult = (s.fleetUpgrades && s.fleetUpgrades.hydrolift) ? 1.65 : 1.0;
      var laneSpeed = 98 * turboMult;
      var maneuverSpeed = 62 * turboMult;

      for (var vi = s.vans.length - 1; vi >= 0; vi--) {
        var v = s.vans[vi];
        v.braking = false;
        v.reversing = false;

        if (v.phase === 'STALL_PARKED') {
          v.x = v.stallX;
          v.y = v.stallY;
          v.angle = 0;
          v.facingDir = 1;
          v.rampOpen = Math.max(0, (v.rampOpen || 0) - dt * 2.5);
          v.blinker = null;
          v.state = 'stall';
          continue;
        }

        if (v.phase === 'ENGINE_START') {
          v.state = 'arriving';
          v.braking = true;
          v.blinker = 'hazard';
          v.phaseTimer -= dt;
          if (Math.random() < 0.35 && CS.Player) {
            CS.Player.spawnParticles(v.x + 4, v.y + 26, '#cbd5e1', 1);
          }
          if (v.phaseTimer <= 0) {
            v.phase = 'PULLING_OUT';
            v.blinker = v.dockX < v.x ? 'left' : 'right';
          }
        } else if (v.phase === 'PULLING_OUT') {
          v.state = 'arriving';
          var dyOut = YARD_LANE_Y - v.y;
          var stepOut = maneuverSpeed * dt;
          if (Math.abs(dyOut) <= stepOut) {
            v.y = YARD_LANE_Y;
            v.angle = 0;
            v.phase = 'DRIVING_TO_DOCK';
          } else {
            v.y += Math.sign(dyOut) * stepOut;
            v.wheelPhase = (v.wheelPhase || 0) + stepOut * 0.25;
            v.facingDir = v.dockX < v.x ? -1 : 1;
            v.angle = v.facingDir > 0 ? -0.14 : 0.14;
            if (Math.random() < 0.25 && CS.Player) CS.Player.spawnParticles(v.x + (v.facingDir > 0 ? 4 : 68), v.y + 26, '#cbd5e1', 1);
          }
        } else if (v.phase === 'DRIVING_TO_DOCK') {
          v.state = 'arriving';
          var dxDock = v.dockX - v.x;
          if (Math.abs(dxDock) > 3) {
            v.facingDir = dxDock >= 0 ? 1 : -1;
            v.blinker = Math.abs(dxDock) < 42 ? (v.facingDir > 0 ? 'left' : 'right') : null;
            var distSlow = Math.abs(dxDock) < 28 ? 0.55 : 1.0;
            var stepX = Math.min(Math.abs(dxDock), laneSpeed * distSlow * dt);
            v.x += Math.sign(dxDock) * stepX;
            v.wheelPhase = (v.wheelPhase || 0) + stepX * 0.28;
            v.angle *= Math.max(0, 1 - dt * 8);
            if (distSlow < 1) v.braking = true;
            if (Math.random() < 0.28 && CS.Player) CS.Player.spawnParticles(v.x + (v.facingDir > 0 ? 4 : 68), v.y + 26, '#cbd5e1', 1);
          } else {
            v.x = v.dockX;
            var dyDock = v.dockY - v.y;
            var stepY = Math.min(Math.abs(dyDock), maneuverSpeed * dt);
            if (Math.abs(dyDock) <= 2) {
              v.y = v.dockY;
              v.angle = 0;
              v.facingDir = 1;
              v.phase = 'DOCKED_LOADING';
              v.state = 'parked';
              v.blinker = 'hazard';
              v.braking = true;
              if (CS.Audio && CS.Audio.vanDoorSlam) CS.Audio.vanDoorSlam();
              if (CS.Audio && CS.Audio.vanLiftgate) CS.Audio.vanLiftgate();
            } else {
              v.y += Math.sign(dyDock) * stepY;
              v.wheelPhase = (v.wheelPhase || 0) + stepY * 0.24;
              v.angle = v.facingDir > 0 ? -0.10 : 0.10;
              v.braking = Math.abs(dyDock) < 16;
            }
          }
        } else if (v.phase === 'DOCKED_LOADING') {
          v.state = 'parked';
          v.angle *= Math.max(0, 1 - dt * 10);
          v.blinker = 'hazard';
          v.rampOpen = Math.min(1, (v.rampOpen || 0) + dt * 1.45 * liftMult);
        } else if (v.phase === 'CLOSING_RAMP') {
          v.state = 'leaving';
          v.blinker = 'right';
          v.braking = true;
          v.rampOpen = Math.max(0, (v.rampOpen || 0) - dt * 1.85 * liftMult);
          v.phaseTimer -= dt;
          if (v.rampOpen <= 0.01 && v.phaseTimer <= 0) {
            v.rampOpen = 0;
            v.phase = 'DEPARTING';
          }
        } else if (v.phase === 'DEPARTING') {
          v.state = 'leaving';
          var dyLane = YARD_LANE_Y - v.y;
          if (Math.abs(dyLane) > 2.5) {
            var stY = Math.min(Math.abs(dyLane), maneuverSpeed * dt);
            v.y += Math.sign(dyLane) * stY;
            v.reversing = true;
            v.facingDir = 1;
            v.angle = 0.11;
            v.wheelPhase = (v.wheelPhase || 0) - stY * 0.22;
          } else {
            v.y = YARD_LANE_Y;
            v.facingDir = 1;
            v.angle *= Math.max(0, 1 - dt * 8);
            var stDep = (laneSpeed * 1.2) * dt;
            v.x += stDep;
            v.wheelPhase = (v.wheelPhase || 0) + stDep * 0.30;
            if (Math.random() < 0.35 && CS.Player) CS.Player.spawnParticles(v.x + 2, v.y + 26, '#cbd5e1', 1);
            if (v.x > (CS.Map.W + 4) * T) {
              v.ownerId = null;
              v.label = null;
              v.dockBayIdx = -1;
              if (v.isFleet) {
                v.phase = 'OFF_SITE';
                v.state = 'offsite';
                v.phaseTimer = 4.2;
              } else {
                v.state = 'gone';
                v.present = false;
                s.vans.splice(vi, 1);
              }
            }
          }
        } else if (v.phase === 'OFF_SITE') {
          v.state = 'offsite';
          v.phaseTimer -= dt;
          if (v.phaseTimer <= 0) {
            v.x = (CS.Map.W + 3) * T;
            v.y = YARD_LANE_Y;
            v.facingDir = -1;
            v.angle = 0;
            v.phase = 'RETURNING_TO_STALL';
            v.state = 'returning';
          }
        } else if (v.phase === 'RETURNING_TO_STALL') {
          v.state = 'returning';
          var dxHome = v.stallX - v.x;
          if (Math.abs(dxHome) > 3) {
            v.facingDir = dxHome >= 0 ? 1 : -1;
            v.blinker = Math.abs(dxHome) < 42 ? 'left' : null;
            var slowH = Math.abs(dxHome) < 28 ? 0.55 : 1.0;
            var stHX = Math.min(Math.abs(dxHome), laneSpeed * slowH * dt);
            v.x += Math.sign(dxHome) * stHX;
            v.wheelPhase = (v.wheelPhase || 0) + stHX * 0.26;
            v.angle *= Math.max(0, 1 - dt * 8);
            if (slowH < 1) v.braking = true;
          } else {
            v.x = v.stallX;
            var dyHome = v.stallY - v.y;
            if (Math.abs(dyHome) <= 2) {
              v.y = v.stallY;
              v.angle = 0;
              v.facingDir = 1;
              v.phase = 'STALL_PARKED';
              v.state = 'stall';
              v.blinker = null;
              v.braking = false;
            } else {
              var stHY = Math.min(Math.abs(dyHome), maneuverSpeed * dt);
              v.y += Math.sign(dyHome) * stHY;
              v.wheelPhase = (v.wheelPhase || 0) + stHY * 0.22;
              v.angle = 0.12;
              v.braking = Math.abs(dyHome) < 16;
            }
          }
        }
      }

      // Таймер возвращения городского электричества после блэкаута -> Электрик переключает тумблеры назад!
      if (!s.isNightShift && s.activeEvent && s.activeEvent.id === 'BLACKOUT' && !timeFrozen) {
        if (typeof s.blackoutTimer !== 'number' || s.blackoutTimer <= 0) s.blackoutTimer = 60;
        s.blackoutTimer -= realDt;
        if (s.blackoutTimer <= 0) {
          restorePower();
        }
      }

      // Мягкое предупреждение за 25 минут до 18:00 (чтобы переход в ночь не был резким!)
      if (!s.isNightShift && !s.nightWarnedToday && s.timeMin >= CS.DAY_END_MIN - 25) {
        s.nightWarnedToday = true;
        if (s.nightShiftEnabled !== false && (!CS.State.isMainCrewHired || CS.State.isMainCrewHired('lesha'))) {
          CS.State.pushRadio('🌇 Закат', '17:35 — скоро 18:00! Команда скоро домой, а Лёша уйдёт в раздевалку смотреть фильмы под пиво 🍺🎬.', 'info');
          CS.UI && CS.UI.toast('🌇 17:35 — скоро 18:00! Лёша скоро пойдёт в раздевалку отдыхать до утра.', 'info');
        } else {
          CS.State.pushRadio('🌇 Закрытие', '17:35 — скоро 18:00, закрытие смены и Итоги дня!', 'info');
          CS.UI && CS.UI.toast('🌇 17:35 — скоро 18:00! Завершите срочные заказы перед итогами дня.', 'info');
        }
      }

      // ==================== 18:00 — НОЧЬ: ЛЁША ИДЁТ В РАЗДЕВАЛКУ СМОТРЕТЬ ФИЛЬМЫ ПОД ПИВО (ИГРАТЬ НЕ НУЖНО!) ====================
      if (!s.isNightShift && s.timeMin >= CS.DAY_END_MIN) {
        if (s.nightShiftEnabled === false || (CS.State.isMainCrewHired && !CS.State.isMainCrewHired('lesha'))) {
          this.endDay();
          return;
        }
        s.isNightShift = true;
        s.nightAutoWatch = true;
        s.nightFade = 0;
        if (CS.Audio && CS.Audio.nightShiftChime) CS.Audio.nightShiftChime();
        var lockerBed = CS.Map && CS.Map.getStation ? CS.Map.getStation('locker_bed') : null;
        var bedTx = lockerBed ? lockerBed.interactTx : 44;
        var bedTy = lockerBed ? lockerBed.interactTy : 16;

        s.crew.forEach(function (c) {
          if (c.carryingId) {
            var heldC = CS.State.getEquipmentById(c.carryingId);
            if (heldC) {
              var rkC = CS.State.findRackForCategory(heldC.category);
              heldC.stationId = rkC ? rkC.id : null;
              heldC.status = (rkC && rkC.type === 'CHARGER') ? CS.STATUS.CHARGING : CS.STATUS.SHELF;
              heldC.claimedByNpc = null;
            }
            c.carryingId = null;
          }
          s.equipment.forEach(function (e) { if (e.claimedByNpc === c.id) e.claimedByNpc = null; });
          c.targetItemId = null;

          if (c.id !== 'lesha') {
            c.offDuty = true;
            c.homeLeft = false;
            c.isSmoking = false;
            c.aiState = 'GOING_HOME';
            c.path = CS.Map.findPath(c.x / T, c.y / T, 36, 23);
            c.statusText = 'Ушёл домой (18:00)';
            c.speech = pickRandom(['Все, 18:00! Я додому, Льоша!', 'До завтра! Льоша, приємного кіно в роздягальні! 🍺', 'Ура, 18:00! Звалюю додому! 🏠']);
            c.speechTimer = 4.0;
          } else {
            c.offDuty = false;
            c.homeLeft = false;
            c.isSmoking = false;
            c.isNightChilling = false;
            c.aiState = 'GO_LOCKER_NIGHT';
            c.path = CS.Map.findPath(c.x / T, c.y / T, bedTx, bedTy);
            c.statusText = 'Идёт в раздевалку смотреть фильмы под пиво 🍺🎬';
            c.speech = 'Всі пішли! Іду в роздягальню на ліжко — фільми під пивко! 🍺🎬';
            c.speechTimer = 5.0;
          }
        });
        if (CS.Mode1AC && CS.Mode1AC.isActive && CS.Mode1AC.isActive()) CS.Mode1AC.exit();
        CS.State.pushRadio('🌙 Нічна зміна', '18:00! Льоша пішов у роздягальню на ліжко дивитись фільми під пиво 🍺🎬 — грати вночі не потрібно, ранок настане сам!', 'info');
        CS.UI && CS.UI.toast('🌙 18:00! Лёша ушёл в раздевалку смотреть фильмы под пиво 🍺🎬 (играть ночью не нужно!)', 'info');
      }

      // Плавное нарастание ночного затемнения
      if (s.isNightShift) {
        s.nightFade = Math.min(1, (s.nightFade || 0) + dt * 0.28);
      }

      // Ночью играть за Лёшу не нужно — время автоматически быстро бежит до 08:00, а батареи сами дозаряжаются!
      if (s.isNightShift && !timeFrozen) {
        s.timeMin += CS.GAME_MINUTES_PER_SEC * 11.5 * realDt;
        s.equipment.forEach(function (eq) {
          if (eq.status === CS.STATUS.CHARGING && eq.charge != null) {
            var cap = eq.maxCharge || 100;
            eq.charge = Math.min(cap, eq.charge + realDt * 22);
          }
        });
      }

      // 08:00 утра — окончание ночи, итоги дня (или сразу новый день) и возвращение команды!
      if (s.timeMin >= CS.NIGHT_END_MIN) {
        if (CS.Audio && CS.Audio.morningRooster) CS.Audio.morningRooster();
        this.endDay();
      }
    },

    evaluateShiftGrade: function (s) {
      var f = s.todayFinance;
      var totalInc = f.rentalIncome + f.salesIncome + f.unloadIncome + f.compensationIncome + f.printerIncome;
      var totalExp = f.rentExpense + f.electricityExpense + f.salaryExpense + f.partsExpense + f.purchasesExpense + f.penalties;
      var net = totalInc - totalExp;
      var totalOrd = s.completedOrdersToday + s.failedOrdersToday;
      var successRate = totalOrd > 0 ? Math.round((s.completedOrdersToday / totalOrd) * 100) : 100;

      var grade = 'B', verdict = 'Хорошая рабочая смена. Команда держит темп!', bonus = 0;
      if (s.completedOrdersToday >= 4 && s.failedOrdersToday === 0 && net > 0) {
        grade = 'S'; verdict = '👑 Кузьменко: «Ідеальна зміна! Жодного зриву — виписую премію +5 000 ₴!»'; bonus = 5000;
      } else if (successRate >= 75 && net >= 0) {
        grade = 'A'; verdict = '⭐ Чабанний: «Відмінна робота складу! Премія за якість +2 500 ₴!»'; bonus = 2500;
      } else if (successRate >= 50 || net >= 0) {
        grade = 'B'; verdict = '👍 Вітя: «Нормальна зміна, завтра зберемо ще швидше!»';
      } else if (successRate >= 25) {
        grade = 'C'; verdict = '⚠️ Кузьменко: «Де відправка?! Багато прострочень — перевірте персонал і зарядки.»';
      } else {
        grade = 'D'; verdict = '🔥 Кузьменко: «Сергію Я не Розумію! Ти шо дикий? Де відправка?»';
      }
      return {
        totalInc: totalInc,
        totalExp: totalExp,
        net: net,
        totalOrd: totalOrd,
        successRate: successRate,
        grade: grade,
        verdict: verdict,
        bonus: bonus,
      };
    },

    endDay: function () {
      var s = CS.State.data;
      if (s.dayOver) return;
      s.dayOver = true;
      s.isNightShift = false;
      s.nightWarnedToday = false;
      s.nightFade = 0;
      s.timeMin = CS.NIGHT_END_MIN;

      s.orders.forEach(function (o) {
        if (o.status === 'ACTIVE' || o.status === 'TESTING_WAIT') {
          o.status = 'FAILED';
          s.failedOrdersToday++;
          if (o.deliveredIds.length > 0) processReturnArrival({ itemIds: o.deliveredIds, orderId: o.id, forceWet: false });
        }
      });

      var isScratch = CS.State.isScratchMode && CS.State.isScratchMode();
      var openedDepts = (CS.State.getOpenedDepartmentsCount ? CS.State.getOpenedDepartmentsCount() : 10);
      var rent = isScratch ? (800 + openedDepts * 160) : CS.DAILY_RENT;
      var baseElec = isScratch ? (200 + openedDepts * 40) : CS.DAILY_ELECTRICITY;
      var elec = Math.round((baseElec + (s.upgrades.fast_chargers ? 250 : 0)) * (s.upgrades.solar_roof ? 0.4 : 1.0));
      var salaries = CS.State.getDailyPayroll ? CS.State.getDailyPayroll() : (4500 + s.fieldCrew.total * 1400);
      s.todayFinance.rentExpense = rent;
      s.todayFinance.electricityExpense = elec;
      s.todayFinance.salaryExpense = salaries;
      s.money -= (rent + elec + salaries);

      var evalRes = this.evaluateShiftGrade(s);
      var skipSummary = !!(s.skipDaySummary || (CS.State.getSettings && CS.State.getSettings().skipDaySummary));
      var netWithBonus = evalRes.net;
      if (skipSummary && evalRes.bonus > 0) {
        s.money += evalRes.bonus;
        netWithBonus += evalRes.bonus;
      }

      s.dayHistory.unshift({
        day: s.day,
        completed: s.completedOrdersToday,
        failed: s.failedOrdersToday,
        income: evalRes.totalInc + (skipSummary ? evalRes.bonus : 0),
        expense: evalRes.totalExp,
        net: netWithBonus,
        balance: s.money,
        grade: evalRes.grade,
      });
      if (s.dayHistory.length > 15) s.dayHistory.pop();

      CS.State.save();
      CS.Audio.prepDone();

      // Бесшовный режим «Без итогов дня» — не прерываем игру модальным окном, сразу начинаем новый день!
      if (skipSummary) {
        var finishedDay = s.day;
        var netSign = netWithBonus >= 0 ? '+' : '';
        var netText = netSign + Math.round(netWithBonus).toLocaleString('ru-RU') + ' ₴';
        var bonusText = evalRes.bonus > 0 ? (' · Премия +' + evalRes.bonus.toLocaleString('ru-RU') + ' ₴') : '';
        CS.State.pushRadio(
          '☀️ Смена ' + finishedDay,
          'Ранг ' + evalRes.grade + ' · Итог: ' + netText + bonusText + ' · Переходим сразу в День ' + (finishedDay + 1) + '!',
          netWithBonus >= 0 ? 'ok' : 'warn'
        );
        this.nextDay();
        CS.UI && CS.UI.toast(
          '☀️ День ' + s.day + '! Итог Дня ' + finishedDay + ': Ранг ' + evalRes.grade + ' (' + netText + bonusText + ')',
          netWithBonus >= 0 ? 'success' : 'warn'
        );
        CS.UI && CS.UI.renderHud && CS.UI.renderHud();
        return;
      }

      CS.UI && CS.UI.showDaySummary();
    },

    nextDay: function () {
      var s = CS.State.data;
      s.day += 1;
      s.dayOver = false;
      s.orders = [];
      s.vans = [];
      s.isNightShift = false;
      s.nightWarnedToday = false;
      s.nightFade = 0;
      s.van.state = 'gone';
      this.startDay();
      CS.State.save();
      CS.Audio.click();
    },

    getGameWeek: getGameWeek,
    triggerBallisticStrike: triggerBallisticStrike,
  };
})(window.CinemaSim);
