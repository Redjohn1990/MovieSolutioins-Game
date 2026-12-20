// ============================================================
// СОСТОЯНИЕ ИГРЫ v4 — MOVIE SOLUTIONS RENTAL
// FILM CREW, ГЕНЕРАТОР, РАЦИЯ, CODEX RESCUE, ИЗНОС БАТАРЕЙ
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var SAVE_KEY = 'patriot_rental_sim_save_v6';
  var SETTINGS_KEY = 'patriot_rental_settings_v1';
  var SLOT_DEFS = [
    { id: 'autosave', label: 'Автосохранение' },
    { id: 'slot_1',   label: 'Слот 1' },
    { id: 'slot_2',   label: 'Слот 2' },
    { id: 'slot_3',   label: 'Слот 3' },
  ];
  var currentSlotId = 'autosave';
  var T = CS.TILE_SIZE;

  function clampPct(v, fb) {
    var n = Number(v);
    if (!isFinite(n)) return fb;
    return Math.max(0, Math.min(100, Math.round(n)));
  }

  function readPersistedSettings() {
    var defaults = {
      soundEnabled: true,
      masterVolume: 85,
      actionsVolume: 85,
      uiVolume: 80,
      alertsVolume: 85,
      footstepsEnabled: true,
      voicesEnabled: true,
      currencyMode: 'UAH',
      nightShiftEnabled: true,
      skipDaySummary: false,
      touchControls: false,
      mapZoom: 1.0,
      language: 'uk',
    };
    try {
      var raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return defaults;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaults;
      return {
        soundEnabled: parsed.soundEnabled !== false,
        masterVolume: clampPct(parsed.masterVolume, 85),
        actionsVolume: clampPct(parsed.actionsVolume, 85),
        uiVolume: clampPct(parsed.uiVolume, 80),
        alertsVolume: clampPct(parsed.alertsVolume, 85),
        footstepsEnabled: parsed.footstepsEnabled !== false,
        voicesEnabled: parsed.voicesEnabled !== false,
        currencyMode: parsed.currencyMode === 'EUR' ? 'EUR' : 'UAH',
        nightShiftEnabled: parsed.nightShiftEnabled !== false,
        skipDaySummary: !!parsed.skipDaySummary,
        touchControls: !!parsed.touchControls,
        mapZoom: (typeof parsed.mapZoom === 'number' && isFinite(parsed.mapZoom)) ? Math.max(0.65, Math.min(1.6, parsed.mapZoom)) : 1.0,
        language: parsed.language === 'en' ? 'en' : 'uk',
      };
    } catch (e) {
      return defaults;
    }
  }

  function writePersistedSettings(next) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    } catch (e) {}
  }

  function slotKey(slotId) {
    return 'patriot_rental_sim_slot_' + (slotId || 'autosave');
  }

  function nativeReadSlot(slotId) {
    try {
      if (window.AndroidNet && typeof window.AndroidNet.loadSlotFile === 'function') {
        var raw = window.AndroidNet.loadSlotFile(slotId || 'autosave');
        return raw && raw.length > 0 ? raw : null;
      }
    } catch (e) {}
    return null;
  }

  function nativeWriteSlot(slotId, payloadStr) {
    try {
      if (window.AndroidNet && typeof window.AndroidNet.saveSlotFile === 'function') {
        window.AndroidNet.saveSlotFile(slotId || 'autosave', payloadStr);
      }
    } catch (e) {}
  }

  function nativeDeleteSlot(slotId) {
    try {
      if (window.AndroidNet && typeof window.AndroidNet.deleteSlotFile === 'function') {
        window.AndroidNet.deleteSlotFile(slotId || 'autosave');
      }
    } catch (e) {}
  }

  function formatSavedAt(ts) {
    try {
      var d = new Date(ts);
      var dd = String(d.getDate()).padStart(2, '0');
      var mm = String(d.getMonth() + 1).padStart(2, '0');
      var hh = String(d.getHours()).padStart(2, '0');
      var mi = String(d.getMinutes()).padStart(2, '0');
      return dd + '.' + mm + ' ' + hh + ':' + mi;
    } catch (e) {
      return '';
    }
  }

  var nextUid = 1;
  function genId(prefix) {
    return (prefix || 'id') + '_' + (nextUid++) + '_' + Math.floor(Math.random() * 999);
  }

  function createEquipmentItem(catalogId, opts) {
    opts = opts || {};
    var def = CS.CATALOG_MAP[catalogId];
    if (!def) return null;
    return {
      id: opts.id || genId('eq'),
      catalogId: catalogId,
      name: def.name,
      shortName: def.shortName,
      category: def.category,
      buyPrice: def.buyPrice,
      rentPrice: def.rentPrice,
      condition: opts.condition != null ? opts.condition : 100,
      maxCharge: def.hasBattery ? (opts.maxCharge != null ? opts.maxCharge : 100) : null,
      charge: def.hasBattery ? (opts.charge != null ? opts.charge : 100) : null,
      status: opts.status || CS.STATUS.SHELF,
      prepped: !!opts.prepped,
      defects: opts.defects ? opts.defects.slice() : [],
      hiddenDefects: opts.hiddenDefects ? opts.hiddenDefects.slice() : [],
      missingAccName: opts.missingAccName || null,
      codexUnbacked: !!opts.codexUnbacked,
      tapeColor: opts.tapeColor || null,
      testOrderId: opts.testOrderId || null,
      inspectedReturn: opts.inspectedReturn !== undefined ? opts.inspectedReturn : true,
      wetTimer: opts.wetTimer || 0,
      unloadTimer: opts.unloadTimer || 0,
      stationId: opts.stationId || null,
      lastOrderId: opts.lastOrderId || null,
      claimedByNpc: null,
    };
  }

  function createSingleCrewActor(c) {
    return {
      id: c.id,
      name: c.name,
      roleTitle: c.roleTitle,
      role: c.role,
      icon: c.icon,
      perkShort: c.perkShort || '',
      bodyType: c.bodyType,
      shirt: c.shirt,
      vest: c.vest || null,
      pants: c.pants,
      hair: c.hair,
      hairStyle: c.hairStyle || 'normal',
      beard: !!c.beard,
      skin: c.skin,
      hat: c.hat,
      glasses: !!c.glasses,
      bald: !!c.bald,
      hasScooter: !!c.hasScooter,
      gait: c.gait || 'normal',
      accessory: c.accessory || null,
      habitText: c.habitText || '',
      idleLines: c.idleLines || [],
      speed: c.speed,
      x: c.spawnTx * T + 8,
      y: c.spawnTy * T + 8,
      facing: 'down',
      walkFrame: 0,
      carryingId: null,
      attachedCartId: null,
      aiState: c.id === 'krasnozhon' ? 'ROAM' : 'IDLE',
      targetItemId: null,
      targetStationId: null,
      workTimer: 0,
      workDuration: 0,
      yellTimer: c.id === 'krasnozhon' ? 4.5 : 0,
      stealCooldown: c.id === 'krasnozhon' ? 11.0 : 0,
      fleeTimer: 0,
      smokeBuffTimer: 0,
      toiletBuffTimer: 0,
      toiletCooldown: (c.id === 'vitya' || c.id === 'krasnozhon') ? (95 + Math.random() * 55) : (150 + Math.random() * 90),
      toiletType: null,
      isSittingToilet: false,
      socialTimer: 0,
      socialPartnerId: null,
      socialCooldown: 24 + Math.random() * 25,
      idleHabitTimer: 16 + Math.random() * 18,
      isSmoking: false,
      offDuty: false,
      homeLeft: false,
      cartId: null,
      earnedCompany: 0,
      earnedPersonal: 0,
      salaryRaiseLevel: 0,
      upgradeLevel: 1,
      ridingGadgetScooter: false,
      powerGripTimer: 0,
      leshaBoostTimer: 0,
      herniaLimpTimer: 0,
      herniaCooldown: c.id === 'krasnozhon' ? 42 : 0,
      coffeeSmokeCooldown: c.id === 'krasnozhon' ? 75 : (130 + Math.random() * 60),
      path: [],
      statusText: c.id === 'vitya' ? 'Под вашим управлением' : 'На посту',
      speech: c.id === 'krasnozhon' ? 'Нужна техника на продажу! Всё пропало!' : null,
      speechTimer: c.id === 'krasnozhon' ? 4.0 : 0,
    };
  }

  function createCrewActors(onlyIds) {
    var list = CS.CREW_ROSTER;
    if (Array.isArray(onlyIds)) {
      list = list.filter(function (c) { return onlyIds.indexOf(c.id) !== -1; });
    }
    return list.map(createSingleCrewActor);
  }

  function createChabannyi() {
    return {
      id: 'chabannyi', name: 'Чабанный', roleTitle: 'Главный (Склады + PRO Service)',
      bodyType: 'normal', shirt: '#f8fafc', vest: '#1e293b', pants: '#0f172a',
      hair: '#475569', skin: '#f2c19c', hat: null, glasses: false,
      present: false, x: 33 * T + 8, y: 21 * T + 8, facing: 'up', walkFrame: 0,
      aiState: 'AWAY', visitTimer: 52, scoldTimer: 0, path: [],
      lastInspectionIssues: [],
      speech: null, speechTimer: 0,
    };
  }

  // Главный над всеми — Кузьменко (Владелец / Гендиректор MOVIE SOLUTIONS RENTAL)
  function createKuzmenkoBoss() {
    return {
      id: 'kuzmenko_boss', name: 'Кузьменко', roleTitle: 'Главный над всеми',
      bodyType: 'normal', shirt: '#f8fafc', vest: '#0f172a', pants: '#090d16',
      hair: '#334155', skin: '#f3c29e', hat: null, glasses: false,
      present: false, x: 33 * T + 8, y: 21 * T + 8, facing: 'up', walkFrame: 0,
      aiState: 'AWAY', visitTimer: 55, pauseTimer: 0, path: [],
      talkCountToday: 0, raiseAskedToday: false,
      speech: null, speechTimer: 0,
    };
  }

  // Мастера PRO Service: забирают сломанную технику на ремонт и возвращают обратно на склад!
  function createProServiceCrew() {
    return [
      {
        id: 'andrey_pro', name: 'Андрей PRO', roleTitle: 'PRO Service (Электроника)',
        specialty: 'ELECTRONICS', homeStationId: 'service_electronics',
        bodyType: 'normal', shirt: '#1e3a8a', vest: '#f97316', pants: '#1e293b',
        hair: '#3b2417', skin: '#f4c5a0', hat: null, glasses: true,
        speed: 64, x: 51 * T + 8, y: 5 * T + 8, facing: 'down', walkFrame: 0,
        carryingId: null, aiState: 'IDLE', targetItemId: null, targetStationId: null,
        workTimer: 0, workDuration: 0, earnedCompany: 0, earnedPersonal: 0, path: [],
        statusText: 'В цеху PRO Service (Электроника)',
        speech: null, speechTimer: 0,
      },
      {
        id: 'misha_pro', name: 'Миша PRO', roleTitle: 'PRO Service (Механика)',
        specialty: 'MECHANICS', homeStationId: 'service_mechanics',
        bodyType: 'normal', shirt: '#0f172a', vest: '#ea580c', pants: '#1c1917',
        hair: '#4a3525', skin: '#f2c19c', hat: '#1e3a8a', glasses: false,
        speed: 64, x: 55 * T + 8, y: 5 * T + 8, facing: 'down', walkFrame: 0,
        carryingId: null, aiState: 'IDLE', targetItemId: null, targetStationId: null,
        workTimer: 0, workDuration: 0, path: [],
        statusText: 'В цеху PRO Service (Механика)',
        speech: null, speechTimer: 0,
      },
    ];
  }

  function createSuppliers() {
    return {
      present: false,
      state: 'AWAY',
      pendingCatalogIds: [],
      isWeeklyGift: false,
      andrey: {
        id: 'andrey_petrovich', name: 'Андрей Петрович', roleTitle: 'Поставщик',
        bodyType: 'normal', shirt: '#e2e8f0', vest: '#3f6212', pants: '#1e293b',
        hair: '#94a3b8', skin: '#f2c19c', glasses: true,
        x: 32 * T + 8, y: 21 * T + 8, facing: 'up', walkFrame: 0, path: [],
        speech: null, speechTimer: 0,
      },
      mykola: {
        id: 'mykola', name: 'Микола', roleTitle: 'Поставщик',
        bodyType: 'plump', shirt: '#0284c7', vest: '#1e293b', pants: '#111827',
        hair: '#3b2417', skin: '#f0bd97', hat: '#0369a1',
        x: 34 * T + 8, y: 21 * T + 8, facing: 'up', walkFrame: 0, path: [],
        carryingNewBox: true, speech: null, speechTimer: 0,
      },
    };
  }

  // Миша (Перевозчик) — забирает технику со стеллажа продаж у Красножона для Кузьменко (деньги капают на счёт!)
  function createSalesBuyer() {
    return {
      id: 'sales_buyer', name: 'Миша (Перевозчик)', roleTitle: 'Перевозчик для Кузьменко',
      bodyType: 'normal', shirt: '#1f2937', vest: '#374151', pants: '#0f172a',
      hair: '#2b1d14', skin: '#f4c4a0', hat: '#111827',
      present: false, x: 35 * T + 8, y: 20 * T + 8, facing: 'up', walkFrame: 0,
      aiState: 'AWAY', // AWAY, ARRIVING, BROWSING, LEAVING
      visitTimer: 8,
      browseTimer: 0,
      chosenItemId: null,
      carryingSpriteId: null,
      path: [],
      speech: null, speechTimer: 0,
    };
  }

  function createRampMechanic() {
    return {
      id: 'ramp_mechanic', name: 'Механик', roleTitle: 'Разгрузка',
      bodyType: 'normal', shirt: '#475569', vest: '#f59e0b', pants: '#1e293b',
      hair: '#2b1d14', skin: '#efc09b', hat: '#334155',
      x: 52 * T + 8, y: 17 * T + 8, facing: 'left', walkFrame: 0,
      workTimer: 0, speech: null, speechTimer: 0,
    };
  }

  // Постоянные 1AC в 3 отдельных Тестовых комнатах — всё время ковыряют камеры и оптику!
  function createTestRoom1ACs() {
    return [
      {
        id: 'ac_room_1', name: '1AC Олексій', roleTitle: '1AC (Тест-рум 1)', roomId: 'test_room_1',
        bodyType: 'normal', shirt: '#0284c7', vest: '#1e293b', pants: '#0f172a',
        hair: '#3b2417', skin: '#f4c4a0', hat: '#0c4a6e', glasses: false,
        homeTx: 4, homeTy: 21, x: 4 * T + 8, y: 21 * T + 8, facing: 'up', walkFrame: 0,
        moveTimer: 2.5, talkTimer: 4.0, targetX: 4 * T + 8, targetY: 21 * T + 8,
        lines: [
          'Кручу бекфокус на ALEXA Mini...',
          'Де мій шестигранник 3/16 і гаффер?',
          'Міряю по зірці Сіменса — різкість бритва!',
          'Калібрую мотори Hi-5 під Cooke!',
        ],
        talkCount: 0, bonusGivenToday: false, talkCooldown: 0,
        speech: null, speechTimer: 0,
      },
      {
        id: 'ac_room_2', name: '1AC Дмитро', roleTitle: '1AC (Тест-рум 2)', roomId: 'test_room_2',
        bodyType: 'normal', shirt: '#7c3aed', vest: '#1e293b', pants: '#18181b',
        hair: '#1c1917', skin: '#f2c19c', hat: null, glasses: true,
        homeTx: 12, homeTy: 21, x: 12 * T + 8, y: 21 * T + 8, facing: 'up', walkFrame: 0,
        moveTimer: 3.0, talkTimer: 6.5, targetX: 12 * T + 8, targetY: 21 * T + 8,
        lines: [
          'Кидаю LUT на режисерський SmallHD...',
          'Перевіряю SDI-вихід і Teradek Bolt!',
          'Ставлю мэтбокс LMB 4×5 і ND 0.9...',
          'Клею тейп на кейси під ранковий виїзд!',
        ],
        talkCount: 0, bonusGivenToday: false, talkCooldown: 0,
        speech: null, speechTimer: 0,
      },
      {
        id: 'ac_room_3', name: '1AC Богдан', roleTitle: '1AC (Тест-рум 3)', roomId: 'test_room_3',
        bodyType: 'normal', shirt: '#059669', vest: '#334155', pants: '#0f172a',
        hair: '#5c3c24', skin: '#f5c6a3', hat: '#14532d', glasses: false,
        homeTx: 20, homeTy: 21, x: 20 * T + 8, y: 21 * T + 8, facing: 'up', walkFrame: 0,
        moveTimer: 2.2, talkTimer: 5.5, targetX: 20 * T + 8, targetY: 21 * T + 8,
        lines: [
          'Балансую Ronin 2 під Komodo-X...',
          'Перевіряю карти Codex і час коду!',
          'Дивлюсь люфт байонета PL...',
          'Оператору все готово, тестуємо оптику!',
        ],
        talkCount: 0, bonusGivenToday: false, talkCooldown: 0,
        speech: null, speechTimer: 0,
      },
    ];
  }

  function createCelebrities() {
    return CS.CELEBRITIES.map(function (c) {
      return {
        id: c.id, name: c.name, roleTitle: c.role,
        bodyType: 'normal', shirt: c.shirt, vest: c.vest || null, pants: c.pants,
        hair: c.hair, hat: c.hat || null, skin: '#f4c4a0', prop: c.prop,
        lines: c.lines,
        x: c.tx * T + 8, y: c.ty * T + 8,
        homeTx: c.tx, homeTy: c.ty,
        facing: 'down', walkFrame: 0,
        moveTimer: 2 + Math.random() * 5,
        talkTimer: 3 + Math.random() * 8,
        targetX: c.tx * T + 8, targetY: c.ty * T + 8,
        talkCount: 0, bonusGivenToday: false, talkCooldown: 0,
        speech: null, speechTimer: 0,
      };
    });
  }

  // Автономный робот-курьер «MS-X1» (быстрая логистика 24/7 без ломания механики ремонта!)
  function createPatriotRobot() {
    return {
      id: 'patriot_bot',
      name: 'MS-X1',
      roleTitle: 'Робот-курьер',
      active: false,
      x: 40 * T + 8,
      y: 3 * T + 8,
      facing: 'down',
      walkFrame: 0,
      speed: 175,
      carryingId: null,
      targetItemId: null,
      targetStationId: null,
      aiState: 'IDLE', // IDLE | GO_PICKUP | GO_DELIVER | GO_WORK | WORKING
      workTimer: 0,
      workDuration: 0,
      path: [],
      earnedCompany: 0,
      earnedPersonal: 0,
      statusText: 'Ожидает активации (Магазин)',
      speech: null,
      speechTimer: 0,
    };
  }

  function createWarehouseDog() {
    return {
      name: 'Патрон',
      present: false,
      visitedToday: false,
      pettedToday: false,
      visitTimeMin: CS.DAY_START_MIN + 16, // В День 1 забежит пораньше, ~09:16!
      x: 33 * T + 8,
      y: 21 * T + 8,
      facing: 'up',
      walkFrame: 0,
      happyTimer: 0,
      pauseTimer: 0,
      pawTimer: 0,
      barkTimer: 3,
      waypointIdx: 0,
      aiState: 'AWAY', // AWAY | ROAMING | LEAVING
      path: [],
      speech: null,
      speechTimer: 0,
    };
  }

  function createPrinters3d() {
    return [
      { id: 'printer_3d_1', name: 'Кронштейн Teradek', color: '#facc15', progress: 0.18, speed: 0.055, readyCount: 1, totalPrinted: 0 },
      { id: 'printer_3d_2', name: 'Крышка PL',         color: '#f97316', progress: 0.56, speed: 0.048, readyCount: 0, totalPrinted: 0 },
      { id: 'printer_3d_3', name: 'Клипсы SDI',        color: '#38bdf8', progress: 0.82, speed: 0.062, readyCount: 1, totalPrinted: 0 },
    ];
  }

  // Приходящий мастер оптики Козлов — помогает Александру периодически, но не всё время
  function createKozlov() {
    return {
      id: 'kozlov',
      name: 'Козлов',
      roleTitle: 'Помощник оптика',
      bodyType: 'normal',
      shirt: '#4f46e5',
      vest: '#e2e8f0',
      pants: '#1e293b',
      hair: '#3b2417',
      skin: '#f2c19c',
      glasses: true,
      accessory: 'loupe',
      gait: 'focused',
      present: false,
      x: 33 * T + 8,
      y: 21 * T + 8,
      facing: 'up',
      walkFrame: 0,
      aiState: 'AWAY', // AWAY | ENTER | IDLE | GO_PICKUP | GO_PUT | WORKING | GO_DROP | LEAVE
      visitTimer: 22,  // Первый раз зайдёт довольно скоро, потом с паузами ~75–120с
      stayTimer: 0,
      workTimer: 0,
      carryingId: null,
      targetItemId: null,
      targetStationId: null,
      path: [],
      speech: null,
      speechTimer: 0,
    };
  }

  // Продавщица кейтеринга возле Павильона (Оля) — продаёт еду и делится чаевыми/новостями за общение!
  function createCateringVendor() {
    return {
      id: 'catering_olya',
      name: 'Оля (Кейтеринг)',
      roleTitle: 'Продавщица кейтеринга',
      shirt: '#10b981',
      vest: '#fef3c7',
      pants: '#1e293b',
      hair: '#78350f',
      skin: '#f5cba7',
      hat: '#ffffff',
      x: 24.5 * T,
      y: 33.35 * T,
      facing: 'up',
      walkFrame: 0,
      chatCooldown: 0,
      chatsToday: 0,
      speech: null,
      speechTimer: 0,
      idleChatTimer: 16,
    };
  }

  // Штатный электрик MOVIE SOLUTIONS (Толик) — при отключении света бегает по щиткам, включает тумблеры и кричит про кондиционеры!
  function createElectrician() {
    return {
      id: 'electrician_tolik',
      name: 'Толик (Электрик)',
      roleTitle: 'Электрик базы',
      shirt: '#f59e0b',
      vest: '#1e3a8a',
      pants: '#0f172a',
      hair: '#475569',
      skin: '#f0be96',
      hat: '#facc15',
      x: 61 * T + 8,
      y: 20 * T + 8,
      facing: 'down',
      walkFrame: 0,
      mode: 'IDLE', // IDLE | BLACKOUT_RUN | POWER_RESTORE | RETURN_POST
      queue: [],
      workTimer: 0,
      yellTimer: 0,
      path: [],
      speech: null,
      speechTimer: 0,
      breakerStates: {
        breaker_main: 'GRID',
        breaker_optics: 'GRID',
        breaker_pavilion: 'GRID',
      },
    };
  }

  function createInitialState(startMode) {
    nextUid = 1;
    var mode = (startMode === 'scratch') ? 'scratch' : 'full';
    var isScratch = (mode === 'scratch');
    var depts = {};
    (CS.SCRATCH_DEPARTMENTS || []).forEach(function (d) {
      depts[d.id] = !isScratch;
    });
    var state = {
      startMode: mode,
      departments: depts,
      day: 1,
      timeMin: CS.DAY_START_MIN,
      money: isScratch ? (CS.SCRATCH_START_MONEY || 280000) : 32000,
      reputation: isScratch ? 2.6 : 3.2,
      paused: false,
      dayOver: false,
      speedMultiplier: 1,
      mapZoom: 1.0,
      activeCrewAuto: false,
      uiCollapsed: { orders: false, topRight: false, bottom: false },
      departing1ACs: [],
      returnArrival: null,

      tutorialStep: 0,
      tutorialDone: isScratch ? true : false,

      crew: isScratch ? createCrewActors(['vitya']) : createCrewActors(),
      hiredStaff: [], // Нанятые дополнительно (кладовщики, проверяющие, сборщики, оптики — до 100 чел. всего!)
      activeCrewId: 'vitya',
      returnsProcessedToday: 0,

      chabannyi: createChabannyi(),
      kuzmenkoBoss: createKuzmenkoBoss(),
      proServiceCrew: createProServiceCrew(),
      kozlov: createKozlov(),
      patriotRobot: createPatriotRobot(),
      pavilionPassiveTimer: 0,
      salesBuyer: createSalesBuyer(),
      krasnozhonBadSales: [], // Жалобы операторов на плохо подготовленную технику Красножона -> штраф от Кузьменко!
      suppliers: createSuppliers(),
      rampMechanic: createRampMechanic(),
      celebrities: createCelebrities(),
      testRoom1ACs: createTestRoom1ACs(),
      cateringVendor: createCateringVendor(),
      electrician: createElectrician(),
      blackoutTimer: 0,
      kolobokFpvCount: 0,
      kolobokPavilionJobs: 0,

      // Выездные механики MOVIE SOLUTIONS Film Crew (достаточно для 5-20 выездов в день!)
      fieldCrew: { total: isScratch ? 2 : 6, busy: 0 },

      // Камеры видеонаблюдения (CCTV) Вити + бафф крика Вити «Швидше збирайте!»
      cctvDisputes: [],
      vityaHurryTimer: 0,
      vityaHurryCooldown: 0,
      vityaAutoBehaviorTimer: 10,

      // Дневной план выездов (от 5 до 20 заказов в день!) и закреплённый заказ
      // Настройки отображения валюты ('UAH' по умолчанию, можно переключить в меню на 'EUR')
      currencyMode: 'UAH',
      dayTargetOrders: 7,
      daySpawnedOrders: 0,
      pinnedOrderId: null,

      // Киногенератор MOVIE SOLUTIONS во дворе (резерв при BLACKOUT!)
      generator: { running: false, fuel: 100 },

      // Живая рация / Telegram-чат склада
      radioLog: isScratch ? [
        { time: '09:00', sender: 'Витя', text: '🏗️ Старт с пустого склада! Капитал 280 000 ₴. Откройте Ноутбук [Tab] → Магазин: купите стеллаж, Преп-зону и первую технику!', level: 'ok' },
      ] : [
        { time: '09:00', sender: 'Витя', text: 'Доброго ранку! MOVIE SOLUTIONS RENTAL на зв’язку. Перевіряємо заявки!', level: 'info' },
        { time: '09:00', sender: 'Антон', text: 'Starwagen вже під шлагбаумом, чекаємо на відвантаження!', level: 'ok' },
      ],
      radioCollapsed: false,

      // SMS-заказ от Кузьменко на телефон Красножона
      kuzmenkoOrder: null,
      kuzmenkoCooldown: 24,

      // Сбалансированная воздушная тревога + ПВО (~1 раз в 1-2 дня!)
      shahed: {
        timer: 210 + Math.random() * 120,
        active: false,
        phase: 'NONE', // NONE, SIREN, INCOMING, EXPLODING
        phaseTimer: 0,
        choiceMade: null, // null | 'SHELTER' | 'BRAVE'
        x: 36 * T,
        y: 5 * T,
        shakePower: 0,
      },
      // Удар баллистики — сотрясает склад сильнее Шахеда, до 1 разбитой единицы техники в неделю!
      ballistic: {
        timer: 330 + Math.random() * 180,
        active: false,
        phase: 'NONE', // NONE, WARNING, IMPACT, AFTERSHOCK
        phaseTimer: 0,
        x: 36 * T,
        y: 22 * T,
        shakePower: 0,
        flashAlpha: 0,
        fallingItem: null,
      },
      lastBallisticSmashWeek: -1,
      shelterTimer: 0,
      braveBonusActive: false,

      equipment: [],

      carts: isScratch ? [
        { id: 'cart_1', x: 30 * T + 8, y: 17 * T + 8, items: [], capacity: 15, facing: 'down', claimedByNpc: null, isElectric: false },
      ] : [
        { id: 'cart_1', x: 30 * T + 8, y: 17 * T + 8, items: [], capacity: 15, facing: 'down', claimedByNpc: null, isElectric: false },
        { id: 'cart_2', x: 34 * T + 8, y: 17 * T + 8, items: [], capacity: 15, facing: 'down', claimedByNpc: null, isElectric: false },
      ],

      orders: [],
      completedOrdersToday: 0,
      failedOrdersToday: 0,
      pendingReturns: [],
      upgrades: {},
      crewUpgrades: {},    // { [crewId]: 1..5 }
      crewSpecs: {},       // { [crewId]: specId }
      staffTraining: {},   // { [trainingId]: 0..3 }
      gadgetCooldowns: {}, // { [stationId]: remainingSec }
      salesBoostTimer: 0,  // Бонус к цене продаж от Фото-Бокса Красножона
      unlockedWarehouses: { wh4: false, wh5: false, wh6: false },
      rackCustom: {},   // { [stationId]: { tx, ty, tw, capacity, level, category } }
      customRacks: [],  // Докупленные игроком новые стеллажи
      activeEvent: null,
      lastEventDay: 0,
      printerTimer: 0,
      isNightShift: false,
      nightShiftEnabled: true,
      skipDaySummary: false,
      nightWarnedToday: false,
      nightFade: 0,
      career: null,

      van: { present: false, x: 58 * T, targetX: 33 * T, state: 'gone' },
      vans: [], // Полноценный автопарк Starwagen (парковка за складом + подъезд к рампе!)
      fleetUpgrades: { turbo: false, hydrolift: false, extraBays: false },
      dog: createWarehouseDog(),
      printers3d: createPrinters3d(),
      ceo: null,

      todayFinance: {
        rentalIncome: 0,
        salesIncome: 0,
        unloadIncome: 0,
        compensationIncome: 0,
        printerIncome: 0,
        penalties: 0,
        partsExpense: 0,
        purchasesExpense: 0,
        rentExpense: 0,
        electricityExpense: 0,
        salaryExpense: 0,
      },

      dayHistory: [],
    };

    if (isScratch) {
      return state;
    }

    // Расширенный стартовый парк MOVIE SOLUTIONS RENTAL (220+ единиц, все 9 разновидностей камер на 4 стеллажах!)
    var starterIds = [
      // Склад 1 + Топ-сектор + Склад 4 — Камеры (32 шт.: все 9 моделей!)
      'sony_fx3', 'sony_fx3', 'sony_fx3',
      'sony_fx5', 'sony_fx5', 'sony_fx5',
      'sony_fx6', 'sony_fx6', 'sony_fx6',
      'sony_fx9', 'sony_fx9',
      'sony_burano', 'sony_burano', 'sony_venice_2',
      'arri_alexa_mini', 'arri_alexa_mini', 'arri_alexa_mini',
      'arri_alexa_35', 'arri_alexa_35', 'arri_alexa_35',
      'arri_mini_lf', 'arri_mini_lf',
      'red_komodo_x', 'red_komodo_x', 'red_komodo_x', 'red_vraptor',
      'blackmagic_pocket6k', 'blackmagic_pocket6k', 'blackmagic_pocket6k',
      'blackmagic_ursa12k', 'blackmagic_ursa12k', 'blackmagic_ursa12k',
      'canon_c500_ii',
      // Склад 1 + Топ-сектор — Оптика (42 комплекта оптики на складе!)
      'sony_gm_zoom', 'sony_gm_zoom', 'sony_gm_zoom', 'sony_gm_zoom',
      'zeiss_cp2', 'zeiss_cp2', 'zeiss_cp2', 'zeiss_cp2', 'zeiss_cp2',
      'zeiss_super_speed', 'zeiss_super_speed', 'zeiss_super_speed', 'zeiss_super_speed',
      'zeiss_supreme_prime', 'zeiss_supreme_prime', 'zeiss_supreme_prime',
      'zeiss_compact_zoom', 'zeiss_compact_zoom', 'zeiss_compact_zoom',
      'cooke_s4i', 'cooke_s4i', 'cooke_s4i', 'cooke_s4i',
      'cooke_panchro_classic', 'cooke_panchro_classic', 'cooke_panchro_classic',
      'cooke_anamorphic', 'cooke_anamorphic',
      'arri_signature_prime', 'arri_signature_prime', 'arri_signature_prime',
      'canon_k35_vintage', 'canon_k35_vintage',
      'panavision_ultra_speed', 'panavision_ultra_speed',
      'atlas_orion_ana', 'atlas_orion_ana', 'atlas_orion_ana',
      'angenieux_ez', 'angenieux_ez', 'angenieux_optimo', 'leica_summilux_r',
      // Склад 1 — Радиофокусы (14 шт.)
      'tilta_nucleus', 'tilta_nucleus', 'tilta_nucleus', 'tilta_nucleus',
      'arri_wcu4', 'arri_wcu4', 'arri_wcu4',
      'cmotion_cpro', 'cmotion_cpro', 'preston_fiz3', 'preston_fiz3',
      'arri_hi5', 'arri_hi5', 'arri_hi5',
      // Склад 1 — Стабилизаторы / Remote Heads (14 шт.)
      'dji_ronin_2', 'dji_ronin_2', 'dji_ronin_2', 'dji_ronin_2', 'dji_ronin_2', 'dji_ronin_2',
      'movi_pro', 'movi_pro', 'movi_pro', 'movi_pro', 'movi_pro',
      'arri_srh3', 'arri_srh3', 'arri_srh3',
      // Склад 1 — Носители (14 шт.)
      'cfexpress_kit', 'cfexpress_kit', 'cfexpress_kit', 'cfexpress_kit', 'cfexpress_kit',
      'codex_2tb', 'codex_2tb', 'codex_2tb', 'codex_2tb',
      'red_mag_2tb', 'red_mag_2tb', 'red_mag_2tb',
      'sony_axsm_2tb', 'sony_axsm_2tb',
      // Склад 2 — Teradek и Мониторы (16 шт.)
      'smallhd_teradek', 'smallhd_teradek', 'smallhd_teradek', 'smallhd_teradek',
      'smallhd_cine18', 'smallhd_cine18', 'smallhd_cine18',
      'teradek_bolt_4k', 'teradek_bolt_4k', 'teradek_bolt_4k',
      'teradek_bolt_6', 'teradek_bolt_6', 'teradek_bolt_6',
      'sony_bvm_oled', 'sony_bvm_oled', 'sony_bvm_oled',
      // Склад 2 — Хендхелды (12 шт.)
      'handheld_kit', 'handheld_kit', 'handheld_kit', 'handheld_kit', 'handheld_kit', 'handheld_kit',
      'shoulder_arri_pca', 'shoulder_arri_pca', 'shoulder_arri_pca', 'shoulder_arri_pca', 'shoulder_arri_pca', 'shoulder_arri_pca',
      // Склад 2 — Изириги (12 шт.)
      'easyrig_vario', 'easyrig_vario', 'easyrig_vario', 'easyrig_vario', 'easyrig_vario', 'easyrig_vario',
      'ready_rig_gs', 'ready_rig_gs', 'ready_rig_gs', 'ready_rig_gs', 'ready_rig_gs', 'ready_rig_gs',
      // Склад 2 — Мэтбоксы и фильтры (14 шт.)
      'lmb_4x5', 'lmb_4x5', 'lmb_4x5', 'lmb_4x5',
      'arri_mb14_studio', 'arri_mb14_studio', 'arri_mb14_studio',
      'filter_nd_bpm', 'filter_nd_bpm', 'filter_nd_bpm', 'filter_nd_bpm',
      'filter_diopters_set', 'filter_diopters_set', 'filter_diopters_set',
      // Склад 2/3 — Аккумуляторы V/B-Mount и Block 48V (14 шт.)
      'vmount_kit', 'vmount_kit', 'vmount_kit', 'vmount_kit', 'vmount_kit', 'vmount_kit',
      'bmount_kit', 'bmount_kit', 'bmount_kit', 'bmount_kit',
      'block_battery_48v', 'block_battery_48v', 'block_battery_48v', 'block_battery_48v',
      // Склад 3 (Макс) — Головы и штативы для обычных механиков и Фориса (16 шт.)
      'sachtler_tripod', 'sachtler_tripod', 'sachtler_tripod', 'sachtler_tripod',
      'sachtler_video25', 'sachtler_video25', 'sachtler_video25',
      'oconnor_1040', 'oconnor_1040', 'oconnor_1040',
      'oconnor_2575d', 'oconnor_2575d', 'oconnor_2575d',
      'cartoni_master', 'cartoni_master', 'ronford_baker_legs', 'ronford_baker_legs',
      // Склад 3 (Макс) — Долли, рельсы и краны для дольщика Фориса (16 шт.)
      'dolly_peewee', 'dolly_peewee', 'dolly_peewee',
      'dolly_magnum', 'dolly_magnum', 'dolly_magnum',
      'dolly_rails', 'dolly_rails', 'dolly_rails',
      'dolly_curved_rails', 'dolly_curved_rails', 'dolly_curved_rails',
      'dolly_panther', 'dolly_fisher10', 'jib_arm_12ft', 'jib_arm_12ft',
    ];
    starterIds.forEach(function (cid) {
      var item = createEquipmentItem(cid);
      if (item) state.equipment.push(item);
    });

    // Стартовая витрина б/у техники на продажу на стеллаже возле Красножона (4 поз.)!
    var starterSales = [
      { cid: 'sony_fx6', prepped: true, defects: [] },
      { cid: 'zeiss_cp2', prepped: false, defects: ['dirty_lens'] },
      { cid: 'smallhd_teradek', prepped: false, defects: ['dusty'] },
      { cid: 'sachtler_tripod', prepped: true, defects: [] },
    ];
    starterSales.forEach(function (ss) {
      var sItem = createEquipmentItem(ss.cid, {
        status: CS.STATUS.FOR_SALE,
        stationId: 'sales_rack',
        prepped: ss.prepped,
        defects: ss.defects,
        condition: ss.prepped ? 95 : 74,
      });
      if (sItem) state.equipment.push(sItem);
    });

    return state;
  }

  CS.State = {
    data: null,
    genId: genId,
    createEquipmentItem: createEquipmentItem,

    init: function () {
      if (!this.load()) {
        this.data = createInitialState();
        this.assignItemsToRacks();
      }
      return this.data;
    },

    resetNewGame: function (startMode) {
      try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
      this.data = createInitialState(startMode);
      if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
      this.assignItemsToRacks();
      if (CS.CEO && CS.CEO.ensureState) CS.CEO.ensureState();
      if (CS.Orders && CS.Orders.resetSpawnClock) CS.Orders.resetSpawnClock();
      this.save();
      return this.data;
    },

    isScratchMode: function () {
      return !!(this.data && this.data.startMode === 'scratch');
    },

    hasDepartment: function (deptId) {
      if (!this.data || this.data.startMode !== 'scratch') return true;
      return !!(this.data.departments && this.data.departments[deptId]);
    },

    getOpenedDepartmentsCount: function () {
      var list = CS.SCRATCH_DEPARTMENTS || [];
      var cnt = 0;
      for (var i = 0; i < list.length; i++) {
        if (this.hasDepartment(list[i].id)) cnt++;
      }
      return cnt;
    },

    buyDepartment: function (deptId) {
      var s = this.data;
      if (!s) return { ok: false, msg: 'Нет данных' };
      var def = (CS.SCRATCH_DEPARTMENTS || []).find(function (d) { return d.id === deptId; });
      if (!def) return { ok: false, msg: 'Отдел не найден' };
      if (this.hasDepartment(deptId)) return { ok: false, msg: 'Отдел «' + def.shortName + '» уже открыт!' };
      if (s.money < def.price) return { ok: false, msg: 'Недостаточно средств! Нужно ' + def.price.toLocaleString('ru-RU') + ' ₴.' };

      this.addMoney(-def.price, 'purchasesExpense');
      if (!s.departments) s.departments = {};
      s.departments[deptId] = true;
      s.reputation = Math.min(5.0, +(s.reputation + 0.12).toFixed(2));

      if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
      this.nudgeActorsOutOfSolids();
      this.save();
      CS.Audio.cashRegister();
      if (def.labelPos && CS.FX && CS.FX.trigger) {
        CS.FX.trigger('DELIVERY_UNPACK', def.labelPos.tx * T, def.labelPos.ty * T, { label: def.icon + ' ' + def.shortName.toUpperCase() + '!' });
      }
      this.pushRadio('🏗️ Развитие', 'Открыт отдел «' + def.name + '»! Все станции готовы к работе.', 'ok');
      return { ok: true, msg: def.icon + ' Отдел «' + def.name + '» куплен и открыт!' };
    },

    isMainCrewHired: function (crewId) {
      if (!this.data || !Array.isArray(this.data.crew)) return false;
      return this.data.crew.some(function (c) { return c.id === crewId; });
    },

    hireMainCrew: function (crewId) {
      var s = this.data;
      if (!s) return { ok: false, msg: 'Нет данных' };
      if (this.isMainCrewHired(crewId)) return { ok: false, msg: 'Этот специалист уже в вашей команде!' };
      var def = (CS.CREW_ROSTER || []).find(function (c) { return c.id === crewId; });
      if (!def) return { ok: false, msg: 'Специалист не найден' };
      var cost = (CS.CREW_HIRE_COSTS && CS.CREW_HIRE_COSTS[crewId]) || 16000;
      if (s.money < cost) return { ok: false, msg: 'Недостаточно средств! Нужно ' + cost.toLocaleString('ru-RU') + ' ₴.' };

      this.addMoney(-cost, 'purchasesExpense');
      var actor = createSingleCrewActor(def);
      if (CS.Map && CS.Map.isTileSolid(Math.floor(actor.x / T), Math.floor(actor.y / T))) {
        actor.x = 33 * T + 8;
        actor.y = 12 * T + 8;
      }
      s.crew.push(actor);
      this.save();
      CS.Audio.cashRegister();
      this.pushRadio('👷 Найм', def.icon + ' ' + def.name + ' (' + def.roleTitle + ') принят в штат MOVIE SOLUTIONS!', 'ok');
      return { ok: true, msg: '🤝 ' + def.name + ' принят в вашу команду!' };
    },

    // ==================== СИСТЕМА АПГРЕЙДОВ ПЕРСОНАЛА, ТРЕНИНГА И СПЕЦИАЛИЗАЦИЙ ====================
    getCrewMaxLevel: function () {
      return (CS.CREW_UPGRADE_TIERS && CS.CREW_UPGRADE_TIERS.length) ? CS.CREW_UPGRADE_TIERS.length : 5;
    },

    getStaffTrainingLevel: function (trainingId) {
      var s = this.data;
      if (!s || !trainingId) return 0;
      if (!s.staffTraining || typeof s.staffTraining !== 'object') s.staffTraining = {};
      return Math.max(0, Math.min(3, s.staffTraining[trainingId] || 0));
    },

    getStaffTrainingBonus: function (trainingId) {
      var lvl = this.getStaffTrainingLevel(trainingId);
      if (lvl <= 0) return 0;
      var def = (CS.STAFF_TRAINING_UPGRADES || []).find(function (u) { return u.id === trainingId; });
      if (!def || !Array.isArray(def.values)) return 0;
      return def.values[Math.min(def.values.length - 1, lvl - 1)] || 0;
    },

    upgradeStaffTraining: function (trainingId) {
      var s = this.data;
      if (!s) return { ok: false, msg: 'Нет данных' };
      var def = (CS.STAFF_TRAINING_UPGRADES || []).find(function (u) { return u.id === trainingId; });
      if (!def) return { ok: false, msg: 'Программа обучения не найдена' };
      var cur = this.getStaffTrainingLevel(trainingId);
      var maxLvl = (def.costs && def.costs.length) ? def.costs.length : 3;
      if (cur >= maxLvl) return { ok: false, msg: def.name + ' уже изучена на максимум!' };
      var cost = def.costs[cur] || 20000;
      if (s.money < cost) return { ok: false, msg: 'Недостаточно средств! Нужно ' + cost.toLocaleString('ru-RU') + ' ₴.' };

      this.addMoney(-cost, 'purchasesExpense');
      if (!s.staffTraining) s.staffTraining = {};
      s.staffTraining[trainingId] = cur + 1;
      this.changeReputation(0.15);
      if (CS.Audio && CS.Audio.staffUpgrade) CS.Audio.staffUpgrade();
      else if (CS.Audio && CS.Audio.cashRegister) CS.Audio.cashRegister();
      this.save();
      var pct = Math.round((def.values[cur] || 0) * 100);
      this.pushRadio('🎓 Персонал', def.icon + ' ' + def.name + ' повышена до Ур.' + (cur + 1) + '/' + maxLvl + ' (+' + pct + '%)!', 'ok');
      return { ok: true, level: cur + 1, msg: def.icon + ' ' + def.name + ' → Ур.' + (cur + 1) + ' (+' + pct + '%)!' };
    },

    getCrewSpec: function (crewId) {
      var s = this.data;
      if (!s || !crewId) return null;
      if (this.getCrewUpgradeLevel(crewId) < 2) return null;
      var list = (CS.CREW_SPECIALIZATIONS && CS.CREW_SPECIALIZATIONS[crewId]) || null;
      if (!list || list.length === 0) return null;
      if (!s.crewSpecs || typeof s.crewSpecs !== 'object') s.crewSpecs = {};
      return s.crewSpecs[crewId] || list[0].id;
    },

    setCrewSpec: function (crewId, specId) {
      var s = this.data;
      if (!s || !crewId) return { ok: false, msg: 'Нет данных' };
      if (this.getCrewUpgradeLevel(crewId) < 2) return { ok: false, msg: 'Специализация открывается с Ур. 2 (ПРОФИ)!' };
      var list = (CS.CREW_SPECIALIZATIONS && CS.CREW_SPECIALIZATIONS[crewId]) || [];
      var found = list.find(function (sp) { return sp.id === specId; });
      if (!found) return { ok: false, msg: 'Специализация не найдена' };
      if (!s.crewSpecs || typeof s.crewSpecs !== 'object') s.crewSpecs = {};
      s.crewSpecs[crewId] = found.id;
      this.save();
      if (CS.Audio && CS.Audio.click) CS.Audio.click();
      return { ok: true, specId: found.id, msg: found.label + ' активирована (' + found.desc + ')' };
    },

    getCrewUpgradeLevel: function (crewId) {
      var s = this.data;
      if (!s || !crewId) return 1;
      if (!s.crewUpgrades) s.crewUpgrades = {};
      var lvl = s.crewUpgrades[crewId];
      if (!lvl && Array.isArray(s.crew)) {
        var c = s.crew.find(function (m) { return m.id === crewId; });
        if (c && c.upgradeLevel) lvl = c.upgradeLevel;
      }
      return Math.max(1, Math.min(this.getCrewMaxLevel(), lvl || 1));
    },

    getCrewUpgradeTier: function (levelOrCrewId) {
      var lvl = typeof levelOrCrewId === 'string' ? this.getCrewUpgradeLevel(levelOrCrewId) : (levelOrCrewId || 1);
      var tiers = CS.CREW_UPGRADE_TIERS || [];
      var idx = Math.max(0, Math.min(tiers.length - 1, lvl - 1));
      return tiers[idx] || { level: 1, title: 'Базовый', name: 'Базовый', badge: '', cost: 0, speedMult: 1, workMult: 1, cooldownMult: 1, powerMult: 1, accent: '#94a3b8', visualDesc: 'Штатная форма MOVIE SOLUTIONS' };
    },

    getCrewSpeedMult: function (crewId) {
      var lvl = this.getCrewUpgradeLevel(crewId);
      var base = this.getCrewUpgradeTier(lvl).speedMult || 1.0;
      var trainMult = 1 + this.getStaffTrainingBonus('staff_boots');
      var spec = this.getCrewSpec(crewId);
      var specMult = 1.0;
      if (crewId === 'anton' && spec === 'express') specMult = 1.15;
      else if (crewId === 'kolobok' && spec === 'fpv_master') specMult = 1.20;
      else if (crewId === 'misha' && spec === 'nitro') specMult = 1.22;
      else if (crewId === 'lesha' && spec === 'night_zen') specMult = 1.18;
      else if (crewId === 'max' && spec === 'titan') specMult = 1.20;
      else if (crewId === 'dima' && spec === 'sprint') specMult = 1.20;
      else if (crewId === 'zhenya' && spec === 'volt_run') specMult = 1.20;
      else if (crewId === 'krasnozhon' && spec === 'zen_sales') specMult = 1.20;
      return base * trainMult * specMult;
    },

    getCrewWorkMult: function (crewId) {
      var lvl = this.getCrewUpgradeLevel(crewId);
      var base = this.getCrewUpgradeTier(lvl).workMult || 1.0;
      var trainMult = 1 + this.getStaffTrainingBonus('staff_tools');
      var spec = this.getCrewSpec(crewId);
      var specMult = 1.0;
      if (crewId === 'kolobok' && spec === 'turbo_prep') specMult = 1.25;
      else if (crewId === 'misha' && spec === 'quick_hand') specMult = 1.25;
      else if (crewId === 'lesha' && spec === 'dry_master') specMult = 1.30;
      else if (crewId === 'alexander' && spec === 'collimator') specMult = 1.30;
      else if (crewId === 'max' && spec === 'grip_pro') specMult = 1.25;
      else if (crewId === 'dima' && spec === 'inspector') specMult = 1.25;
      return base * trainMult * specMult;
    },

    getCrewUpgradeCost: function (crewId) {
      var cur = this.getCrewUpgradeLevel(crewId);
      if (cur >= this.getCrewMaxLevel()) return 0;
      var nextTier = this.getCrewUpgradeTier(cur + 1);
      return nextTier.cost || 0;
    },

    upgradeCrew: function (crewId) {
      var s = this.data;
      if (!s) return { ok: false, msg: 'Нет данных' };
      var actor = (s.crew || []).find(function (c) { return c.id === crewId; });
      if (!actor) return { ok: false, msg: 'Сотрудник ещё не в штате!' };
      var maxLvl = this.getCrewMaxLevel();
      var cur = this.getCrewUpgradeLevel(crewId);
      if (cur >= maxLvl) return { ok: false, msg: actor.name + ' уже прокачан до максимума (Ур. ' + maxLvl + ')!' };
      var nextLvl = cur + 1;
      var tier = this.getCrewUpgradeTier(nextLvl);
      var cost = tier.cost || 18000;
      if (s.money < cost) return { ok: false, msg: 'Недостаточно средств! Нужно ' + cost.toLocaleString('ru-RU') + ' ₴.' };

      this.addMoney(-cost, 'purchasesExpense', actor.x, actor.y - 16);
      if (!s.crewUpgrades) s.crewUpgrades = {};
      s.crewUpgrades[crewId] = nextLvl;
      actor.upgradeLevel = nextLvl;
      if (nextLvl === 2 && CS.CREW_SPECIALIZATIONS && CS.CREW_SPECIALIZATIONS[crewId]) {
        if (!s.crewSpecs) s.crewSpecs = {};
        if (!s.crewSpecs[crewId]) s.crewSpecs[crewId] = CS.CREW_SPECIALIZATIONS[crewId][0].id;
      }
      this.changeReputation(0.12);

      if (CS.Map && CS.Map.rebuildCollisions) CS.Map.rebuildCollisions();
      this.nudgeActorsOutOfSolids();

      var gadget = CS.CREW_GADGETS && CS.CREW_GADGETS[crewId];
      var gadgetNote = '';
      if (nextLvl === 2 && gadget) {
        gadgetNote = ' На складе появилось средство: ' + gadget.icon + ' ' + gadget.name + ' (контакт [E]/тап) + открыта Специализация!';
        var gSt = CS.Map && CS.Map.getStation(gadget.stationId);
        if (gSt && CS.FX && CS.FX.trigger) {
          CS.FX.trigger('DELIVERY_UNPACK', (gSt.tx + gSt.tw / 2) * T, (gSt.ty + 0.5) * T, { label: gadget.icon + ' ' + gadget.shortName.toUpperCase() + '!' });
        }
      } else if (nextLvl >= 3 && gadget) {
        gadgetNote = ' Средство ' + gadget.icon + ' ' + gadget.shortName + ' усилено (мощность ×' + tier.powerMult + ')!';
      }

      if (CS.FX && CS.FX.trigger) {
        CS.FX.trigger('DELIVERY_UNPACK', actor.x, actor.y - 8, { label: '⬆️ УР.' + nextLvl + ' ' + tier.title + '!' });
      }
      if (CS.Player && CS.Player.spawnParticles) {
        CS.Player.spawnParticles(actor.x, actor.y - 8, tier.accent || '#facc15', 14);
      }
      if (CS.NPC && CS.NPC.say) {
        CS.NPC.say(actor, nextLvl === 2
          ? ('Ого, нова форма ПРОФІ! І мій ' + (gadget ? gadget.shortName : 'гаджет') + ' вже на базі! 🔥')
          : ('Рівень ' + nextLvl + ' (' + tier.title + ')! Тепер працюю як ракета! ⚡'), 3.6);
      }
      if (CS.Audio && CS.Audio.staffUpgrade) CS.Audio.staffUpgrade();
      else CS.Audio.cashRegister();
      this.save();
      this.pushRadio('⬆️ Апгрейд', actor.name + ' повышен до Ур.' + nextLvl + ' «' + tier.title + '»!' + gadgetNote, 'ok');
      return { ok: true, level: nextLvl, msg: '⬆️ ' + actor.name + ' → Ур.' + nextLvl + ' «' + tier.title + '»!' + gadgetNote };
    },

    useCrewGadget: function (stationId, actor) {
      var s = this.data;
      if (!s || !stationId) return { ok: false, msg: 'Устройство не найдено' };
      var st = CS.Map && CS.Map.getStation(stationId);
      if (!st || st.type !== 'CREW_GADGET') return { ok: false, msg: 'Устройство не найдено' };
      var crewId = st.crewId;
      var gadget = CS.CREW_GADGETS && CS.CREW_GADGETS[crewId];
      if (!gadget) return { ok: false, msg: 'Нет описания гаджета' };

      var lvl = this.getCrewUpgradeLevel(crewId);
      if (lvl < 2) return { ok: false, msg: 'Улучшите сотрудника до Ур. 2 (ПРОФИ) во вкладке Персонал!' };
      var tier = this.getCrewUpgradeTier(lvl);

      if (!s.gadgetCooldowns) s.gadgetCooldowns = {};
      var remCd = s.gadgetCooldowns[stationId] || 0;
      if (remCd > 0.2) {
        return { ok: false, msg: gadget.icon + ' Перезарядка: ещё ' + Math.ceil(remCd) + ' сек.' };
      }

      var act = actor || this.getActiveActor();
      var stCx = (st.tx + st.tw / 2) * T;
      var stCy = (st.ty + st.th / 2) * T;
      var commsReduction = 1 - this.getStaffTrainingBonus('staff_comms');
      var cd = Math.max(2, Math.round(gadget.cooldown * (tier.cooldownMult || 1) * commsReduction));
      var power = tier.powerMult || 1.0;
      var msg = '';

      if (crewId === 'vitya') {
        s.vityaHurryTimer = Math.max(s.vityaHurryTimer || 0, Math.round(28 * power));
        var resolvedCctv = 0;
        if (Array.isArray(s.cctvDisputes) && s.cctvDisputes.length > 0 && CS.NPC && CS.NPC.checkCctvCameras) {
          resolvedCctv = s.cctvDisputes.length;
          CS.NPC.checkCctvCameras(true);
        }
        msg = '📢 Мегафон PRO активирован: вся команда на турбо +' + Math.round(35 * power) + '% (' + Math.round(28 * power) + 'с)' + (resolvedCctv ? ' + закрыт спор CCTV!' : '!');
        CS.Audio.prepDone();
      } else if (crewId === 'anton') {
        var cap = lvl >= 4 ? 24 : (lvl >= 3 ? 20 : 18);
        var summoned = false;
        (s.carts || []).forEach(function (c) {
          c.isElectric = true;
          c.capacity = Math.max(c.capacity || 15, cap);
          if (!summoned && !c.claimedByNpc && (!CS.Player || CS.Player.attachedCartId !== c.id)) {
            c.x = st.interactTx * T + 8;
            c.y = st.interactTy * T + 8;
            summoned = true;
          }
        });
        msg = '🛒 Все тележки переведены в E-Magliner PRO (+50% скорости, ' + cap + ' мест)' + (summoned ? ' — свободная тележка подана к док-станции!' : '!');
        CS.Audio.chargeFull ? CS.Audio.chargeFull() : CS.Audio.prepDone();
      } else if (crewId === 'kolobok') {
        var fixedCount = 0;
        var minorDefs = ['dusty', 'unformatted', 'ronin_calib'];
        var inspectAndFix = function (eq) {
          if (!eq || eq.codexUnbacked) return false;
          var changed = false;
          if (!eq.inspectedReturn) { eq.inspectedReturn = true; changed = true; }
          for (var di = eq.defects.length - 1; di >= 0; di--) {
            if (minorDefs.indexOf(eq.defects[di]) !== -1 || (lvl >= 4 && eq.defects[di] === 'wet')) {
              eq.defects.splice(di, 1);
              changed = true;
            }
          }
          if (eq.defects.length === 0 && !eq.prepped) { eq.prepped = true; changed = true; }
          return changed;
        };
        if (CS.Player && CS.Player.carryingId) {
          var held = this.getEquipmentById(CS.Player.carryingId);
          if (inspectAndFix(held)) fixedCount++;
        }
        var prepSts = CS.Map.getStationsByType('PREP');
        prepSts.forEach(function (pst) {
          CS.State.getItemsOnStation(pst.id).forEach(function (it) {
            if (inspectAndFix(it)) fixedCount++;
          });
        });
        if (fixedCount === 0) {
          return { ok: false, msg: '⚡ Поднесите кейс в руках или положите технику на преп-столы для мгновенной проверки!' };
        }
        msg = '⚡ Авто-Преп PRO: мгновенно проверено и подготовлено кейсов: ' + fixedCount + ' шт.!';
        CS.Audio.prepDone();
      } else if (crewId === 'misha') {
        if (!act) return { ok: false, msg: 'Нет активного героя' };
        act.ridingGadgetScooter = !act.ridingGadgetScooter;
        msg = act.ridingGadgetScooter
          ? ('🛴 ' + act.name + ' встал на Турбо-Самокат MOVIE SOLUTIONS (+' + Math.round(55 + (lvl - 2) * 10) + '% скорости)!')
          : ('🛴 ' + act.name + ' поставил Турбо-Самокат на док-станцию.');
        CS.Audio.chargeBeep ? CS.Audio.chargeBeep() : CS.Audio.click();
      } else if (crewId === 'lesha') {
        var washed = 0;
        var washIds = ['wash_station', 'wash_station_2'];
        washIds.forEach(function (wid) {
          CS.State.getItemsOnStation(wid).forEach(function (it) {
            for (var i = it.defects.length - 1; i >= 0; i--) {
              if (it.defects[i] === 'wet' || it.defects[i] === 'dusty' || it.defects[i] === 'ronin_calib') {
                it.defects.splice(i, 1);
                washed++;
              }
            }
            if (it.defects.length === 0) { it.inspectedReturn = true; it.prepped = true; }
          });
        });
        if (act) act.leshaBoostTimer = Math.round(40 * power);
        msg = '💨 Турбо-Сушка: ' + (washed > 0 ? ('высушено ' + washed + ' кейс. и ') : '') + 'активирован бафф скорости проверок +45% на ' + Math.round(40 * power) + 'с!';
        CS.Audio.prepDone();
      } else if (crewId === 'alexander') {
        var lensesDone = 0;
        var optDefs = ['dirty_lens', 'ffd_shift', 'stiff_ring'];
        var fixLens = function (eq) {
          if (!eq || eq.category !== 'LENS') return false;
          var ch = false;
          for (var i = eq.defects.length - 1; i >= 0; i--) {
            if (optDefs.indexOf(eq.defects[i]) !== -1) { eq.defects.splice(i, 1); ch = true; }
          }
          if (!eq.inspectedReturn) { eq.inspectedReturn = true; ch = true; }
          if (eq.defects.length === 0 && !eq.prepped) { eq.prepped = true; ch = true; }
          return ch;
        };
        if (CS.Player && CS.Player.carryingId) {
          var hLens = this.getEquipmentById(CS.Player.carryingId);
          if (fixLens(hLens)) lensesDone++;
        }
        ['service_optics', 'service_optics_2', 'optics_drop'].forEach(function (oid) {
          CS.State.getItemsOnStation(oid).forEach(function (it) {
            if (fixLens(it)) lensesDone++;
          });
        });
        if (lensesDone === 0) {
          return { ok: false, msg: '🔬 Возьмите объектив в руки или положите на стол оптики для мгновенной юстировки FFD!' };
        }
        msg = '🔬 Лазерный Коллиматор FFD: идеально отъюстировано объективов: ' + lensesDone + ' шт.!';
        CS.Audio.prepDone();
      } else if (crewId === 'max') {
        if (act) act.powerGripTimer = Math.round(60 * power);
        var dolliesFixed = 0;
        CS.State.getItemsOnStation('dolly_bay').forEach(function (dl) {
          if (!dl.inspectedReturn || !dl.prepped) {
            dl.inspectedReturn = true;
            if (dl.defects.length === 0) dl.prepped = true;
            dolliesFixed++;
          }
        });
        msg = '🦾 Экзо-Тягач активен (' + Math.round(60 * power) + 'с): тяжести без замедления +30% скорости' + (dolliesFixed ? (' + проверено Долли: ' + dolliesFixed) : '') + '!';
        CS.Audio.prepDone();
      } else if (crewId === 'dima') {
        var unloaded = 0;
        var scanned = 0;
        var retSts = CS.Map.getReturnStations ? CS.Map.getReturnStations() : [];
        retSts.forEach(function (rst) {
          CS.State.getItemsOnStation(rst.id).forEach(function (it) {
            if (it.status === CS.STATUS.UNLOADING) {
              it.status = CS.STATUS.RETURNED;
              unloaded++;
            }
            if (!it.inspectedReturn && it.defects.length === 0 && !it.codexUnbacked) {
              it.inspectedReturn = true;
              scanned++;
            }
          });
        });
        if (unloaded === 0 && scanned === 0) {
          return { ok: false, msg: '📡 На паллетах и стеллажах приёмки сейчас нет новых возвратов для сканирования!' };
        }
        if (unloaded > 0) {
          var bonus = unloaded * 600;
          this.addStaffPersonalEarning && this.addStaffPersonalEarning(s.activeCrewId, bonus, stCx, stCy - 14);
          s.todayFinance.unloadIncome = (s.todayFinance.unloadIncome || 0) + bonus;
        }
        msg = '📡 RFID Спид-Сканер: принято ' + unloaded + ' кейсов (+' + (unloaded * 600).toLocaleString('ru-RU') + ' ₴)' + (scanned > 0 ? (', экспресс-осмотр: ' + scanned + ' шт.') : '') + '!';
        CS.Audio.cashRegister();
      } else if (crewId === 'zhenya') {
        var boostPct = Math.round(45 * power);
        var charged = 0;
        s.equipment.forEach(function (eq) {
          if (eq.status === CS.STATUS.CHARGING && eq.charge !== null) {
            eq.maxCharge = 100;
            eq.charge = Math.min(100, eq.charge + boostPct);
            charged++;
          }
        });
        if (charged === 0) {
          return { ok: false, msg: '🔋 На Battery Wall сейчас нет батарей на зарядке!' };
        }
        msg = '🔋 Суперзарядка Fast-Swap 12A: +' + boostPct + '% заряда и 100% ёмкость для ' + charged + ' батарей!';
        CS.Audio.chargeFull ? CS.Audio.chargeFull() : CS.Audio.chargeBeep();
      } else if (crewId === 'krasnozhon') {
        var polished = 0;
        CS.State.getItemsOnStation('sales_rack').forEach(function (it) {
          it.inspectedReturn = true;
          for (var i = it.defects.length - 1; i >= 0; i--) {
            if (it.defects[i] === 'dusty' || it.defects[i] === 'unformatted') it.defects.splice(i, 1);
          }
          if (it.defects.length === 0) it.prepped = true;
          polished++;
        });
        s.salesBoostTimer = Math.round(90 * power);
        if (s.salesBuyer && s.salesBuyer.aiState === 'AWAY') {
          s.salesBuyer.visitTimer = Math.min(s.salesBuyer.visitTimer || 20, 4);
        }
        msg = '📸 Фото-Бокс PRO: витрина отполирована (' + polished + ' шт.), бонус к продаже +' + Math.round(30 * power) + '% и покупатель уже в пути!';
        CS.Audio.cashRegister();
      }

      s.gadgetCooldowns[stationId] = cd;
      if (CS.Audio && CS.Audio.gadgetActivate) CS.Audio.gadgetActivate();
      if (CS.FX && CS.FX.trigger) {
        CS.FX.trigger('DELIVERY_UNPACK', stCx, stCy - 4, { stationId: stationId, label: gadget.icon + ' ' + gadget.shortName.toUpperCase() + '!' });
      }
      if (CS.Player && CS.Player.spawnParticles) {
        CS.Player.spawnParticles(stCx, stCy - 6, gadget.color || '#38bdf8', 12);
      }
      return { ok: true, msg: msg };
    },

    toggleNightShiftMode: function () {
      if (!this.data) return true;
      this.data.nightShiftEnabled = (this.data.nightShiftEnabled === false);
      this.saveSettings({ nightShiftEnabled: this.data.nightShiftEnabled });
      this.save();
      CS.Audio.click();
      return this.data.nightShiftEnabled;
    },

    toggleSkipDaySummary: function () {
      if (!this.data) return false;
      this.data.skipDaySummary = !this.data.skipDaySummary;
      this.saveSettings({ skipDaySummary: this.data.skipDaySummary });
      this.save();
      CS.Audio.click();
      return this.data.skipDaySummary;
    },

    getNewRackCost: function () {
      return this.isScratchMode() ? (CS.SCRATCH_RACK_COST || 8000) : (CS.NEW_RACK_COST || 14000);
    },

    pushRadio: function (sender, text, level) {
      if (!this.data) return;
      if (!this.data.radioLog) this.data.radioLog = [];
      var tStr = CS.Orders ? CS.Orders.formatTime(this.data.timeMin) : '09:00';
      this.data.radioLog.unshift({
        time: tStr,
        sender: sender || 'Склад',
        text: text,
        level: level || 'info',
      });
      if (this.data.radioLog.length > 24) this.data.radioLog.pop();
      if (CS.Audio && CS.Audio.radioBeep) CS.Audio.radioBeep();
    },

    isPowerOut: function () {
      var s = this.data;
      if (!s) return false;
      var isBlackout = s.activeEvent && s.activeEvent.id === 'BLACKOUT';
      return isBlackout && !(s.generator && s.generator.running && s.generator.fuel > 0);
    },

    getActiveActor: function () {
      if (!this.data || !this.data.crew) return null;
      for (var i = 0; i < this.data.crew.length; i++) {
        if (this.data.crew[i].id === this.data.activeCrewId) return this.data.crew[i];
      }
      return this.data.crew[0] || null;
    },

    getCrewById: function (id) {
      if (!this.data || !this.data.crew) return null;
      for (var i = 0; i < this.data.crew.length; i++) {
        if (this.data.crew[i].id === id) return this.data.crew[i];
      }
      return null;
    },

    switchActiveCrew: function (crewId) {
      var s = this.data;
      var target = this.getCrewById(crewId);
      var was1ac = !!(s && s.shoot1ac && s.shoot1ac.active);
      if (!target || (s.activeCrewId === crewId && !was1ac)) return false;
      if (was1ac) s.shoot1ac.active = false;
      if (s.isNightShift && target.id !== 'lesha') {
        CS.Audio.error();
        CS.UI && CS.UI.toast('🌙 Ночная смена (18:00–08:00): ' + target.name + ' уже дома — на базе дежурит один Лёша!', 'warn');
        return false;
      }

      var prev = this.getActiveActor();
      if (prev) {
        prev.aiState = (prev.id === 'krasnozhon') ? (prev.carryingId ? 'GO_DESK' : 'ROAM') : (prev.carryingId ? 'IDLE_CARRY' : 'IDLE');
        prev.path = [];
        prev.workTimer = 0.2;
        prev.attachedCartId = null;
        prev.statusText = 'Перешёл в авто-режим';
      }

      if (target.targetItemId) {
        var eq = this.getEquipmentById(target.targetItemId);
        if (eq && eq.claimedByNpc === target.id) eq.claimedByNpc = null;
      }
      target.aiState = 'PLAYER';
      target.path = [];
      target.workTimer = 0;
      if (CS.Audio && CS.Audio.heroSwitch) CS.Audio.heroSwitch();
      target.workDuration = 0;
      target.targetItemId = null;
      target.targetStationId = null;
      target.statusText = 'Под вашим управлением';

      s.activeCrewId = target.id;
      s.activeCrewAuto = false;
      if (CS.Player) CS.Player.syncFromActiveActor();
      if (CS.Net) CS.Net.sendClientSwitchCrew(target.id);
      CS.Audio.click();
      CS.UI && CS.UI.toast('🎮 ' + target.name + ' (' + target.roleTitle + '): ' + target.perkShort, 'info');
      return true;
    },

    // Включить / выключить автономный режим (ИИ) прямо на текущем выбранном персонаже!
    toggleActiveCrewAuto: function (forceVal) {
      var s = this.data;
      var actor = this.getActiveActor();
      if (!s || !actor) return false;
      var nextVal = (typeof forceVal === 'boolean') ? forceVal : !s.activeCrewAuto;
      if (s.activeCrewAuto === nextVal) return nextVal;
      s.activeCrewAuto = nextVal;

      if (nextVal) {
        actor.aiState = (actor.id === 'krasnozhon')
          ? (actor.carryingId ? 'GO_DESK' : 'ROAM')
          : (actor.carryingId ? 'IDLE_CARRY' : 'IDLE');
        actor.path = [];
        actor.workTimer = 0.15;
        actor.attachedCartId = null;
        if (CS.Player) {
          CS.Player.attachedCartId = null;
          CS.Player.tapPath = [];
          CS.Player.tapTarget = null;
        }
        actor.statusText = '🤖 Авто-режим активен';
        CS.UI && CS.UI.toast('🤖 ' + actor.name + ' перешёл в АВТО-режим (следим камерой)!', 'info');
      } else {
        if (actor.targetItemId) {
          var eq = this.getEquipmentById(actor.targetItemId);
          if (eq && eq.claimedByNpc === actor.id) eq.claimedByNpc = null;
        }
        actor.aiState = 'PLAYER';
        actor.path = [];
        actor.workTimer = 0;
        actor.workDuration = 0;
        actor.targetItemId = null;
        actor.targetStationId = null;
        actor.statusText = 'Под вашим управлением';
        if (CS.Player) CS.Player.syncFromActiveActor();
        CS.UI && CS.UI.toast('🎮 Ручное управление: ' + actor.name, 'info');
      }
      CS.Audio.click();
      return nextVal;
    },

    assignItemsToRacks: function () {
      var s = this.data;
      if (!CS.Map || !CS.Map.stations) return;
      s.equipment.forEach(function (item) {
        if (item.status === CS.STATUS.SHELF && !item.stationId) {
          var st = CS.State.findRackForCategory(item.category);
          if (st) {
            item.stationId = st.id;
            if (st.type === 'CHARGER') item.status = CS.STATUS.CHARGING;
          }
        }
      });
    },

    findRackForCategory: function (category) {
      var s = this.data;
      var upg = (s && s.upgrades) || {};
      var isVis = function (st) {
        return !CS.Map || !CS.Map.isStationVisible || CS.Map.isStationVisible(st, upg);
      };
      if (category === 'DOLLY') {
        var dollyBays = CS.Map.stations.filter(function (st) { return st.type === 'DOLLY_BAY' && isVis(st); });
        dollyBays.sort(function (a, b) {
          return CS.State.getItemsOnStation(a.id).length - CS.State.getItemsOnStation(b.id).length;
        });
        for (var d = 0; d < dollyBays.length; d++) {
          if (CS.State.getItemsOnStation(dollyBays[d].id).length < dollyBays[d].capacity) return dollyBays[d];
        }
        if (dollyBays[0]) return dollyBays[0];
      }
      if (category === 'BATTERY') {
        var chargers = CS.Map.stations.filter(function (st) { return st.type === 'CHARGER' && isVis(st); });
        for (var c = 0; c < chargers.length; c++) {
          if (CS.State.getItemsOnStation(chargers[c].id).length < chargers[c].capacity) return chargers[c];
        }
        var batRack = CS.Map.getStation('rack_battery');
        if (batRack && isVis(batRack)) return batRack;
        var mbRack = CS.Map.getStation('rack_mattebox');
        if (mbRack && isVis(mbRack)) return mbRack;
      }

      var allVisibleRacks = CS.Map.stations.filter(function (st) {
        if (st.type !== 'RACK') return false;
        if (!isVis(st)) return false;
        return true;
      });
      var racks = allVisibleRacks.filter(function (st) {
        return st.category === category || st.category === 'ANY';
      });
      // Равномерно распределяем технику между парными стеллажами (напр. rack_lens и rack_lens_2)
      var exact = racks.filter(function (r) {
        return r.category === category && CS.State.getItemsOnStation(r.id).length < r.capacity;
      });
      if (exact.length > 0) {
        exact.sort(function (a, b) {
          return CS.State.getItemsOnStation(a.id).length - CS.State.getItemsOnStation(b.id).length;
        });
        return exact[0];
      }
      var anyRacks = racks.filter(function (r) {
        return r.category === 'ANY' && CS.State.getItemsOnStation(r.id).length < r.capacity;
      });
      if (anyRacks.length > 0) {
        anyRacks.sort(function (a, b) {
          return CS.State.getItemsOnStation(a.id).length - CS.State.getItemsOnStation(b.id).length;
        });
        return anyRacks[0];
      }
      // Фоллбэк: любой видимый стеллаж со свободным местом, иначе любой видимый стеллаж, иначе паллета приёмки
      var freeAny = allVisibleRacks.filter(function (r) {
        return CS.State.getItemsOnStation(r.id).length < r.capacity;
      });
      if (freeAny.length > 0) return freeAny[0];
      return racks[0] || allVisibleRacks[0] || CS.Map.getStation('dock_return') || null;
    },

    getEquipmentById: function (id) {
      if (!id || !this.data) return null;
      var list = this.data.equipment;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) return list[i];
      }
      return null;
    },

    removeEquipmentPermanently: function (id) {
      var list = this.data.equipment;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          list.splice(i, 1);
          return true;
        }
      }
      return false;
    },

    getItemsOnStation: function (stationId) {
      return this.data.equipment.filter(function (eq) {
        return eq.stationId === stationId &&
          (eq.status === CS.STATUS.SHELF ||
           eq.status === CS.STATUS.PREP ||
           eq.status === CS.STATUS.CHARGING ||
           eq.status === CS.STATUS.TESTING ||
           eq.status === CS.STATUS.RETURNED ||
           eq.status === CS.STATUS.UNLOADING ||
           eq.status === CS.STATUS.STOLEN ||
           eq.status === CS.STATUS.FOR_SALE ||
           eq.status === CS.STATUS.OPTICS_READY ||
           eq.status === CS.STATUS.BROKEN);
      });
    },

    getStationEquipment: function (stationId) {
      return this.getItemsOnStation(stationId);
    },

    // Пополнение стеллажа продаж (вместимость 30 кейсов!)
    restockSalesRack: function () {
      var s = this.data;
      var onRack = this.getItemsOnStation('sales_rack');
      if (onRack.length >= 6) return;
      var pool = ['sony_fx6', 'red_komodo_x', 'zeiss_cp2', 'angenieux_ez', 'smallhd_teradek', 'tilta_nucleus', 'handheld_kit', 'lmb_4x5', 'sachtler_tripod', 'dji_ronin_2'];
      var need = Math.min(6 - onRack.length, Math.max(0, this.getTotalCapacity() - s.equipment.length));
      var added = [];
      for (var i = 0; i < need; i++) {
        var cid = pool[Math.floor(Math.random() * pool.length)];
        var def = CS.CATALOG_MAP[cid];
        if (!def) continue;
        var defects = [];
        var prepped = Math.random() < 0.45;
        if (!prepped) {
          if (def.category === 'LENS' && Math.random() < 0.7) defects.push('dirty_lens');
          else if ((def.category === 'GRIP' || def.category === 'HANDHELD') && Math.random() < 0.5) defects.push('mech_jam');
          else if (Math.random() < 0.6) defects.push('dusty');
        }
        var eq = createEquipmentItem(cid, {
          status: CS.STATUS.FOR_SALE,
          stationId: 'sales_rack',
          prepped: prepped,
          defects: defects,
          condition: prepped ? 95 : 75,
        });
        if (eq) { s.equipment.push(eq); added.push(eq.shortName); }
      }
      if (added.length > 0) {
        this.pushRadio('Красножон', 'На полку продаж (30 мест) выставили: ' + added.join(', ') + ' — скоро придёт Толик забирать!', 'info');
      }
    },

    getTotalCapacity: function () {
      var cap = this.isScratchMode() ? 0 : (this.data.upgrades.warehouse_expansion ? 1800 : 1600);
      var uw = this.data.unlockedWarehouses || {};
      (CS.EXTRA_WAREHOUSES || []).forEach(function (w) {
        if (uw[w.id]) cap += (w.bonusCapacity || 300);
      });
      var rc = this.data.rackCustom || {};
      Object.keys(rc).forEach(function (k) {
        if (rc[k] && rc[k].level > 1) cap += (rc[k].level - 1) * 40;
      });
      cap += (this.data.customRacks ? this.data.customRacks.length : 0) * 60;
      return cap;
    },

    // ==================== ДОКУПКА СКЛАДОВ, УВЕЛИЧЕНИЕ И ПЕРЕСТАНОВКА СТЕЛЛАЖЕЙ ====================
    buyWarehouseExpansion: function (whId) {
      var s = this.data;
      if (!s) return { ok: false, msg: 'Нет данных' };
      if (!s.unlockedWarehouses) s.unlockedWarehouses = { wh4: false, wh5: false, wh6: false };
      var def = (CS.EXTRA_WAREHOUSES || []).find(function (w) { return w.id === whId; });
      if (!def) return { ok: false, msg: 'Склад не найден' };
      if (s.unlockedWarehouses[whId]) return { ok: false, msg: def.shortName + ' уже открыт!' };
      if (s.money < def.price) return { ok: false, msg: 'Недостаточно средств! Нужно ' + def.price.toLocaleString('ru-RU') + ' ₴.' };

      this.addMoney(-def.price, 'purchasesExpense');
      s.unlockedWarehouses[whId] = true;
      this.changeReputation(def.repBonus || 0.25);
      // Бесплатная тележка Magliner прямо внутри нового склада для быстрой логистики!
      if (!Array.isArray(s.carts)) s.carts = [];
      var newCartId = 'cart_' + whId;
      if (!s.carts.some(function (c) { return c.id === newCartId; })) {
        s.carts.push({
          id: newCartId,
          x: (def.rect.x1 + 3) * T + 8,
          y: (def.rect.y1 + 5) * T + 8,
          items: [],
          capacity: 15,
          facing: 'down',
          claimedByNpc: null,
        });
      }
      if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
      this.save();
      CS.Audio.deliveryFanfare ? CS.Audio.deliveryFanfare() : CS.Audio.cashRegister();
      CS.Audio.cashRegister();
      var cx = ((def.rect.x1 + def.rect.x2) / 2) * T;
      var cy = ((def.rect.y1 + def.rect.y2) / 2) * T;
      if (CS.FX && CS.FX.trigger) CS.FX.trigger('DELIVERY_UNPACK', cx, cy, { label: '🏢 ' + def.shortName + ' ОТКРЫТ!' });
      this.pushRadio('🏗️ Расширение', 'Открыт новый ' + def.name + ' (+' + def.areaTiles + ' тайлов, +1 тележка Magliner внутри)!', 'ok');
      return { ok: true, msg: '🏢 ' + def.name + ' открыт! Внутри уже стоит новая тележка Magliner (15 поз.)!' };
    },

    getRackUpgradeCost: function (stationId) {
      var st = CS.Map && CS.Map.getStation(stationId);
      if (!st) return 0;
      var lvl = st.level || 1;
      return (CS.RACK_UPGRADE_BASE_COST || 12000) * lvl;
    },

    upgradeRack: function (stationId) {
      var s = this.data;
      var st = CS.Map && CS.Map.getStation(stationId);
      if (!s || !st || !CS.Map.isRackUpgradeable(st)) return { ok: false, msg: 'Этот объект нельзя увеличить (можно только переставить)' };
      var maxLvl = CS.RACK_MAX_LEVEL || 4;
      var curLvl = st.level || 1;
      if (curLvl >= maxLvl) return { ok: false, msg: 'Стеллаж уже максимального уровня (Ур. ' + maxLvl + ')!' };

      var cost = this.getRackUpgradeCost(stationId);
      if (s.money < cost) return { ok: false, msg: 'Недостаточно средств! Нужно ' + cost.toLocaleString('ru-RU') + ' ₴.' };

      var newTw = st.tw;
      var newTx = st.tx;
      var expandedPhysically = false;
      var maxW = CS.RACK_MAX_WIDTH || 8;
      if (st.tw < maxW) {
        if (CS.Map.canPlaceRackAt(st.tx, st.ty, st.tw + 1, st.th, st.id)) {
          newTw = st.tw + 1;
          expandedPhysically = true;
        } else if (CS.Map.canPlaceRackAt(st.tx - 1, st.ty, st.tw + 1, st.th, st.id)) {
          newTx = st.tx - 1;
          newTw = st.tw + 1;
          expandedPhysically = true;
        }
      }

      this.addMoney(-cost, 'purchasesExpense');
      if (!s.rackCustom) s.rackCustom = {};
      var newCap = (st.capacity || 45) + 40;
      var newLvl = curLvl + 1;

      var customRec = (s.customRacks || []).find(function (r) { return r.id === st.id; });
      if (customRec) {
        customRec.tx = newTx;
        customRec.tw = newTw;
        customRec.capacity = newCap;
        customRec.level = newLvl;
      } else {
        s.rackCustom[st.id] = {
          tx: newTx,
          ty: st.ty,
          tw: newTw,
          capacity: newCap,
          level: newLvl,
          category: st.category || 'ANY',
        };
      }

      if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
      this.nudgeActorsOutOfSolids();
      this.save();
      CS.Audio.cashRegister();
      var fxX = (newTx + newTw / 2) * T, fxY = (st.ty + 0.5) * T;
      if (CS.FX && CS.FX.trigger) CS.FX.trigger('DELIVERY_UNPACK', fxX, fxY, { label: '⬆️ УР. ' + newLvl + ' (+40)' });
      var note = expandedPhysically
        ? ('расширен до ' + newTw + ' тайлов, вместимость ' + newCap + ' шт.!')
        : ('ярусы увеличены (Ур. ' + newLvl + ', ' + newCap + ' шт.) — освободите место рядом или переставьте для расширения вширь!');
      return { ok: true, msg: '⬆️ ' + st.name + ' (Ур. ' + newLvl + '): ' + note };
    },

    moveRack: function (stationId, tx, ty) {
      var s = this.data;
      var st = CS.Map && CS.Map.getStation(stationId);
      if (!s || !st || !CS.Map.isStationMovable(st)) return { ok: false, msg: 'Этот объект нельзя переместить' };
      if (!CS.Map.canPlaceRackAt(tx, ty, st.tw, st.th, st.id)) {
        return { ok: false, msg: 'Сюда нельзя поставить «' + st.name + '» (занято, стена, дверь или закрытый склад)!' };
      }
      if (!s.rackCustom) s.rackCustom = {};
      var customRec = (s.customRacks || []).find(function (r) { return r.id === st.id; });
      if (customRec) {
        customRec.tx = tx;
        customRec.ty = ty;
      } else {
        s.rackCustom[st.id] = {
          tx: tx,
          ty: ty,
          tw: st.tw,
          capacity: st.capacity,
          level: st.level || 1,
          category: st.category || 'ANY',
        };
      }
      if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
      this.nudgeActorsOutOfSolids();
      this.save();
      CS.Audio.placeCase ? CS.Audio.placeCase() : CS.Audio.click();
      return { ok: true, msg: '📦 «' + st.name + '» переставлен!' };
    },

    setRackCategory: function (stationId, category) {
      var s = this.data;
      var st = CS.Map && CS.Map.getStation(stationId);
      if (!s || !st || st.type !== 'RACK') return { ok: false, msg: 'Категорию можно менять только у стеллажей хранения' };
      var customRec = (s.customRacks || []).find(function (r) { return r.id === st.id; });
      if (customRec) {
        customRec.category = category;
      } else {
        if (!s.rackCustom) s.rackCustom = {};
        s.rackCustom[st.id] = {
          tx: st.tx,
          ty: st.ty,
          tw: st.tw,
          capacity: st.capacity,
          level: st.level || 1,
          category: category,
        };
      }
      if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
      this.save();
      CS.Audio.click();
      var catLbl = (CS.CATEGORIES[category] && CS.CATEGORIES[category].name) || 'Универсальный (Любое)';
      return { ok: true, msg: '🏷️ Категория стеллажа изменена: ' + catLbl };
    },

    buyNewRack: function (tx, ty, category) {
      var s = this.data;
      if (!s) return { ok: false, msg: 'Нет данных' };
      var cost = this.getNewRackCost ? this.getNewRackCost() : (CS.NEW_RACK_COST || 14000);
      if (s.money < cost) return { ok: false, msg: 'Недостаточно средств! Нужно ' + cost.toLocaleString('ru-RU') + ' ₴.' };
      var tw = 4, th = 1;
      if (!CS.Map.canPlaceRackAt(tx, ty, tw, th, null)) {
        return { ok: false, msg: 'Выберите свободное место внутри открытого склада (4×1)!' };
      }
      this.addMoney(-cost, 'purchasesExpense');
      if (!Array.isArray(s.customRacks)) s.customRacks = [];
      var cat = category || 'ANY';
      var idx = s.customRacks.length + 1;
      var id = 'rack_custom_' + idx + '_' + (nextUid++);
      s.customRacks.push({
        id: id,
        name: 'Новый стеллаж #' + idx,
        category: cat,
        tx: tx,
        ty: ty,
        tw: tw,
        th: th,
        capacity: 60,
        level: 1,
      });
      if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
      this.nudgeActorsOutOfSolids();
      this.save();
      CS.Audio.cashRegister();
      if (CS.FX && CS.FX.trigger) CS.FX.trigger('DELIVERY_UNPACK', (tx + tw / 2) * T, (ty + 0.5) * T, { label: '📦 НОВЫЙ СТЕЛЛАЖ!' });
      return { ok: true, id: id, msg: '📦 Установлен новый стеллаж #' + idx + ' (60 мест)!' };
    },

    deleteCustomRack: function (stationId) {
      var s = this.data;
      if (!s || !Array.isArray(s.customRacks)) return { ok: false, msg: 'Стеллаж не найден' };
      var idx = s.customRacks.findIndex(function (r) { return r.id === stationId; });
      if (idx === -1) return { ok: false, msg: 'Продать можно только дополнительно купленный стеллаж!' };
      var onRack = this.getItemsOnStation(stationId);
      if (onRack.length > 0) {
        return { ok: false, msg: 'Сначала уберите технику с этого стеллажа (' + onRack.length + ' шт.)!' };
      }
      var removed = s.customRacks.splice(idx, 1)[0];
      var refund = Math.round(((CS.NEW_RACK_COST || 14000) + ((removed.level || 1) - 1) * (CS.RACK_UPGRADE_BASE_COST || 12000)) * 0.75);
      this.addMoney(refund, 'salesIncome');
      if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
      this.save();
      CS.Audio.cashRegister();
      return { ok: true, msg: '🗑️ Стеллаж продан! Возврат в кассу: +' + refund.toLocaleString('ru-RU') + ' ₴.' };
    },

    resetRackLayout: function () {
      var s = this.data;
      if (!s) return { ok: false, msg: 'Нет данных' };
      if (!s.rackCustom) s.rackCustom = {};
      // Сбрасываем переставленные позиции на стандартные, сохраняя купленные уровни и вместимость!
      Object.keys(s.rackCustom).forEach(function (sid) {
        var rec = s.rackCustom[sid];
        if (!rec) return;
        delete rec.tx;
        delete rec.ty;
        delete rec.tw;
      });
      if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
      this.nudgeActorsOutOfSolids();
      this.save();
      CS.Audio.click();
      return { ok: true, msg: '🔄 Расстановка всех базовых стеллажей сброшена на стандартную (техника и уровни сохранены)!' };
    },

    exportSaveString: function () {
      if (!this.data) return '';
      try {
        return JSON.stringify(this._serializeState());
      } catch (e) {
        return '';
      }
    },

    importSaveString: function (rawStr) {
      if (!rawStr || typeof rawStr !== 'string') return { ok: false, msg: 'Пустая строка сохранения!' };
      try {
        var parsed = JSON.parse(rawStr.trim());
        if (!this._applyLoadedPayload(parsed)) {
          return { ok: false, msg: 'Неверный формат или устаревшая версия сохранения!' };
        }
        this.save();
        CS.Audio.cashRegister();
        return { ok: true, msg: '✅ Сохранение успешно импортировано (День ' + (this.data.day || 1) + ')!' };
      } catch (e) {
        return { ok: false, msg: 'Ошибка чтения JSON: проверьте, что скопировали файл целиком!' };
      }
    },

    nudgeActorsOutOfSolids: function () {
      var s = this.data;
      if (!s || !CS.Map) return;
      var actors = [].concat(s.crew || [], s.hiredStaff || [], s.proServiceCrew || []);
      if (s.patriotRobot) actors.push(s.patriotRobot);
      actors.forEach(function (a) {
        if (!a || a.homeLeft) return;
        var tx = Math.floor(a.x / T), ty = Math.floor(a.y / T);
        if (!CS.Map.isTileSolid(tx, ty)) return;
        var dirs = [[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,1],[1,-1],[-1,-1],[0,2],[0,-2],[2,0],[-2,0]];
        for (var i = 0; i < dirs.length; i++) {
          var nx = tx + dirs[i][0], ny = ty + dirs[i][1];
          if (!CS.Map.isTileSolid(nx, ny)) {
            a.x = nx * T + 8;
            a.y = ny * T + 8;
            a.path = [];
            break;
          }
        }
      });
      if (CS.Player) CS.Player.syncFromActiveActor();
    },

    // ==================== ЛИЧНЫЕ ЗАРАБОТКИ ПЕРСОНАЛА И СБРОС В ОБЩУЮ КАЗНУ НА ПОКУПКУ РЕНТАЛА ====================
    findAnyStaffById: function (actorId) {
      var s = this.data;
      if (!s || !actorId) return null;
      var found = (s.crew || []).find(function (c) { return c.id === actorId; });
      if (found) return found;
      found = (s.hiredStaff || []).find(function (c) { return c.id === actorId; });
      if (found) return found;
      return (s.proServiceCrew || []).find(function (c) { return c.id === actorId; }) || null;
    },

    recordStaffCompanyEarning: function (actorId, amount) {
      if (!amount || amount <= 0) return;
      var act = this.findAnyStaffById(actorId || (this.data && this.data.activeCrewId));
      if (act) act.earnedCompany = Math.round((act.earnedCompany || 0) + amount);
    },

    addStaffPersonalEarning: function (actorId, amount, worldX, worldY, reason) {
      if (!amount || amount <= 0) return 0;
      var act = this.findAnyStaffById(actorId || (this.data && this.data.activeCrewId));
      if (!act) return 0;
      var moraleBonus = this.getStaffTrainingBonus('staff_morale') * 2.0; // +24% / +48% / +72% личных бонусов!
      var specMult = (act.id === 'lesha' && this.getCrewSpec('lesha') === 'night_zen') ? 1.20 : 1.0;
      var add = Math.round(amount * (1 + moraleBonus) * specMult);
      act.earnedPersonal = Math.round((act.earnedPersonal || 0) + add);
      if (CS.Player && worldX != null && worldY != null) {
        CS.Player.spawnFloatingText(worldX, worldY - 8, '👛 +' + add.toLocaleString('ru-RU') + ' ₴ (' + act.name + ')', '#fde047');
      }
      return add;
    },

    getTotalPersonalPool: function () {
      var s = this.data;
      if (!s) return 0;
      var sum = 0;
      (s.crew || []).forEach(function (c) { sum += (c.earnedPersonal || 0); });
      (s.hiredStaff || []).forEach(function (c) { sum += (c.earnedPersonal || 0); });
      (s.proServiceCrew || []).forEach(function (c) { sum += (c.earnedPersonal || 0); });
      return Math.round(sum);
    },

    contributePersonalToTreasury: function (actorId) {
      var s = this.data;
      if (!s) return { ok: false, amount: 0, msg: 'Нет данных' };
      var moved = 0;
      var who = '';
      if (actorId && actorId !== 'ALL') {
        var act = this.findAnyStaffById(actorId);
        if (!act || (act.earnedPersonal || 0) <= 0) {
          return { ok: false, amount: 0, msg: 'У этого сотрудника нет личных денег для взноса.' };
        }
        moved = Math.round(act.earnedPersonal);
        act.earnedPersonal = 0;
        who = act.name;
      } else {
        var list = [].concat(s.crew || [], s.hiredStaff || [], s.proServiceCrew || []);
        list.forEach(function (c) {
          if ((c.earnedPersonal || 0) > 0) {
            moved += Math.round(c.earnedPersonal);
            c.earnedPersonal = 0;
          }
        });
        who = 'Вся команда';
      }
      if (moved <= 0) return { ok: false, amount: 0, msg: 'В личных кошельках персонала пока пусто!' };
      s.money += moved;
      CS.Audio.cashRegister();
      var eur = Math.round(moved / (CS.UAH_PER_EUR || 45));
      this.pushRadio('🏦 Общая казна', who + ' скинули личный заработок в общую казну на покупку рентала: +' + moved.toLocaleString('ru-RU') + ' ₴ (' + eur + ' €)!', 'ok');
      return { ok: true, amount: moved, msg: '🏦 ' + who + ' перевели в общую казну +' + moved.toLocaleString('ru-RU') + ' ₴ (' + eur + ' €) на покупку своего рентала!' };
    },

    // Купить кофе в Кофейном автомате MOVIE SOLUTIONS (75 ₴ — доступно любому персонажу!)
    buyCoffeeFromVending: function (actorId, worldX, worldY, isAutoNpc) {
      var s = this.data;
      if (!s) return { ok: false, msg: 'Нет состояния игры' };
      var price = CS.COFFEE_VENDING_PRICE || 75;
      var act = this.findAnyStaffById(actorId || s.activeCrewId);
      if (!act) return { ok: false, msg: 'Персонаж не найден' };

      var paidFrom = 'company';
      if ((act.earnedPersonal || 0) >= price) {
        act.earnedPersonal -= price;
        paidFrom = 'personal';
      } else if (s.money >= price) {
        s.money -= price;
        paidFrom = 'company';
      } else {
        if (!isAutoNpc) CS.Audio.error();
        return { ok: false, msg: 'Не хватает ' + price + ' ₴ на кофе из автомата!' };
      }

      var drinks = ['Еспресо', 'Американо', 'Капучино', 'Флет Вайт', 'Подвійний Латте'];
      var drink = drinks[Math.floor(Math.random() * drinks.length)];
      act.smokeBuffTimer = Math.max(act.smokeBuffTimer || 0, 45);
      var relievedBack = false;
      if (act.id === 'krasnozhon' && (act.herniaLimpTimer || 0) > 0) {
        act.herniaLimpTimer = Math.min(act.herniaLimpTimer, 1.2);
        relievedBack = true;
      }

      var fxX = worldX != null ? worldX : act.x;
      var fxY = worldY != null ? worldY : act.y;
      if (CS.Audio && CS.Audio.coffeePour) CS.Audio.coffeePour(); else CS.Audio.click();
      if (CS.FX) CS.FX.trigger('COFFEE_DRINK', fxX, fxY - 6, { stationId: 'coffee_vending', label: '☕ ' + drink + ' −' + price + '₴' });
      if (CS.Player) CS.Player.spawnFloatingText(act.x, act.y - 16, '☕ ' + drink + ' −' + price + ' ₴', '#fde047');

      var line = relievedBack
        ? 'Ух, гаряча ' + drink + ' з автомата — спину і ногу трохи відпустило! ☕'
        : ('Смачна ' + drink + ' з автомата! Працюємо швидше! ☕');
      if (CS.NPC && CS.NPC.say) CS.NPC.say(act, line, 3.0);

      var srcLbl = paidFrom === 'personal' ? 'из личных' : 'из кассы';
      return {
        ok: true,
        price: price,
        drink: drink,
        paidFrom: paidFrom,
        msg: '☕ ' + act.name + ' купил ' + drink + ' в автомате за ' + price + ' ₴ (' + srcLbl + ') — бодрость +30%!',
      };
    },

    buyCateringFood: function (itemId, actorId) {
      var s = this.data;
      if (!s) return { ok: false, msg: 'Нет состояния игры' };
      var menu = CS.CATERING_MENU || [];
      var item = menu.find(function (m) { return m.id === itemId; });
      if (!item) return { ok: false, msg: 'Позиция кейтеринга не найдена' };
      var act = this.findAnyStaffById(actorId || s.activeCrewId) || this.getActiveActor();
      if (!act) return { ok: false, msg: 'Персонаж не найден' };
      if (s.money < item.price) {
        if (CS.Audio && CS.Audio.error) CS.Audio.error();
        return { ok: false, msg: 'Не хватает ' + item.price + ' ₴ на «' + item.name + '»!' };
      }
      this.addMoney(-item.price, 'purchasesExpense', act.x, act.y - 14);
      if (item.teamWide) {
        (s.crew || []).forEach(function (c) {
          c.smokeBuffTimer = Math.max(c.smokeBuffTimer || 0, item.buffSec);
        });
      } else {
        act.smokeBuffTimer = Math.max(act.smokeBuffTimer || 0, item.buffSec);
      }
      if (item.repGain > 0) {
        this.changeReputation(item.repGain, act.x, act.y - 24);
      }
      if (CS.Audio && CS.Audio.coffeePour) CS.Audio.coffeePour();
      else if (CS.Audio && CS.Audio.cash) CS.Audio.cash();
      if (s.cateringVendor) {
        s.cateringVendor.speech = 'Смачного! ' + item.icon + ' «' + item.name + '» — свіженьке!';
        s.cateringVendor.speechTimer = 3.5;
      }
      if (CS.NPC && CS.NPC.say) {
        CS.NPC.say(act, item.icon + ' Оце смакота! Дякую, Олю!', 3.0);
      }
      if (CS.Player && CS.Player.spawnParticles) {
        CS.Player.spawnParticles(act.x, act.y - 8, '#fde047', 10);
      }
      return { ok: true, item: item, msg: item.icon + ' Куплено «' + item.name + '» (-' + item.price + ' ₴) — ' + item.desc };
    },

    chatWithCateringVendor: function (actorId) {
      var s = this.data;
      if (!s) return { ok: false, msg: 'Нет состояния игры' };
      if (!s.cateringVendor) s.cateringVendor = createCateringVendor();
      var v = s.cateringVendor;
      var act = this.findAnyStaffById(actorId || s.activeCrewId) || this.getActiveActor();
      if (!act) return { ok: false, msg: 'Персонаж не найден' };
      if ((v.chatCooldown || 0) > 0.1) {
        return { ok: false, msg: 'Оля сейчас отпускает заказ (' + Math.ceil(v.chatCooldown) + 'с до следующего разговора)' };
      }
      var pool = CS.CATERING_CHAT_REWARDS || [];
      var pick = pool[v.chatsToday % Math.max(1, pool.length)] || {
        min: 500, max: 900,
        hero: 'Олю, як справи в павільйоні?',
        vendor: 'Супер! Тримай чайові від кейтерингу! 💸',
      };
      var reward = Math.round((pick.min + Math.random() * (pick.max - pick.min)) / 50) * 50;
      v.chatsToday = (v.chatsToday || 0) + 1;
      v.chatCooldown = 16;
      v.speech = pick.vendor;
      v.speechTimer = 4.2;
      this.addMoney(reward, 'salesIncome', v.x, v.y - 16);
      if (CS.Audio && CS.Audio.cash) CS.Audio.cash();
      if (CS.Audio && CS.Audio.voiceBlip) CS.Audio.voiceBlip('vip');
      if (CS.NPC && CS.NPC.say) {
        CS.NPC.say(act, pick.hero, 3.2);
      }
      if (CS.Player && CS.Player.spawnFloatingText) {
        CS.Player.spawnFloatingText(v.x, v.y - 22, '+' + reward.toLocaleString('ru-RU') + ' ₴ від Олі!', '#4ade80');
      }
      this.pushRadio('🍽️ Кейтеринг', act.name + ' пообщался с Олей на кейтеринге и получил +' + reward.toLocaleString('ru-RU') + ' ₴!', 'ok');
      return { ok: true, reward: reward, vendorLine: pick.vendor, heroLine: pick.hero, msg: '💬 Оля (Кейтеринг): «' + pick.vendor + '» (+' + reward.toLocaleString('ru-RU') + ' ₴!)' };
    },

    // ==================== МАССОВЫЙ НАЙМ ПЕРСОНАЛА (ДО 100 ЧЕЛ., PRO SERVICE ДО 50 ЧЕЛ.) И ЗАРПЛАТЫ ====================
    getProServiceCount: function () {
      var s = this.data;
      return (s && Array.isArray(s.proServiceCrew)) ? s.proServiceCrew.length : 0;
    },

    getTotalStaffCount: function () {
      var s = this.data;
      if (!s) return 0;
      var base = Array.isArray(s.crew) ? s.crew.length : 0;
      var hired = Array.isArray(s.hiredStaff) ? s.hiredStaff.length : 0;
      var pro = Array.isArray(s.proServiceCrew) ? s.proServiceCrew.length : 0;
      var fc = s.fieldCrew ? s.fieldCrew.total : 0;
      return base + hired + pro + fc;
    },

    getHiredCountByRole: function (roleId) {
      var s = this.data;
      if (!s) return 0;
      if (roleId === 'PRO_ELECTRONICS' || roleId === 'PRO_MECHANICS') {
        var spec = roleId === 'PRO_ELECTRONICS' ? 'ELECTRONICS' : 'MECHANICS';
        return (s.proServiceCrew || []).filter(function (pm) { return pm.specialty === spec; }).length;
      }
      return (s.hiredStaff || []).filter(function (hs) { return hs.hireRoleId === roleId; }).length;
    },

    getDailyPayroll: function () {
      var s = this.data;
      if (!s) return 0;
      var total = 4500; // базовая смена костяка из 10 героев + 2 стартовых PRO Service
      (s.hiredStaff || []).forEach(function (hs) {
        total += (hs.dailySalary || 1200);
      });
      (s.proServiceCrew || []).forEach(function (pm) {
        if (pm.isHired) total += (pm.dailySalary || 2100);
      });
      total += (s.fieldCrew ? s.fieldCrew.total : 0) * 1400;
      var moraleDiscount = this.getStaffTrainingBonus('staff_morale');
      return Math.max(2500, Math.round(total * (1 - moraleDiscount)));
    },

    hireStaff: function (roleId, count) {
      var s = this.data;
      var qty = Math.max(1, count || 1);
      var def = (CS.HIREABLE_ROLES || []).find(function (r) { return r.id === roleId; });
      if (!def) return { ok: false, msg: 'Роль не найдена' };

      var maxTotal = CS.MAX_TOTAL_HIRED_STAFF || 100;
      var maxPro = CS.MAX_PRO_SERVICE_STAFF || 50;
      var curTotal = this.getTotalStaffCount();
      var remTotal = Math.max(0, maxTotal - curTotal);
      if (remTotal <= 0) return { ok: false, msg: 'Достигнут лимит штата (' + maxTotal + ' чел.)!' };

      var allowed = Math.min(qty, remTotal);
      if (def.department === 'PRO_SERVICE') {
        var curPro = this.getProServiceCount();
        var remPro = Math.max(0, maxPro - curPro);
        if (remPro <= 0) return { ok: false, msg: 'В PRO Service уже максимум (' + maxPro + ' чел.)!' };
        allowed = Math.min(allowed, remPro);
      }

      var totalCost = def.hirePrice * allowed;
      if (s.money < totalCost) {
        var afford = Math.floor(s.money / def.hirePrice);
        if (afford <= 0) return { ok: false, msg: 'Недостаточно средств! Нужно ' + def.hirePrice.toLocaleString('ru-RU') + ' ₴.' };
        allowed = Math.min(allowed, afford);
        totalCost = def.hirePrice * allowed;
      }

      this.addMoney(-totalCost, 'purchasesExpense');
      if (!Array.isArray(s.hiredStaff)) s.hiredStaff = [];
      if (!Array.isArray(s.proServiceCrew)) s.proServiceCrew = [];

      var namesPool = ['Иван', 'Олег', 'Тарас', 'Денис', 'Артём', 'Влад', 'Роман', 'Богдан', 'Максим', 'Сергей', 'Юрий', 'Никита', 'Павел', 'Игорь', 'Андрей', 'Кирилл', 'Евгений', 'Вадим', 'Антон', 'Глеб'];
      var hairPool = ['#1c1917', '#3b2417', '#5c3c24', '#78350f', '#475569', '#292524'];
      var skinPool = ['#f4c4a0', '#efc09b', '#f2c19c', '#f5c6a3'];

      for (var i = 0; i < allowed; i++) {
        var num = this.getTotalStaffCount() + 1;
        var nm = namesPool[num % namesPool.length] + ' #' + num;
        var hair = hairPool[num % hairPool.length];
        var skin = skinPool[num % skinPool.length];

        if (def.department === 'PRO_SERVICE') {
          var isEl = def.specialty === 'ELECTRONICS';
          var useSecondShop = (s.proServiceCrew.length % 2 === 1);
          var homeId = isEl
            ? (useSecondShop ? 'service_electronics_2' : 'service_electronics')
            : (useSecondShop ? 'service_mechanics_2' : 'service_mechanics');
          var hSt = CS.Map && CS.Map.getStation(homeId);
          var sx = hSt ? (hSt.interactTx + ((i % 3) - 1) * 0.4) * T + 8 : 42 * T + 8;
          var sy = hSt ? (hSt.interactTy + 0.3) * T + 8 : 6 * T + 8;
          s.proServiceCrew.push({
            id: CS.State.genId('pro'),
            name: nm,
            roleTitle: isEl ? 'PRO Электроника' : 'PRO Механика',
            specialty: def.specialty,
            homeStationId: homeId,
            isHired: true,
            hireRoleId: def.id,
            dailySalary: def.dailySalary,
            bodyType: 'normal',
            shirt: def.shirt,
            vest: def.vest,
            pants: def.pants,
            hair: hair,
            skin: skin,
            glasses: isEl && (num % 2 === 0),
            x: sx,
            y: sy,
            facing: 'up',
            walkFrame: 0,
            speed: 62 + (num % 5) * 2,
            carryingId: null,
            aiState: 'IDLE',
            path: [],
            workTimer: 0.4 + Math.random() * 1.2,
            workDuration: 0,
            earnedCompany: 0,
            earnedPersonal: 0,
            targetItemId: null,
            targetStationId: null,
            statusText: isEl ? 'PRO Service: электроника' : 'PRO Service: механика',
            speech: null,
            speechTimer: 0,
          });
        } else {
          var spawnMap = {
            PICKER:     { tx: 10 + (num % 8), ty: 6 },
            TECH_CHECK: { tx: 45 + (num % 14), ty: 12 },
            DISPATCHER: { tx: 35 + (num % 6), ty: 17 },
            OPTICIAN:   { tx: (num % 2 === 0 ? 46 : 50), ty: 5 },
          };
          var sp = spawnMap[def.id] || { tx: 35, ty: 16 };
          s.hiredStaff.push({
            id: CS.State.genId('staff'),
            name: nm,
            toiletCooldown: 140 + Math.random() * 90,
            isSittingToilet: false,
            icon: def.icon,
            role: def.id,
            hireRoleId: def.id,
            roleTitle: def.name,
            dailySalary: def.dailySalary,
            isHired: true,
            bodyType: 'normal',
            shirt: def.shirt,
            vest: def.vest,
            pants: def.pants,
            hair: hair,
            skin: skin,
            glasses: def.id === 'OPTICIAN' || (num % 4 === 0),
            gait: def.id === 'DISPATCHER' ? 'brisk' : 'normal',
            x: sp.tx * T + 8,
            y: sp.ty * T + 8,
            facing: 'down',
            walkFrame: 0,
            speed: 64 + (num % 5) * 2,
            carryingId: null,
            aiState: 'IDLE',
            path: [],
            workTimer: 0.5 + Math.random() * 1.5,
            workDuration: 0,
            earnedCompany: 0,
            earnedPersonal: 0,
            targetItemId: null,
            targetStationId: null,
            cartId: null,
            cartOrderId: null,
            statusText: 'Вышел на смену',
            speech: 'Готовий до роботи!',
            speechTimer: 2.2,
            smokeBuffTimer: 0,
            idleHabitTimer: 20 + Math.random() * 20,
            socialCooldown: 25,
          });
        }
      }

      CS.Audio.cashRegister();
      this.pushRadio('HR MOVIE SOLUTIONS', '👷 Нанято ' + allowed + '× ' + def.name + '! Всего штат: ' + this.getTotalStaffCount() + '/' + maxTotal + ' (PRO Service: ' + this.getProServiceCount() + '/' + maxPro + ').', 'ok');
      return { ok: true, msg: 'Нанято ' + allowed + '× ' + def.name + '! Зарплата: ' + def.dailySalary.toLocaleString('ru-RU') + ' ₴/день.' };
    },

    fireStaff: function (roleId) {
      var s = this.data;
      if (roleId === 'FILM_CREW') {
        if (s.fieldCrew.total <= 2) return { ok: false, msg: 'Минимум 2 выездных механика должны остаться в штате!' };
        if (s.fieldCrew.total <= s.fieldCrew.busy) return { ok: false, msg: 'Все механики сейчас на выездах — дождитесь возврата!' };
        s.fieldCrew.total -= 1;
        CS.Audio.click();
        return { ok: true, msg: 'Сокращён 1 механик Film Crew. Осталось: ' + s.fieldCrew.total };
      }
      if (roleId === 'PRO_ELECTRONICS' || roleId === 'PRO_MECHANICS') {
        var spec = roleId === 'PRO_ELECTRONICS' ? 'ELECTRONICS' : 'MECHANICS';
        var listP = s.proServiceCrew || [];
        for (var i = listP.length - 1; i >= 0; i--) {
          if (listP[i].isHired && listP[i].specialty === spec) {
            var rem = listP.splice(i, 1)[0];
            if (rem.carryingId) {
              var eqR = this.getEquipmentById(rem.carryingId);
              if (eqR) { var rk = this.findRackForCategory(eqR.category); eqR.stationId = rk ? rk.id : null; eqR.status = CS.STATUS.SHELF; }
            }
            s.equipment.forEach(function (e) { if (e.claimedByNpc === rem.id) e.claimedByNpc = null; });
            CS.Audio.click();
            return { ok: true, msg: 'Уволен ' + rem.name + ' из PRO Service.' };
          }
        }
        return { ok: false, msg: 'Нельзя уволить стартовых мастеров (Андрея и Мишу)!' };
      }
      var listH = s.hiredStaff || [];
      for (var j = listH.length - 1; j >= 0; j--) {
        if (listH[j].hireRoleId === roleId) {
          var remH = listH.splice(j, 1)[0];
          if (remH.carryingId) {
            var eqH = this.getEquipmentById(remH.carryingId);
            if (eqH) { var rkH = this.findRackForCategory(eqH.category); eqH.stationId = rkH ? rkH.id : null; eqH.status = CS.STATUS.SHELF; }
          }
          s.equipment.forEach(function (e) { if (e.claimedByNpc === remH.id) e.claimedByNpc = null; });
          (s.carts || []).forEach(function (c) { if (c.claimedByNpc === remH.id) c.claimedByNpc = null; });
          CS.Audio.click();
          return { ok: true, msg: 'Уволен ' + remH.name + '.' };
        }
      }
      return { ok: false, msg: 'Нет нанятых сотрудников этой роли.' };
    },

    addMoney: function (amount, financeKey, worldX, worldY) {
      this.data.money += amount;
      if (financeKey && this.data.todayFinance[financeKey] !== undefined) {
        this.data.todayFinance[financeKey] += Math.abs(amount);
      }
      if (CS.Player && worldX != null && worldY != null) {
        var txt = (amount >= 0 ? '+' : '') + Math.round(amount).toLocaleString('ru-RU') + ' ₴';
        CS.Player.spawnFloatingText(worldX, worldY, txt, amount >= 0 ? '#4ade80' : '#f87171');
      }
    },

    changeReputation: function (delta, worldX, worldY) {
      this.data.reputation = Math.max(0.5, Math.min(5.0, +(this.data.reputation + delta).toFixed(2)));
      if (CS.Player && worldX != null && worldY != null && delta !== 0) {
        var txt = (delta > 0 ? '+' : '') + delta.toFixed(1) + ' ★';
        CS.Player.spawnFloatingText(worldX, worldY - 12, txt, delta > 0 ? '#facc15' : '#fb7185');
      }
    },

    // Цена покупки с учётом скидки Вити (-10%!)
    getEffectiveBuyPrice: function (catalogId) {
      var def = CS.CATALOG_MAP[catalogId];
      if (!def) return 0;
      var mult = (this.data && this.data.activeCrewId === 'vitya') ? 0.90 : 1.0;
      return Math.round(def.buyPrice * mult);
    },

    buyEquipment: function (catalogId) {
      return this.buyEquipmentBulk(catalogId, 1);
    },

    buyEquipmentBulk: function (catalogId, qty) {
      var def = CS.CATALOG_MAP[catalogId];
      if (!def) return { ok: false, msg: 'Товар не найден' };
      var count = Math.max(1, Math.min(10, parseInt(qty, 10) || 1));
      var unitPrice = this.getEffectiveBuyPrice(catalogId);
      var cap = this.getTotalCapacity();
      var pending = (this.data.suppliers && Array.isArray(this.data.suppliers.pendingCatalogIds)) ? this.data.suppliers.pendingCatalogIds.length : 0;
      var freeSpace = Math.max(0, cap - (this.data.equipment.length + pending));
      if (freeSpace <= 0) {
        return { ok: false, msg: this.isScratchMode()
          ? 'На складе нет стеллажей/места! Сначала купите стеллаж в Магазине или Планировке.'
          : 'Нет места на складах! Купите стеллаж в Планировке или новый склад.' };
      }
      var maxByMoney = unitPrice > 0 ? Math.floor(this.data.money / unitPrice) : count;
      if (maxByMoney <= 0) return { ok: false, msg: 'Недостаточно средств!' };
      var bought = Math.min(count, freeSpace, maxByMoney);
      var totalCost = bought * unitPrice;
      this.addMoney(-totalCost, 'purchasesExpense');
      for (var i = 0; i < bought; i++) {
        this.data.suppliers.pendingCatalogIds.push(catalogId);
      }
      CS.NPC && CS.NPC.triggerSuppliersDelivery(false);
      CS.Audio && CS.Audio.deliveryFanfare && CS.Audio.deliveryFanfare();
      var discNote = this.data.activeCrewId === 'vitya' ? ' (скидка Вити -10%)' : '';
      var qtyPrefix = bought > 1 ? (bought + '× ') : '';
      this.pushRadio('Андрей Петрович', 'Заказ принят: ' + qtyPrefix + def.shortName + discNote + ' — уже несём к столу Вити!', 'ok');
      return { ok: true, msg: 'Заказано: ' + qtyPrefix + def.name + discNote + ' — поставщики в пути!' };
    },

    sellEquipmentItem: function (eqId) {
      var s = this.data;
      var idx = s.equipment.findIndex(function (e) { return e.id === eqId; });
      if (idx === -1) return { ok: false, msg: 'Позиция не найдена' };
      var eq = s.equipment[idx];
      if (eq.status === CS.STATUS.RENTED || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.CARRIED) {
        return { ok: false, msg: 'Нельзя продать технику, которая сейчас в работе или аренде' };
      }
      var saleVal = Math.max(400, Math.round((eq.buyPrice || 2000) * 0.68 * Math.max(0.4, (eq.condition || 100) / 100)));
      s.equipment.splice(idx, 1);
      this.addMoney(saleVal, 'salesIncome');
      CS.Audio && CS.Audio.cashRegister && CS.Audio.cashRegister();
      this.pushRadio('Склад', 'Продано из наличия: ' + eq.shortName + ' за +' + saleVal.toLocaleString('ru-RU') + ' ₴.', 'ok');
      return { ok: true, msg: 'Продано: ' + eq.name + ' (+' + saleVal.toLocaleString('ru-RU') + ' ₴)' };
    },

    recellAllWornBatteries: function () {
      var s = this.data;
      var worn = s.equipment.filter(function (eq) {
        return eq.maxCharge != null && eq.maxCharge < 90 && eq.status !== CS.STATUS.RENTED;
      });
      if (worn.length === 0) return { ok: false, msg: 'Изношенных батарей на складе нет' };
      var unitCost = CS.BATTERY_RECELL_COST || 2200;
      var canAfford = Math.floor(s.money / unitCost);
      if (canAfford <= 0) return { ok: false, msg: 'Недостаточно средств (нужно ' + unitCost.toLocaleString('ru-RU') + ' ₴ за шт.)' };
      var done = Math.min(worn.length, canAfford);
      this.addMoney(-(done * unitCost), 'partsExpense');
      for (var i = 0; i < done; i++) {
        worn[i].maxCharge = 100;
        worn[i].charge = Math.min(100, (worn[i].charge || 0) + 45);
      }
      CS.Audio && CS.Audio.prepDone && CS.Audio.prepDone();
      this.pushRadio('PRO Service', 'Перепаковано ' + done + '× батарей до 100% ёмкости!', 'ok');
      return { ok: true, msg: 'Перепаковано батарей: ' + done + ' шт. (ёмкость 100%)' };
    },

    refuelGeneratorRemote: function () {
      var s = this.data;
      if (!s.generator) s.generator = { running: false, fuel: 100 };
      if (s.generator.fuel >= 99) return { ok: false, msg: 'Бак генератора уже полон' };
      var cost = 1500;
      if (s.money < cost) return { ok: false, msg: 'Недостаточно средств (нужно 1 500 ₴)' };
      this.addMoney(-cost, 'partsExpense');
      s.generator.fuel = 100;
      CS.Audio && CS.Audio.cashRegister && CS.Audio.cashRegister();
      this.pushRadio('Двор', 'Дизельный генератор MOVIE SOLUTIONS дозаправлен до 100%!', 'ok');
      return { ok: true, msg: 'Генератор заправлен до 100% (-1 500 ₴)' };
    },

    buyFleetUpgrade: function (upgId) {
      var s = this.data;
      if (!s.fleetUpgrades) s.fleetUpgrades = { turbo: false, hydrolift: false, extraBays: false };
      var defs = {
        turbo:     { name: 'Турбо-логистика Starwagen', price: 24000, desc: '+45% скорость подъезда и разворота камервагенов, быстрее смена заказов' },
        hydrolift: { name: 'Гидроборты с автоподъёмом', price: 29000, desc: 'Быстрое открытие рампы + бонус +450 ₴ за каждую разгрузку Starwagen' },
        extraBays: { name: 'Расширение парковки (8 Starwagen)', price: 36000, desc: 'Добавляет +2 фирменных камервагена MOVIE SOLUTIONS на стоянку за складом' },
      };
      var def = defs[upgId];
      if (!def) return { ok: false, msg: 'Улучшение не найдено' };
      if (s.fleetUpgrades[upgId]) return { ok: false, msg: 'Уже установлено' };
      if (s.money < def.price) return { ok: false, msg: 'Недостаточно средств!' };
      this.addMoney(-def.price, 'purchasesExpense');
      s.fleetUpgrades[upgId] = true;
      this.changeReputation(0.2);
      if (CS.Orders && CS.Orders.ensureParkedFleet) CS.Orders.ensureParkedFleet();
      CS.Audio && CS.Audio.cashRegister && CS.Audio.cashRegister();
      this.pushRadio('Автопарк', 'Установлено: ' + def.name + '!', 'ok');
      return { ok: true, msg: 'Установлено: ' + def.name };
    },

    buyUpgrade: function (upgradeId) {
      var upg = CS.UPGRADES.find(function (u) { return u.id === upgradeId; });
      if (!upg) return { ok: false, msg: 'Апгрейд не найден' };
      if (this.data.upgrades[upgradeId]) return { ok: false, msg: 'Уже куплено' };
      if (this.data.money < upg.price) return { ok: false, msg: 'Недостаточно средств!' };

      this.addMoney(-upg.price, 'purchasesExpense');
      this.data.upgrades[upgradeId] = true;

      var physicalNote = '';
      var fxX = null;
      var fxY = null;
      if (upgradeId === 'magliner_2') {
        var newCart = { id: 'cart_' + (this.data.carts.length + 1), x: 35 * T + 8, y: 17 * T + 8, items: [], capacity: 15, facing: 'down', claimedByNpc: null, isElectric: false };
        this.data.carts.push(newCart);
        fxX = newCart.x; fxY = newCart.y;
        physicalNote = ' (2-я тележка появилась у рампы выдачи!)';
      } else if (upgradeId === 'magliner_3') {
        var c3 = { id: 'cart_' + (this.data.carts.length + 1), x: 52 * T + 8, y: 14 * T + 8, items: [], capacity: 15, facing: 'down', claimedByNpc: null, isElectric: false };
        this.data.carts.push(c3);
        fxX = c3.x; fxY = c3.y;
        physicalNote = ' (3-я тележка появилась в Терминале Приёмки!)';
      } else if (upgradeId === 'magliner_4') {
        var c4 = { id: 'cart_' + (this.data.carts.length + 1), x: 10 * T + 8, y: 3 * T + 8, items: [], capacity: 15, facing: 'down', claimedByNpc: null, isElectric: false };
        this.data.carts.push(c4);
        fxX = c4.x; fxY = c4.y;
        physicalNote = ' (4-я тележка INOVATIV появилась на Складе №1!)';
      } else if (upgradeId === 'patriot_robot') {
        if (!this.data.patriotRobot) this.data.patriotRobot = createPatriotRobot();
        this.data.patriotRobot.active = true;
        this.data.patriotRobot.x = 40 * T + 8;
        this.data.patriotRobot.y = 3 * T + 8;
        this.data.patriotRobot.aiState = 'IDLE';
        this.data.patriotRobot.speech = '🤖 MS-X1 АКТИВОВАНО! РОЗВОЖУ ТЕХНІКУ 24/7!';
        this.data.patriotRobot.speechTimer = 4.5;
        fxX = 40 * T + 8; fxY = 3 * T + 8;
        physicalNote = ' (🤖 Робот-курьер MS-X1 выехал с док-станции у Battery Wall и уже развозит технику!)';
      } else {
        if (upgradeId === 'patriot_brand_sign') {
          this.changeReputation(0.5);
        } else if (upgradeId === 'battery_recell_lab') {
          this.data.equipment.forEach(function (eq) {
            if (eq.maxCharge != null) eq.maxCharge = 100;
          });
        }
        var stationByUpgrade = {
          warehouse_expansion: { id: 'rack_vip',                   note: ' (установлен в Складе 2 рядом с коридором!)' },
          crew_coffee:         { id: 'coffee_machine',             note: ' (кофе-бар появился в Офисе Вити!)' },
          fast_chargers:       { id: 'upgrade_fast_chargers',      note: ' (силовой шкаф 6A TURBO смонтирован в центре Battery Wall!)' },
          printer_3d:          { id: 'upgrade_printer_3d',         note: ' (стойка PRO-филамента и вытяжка установлены у 3D-принтеров!)' },
          auto_gen:            { id: 'upgrade_auto_gen',           note: ' (щит АВР смонтирован на улице рядом с генератором!)' },
          solar_roof:          { id: 'upgrade_solar_roof',         note: ' (солнечный инвертор установлен во дворе у генератора!)' },
          vip_lounge:          { id: 'upgrade_vip_lounge',         note: ' (VIP-лаунж звёзд установлен в Большом Павильоне!)' },
          patriot_brand_sign:  { id: 'upgrade_patriot_brand_sign', note: ' (неоновая вывеска MOVIE SOLUTIONS зажглась над рампой!)' },
        };
        var info = stationByUpgrade[upgradeId];
        if (info) {
          physicalNote = info.note;
          var stObj = CS.Map && CS.Map.getStation(info.id);
          if (stObj) {
            fxX = (stObj.tx + (stObj.tw || 1) / 2) * T;
            fxY = (stObj.ty + (stObj.th || 1) / 2) * T;
          }
        }
      }
      // Каждый купленный апгрейд склада повышает рейтинг MOVIE SOLUTIONS (+0.15★, вывеска даёт +0.5★)!
      if (upgradeId !== 'patriot_brand_sign') {
        this.changeReputation(upgradeId === 'patriot_robot' ? 0.45 : 0.15);
      }
      if (CS.Map && CS.Map.rebuildCollisions) CS.Map.rebuildCollisions();
      if (fxX != null && fxY != null) {
        if (CS.FX && CS.FX.trigger) CS.FX.trigger('DELIVERY_UNPACK', fxX, fxY, { label: upg.icon + ' УСТАНОВЛЕНО!' });
        if (CS.Player && CS.Player.spawnFloatingText) {
          CS.Player.spawnFloatingText(fxX, fxY - 12, upg.icon + ' ' + upg.name, '#4ade80');
        }
      }
      CS.Audio.cashRegister();
      this.pushRadio('Витя', 'Установили на складе: ' + upg.name + physicalNote, 'ok');
      return { ok: true, msg: 'Установлено: ' + upg.name + physicalNote };
    },

    // Нанять дополнительных выездных механиков MOVIE SOLUTIONS Film Crew (в рамках лимита 100 чел.)
    hireFieldCrew: function (count) {
      var s = this.data;
      var qty = Math.max(1, count || 1);
      var maxTotal = CS.MAX_TOTAL_HIRED_STAFF || 100;
      var remTotal = Math.max(0, maxTotal - this.getTotalStaffCount());
      var remFc = Math.max(0, CS.MAX_FILM_CREW - s.fieldCrew.total);
      if (remFc <= 0) return { ok: false, msg: 'Штат Film Crew уже максимальный (' + CS.MAX_FILM_CREW + ' чел.)!' };
      if (remTotal <= 0) return { ok: false, msg: 'Достигнут общий лимит штата (' + maxTotal + ' чел.)!' };
      var allowed = Math.min(qty, remFc, remTotal);
      var cost = CS.FILM_CREW_HIRE_COST * allowed;
      if (s.money < cost) {
        var aff = Math.floor(s.money / CS.FILM_CREW_HIRE_COST);
        if (aff <= 0) return { ok: false, msg: 'Недостаточно средств!' };
        allowed = Math.min(allowed, aff);
        cost = CS.FILM_CREW_HIRE_COST * allowed;
      }
      this.addMoney(-cost, 'purchasesExpense');
      s.fieldCrew.total += allowed;
      CS.Audio.cashRegister();
      this.pushRadio('Film Crew', 'В штате +' + allowed + ' выездных механиков! Всего Film Crew: ' + s.fieldCrew.total + ' чел.', 'ok');
      return { ok: true, msg: 'Нанято ' + allowed + '× механиков Film Crew! Всего: ' + s.fieldCrew.total + ' чел.' };
    },

    // Перепаковка изношенных ячеек аккумулятора (V-Mount / B-Mount)
    recellBattery: function (eqId) {
      var s = this.data;
      var eq = this.getEquipmentById(eqId);
      if (!eq || eq.maxCharge == null) return { ok: false, msg: 'Это не аккумулятор' };
      if (eq.maxCharge >= 98) return { ok: false, msg: 'Батарея в отличном состоянии!' };
      if (s.money < CS.BATTERY_RECELL_COST) return { ok: false, msg: 'Недостаточно средств!' };
      this.addMoney(-CS.BATTERY_RECELL_COST, 'partsExpense');
      eq.maxCharge = 100;
      eq.charge = Math.min(100, (eq.charge || 0) + 40);
      CS.Audio.prepDone();
      this.pushRadio('PRO Service', 'Перепаковали ячейки ' + eq.shortName + ' — ёмкость снова 100%!', 'ok');
      return { ok: true, msg: 'Ячейки заменены: ёмкость 100%!' };
    },

      // Цена запчастей с учётом 3D-принтера и перков Колобка / Александра
    getRepairCost: function (defectId, actorId) {
      var def = CS.DEFECTS[defectId];
      if (!def) return 0;
      var mult = this.data.upgrades.printer_3d ? 0.5 : 1.0;
      var aid = actorId || this.data.activeCrewId;
      if (aid === 'kolobok' && (def.station === 'ELECTRONICS' || def.station === 'MECHANICS')) mult *= 0.65;
      if (aid === 'alexander' && def.station === 'OPTICS') mult *= 0.60;
      return Math.round(def.partsCost * mult);
    },

    _serializeState: function () {
      var clone = JSON.parse(JSON.stringify(this.data));
      if (Array.isArray(clone.crew)) clone.crew.forEach(function (c) { c.path = []; });
      if (Array.isArray(clone.hiredStaff)) clone.hiredStaff.forEach(function (h) { h.path = []; });
      if (clone.chabannyi) clone.chabannyi.path = [];
      if (clone.kuzmenkoBoss) clone.kuzmenkoBoss.path = [];
      if (Array.isArray(clone.proServiceCrew)) clone.proServiceCrew.forEach(function (pm) { pm.path = []; });
      if (clone.kozlov) clone.kozlov.path = [];
      if (clone.patriotRobot) clone.patriotRobot.path = [];
      if (clone.salesBuyer) clone.salesBuyer.path = [];
      if (clone.suppliers) {
        if (clone.suppliers.andrey) clone.suppliers.andrey.path = [];
        if (clone.suppliers.mykola) clone.suppliers.mykola.path = [];
      }
      if (clone.dog) clone.dog.path = [];
      if (clone.electrician) clone.electrician.path = [];
      return { version: 6, nextUid: nextUid, savedAt: Date.now(), state: clone };
    },

    _applyLoadedPayload: function (parsed) {
      if (!parsed || (parsed.version != null && parsed.version < 4) || !parsed.state || !Array.isArray(parsed.state.crew)) return false;
      var self = this;
      nextUid = parsed.nextUid || 100;
      this.data = parsed.state;
      if (!this.data.fleetUpgrades || typeof this.data.fleetUpgrades !== 'object') {
        this.data.fleetUpgrades = { turbo: false, hydrolift: false, extraBays: false };
      }
      if (typeof this.data.mapZoom !== 'number') this.data.mapZoom = 1.0;
      if (this.data.currencyMode !== 'UAH' && this.data.currencyMode !== 'EUR') this.data.currencyMode = 'UAH';
      if (this.data.startMode !== 'scratch') this.data.startMode = 'full';
      if (!this.data.departments || typeof this.data.departments !== 'object') {
        this.data.departments = {};
        (CS.SCRATCH_DEPARTMENTS || []).forEach(function (d) {
          this.data.departments[d.id] = (this.data.startMode !== 'scratch');
        }, this);
      }
      if (!this.data.unlockedWarehouses) this.data.unlockedWarehouses = { wh4: false, wh5: false, wh6: false };
      if (!this.data.crewUpgrades || typeof this.data.crewUpgrades !== 'object') this.data.crewUpgrades = {};
      if (!this.data.crewSpecs || typeof this.data.crewSpecs !== 'object') this.data.crewSpecs = {};
      if (!this.data.staffTraining || typeof this.data.staffTraining !== 'object') this.data.staffTraining = {};
      if (!this.data.gadgetCooldowns || typeof this.data.gadgetCooldowns !== 'object') this.data.gadgetCooldowns = {};
      if (typeof this.data.salesBoostTimer !== 'number') this.data.salesBoostTimer = 0;
      if (!this.data.rackCustom || typeof this.data.rackCustom !== 'object') this.data.rackCustom = {};
      if (!Array.isArray(this.data.customRacks)) this.data.customRacks = [];
      if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
      if (typeof this.data.activeCrewAuto !== 'boolean') this.data.activeCrewAuto = false;
      if (!this.data.uiCollapsed) this.data.uiCollapsed = { orders: false, topRight: false, bottom: false };
      if (!Array.isArray(this.data.departing1ACs)) this.data.departing1ACs = [];
      if (this.data.returnArrival === undefined) this.data.returnArrival = null;
      if (!Array.isArray(this.data.vans)) this.data.vans = [];
      if (!this.data.ballistic || typeof this.data.ballistic !== 'object') {
        this.data.ballistic = {
          timer: 330 + Math.random() * 180,
          active: false,
          phase: 'NONE',
          phaseTimer: 0,
          x: 36 * T,
          y: 22 * T,
          shakePower: 0,
          flashAlpha: 0,
          fallingItem: null,
        };
      }
      if (typeof this.data.lastBallisticSmashWeek !== 'number') this.data.lastBallisticSmashWeek = -1;
      if (typeof this.data.isNightShift !== 'boolean') this.data.isNightShift = false;
      if (typeof this.data.nightShiftEnabled !== 'boolean') this.data.nightShiftEnabled = true;
      if (typeof this.data.skipDaySummary !== 'boolean') this.data.skipDaySummary = !!readPersistedSettings().skipDaySummary;
      if (typeof this.data.nightWarnedToday !== 'boolean') this.data.nightWarnedToday = false;
      if (typeof this.data.nightFade !== 'number') this.data.nightFade = this.data.isNightShift ? 1 : 0;
      if (this.data.career === undefined) this.data.career = null;
      if (typeof this.data.returnsProcessedToday !== 'number') this.data.returnsProcessedToday = 0;
      if (!Array.isArray(this.data.hiredStaff)) this.data.hiredStaff = [];
      this.data.hiredStaff.forEach(function (hs) {
        hs.carryingId = null;
        hs.cartId = null;
        hs.aiState = 'IDLE';
        hs.path = [];
        hs.targetItemId = null;
      });
      if (Array.isArray(this.data.carts)) {
        this.data.carts.forEach(function (c) {
          c.capacity = 15;
          c.claimedByNpc = null;
        });
      }
      if (!this.data.dog) this.data.dog = createWarehouseDog();
      this.data.dog.path = [];
      if (!Array.isArray(this.data.printers3d) || this.data.printers3d.length < 3) this.data.printers3d = createPrinters3d();
      if (this.data.ceo === undefined) this.data.ceo = null;
      if (!this.data.kuzmenkoBoss) this.data.kuzmenkoBoss = createKuzmenkoBoss();
      if (!this.data.proServiceCrew) this.data.proServiceCrew = createProServiceCrew();
      if (!this.data.kozlov) this.data.kozlov = createKozlov();
      if (!this.data.cateringVendor) this.data.cateringVendor = createCateringVendor();
      if (!this.data.electrician) this.data.electrician = createElectrician();
      this.data.electrician.path = [];
      if (typeof this.data.blackoutTimer !== 'number') this.data.blackoutTimer = 0;
      if (typeof this.data.kolobokFpvCount !== 'number') this.data.kolobokFpvCount = 0;
      if (typeof this.data.kolobokPavilionJobs !== 'number') this.data.kolobokPavilionJobs = 0;
      if (!this.data.patriotRobot) this.data.patriotRobot = createPatriotRobot();
      this.data.patriotRobot.active = !!(this.data.upgrades && this.data.upgrades.patriot_robot);
      this.data.patriotRobot.carryingId = null;
      this.data.patriotRobot.targetItemId = null;
      this.data.patriotRobot.aiState = 'IDLE';
      this.data.patriotRobot.path = [];
      if (typeof this.data.pavilionPassiveTimer !== 'number') this.data.pavilionPassiveTimer = 0;
      if (Array.isArray(this.data.testRoom1ACs)) {
        this.data.testRoom1ACs.forEach(function (ac) {
          if (typeof ac.talkCount !== 'number') ac.talkCount = 0;
          if (typeof ac.bonusGivenToday !== 'boolean') ac.bonusGivenToday = false;
          if (typeof ac.talkCooldown !== 'number') ac.talkCooldown = 0;
        });
      }
      if (Array.isArray(this.data.celebrities)) {
        this.data.celebrities.forEach(function (cel) {
          if (typeof cel.talkCount !== 'number') cel.talkCount = 0;
          if (typeof cel.bonusGivenToday !== 'boolean') cel.bonusGivenToday = false;
          if (typeof cel.talkCooldown !== 'number') cel.talkCooldown = 0;
        });
      }
      this.data.kozlov.carryingId = null;
      this.data.kozlov.targetItemId = null;
      this.data.kozlov.path = [];
      if (this.data.kozlov.aiState !== 'AWAY') {
        this.data.kozlov.aiState = this.data.kozlov.present ? 'IDLE' : 'AWAY';
      }
      if (!this.data.salesBuyer) this.data.salesBuyer = createSalesBuyer();
      this.data.salesBuyer.name = 'Миша (Перевозчик)';
      this.data.salesBuyer.roleTitle = 'Перевозчик для Кузьменко';
      if (!this.data.testRoom1ACs) this.data.testRoom1ACs = createTestRoom1ACs();
      if (!Array.isArray(this.data.cctvDisputes)) this.data.cctvDisputes = [];
      if (!Array.isArray(this.data.krasnozhonBadSales)) this.data.krasnozhonBadSales = [];
      this.data.salesBuyer.path = [];
      if (this.data.salesBuyer.aiState === 'AWAY' && this.data.salesBuyer.visitTimer > 12) {
        this.data.salesBuyer.visitTimer = 6;
      }
      this.data.proServiceCrew.forEach(function (pm) {
        pm.carryingId = null;
        pm.aiState = 'IDLE';
        pm.path = [];
        pm.targetItemId = null;
        if (typeof pm.earnedCompany !== 'number') pm.earnedCompany = 0;
        if (typeof pm.earnedPersonal !== 'number') pm.earnedPersonal = 0;
        var hSt = CS.Map && CS.Map.getStation(pm.homeStationId);
        if (hSt && CS.Map && CS.Map.isTileSolid(Math.floor(pm.x / T), Math.floor(pm.y / T))) {
          pm.x = hSt.interactTx * T + 8;
          pm.y = hSt.interactTy * T + 8;
        }
      });
      this.data.hiredStaff.forEach(function (hs) {
        if (typeof hs.earnedCompany !== 'number') hs.earnedCompany = 0;
        if (typeof hs.earnedPersonal !== 'number') hs.earnedPersonal = 0;
        if (typeof hs.toiletCooldown !== 'number') hs.toiletCooldown = 30 + Math.random() * 40;
        hs.isSittingToilet = false;
        if (CS.Map && CS.Map.isTileSolid(Math.floor(hs.x / T), Math.floor(hs.y / T))) {
          hs.x = 33 * T + 8;
          hs.y = 12 * T + 8;
        }
      });
      if (Array.isArray(this.data.equipment)) {
        this.data.equipment.forEach(function (eq) {
          eq.claimedByNpc = null;
          if (typeof eq.maxCharge === 'number' && eq.maxCharge < 84) {
            eq.maxCharge = 84;
            if (typeof eq.charge === 'number' && eq.charge > eq.maxCharge) eq.charge = eq.maxCharge;
          }
          if (eq.status === CS.STATUS.CARRIED) {
            var rack = CS.State.findRackForCategory(eq.category);
            eq.status = (rack && rack.type === 'CHARGER') ? CS.STATUS.CHARGING : CS.STATUS.SHELF;
            eq.stationId = rack ? rack.id : null;
          } else if (eq.stationId && CS.Map && CS.Map.getStation) {
            // Если техника лежала на скрытом стеллаже (напр. после старого бага в режиме «С нуля») — перекладываем на видимый!
            var curSt = CS.Map.getStation(eq.stationId);
            if (!curSt || !CS.Map.isStationVisible(curSt, self.data.upgrades || {})) {
              var visRack = CS.State.findRackForCategory(eq.category);
              if (visRack) {
                eq.stationId = visRack.id;
                eq.status = (visRack.type === 'CHARGER') ? CS.STATUS.CHARGING : CS.STATUS.SHELF;
              }
            }
          }
        });
      }
      this.data.crew.forEach(function (c) {
        var rDef = CS.CREW_ROSTER.find(function (r) { return r.id === c.id; });
        if (rDef) {
          c.name = rDef.name || c.name;
          c.gait = rDef.gait || 'normal';
          c.accessory = rDef.accessory || null;
          c.beard = !!rDef.beard;
          c.hasScooter = !!rDef.hasScooter;
          c.roleTitle = rDef.roleTitle || c.roleTitle;
          c.icon = rDef.icon || c.icon;
          c.speed = Math.max(c.speed || 0, rDef.speed || 96);
          c.habitText = rDef.habitText || '';
          c.idleLines = rDef.idleLines || [];
          // Если после перепланировки склада герой оказался внутри стены/стеллажа или за пределами новой карты — ставим на его пост!
          if (!CS.Map || c.x < T || c.y < 2 * T || c.x >= (CS.Map.W - 1) * T || c.y >= (CS.Map.H - 1) * T || CS.Map.isTileSolid(Math.floor(c.x / T), Math.floor(c.y / T))) {
            c.x = rDef.spawnTx * T + 8;
            c.y = rDef.spawnTy * T + 8;
          }
        }
        c.upgradeLevel = Math.max(1, Math.min(this.getCrewMaxLevel(), (this.data.crewUpgrades && this.data.crewUpgrades[c.id]) || c.upgradeLevel || 1));
        if (this.data.crewUpgrades) this.data.crewUpgrades[c.id] = c.upgradeLevel;
        if (typeof c.ridingGadgetScooter !== 'boolean') c.ridingGadgetScooter = false;
        if (typeof c.powerGripTimer !== 'number') c.powerGripTimer = 0;
        if (typeof c.leshaBoostTimer !== 'number') c.leshaBoostTimer = 0;
        if (typeof c.herniaLimpTimer !== 'number') c.herniaLimpTimer = 0;
        if (typeof c.herniaCooldown !== 'number') c.herniaCooldown = c.id === 'krasnozhon' ? 42 : 0;
        if (typeof c.coffeeSmokeCooldown !== 'number') c.coffeeSmokeCooldown = c.id === 'krasnozhon' ? 75 : 130;
        if (typeof c.toiletCooldown !== 'number') c.toiletCooldown = (c.id === 'vitya' || c.id === 'krasnozhon') ? 95 : (150 + Math.random() * 90);
        if (typeof c.toiletBuffTimer !== 'number') c.toiletBuffTimer = 0;
        c.isSittingToilet = false;
        c.carryingId = null;
        c.attachedCartId = null;
        c.isSmoking = false;
        c.socialTimer = 0;
        c.socialPartnerId = null;
        c.offDuty = !!c.offDuty;
        c.homeLeft = !!c.homeLeft;
        c.cartId = null;
        if (typeof c.earnedCompany !== 'number') c.earnedCompany = 0;
        if (typeof c.earnedPersonal !== 'number') c.earnedPersonal = 0;
        if (typeof c.salaryRaiseLevel !== 'number') c.salaryRaiseLevel = 0;
        if (typeof c.smokeBuffTimer !== 'number') c.smokeBuffTimer = 0;
        if (typeof c.idleHabitTimer !== 'number') c.idleHabitTimer = 10 + Math.random() * 14;
        if (typeof c.socialCooldown !== 'number') c.socialCooldown = 10;
        c.aiState = (c.id === this.data.activeCrewId) ? 'PLAYER' : (c.id === 'krasnozhon' ? 'ROAM' : 'IDLE');
        c.path = [];
      }, this);
      // Безопасно подтягиваем тележки в пределы новой карты 72×44
      if (Array.isArray(this.data.carts) && CS.Map) {
        this.data.carts.forEach(function (ct, ci) {
          if (ct.x < T || ct.y < 2 * T || ct.x >= (CS.Map.W - 2) * T || ct.y >= (CS.Map.H - 2) * T || CS.Map.isTileSolid(Math.floor(ct.x / T), Math.floor(ct.y / T))) {
            ct.x = (30 + ci * 3) * T + 8;
            ct.y = 17 * T + 8;
          }
        });
      }
      if (CS.CEO && CS.CEO.ensureState) CS.CEO.ensureState();
      if (CS.Orders && CS.Orders.resetSpawnClock) CS.Orders.resetSpawnClock();
      return true;
    },

    getCurrentSlotId: function () {
      return currentSlotId;
    },

    listSaveSlots: function () {
      var res = [];
      for (var i = 0; i < SLOT_DEFS.length; i++) {
        var def = SLOT_DEFS[i];
        var raw = null;
        try {
          raw = localStorage.getItem(slotKey(def.id));
          if (!raw && def.id === 'autosave') raw = localStorage.getItem(SAVE_KEY);
          if (!raw) {
            raw = nativeReadSlot(def.id);
            if (raw) {
              try { localStorage.setItem(slotKey(def.id), raw); } catch (e2) {}
            }
          }
        } catch (e) {}
        if (!raw) {
          res.push({ id: def.id, label: def.label, empty: true });
          continue;
        }
        try {
          var parsed = JSON.parse(raw);
          if (!parsed || !parsed.state) {
            res.push({ id: def.id, label: def.label, empty: true });
            continue;
          }
          var whName = null;
          if (parsed.state.ceo && parsed.state.ceo.activeWarehouseId && CS.CEO_WAREHOUSES) {
            var wh = CS.CEO_WAREHOUSES.find(function (w) { return w.id === parsed.state.ceo.activeWarehouseId; });
            if (wh) whName = wh.name;
          }
          res.push({
            id: def.id,
            label: def.label,
            empty: false,
            day: parsed.state.day || 1,
            money: parsed.state.money || 0,
            reputation: typeof parsed.state.reputation === 'number' ? parsed.state.reputation : 3.2,
            startMode: parsed.state.startMode || 'full',
            ceoWarehouse: whName,
            savedAtTs: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0,
            savedAt: parsed.savedAt ? formatSavedAt(parsed.savedAt) : 'ранее',
          });
        } catch (e) {
          res.push({ id: def.id, label: def.label, empty: true });
        }
      }
      return res;
    },

    hasAnySave: function () {
      var slots = this.listSaveSlots();
      for (var i = 0; i < slots.length; i++) {
        if (!slots[i].empty) return true;
      }
      return false;
    },

    getLatestSaveSlot: function () {
      var slots = this.listSaveSlots();
      var best = null;
      for (var i = 0; i < slots.length; i++) {
        if (slots[i].empty) continue;
        if (!best || (slots[i].savedAtTs || 0) > (best.savedAtTs || 0)) {
          best = slots[i];
        }
      }
      return best;
    },

    findFirstEmptySlot: function () {
      var slots = this.listSaveSlots();
      for (var i = 0; i < slots.length; i++) {
        if (slots[i].id !== 'autosave' && slots[i].empty) return slots[i].id;
      }
      return 'slot_1';
    },

    getSettings: function () {
      return readPersistedSettings();
    },

    saveSettings: function (partial) {
      var cur = readPersistedSettings();
      var next = {
        soundEnabled: partial && typeof partial.soundEnabled === 'boolean' ? partial.soundEnabled : cur.soundEnabled,
        masterVolume: partial && partial.masterVolume !== undefined ? clampPct(partial.masterVolume, cur.masterVolume) : cur.masterVolume,
        actionsVolume: partial && partial.actionsVolume !== undefined ? clampPct(partial.actionsVolume, cur.actionsVolume) : cur.actionsVolume,
        uiVolume: partial && partial.uiVolume !== undefined ? clampPct(partial.uiVolume, cur.uiVolume) : cur.uiVolume,
        alertsVolume: partial && partial.alertsVolume !== undefined ? clampPct(partial.alertsVolume, cur.alertsVolume) : cur.alertsVolume,
        footstepsEnabled: partial && typeof partial.footstepsEnabled === 'boolean' ? partial.footstepsEnabled : cur.footstepsEnabled,
        voicesEnabled: partial && typeof partial.voicesEnabled === 'boolean' ? partial.voicesEnabled : cur.voicesEnabled,
        currencyMode: partial && (partial.currencyMode === 'EUR' || partial.currencyMode === 'UAH') ? partial.currencyMode : cur.currencyMode,
        nightShiftEnabled: partial && typeof partial.nightShiftEnabled === 'boolean' ? partial.nightShiftEnabled : cur.nightShiftEnabled,
        skipDaySummary: partial && typeof partial.skipDaySummary === 'boolean' ? partial.skipDaySummary : cur.skipDaySummary,
        touchControls: partial && typeof partial.touchControls === 'boolean' ? partial.touchControls : cur.touchControls,
        mapZoom: (partial && typeof partial.mapZoom === 'number' && isFinite(partial.mapZoom)) ? Math.max(0.65, Math.min(1.6, partial.mapZoom)) : cur.mapZoom,
        language: partial && (partial.language === 'uk' || partial.language === 'en') ? partial.language : cur.language,
      };
      writePersistedSettings(next);
      if (this.data) {
        this.data.currencyMode = next.currencyMode;
        this.data.nightShiftEnabled = next.nightShiftEnabled;
        this.data.skipDaySummary = next.skipDaySummary;
        this.data.mapZoom = next.mapZoom;
        this.data.language = next.language;
      }
      if (CS.I18n && CS.I18n.getLang && CS.I18n.getLang() !== next.language) {
        CS.I18n.setLang(next.language, { persist: false });
      }
      if (CS.Audio) {
        if (CS.Audio.applyConfig) CS.Audio.applyConfig(next);
        if (CS.Audio.setEnabled) CS.Audio.setEnabled(next.soundEnabled);
      }
      return next;
    },

    saveToSlot: function (slotId) {
      if (!this.data) return false;
      var sid = slotId || currentSlotId || 'autosave';
      currentSlotId = sid;
      try {
        var payloadStr = JSON.stringify(this._serializeState());
        localStorage.setItem(slotKey(sid), payloadStr);
        localStorage.setItem(slotKey('autosave'), payloadStr);
        localStorage.setItem(SAVE_KEY, payloadStr);
        nativeWriteSlot(sid, payloadStr);
        if (sid !== 'autosave') nativeWriteSlot('autosave', payloadStr);
        return true;
      } catch (e) {
        console.error('[MOVIE SOLUTIONS saveToSlot]', e);
        return false;
      }
    },

    loadFromSlot: function (slotId) {
      var sid = slotId || 'autosave';
      try {
        var raw = localStorage.getItem(slotKey(sid));
        if (!raw && sid === 'autosave') raw = localStorage.getItem(SAVE_KEY);
        if (!raw) {
          raw = nativeReadSlot(sid);
          if (raw) {
            try { localStorage.setItem(slotKey(sid), raw); } catch (e2) {}
          }
        }
        if (!raw) return false;
        var parsed = JSON.parse(raw);
        if (this._applyLoadedPayload(parsed)) {
          currentSlotId = sid;
          if (CS.Orders && CS.Orders.ensureParkedFleet) CS.Orders.ensureParkedFleet();
          return true;
        }
        return false;
      } catch (e) {
        console.error('[MOVIE SOLUTIONS loadFromSlot]', e);
        return false;
      }
    },

    startNewGameInSlot: function (slotId, startMode) {
      currentSlotId = slotId || 'slot_1';
      this.data = createInitialState(startMode);
      if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
      this.assignItemsToRacks();
      if (CS.CEO && CS.CEO.ensureState) CS.CEO.ensureState();
      if (CS.Orders && CS.Orders.resetSpawnClock) CS.Orders.resetSpawnClock();
      this.saveToSlot(currentSlotId);
      return this.data;
    },

    deleteSlot: function (slotId) {
      var sid = slotId || 'autosave';
      try {
        localStorage.removeItem(slotKey(sid));
        if (sid === 'autosave') localStorage.removeItem(SAVE_KEY);
        nativeDeleteSlot(sid);
      } catch (e) {}
    },

    save: function () {
      if (!this.data) return;
      this.saveToSlot(currentSlotId || 'autosave');
    },

    load: function () {
      return this.loadFromSlot('autosave');
    },
  };
})(window.CinemaSim);
