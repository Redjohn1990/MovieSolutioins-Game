// ============================================================
// РЕЖИМ СЕО: СВОЙ СОБСТВЕННЫЙ СКЛАД (500 000 €+), 3 ЛОКАЦИИ,
// НАЙМ НОВЫХ ЛЮДЕЙ / ПЕРЕМАНИВАНИЕ ИЗ MOVIE SOLUTIONS, КОНТРАКТЫ И ВОЗВРАТ
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var UAH_PER_EUR = 45; // 1 € = 45 ₴ => 500 000 € = 22 500 000 ₴

  CS.CEO_WAREHOUSES = [
    {
      id: 'podil_indie',
      name: 'Поділ Indie Hub',
      priceEur: 40000,
      priceUah: 40000 * UAH_PER_EUR,
      icon: '🎬',
      incomeMult: 1.25,
      passiveEurPerMin: 350,
      slots: 6,
      desc: 'Стартовый бутиковый камерный рентал на Подоле (1.8 млн ₴). Реклама и клипы (+25% к контрактам).',
    },
    {
      id: 'obolon_base',
      name: 'Оболонь Cinema Base',
      priceEur: 150000,
      priceUah: 150000 * UAH_PER_EUR,
      icon: '🎥',
      incomeMult: 1.65,
      passiveEurPerMin: 1100,
      slots: 10,
      desc: 'Собственный кинокомплекс с 2 павильонами, тест-румами и цехом сервиса (6.75 млн ₴). Сериалы и полный метр (+65%).',
    },
    {
      id: 'kyiv_hollywood',
      name: 'Kyiv Hollywood Mega-Rental',
      priceEur: 450000,
      priceUah: 450000 * UAH_PER_EUR,
      icon: '🏆',
      incomeMult: 2.25,
      passiveEurPerMin: 2800,
      slots: 16,
      desc: 'Международный кинохаб уровня Netflix / Apple TV / HBO (20.25 млн ₴). Элитный парк ARRI/Cooke/Panther (×2.25)!',
    },
  ];

  // Новые сотрудники, которых можно нанять на рынке для своего склада
  CS.CEO_MARKET_STAFF = [
    { id: 'mkt_oleg',     name: 'Олег (Операц. директор)', role: 'Управление', hireEur: 6000,  bonusPct: 15, passiveEur: 180, icon: '📊', desc: 'Ускоряет контракты СЕО на +15% и приносит стабильный поток.' },
    { id: 'mkt_svetlana', name: 'Светлана (Финдиректор)',  role: 'Финансы',    hireEur: 8500,  bonusPct: 18, passiveEur: 260, icon: '💼', desc: 'Оптимизирует налоги и маржу (+18% к чеку контрактов).' },
    { id: 'mkt_bogdan',   name: 'Богдан (Шеф ARRI Service)', role: 'Сервис',   hireEur: 11000, bonusPct: 22, passiveEur: 320, icon: '🛠️', desc: 'Сертифицированный инженер ARRI — техника всегда готова к топ-проектам.' },
    { id: 'mkt_dasha',    name: 'Даша (Менеджер Netflix)', role: 'Продажи',    hireEur: 16000, bonusPct: 28, passiveEur: 480, icon: '🌟', desc: 'Приводит международные контракты и стриминги (+28% к доходу).' },
    { id: 'mkt_roman',    name: 'Роман (Мастер Cooke)',    role: 'Оптика',     hireEur: 9000,  bonusPct: 18, passiveEur: 240, icon: '🔭', desc: 'Юстирует винтажную оптику и анаморфоты для большого кино.' },
    { id: 'mkt_yura',     name: 'Юра (Шеф парка Долли)',   role: 'Грип/Долли', hireEur: 8000,  bonusPct: 16, passiveEur: 220, icon: '🛤️', desc: 'Управляет парком кранов, Долли и камервагенов.' },
  ];

  // Стратегические инвестиции СЕО
  CS.CEO_INVESTMENTS = [
    { id: 'inv_pr',      name: 'PR & Шоурил-кампания',        costEur: 15000,  passiveEur: 450,  icon: '📣', desc: 'Постоянный поток новых продакшенов (+450 €/цикл).' },
    { id: 'inv_arri',    name: 'Офиц. дилерство ARRI/Cooke',  costEur: 45000,  passiveEur: 1300, icon: '🎥', desc: 'Дилерские квоты новой техники (+1 300 €/цикл).' },
    { id: 'inv_lviv',    name: 'Филиал во Львове',            costEur: 85000,  passiveEur: 2500, icon: '🦁', desc: 'Вторая точка рентала на западе Украины (+2 500 €/цикл).' },
    { id: 'inv_warsaw',  name: 'Европейский хаб (Варшава)',   costEur: 160000, passiveEur: 4800, icon: '🌍', desc: 'Выход на рынок ЕС и международных студий (+4 800 €/цикл).' },
  ];

  var CONTRACT_TEMPLATES = [
    { title: 'Рекламная кампания (4 смены, ALEXA 35)',       baseEur: 2400,  durSec: 18, minTier: 0, minRep: 3.0, icon: '📺' },
    { title: 'Клип топ-звезды в Павильоне (Cooke + Dolly)',  baseEur: 3800,  durSec: 22, minTier: 0, minRep: 3.3, icon: '🎵' },
    { title: 'Сериал (блок 10 смен, 2 камерных пакета)',     baseEur: 6500,  durSec: 30, minTier: 0, minRep: 3.6, icon: '🎬' },
    { title: 'Международный копродакшен (Киев–Варшава)',     baseEur: 11500, durSec: 38, minTier: 1, minRep: 4.0, icon: '🌍' },
    { title: 'Netflix Original (полный парк + Film Crew)',   baseEur: 18500, durSec: 48, minTier: 2, minRep: 4.4, icon: '🏆' },
  ];

  function ensureCeoState() {
    var s = CS.State.data;
    if (!s) return null;
    if (!s.ceo) {
      s.ceo = {
        modeActive: false,
        ownedWarehouses: [],
        activeWarehouseId: null,
        hiredMarketIds: [],
        poachedCrewIds: [],
        investments: [],
        activeContracts: [],
        availableContracts: [],
        passiveAccumTimer: 0,
        totalCeoEarnedEur: 0,
      };
    }
    if (s.ceo.totalCeoEarnedEur === undefined) s.ceo.totalCeoEarnedEur = s.ceo.totalCeoEarnedUsd || 0;
    if (!s.ceo.availableContracts || s.ceo.availableContracts.length === 0) {
      refreshContracts(s.ceo);
    } else {
      // Миграция старых контрактов с rewardUsd -> rewardEur
      s.ceo.availableContracts.forEach(function (c) {
        if (c.rewardEur === undefined) c.rewardEur = c.rewardUsd || 15000;
      });
    }
    if (s.ceo.activeContracts) {
      s.ceo.activeContracts.forEach(function (c) {
        if (c.finalEur === undefined) c.finalEur = c.finalUsd || 15000;
      });
    }
    return s.ceo;
  }

  function getWarehouseDef(id) {
    return CS.CEO_WAREHOUSES.find(function (w) { return w.id === id; }) || null;
  }

  function getWarehouseTier(ceo) {
    if (!ceo || !ceo.activeWarehouseId) return 0;
    if (ceo.activeWarehouseId === 'kyiv_hollywood') return 2;
    if (ceo.activeWarehouseId === 'obolon_base') return 1;
    return 0;
  }

  function refreshContracts(ceo) {
    var tier = getWarehouseTier(ceo);
    var pool = CONTRACT_TEMPLATES.filter(function (c) { return c.minTier <= tier; });
    ceo.availableContracts = [];
    for (var i = 0; i < 3; i++) {
      var tpl = pool[Math.floor(Math.random() * pool.length)];
      var jitter = 0.9 + Math.random() * 0.25;
      ceo.availableContracts.push({
        id: CS.State.genId('ceoc'),
        title: tpl.title,
        icon: tpl.icon,
        rewardEur: Math.round(tpl.baseEur * jitter),
        durSec: tpl.durSec,
        minRep: tpl.minRep || 3.0,
      });
    }
  }

  function getIncomeMultiplier(ceo) {
    var wh = getWarehouseDef(ceo.activeWarehouseId);
    var mult = wh ? wh.incomeMult : 1.0;
    ceo.hiredMarketIds.forEach(function (id) {
      var m = CS.CEO_MARKET_STAFF.find(function (x) { return x.id === id; });
      if (m) mult += m.bonusPct / 100;
    });
    mult += ceo.poachedCrewIds.length * 0.15;
    return +mult.toFixed(2);
  }

  function getPassiveEurPerTick(ceo) {
    var wh = getWarehouseDef(ceo.activeWarehouseId);
    var total = wh ? wh.passiveEurPerMin : 0;
    ceo.hiredMarketIds.forEach(function (id) {
      var m = CS.CEO_MARKET_STAFF.find(function (x) { return x.id === id; });
      if (m) total += m.passiveEur;
    });
    total += ceo.poachedCrewIds.length * 650;
    ceo.investments.forEach(function (id) {
      var inv = CS.CEO_INVESTMENTS.find(function (x) { return x.id === id; });
      if (inv) total += inv.passiveEur;
    });
    return total;
  }

  CS.CEO = {
    UAH_PER_EUR: UAH_PER_EUR,

    ensureState: ensureCeoState,

    toEur: function (uah) {
      return Math.floor((uah || 0) / UAH_PER_EUR);
    },

    getSummary: function () {
      var ceo = ensureCeoState();
      if (!ceo) return null;
      return {
        ceo: ceo,
        activeWh: getWarehouseDef(ceo.activeWarehouseId),
        incomeMult: getIncomeMultiplier(ceo),
        passiveEur: getPassiveEurPerTick(ceo),
        moneyEur: this.toEur(CS.State.data.money),
      };
    },

    // Купить один из 3 собственных складов (от 500 000 €!)
    buyWarehouse: function (whId) {
      var s = CS.State.data;
      var ceo = ensureCeoState();
      var wh = getWarehouseDef(whId);
      if (!wh) return { ok: false, msg: 'Склад не найден' };
      if (ceo.ownedWarehouses.indexOf(whId) !== -1) {
        ceo.activeWarehouseId = whId;
        ceo.modeActive = true;
        refreshContracts(ceo);
        CS.Audio.click();
        return { ok: true, msg: 'Переключились в офис СЕО: ' + wh.name + '!' };
      }
      if (s.money < wh.priceUah) {
        return { ok: false, msg: 'Нужно ' + wh.priceEur.toLocaleString('ru-RU') + ' € (' + wh.priceUah.toLocaleString('ru-RU') + ' ₴)!' };
      }
      CS.State.addMoney(-wh.priceUah, 'purchasesExpense');
      ceo.ownedWarehouses.push(whId);
      ceo.activeWarehouseId = whId;
      ceo.modeActive = true;
      refreshContracts(ceo);
      CS.State.save();
      CS.Audio.cashRegister();
      CS.UI && CS.UI.toast('🏆 Поздравляем, СЕО! Вы купили собственный склад: ' + wh.name + '!', 'success');
      return { ok: true, msg: 'Куплен склад «' + wh.name + '»! Добро пожаловать в кресло СЕО!' };
    },

    // Нанять нового человека с рынка
    hireMarketStaff: function (staffId) {
      var s = CS.State.data;
      var ceo = ensureCeoState();
      var def = CS.CEO_MARKET_STAFF.find(function (x) { return x.id === staffId; });
      if (!def) return { ok: false, msg: 'Кандидат не найден' };
      if (ceo.hiredMarketIds.indexOf(staffId) !== -1) return { ok: false, msg: 'Уже в вашей компании!' };
      var costUah = def.hireEur * UAH_PER_EUR;
      if (s.money < costUah) return { ok: false, msg: 'Нужно ' + def.hireEur.toLocaleString('ru-RU') + ' € (' + costUah.toLocaleString('ru-RU') + ' ₴)!' };
      CS.State.addMoney(-costUah, 'purchasesExpense');
      ceo.hiredMarketIds.push(staffId);
      CS.Audio.cashRegister();
      return { ok: true, msg: 'Нанят в команду СЕО: ' + def.name + '!' };
    },

    // Забрать знакомого спеца со старого склада MOVIE SOLUTIONS к себе в новую компанию (реально уходит со склада!)
    poachFromOldWarehouse: function (crewId) {
      var s = CS.State.data;
      var ceo = ensureCeoState();
      var def = CS.CREW_ROSTER.find(function (c) { return c.id === crewId; });
      if (!def) return { ok: false, msg: 'Сотрудник не найден' };
      if (crewId === 'lesha') return { ok: false, msg: 'Лёша не может уйти — он единственный дежурный ночной смены!' };
      if (crewId === s.activeCrewId) return { ok: false, msg: 'Сначала переключитесь на другого героя, чтобы перевести ' + def.name + '!' };
      if (ceo.poachedCrewIds.indexOf(crewId) !== -1) return { ok: false, msg: def.name + ' уже работает в вашем филиале СЕО!' };
      var bonusEur = 6500;
      var costUah = bonusEur * UAH_PER_EUR;
      if (s.money < costUah) return { ok: false, msg: 'Нужно ' + bonusEur.toLocaleString('ru-RU') + ' € (' + costUah.toLocaleString('ru-RU') + ' ₴) подъёмных!' };
      CS.State.addMoney(-costUah, 'purchasesExpense');
      ceo.poachedCrewIds.push(crewId);
      // Реально уводим сотрудника со старой базы в новый филиал СЕО!
      var actor = CS.State.getCrewById(crewId);
      if (actor) {
        if (actor.carryingId) {
          var held = CS.State.getEquipmentById(actor.carryingId);
          if (held) {
            var rk = CS.State.findRackForCategory(held.category);
            held.stationId = rk ? rk.id : null;
            held.status = CS.STATUS.SHELF;
            held.claimedByNpc = null;
          }
          actor.carryingId = null;
        }
        actor.offDuty = true;
        actor.homeLeft = true;
        actor.statusText = 'Перешёл в филиал СЕО 🏆';
      }
      CS.Audio.cashRegister();
      return { ok: true, msg: '🔥 ' + def.name + ' ушёл со склада MOVIE SOLUTIONS в ваш филиал СЕО (+15% к контрактам)!' };
    },

    // Купить стратегическую инвестицию СЕО
    buyInvestment: function (invId) {
      var s = CS.State.data;
      var ceo = ensureCeoState();
      var inv = CS.CEO_INVESTMENTS.find(function (x) { return x.id === invId; });
      if (!inv) return { ok: false, msg: 'Инвестиция не найдена' };
      if (ceo.investments.indexOf(invId) !== -1) return { ok: false, msg: 'Уже запущено!' };
      var costUah = inv.costEur * UAH_PER_EUR;
      if (s.money < costUah) return { ok: false, msg: 'Нужно ' + inv.costEur.toLocaleString('ru-RU') + ' € (' + costUah.toLocaleString('ru-RU') + ' ₴)!' };
      CS.State.addMoney(-costUah, 'purchasesExpense');
      ceo.investments.push(invId);
      CS.Audio.cashRegister();
      return { ok: true, msg: '🚀 Запущено: ' + inv.name + ' (+' + inv.passiveEur.toLocaleString('ru-RU') + ' €/цикл)!' };
    },

    // Подписать крупный контракт СЕО (требует репутацию базы!)
    signContract: function (contractId) {
      var s = CS.State.data;
      var ceo = ensureCeoState();
      if (ceo.activeContracts.length >= 3) {
        return { ok: false, msg: 'Максимум 3 активных крупных контракта одновременно!' };
      }
      var idx = ceo.availableContracts.findIndex(function (c) { return c.id === contractId; });
      if (idx === -1) return { ok: false, msg: 'Контракт уже неактуален' };
      var cand = ceo.availableContracts[idx];
      var reqRep = cand.minRep || 3.0;
      if ((s.reputation || 0) < reqRep) {
        return { ok: false, msg: 'Для этого контракта нужна репутация склада ≥ ' + reqRep.toFixed(1) + ' ★ (сейчас ' + (s.reputation || 0).toFixed(1) + ' ★)!' };
      }
      var c = ceo.availableContracts.splice(idx, 1)[0];
      var mult = getIncomeMultiplier(ceo);
      c.finalEur = Math.round((c.rewardEur || c.rewardUsd || 2500) * mult);
      c.timer = c.durSec;
      ceo.activeContracts.push(c);
      if (ceo.availableContracts.length < 2) refreshContracts(ceo);
      CS.Audio.newOrder();
      return { ok: true, msg: '📝 Подписан контракт «' + c.title + '» (' + c.finalEur.toLocaleString('ru-RU') + ' €)!' };
    },

    enterCeoMode: function () {
      var ceo = ensureCeoState();
      if (!ceo.activeWarehouseId) {
        CS.UI && CS.UI.toast('Сначала купите стартовый склад (от 40 000 € / 1.8 млн ₴)!', 'warn');
        return false;
      }
      ceo.modeActive = true;
      CS.State.toggleActiveCrewAuto(true);
      CS.Audio.click();
      return true;
    },

    returnToOldWarehouse: function () {
      var ceo = ensureCeoState();
      ceo.modeActive = false;
      CS.State.toggleActiveCrewAuto(false);
      CS.Audio.click();
      CS.UI && CS.UI.toast('🔧 Вы вернулись на старый склад MOVIE SOLUTIONS! Зарабатывайте на лучший склад и технику (ваш офис СЕО продолжает приносить доход!).', 'info');
      return true;
    },

    update: function (dt) {
      var s = CS.State.data;
      if (!s || s.paused || s.dayOver) return;
      var ceo = ensureCeoState();
      if (!ceo.activeWarehouseId) return;

      var realDt = dt * s.speedMultiplier;

      for (var i = ceo.activeContracts.length - 1; i >= 0; i--) {
        var c = ceo.activeContracts[i];
        c.timer -= realDt;
        if (c.timer <= 0) {
          var eur = c.finalEur || c.finalUsd || 15000;
          var uah = eur * UAH_PER_EUR;
          CS.State.addMoney(uah, 'rentalIncome');
          ceo.totalCeoEarnedEur += eur;
          ceo.activeContracts.splice(i, 1);
          CS.Audio.cashRegister();
          CS.State.pushRadio('Офис СЕО', '💰 Контракт выполнен: ' + c.title + ' (+' + eur.toLocaleString('ru-RU') + ' € / ' + uah.toLocaleString('ru-RU') + ' ₴)', 'ok');
          CS.UI && CS.UI.toast('💰 СЕО Контракт завершён: +' + eur.toLocaleString('ru-RU') + ' € (' + uah.toLocaleString('ru-RU') + ' ₴)!', 'success');
        }
      }

      ceo.passiveAccumTimer += realDt;
      if (ceo.passiveAccumTimer >= 45) {
        ceo.passiveAccumTimer = 0;
        var pEur = getPassiveEurPerTick(ceo);
        if (pEur > 0) {
          var pUah = pEur * UAH_PER_EUR;
          CS.State.addMoney(pUah, 'rentalIncome');
          ceo.totalCeoEarnedEur += pEur;
          CS.State.pushRadio('Офис СЕО', '📈 Пассивный доход собственного склада: +' + pEur.toLocaleString('ru-RU') + ' € (' + pUah.toLocaleString('ru-RU') + ' ₴)', 'ok');
        }
      }
    },
  };
})(window.CinemaSim);
