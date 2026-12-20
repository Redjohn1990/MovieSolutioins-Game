// ============================================================
// АВТОНОМНЫЙ ИИ v4 — MOVIE SOLUTIONS RENTAL:
// 10 ГЕРОЕВ С УНИКАЛЬНЫМИ ПЕРКАМИ, РЕАЛЬНАЯ ИНСПЕКЦИЯ ЧАБАННОГО,
// СПАСЕНИЕ CODEX, НЕДОВОЗЫ, ГЕНЕРАТОР, 2-ЭТАПНЫЕ ТЕСТ-КОМНАТЫ
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var T = CS.TILE_SIZE;
  var aStarBudget = 24; // Бюджет A* за кадр (+ кэш путей в CS.Map) — без прохода сквозь стены!

  var KRASNOZHON_YELLS = [
    'Нужна техника на продажу! Всё пропало!',
    'Кузьменко звонит! Всё пропало!',
    'Срочно на продажу, клиент горит!',
    'Отдайте камеру на продажу! Всё пропало!',
  ];

  function say(actor, text, dur) {
    actor.speech = text;
    actor.speechTimer = dur || 3.4;
    if (CS.Audio && CS.Audio.voiceBlip) {
      var role = 'staff';
      var s = CS.State && CS.State.data;
      if (s && s.kuzmenkoBoss && actor === s.kuzmenkoBoss) role = 'kuzmenko';
      else if (actor.id === 'vitya' || (s && s.chabannyi && actor === s.chabannyi)) role = 'boss';
      else if (actor.id === 'krasnozhon') role = 'panic';
      else if (actor.isCelebrity || actor.orderId) role = 'vip';
      CS.Audio.voiceBlip(role);
    }
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function getStationPos(stationId) {
    var st = CS.Map.getStation(stationId);
    if (!st) return null;
    return { tx: st.interactTx, ty: st.interactTy };
  }

  function findFreeStation(type) {
    var list = CS.Map.stations.filter(function (st) { return st.type === type; });
    for (var i = 0; i < list.length; i++) {
      if (CS.State.getItemsOnStation(list[i].id).length < list[i].capacity) return list[i];
    }
    return null;
  }

  function releaseClaim(actor) {
    if (actor.targetItemId) {
      var eq = CS.State.getEquipmentById(actor.targetItemId);
      if (eq && eq.claimedByNpc === actor.id) eq.claimedByNpc = null;
    }
    actor.targetItemId = null;
    actor.targetStationId = null;
    actor.workTimer = 0;
    actor.workDuration = 0;
  }

  function moveAlongPath(actor, speed, dt) {
    if (!actor.path || actor.path.length === 0) return true;
    var next = actor.path[0];
    var tx = next.tx * T + T / 2;
    var ty = next.ty * T + T / 2;
    var dx = tx - actor.x;
    var dy = ty - actor.y;
    var dist = Math.hypot(dx, dy);

    if (dist < 2.5) {
      actor.x = tx;
      actor.y = ty;
      actor.path.shift();
      return actor.path.length === 0;
    }

    var step = speed * dt;
    actor.x += (dx / dist) * Math.min(step, dist);
    actor.y += (dy / dist) * Math.min(step, dist);
    actor.walkFrame += dt * (speed / 10);
    if (actor.hasScooter && actor.aiState !== 'TOILET_USE' && Math.random() < 0.22 && CS.Player) {
      if (Math.random() < 0.14 && CS.Audio && CS.Audio.scooterZip) CS.Audio.scooterZip();
      CS.Player.spawnParticles(actor.x, actor.y - 2, '#38bdf8', 1);
    }

    if (Math.abs(dx) > Math.abs(dy)) actor.facing = dx > 0 ? 'right' : 'left';
    else actor.facing = dy > 0 ? 'down' : 'up';
    return false;
  }

  // ==================== ТУАЛЕТ MOVIE SOLUTIONS: ПИССУАРЫ (ПО-МАЛЕНЬКОМУ) И КАБИНКИ-УНИТАЗЫ (ПО-БОЛЬШОМУ) ====================
  function findFreeToiletStation(preferSit) {
    var s = CS.State.data;
    if (!s || !CS.Map || !CS.Map.stations) return null;
    var allActors = [].concat(s.crew || [], s.hiredStaff || []);
    var primaryType = preferSit ? 'TOILET' : 'URINAL';
    var secondaryType = preferSit ? 'URINAL' : 'TOILET';

    function pickType(tName) {
      var list = CS.Map.stations.filter(function (st) { return st.type === tName; });
      for (var i = 0; i < list.length; i++) {
        var st = list[i];
        var busy = allActors.some(function (a) {
          return (a.aiState === 'GO_TOILET' || a.aiState === 'TOILET_USE') && a.targetStationId === st.id;
        });
        if (!busy) return st;
      }
      return null;
    }
    return pickType(primaryType) || pickType(secondaryType);
  }

  function tryStartToiletTrip(actor, realDt) {
    if (!actor || actor.carryingId || actor.cartId) return false;
    var s = CS.State.data;
    var isBossSitter = (actor.id === 'vitya' || actor.id === 'krasnozhon');
    if (typeof actor.toiletCooldown !== 'number') {
      actor.toiletCooldown = isBossSitter ? (95 + Math.random() * 55) : (150 + Math.random() * 90);
    }
    actor.toiletCooldown -= realDt;
    if (actor.toiletCooldown > 0) return false;

    // Не бросаем склад во время аврала (3+ активных заказов), кроме редких побегов Вити/Красножона
    var activeCnt = s && s.orders ? s.orders.filter(function (o) { return o.status === 'ACTIVE'; }).length : 0;
    if (activeCnt >= 3 && (!isBossSitter || Math.random() > 0.25)) {
      actor.toiletCooldown = 35;
      return false;
    }

    // Витя и Красножон 82% сидят по-большому на унитазе; остальные кладовщики 65% бегают в писсуар, 35% на унитаз!
    var wantSit = isBossSitter ? (Math.random() < 0.82) : (Math.random() < 0.35);
    var st = findFreeToiletStation(wantSit);
    if (!st) {
      actor.toiletCooldown = 25;
      return false;
    }
    releaseClaim(actor);
    actor.targetStationId = st.id;
    actor.toiletType = st.type;
    actor.aiState = 'GO_TOILET';
    actor.isSittingToilet = false;
    if (st.type === 'TOILET') {
      actor.statusText = 'Бежит в туалет (кабинка WC 🚽)';
      if (actor.id === 'vitya') say(actor, 'Хлопці, я в туалет на хвилинку — дивлюсь CCTV з телефону! 🚽📱', 3.4);
      else if (actor.id === 'krasnozhon') say(actor, 'Ой, живіт і грижа прихопили — біжу в кабінку! 🚽😖', 3.4);
      else say(actor, pick(['Ой, приперло! Біжу в туалет! 🚽', 'На пару хвилин у WC, не губіть! 🚽']), 2.6);
    } else {
      actor.statusText = 'Бежит в писсуар (по-маленькому 💧)';
      say(actor, pick(['На секунду в пісуар! 💧', 'Піду віділлю — і зразу на склад! 💧']), 2.4);
    }
    goToStation(actor, st.id);
    return true;
  }

  function goToStation(actor, stationId) {
    var pos = getStationPos(stationId);
    if (!pos) { actor.path = []; return; }
    if (aStarBudget > 0) {
      aStarBudget--;
      actor.path = CS.Map.findPath(actor.x / T, actor.y / T, pos.tx, pos.ty);
    } else {
      // Если бюджет A* на этот кадр исчерпан — ждём доли секунды и строим честный путь (никакого прохода сквозь стены!)
      actor.path = [];
      actor.workTimer = Math.max(actor.workTimer || 0, 0.12);
    }
  }

  // ==================== ПОСТАВЩИКИ: АНДРЕЙ ПЕТРОВИЧ И МИКОЛА ====================
  function triggerSuppliersDelivery(isWeekly) {
    var s = CS.State.data;
    var sup = s.suppliers;
    if (!sup || sup.pendingCatalogIds.length === 0) return;
    if (sup.present) return;

    sup.present = true;
    sup.state = 'ARRIVING';
    sup.isWeeklyGift = !!isWeekly;
    sup.andrey.x = 32 * T + 8; sup.andrey.y = 21 * T + 8;
    sup.mykola.x = 34 * T + 8; sup.mykola.y = 21 * T + 8;
    sup.mykola.carryingNewBox = true;

    say(sup.andrey, isWeekly ? 'Щотижнева поставка нової техніки!' : 'Привезли куплену техніку!', 4.0);
    say(sup.mykola, 'Несу коробки до столу Віті!', 3.8);

    var deskPos = getStationPos('office_pc') || { tx: 44, ty: 6 };
    sup.andrey.path = CS.Map.findPath(32, 21, deskPos.tx, deskPos.ty);
    sup.mykola.path = CS.Map.findPath(34, 21, deskPos.tx + 1, deskPos.ty);

    CS.UI && CS.UI.toast('🚚 Андрей Петрович и Микола принесли новую технику в кабинет Вити!', 'success');
  }

  function acceptSuppliersDelivery() {
    var s = CS.State.data;
    var sup = s.suppliers;
    if (!sup || sup.state !== 'WAITING_VITIA') return false;

    var addedNames = [];
    while (sup.pendingCatalogIds.length > 0) {
      var cid = sup.pendingCatalogIds.shift();
      var rack = CS.State.findRackForCategory((CS.CATALOG_MAP[cid] || {}).category || 'CAMERA');
      var item = CS.State.createEquipmentItem(cid, {
        stationId: rack ? rack.id : null,
        status: (rack && rack.type === 'CHARGER') ? CS.STATUS.CHARGING : CS.STATUS.SHELF,
      });
      if (item) {
        s.equipment.push(item);
        addedNames.push(item.shortName);
      }
    }

    sup.mykola.carryingNewBox = false;
    sup.state = 'LEAVING';
    say(sup.andrey, 'Вітя, дякуємо! До наступного тижня!', 3.2);
    say(sup.mykola, 'Гарних зйомок, хлопці!', 3.0);
    sup.andrey.path = CS.Map.findPath(sup.andrey.x / T, sup.andrey.y / T, 32, 21);
    sup.mykola.path = CS.Map.findPath(sup.mykola.x / T, sup.mykola.y / T, 34, 21);

    var vitya = CS.State.getCrewById('vitya');
    if (vitya) say(vitya, 'Прийняв: ' + addedNames.join(', ') + '!', 3.2);

    CS.Audio.prepDone();
    CS.State.pushRadio('Витя', 'Принял на баланс новую технику: ' + addedNames.join(', ') + '!', 'ok');
    CS.UI && CS.UI.toast('✅ Витя принял новую технику: ' + addedNames.join(', ') + '!', 'success');
    return true;
  }

  function updateSuppliers(realDt) {
    var s = CS.State.data;
    var sup = s.suppliers;
    if (!sup || !sup.present) return;

    [sup.andrey, sup.mykola].forEach(function (a) {
      if (a.speechTimer > 0) { a.speechTimer -= realDt; if (a.speechTimer <= 0) a.speech = null; }
    });

    var spd = 48;
    if (sup.state === 'ARRIVING') {
      var d1 = moveAlongPath(sup.andrey, spd, realDt);
      var d2 = moveAlongPath(sup.mykola, spd, realDt);
      if (d1 && d2) {
        sup.state = 'WAITING_VITIA';
        say(sup.andrey, 'Вітя, приймай нову техніку на столі!', 5.0);
      }
    } else if (sup.state === 'LEAVING') {
      var l1 = moveAlongPath(sup.andrey, spd, realDt);
      var l2 = moveAlongPath(sup.mykola, spd, realDt);
      if (l1 && l2) {
        sup.present = false;
        sup.state = 'AWAY';
      }
    }
  }

  // ==================== МЕХАНИК РАЗГРУЗКИ НА РАМПЕ ====================
  function updateRampMechanic(realDt) {
    var s = CS.State.data;
    var mech = s.rampMechanic;
    if (!mech) return;
    if (mech.speechTimer > 0) { mech.speechTimer -= realDt; if (mech.speechTimer <= 0) mech.speech = null; }

    var unloading = s.equipment.filter(function (eq) { return eq.status === CS.STATUS.UNLOADING; });
    if (unloading.length === 0) return;

    // Чем больше очередь на разгрузку, тем быстрее работает бригада (иначе техника копится в статусе UNLOADING и выпадает из оборота)
    var boost = Math.min(6, 1 + Math.floor(unloading.length / 4));
    var batch = Math.min(unloading.length, 1 + Math.floor(unloading.length / 6));
    for (var ui = 0; ui < batch; ui++) {
      var first = unloading[ui];
      first.unloadTimer -= realDt * boost;
      if (first.unloadTimer <= 0) {
        first.status = CS.STATUS.RETURNED;
        if (ui === 0) say(mech, 'Вивантажив ' + first.shortName + ' зі Starwagen!', 2.5);
        CS.Audio.placeCase();
      }
    }
  }

  // ==================== УКРАИНСКИЕ АКТЁРЫ И МУЗЫКАНТЫ В ПАВИЛЬОНЕ ====================
  function updateCelebrities(realDt) {
    var s = CS.State.data;
    if (!s.celebrities) return;

    s.celebrities.forEach(function (cel) {
      if (cel.speechTimer > 0) { cel.speechTimer -= realDt; if (cel.speechTimer <= 0) cel.speech = null; }

      cel.talkTimer -= realDt;
      if (cel.talkTimer <= 0) {
        cel.talkTimer = 10 + Math.random() * 14;
        say(cel, pick(cel.lines), 3.2);
      }

      var dx = cel.targetX - cel.x;
      var dy = cel.targetY - cel.y;
      var dist = Math.hypot(dx, dy);
      if (dist > 2) {
        var spd = 22;
        cel.x += (dx / dist) * Math.min(spd * realDt, dist);
        cel.y += (dy / dist) * Math.min(spd * realDt, dist);
        cel.walkFrame += realDt * 4;
        cel.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      } else {
        cel.walkFrame = 0;
        cel.moveTimer -= realDt;
        if (cel.moveTimer <= 0) {
          cel.moveTimer = 3.5 + Math.random() * 5.0;
          var nx = Math.max(2, Math.min(23, cel.homeTx + Math.floor(Math.random() * 5) - 2));
          var ny = Math.max(26, Math.min(31, cel.homeTy + Math.floor(Math.random() * 3) - 1));
          cel.targetX = nx * T + 8;
          cel.targetY = ny * T + 8;
        }
      }
    });
  }

  // ==================== ПОСТОЯННЫЕ 1AC В 3 ОТДЕЛЬНЫХ ТЕСТ-КОМНАТАХ ====================
  function updateTestRoom1ACs(realDt) {
    var s = CS.State.data;
    if (!s.testRoom1ACs) return;

    s.testRoom1ACs.forEach(function (ac) {
      if (ac.speechTimer > 0) { ac.speechTimer -= realDt; if (ac.speechTimer <= 0) ac.speech = null; }

      ac.talkTimer -= realDt;
      if (ac.talkTimer <= 0) {
        ac.talkTimer = 8 + Math.random() * 11;
        say(ac, pick(ac.lines), 3.4);
        if (CS.Player) {
          CS.Player.spawnParticles(ac.x, ac.y + 8, '#38bdf8', 3);
        }
      }

      var dx = ac.targetX - ac.x;
      var dy = ac.targetY - ac.y;
      var dist = Math.hypot(dx, dy);
      if (dist > 2) {
        var spd = 24;
        ac.x += (dx / dist) * Math.min(spd * realDt, dist);
        ac.y += (dy / dist) * Math.min(spd * realDt, dist);
        ac.walkFrame += realDt * 4.5;
        ac.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
      } else {
        ac.walkFrame = 0;
        ac.facing = 'down'; // Ковыряет камеру на тестовом столе перед собой!
        ac.moveTimer -= realDt;
        if (ac.moveTimer <= 0) {
          ac.moveTimer = 3.0 + Math.random() * 4.5;
          var nx = ac.homeTx + Math.floor(Math.random() * 3) - 1;
          var ny = ac.homeTy;
          ac.targetX = nx * T + 8;
          ac.targetY = ny * T + 8;
        }
      }
    });
  }

  // ==================== ВИТЯ (ЗАВСКЛАДА): КАМЕРЫ CCTV + ОРЁТ ЧТОБЫ СОБИРАЛИ БЫСТРЕЕ! ====================
  var VITYA_RUSLAN_PHRASE = 'При Руслані такої хуйні не було';
  var MISHA_DED_PHRASE = 'Шо ти Дед';
  var ELECTRICIAN_BLACKOUT_LINE = 'ОТКЛЮЧАЙТЕ КОНДИЦИОНЕРЫ! МЫ НА ГЕНЕРАТОРЕ!';
  var ELECTRICIAN_RESTORE_LINE = 'СВЕТ ДАЛИ! Можно включать кондиционеры, переходим на сеть!';

  var VITYA_HURRY_LINES = [
    'ХЛОПЦІ, ШВИДШЕ ЗБИРАЙТЕ! Starwagen вже під рампою!',
    'При Руслані такої хуйні не було! Збірку прискорили!!',
    'Антон, Діма, Женя — бігом! Ще купа замовлень на виїзд!',
    'Колобок, Міша, Льоша — не спимо! Перевірка стоїть!',
    'Хто це так повільно крутить?! Збірку прискорили +40%!!',
  ];

  var LESHA_NIGHT_CHILL_LINES = [
    'Фух, розлігся на ліжку! Фільм включив, пивко відкрив — кайф! 🍺🎬',
    'Ах, який фільм! Хай батареї самі заряджаються... 🍺📺',
    'Пшшш! 🍺 Ще серію подивлюсь і можна спати до 08:00!',
    'Як добре, що вночі не треба бігати зі стелажами! 😴🍺',
  ];

  var ALEX_DED_COMEBACKS = [
    'Сам ти дід, на самокаті ганяєш! 🔬',
    'Не заважай юстирувати Cooke, малий! 🔭',
    'Ще раз скажеш Дед — сам FFD крутити будеш! 😤',
    'Зараз лінзою запущу, самокатчик! 😎',
  ];

  function triggerVityaHurry(fromPlayer) {
    var s = CS.State.data;
    if (s.vityaHurryCooldown > 0) {
      if (fromPlayer) {
        CS.Audio.error();
        CS.UI && CS.UI.toast('Витя переводит дух (' + Math.ceil(s.vityaHurryCooldown) + 'с до следующего крика)', 'warn');
      }
      return false;
    }
    var vitya = CS.State.getCrewById('vitya');
    s.vityaHurryTimer = 18.0;
    s.vityaHurryCooldown = 34.0;
    var line = pick(VITYA_HURRY_LINES);
    if (vitya) say(vitya, line, 4.0);
    if (CS.Audio && CS.Audio.megaphoneYell) CS.Audio.megaphoneYell();
    else CS.Audio.eventAlert();
    CS.State.pushRadio('👔 Витя (ОРЁТ!)', line, 'warn');
    CS.UI && CS.UI.toast('📢 Витя ускорил весь склад на +40% (18 сек)!', 'success');
    return true;
  }

  function checkCctvCameras(fromPlayer) {
    var s = CS.State.data;
    var vitya = CS.State.getCrewById('vitya');
    if (s.cctvDisputes && s.cctvDisputes.length > 0) {
      var disp = s.cctvDisputes.shift();
      CS.State.addMoney(disp.bonus, 'compensationIncome', vitya ? vitya.x : 420, (vitya ? vitya.y : 120) - 16);
      CS.State.changeReputation(0.35, vitya ? vitya.x : 420, (vitya ? vitya.y : 120) - 24);
      CS.Audio.cashRegister();
      if (vitya) say(vitya, 'По камерах CCTV видно — ' + disp.itemName + ' видали цілою! +' + disp.bonus.toLocaleString('ru-RU') + ' ₴!', 4.2);
      CS.State.pushRadio('📹 Витя CCTV', 'Доказал по камерам выдачи: ' + disp.itemName + ' уехала целой! Клиент платит +' + disp.bonus.toLocaleString('ru-RU') + ' ₴!', 'ok');
      CS.UI && CS.UI.toast('📹 CCTV доказало целостность выдачи ' + disp.itemName + '! +' + disp.bonus.toLocaleString('ru-RU') + ' ₴!', 'success');
      return true;
    }
    if (fromPlayer) {
      if (vitya) say(vitya, 'Дивлюсь камери на рампі — всі видачі чисті і цілі!', 3.2);
      CS.Audio.click();
      CS.UI && CS.UI.toast('📹 По камерам CCTV на выдаче всё чисто — спорных случаев пока нет!', 'info');
    }
    return false;
  }

  // ==================== ЗАДАЧИ АВТОНОМНЫХ ЧЛЕНОВ КОМАНДЫ ====================
  function assignCrewTask(actor) {
    var s = CS.State.data;
    var items = s.equipment;

    // Если в руках остался предмет после переключения игрока
    if (actor.carryingId) {
      var held = CS.State.getEquipmentById(actor.carryingId);
      if (!held) { actor.carryingId = null; return; }
      if (held.codexUnbacked || held.defects.indexOf('missing_acc') !== -1) {
        actor.targetItemId = held.id;
        actor.targetStationId = 'office_pc';
        actor.aiState = 'GO_DELIVER';
        actor.statusText = 'Несёт ' + held.shortName + ' к столу Вити';
        goToStation(actor, 'office_pc');
        return;
      }
      var ordForHeld = CS.Orders.findActiveOrderNeeding(held.catalogId);
      if (held.prepped && ordForHeld) {
        actor.targetItemId = held.id;
        actor.targetStationId = ordForHeld.targetStationId;
        actor.aiState = 'GO_DELIVER';
        actor.statusText = 'Несёт ' + held.shortName + ' (' + ordForHeld.targetLabel + ')';
        goToStation(actor, ordForHeld.targetStationId);
        return;
      }
      var homeRack = CS.State.findRackForCategory(held.category);
      if (homeRack) {
        actor.targetItemId = held.id;
        actor.targetStationId = homeRack.id;
        actor.aiState = 'GO_DELIVER';
        actor.statusText = 'Убирает ' + held.shortName + ' на полку';
        goToStation(actor, homeRack.id);
        return;
      }
    }

    // 1. ВИТЯ (ЗАВСКЛАДА) — поставки, недовозы, КАМЕРЫ CCTV и КРИКИ ЧТОБЫ СОБИРАЛИ БЫСТРЕЕ!
    if (actor.role === 'MANAGER') {
      if (s.suppliers.state === 'WAITING_VITIA') {
        actor.targetStationId = 'office_pc';
        actor.aiState = 'ACCEPT_DELIVERY';
        actor.statusText = 'Принимает поставку!';
        goToStation(actor, 'office_pc');
        return;
      }

      // Если есть спор по камерам видеонаблюдения — Витя бежит за стол смотреть CCTV!
      if (s.cctvDisputes && s.cctvDisputes.length > 0) {
        actor.targetStationId = 'office_pc';
        actor.aiState = 'CCTV_CHECK';
        actor.statusText = 'Смотрит камеры CCTV (проверяет выдачу!)';
        goToStation(actor, 'office_pc');
        return;
      }

      // Недовоз мелочёвки (missing_acc): Витя НЕ уносит кейс со склада! Он звонит клиенту со своего ноутбука!
      var missEq = items.find(function (eq) {
        return eq.stationId && eq.status !== CS.STATUS.UNLOADING &&
          eq.status !== CS.STATUS.TESTING && eq.status !== CS.STATUS.FOR_SALE && eq.defects.indexOf('missing_acc') !== -1;
      });
      if (missEq) {
        actor.targetItemId = missEq.id;
        actor.targetStationId = 'office_pc';
        actor.aiState = 'CALL_MISSING_ACC';
        actor.statusText = 'Звонит клиенту по недовозу: ' + (missEq.missingAccName || missEq.shortName);
        goToStation(actor, 'office_pc');
        return;
      }

      // Если много активных заказов и Витя готов орать — бежит в коридор ускорять сборку!
      var activeOrdersCnt = s.orders.filter(function (o) { return o.status === 'ACTIVE'; }).length;
      if (activeOrdersCnt >= 2 && s.vityaHurryCooldown <= 0) {
        actor.aiState = 'GO_YELL_HURRY';
        actor.statusText = 'Идёт подгонять команду сборки!';
        actor.path = CS.Map.findPath(actor.x / T, actor.y / T, 33, 14);
        return;
      }

      // По умолчанию Витя проверяет камеры видеонаблюдения у своего стола!
      var deskPosV = getStationPos('office_pc') || { tx: 44, ty: 6 };
      var distDesk = Math.hypot(actor.x - (deskPosV.tx * T + 8), actor.y - (deskPosV.ty * T + 8));
      if (distDesk > 20) {
        actor.aiState = 'GO_CCTV_POST';
        actor.statusText = 'Идёт к мониторам камер CCTV';
        goToStation(actor, 'office_pc');
      } else {
        actor.facing = 'up';
        actor.statusText = 'Смотрит камеры CCTV (контроль выдач)';
        if (Math.random() < 0.14) say(actor, 'Дивлюсь камери — чи цілу техніку видали...', 3.2);
      }
      return;
    }

    // 2. АЛЕКСАНДР И НАНЯТЫЕ ОПТИКИ (КАБИНЕТЫ ОПТИКИ #1 И #2)
    if (actor.role === 'OPTICIAN') {
      var optTables = CS.Map.stations.filter(function (st) { return st.type === 'OPTICS'; });
      // Сначала проверяем, есть ли уже готовый чистый объектив на столах оптики -> отнести на склад
      for (var oi = 0; oi < optTables.length; oi++) {
        var oItems = CS.State.getItemsOnStation(optTables[oi].id);
        var doneLens = oItems.find(function (e) {
          return !e.claimedByNpc && e.prepped && e.inspectedReturn && e.defects.length === 0;
        });
        if (doneLens) {
          var dropSt = CS.Map.getStation('warehouse1_drop');
          var dropDest = (dropSt && CS.State.getItemsOnStation(dropSt.id).length < dropSt.capacity)
            ? dropSt
            : CS.State.findRackForCategory('LENS');
          if (dropDest) {
            doneLens.claimedByNpc = actor.id;
            actor.targetItemId = doneLens.id;
            actor.targetStationId = dropDest.id;
            actor.aiState = 'GO_PICKUP';
            actor.statusText = 'Несёт чистую оптику на Склад №1';
            if (actor.id === 'alexander') say(actor, 'Чисто! Несу на Склад 1 хлопцям на рознос.', 2.6);
            goToStation(actor, optTables[oi].id);
            return;
          }
        }
        var workLens = oItems.find(function (e) {
          return !e.claimedByNpc && (!e.prepped || !e.inspectedReturn || e.defects.length > 0);
        });
        if (workLens) {
          workLens.claimedByNpc = actor.id;
          actor.targetItemId = workLens.id;
          actor.targetStationId = optTables[oi].id;
          actor.aiState = 'GO_WORK';
          actor.statusText = 'Юстирует оптику (PRO Service)';
          goToStation(actor, optTables[oi].id);
          return;
        }
      }

      var freeOpt = findFreeStation('OPTICS');
      if (freeOpt) {
        var lensJob = items.find(function (eq) {
          if (eq.category !== 'LENS' || eq.claimedByNpc || !eq.stationId) return false;
          if (eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
          if (eq.defects.indexOf('missing_acc') !== -1) return false;
          if (eq.status === CS.STATUS.RETURNED || eq.defects.length > 0 || !eq.inspectedReturn) return true;
          if (eq.status === CS.STATUS.SHELF && !eq.prepped && CS.Orders.isCatalogNeededForActiveOrder(eq.catalogId)) return true;
          return false;
        });
        if (lensJob) {
          lensJob.claimedByNpc = actor.id;
          actor.targetItemId = lensJob.id;
          actor.targetStationId = freeOpt.id;
          actor.aiState = 'GO_PICKUP';
          actor.statusText = 'Забирает ' + lensJob.shortName + ' в лабораторию';
          goToStation(actor, lensJob.stationId);
          return;
        }
      }
      actor.statusText = 'В кабинете оптика PRO Service';
      return;
    }

    // 3. МАКС — СКЛАД №3 (ДОЛЛИ, ШТАТИВЫ, MOVIE SOLUTIONS LIGHT И КИНОГЕНЕРАТОР!)
    if (actor.role === 'DOLLY_KEEPER') {
      // Если блэкаут и генератор стоит (а топливо есть) — Макс бежит запускать генератор!
      if (CS.State.isPowerOut() && s.generator.fuel > 5) {
        actor.targetStationId = 'generator';
        actor.aiState = 'START_GENERATOR';
        actor.statusText = 'Бежит запускать киногенератор MOVIE SOLUTIONS!';
        say(actor, 'Біжу запускати генератор MOVIE SOLUTIONS!', 3.0);
        goToStation(actor, 'generator');
        return;
      }

      var lostS3 = items.find(function (eq) {
        return (eq.category === 'DOLLY' || eq.category === 'GRIP') && !eq.claimedByNpc && eq.stationId &&
          (eq.status === CS.STATUS.RETURNED || eq.status === CS.STATUS.STOLEN) &&
          eq.defects.indexOf('missing_acc') === -1 && eq.defects.indexOf('sdi_burn') === -1 && eq.defects.indexOf('lemo_break') === -1;
      });
      if (lostS3) {
        var home3 = CS.State.findRackForCategory(lostS3.category);
        if (home3) {
          lostS3.claimedByNpc = actor.id;
          actor.targetItemId = lostS3.id;
          actor.targetStationId = home3.id;
          actor.aiState = 'GO_PICKUP';
          actor.statusText = 'Забирает ' + lostS3.shortName + ' на Склад №3';
          goToStation(actor, lostS3.stationId);
          return;
        }
      }

      var dollyBays = ['dolly_bay', 'dolly_bay_2'];
      for (var db = 0; db < dollyBays.length; db++) {
        var dBayId = dollyBays[db];
        var dollyOnBay = CS.State.getItemsOnStation(dBayId).find(function (eq) {
          return !eq.claimedByNpc && (!eq.prepped || !eq.inspectedReturn || eq.defects.length > 0);
        });
        if (dollyOnBay) {
          dollyOnBay.claimedByNpc = actor.id;
          actor.targetItemId = dollyOnBay.id;
          actor.targetStationId = dBayId;
          actor.aiState = 'GO_WORK';
          actor.statusText = 'Проверяет Долли и рельсы';
          if (CS.Audio && CS.Audio.dollyRoll) CS.Audio.dollyRoll();
          goToStation(actor, dBayId);
          return;
        }
      }

      // Приоритет 1: Заказы дольщика Фориса (Долли, Рельсы, Краны, Головы со Склада №3)!
      var forisOrder = s.orders.find(function (o) { return o.status === 'ACTIVE' && o.isForis; });
      if (forisOrder) {
        var forisItem = items.find(function (eq) {
          if (eq.claimedByNpc || !eq.stationId || (eq.category !== 'DOLLY' && eq.category !== 'GRIP')) return false;
          if (eq.defects.length > 0 || !eq.inspectedReturn) return false;
          if (eq.category === 'DOLLY' && !eq.prepped) return false;
          return forisOrder.requirements.some(function (r) { return !r.fulfilled && r.catalogId === eq.catalogId; });
        });
        if (forisItem) {
          if (forisItem.category === 'GRIP') forisItem.prepped = true;
          forisItem.claimedByNpc = actor.id;
          actor.targetItemId = forisItem.id;
          actor.targetStationId = forisOrder.targetStationId;
          actor.aiState = 'GO_PICKUP';
          actor.statusText = 'Собирает заказ Форису: ' + forisItem.shortName;
          say(actor, 'Форисе, несу ' + forisItem.shortName + '!', 2.8);
          if (CS.Audio && CS.Audio.dollyRoll) CS.Audio.dollyRoll();
          goToStation(actor, forisItem.stationId);
          return;
        }
      }

      // Приоритет 2: Готовые Долли + Штативы и Головы (GRIP) к заказам обычных механиков!
      var readyS3 = items.find(function (eq) {
        if (eq.claimedByNpc || !eq.stationId || (eq.category !== 'DOLLY' && eq.category !== 'GRIP')) return false;
        if (eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
        if (eq.defects.length > 0 || !eq.inspectedReturn) return false;
        if (eq.category === 'DOLLY' && !eq.prepped) return false;
        return CS.Orders.isCatalogNeededForActiveOrder(eq.catalogId);
      });
      if (readyS3) {
        var ordD = CS.Orders.findActiveOrderNeeding(readyS3.catalogId);
        if (ordD) {
          if (readyS3.category === 'GRIP') readyS3.prepped = true;
          readyS3.claimedByNpc = actor.id;
          actor.targetItemId = readyS3.id;
          actor.targetStationId = ordD.targetStationId;
          actor.aiState = 'GO_PICKUP';
          actor.statusText = 'Выдаёт ' + readyS3.shortName + ' (' + ordD.targetLabel + ')';
          say(actor, 'Викочую ' + readyS3.shortName + '!', 2.4);
          if (CS.Audio && CS.Audio.dollyRoll) CS.Audio.dollyRoll();
          goToStation(actor, readyS3.stationId);
          return;
        }
      }
      actor.statusText = 'На Складе №3 (Долли / Головы / Форис)';
      return;
    }

    // 4. КОЛОБОК, МИША, ЛЁША И НАНЯТЫЕ ПРОВЕРЯЮЩИЕ — ДЛИННАЯ ПРОВЕРКА + МОЙКА + PRO DROP
    if (actor.role === 'TECH_CHECK') {
      if (actor.id === 'kolobok' || actor.isHired) {
        var proDrop = findFreeStation('PRO_DROP');
        if (proDrop) {
          var brokenForPro = items.find(function (eq) {
            if (eq.claimedByNpc || !eq.stationId) return false;
            var curSt = CS.Map.getStation(eq.stationId);
            if (curSt && (curSt.type === 'PRO_DROP' || curSt.type === 'ELECTRONICS' || curSt.type === 'MECHANICS')) return false;
            if (eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
            return eq.defects.some(function (dId) {
              return dId === 'sdi_burn' || dId === 'lemo_break' || dId === 'mech_jam' || dId === 'mount_play';
            });
          });
          if (brokenForPro) {
            brokenForPro.claimedByNpc = actor.id;
            actor.targetItemId = brokenForPro.id;
            actor.targetStationId = proDrop.id;
            actor.aiState = 'GO_PICKUP';
            actor.statusText = 'Сдаёт ' + brokenForPro.shortName + ' в PRO Service';
            goToStation(actor, brokenForPro.stationId);
            return;
          }
        }
      }

      // ВСЕ проверяющие (Лёша, Миша, Колобок и нанятые!) активно моют и сушат пыльные/мокрые кейсы на Мойке/Сушке #1 и #2!
      var washTables = CS.Map.stations.filter(function (st) { return st.type === 'WASH'; });
      for (var wi = 0; wi < washTables.length; wi++) {
        var onWash = CS.State.getItemsOnStation(washTables[wi].id);
        var wEq = onWash.find(function (e) {
          return !e.claimedByNpc && (e.defects.indexOf('wet') !== -1 || e.defects.indexOf('dusty') !== -1);
        });
        if (wEq) {
          wEq.claimedByNpc = actor.id;
          actor.targetItemId = wEq.id;
          actor.targetStationId = washTables[wi].id;
          actor.aiState = 'GO_WORK';
          actor.statusText = 'Моет/сушит ' + wEq.shortName + ' (Мойка/Сушка)';
          goToStation(actor, washTables[wi].id);
          return;
        }
      }
      var freeWash = findFreeStation('WASH');
      if (freeWash) {
        var dirtyEq = items.find(function (eq) {
          if (eq.claimedByNpc || !eq.stationId || eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
          var curStW = CS.Map.getStation(eq.stationId);
          if (curStW && curStW.type === 'WASH') return false;
          return eq.defects.indexOf('wet') !== -1 || eq.defects.indexOf('dusty') !== -1;
        });
        if (dirtyEq) {
          dirtyEq.claimedByNpc = actor.id;
          actor.targetItemId = dirtyEq.id;
          actor.targetStationId = freeWash.id;
          actor.aiState = 'GO_PICKUP';
          actor.statusText = 'Несёт ' + dirtyEq.shortName + ' на мойку/сушку';
          if (Math.random() < 0.4) say(actor, 'Кейс брудний — несу на мийку/сушку! 🫧', 2.4);
          goToStation(actor, dirtyEq.stationId);
          return;
        }
      }

      var prepTables = CS.Map.stations.filter(function (st) { return st.type === 'PREP'; });
      for (var p = 0; p < prepTables.length; p++) {
        var pItems = CS.State.getItemsOnStation(prepTables[p].id);
        var pEq = pItems.find(function (e) {
          if (e.claimedByNpc || e.codexUnbacked) return false;
          var hasPrepFix = e.defects.indexOf('ronin_calib') !== -1 || e.defects.indexOf('unformatted') !== -1;
          return !e.inspectedReturn || hasPrepFix || (!e.prepped && e.defects.length === 0);
        });
        if (pEq) {
          pEq.claimedByNpc = actor.id;
          actor.targetItemId = pEq.id;
          actor.targetStationId = prepTables[p].id;
          actor.aiState = 'GO_WORK';
          actor.statusText = 'Проверяет ' + pEq.shortName;
          goToStation(actor, prepTables[p].id);
          return;
        }
      }

      var freePrep = findFreeStation('PREP');
      if (freePrep) {
        var toPrep = items.find(function (eq) {
          if (eq.claimedByNpc || !eq.stationId || eq.category === 'DOLLY' || eq.category === 'LENS' || eq.codexUnbacked) return false;
          if (eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
          if (!eq.inspectedReturn && eq.status === CS.STATUS.RETURNED) return true;
          if (eq.defects.indexOf('ronin_calib') !== -1 || eq.defects.indexOf('unformatted') !== -1) return true;
          if (eq.status === CS.STATUS.SHELF && !eq.prepped && eq.defects.length === 0 && CS.Orders.isCatalogNeededForActiveOrder(eq.catalogId)) return true;
          return false;
        });
        if (toPrep) {
          toPrep.claimedByNpc = actor.id;
          actor.targetItemId = toPrep.id;
          actor.targetStationId = freePrep.id;
          actor.aiState = 'GO_PICKUP';
          actor.statusText = actor.hasScooter ? ('🛴 Везу на проверку: ' + toPrep.shortName) : ('Несёт ' + toPrep.shortName + ' на проверку');
          goToStation(actor, toPrep.stationId);
          return;
        }
      }

      // Миша на электросамокате (hasScooter) также молниеносно развозит проверенную технику с Преп-столов на выдачу или стеллажи!
      if (actor.hasScooter) {
        var readyToDeliver = items.find(function (eq) {
          if (eq.claimedByNpc || !eq.stationId || !eq.prepped || eq.defects.length > 0 || !eq.inspectedReturn || eq.codexUnbacked) return false;
          if (eq.category === 'DOLLY' || eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
          if (eq.charge !== null && eq.charge < 82) return false;
          return CS.Orders.isCatalogNeededForActiveOrder(eq.catalogId);
        });
        if (readyToDeliver) {
          var ordM = s.orders.find(function (o) {
            return o.status === 'ACTIVE' && o.requirements.some(function (r) { return !r.fulfilled && r.catalogId === readyToDeliver.catalogId; });
          });
          if (ordM) {
            readyToDeliver.claimedByNpc = actor.id;
            actor.targetItemId = readyToDeliver.id;
            actor.targetStationId = ordM.targetStationId || 'dock_dispatch';
            actor.aiState = 'GO_PICKUP';
            actor.statusText = '🛴⚡ Везёт ' + readyToDeliver.shortName + ' на выдачу!';
            if (Math.random() < 0.45) say(actor, '🛴⚡ Дорогу! Везу ' + readyToDeliver.shortName + ' на самокаті!', 2.4);
            goToStation(actor, readyToDeliver.stationId);
            return;
          }
        }
        var readyOnPrep = items.find(function (eq) {
          if (eq.claimedByNpc || !eq.stationId || !eq.prepped || eq.defects.length > 0) return false;
          var stP = CS.Map.getStation(eq.stationId);
          return stP && (stP.type === 'PREP' || stP.type === 'WASH' || stP.type === 'OPTICS_DROP');
        });
        if (readyOnPrep) {
          var rackDest = CS.State.findRackForCategory(readyOnPrep.category);
          if (rackDest) {
            readyOnPrep.claimedByNpc = actor.id;
            actor.targetItemId = readyOnPrep.id;
            actor.targetStationId = rackDest.id;
            actor.aiState = 'GO_PICKUP';
            actor.statusText = '🛴 Развозит ' + readyOnPrep.shortName + ' на полку';
            goToStation(actor, readyOnPrep.stationId);
            return;
          }
        }
      }
      actor.statusText = actor.hasScooter ? 'На самокате у Длинной проверки 🛴' : 'На длинной проверке PRO Service';
      return;
    }

    // 5. АНТОН (ВЫДАЮЩИЙ) И ВИТЯ (ЗАВСКЛАДА) — выдача + ЗАГРУЗКА ТЕЛЕЖКИ MAGLINER НА БОЛЬШИЕ ЗАКАЗЫ (ДО 15 ПОЗ.)!
    if (actor.role === 'DISPATCHER' || actor.role === 'MANAGER') {
      // Если есть крупный заказ (>= 5 несобранных позиций), Антон берёт свободную тележку Magliner, грузит её и везёт к заказчику!
      var bigOrd = s.orders.find(function (o) {
        if (o.status !== 'ACTIVE') return false;
        var left = o.requirements.filter(function (r) { return !r.fulfilled; }).length;
        return left >= 5;
      });
      if (bigOrd && actor.role === 'DISPATCHER') {
        var freeCart = (s.carts || []).find(function (c) {
          return (!c.claimedByNpc || c.claimedByNpc === actor.id) &&
            (!CS.Player || CS.Player.attachedCartId !== c.id) &&
            c.items.length < c.capacity;
        });
        if (freeCart) {
          var neededForCart = items.find(function (eq) {
            if (eq.claimedByNpc || !eq.stationId || eq.category === 'DOLLY' || eq.codexUnbacked) return false;
            if (eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
            if (eq.defects.length > 0 || !eq.inspectedReturn) return false;
            if (eq.charge !== null && eq.charge < 82) return false;
            return bigOrd.requirements.some(function (r) { return !r.fulfilled && r.catalogId === eq.catalogId; });
          });
          if (neededForCart && freeCart.items.length < Math.min(8, freeCart.capacity)) {
            freeCart.claimedByNpc = actor.id;
            actor.cartId = freeCart.id;
            actor.cartOrderId = bigOrd.id;
            neededForCart.claimedByNpc = actor.id;
            actor.targetItemId = neededForCart.id;
            actor.aiState = 'CART_LOAD_PICK';
            actor.statusText = 'Грузит ' + neededForCart.shortName + ' на тележку Magliner (' + freeCart.items.length + '/' + freeCart.capacity + ')';
            goToStation(actor, neededForCart.stationId);
            return;
          } else if (freeCart.items.length > 0) {
            freeCart.claimedByNpc = actor.id;
            actor.cartId = freeCart.id;
            actor.cartOrderId = bigOrd.id;
            actor.targetStationId = bigOrd.targetStationId;
            actor.aiState = 'CART_GO_TO_CART';
            actor.statusText = 'Везёт тележку Magliner (' + freeCart.items.length + ' поз.) к заказчику!';
            actor.path = CS.Map.findPath(actor.x / T, actor.y / T, Math.floor(freeCart.x / T), Math.floor(freeCart.y / T));
            return;
          }
        }
      }

      var readyForOrder = items.find(function (eq) {
        if (eq.claimedByNpc || !eq.stationId || eq.category === 'DOLLY' || eq.codexUnbacked) return false;
        if (eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
        if (eq.defects.length > 0 || !eq.inspectedReturn) return false;
        var ordCheck = CS.Orders.findActiveOrderNeeding(eq.catalogId);
        if (!ordCheck) return false;
        if (ordCheck.stage === 'DISPATCH' && ordCheck.requiresFieldCrew && !ordCheck.fieldCrewAssigned && s.fieldCrew.busy >= s.fieldCrew.total) return false;
        if (eq.charge !== null) return eq.charge >= 82;
        return eq.prepped;
      });
      if (readyForOrder) {
        var ordT = CS.Orders.findActiveOrderNeeding(readyForOrder.catalogId);
        if (ordT) {
          readyForOrder.claimedByNpc = actor.id;
          actor.targetItemId = readyForOrder.id;
          actor.targetStationId = ordT.targetStationId;
          actor.aiState = 'GO_PICKUP';
          actor.statusText = 'Несёт ' + readyForOrder.shortName + ' → ' + ordT.targetLabel;
          goToStation(actor, readyForOrder.stationId);
          return;
        }
      }

      var stolenItems = CS.State.getItemsOnStation('krasnozhon_desk').filter(function (eq) {
        return !eq.claimedByNpc && (!s.kuzmenkoOrder || eq.catalogId !== s.kuzmenkoOrder.catalogId);
      });
      if (stolenItems.length > 0) {
        var stItem = stolenItems[0];
        var destId = (CS.State.findRackForCategory(stItem.category) || {}).id;
        if (destId) {
          stItem.claimedByNpc = actor.id;
          actor.targetItemId = stItem.id;
          actor.targetStationId = destId;
          actor.aiState = 'GO_PICKUP';
          actor.statusText = 'Забирает у Красножона ' + stItem.shortName;
          goToStation(actor, 'krasnozhon_desk');
          return;
        }
      }
      actor.statusText = actor.role === 'MANAGER' ? 'Контролирует Склад №2' : 'Ждёт заявки на отгрузку';
      return;
    }

    // 6. ДИМА, ЖЕНЯ И НАНЯТЫЕ КЛАДОВЩИКИ — РАЗНОС, МОЙКА, ВОЗВРАТ БРОШЕННОГО КРАСНОЖОНОМ И ЗАРЯДКА!
    if (actor.role === 'STOCK_KEEPER' || actor.role === 'PICKER') {
      // Если есть грязные/мокрые кейсы на возврате и свободная мойка — несём сразу на Мойку/Сушку!
      var freeWashP = findFreeStation('WASH');
      if (freeWashP) {
        var dirtyRet = items.find(function (eq) {
          if (eq.claimedByNpc || !eq.stationId || eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
          var stCur = CS.Map.getStation(eq.stationId);
          if (stCur && stCur.type === 'WASH') return false;
          return eq.defects.indexOf('wet') !== -1 || eq.defects.indexOf('dusty') !== -1;
        });
        if (dirtyRet) {
          dirtyRet.claimedByNpc = actor.id;
          actor.targetItemId = dirtyRet.id;
          actor.targetStationId = freeWashP.id;
          actor.aiState = 'GO_PICKUP';
          actor.statusText = 'Относит ' + dirtyRet.shortName + ' на мойку/сушку';
          goToStation(actor, dirtyRet.stationId);
          return;
        }
      }
      // Находим технику, которую Красножон бросил на ЧУЖОЙ полке!
      var misplaced = items.find(function (eq) {
        return eq.misplacedByKrasnozhon && !eq.claimedByNpc && eq.stationId && eq.status === CS.STATUS.SHELF;
      });
      if (misplaced) {
        var rightRack = CS.State.findRackForCategory(misplaced.category);
        if (rightRack && rightRack.id !== misplaced.stationId) {
          misplaced.claimedByNpc = actor.id;
          actor.targetItemId = misplaced.id;
          actor.targetStationId = rightRack.id;
          actor.aiState = 'GO_PICKUP';
          actor.statusText = 'Убирает за Красножоном ' + misplaced.shortName;
          say(actor, 'Знову Красножон кинув ' + misplaced.shortName + ' не туди!', 2.6);
          goToStation(actor, misplaced.stationId);
          return;
        } else {
          misplaced.misplacedByKrasnozhon = false;
        }
      }

      var freeChg = findFreeStation('CHARGER');
      if (freeChg) {
        var lowBat = items.find(function (eq) {
          var cap = eq.maxCharge || 100;
          return eq.charge !== null && eq.charge < Math.min(90, cap - 3) && !eq.claimedByNpc && eq.stationId &&
            eq.status !== CS.STATUS.CHARGING && eq.status !== CS.STATUS.RENTED &&
            eq.status !== CS.STATUS.UNLOADING && eq.status !== CS.STATUS.TESTING;
        });
        if (lowBat) {
          lowBat.claimedByNpc = actor.id;
          actor.targetItemId = lowBat.id;
          actor.targetStationId = freeChg.id;
          actor.aiState = 'GO_PICKUP';
          actor.statusText = 'Ставит батарею на Battery Wall';
          goToStation(actor, lowBat.stationId);
          return;
        }
      }

      var toShelf = items.find(function (eq) {
        if (eq.claimedByNpc || !eq.stationId || eq.category === 'DOLLY' || eq.codexUnbacked) return false;
        if (eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
        if (eq.defects.length > 0 || !eq.inspectedReturn) return false;
        if (eq.charge !== null && eq.charge < Math.min(88, (eq.maxCharge || 100) - 4)) return false;

        if (eq.status === CS.STATUS.OPTICS_READY || eq.stationId === 'warehouse1_drop') return true;

        var isOnTable = eq.stationId.indexOf('prep_') === 0 ||
          eq.stationId === 'pro_service_drop' ||
          eq.stationId === 'service_wash' ||
          eq.stationId === 'dock_return';
        if (!isOnTable) return false;
        if (eq.stationId.indexOf('prep_') === 0 && !eq.prepped) return false;
        return true;
      });

      if (toShelf) {
        var rack = CS.State.findRackForCategory(toShelf.category);
        if (rack && rack.id !== toShelf.stationId) {
          toShelf.claimedByNpc = actor.id;
          actor.targetItemId = toShelf.id;
          actor.targetStationId = rack.id;
          actor.aiState = 'GO_PICKUP';
          actor.statusText = 'Разносит ' + toShelf.shortName + ' на стеллаж';
          goToStation(actor, toShelf.stationId);
          return;
        }
      }
      actor.statusText = 'Разносит технику по стеллажам';
    }
  }

  // ==================== АВТОНОМНЫЙ КРАСНОЖОН (БОРОДА, 2 ГРЫЖИ -> ХРОМОТА, КУРИЛКА И КОФЕЙНЫЙ АВТОМАТ!) ====================
  var HERNIA_PAIN_LINES = [
    'Ой-ой, спина! Дві грижі знову в ногу віддають!! 😖',
    'Ай, нога тягне... Прокляті дві грижі! 😖',
    'Ух, поперек схопило! Треба кави з автомата і покурити! 😖',
    'Не можу швидко йти — грижа в праву ногу стріляє! 😖',
  ];

  function tickKrasnozhonHernia(kr, realDt) {
    if (!kr || kr.id !== 'krasnozhon') return;
    var lv = CS.State.getCrewUpgradeLevel ? CS.State.getCrewUpgradeLevel('krasnozhon') : 1;
    if ((kr.herniaLimpTimer || 0) > 0) {
      kr.herniaLimpTimer = Math.max(0, kr.herniaLimpTimer - realDt);
    } else {
      kr.herniaCooldown = (kr.herniaCooldown != null ? kr.herniaCooldown : 42) - realDt;
      if (kr.herniaCooldown <= 0) {
        kr.herniaLimpTimer = Math.max(1.4, (5.0 - (lv - 1) * 1.1) + Math.random() * 2.0);
        kr.herniaCooldown = (55 + (lv - 1) * 24) + Math.random() * 35;
        say(kr, pick(HERNIA_PAIN_LINES), 3.4);
      }
    }
  }

  function updateKrasnozhonAI(kr, realDt) {
    var s = CS.State.data;
    tickKrasnozhonHernia(kr, realDt);

    kr.yellTimer -= realDt;
    if (kr.yellTimer <= 0 && (kr.herniaLimpTimer || 0) <= 0 && kr.aiState === 'ROAM') {
      kr.yellTimer = 9.0 + Math.random() * 5.0;
      say(kr, pick(KRASNOZHON_YELLS), 3.3);
    }

    var isLimping = (kr.herniaLimpTimer || 0) > 0;
    var upgSpd = CS.State.getCrewSpeedMult ? CS.State.getCrewSpeedMult('krasnozhon') : 1.0;
    var speed = 64 * upgSpd * (isLimping ? 0.56 : 1.0) * (kr.smokeBuffTimer > 0 ? 1.2 : 1.0);

    // Поход к Кофейному автомату за кофе (75 ₴)
    if (kr.aiState === 'GO_COFFEE') {
      if (moveAlongPath(kr, speed, realDt)) {
        kr.aiState = 'DRINK_COFFEE';
        kr.socialTimer = 3.6;
        kr.facing = 'up';
        kr.walkFrame = 0;
        var vSt = CS.Map.getStation('coffee_vending');
        var vx = vSt ? (vSt.tx + 0.5) * T : kr.x;
        var vy = vSt ? (vSt.ty + 0.5) * T : kr.y;
        var resC = CS.State.buyCoffeeFromVending(kr.id, vx, vy, true);
        if (!resC.ok) say(kr, 'Ех, дрібних 75 ₴ на каву немає!', 2.6);
        kr.statusText = 'Пьёт кофе у автомата ☕';
      }
      return;
    }

    if (kr.aiState === 'DRINK_COFFEE') {
      kr.walkFrame = 0;
      kr.socialTimer -= realDt;
      if (kr.socialTimer <= 0) {
        kr.aiState = 'ROAM';
        kr.coffeeSmokeCooldown = 85 + Math.random() * 45;
      }
      return;
    }

    // Поход в Курилку MOVIE SOLUTIONS покурить
    if (kr.aiState === 'GO_KR_SMOKE') {
      if (moveAlongPath(kr, speed, realDt)) {
        kr.aiState = 'KR_SMOKING';
        kr.isSmoking = true;
        kr.socialTimer = 5.5;
        kr.facing = 'down';
        kr.walkFrame = 0;
        say(kr, 'Ох, грижі дістали... Покурю пару хвилин! 🚬', 4.0);
        if (CS.FX) CS.FX.trigger('SMOKE_BREAK', kr.x, kr.y - 6, { stationId: 'smoke_zone' });
        kr.statusText = 'Курит в Курилке MOVIE SOLUTIONS 🚬';
      }
      return;
    }

    if (kr.aiState === 'KR_SMOKING') {
      kr.walkFrame = 0;
      kr.isSmoking = true;
      kr.socialTimer -= realDt;
      if (Math.random() < 0.08 && CS.Player) CS.Player.spawnParticles(kr.x + 3, kr.y - 12, '#cbd5e1', 1);
      if (kr.socialTimer <= 0) {
        kr.isSmoking = false;
        kr.smokeBuffTimer = 35;
        kr.herniaLimpTimer = 0; // После перекура чуть отпустило спину
        kr.aiState = 'ROAM';
        kr.coffeeSmokeCooldown = 85 + Math.random() * 45;
        say(kr, 'Фух, трохи відпустило спину! Йду далі працювати!', 2.8);
      }
      return;
    }

    if (kr.aiState === 'FLEE') {
      kr.fleeTimer -= realDt;
      if (moveAlongPath(kr, speed * 1.1, realDt) || kr.fleeTimer <= 0) {
        kr.aiState = 'ROAM';
        kr.stealCooldown = 14;
      }
      return;
    }

    if (kr.aiState === 'ROAM') {
      // Периодически сам ходит пить кофе из автомата или курить в Курилку!
      kr.coffeeSmokeCooldown = (kr.coffeeSmokeCooldown != null ? kr.coffeeSmokeCooldown : 18) - realDt;
      if (kr.coffeeSmokeCooldown <= 0 && !kr.carryingId) {
        if (Math.random() < 0.52) {
          kr.aiState = 'GO_COFFEE';
          kr.statusText = 'Идёт к Кофейному автомату ☕';
          say(kr, 'Піду візьму кави з автомата — спина ниє! ☕', 3.0);
          goToStation(kr, 'coffee_vending');
          return;
        } else {
          kr.aiState = 'GO_KR_SMOKE';
          kr.statusText = 'Идёт курить в Курилку 🚬';
          say(kr, 'Сил немає, грижа тягне... Піду покурю! 🚬', 3.0);
          goToStation(kr, 'smoke_zone');
          return;
        }
      }

      kr.stealCooldown -= realDt;
      if (kr.stealCooldown <= 0) {
        var desk = CS.Map.getStation('krasnozhon_desk') || CS.Map.getStation('sales_desk');
        if (desk && CS.State.getItemsOnStation(desk.id).length < desk.capacity) {
          var target = s.equipment.find(function (eq) {
            if (eq.claimedByNpc || !eq.stationId || eq.category === 'DOLLY' || eq.codexUnbacked) return false;
            if (eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
            if (eq.stationId === 'krasnozhon_desk' || eq.stationId === 'sales_rack' || eq.stationId.indexOf('test_room_') === 0) return false;
            if (eq.status === CS.STATUS.PREP && eq.prepped) return true;
            if (eq.status === CS.STATUS.SHELF && CS.Orders.isCatalogNeededForActiveOrder(eq.catalogId)) return true;
            return false;
          });
          if (target) {
            target.claimedByNpc = kr.id;
            kr.targetItemId = target.id;
            kr.aiState = 'GO_STEAL';
            kr.statusText = 'Тащит ' + target.shortName + ' на продажу!';
            say(kr, 'Беру ' + target.shortName + ' на продажу! Всё пропало!', 3.2);
            goToStation(kr, target.stationId);
            return;
          }
        }
        kr.stealCooldown = 7.0;
      }
      if (!kr.path || kr.path.length === 0) {
        var spots = [{ tx: 33, ty: 8 }, { tx: 31, ty: 10 }, { tx: 38, ty: 10 }, { tx: 24, ty: 12 }];
        var sp = pick(spots);
        kr.path = CS.Map.findPath(kr.x / T, kr.y / T, sp.tx, sp.ty);
      } else {
        moveAlongPath(kr, speed * 0.78, realDt);
      }
      return;
    }

    if (kr.aiState === 'GO_STEAL') {
      var eqS = CS.State.getEquipmentById(kr.targetItemId);
      if (!eqS || !eqS.stationId || eqS.status === CS.STATUS.RENTED || eqS.status === CS.STATUS.CARRIED) {
        releaseClaim(kr);
        kr.aiState = 'ROAM';
        return;
      }
      if (moveAlongPath(kr, speed, realDt)) {
        eqS.status = CS.STATUS.CARRIED;
        eqS.stationId = null;
        kr.carryingId = eqS.id;
        CS.Audio.pelicanLatch();

        // 55% шанс: Красножон бросит технику на СЛУЧАЙНУЮ ЧУЖУЮ ПОЛКУ склада! 45%: унесёт к своему столу!
        var wrongRacks = CS.Map.stations.filter(function (st) {
          return st.type === 'RACK' && st.category !== eqS.category && st.category !== 'ANY' &&
            CS.Map.isStationVisible(st, s.upgrades) && CS.State.getItemsOnStation(st.id).length < st.capacity;
        });
        if (wrongRacks.length > 0 && Math.random() < 0.55) {
          var dumpRack = pick(wrongRacks);
          kr.targetStationId = dumpRack.id;
          kr.aiState = 'GO_DUMP_RACK';
          kr.statusText = 'Тащит ' + eqS.shortName + ' бросить на чужую полку!';
          say(kr, 'Ой, мені ніколи — кину ' + eqS.shortName + ' кудись на полицю!', 3.2);
          goToStation(kr, dumpRack.id);
        } else {
          kr.aiState = 'GO_DESK';
          say(kr, 'На продажу! Всё пропало!', 3.0);
          goToStation(kr, 'krasnozhon_desk');
        }
      }
      return;
    }

    if (kr.aiState === 'GO_DUMP_RACK') {
      var eqD = CS.State.getEquipmentById(kr.carryingId);
      var dumpSt = CS.Map.getStation(kr.targetStationId);
      if (!eqD || !dumpSt) { kr.carryingId = null; kr.aiState = 'ROAM'; return; }
      if (moveAlongPath(kr, speed, realDt)) {
        eqD.status = CS.STATUS.SHELF;
        eqD.stationId = dumpSt.id;
        eqD.misplacedByKrasnozhon = true;
        eqD.claimedByNpc = null;
        kr.carryingId = null;
        kr.targetItemId = null;
        kr.targetStationId = null;
        kr.aiState = 'ROAM';
        kr.stealCooldown = 16 + Math.random() * 7;
        if (CS.Audio && CS.Audio.krasnozhonSneak) CS.Audio.krasnozhonSneak(); else CS.Audio.placeCase();
        if (CS.FX) CS.FX.trigger('RACK_PLACE', (dumpSt.tx + dumpSt.tw / 2) * T, (dumpSt.ty + 0.5) * T, { stationId: dumpSt.id, label: '😈 НЕ ТУДА!' });
        say(kr, 'Хай тут на полиці полежить! Мені дзвонить Кузьменко!', 3.2);
        CS.State.pushRadio('⚠️ Бардак', 'Красножон кинув ' + eqD.shortName + ' на чужу полицю (' + dumpSt.name + ')!', 'warn');
      }
      return;
    }

    if (kr.aiState === 'GO_DESK') {
      var eqK = CS.State.getEquipmentById(kr.carryingId);
      if (!eqK) { kr.carryingId = null; kr.aiState = 'ROAM'; return; }
      if (moveAlongPath(kr, speed, realDt)) {
        eqK.status = CS.STATUS.STOLEN;
        eqK.stationId = 'krasnozhon_desk';
        eqK.claimedByNpc = null;
        kr.carryingId = null;
        kr.targetItemId = null;
        kr.aiState = 'ROAM';
        kr.stealCooldown = 18 + Math.random() * 6;
        CS.Audio.placeCase();
      }
    }
  }

  function updateCrewMember(actor, realDt) {
    var s = CS.State.data;
    if (actor.speechTimer > 0) { actor.speechTimer -= realDt; if (actor.speechTimer <= 0) actor.speech = null; }
    if (actor.smokeBuffTimer > 0) actor.smokeBuffTimer = Math.max(0, actor.smokeBuffTimer - realDt);
    if (actor.socialCooldown > 0) actor.socialCooldown = Math.max(0, actor.socialCooldown - realDt);
    if ((actor.powerGripTimer || 0) > 0) actor.powerGripTimer = Math.max(0, actor.powerGripTimer - realDt);
    if ((actor.leshaBoostTimer || 0) > 0) actor.leshaBoostTimer = Math.max(0, actor.leshaBoostTimer - realDt);
    if ((actor.scooterBoostTimer || 0) > 0) {
      actor.scooterBoostTimer = Math.max(0, actor.scooterBoostTimer - realDt);
      if (actor.scooterBoostTimer <= 0) actor.ridingGadgetScooter = false;
    }

    // 18:00 — Уход домой до 08:00 утра (на складе остаётся только Лёша — он сам идёт в раздевалку смотреть кино под пиво!)
    if (actor.offDuty) {
      if (actor.homeLeft) return;
      if (actor.aiState !== 'GOING_HOME') {
        actor.aiState = 'GOING_HOME';
        actor.path = CS.Map.findPath(actor.x / T, actor.y / T, 33, 21);
      }
      if (moveAlongPath(actor, 82, realDt)) {
        actor.homeLeft = true;
        actor.path = [];
      }
      return;
    }

    // Ночная смена Лёши: играть за него НЕ нужно — он сам уходит в раздевалку кладовщиков на кровать смотреть фильмы под пиво!
    if (s.isNightShift && actor.id === 'lesha') {
      var lBed = CS.Map && CS.Map.getStation ? CS.Map.getStation('locker_bed') : null;
      var lTx = lBed ? lBed.interactTx : 44;
      var lTy = lBed ? lBed.interactTy : 16;
      if (actor.aiState !== 'GO_LOCKER_NIGHT' && actor.aiState !== 'NIGHT_CHILL') {
        actor.aiState = 'GO_LOCKER_NIGHT';
        actor.isNightChilling = false;
        actor.path = CS.Map.findPath(actor.x / T, actor.y / T, lTx, lTy);
      }
      if (actor.aiState === 'GO_LOCKER_NIGHT') {
        actor.statusText = 'Идёт в раздевалку смотреть фильмы под пиво 🍺🎬';
        if (moveAlongPath(actor, 108, realDt)) {
          actor.aiState = 'NIGHT_CHILL';
          actor.isNightChilling = true;
          actor.walkFrame = 0;
          actor.facing = 'down';
          if (lBed) {
            actor.x = (lBed.tx + 1.35) * T;
            actor.y = (lBed.ty + 0.55) * T;
          }
          actor.nightMovieTimer = 3.2;
          actor.statusText = 'Смотрит фильмы под пиво на кровати 🍺🎬';
          say(actor, LESHA_NIGHT_CHILL_LINES[0], 4.2);
        }
      } else if (actor.aiState === 'NIGHT_CHILL') {
        actor.isNightChilling = true;
        actor.walkFrame = 0;
        actor.nightMovieTimer = (actor.nightMovieTimer || 3.5) - realDt;
        if (actor.nightMovieTimer <= 0) {
          actor.nightMovieTimer = 3.2 + Math.random() * 2.2;
          say(actor, pick(LESHA_NIGHT_CHILL_LINES), 3.4);
          if (CS.Player && CS.Player.spawnParticles) {
            CS.Player.spawnParticles(actor.x + 8, actor.y - 6, '#38bdf8', 3);
            CS.Player.spawnParticles(actor.x - 4, actor.y - 4, '#facc15', 2);
          }
        }
      }
      return;
    }

    // Активный игрок на курилке: поддерживаем таймер перекура и бафф, но не блокируем управление
    // В режиме «🎬 1AC в Павильоне» ВЕСЬ склад (все 10 героев!) работает полностью автономно!
    var is1acMode = !!(CS.Mode1AC && CS.Mode1AC.isActive && CS.Mode1AC.isActive());
    if (actor.id === s.activeCrewId && !s.activeCrewAuto && !is1acMode) {
      if (actor.id === 'krasnozhon') tickKrasnozhonHernia(actor, realDt);
      if (actor.isSmoking) {
        actor.socialTimer = Math.max(0, (actor.socialTimer || 0) - realDt);
        var smSt = CS.Map.getStation('smoke_zone');
        var farFromSmoke = smSt && Math.hypot(actor.x - (smSt.tx + 1) * T, actor.y - smSt.ty * T) > 48;
        if (actor.socialTimer <= 0 || farFromSmoke) {
          actor.isSmoking = false;
          if (!farFromSmoke) {
            actor.smokeBuffTimer = 45;
            say(actor, 'Фух, добре перекурили — погнали працювати!', 3.0);
            if (CS.FX) CS.FX.trigger('SMOKE_BREAK', actor.x, actor.y - 6, { label: '🔥 +30% БОДРОСТЬ!' });
          }
        }
      }
      return;
    }
    if (CS.Net && CS.Net.isRemoteControlledCrew(actor.id)) return;

    var coffeeMult = s.upgrades.crew_coffee ? 1.35 : 1.0;
    var hurryMult = (s.vityaHurryTimer > 0) ? 1.40 : 1.0;
    var smokeMult = (actor.smokeBuffTimer > 0) ? 1.30 : 1.0;
    var toiletMult = ((actor.toiletBuffTimer || 0) > 0) ? 1.25 : 1.0;
    if ((actor.toiletBuffTimer || 0) > 0) actor.toiletBuffTimer = Math.max(0, actor.toiletBuffTimer - realDt);
    var crewUpgSpd = CS.State.getCrewSpeedMult ? CS.State.getCrewSpeedMult(actor.id) : 1.0;
    var crewUpgWork = (CS.State.getCrewWorkMult ? CS.State.getCrewWorkMult(actor.id) : 1.0) * ((actor.leshaBoostTimer || 0) > 0 ? 1.45 : 1.0);
    var gadgetSpd = (actor.ridingGadgetScooter ? 1.45 : 1.0) * ((actor.powerGripTimer || 0) > 0 ? 1.18 : 1.0);
    var speedMult = coffeeMult * hurryMult * smokeMult * toiletMult * crewUpgSpd * gadgetSpd;
    // Миша на электросамокате (hasScooter) едет быстрее всех, но пешие теперь тоже бодрые (+30%)!
    var baseSpd = actor.hasScooter ? (actor.speed || 142) : ((actor.speed || 96) * 0.88);
    var speed = baseSpd * speedMult;

    // ==================== ТУАЛЕТ MOVIE SOLUTIONS (ПИССУАР ПО-МАЛЕНЬКОМУ / УНИТАЗ ПО-БОЛЬШОМУ) ====================
    if (actor.aiState === 'GO_TOILET') {
      actor.isSittingToilet = false;
      var tSt = CS.Map.getStation(actor.targetStationId);
      if (!tSt) {
        actor.aiState = (actor.id === 'krasnozhon') ? 'ROAM' : 'IDLE';
        return;
      }
      if (moveAlongPath(actor, speed * 1.15, realDt)) {
        actor.aiState = 'TOILET_USE';
        actor.walkFrame = 0;
        var isSit = tSt.type === 'TOILET';
        actor.isSittingToilet = isSit;
        if (isSit) {
          // Сдвигаем персонажа внутрь кабинки на унитаз!
          actor.x = (tSt.tx + 0.5) * T;
          actor.y = (tSt.ty + 1.05) * T;
          actor.facing = 'down';
          var isLongSitter = (actor.id === 'vitya' || actor.id === 'krasnozhon');
          actor.workTimer = isLongSitter ? (9.0 + Math.random() * 4.0) : (6.0 + Math.random() * 2.5);
          actor.statusText = 'Сидит на унитазе 🚽';
          if (actor.id === 'vitya') say(actor, '🚽📱 Зайнято! Дивлюсь CCTV з унітазу — хто там сачкує?!', 4.5);
          else if (actor.id === 'krasnozhon') say(actor, '🚽😖 Зайнято!! Дві грижі + кава з автомата — не стукати!', 4.5);
          else say(actor, '🚽 Зайнято! Хвилинку...', 3.2);
        } else {
          actor.x = (tSt.tx + 0.5) * T;
          actor.y = (tSt.ty + 1.55) * T;
          actor.facing = 'up';
          actor.workTimer = 3.2 + Math.random() * 1.3;
          actor.statusText = 'У писсуара (по-маленькому 💧)';
        }
      }
      return;
    }

    if (actor.aiState === 'TOILET_USE') {
      actor.walkFrame = 0;
      actor.workTimer -= realDt;
      if (Math.random() < 0.06 && CS.Player) {
        CS.Player.spawnParticles(actor.x, actor.y - 4, actor.isSittingToilet ? '#bae6fd' : '#38bdf8', 1);
      }
      if (actor.workTimer <= 0) {
        var tStDone = CS.Map.getStation(actor.targetStationId);
        if (tStDone) {
          actor.x = tStDone.interactTx * T + 8;
          actor.y = tStDone.interactTy * T + 8;
        }
        actor.isSittingToilet = false;
        actor.targetStationId = null;
        actor.toiletBuffTimer = 35;
        actor.toiletCooldown = (actor.id === 'vitya' || actor.id === 'krasnozhon')
          ? (130 + Math.random() * 70)
          : (180 + Math.random() * 120);
        actor.aiState = (actor.id === 'krasnozhon') ? 'ROAM' : 'IDLE';
        actor.statusText = 'Вышел из туалета (+25% лёгкости!)';
        if (CS.Audio && CS.Audio.toiletFlush) CS.Audio.toiletFlush();
        say(actor, pick(['Фух, стало легше! Погнали на склад! 💧', 'Руки помив — тепер працюємо! ✨', 'Як заново народився!']), 2.4);
      }
      return;
    }

    // Периодически персонал (и особенно Витя с Красножоном!) волей-неволей бегает в туалет!
    if ((actor.aiState === 'IDLE' || actor.aiState === 'ROAM') && !actor.carryingId && !actor.cartId && !s.isNightShift) {
      if (tryStartToiletTrip(actor, realDt)) return;
    }

    // ==================== СОЦИАЛЬНЫЕ СОСТОЯНИЯ: РАЗГОВОР И КУРИЛКА MOVIE SOLUTIONS ====================
    if (actor.aiState === 'SOCIAL_CHAT') {
      actor.walkFrame = 0;
      actor.isSmoking = false;
      actor.socialTimer -= realDt;
      var partner = actor.socialPartnerId ? CS.State.getCrewById(actor.socialPartnerId) : null;
      if (partner) {
        var pdx = partner.x - actor.x, pdy = partner.y - actor.y;
        actor.facing = Math.abs(pdx) > Math.abs(pdy) ? (pdx > 0 ? 'right' : 'left') : (pdy > 0 ? 'down' : 'up');
      }
      if (actor.socialTimer <= 0) {
        actor.socialPartnerId = null;
        actor.smokeBuffTimer = Math.max(actor.smokeBuffTimer || 0, 28);
        actor.aiState = (actor.id === 'krasnozhon') ? 'ROAM' : 'IDLE';
        actor.statusText = 'Поговорил и вернулся к работе!';
        say(actor, pick(['Ну все, погнали працювати!', 'Добре поговорили, я на пост!', 'Потім договоримо, робота кличе!']), 2.4);
      }
      return;
    }

    if (actor.aiState === 'GO_SMOKE') {
      actor.isSmoking = false;
      actor.statusText = 'Идёт на курилку MOVIE SOLUTIONS...';
      if (moveAlongPath(actor, speed * 1.05, realDt)) {
        actor.aiState = 'SMOKING';
        actor.isSmoking = true;
        actor.walkFrame = 0;
        actor.socialTimer = 8.5 + Math.random() * 2.5;
        actor.smokeTalkTick = 2.8;
        actor.statusText = 'На перекуре (Курилка MOVIE SOLUTIONS)';
        var partnerSm = actor.socialPartnerId ? CS.State.getCrewById(actor.socialPartnerId) : null;
        if (partnerSm) {
          actor.facing = (partnerSm.x > actor.x) ? 'right' : 'left';
        } else {
          actor.facing = 'down';
        }
        say(actor, pick(['Фух, нарешті свіже повітря!', 'Ох і зміна сьогодні, дай закурю...', 'Класна кава, добре що покликав!']), 3.0);
        if (CS.FX) CS.FX.trigger('SMOKE_BREAK', actor.x, actor.y - 6, { stationId: 'smoke_zone', label: '🚬 ПЕРЕКУР' });
      }
      return;
    }

    if (actor.aiState === 'SMOKING') {
      actor.walkFrame = 0;
      actor.isSmoking = true;
      actor.socialTimer -= realDt;
      actor.smokeTalkTick = (actor.smokeTalkTick || 3) - realDt;

      // Шухер, если рядом появляется Чабанный или Кузьменко!
      var bossNear = (s.chabannyi && s.chabannyi.present && Math.hypot(s.chabannyi.x - actor.x, s.chabannyi.y - actor.y) < 88) ||
                     (s.kuzmenkoBoss && s.kuzmenkoBoss.present && Math.hypot(s.kuzmenkoBoss.x - actor.x, s.kuzmenkoBoss.y - actor.y) < 92);
      if (bossNear) {
        actor.isSmoking = false;
        actor.socialPartnerId = null;
        actor.smokeBuffTimer = 35;
        actor.aiState = (actor.id === 'krasnozhon') ? 'ROAM' : 'IDLE';
        actor.statusText = 'Шухер! Убежал работать!';
        say(actor, 'Шухер! Керівництво йде! Біжимо працювати! 🏃', 3.4);
        CS.State.pushRadio(actor.name, '💨 Шухер на курилці! Всі швидко по постах!', 'warn');
        return;
      }

      // Живой разговор на курилке каждые ~3.5 сек
      if (actor.smokeTalkTick <= 0) {
        actor.smokeTalkTick = 3.6;
        var smLine = pick(SMOKE_BREAK_LINES);
        say(actor, smLine, 3.1);
        if (CS.FX) CS.FX.trigger('SMOKE_BREAK', actor.x, actor.y - 8, { stationId: 'smoke_zone' });
      }

      if (actor.socialTimer <= 0) {
        actor.isSmoking = false;
        actor.socialPartnerId = null;
        actor.smokeBuffTimer = 45;
        actor.socialCooldown = 45;
        actor.aiState = (actor.id === 'krasnozhon') ? 'ROAM' : 'IDLE';
        actor.statusText = 'После перекура (+30% скорости!)';
        say(actor, pick(['Добре перекурили! Пішов працювати далі!', 'Все, бадьорий як ніколи — на склад!', 'Гарний перекур, погнали збирати!']), 3.0);
        if (CS.FX) CS.FX.trigger('HIGH_FIVE', actor.x, actor.y - 6, { label: '🔥 +30% СКОРОСТЬ!' });
      }
      return;
    }

    // Привычки в простое: реплики характера и редкие спонтанные смол-токи между свободными NPC
    if (!actor.speech && (actor.aiState === 'IDLE' || actor.aiState === 'ROAM')) {
      actor.idleHabitTimer = (actor.idleHabitTimer || 14) - realDt;
      if (actor.idleHabitTimer <= 0) {
        actor.idleHabitTimer = 16 + Math.random() * 16;
        if (actor.idleLines && actor.idleLines.length > 0 && Math.random() < 0.72) {
          say(actor, pick(actor.idleLines), 2.8);
        } else if (actor.socialCooldown <= 0 && !actor.carryingId && actor.id !== 'krasnozhon') {
          // Ищем свободного коллегу поблизости, чтобы перекинуться парой фраз!
          var buddy = s.crew.find(function (other) {
            return other.id !== actor.id && other.id !== s.activeCrewId && other.id !== 'krasnozhon' &&
              other.aiState === 'IDLE' && !other.carryingId && other.socialCooldown <= 0 &&
              Math.hypot(other.x - actor.x, other.y - actor.y) < 52;
          });
          if (buddy) {
            talkWithCrew(actor, buddy, true);
            return;
          }
        }
      }
    }

    if (actor.id === 'krasnozhon') {
      updateKrasnozhonAI(actor, realDt);
      return;
    }

    // ==================== КОЛОБОК: РАБОТА МЕХАНИКОМ В ПАВИЛЬОНЕ ИЛИ СБОРКА FPV-ДРОНА НА РАБОЧЕМ МЕСТЕ! ====================
    if (actor.id === 'kolobok' && !s.isNightShift) {
      if (actor.aiState === 'KOLOBOK_GO_PAVILION') {
        actor.statusText = 'Идёт в Павильон работать механиком 🎬🔧';
        if (moveAlongPath(actor, speed * 1.05, realDt)) {
          actor.aiState = 'KOLOBOK_PAVILION_WORK';
          actor.workTimer = 13.0;
          actor.walkFrame = 0;
          actor.facing = 'up';
          actor.statusText = 'Работает механиком в Павильоне 🎬🔧';
          say(actor, 'Фокус на місці, камера ALEXA готова — мотор! 🎬🔧', 4.0);
        }
        return;
      }
      if (actor.aiState === 'KOLOBOK_PAVILION_WORK') {
        actor.walkFrame = 0;
        actor.workTimer -= realDt;
        if (Math.random() < 0.08 && CS.Player && CS.Player.spawnParticles) {
          CS.Player.spawnParticles(actor.x + (Math.random() * 10 - 5), actor.y - 8, '#facc15', 2);
        }
        if (actor.workTimer <= 0) {
          var pavPay = 1200;
          s.kolobokPavilionJobs = (s.kolobokPavilionJobs || 0) + 1;
          CS.State.addMoney(pavPay, 'unloadIncome', actor.x, actor.y - 16);
          CS.State.changeReputation(0.08, actor.x, actor.y - 24);
          actor.aiState = 'IDLE';
          actor.sideJobCooldown = 42 + Math.random() * 24;
          actor.statusText = 'Вернулся с Павильона (+1 200 ₴)';
          say(actor, 'Відпрацював механіком у Павільйоні — +1 200 ₴ в касу! 🎬💰', 3.8);
          CS.State.pushRadio('🔧 Колобок', 'Відпрацював механіком на майданчику в Павільйоні — +' + pavPay + ' ₴!', 'ok');
          if (CS.Audio && CS.Audio.cash) CS.Audio.cash();
        }
        return;
      }
      if (actor.aiState === 'KOLOBOK_GO_FPV') {
        actor.statusText = 'Идёт на рабочее место собирать FPV-дрон 🛸🔧';
        if (moveAlongPath(actor, speed * 1.05, realDt)) {
          actor.aiState = 'KOLOBOK_FPV_BUILD';
          actor.workTimer = 13.0;
          actor.fpvTotalTime = 13.0;
          actor.fpvProgress = 0;
          actor.walkFrame = 0;
          actor.facing = 'up';
          actor.statusText = 'Собирает FPV-дрон на рабочем месте 🛸⚡';
          say(actor, 'Паяю польотник і ESC для FPV-дрона прямо на преп-столі! 🛸⚡', 4.2);
          if (CS.Audio && CS.Audio.gadgetActivate) CS.Audio.gadgetActivate();
        }
        return;
      }
      if (actor.aiState === 'KOLOBOK_FPV_BUILD') {
        actor.walkFrame = 0;
        actor.workTimer -= realDt;
        actor.fpvProgress = Math.max(0, Math.min(1, 1 - (actor.workTimer / (actor.fpvTotalTime || 13))));
        if (Math.random() < 0.14 && CS.Player && CS.Player.spawnParticles) {
          CS.Player.spawnParticles(actor.x + (Math.random() * 8 - 4), actor.y - 12, '#38bdf8', 2);
          CS.Player.spawnParticles(actor.x + (Math.random() * 6 - 3), actor.y - 10, '#facc15', 1);
        }
        if (actor.workTimer <= 0) {
          s.kolobokFpvCount = (s.kolobokFpvCount || 0) + 1;
          actor.fpvProgress = 0;
          actor.aiState = 'IDLE';
          actor.sideJobCooldown = 44 + Math.random() * 24;
          actor.statusText = 'Собрал FPV-дрон #' + s.kolobokFpvCount + ' 🛸';
          CS.State.changeReputation(0.2, actor.x, actor.y - 24);
          if (CS.Player && CS.Player.spawnFloatingText) {
            CS.Player.spawnFloatingText(actor.x, actor.y - 20, '🛸 FPV-ДРОН #' + s.kolobokFpvCount + ' ГОТОВ! +0.2★', '#38bdf8');
          }
          say(actor, 'FPV-дрон #' + s.kolobokFpvCount + ' зібраний і протестований! 🇺🇦🛸', 4.2);
          CS.State.pushRadio('🛸 Колобок (FPV)', 'Зібрав FPV-дрон #' + s.kolobokFpvCount + ' на робочому місці! Репутація +0.2★!', 'ok');
          if (CS.Audio && CS.Audio.staffUpgrade) CS.Audio.staffUpgrade();
        }
        return;
      }

      // Периодически вместо обычной рутины Колобок уходит в Павильон или паяет FPV-дрон!
      if (actor.aiState === 'IDLE' && !actor.carryingId && !actor.cartId) {
        if (typeof actor.sideJobCooldown !== 'number') actor.sideJobCooldown = 20;
        actor.sideJobCooldown -= realDt;
        if (actor.sideJobCooldown <= 0) {
          var canPav = !CS.State.hasDepartment || CS.State.hasDepartment('dept_pavilion');
          var pickKind = (canPav && Math.random() < 0.50) ? 'pavilion' : 'fpv';
          if (startKolobokSideJobInternal(actor, pickKind)) return;
          actor.sideJobCooldown = 25;
        }
      }
    }

    // ==================== РАБОТА С ТЕЛЕЖКОЙ MAGLINER НА БОЛЬШИХ ЗАКАЗАХ (ДО 15 ПОЗИЦИЙ!) ====================
    if (actor.aiState === 'CART_LOAD_PICK') {
      var cEq = CS.State.getEquipmentById(actor.targetItemId);
      var myCart = (s.carts || []).find(function (c) { return c.id === actor.cartId; });
      if (!cEq || !myCart || !cEq.stationId || cEq.status === CS.STATUS.RENTED || myCart.items.length >= myCart.capacity) {
        if (myCart && myCart.claimedByNpc === actor.id && myCart.items.length === 0) myCart.claimedByNpc = null;
        releaseClaim(actor);
        actor.aiState = 'IDLE';
        return;
      }
      if (moveAlongPath(actor, speed * 1.05, realDt)) {
        cEq.status = CS.STATUS.CARRIED;
        cEq.stationId = null;
        cEq.misplacedByKrasnozhon = false;
        actor.carryingId = cEq.id;
        actor.aiState = 'CART_LOAD_PUT';
        CS.Audio.pelicanLatch();
        actor.path = CS.Map.findPath(actor.x / T, actor.y / T, Math.floor(myCart.x / T), Math.floor(myCart.y / T));
      }
      return;
    }

    if (actor.aiState === 'CART_LOAD_PUT') {
      var pEq = CS.State.getEquipmentById(actor.carryingId);
      var tCart = (s.carts || []).find(function (c) { return c.id === actor.cartId; });
      if (!pEq || !tCart) { actor.carryingId = null; actor.aiState = 'IDLE'; return; }
      if (moveAlongPath(actor, speed * 1.05, realDt)) {
        pEq.status = CS.STATUS.CART;
        pEq.stationId = null;
        pEq.claimedByNpc = null;
        tCart.items.push(pEq.id);
        actor.carryingId = null;
        actor.targetItemId = null;
        CS.Audio.pelicanLatch();
        if (CS.FX) CS.FX.trigger('CART_CONTACT', tCart.x, tCart.y - 6, { label: tCart.items.length + '/' + tCart.capacity });

        var bigO = s.orders.find(function (o) { return o.id === actor.cartOrderId && o.status === 'ACTIVE'; });
        var remForO = bigO ? bigO.requirements.filter(function (r) { return !r.fulfilled; }).length : 0;
        if (tCart.items.length >= Math.min(6, remForO) || tCart.items.length >= tCart.capacity || !bigO) {
          // Тележка загружена — катим к заказчику!
          actor.targetStationId = bigO ? bigO.targetStationId : 'dock_dispatch';
          actor.aiState = 'CART_DELIVER';
          say(actor, 'Везу Magliner (' + tCart.items.length + ' поз.) до замовника! 🛒', 2.8);
          CS.Audio.cartRoll();
          goToStation(actor, actor.targetStationId);
        } else {
          actor.aiState = 'IDLE';
          actor.workTimer = 0.1;
        }
      }
      return;
    }

    if (actor.aiState === 'CART_GO_TO_CART') {
      var gCart = (s.carts || []).find(function (c) { return c.id === actor.cartId; });
      if (!gCart || gCart.items.length === 0) {
        if (gCart && gCart.claimedByNpc === actor.id) gCart.claimedByNpc = null;
        actor.aiState = 'IDLE';
        return;
      }
      if (moveAlongPath(actor, speed * 1.05, realDt)) {
        actor.aiState = 'CART_DELIVER';
        say(actor, 'Кочу тележку Magliner (' + gCart.items.length + ' поз.)!', 2.6);
        CS.Audio.cartRoll();
        goToStation(actor, actor.targetStationId || 'dock_dispatch');
      }
      return;
    }

    if (actor.aiState === 'CART_DELIVER') {
      var dCart = (s.carts || []).find(function (c) { return c.id === actor.cartId; });
      if (!dCart || dCart.items.length === 0) {
        if (dCart && dCart.claimedByNpc === actor.id) dCart.claimedByNpc = null;
        actor.cartId = null;
        actor.aiState = 'IDLE';
        return;
      }
      var arrived = moveAlongPath(actor, speed * 0.96, realDt);
      // Тележка катится прямо перед кладовщиком!
      dCart.x = actor.x + (actor.facing === 'left' ? -12 : (actor.facing === 'right' ? 12 : 0));
      dCart.y = actor.y + (actor.facing === 'up' ? -10 : (actor.facing === 'down' ? 10 : 2));
      if (arrived) {
        var deliveredCnt = 0;
        for (var ci = dCart.items.length - 1; ci >= 0; ci--) {
          var ciEq = CS.State.getEquipmentById(dCart.items[ci]);
          if (!ciEq) { dCart.items.splice(ci, 1); continue; }
          var dRes = CS.Orders.deliverItem(ciEq, dCart.x, dCart.y - 10, actor.targetStationId || 'dock_dispatch', actor.id);
          if (dRes.ok) {
            dCart.items.splice(ci, 1);
            deliveredCnt++;
          }
        }
        if (deliveredCnt > 0 && CS.FX) {
          CS.FX.trigger('DISPATCH_DELIVER', dCart.x, dCart.y - 8, { stationId: actor.targetStationId, label: '🛒 ×' + deliveredCnt + '!' });
        }
        dCart.claimedByNpc = null;
        actor.cartId = null;
        actor.cartOrderId = null;
        actor.aiState = 'IDLE';
        actor.workTimer = 0.25;
      }
      return;
    }

    if (actor.aiState === 'ACCEPT_DELIVERY') {
      if (moveAlongPath(actor, speed, realDt)) {
        acceptSuppliersDelivery();
        actor.aiState = 'IDLE';
      }
      return;
    }

    if (actor.aiState === 'CCTV_CHECK') {
      if (moveAlongPath(actor, speed, realDt)) {
        actor.facing = 'up';
        checkCctvCameras(false);
        actor.aiState = 'IDLE';
        actor.workTimer = 3.0;
      }
      return;
    }

    // Витя оформляет акт недовоза мелочёвки дистанционно со своего ноутбука (не унося сам кейс со склада!)
    if (actor.aiState === 'CALL_MISSING_ACC') {
      if (moveAlongPath(actor, speed, realDt)) {
        actor.facing = 'up';
        var missItem = CS.State.getEquipmentById(actor.targetItemId);
        if (missItem && missItem.defects.indexOf('missing_acc') !== -1) {
          var mi = missItem.defects.indexOf('missing_acc');
          missItem.defects.splice(mi, 1);
          var comp = CS.DEFECTS.missing_acc.clientCompensation;
          var accLbl = missItem.missingAccName || 'мелочёвка';
          missItem.missingAccName = null;
          CS.State.addMoney(comp, 'compensationIncome', actor.x, actor.y - 16);
          CS.State.recordStaffCompanyEarning && CS.State.recordStaffCompanyEarning(actor.id, comp);
          CS.Audio.cashRegister();
          say(actor, '📞 Дозвонився клієнту! Оплатили недовоз (' + accLbl + '): +' + comp.toLocaleString('ru-RU') + ' ₴!', 4.0);
          CS.State.pushRadio('Витя (Офис)', '📞 Выставил счёт клиенту за недовоз (' + accLbl + ') по ' + missItem.shortName + ': +' + comp.toLocaleString('ru-RU') + ' ₴ (кейс остался на месте)!', 'ok');
        }
        actor.targetItemId = null;
        actor.aiState = 'IDLE';
        actor.workTimer = 2.6;
      }
      return;
    }

    if (actor.aiState === 'GO_CCTV_POST') {
      if (moveAlongPath(actor, speed, realDt)) {
        actor.facing = 'up';
        actor.aiState = 'IDLE';
        actor.workTimer = 2.5;
      }
      return;
    }

    if (actor.aiState === 'GO_YELL_HURRY') {
      if (moveAlongPath(actor, speed * 1.15, realDt)) {
        triggerVityaHurry(false);
        actor.aiState = 'IDLE';
        actor.workTimer = 3.2;
      }
      return;
    }

    if (actor.aiState === 'START_GENERATOR') {
      if (moveAlongPath(actor, speed * 1.15, realDt)) {
        if (s.generator.fuel > 0 && !s.generator.running) {
          s.generator.running = true;
          CS.Audio.generatorStart && CS.Audio.generatorStart();
          say(actor, 'Генератор MOVIE SOLUTIONS працює! Світло є!', 3.2);
          CS.State.pushRadio('Макс', 'Запустив кіногенератор MOVIE SOLUTIONS у дворі — світло та зарядки працюють!', 'ok');
        }
        actor.aiState = 'IDLE';
      }
      return;
    }

    if (actor.aiState === 'IDLE' || actor.aiState === 'IDLE_CARRY') {
      actor.walkFrame = 0;
      actor.workTimer -= realDt;
      if (actor.workTimer <= 0) {
        actor.workTimer = 0.85 + Math.random() * 0.45;
        assignCrewTask(actor);
      }
      return;
    }

    if (actor.aiState === 'GO_PICKUP') {
      var eq = CS.State.getEquipmentById(actor.targetItemId);
      if (!eq || !eq.stationId) { releaseClaim(actor); actor.aiState = 'IDLE'; return; }
      if (moveAlongPath(actor, speed, realDt)) {
        eq.status = CS.STATUS.CARRIED;
        eq.stationId = null;
        actor.carryingId = eq.id;
        actor.aiState = 'GO_DELIVER';
        goToStation(actor, actor.targetStationId);
      }
      return;
    }

    if (actor.aiState === 'GO_DELIVER') {
      var eqD = CS.State.getEquipmentById(actor.carryingId);
      var destSt = CS.Map.getStation(actor.targetStationId);
      if (!eqD || !destSt) { actor.carryingId = null; releaseClaim(actor); actor.aiState = 'IDLE'; return; }
      if (moveAlongPath(actor, speed, realDt)) {
        actor.carryingId = null;

        if (destSt.type === 'OFFICE') {
          // Закрытие акта недовоза на столе Вити!
          var mIdx = eqD.defects.indexOf('missing_acc');
          if (mIdx !== -1) {
            eqD.defects.splice(mIdx, 1);
            var comp = CS.DEFECTS.missing_acc.clientCompensation;
            CS.State.addMoney(comp, 'compensationIncome', actor.x, actor.y - 14);
            CS.Audio.cashRegister();
            CS.State.pushRadio('Витя', 'Закрыл акт недовоза (' + (eqD.missingAccName || 'мелочёвка') + ') по ' + eqD.shortName + ': +' + comp.toLocaleString('ru-RU') + ' ₴!', 'ok');
            eqD.missingAccName = null;
          }
          var backRack = CS.State.findRackForCategory(eqD.category);
          eqD.stationId = backRack ? backRack.id : null;
          eqD.status = (backRack && backRack.type === 'CHARGER') ? CS.STATUS.CHARGING : CS.STATUS.SHELF;
          releaseClaim(actor);
          actor.aiState = 'IDLE';
        } else if (destSt.type === 'DISPATCH_ZONE' || destSt.type === 'TEST_ROOM' || destSt.type === 'PAVILION_SET') {
          var deliv = CS.Orders.deliverItem(eqD, actor.x, actor.y - 12, destSt.id, actor.id);
          if (!deliv.ok) {
            var fb = CS.State.findRackForCategory(eqD.category);
            eqD.stationId = fb ? fb.id : null;
            eqD.status = (fb && fb.type === 'CHARGER') ? CS.STATUS.CHARGING : CS.STATUS.SHELF;
          }
          releaseClaim(actor);
          actor.aiState = 'IDLE';
        } else if (destSt.type === 'PRO_DROP') {
          eqD.stationId = destSt.id;
          eqD.status = eqD.defects.length > 0 ? CS.STATUS.BROKEN : CS.STATUS.SHELF;
          CS.Audio.placeCase();
          if (CS.FX) CS.FX.trigger('ELECTRONICS_FIX', (destSt.tx + 1.5) * T, (destSt.ty + 0.7) * T, { stationId: destSt.id });
          releaseClaim(actor);
          actor.aiState = 'IDLE';
        } else if (destSt.type === 'OPTICS_DROP') {
          eqD.stationId = destSt.id;
          eqD.status = CS.STATUS.OPTICS_READY;
          CS.Audio.placeCase();
          if (CS.FX) CS.FX.trigger('OPTICS_CLEAN', (destSt.tx + 1) * T, (destSt.ty + 0.7) * T, { stationId: destSt.id });
          releaseClaim(actor);
          actor.aiState = 'IDLE';
        } else if (destSt.type === 'CHARGER') {
          eqD.stationId = destSt.id;
          eqD.status = CS.STATUS.CHARGING;
          if (actor.id === 'zhenya' && eqD.charge !== null) {
            eqD.charge = Math.min(eqD.maxCharge || 100, eqD.charge + 15);
          }
          CS.Audio.chargeBeep();
          if (CS.FX) CS.FX.trigger('CHARGER_PLUG', (destSt.tx + 0.5) * T, (destSt.ty + 0.5) * T, { stationId: destSt.id });
          releaseClaim(actor);
          actor.aiState = 'IDLE';
        } else if (destSt.type === 'RACK') {
          eqD.stationId = destSt.id;
          eqD.status = CS.STATUS.SHELF;
          CS.Audio.placeCase();
          if (CS.FX) CS.FX.trigger('RACK_PLACE', (destSt.tx + destSt.tw / 2) * T, (destSt.ty + 0.5) * T, { stationId: destSt.id });
          releaseClaim(actor);
          actor.aiState = 'IDLE';
        } else if (destSt.type === 'DOLLY_BAY') {
          eqD.stationId = destSt.id;
          eqD.status = CS.STATUS.SHELF;
          if (CS.FX) CS.FX.trigger('DOLLY_CONTACT', (destSt.tx + 2.5) * T, (destSt.ty + 0.8) * T, { stationId: destSt.id });
          if (!eqD.prepped || !eqD.inspectedReturn || eqD.defects.length > 0) {
            actor.aiState = 'WORKING';
            actor.workDuration = 2.4 / (speedMult * crewUpgWork);
            actor.workTimer = actor.workDuration;
          } else {
            releaseClaim(actor);
            actor.aiState = 'IDLE';
          }
        } else if (destSt.type === 'PREP' || destSt.type === 'ELECTRONICS' || destSt.type === 'OPTICS' || destSt.type === 'WASH') {
          eqD.stationId = destSt.id;
          eqD.status = CS.STATUS.PREP;
          if (actor.role === 'TECH_CHECK' || actor.role === 'OPTICIAN' || actor.role === 'MANAGER') {
            var perkFast = 1.0;
            if (actor.id === 'kolobok' && destSt.type === 'ELECTRONICS') perkFast = 2.0;
            else if (actor.id === 'alexander' && destSt.type === 'OPTICS') perkFast = 2.2;
            else if (actor.id === 'lesha' && destSt.type === 'WASH') perkFast = 2.0;
            else if (actor.id === 'misha' && destSt.type === 'PREP') perkFast = 1.7;
            actor.aiState = 'WORKING';
            actor.workDuration = (2.6 / (speedMult * crewUpgWork)) / perkFast;
            actor.workTimer = actor.workDuration;
          } else {
            releaseClaim(actor);
            actor.aiState = 'IDLE';
          }
        } else {
          eqD.stationId = destSt.id;
          eqD.status = CS.STATUS.SHELF;
          releaseClaim(actor);
          actor.aiState = 'IDLE';
        }
      }
      return;
    }

    if (actor.aiState === 'GO_WORK') {
      if (moveAlongPath(actor, speed, realDt)) {
        var wst0 = CS.Map.getStation(actor.targetStationId);
        var pf = 1.0;
        if (wst0) {
          if (actor.id === 'kolobok' && wst0.type === 'ELECTRONICS') pf = 2.0;
          else if (actor.id === 'alexander' && wst0.type === 'OPTICS') pf = 2.2;
          else if (actor.id === 'lesha' && wst0.type === 'WASH') pf = 2.0;
          else if (actor.id === 'misha' && wst0.type === 'PREP') pf = 1.7;
          if (wst0.type === 'OPTICS' && s.upgrades.collimator_pro) pf *= 2.0;
          if (wst0.type === 'WASH' && s.upgrades.ultrasonic_wash) pf *= 2.5;
          if (wst0.type === 'DOLLY_BAY' && s.upgrades.dolly_winch) pf *= 2.0;
          if (s.upgrades.training_academy) pf *= 1.35;
        }
        actor.aiState = 'WORKING';
        actor.workDuration = (2.5 / (speedMult * crewUpgWork)) / pf;
        actor.workTimer = actor.workDuration;
      }
      return;
    }

    if (actor.aiState === 'WORKING') {
      var eqW = CS.State.getEquipmentById(actor.targetItemId);
      var wst = CS.Map.getStation(actor.targetStationId);
      if (!eqW || !wst) { releaseClaim(actor); actor.aiState = 'IDLE'; return; }
      actor.walkFrame = 0;
      actor.workTimer -= realDt;

      if (Math.random() < 0.24 && CS.Player) {
        var pCol = wst.type === 'WASH' ? '#38bdf8' : (wst.type === 'OPTICS' ? '#c084fc' : '#4ade80');
        CS.Player.spawnParticles((wst.tx + 1.5) * T, (wst.ty + 0.8) * T, pCol, wst.type === 'WASH' ? 2 : 1);
      }
      if (wst.type === 'WASH' && Math.random() < 0.14 && CS.FX) {
        CS.FX.trigger('WASH_CLEAN', (wst.tx + 1.5) * T, (wst.ty + 0.7) * T, { stationId: wst.id });
      }

      if (actor.workTimer <= 0) {
        if (!eqW.inspectedReturn) {
          eqW.inspectedReturn = true;
          if (eqW.hiddenDefects.length > 0) {
            var comp = 0;
            var foundNames = [];
            eqW.hiddenDefects.forEach(function (dId) {
              if (eqW.defects.indexOf(dId) === -1) eqW.defects.push(dId);
              if (CS.DEFECTS[dId]) {
                if (dId !== 'missing_acc') comp += CS.DEFECTS[dId].clientCompensation;
                foundNames.push(CS.DEFECTS[dId].short);
              }
            });
            eqW.hiddenDefects = [];
            // Перк Миши: +20% компенсации с клиента! + AI-камеры CCTV (+30%)
            if (actor.id === 'misha') comp = Math.round(comp * 1.20);
            if (s.upgrades && s.upgrades.smart_cctv_ai) comp = Math.round(comp * 1.30);
            if (comp > 0) {
              CS.State.addMoney(comp, 'compensationIncome', actor.x, actor.y - 14);
              CS.State.recordStaffCompanyEarning && CS.State.recordStaffCompanyEarning(actor.id, comp);
            }
            if (foundNames.length > 0) {
              CS.State.pushRadio(actor.name, 'На возврате ' + eqW.shortName + ' найдено: ' + foundNames.join(', ') + '!', 'warn');
            }
          }
        }
        var fixMap = {
          ELECTRONICS: ['sdi_burn', 'lemo_break'],
          MECHANICS: ['mech_jam', 'mount_play'],
          OPTICS: ['dirty_lens', 'ffd_shift', 'stiff_ring'],
          WASH: ['wet', 'dusty'],
          DOLLY_BAY: ['wet', 'dusty'],
          PREP: ['ronin_calib', 'unformatted'],
        };
        var fixable = fixMap[wst.type] || [];
        var parts = 0;
        var fixedWash = false;
        fixable.forEach(function (dId) {
          var idx = eqW.defects.indexOf(dId);
          if (idx !== -1) {
            eqW.defects.splice(idx, 1);
            parts += CS.State.getRepairCost(dId, actor.id);
            if (dId === 'wet' || dId === 'dusty') fixedWash = true;
          }
        });
        if (parts > 0) CS.State.addMoney(-parts, 'partsExpense', actor.x, actor.y - 12);
        eqW.condition = 100;
        if (fixedWash) {
          if (CS.Audio && CS.Audio.washSpray) CS.Audio.washSpray();
          if (CS.FX) CS.FX.trigger('WASH_CLEAN', (wst.tx + 1.5) * T, (wst.ty + 0.7) * T, { stationId: wst.id, label: '🫧 ЧИСТО И СУХО!' });
          CS.Player && CS.Player.spawnFloatingText(actor.x, actor.y - 18, actor.name + ': Помыто 🫧', '#38bdf8');
        }
        if (eqW.defects.length === 0) {
          eqW.prepped = true;
          if (!fixedWash) CS.Player && CS.Player.spawnFloatingText(actor.x, actor.y - 18, actor.name + ': Готово ✓', '#4ade80');
          // Качественное обслуживание/мойка/чистка оптики плавно поднимает рейтинг склада!
          CS.State.changeReputation(fixedWash || wst.type === 'OPTICS' ? 0.05 : 0.03);
        }
        releaseClaim(actor);
        actor.aiState = 'IDLE';
      }
    }
  }

  // ==================== PRO SERVICE: АНДРЕЙ (ЭЛЕКТРОНИКА) И МИША (МЕХАНИКА) ====================
  // Забирают сломанную технику со склада к себе в цех PRO Service, чинят и возвращают обратно на склад!
  function hasProDefectFor(eq, specialty) {
    if (!eq || !eq.defects || eq.defects.length === 0) return false;
    var list = specialty === 'ELECTRONICS' ? ['sdi_burn', 'lemo_break'] : ['mech_jam', 'mount_play'];
    return eq.defects.some(function (dId) { return list.indexOf(dId) !== -1; });
  }

  function updateProServiceMember(pm, realDt) {
    var s = CS.State.data;
    if (pm.speechTimer > 0) { pm.speechTimer -= realDt; if (pm.speechTimer <= 0) pm.speech = null; }

    var trainBoots = 1 + (CS.State.getStaffTrainingBonus ? CS.State.getStaffTrainingBonus('staff_boots') : 0);
    var trainTools = 1 + (CS.State.getStaffTrainingBonus ? CS.State.getStaffTrainingBonus('staff_tools') : 0);
    var speedMult = (s.upgrades.crew_coffee ? 1.25 : 1.0) * (s.upgrades.training_academy ? 1.35 : 1.0) * (s.upgrades.pro_diagnostics ? 1.5 : 1.0) * trainTools;
    var speed = (pm.speed || 62) * speedMult * trainBoots;
    var homeSt = CS.Map.getStation(pm.homeStationId);
    if (!homeSt) return;

    if (pm.aiState === 'IDLE') {
      pm.walkFrame = 0;
      pm.workTimer -= realDt;
      if (pm.workTimer > 0) return;
      pm.workTimer = 0.8 + Math.random() * 0.4;

      var onHome = CS.State.getItemsOnStation(homeSt.id);
      var benchWork = onHome.find(function (e) { return !e.claimedByNpc && hasProDefectFor(e, pm.specialty); });
      if (benchWork) {
        benchWork.claimedByNpc = pm.id;
        pm.targetItemId = benchWork.id;
        pm.aiState = 'GO_WORK';
        pm.statusText = 'Чинит ' + benchWork.shortName + ' в PRO Service';
        goToStation(pm, homeSt.id);
        return;
      }
      var benchDone = onHome.find(function (e) { return !e.claimedByNpc && !hasProDefectFor(e, pm.specialty); });
      if (benchDone) {
        var dropSt = findFreeStation('PRO_DROP');
        var retDest = dropSt || CS.State.findRackForCategory(benchDone.category);
        if (retDest) {
          benchDone.claimedByNpc = pm.id;
          pm.targetItemId = benchDone.id;
          pm.targetStationId = retDest.id;
          pm.aiState = 'GO_PICKUP_RETURN';
          pm.statusText = 'Возвращает ' + benchDone.shortName + ' на склад!';
          if (!pm.isHired) say(pm, 'Готово! Повертаю ' + benchDone.shortName + ' на склад!', 3.0);
          goToStation(pm, homeSt.id);
          return;
        }
      }

      // Если на верстаке есть место — ищем сломанную технику своего профиля по складу (приоритет PRO_DROP)!
      if (onHome.length < (homeSt.capacity || 4)) {
        var allBroken = s.equipment.filter(function (eq) {
          if (eq.claimedByNpc || !eq.stationId || eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
          var curS = CS.Map.getStation(eq.stationId);
          if (curS && (curS.type === 'ELECTRONICS' || curS.type === 'MECHANICS')) return false;
          return hasProDefectFor(eq, pm.specialty);
        });
        var target = allBroken.find(function (e) { return e.stationId === 'pro_service_drop' || e.stationId === 'pro_service_drop_2'; }) || allBroken[0];
        if (target) {
          target.claimedByNpc = pm.id;
          pm.targetItemId = target.id;
          pm.aiState = 'GO_PICKUP';
          pm.statusText = 'Идёт забирать ' + target.shortName + ' в PRO Service';
          if (!pm.isHired) {
            say(pm, 'Забираю ' + target.shortName + ' у PRO Service!', 3.2);
            CS.State.pushRadio(pm.name, 'Забираю ' + target.shortName + ' в PRO Service на ремонт (' + (pm.specialty === 'ELECTRONICS' ? 'электроника' : 'механика') + ')!', 'info');
          }
          goToStation(pm, target.stationId);
          return;
        }
      }

      // Возвращаемся на пост в PRO Service если отошли
      var distHome = Math.hypot(pm.x - (homeSt.interactTx * T + 8), pm.y - (homeSt.interactTy * T + 8));
      if (distHome > 24 && (!pm.path || pm.path.length === 0)) {
        goToStation(pm, homeSt.id);
        pm.aiState = 'GO_HOME';
      } else {
        pm.statusText = pm.specialty === 'ELECTRONICS' ? 'PRO Service: ждёт электронику' : 'PRO Service: ждёт механику';
      }
      return;
    }

    if (pm.aiState === 'GO_HOME') {
      if (moveAlongPath(pm, speed, realDt)) pm.aiState = 'IDLE';
      return;
    }

    if (pm.aiState === 'GO_PICKUP') {
      var eqP = CS.State.getEquipmentById(pm.targetItemId);
      if (!eqP || !eqP.stationId) { releaseClaim(pm); pm.aiState = 'IDLE'; return; }
      if (moveAlongPath(pm, speed, realDt)) {
        eqP.status = CS.STATUS.CARRIED;
        eqP.stationId = null;
        pm.carryingId = eqP.id;
        pm.aiState = 'GO_SHOP';
        pm.statusText = 'Несёт ' + eqP.shortName + ' в цех PRO Service';
        CS.Audio.pelicanLatch();
        goToStation(pm, homeSt.id);
      }
      return;
    }

    if (pm.aiState === 'GO_SHOP') {
      var eqS = CS.State.getEquipmentById(pm.carryingId);
      if (!eqS) { pm.carryingId = null; releaseClaim(pm); pm.aiState = 'IDLE'; return; }
      if (moveAlongPath(pm, speed, realDt)) {
        pm.carryingId = null;
        eqS.stationId = homeSt.id;
        eqS.status = CS.STATUS.PREP;
        CS.Audio.placeCase();
        pm.aiState = 'WORKING';
        pm.workDuration = 3.6 / speedMult;
        pm.workTimer = pm.workDuration;
        pm.statusText = 'Ремонтирует ' + eqS.shortName + '...';
      }
      return;
    }

    if (pm.aiState === 'GO_WORK') {
      if (moveAlongPath(pm, speed, realDt)) {
        pm.aiState = 'WORKING';
        pm.workDuration = 3.6 / speedMult;
        pm.workTimer = pm.workDuration;
      }
      return;
    }

    if (pm.aiState === 'WORKING') {
      var eqW = CS.State.getEquipmentById(pm.targetItemId);
      if (!eqW) { releaseClaim(pm); pm.aiState = 'IDLE'; return; }
      pm.walkFrame = 0;
      pm.workTimer -= realDt;

      if (Math.random() < 0.14 && CS.FX) {
        CS.FX.trigger(pm.specialty === 'ELECTRONICS' ? 'ELECTRONICS_FIX' : 'MECHANICS_FIX', (homeSt.tx + 1.5) * T, (homeSt.ty + 0.7) * T, { stationId: homeSt.id });
      }

      if (pm.workTimer <= 0) {
        var fixList = pm.specialty === 'ELECTRONICS' ? ['sdi_burn', 'lemo_break'] : ['mech_jam', 'mount_play'];
        var parts = 0;
        fixList.forEach(function (dId) {
          var idx = eqW.defects.indexOf(dId);
          if (idx !== -1) {
            eqW.defects.splice(idx, 1);
            parts += CS.State.getRepairCost(dId, pm.id);
          }
        });
        if (parts > 0) CS.State.addMoney(-parts, 'partsExpense', pm.x, pm.y - 12);
        eqW.condition = 100;
        if (eqW.defects.length === 0) eqW.prepped = true;
        CS.Audio.prepDone();
        if (CS.FX) CS.FX.trigger(pm.specialty === 'ELECTRONICS' ? 'ELECTRONICS_FIX' : 'MECHANICS_FIX', (homeSt.tx + 1.5) * T, (homeSt.ty + 0.7) * T, { stationId: homeSt.id, label: '✅ PRO OK' });
        CS.Player && CS.Player.spawnFloatingText(pm.x, pm.y - 18, pm.name + ': Починено ✓', '#4ade80');
        releaseClaim(pm);
        pm.aiState = 'IDLE';
        pm.workTimer = 0.2;
      }
      return;
    }

    if (pm.aiState === 'GO_PICKUP_RETURN') {
      var eqR = CS.State.getEquipmentById(pm.targetItemId);
      if (!eqR || !eqR.stationId) { releaseClaim(pm); pm.aiState = 'IDLE'; return; }
      if (moveAlongPath(pm, speed, realDt)) {
        eqR.status = CS.STATUS.CARRIED;
        eqR.stationId = null;
        pm.carryingId = eqR.id;
        pm.aiState = 'GO_RETURN';
        goToStation(pm, pm.targetStationId);
      }
      return;
    }

    if (pm.aiState === 'GO_RETURN') {
      var eqRet = CS.State.getEquipmentById(pm.carryingId);
      var destR = CS.Map.getStation(pm.targetStationId);
      if (!eqRet || !destR) { pm.carryingId = null; releaseClaim(pm); pm.aiState = 'IDLE'; return; }
      if (moveAlongPath(pm, speed, realDt)) {
        pm.carryingId = null;
        eqRet.stationId = destR.id;
        eqRet.status = CS.STATUS.SHELF;
        CS.Audio.placeCase();
        CS.State.pushRadio(pm.name, '✅ Починил и вернул на склад ' + eqRet.shortName + '!', 'ok');
        CS.UI && CS.UI.toast('🔧 ' + pm.name + ' (PRO Service) вернул починенную ' + eqRet.shortName + ' на склад!', 'success');
        releaseClaim(pm);
        pm.aiState = 'GO_HOME';
        goToStation(pm, homeSt.id);
      }
    }
  }

  // ==================== ПРИХОДЯЩИЙ МАСТЕР ОПТИКИ КОЗЛОВ (ПОМОГАЕТ АЛЕКСАНДРУ ПЕРИОДИЧЕСКИ!) ====================
  function isOpticsWorkNeeded(eq) {
    if (!eq || eq.category !== 'LENS') return false;
    if (eq.status === CS.STATUS.RENTED || eq.status === CS.STATUS.CARRIED || eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
    var hasOptDefect = eq.defects && eq.defects.some(function (d) {
      return d === 'dirty_lens' || d === 'ffd_shift' || d === 'stiff_ring';
    });
    return hasOptDefect || !eq.inspectedReturn || !eq.prepped;
  }

  function updateKozlov(realDt) {
    var s = CS.State.data;
    var kz = s.kozlov;
    if (!kz) return;
    if (kz.speechTimer > 0) { kz.speechTimer -= realDt; if (kz.speechTimer <= 0) kz.speech = null; }

    var opticsSt = CS.Map.getStation('service_optics');
    if (!opticsSt) return;
    var speedMult = s.upgrades && s.upgrades.crew_coffee ? 1.25 : 1.0;
    var speed = 64 * speedMult;

    if (kz.aiState === 'AWAY') {
      kz.present = false;
      var dirtyLensCount = s.equipment.filter(isOpticsWorkNeeded).length;
      // Когда оптики на чистку много — Козлов приходит быстрее, но всё равно с паузами (не постоянно!)
      var rate = dirtyLensCount > 0 ? 1.7 : 1.0;
      kz.visitTimer -= realDt * rate;
      if (kz.visitTimer <= 0) {
        kz.present = true;
        kz.x = 33 * T + 8;
        kz.y = 21 * T + 8;
        kz.carryingId = null;
        kz.targetItemId = null;
        kz.stayTimer = 58 + Math.random() * 24; // ~1 минута помощи, потом уходит по делам
        kz.aiState = 'ENTER';
        kz.path = CS.Map.findPath(33, 21, opticsSt.interactTx, opticsSt.interactTy);
        say(kz, 'Сашо, привіт! Зайшов допомогти з оптикою!', 3.6);
        var alex = CS.State.getCrewById('alexander');
        if (alex && !alex.speech) say(alex, 'О, Козлов! Якраз вчасно, заходь!', 3.2);
        CS.Audio.click();
        CS.State.pushRadio('🔬 Оптика', 'На помощь Александру в кабинет оптики пришёл мастер Козлов!', 'ok');
        CS.UI && CS.UI.toast('🔬 Мастер Козлов зашёл помочь Александру с оптикой!', 'info');
      }
      return;
    }

    // Таймер визита тикает, пока Козлов на складе
    kz.stayTimer -= realDt;

    if (kz.aiState === 'ENTER') {
      if (moveAlongPath(kz, speed, realDt)) {
        kz.aiState = 'IDLE';
        kz.workTimer = 0.25;
      }
      return;
    }

    if (kz.aiState === 'LEAVE') {
      if (moveAlongPath(kz, speed, realDt)) {
        kz.present = false;
        kz.aiState = 'AWAY';
        kz.path = [];
        kz.visitTimer = 78 + Math.random() * 44; // Вернётся через паузу (не всё время на складе)
      }
      return;
    }

    if (kz.aiState === 'IDLE') {
      kz.walkFrame = 0;
      // Время визита вышло и руки свободны -> прощаемся и уходим!
      if (kz.stayTimer <= 0 && !kz.carryingId) {
        releaseClaim(kz);
        kz.aiState = 'LEAVE';
        kz.path = CS.Map.findPath(kz.x / T, kz.y / T, 33, 21);
        say(kz, 'Все, Олександре, я побіг! Пізніше ще заскочу!', 3.6);
        CS.State.pushRadio('🔬 Оптика', 'Козлов закончил помогать Александру и ушёл со склада (зайдёт позже).', 'info');
        return;
      }

      kz.workTimer -= realDt;
      if (kz.workTimer > 0) return;
      kz.workTimer = 0.75 + Math.random() * 0.4;

      var onOptics = CS.State.getItemsOnStation(opticsSt.id);
      // 1. На столе оптики лежит объектив, требующий чистки/юстировки/проверки
      var workOnBench = onOptics.find(function (e) { return !e.claimedByNpc && isOpticsWorkNeeded(e); });
      if (workOnBench) {
        workOnBench.claimedByNpc = kz.id;
        kz.targetItemId = workOnBench.id;
        kz.targetStationId = opticsSt.id;
        kz.aiState = 'GO_WORK';
        goToStation(kz, opticsSt.id);
        return;
      }

      // 2. На столе лежит уже чистая оптика -> относим её на тумбу чистой оптики или на стеллаж оптики!
      var doneOnBench = onOptics.find(function (e) {
        return !e.claimedByNpc && e.category === 'LENS' && e.prepped && e.inspectedReturn && e.defects.length === 0;
      });
      if (doneOnBench) {
        var dropSt = CS.Map.getStation('warehouse1_drop');
        var dest = (dropSt && CS.State.getItemsOnStation(dropSt.id).length < dropSt.capacity)
          ? dropSt
          : CS.State.findRackForCategory('LENS');
        if (dest) {
          doneOnBench.claimedByNpc = kz.id;
          kz.targetItemId = doneOnBench.id;
          kz.targetStationId = dest.id;
          kz.aiState = 'GO_PICKUP_DROP';
          goToStation(kz, opticsSt.id);
          return;
        }
      }

      // 3. Есть место на столе оптики -> ищем грязный/непроверенный объектив по всему складу!
      if (onOptics.length < (opticsSt.capacity || 4)) {
        var candidates = s.equipment.filter(function (e) {
          return !e.claimedByNpc && e.stationId && e.stationId !== opticsSt.id && isOpticsWorkNeeded(e);
        });
        // Приоритет — объективы с возврата или с дефектами оптики
        candidates.sort(function (a, b) {
          var sa = (a.stationId === 'dock_return' ? 3 : 0) + (a.defects.length > 0 ? 2 : 0);
          var sb = (b.stationId === 'dock_return' ? 3 : 0) + (b.defects.length > 0 ? 2 : 0);
          return sb - sa;
        });
        if (candidates[0]) {
          var pickEq = candidates[0];
          pickEq.claimedByNpc = kz.id;
          kz.targetItemId = pickEq.id;
          kz.targetStationId = opticsSt.id;
          kz.aiState = 'GO_PICKUP';
          say(kz, 'Забираю ' + pickEq.shortName + ' до Олександра!', 2.6);
          goToStation(kz, pickEq.stationId);
          return;
        }
      }

      // 4. Оптика чистая — ждём в кабинете оптики рядом с Александром и общаемся
      var distOpt = Math.hypot(kz.x - ((opticsSt.interactTx + 1) * T + 8), kz.y - (opticsSt.interactTy * T + 8));
      if (distOpt > 22 && (!kz.path || kz.path.length === 0)) {
        kz.path = CS.Map.findPath(kz.x / T, kz.y / T, opticsSt.interactTx + 1, opticsSt.interactTy);
        kz.aiState = 'ENTER';
      } else if (Math.random() < 0.08 && !kz.speech) {
        say(kz, pick([
          'Скло як сльоза! Cooke і Zeiss готові!',
          'Сашо, перевірю ще FFD і побіжу далі!',
          'Якщо принесуть пильний сет — одразу протру!',
        ]), 3.0);
      }
      return;
    }

    if (kz.aiState === 'GO_PICKUP') {
      var eqP = CS.State.getEquipmentById(kz.targetItemId);
      if (!eqP || !eqP.stationId) { releaseClaim(kz); kz.aiState = 'IDLE'; return; }
      if (moveAlongPath(kz, speed, realDt)) {
        eqP.status = CS.STATUS.CARRIED;
        eqP.stationId = null;
        kz.carryingId = eqP.id;
        kz.aiState = 'GO_PUT';
        CS.Audio.pelicanLatch();
        goToStation(kz, opticsSt.id);
      }
      return;
    }

    if (kz.aiState === 'GO_PUT') {
      var eqPut = CS.State.getEquipmentById(kz.carryingId);
      if (!eqPut) { kz.carryingId = null; releaseClaim(kz); kz.aiState = 'IDLE'; return; }
      if (moveAlongPath(kz, speed, realDt)) {
        kz.carryingId = null;
        eqPut.stationId = opticsSt.id;
        eqPut.status = CS.STATUS.PREP;
        CS.Audio.placeCase();
        kz.aiState = 'WORKING';
        kz.workDuration = 1.8 / speedMult;
        kz.workTimer = kz.workDuration;
      }
      return;
    }

    if (kz.aiState === 'GO_WORK') {
      if (moveAlongPath(kz, speed, realDt)) {
        kz.aiState = 'WORKING';
        kz.workDuration = 1.8 / speedMult;
        kz.workTimer = kz.workDuration;
      }
      return;
    }

    if (kz.aiState === 'WORKING') {
      var eqW = CS.State.getEquipmentById(kz.targetItemId);
      if (!eqW) { releaseClaim(kz); kz.aiState = 'IDLE'; return; }
      kz.walkFrame = 0;
      kz.workTimer -= realDt;

      if (Math.random() < 0.16 && CS.FX) {
        CS.FX.trigger('OPTICS_CLEAN', (opticsSt.tx + 1.5) * T, (opticsSt.ty + 0.7) * T, { stationId: opticsSt.id });
      }

      if (kz.workTimer <= 0) {
        if (!eqW.inspectedReturn) {
          eqW.inspectedReturn = true;
          if (eqW.hiddenDefects && eqW.hiddenDefects.length > 0) {
            var comp = 0;
            eqW.hiddenDefects.forEach(function (dId) {
              if (eqW.defects.indexOf(dId) === -1) eqW.defects.push(dId);
              if (CS.DEFECTS[dId] && dId !== 'missing_acc') comp += CS.DEFECTS[dId].clientCompensation;
            });
            eqW.hiddenDefects = [];
            if (comp > 0) CS.State.addMoney(comp, 'compensationIncome', kz.x, kz.y - 14);
          }
        }
        var optFixes = ['dirty_lens', 'ffd_shift', 'stiff_ring'];
        var parts = 0;
        optFixes.forEach(function (dId) {
          var idx = eqW.defects.indexOf(dId);
          if (idx !== -1) {
            eqW.defects.splice(idx, 1);
            parts += CS.State.getRepairCost(dId, 'alexander'); // Скидка оптического цеха!
          }
        });
        if (parts > 0) CS.State.addMoney(-parts, 'partsExpense', kz.x, kz.y - 12);
        eqW.condition = 100;
        if (eqW.defects.length === 0) eqW.prepped = true;
        if (CS.Audio.opticsPuff) CS.Audio.opticsPuff(); else CS.Audio.prepDone();
        if (CS.FX) CS.FX.trigger('OPTICS_CLEAN', (opticsSt.tx + 1.5) * T, (opticsSt.ty + 0.7) * T, { stationId: opticsSt.id, label: '🔬 КОЗЛОВ ✓' });
        CS.Player && CS.Player.spawnFloatingText(kz.x, kz.y - 18, 'Козлов: ' + eqW.shortName + ' ✓', '#c7d2fe');
        releaseClaim(kz);
        kz.aiState = 'IDLE';
        kz.workTimer = 0.2;
      }
      return;
    }

    if (kz.aiState === 'GO_PICKUP_DROP') {
      var eqD = CS.State.getEquipmentById(kz.targetItemId);
      if (!eqD || !eqD.stationId) { releaseClaim(kz); kz.aiState = 'IDLE'; return; }
      if (moveAlongPath(kz, speed, realDt)) {
        eqD.status = CS.STATUS.CARRIED;
        eqD.stationId = null;
        kz.carryingId = eqD.id;
        kz.aiState = 'GO_DROP';
        goToStation(kz, kz.targetStationId);
      }
      return;
    }

    if (kz.aiState === 'GO_DROP') {
      var eqDrop = CS.State.getEquipmentById(kz.carryingId);
      var destSt = CS.Map.getStation(kz.targetStationId);
      if (!eqDrop || !destSt) { kz.carryingId = null; releaseClaim(kz); kz.aiState = 'IDLE'; return; }
      if (moveAlongPath(kz, speed, realDt)) {
        kz.carryingId = null;
        eqDrop.stationId = destSt.id;
        eqDrop.status = destSt.type === 'OPTICS_DROP' ? CS.STATUS.OPTICS_READY : CS.STATUS.SHELF;
        CS.Audio.placeCase();
        if (CS.FX) CS.FX.trigger('OPTICS_CLEAN', (destSt.tx + destSt.tw / 2) * T, (destSt.ty + 0.6) * T, { stationId: destSt.id });
        releaseClaim(kz);
        kz.aiState = 'IDLE';
        kz.workTimer = 0.25;
      }
    }
  }

  // ==================== РЕАЛЬНАЯ ИНСПЕКЦИЯ ГЛАВНОГО ЧАБАННОГО (СКЛАДЫ + PRO SERVICE) ====================
  function inspectWarehouseIssues() {
    var s = CS.State.data;
    var issues = [];

    var wetBad = s.equipment.filter(function (e) {
      return e.defects.indexOf('wet') !== -1 && e.stationId !== 'service_wash';
    });
    if (wetBad.length > 0) issues.push('мокрый кейс (' + wetBad[0].shortName + ') не на сушке!');

    var stolenBad = CS.State.getItemsOnStation('krasnozhon_desk').filter(function (e) {
      return !s.kuzmenkoOrder || e.catalogId !== s.kuzmenkoOrder.catalogId;
    });
    if (stolenBad.length > 0) issues.push('Красножон натаскал лишней техники!');

    var lowBat = s.equipment.filter(function (e) {
      return e.charge !== null && e.charge < 45 && e.status !== CS.STATUS.CHARGING && e.status !== CS.STATUS.RENTED && e.status !== CS.STATUS.UNLOADING;
    });
    if (lowBat.length > 0) issues.push('батареи разряжены вне Battery Wall!');

    var missingBad = s.equipment.filter(function (e) {
      return e.defects.indexOf('missing_acc') !== -1;
    });
    if (missingBad.length > 0) issues.push('не закрыт акт недовоза по ' + missingBad[0].shortName + '!');

    if (CS.State.isPowerOut()) {
      issues.push('в цеху темно — почему генератор MOVIE SOLUTIONS не запущен?!');
    }

    return issues;
  }

  function updateChabannyi(realDt) {
    var s = CS.State.data;
    var ch = s.chabannyi;
    if (!ch) return;
    if (ch.speechTimer > 0) { ch.speechTimer -= realDt; if (ch.speechTimer <= 0) ch.speech = null; }

    var speed = 48;
    if (ch.aiState === 'AWAY') {
      ch.present = false;
      ch.visitTimer -= realDt;
      if (ch.visitTimer <= 0) {
        ch.present = true;
        ch.x = 33 * T + 8; ch.y = 21 * T + 8;
        ch.aiState = 'GO_VITIA';
        ch.lastInspectionIssues = inspectWarehouseIssues();
        say(ch, 'Так, перевіримо порядок у MOVIE SOLUTIONS...', 3.4);
        CS.Audio.eventAlert();
        CS.State.pushRadio('Охрана', '👔 Главный Чабанный зашёл на базу с проверкой!', 'warn');
        CS.UI && CS.UI.toast('👔 Главный Чабанный пришёл с инспекцией склада!', 'warn');
        var vitya = CS.State.getCrewById('vitya');
        if (vitya) ch.path = CS.Map.findPath(33, 21, Math.floor(vitya.x / T), Math.floor(vitya.y / T));
      }
      return;
    }

    if (ch.aiState === 'GO_VITIA') {
      var vit = CS.State.getCrewById('vitya');
      if (moveAlongPath(ch, speed, realDt) || (vit && Math.hypot(ch.x - vit.x, ch.y - vit.y) < 28)) {
        ch.aiState = 'SCOLD_VITIA';
        ch.scoldTimer = 4.5;
        ch.walkFrame = 0;
        var issues = inspectWarehouseIssues();
        ch.lastInspectionIssues = issues;

        if (issues.length === 0) {
          // ИДЕАЛЬНЫЙ ПОРЯДОК -> ПРЕМИЯ!
          say(ch, 'Оце порядок! Справжній MOVIE SOLUTIONS! Премія +3 000 ₴!', 4.2);
          if (vit) say(vit, 'Дякуємо, шеф! Працюємо на рівні!', 3.8);
          CS.State.addMoney(3000, 'compensationIncome', ch.x, ch.y - 16);
          CS.State.changeReputation(0.35, ch.x, ch.y - 24);
          CS.Audio.cashRegister();
          CS.State.pushRadio('Чабанный', '✅ Идеальный порядок на базе! Выписал команде премию +3 000 ₴ и +0.35 ★!', 'ok');
          CS.UI && CS.UI.toast('🏆 Инспекция Чабанного: ИДЕАЛЬНЫЙ ПОРЯДОК! Премия +3 000 ₴!', 'success');
        } else {
          // ЕСТЬ РЕАЛЬНЫЕ НАРУШЕНИЯ -> ШТРАФ (Витя смягчает на 50%!)
          var rawFine = Math.min(4800, issues.length * 1400);
          var fine = (s.activeCrewId === 'vitya') ? Math.round(rawFine * 0.5) : rawFine;
          say(ch, 'Вітя! ' + issues[0], 4.2);
          if (vit) say(vit, s.activeCrewId === 'vitya' ? 'Шеф, вже вирішую! (-50% штраф)' : 'Вибачте, зараз наведемо лад!', 3.8);
          CS.State.addMoney(-fine, 'penalties', ch.x, ch.y - 16);
          CS.State.changeReputation(-0.15, ch.x, ch.y - 24);
          CS.Audio.error();
          CS.State.pushRadio('Чабанный', '❌ Инспекция нашла ' + issues.length + ' нар.: ' + issues[0] + ' (штраф -' + fine.toLocaleString('ru-RU') + ' ₴)', 'danger');
          CS.UI && CS.UI.toast('⚠️ Чабанный оштрафовал склад (-' + fine.toLocaleString('ru-RU') + ' ₴): ' + issues[0], 'danger');
        }
      }
      return;
    }

    if (ch.aiState === 'SCOLD_VITIA') {
      ch.scoldTimer -= realDt;
      if (ch.scoldTimer <= 0) {
        // Чабанный также ГЛАВНЫЙ в PRO Service — идёт инспектировать Андрея и Мишу PRO!
        ch.aiState = 'GO_PRO_SERVICE';
        var proPos = getStationPos('pro_service_drop') || { tx: 52, ty: 7 };
        ch.path = CS.Map.findPath(ch.x / T, ch.y / T, proPos.tx, proPos.ty);
        say(ch, 'Тепер зайду до себе в PRO Service до Андрія й Міші!', 3.2);
      }
      return;
    }

    if (ch.aiState === 'GO_PRO_SERVICE') {
      if (moveAlongPath(ch, speed, realDt)) {
        ch.aiState = 'CHECK_PRO_SERVICE';
        ch.scoldTimer = 3.8;
        ch.walkFrame = 0;
        var waitingPro = s.equipment.filter(function (e) {
          return hasProDefectFor(e, 'ELECTRONICS') || hasProDefectFor(e, 'MECHANICS');
        }).length;
        var andrey = s.proServiceCrew && s.proServiceCrew[0];
        var misha = s.proServiceCrew && s.proServiceCrew[1];
        if (waitingPro === 0) {
          say(ch, 'Андрій, Міша — у PRO Service порядок, молодці!', 3.6);
          if (andrey) say(andrey, 'Тримаємо марку, шеф!', 3.0);
        } else {
          say(ch, 'PRO Service! ' + waitingPro + ' поз. чекають ремонту, швидше!', 3.6);
          if (misha) say(misha, 'Вже забираємо на ремонт, шеф!', 3.2);
        }
      }
      return;
    }

    if (ch.aiState === 'CHECK_PRO_SERVICE') {
      ch.scoldTimer -= realDt;
      if (ch.scoldTimer <= 0) {
        var stolenCheck = CS.State.getItemsOnStation('krasnozhon_desk').filter(function (e) {
          return !s.kuzmenkoOrder || e.catalogId !== s.kuzmenkoOrder.catalogId;
        });
        if (stolenCheck.length > 0) {
          ch.aiState = 'GO_KRASNOZHON';
          var kr = CS.State.getCrewById('krasnozhon');
          if (kr) ch.path = CS.Map.findPath(ch.x / T, ch.y / T, Math.floor(kr.x / T), Math.floor(kr.y / T));
        } else {
          ch.aiState = 'LEAVE';
          say(ch, ch.lastInspectionIssues.length === 0 ? 'Так тримати, MOVIE SOLUTIONS і PRO Service!' : 'Щоб до вечора все блищало!', 3.2);
          ch.path = CS.Map.findPath(ch.x / T, ch.y / T, 33, 21);
        }
      }
      return;
    }

    if (ch.aiState === 'GO_KRASNOZHON') {
      var kr2 = CS.State.getCrewById('krasnozhon');
      if (moveAlongPath(ch, speed, realDt) || (kr2 && Math.hypot(ch.x - kr2.x, ch.y - kr2.y) < 28)) {
        ch.aiState = 'SCOLD_KRASNOZHON';
        ch.scoldTimer = 3.8;
        ch.walkFrame = 0;
        say(ch, 'Красножон! Опять тащишь технику с выдачи?!', 3.8);
        if (kr2) say(kr2, 'Это Кузьменко просил! Всё пропало!', 3.4);
        CS.Audio.error();
      }
      return;
    }

    if (ch.aiState === 'SCOLD_KRASNOZHON') {
      ch.scoldTimer -= realDt;
      if (ch.scoldTimer <= 0) {
        ch.aiState = 'LEAVE';
        say(ch, 'Чтобы к вечеру всё блестело!', 3.2);
        ch.path = CS.Map.findPath(ch.x / T, ch.y / T, 33, 21);
      }
      return;
    }

    if (ch.aiState === 'LEAVE') {
      if (moveAlongPath(ch, speed, realDt)) {
        ch.aiState = 'AWAY';
        ch.present = false;
        ch.visitTimer = 78 + Math.random() * 35;
      }
    }
  }

  // ==================== МИША (ПЕРЕВОЗЧИК) — ЗАБИРАЕТ СО СТЕЛЛАЖА ПРОДАЖИ У КРАСНОЖОНА ДЛЯ КУЗЬМЕНКО ====================
  var SALES_COURIER_SPAWN = { tx: 35, ty: 20 };

  function pickSalesRackItemForMisha(items, s) {
    if (!items || items.length === 0) return null;
    // 1. Высший приоритет: позиция из активного распоряжения Кузьменко!
    if (s && s.kuzmenkoOrder) {
      var kuzMatch = items.find(function (e) { return e.catalogId === s.kuzmenkoOrder.catalogId; });
      if (kuzMatch) return kuzMatch;
    }
    // 2. Далее — полностью подготовленная техника на стеллаже Продажи
    var ready = items.find(function (e) {
      return e.prepped && e.defects.length === 0 && e.hiddenDefects.length === 0 && e.inspectedReturn && (e.charge === null || e.charge >= 80);
    });
    return ready || items[0];
  }

  function dispatchMishaSalesPickupInternal(urgent) {
    var s = CS.State.data;
    if (!s || !s.salesBuyer) return false;
    var b = s.salesBuyer;
    b.name = 'Миша (Перевозчик)';
    b.roleTitle = 'Перевозчик для Кузьменко';
    if (b.aiState === 'AWAY') {
      var cap = urgent ? 1.5 : 3.5;
      b.visitTimer = Math.min(typeof b.visitTimer === 'number' ? b.visitTimer : cap, cap);
      return true;
    }
    if (b.aiState === 'LEAVING' && !b.carryingSpriteId) {
      var salesPos = getStationPos('sales_rack') || { tx: 30, ty: 6 };
      b.aiState = 'ARRIVING';
      b.path = CS.Map.findPath(Math.round(b.x / T), Math.round(b.y / T), salesPos.tx, salesPos.ty);
      say(b, 'Повернусь — заберу техніку для Кузьменка! 🚐', 3.0);
      return true;
    }
    return false;
  }

  function updateSalesBuyer(realDt) {
    var s = CS.State.data;
    var b = s.salesBuyer;
    if (!b) return;
    if (b.speechTimer > 0) { b.speechTimer -= realDt; if (b.speechTimer <= 0) b.speech = null; }

    var speed = 78;
    var salesPos = getStationPos('sales_rack') || { tx: 30, ty: 6 };
    var targetPxX = salesPos.tx * T + 8;
    var targetPxY = salesPos.ty * T + 8;
    var exitPxX = SALES_COURIER_SPAWN.tx * T + 8;
    var exitPxY = SALES_COURIER_SPAWN.ty * T + 8;

    if (b.aiState === 'AWAY') {
      b.present = false;
      var waitingItems = CS.State.getItemsOnStation('sales_rack');
      if (waitingItems.length > 0) {
        var hasKuzItem = !!(s.kuzmenkoOrder && waitingItems.some(function (e) { return e.catalogId === s.kuzmenkoOrder.catalogId; }));
        var maxWait = hasKuzItem ? 2.5 : 10.0;
        if (b.visitTimer > maxWait) b.visitTimer = maxWait;
      }
      b.visitTimer -= realDt;
      if (b.visitTimer <= 0) {
        var rackItems = CS.State.getItemsOnStation('sales_rack');
        if (rackItems.length === 0) {
          b.visitTimer = 6;
          return;
        }
        b.name = 'Миша (Перевозчик)';
        b.roleTitle = 'Перевозчик для Кузьменко';
        b.shirt = '#1f2937';
        b.vest = '#374151';
        b.pants = '#0f172a';
        b.hair = '#2b1d14';
        b.hat = '#111827';
        b.present = true;
        b.carryingSpriteId = null;
        b.chosenItemId = null;
        b.x = exitPxX;
        b.y = exitPxY;
        b.aiState = 'ARRIVING';
        b.path = CS.Map.findPath(SALES_COURIER_SPAWN.tx, SALES_COURIER_SPAWN.ty, salesPos.tx, salesPos.ty);
        say(b, 'Привіт! Я Міша (перевізник) — йду забирати для Кузьменка! 🚐', 3.8);
        CS.State.pushRadio('Продажи', '🚐 Миша (Перевозчик) идёт к стеллажу Продажи у Красножона забирать технику для Кузьменко!', 'info');
      }
      return;
    }

    if (b.aiState === 'ARRIVING') {
      b.present = true;
      var distToRack = Math.hypot(b.x - targetPxX, b.y - targetPxY);
      if ((!b.path || b.path.length === 0) && distToRack > T * 1.6) {
        b.path = CS.Map.findPath(Math.round(b.x / T), Math.round(b.y / T), salesPos.tx, salesPos.ty);
        if (!b.path || b.path.length === 0) {
          b.path = [{ tx: salesPos.tx, ty: salesPos.ty }];
        }
      }
      if (moveAlongPath(b, speed, realDt)) {
        b.facing = 'up';
        b.walkFrame = 0;
        var items = CS.State.getItemsOnStation('sales_rack');
        if (items.length === 0) {
          say(b, 'На стелажі Продажу порожньо — заїду пізніше!', 3.2);
          b.aiState = 'LEAVING';
          b.path = CS.Map.findPath(Math.round(b.x / T), Math.round(b.y / T), SALES_COURIER_SPAWN.tx, SALES_COURIER_SPAWN.ty);
          return;
        }
        var chosen = pickSalesRackItemForMisha(items, s);
        b.chosenItemId = chosen.id;
        b.browseTimer = (s.kuzmenkoOrder && chosen.catalogId === s.kuzmenkoOrder.catalogId) ? 2.2 : 3.0;
        b.aiState = 'BROWSING';
        say(b, 'Перевіряю ' + chosen.shortName + ' для Кузьменка...', 3.2);
      }
      return;
    }

    if (b.aiState === 'BROWSING') {
      b.present = true;
      b.browseTimer -= realDt;
      var eq = CS.State.getEquipmentById(b.chosenItemId);
      if (!eq || eq.stationId !== 'sales_rack') {
        var avail = CS.State.getItemsOnStation('sales_rack');
        if (avail.length > 0) {
          eq = pickSalesRackItemForMisha(avail, s);
          b.chosenItemId = eq.id;
        } else {
          say(b, 'Вже забрали! Побіг до буса.', 3.0);
          b.aiState = 'LEAVING';
          b.path = CS.Map.findPath(Math.round(b.x / T), Math.round(b.y / T), SALES_COURIER_SPAWN.tx, SALES_COURIER_SPAWN.ty);
          return;
        }
      }

      if (b.browseTimer <= 0) {
        var kr = CS.State.getCrewById('krasnozhon');
        var eqName = eq.shortName;
        var buyPrice = eq.buyPrice;
        var isKuzmenkoOrderItem = !!(s.kuzmenkoOrder && eq.catalogId === s.kuzmenkoOrder.catalogId);
        b.carryingSpriteId = eq.catalogId;

        if (isKuzmenkoOrderItem && CS.Orders && CS.Orders.completeKuzmenkoSale) {
          CS.Orders.completeKuzmenkoSale(eq, b.x, b.y - 16);
          CS.State.changeReputation(0.35, b.x, b.y - 24);
          say(b, 'Забираю ' + eqName + ' для Кузьменка! Гроші вже на рахунку! 🚐', 4.2);
          if (kr) say(kr, 'Міша забрав для Кузьменка! Ура, гроші зайшли!', 3.4);
          CS.State.pushRadio('Продажи', '🚐 Миша (Перевозчик) забрал ' + eqName + ' со стеллажа Продажи и отвёз Кузьменко!', 'ok');
        } else {
          var isBad = !eq.prepped || eq.defects.length > 0 || eq.hiddenDefects.length > 0 || !eq.inspectedReturn || (eq.charge !== null && eq.charge < 80);
          var badReason = '';
          if (eq.defects.length > 0 && CS.DEFECTS[eq.defects[0]]) badReason = CS.DEFECTS[eq.defects[0]].short;
          else if (eq.hiddenDefects.length > 0 && CS.DEFECTS[eq.hiddenDefects[0]]) badReason = CS.DEFECTS[eq.hiddenDefects[0]].short;
          else if (!eq.prepped) badReason = 'не проверена';
          else badReason = 'разряжена';

          CS.State.removeEquipmentPermanently(eq.id);

          if (!isBad) {
            var mult = (s.activeCrewId === 'krasnozhon') ? 1.25 : 1.05;
            if (s.upgrades && s.upgrades.rfid_gates) mult *= 1.25;
            if ((s.salesBoostTimer || 0) > 0) mult *= 1.40;
            var pay = Math.round(buyPrice * mult);
            CS.State.addMoney(pay, 'salesIncome', b.x, b.y - 16);
            CS.State.recordStaffCompanyEarning && CS.State.recordStaffCompanyEarning('krasnozhon', pay);
            CS.State.addStaffPersonalEarning && CS.State.addStaffPersonalEarning('krasnozhon', 400, kr ? kr.x : b.x, (kr ? kr.y : b.y) - 10);
            CS.State.changeReputation(0.25, b.x, b.y - 24);
            CS.Audio.cashRegister();
            say(b, 'Забираю ' + eqName + ' для Кузьменка! Гроші кинув на рахунок! 🚐', 4.2);
            if (kr) say(kr, 'Міша (перевізник) забрав! Гроші вже на рахунку!', 3.2);
            CS.State.pushRadio('Продажи', '🚐 Миша (Перевозчик) забрал ' + eqName + ' со стеллажа Продажи для Кузьменко: +' + pay.toLocaleString('ru-RU') + ' ₴!', 'ok');
            CS.UI && CS.UI.toast('🚐 Миша (Перевозчик) забрал ' + eqName + ' для Кузьменко! На счёт: +' + pay.toLocaleString('ru-RU') + ' ₴', 'success');
          } else {
            var lowPay = Math.round(buyPrice * 0.55);
            CS.State.addMoney(lowPay, 'salesIncome', b.x, b.y - 16);
            CS.State.recordStaffCompanyEarning && CS.State.recordStaffCompanyEarning('krasnozhon', lowPay);
            CS.State.changeReputation(-0.2, b.x, b.y - 24);
            CS.Audio.error();
            say(b, 'Ей! ' + eqName + ' погано підготовлена (' + badReason + '), але везу Кузьменку дешевше!', 4.5);
            if (kr) say(kr, 'ААА! Тільки не Кузьменку! Все пропало!!', 4.0);
            s.krasnozhonBadSales.push({ itemName: eqName, reason: badReason, buyerName: b.name });
            if (s.krasnozhonBadSales.length > 8) s.krasnozhonBadSales.shift();
            if (s.kuzmenkoBoss && s.kuzmenkoBoss.aiState === 'AWAY') {
              s.kuzmenkoBoss.visitTimer = Math.min(s.kuzmenkoBoss.visitTimer, 4.0);
            }
            CS.State.pushRadio('🚨 ЖАЛОБА', b.name + ' доложил Кузьменко о плохой подготовке ' + eqName + ' (' + badReason + ')!', 'danger');
            CS.UI && CS.UI.toast('🚨 Миша (Перевозчик) забрал неподготовленную ' + eqName + ' (' + badReason + ') и сообщил Кузьменко!', 'danger');
          }
        }

        b.chosenItemId = null;
        b.aiState = 'LEAVING';
        b.path = CS.Map.findPath(Math.round(b.x / T), Math.round(b.y / T), SALES_COURIER_SPAWN.tx, SALES_COURIER_SPAWN.ty);
      }
      return;
    }

    if (b.aiState === 'LEAVING') {
      b.present = true;
      var distToExit = Math.hypot(b.x - exitPxX, b.y - exitPxY);
      if ((!b.path || b.path.length === 0) && distToExit > T * 1.6) {
        b.path = CS.Map.findPath(Math.round(b.x / T), Math.round(b.y / T), SALES_COURIER_SPAWN.tx, SALES_COURIER_SPAWN.ty);
        if (!b.path || b.path.length === 0) {
          b.path = [{ tx: SALES_COURIER_SPAWN.tx, ty: SALES_COURIER_SPAWN.ty }];
        }
      }
      if (moveAlongPath(b, speed, realDt)) {
        b.present = false;
        b.carryingSpriteId = null;
        b.aiState = 'AWAY';
        var remaining = CS.State.getItemsOnStation('sales_rack');
        b.visitTimer = remaining.length > 0 ? 4.5 : (14 + Math.random() * 8);
      }
    }
  }

  // ==================== КУЗЬМЕНКО — ГЛАВНЫЙ НАД ВСЕМИ (ГЕНДИРЕКТОР MOVIE SOLUTIONS) ====================
  var KUZMENKO_SIGNATURE_PHRASES = [
    'Сергію Я не Розумію!',
    'Ти шо дикий?',
    'Де відправка?',
  ];

  function updateKuzmenkoBoss(realDt) {
    var s = CS.State.data;
    var kb = s.kuzmenkoBoss;
    if (!kb) return;
    if (kb.speechTimer > 0) { kb.speechTimer -= realDt; if (kb.speechTimer <= 0) kb.speech = null; }

    var speed = 48;
    if (kb.aiState === 'AWAY') {
      kb.present = false;
      kb.visitTimer -= realDt;
      if (kb.visitTimer <= 0) {
        kb.present = true;
        kb.x = 33 * T + 8; kb.y = 21 * T + 8;
        kb.ambientPhraseTimer = 9;
        CS.Audio.deliveryFanfare();
        if (s.krasnozhonBadSales && s.krasnozhonBadSales.length > 0) {
          kb.aiState = 'GO_FINE_KRASNOZHON';
          say(kb, 'Сергію Я не Розумію! Ти шо дикий?! Де Красножон?!', 4.4);
          CS.State.pushRadio('👑 Кузьменко', '😠 «Сергію Я не Розумію! Ти шо дикий?!» — еду к Красножону разбираться за плохо подготовленную технику!', 'danger');
          CS.UI && CS.UI.toast('👑 Кузьменко: «Сергію Я не Розумію! Ти шо дикий?!» — идёт штрафовать Красножона!', 'danger');
          var krUrg = CS.State.getCrewById('krasnozhon');
          if (krUrg) kb.path = CS.Map.findPath(33, 21, Math.floor(krUrg.x / T), Math.floor(krUrg.y / T));
        } else {
          kb.aiState = 'GO_WAREHOUSE';
          say(kb, pick([
            'Де відправка? Перевіряю MOVIE SOLUTIONS, PRO Service і продажі!',
            'Всім привіт! Де відправка? Особисто перевіряю базу!',
            'Сергію Я не Розумію! Де відправка на майданчик?!',
          ]), 4.2);
          CS.State.pushRadio('👑 Кузьменко', '«Де відправка?» — Главный над всеми зашёл на базу с обходом!', 'warn');
          CS.UI && CS.UI.toast('👑 Кузьменко прибыл на базу: «Де відправка?»', 'warn');
          var targetBoss = (s.chabannyi && s.chabannyi.present) ? s.chabannyi : CS.State.getCrewById('vitya');
          if (targetBoss) kb.path = CS.Map.findPath(33, 21, Math.floor(targetBoss.x / T), Math.floor(targetBoss.y / T));
        }
      }
      return;
    }

    // Периодические коронные реплики Кузьменко во время обхода склада
    kb.ambientPhraseTimer = (typeof kb.ambientPhraseTimer === 'number' ? kb.ambientPhraseTimer : 8) - realDt;
    if (kb.ambientPhraseTimer <= 0 && !kb.speech) {
      kb.ambientPhraseTimer = 9 + Math.random() * 6;
      say(kb, pick(KUZMENKO_SIGNATURE_PHRASES), 3.6);
    }

    if (kb.aiState === 'GO_FINE_KRASNOZHON') {
      var krF = CS.State.getCrewById('krasnozhon');
      if (moveAlongPath(kb, speed * 1.15, realDt) || (krF && Math.hypot(kb.x - krF.x, kb.y - krF.y) < 30)) {
        kb.aiState = 'VERDICT';
        kb.pauseTimer = 4.6;
        kb.walkFrame = 0;
        var list = s.krasnozhonBadSales || [];
        var count = Math.max(1, list.length);
        var fine = count * 3500;
        var first = list[0] || { itemName: 'технику', reason: 'не проверена' };
        s.krasnozhonBadSales = [];
        say(kb, 'Ти шо дикий?! Красножон, за погану ' + first.itemName + ' (' + first.reason + ') — ШТРАФ -' + fine.toLocaleString('ru-RU') + ' ₴!', 4.6);
        if (krF) say(krF, 'Вибачте, шеф! Все пропало!! Наступного разу перевірю!', 4.2);
        CS.State.addMoney(-fine, 'penalties', krF ? krF.x : kb.x, (krF ? krF.y : kb.y) - 16);
        CS.State.changeReputation(-0.15, kb.x, kb.y - 24);
        CS.Audio.error();
        CS.State.pushRadio('👑 Кузьменко', '💸 «Ти шо дикий?!» Оштрафовал Красножона на -' + fine.toLocaleString('ru-RU') + ' ₴ за ' + first.itemName + '!', 'danger');
        CS.UI && CS.UI.toast('💸 Кузьменко («Ти шо дикий?!») оштрафовал Красножона (-' + fine.toLocaleString('ru-RU') + ' ₴)', 'danger');
      }
      return;
    }

    if (kb.aiState === 'GO_WAREHOUSE') {
      var ch = s.chabannyi;
      var vit = CS.State.getCrewById('vitya');
      var tgt = (ch && ch.present) ? ch : vit;
      if (moveAlongPath(kb, speed, realDt) || (tgt && Math.hypot(kb.x - tgt.x, kb.y - tgt.y) < 30)) {
        kb.aiState = 'TALK_WAREHOUSE';
        kb.pauseTimer = 4.0;
        kb.walkFrame = 0;
        if (ch && ch.present) {
          say(kb, pick([
            'Чабанний, де відправка? Як справи на складах і в PRO Service?',
            'Сергію Я не Розумію! Де відправка по сьогоднішніх змінах?',
          ]), 4.0);
          say(ch, 'Так точно, шеф! Все під контролем, вже вантажимо!', 3.5);
        } else {
          say(kb, pick([
            'Де відправка? Вітя, передай Чабанному — я особисто перевіряю базу!',
            'Сергію Я не Розумію! Де відправка? Вітя, доповідай!',
          ]), 4.0);
          if (vit) say(vit, 'Все на висоті, шеф!', 3.4);
        }
      }
      return;
    }

    if (kb.aiState === 'TALK_WAREHOUSE') {
      kb.pauseTimer -= realDt;
      if (kb.pauseTimer <= 0) {
        kb.aiState = 'GO_PRO';
        var proPosK = getStationPos('pro_service_drop') || { tx: 52, ty: 7 };
        kb.path = CS.Map.findPath(kb.x / T, kb.y / T, proPosK.tx, proPosK.ty);
      }
      return;
    }

    if (kb.aiState === 'GO_PRO') {
      if (moveAlongPath(kb, speed, realDt)) {
        kb.aiState = 'TALK_PRO';
        kb.pauseTimer = 3.6;
        kb.walkFrame = 0;
        say(kb, 'Андрій, Міша — PRO Service тримає рівень!', 3.4);
        if (s.proServiceCrew && s.proServiceCrew[0]) say(s.proServiceCrew[0], 'Працюємо на максимум, шеф!', 3.0);
        if (s.proServiceCrew && s.proServiceCrew[1]) say(s.proServiceCrew[1], 'Механіка як нова, шеф!', 3.0);
      }
      return;
    }

    if (kb.aiState === 'TALK_PRO') {
      kb.pauseTimer -= realDt;
      if (kb.pauseTimer <= 0) {
        kb.aiState = 'GO_KRASNOZHON';
        var kr = CS.State.getCrewById('krasnozhon');
        if (kr) kb.path = CS.Map.findPath(kb.x / T, kb.y / T, Math.floor(kr.x / T), Math.floor(kr.y / T));
      }
      return;
    }

    if (kb.aiState === 'GO_KRASNOZHON') {
      var kr2 = CS.State.getCrewById('krasnozhon');
      if (moveAlongPath(kb, speed, realDt) || (kr2 && Math.hypot(kb.x - kr2.x, kb.y - kr2.y) < 30)) {
        kb.aiState = 'VERDICT';
        kb.pauseTimer = 4.2;
        kb.walkFrame = 0;
        var issues = inspectWarehouseIssues();
        var badSales = s.krasnozhonBadSales || [];
        var badOnRack = CS.State.getItemsOnStation('sales_rack').filter(function (e) { return !e.prepped || e.defects.length > 0; });

        if (badSales.length > 0) {
          var fineS = badSales.length * 3500;
          var b0 = badSales[0];
          s.krasnozhonBadSales = [];
          say(kb, 'Красножон! За погано підготовлену ' + b0.itemName + ' — ШТРАФ -' + fineS.toLocaleString('ru-RU') + ' ₴!', 4.2);
          if (kr2) say(kr2, 'Шеф, вибачте! Все пропало!!', 3.6);
          CS.State.addMoney(-fineS, 'penalties', kb.x, kb.y - 16);
          CS.Audio.error();
          CS.State.pushRadio('👑 Кузьменко', '💸 Оштрафовал Красножона (-' + fineS.toLocaleString('ru-RU') + ' ₴) за ' + b0.itemName + '!', 'danger');
        } else if (badOnRack.length > 0) {
          say(kb, 'Ти шо дикий?! На стелажі ' + badOnRack[0].shortName + ' не підготовлена — перевір, інакше штраф!', 4.4);
          if (kr2) say(kr2, 'Вже біжу перевіряти, шеф!', 3.4);
          CS.Audio.eventAlert();
        } else if (s.reputation >= 3.4 && issues.length <= 1) {
          say(kb, 'Чудова робота всієї компанії! Премія від мене +5 000 ₴!', 4.0);
          if (kr2) say(kr2, 'Дякуємо, шеф! На стелажі все ідеально!', 3.4);
          CS.State.addMoney(5000, 'compensationIncome', kb.x, kb.y - 16);
          CS.State.changeReputation(0.2, kb.x, kb.y - 24);
          CS.Audio.cashRegister();
          CS.State.pushRadio('👑 Кузьменко', '🏆 Отличная работа склада, PRO Service и продаж! Бонус +5 000 ₴!', 'ok');
          CS.UI && CS.UI.toast('👑 Кузьменко доволен работой базы! Бонус +5 000 ₴!', 'success');
        } else {
          say(kb, 'Сергію Я не Розумію! Ти шо дикий?! Де відправка? Наводьте порядок!', 4.4);
          if (kr2) say(kr2, 'Все виправимо, шеф!', 3.2);
          CS.State.addMoney(-2000, 'penalties', kb.x, kb.y - 16);
          CS.Audio.error();
          CS.State.pushRadio('👑 Кузьменко', '⚠️ «Сергію Я не Розумію! Де відправка?!» — замечание руководству склада (штраф -2 000 ₴).', 'danger');
          CS.UI && CS.UI.toast('👑 Кузьменко: «Сергію Я не Розумію! Де відправка?!» (-2 000 ₴)', 'danger');
        }
      }
      return;
    }

    if (kb.aiState === 'VERDICT') {
      kb.pauseTimer -= realDt;
      if (kb.pauseTimer <= 0) {
        kb.aiState = 'LEAVE';
        kb.path = CS.Map.findPath(kb.x / T, kb.y / T, 33, 21);
      }
      return;
    }

    if (kb.aiState === 'LEAVE') {
      if (moveAlongPath(kb, speed, realDt)) {
        kb.aiState = 'AWAY';
        kb.present = false;
        kb.visitTimer = 140 + Math.random() * 60;
      }
    }
  }

  // ==================== СКЛАДСКАЯ СОБАКА «ПАТРОН» (РАЗ В ДЕНЬ БЕГАЕТ ПО ВСЕМУ СКЛАДУ!) ====================
  var DOG_ROUTE = [
    { tx: 33, ty: 17, bark: 'Гав! Привіт, MOVIE SOLUTIONS!' },
    { tx: 33, ty: 8,  bark: 'Вуф! 3D-принтери гудуть!' }, // У стола Красножона и 3D-принтеров
    { tx: 10, ty: 15, bark: null },                       // Склад 3 (Макс / Долли слева)
    { tx: 8,  ty: 4,  bark: '*нюхає кейс ARRI*' },        // Склад 1 (Камеры и оптика слева)
    { tx: 17, ty: 10, bark: null },                       // Склад 2 слева
    { tx: 44, ty: 6,  bark: 'Вуф! Привіт, Вітя!' },       // Кабинет Вити
    { tx: 36, ty: 13, bark: 'Гав-гав!' },                 // Центральная длинная проверка
    { tx: 58, ty: 14, bark: null },                       // Терминал возвратов справа
    { tx: 14, ty: 29, bark: 'Гав! Зірки у Павільйоні!' }, // Большой Павильон
    { tx: 33, ty: 21, bark: 'До завтра! 🐾' },            // Выход на рампу
  ];

  function updateWarehouseDog(realDt) {
    var s = CS.State.data;
    var dog = s.dog;
    if (!dog) return;

    if (dog.speechTimer > 0) { dog.speechTimer -= realDt; if (dog.speechTimer <= 0) dog.speech = null; }
    if (dog.happyTimer > 0) dog.happyTimer = Math.max(0, dog.happyTimer - realDt);

    if (!dog.present) {
      if (!dog.visitedToday && s.timeMin >= (dog.visitTimeMin || CS.DAY_START_MIN + 16)) {
        dog.present = true;
        dog.visitedToday = true;
        dog.aiState = 'ROAMING';
        dog.waypointIdx = 0;
        dog.x = 33 * T + 8;
        dog.y = 21 * T + 8;
        dog.facing = 'up';
        dog.pauseTimer = 0.2;
        dog.speech = 'Гав! Я прийшов у гості! 🐾';
        dog.speechTimer = 3.6;
        var wp0 = DOG_ROUTE[0];
        dog.path = CS.Map.findPath(33, 21, wp0.tx, wp0.ty);
        if (CS.Audio && CS.Audio.dogBark) CS.Audio.dogBark();
        CS.State.pushRadio('🐾 Склад', 'На склад забіг пес Патрон! Погладьте його [E / Тап] на удачу!', 'ok');
        CS.UI && CS.UI.toast('🐕 На склад забежал пёс Патрон! Подойдите и погладьте его!', 'info');
      }
      return;
    }

    // Следы лапок во время бега
    dog.pawTimer = (dog.pawTimer || 0) - realDt;
    if (dog.path && dog.path.length > 0 && dog.pawTimer <= 0) {
      dog.pawTimer = 0.28;
      if (CS.FX && CS.FX.spawnPaw) CS.FX.spawnPaw(dog.x, dog.y + 1);
    }

    // Сотрудники радуются, когда пёс пробегает мимо!
    dog.barkTimer = (dog.barkTimer || 2.5) - realDt;
    if (dog.barkTimer <= 0) {
      dog.barkTimer = 5.5;
      for (var i = 0; i < s.crew.length; i++) {
        var c = s.crew[i];
        if (!c.speech && Math.hypot(c.x - dog.x, c.y - dog.y) < 38) {
          say(c, pick(['О, Патрон! Хороший пес! 🐾', 'Привіт, малий!', 'Не гризи SDI-кабель, Патроне! 😄']), 2.6);
          break;
        }
      }
    }

    if (dog.pauseTimer > 0) {
      dog.pauseTimer -= realDt;
      return;
    }

    var dogSpeed = dog.happyTimer > 0 ? 54 : 88;
    if (moveAlongPath(dog, dogSpeed, realDt)) {
      var curWp = DOG_ROUTE[dog.waypointIdx];
      if (curWp && curWp.bark) {
        dog.speech = curWp.bark;
        dog.speechTimer = 2.8;
        if (CS.Audio && CS.Audio.dogBark) CS.Audio.dogBark();
      }
      dog.waypointIdx++;
      if (dog.waypointIdx >= DOG_ROUTE.length) {
        dog.present = false;
        dog.aiState = 'AWAY';
        dog.path = [];
        return;
      }
      dog.pauseTimer = 1.6 + Math.random() * 1.4;
      var nxt = DOG_ROUTE[dog.waypointIdx];
      dog.path = CS.Map.findPath(dog.x / T, dog.y / T, nxt.tx, nxt.ty);
    }
  }

  function petDog(playerActor) {
    var s = CS.State.data;
    var dog = s.dog;
    if (!dog || !dog.present) return false;
    dog.happyTimer = 4.2;
    dog.pauseTimer = 2.2;
    dog.speech = 'Гав-гав! ❤️🐾';
    dog.speechTimer = 3.2;
    if (CS.Audio && CS.Audio.dogBark) CS.Audio.dogBark();
    if (CS.FX) CS.FX.trigger('DOG_PET', dog.x, dog.y - 6);
    if (playerActor) say(playerActor, 'Хороший хлопчик, Патрон! ❤️', 2.4);

    if (!dog.pettedToday) {
      dog.pettedToday = true;
      CS.State.changeReputation(0.15);
      CS.State.addMoney(500, 'compensationIncome', dog.x, dog.y - 16);
      CS.UI && CS.UI.toast('🐾 Вы погладили пса Патрона! Настроение на максимуме: +0.15 ★ и +500 ₴ на удачу!', 'success');
    } else {
      CS.UI && CS.UI.toast('🐾 Патрон радостно виляет хвостом!', 'info');
    }
    return true;
  }

  // ==================== 3 ПОСТОЯННО РАБОТАЮЩИХ 3D-ПРИНТЕРА У КРАСНОЖОНА ====================
  function updatePrinters3d(realDt) {
    var s = CS.State.data;
    if (!Array.isArray(s.printers3d)) return;
    if (CS.State.isPowerOut()) return; // Без света (и без генератора) принтеры на паузе

    var turboMult = s.upgrades && s.upgrades.printer_3d ? 1.85 : 1.0;
    s.printers3d.forEach(function (pr, idx) {
      pr.progress += pr.speed * turboMult * realDt;
      // Периодические микро-частицы филамента во время печати
      if (Math.random() < realDt * 1.8 && CS.FX) {
        var st = CS.Map.getStation(pr.id);
        if (st) CS.FX.spawnFilamentSpark(st.tx * T + 8, st.ty * T + 11, pr.color);
      }
      if (pr.progress >= 1.0) {
        pr.progress -= 1.0;
        pr.totalPrinted = (pr.totalPrinted || 0) + 1;
        if (pr.readyCount < 5) {
          pr.readyCount += 1;
        } else {
          // Если лоток полон — деталь автоматически продаётся в кассу!
          CS.State.addMoney(220, 'printerIncome');
        }
        var stDone = CS.Map.getStation(pr.id);
        if (stDone && CS.FX) {
          CS.FX.trigger('PRINTER_DONE', stDone.tx * T + 8, stDone.ty * T + 10, { stationId: stDone.id, color: pr.color });
        }
      }
    });
  }

  // ==================== ЖИВЫЕ ДИАЛОГИ, ПЕРЕКУРЫ И КОНТАКТ МЕЖДУ ПЕРСОНАЖАМИ ====================
  var SMOKE_BREAK_LINES = [
    'Чув, вчора на нічній зміні 20 камер замовили?',
    'ALEXA 35 — звір, але важить як танк! 😄',
    'Красножон знов кричить на весь склад, хех...',
    'Ці 3D-принтери біля продажів — тема, кришки самі друкуються!',
    'Патрон сьогодні забігав? Такий класний пес! 🐾',
    'Головне щоб світло не вирубили, а генератор в нас топ!',
    'В Павільйоні сьогодні Вакарчук і DOROFEEVA кліп пишуть!',
    'На Cooke S4/i картинка просто космос, Олександр молодець!',
  ];

  var PAIR_DIALOGUES = {
    'vitya+anton': [
      ['Антоне, скільки ще Starwagen на сьогодні?', 'Три виїзди, Вітя! Все встигаємо, не переживай!'],
      ['По камерах CCTV все чисто, гарна видача!', 'Стараємось, шеф! Маглайнер літає!'],
    ],
    'kolobok+misha': [
      ['Міша, бачив цей SDI на ALEXA? Знов спалили!', 'Так, я вже в акт записав — клієнт заплатить!'],
      ['Давай швиденько чекнемо оптику і на каву!', 'Згоден, тільки Codex не забудь перевірити!'],
    ],
    'misha+alexander': [
      ['Шо ти Дед? Оптика ще не запилилась? 🛴', 'Сам ти дід, на самокаті ганяєш! Не заважай юстирувати! 🔬'],
      ['Шо ти Дед, Cooke S4/i вже протер?', 'Ще раз скажеш Дед — сам FFD крутити будеш, малий! 😤'],
    ],
    'alexander+lesha': [
      ['Льоша, піднеси кейс Zeiss, зараз протру скло!', 'Вже несу, Олександре! І Ronin 2 заодно гляну!'],
      ['Що в навушниках грає? Океан Ельзи?', 'Ага! В Павільйоні надихнувся! ♪'],
    ],
    'max+dima': [
      ['Діма, обережно з Panther Dolly — вона важка!', 'Та я її за секунду до рампи докочу!'],
      ['Рейки змастив, Максе?', 'Як по маслу! Можна знімати Голлівуд!'],
    ],
    'krasnozhon': [
      ['Красножоне, видихни! Не кради техніку з видачі!', 'Але ж Кузьменко написав! Клієнт горить! Гаразд, йду до своїх 3D-принтерів...'],
      ['Як там продажі? 3D-принтери не перегрілись?', 'Гудуть на повну! А техніка на продаж все одно потрібна!'],
    ],
    'default': [
      ['Як зміна йде? Все встигаємо?', 'Та супер! У MOVIE SOLUTIONS RENTAL завжди движуха!'],
      ['Після зміни треба буде по каві взяти!', 'Обов’язково! Зараз дозбираємо замовлення!'],
      ['Бачив, як Патрон сьогодні бігав по складу?', 'Ага, одразу настрій підняв усій команді! 🐾'],
      ['Ух, сьогодні в Павільйоні зірок більше ніж камер!', 'Хай знімають, нам більше оренди в касу! 💰'],
      ['Дивись, щоб Чабанний не причепився до порядку!', 'Все чітко по поличках, не причепиться!'],
    ],
  };

  function pickDialoguePair(a, b) {
    var k1 = a.id + '+' + b.id;
    var k2 = b.id + '+' + a.id;
    var pool = PAIR_DIALOGUES[k1] || PAIR_DIALOGUES[k2];
    if (!pool && (a.id === 'krasnozhon' || b.id === 'krasnozhon')) pool = PAIR_DIALOGUES.krasnozhon;
    if (!pool) pool = PAIR_DIALOGUES.default;
    return pick(pool);
  }

  function talkWithCrew(actorA, actorB, isAuto) {
    if (!actorA || !actorB || actorA.id === actorB.id) return false;
    var s = CS.State.data;
    var pair = pickDialoguePair(actorA, actorB);

    // Поворачиваем друг к другу
    var dx = actorB.x - actorA.x, dy = actorB.y - actorA.y;
    actorA.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
    actorB.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'left' : 'right') : (dy > 0 ? 'up' : 'down');

    say(actorA, pair[0], 3.4);
    setTimeout(function () {
      if (CS.State && CS.State.data && !CS.State.data.dayOver) {
        say(actorB, pair[1], 3.4);
      }
    }, 950);

    // Коллега ненадолго останавливается пообщаться, а потом сам возвращается работать!
    if (actorB.id !== s.activeCrewId) {
      actorB.path = [];
      actorB.aiState = 'SOCIAL_CHAT';
      actorB.socialPartnerId = actorA.id;
      actorB.socialTimer = 4.2;
      actorB.socialCooldown = 35;
      actorB.statusText = 'Болтает с ' + actorA.name;
    }
    if (isAuto && actorA.id !== s.activeCrewId) {
      actorA.path = [];
      actorA.aiState = 'SOCIAL_CHAT';
      actorA.socialPartnerId = actorB.id;
      actorA.socialTimer = 4.2;
      actorA.socialCooldown = 35;
      actorA.statusText = 'Болтает с ' + actorB.name;
    }

    actorA.smokeBuffTimer = Math.max(actorA.smokeBuffTimer || 0, 28);
    actorB.smokeBuffTimer = Math.max(actorB.smokeBuffTimer || 0, 28);

    if (CS.Audio) CS.Audio.click();
    if (CS.FX) CS.FX.trigger('SOCIAL_TALK', (actorA.x + actorB.x) / 2, (actorA.y + actorB.y) / 2 - 8, { label: '💬 +НАСТРОЕНИЕ!' });
    if (!isAuto) {
      CS.State.pushRadio('💬 Чат', actorA.name + ' и ' + actorB.name + ' перекинулись парой слов (+скорость)!', 'info');
      CS.UI && CS.UI.toast('💬 ' + actorA.name + ' и ' + actorB.name + ' пообщались (+30% к бодрости, потом вернутся к работе)!', 'info');
    }
    return true;
  }

  function inviteToSmokeBreak(inviter, targetCrewId, moveInviterToo) {
    var s = CS.State.data;
    if (!s || !inviter) return false;
    var target = targetCrewId ? CS.State.getCrewById(targetCrewId) : null;
    if (!target) {
      // Если позвали прямо с курилки — зовём ближайшего свободного коллегу без кейса!
      var best = null, bestD = 99999;
      s.crew.forEach(function (c) {
        if (c.id === inviter.id || c.carryingId || c.aiState === 'GO_SMOKE' || c.aiState === 'SMOKING') return;
        var d = Math.hypot(c.x - inviter.x, c.y - inviter.y);
        if (d < bestD) { bestD = d; best = c; }
      });
      target = best;
    }
    if (!target) {
      CS.UI && CS.UI.toast('Сейчас все коллеги заняты с кейсами в руках!', 'warn');
      return false;
    }

    // Если коллега держал что-то — аккуратно не теряем предмет (не бросаем в пустоту)
    if (target.carryingId) {
      CS.UI && CS.UI.toast(target.name + ' сейчас несёт технику — пусть донесёт, или поговорите на ходу!', 'warn');
      return false;
    }

    var smokeSpots = [{ tx: 33, ty: 22 }, { tx: 34, ty: 22 }, { tx: 32, ty: 22 }];
    var tSpot = smokeSpots[0];
    var iSpot = smokeSpots[1];

    releaseClaim(target);
    target.aiState = 'GO_SMOKE';
    target.socialPartnerId = inviter.id;
    target.path = CS.Map.findPath(target.x / T, target.y / T, tSpot.tx, tSpot.ty);
    target.statusText = 'Идёт на курилку с ' + inviter.name;

    say(inviter, target.name + ', пішли на курилку на пару хвилин! 🚬', 3.4);
    say(target, 'О, давай! Якраз спина затекла, зараз підійду! 🚬', 3.4);

    // Если пригласил игрок — можем автоматически провести и его на курилку рядом с коллегой!
    if (moveInviterToo && inviter.id === s.activeCrewId && CS.Player && CS.Player.walkToSmokeZone) {
      CS.Player.walkToSmokeZone(iSpot.tx, iSpot.ty, target.id);
    }

    if (CS.Audio) (CS.Audio.smokeLighter ? CS.Audio.smokeLighter() : CS.Audio.click());
    if (CS.FX) CS.FX.trigger('SMOKE_BREAK', target.x, target.y - 8, { label: '🚬 НА КУРИЛКУ!' });
    CS.State.pushRadio('🚬 Курилка', inviter.name + ' позвал ' + target.name + ' на перекур во двор! После перекура оба получат +30% скорости!', 'ok');
    CS.UI && CS.UI.toast('🚬 ' + target.name + ' пошёл на Курилку MOVIE SOLUTIONS! Поболтаете — и вернётесь работать с +30% скорости!', 'success');
    return true;
  }

  function highFiveCrew(actorA, actorB) {
    if (!actorA || !actorB || actorA.id === actorB.id) return false;
    actorA.smokeBuffTimer = 35;
    actorB.smokeBuffTimer = 35;
    say(actorA, 'Тримай п’ять, ' + actorB.name + '! Працюємо! 🤝', 2.8);
    say(actorB, 'Взаємно! Погнали рвати зміну! 🔥', 2.8);
    if (CS.Audio) (CS.Audio.highFiveSlap ? CS.Audio.highFiveSlap() : CS.Audio.prepDone());
    if (CS.FX) CS.FX.trigger('HIGH_FIVE', (actorA.x + actorB.x) / 2, (actorA.y + actorB.y) / 2 - 8);
    CS.UI && CS.UI.toast('🤝 Вы подбодрили ' + actorB.name + '! Оба +30% к скорости на 35 сек!', 'success');
    return true;
  }

  // ==================== КОНТАКТ С 1AC В ТЕСТОВЫХ КОМНАТАХ И ЗВЁЗДАМИ В ПАВИЛЬОНЕ (+БОЛЬШОЙ БОНУС!) ====================
  var SPECIAL_REPLIES_1 = [
    'О, привіт! Класна у вас база MOVIE SOLUTIONS, все як годинник!',
    'Привіт! Дякую, що заглянув — оптика просто вогонь!',
    'Хей! Працюємо на повну, знімаємо шедевр!',
  ];
  var SPECIAL_REPLIES_2 = [
    'Слухай, ти реально крутий спеціаліст! Поговори ще секунду — є подяка!',
    'Мені дуже подобається сервіс MOVIE SOLUTIONS! Продюсер вже готує премію!',
    'Ще пару слів про техніку — і випишу вам живий бонус від нашої групи!',
  ];
  var SPECIAL_REPLIES_BONUS = [
    'Тримайте ВЕЛИКУ ПРЕМІЮ від нашого продакшену за топ-сервіс! 🎉💰',
    'Оце так команда MOVIE SOLUTIONS! Ось щедрий бонус вам і компанії! 🏆💰',
    'Дякуємо за ідеальну підготовку! Ловіть супер-гонорар! ⭐💰',
  ];

  function talkWithSpecialNpc(playerActor, targetNpc, isCelebrity) {
    var s = CS.State.data;
    if (!s || !targetNpc) return { ok: false };
    if ((targetNpc.talkCooldown || 0) > 0) {
      CS.UI && CS.UI.toast('💬 ' + targetNpc.name + ' ещё отвечает — подождите секунду!', 'info');
      return { ok: false, cooldown: true };
    }

    targetNpc.talkCooldown = 1.6;
    targetNpc.talkCount = (targetNpc.talkCount || 0) + 1;
    var dx = (playerActor ? playerActor.x : targetNpc.x) - targetNpc.x;
    var dy = (playerActor ? playerActor.y : targetNpc.y) - targetNpc.y;
    targetNpc.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');

    if (playerActor) {
      say(playerActor, isCelebrity
        ? pick(['Привіт, ' + targetNpc.name + '! Як зйомка у Павільйоні? 🎬', 'Вітаю! Техніка MOVIE SOLUTIONS не підводить? ⭐'])
        : pick(['Привіт, ' + targetNpc.name + '! Все норм на тесті?', 'Як оптика і камера по зірці Сіменса?']), 2.8);
    }

    // После 3 разговоров — честный бонус лояльности (усиливается, если сегодня уже отгружены заказы!)
    if (!targetNpc.bonusGivenToday && targetNpc.talkCount >= 3) {
      targetNpc.bonusGivenToday = true;
      var servedToday = s.completedOrdersToday || 0;
      var baseBonus = isCelebrity
        ? (servedToday >= 2 ? (5500 + Math.floor(Math.random() * 2501)) : (2500 + Math.floor(Math.random() * 1501)))
        : (servedToday >= 1 ? (3200 + Math.floor(Math.random() * 1801)) : (1500 + Math.floor(Math.random() * 1001)));
      if (isCelebrity && s.upgrades && s.upgrades.vip_lounge) baseBonus = Math.round(baseBonus * 1.35);
      if (!isCelebrity && s.upgrades && s.upgrades.test_room_4k) baseBonus = Math.round(baseBonus * 1.35);

      var companyShare = Math.round(baseBonus * 0.8);
      var personalShare = baseBonus - companyShare;

      CS.State.addMoney(companyShare, 'compensationIncome', targetNpc.x, targetNpc.y - 16);
      CS.State.recordStaffCompanyEarning && CS.State.recordStaffCompanyEarning(s.activeCrewId, companyShare);
      CS.State.addStaffPersonalEarning && CS.State.addStaffPersonalEarning(s.activeCrewId, personalShare, targetNpc.x, targetNpc.y - 26);
      CS.State.changeReputation(isCelebrity ? 0.20 : 0.15, targetNpc.x, targetNpc.y - 34);

      say(targetNpc, pick(SPECIAL_REPLIES_BONUS), 4.2);
      if (CS.Audio.deliveryFanfare) CS.Audio.deliveryFanfare();
      CS.Audio.cashRegister();
      if (CS.FX) CS.FX.trigger('HIGH_FIVE', targetNpc.x, targetNpc.y - 10, { label: '🎉 +' + baseBonus.toLocaleString('ru-RU') + ' ₴!' });
      if (CS.Player) CS.Player.spawnParticles(targetNpc.x, targetNpc.y - 8, '#facc15', 14);

      CS.State.pushRadio(isCelebrity ? '⭐ Павильон' : '🎬 Тест-рум', '🎉 ' + targetNpc.name + ' оставил(а) чаевые за сервис: +' + baseBonus.toLocaleString('ru-RU') + ' ₴' + (servedToday === 0 ? ' (за отгруженные заказы премия выше!)' : '!'), 'ok');
      CS.UI && CS.UI.toast('🎉 Бонус лояльности от ' + targetNpc.name + ': +' + baseBonus.toLocaleString('ru-RU') + ' ₴!', 'success');
      return { ok: true, bonus: baseBonus };
    }

    if (targetNpc.bonusGivenToday) {
      say(targetNpc, pick(['Дякую, друже! Завтра знову побачимось на зміні! 😊', 'Ви найкращі в Києві! 🎬']), 3.2);
      CS.Audio.click();
      if (CS.FX) CS.FX.trigger('SOCIAL_TALK', targetNpc.x, targetNpc.y - 8);
      CS.UI && CS.UI.toast('💬 ' + targetNpc.name + ' благодарит за сервис (бонус на сегодня уже получен)!', 'info');
      return { ok: true, bonus: 0 };
    }

    // Даже промежуточная беседа со звездой или 1AC поднимает рейтинг склада!
    CS.State.changeReputation(isCelebrity ? 0.08 : 0.06, targetNpc.x, targetNpc.y - 28);

    var reply = targetNpc.talkCount === 1 ? pick(SPECIAL_REPLIES_1) : pick(SPECIAL_REPLIES_2);
    say(targetNpc, reply, 3.6);
    CS.Audio.click();
    if (CS.FX) CS.FX.trigger('SOCIAL_TALK', targetNpc.x, targetNpc.y - 8, { label: '💬 ' + targetNpc.talkCount + '/3' });
    CS.UI && CS.UI.toast('💬 Поговорили с ' + targetNpc.name + ' (' + targetNpc.talkCount + '/3) — поговорите ещё ' + (3 - targetNpc.talkCount) + ' раз(а) ради крупного денежного бонуса!', 'info');
    return { ok: true, bonus: 0, talkCount: targetNpc.talkCount };
  }

  // ==================== АВТОНОМНЫЙ КИБЕР-РОБОТ «MS-X1» (24/7, ×2.8 СКОРОСТЬ, ВСЁ САМ!) ====================
  function updatePatriotRobot(realDt) {
    var s = CS.State.data;
    var bot = s.patriotRobot;
    if (!bot || !bot.active) return;

    if (bot.speechTimer > 0) { bot.speechTimer -= realDt; if (bot.speechTimer <= 0) bot.speech = null; }
    var speed = (bot.speed || 195) * (s.upgrades && s.upgrades.training_academy ? 1.15 : 1.0);

    // Турбо-искры при движении
    if (bot.path && bot.path.length > 0 && Math.random() < 0.25 && CS.Player) {
      CS.Player.spawnParticles(bot.x, bot.y + 1, '#38bdf8', 1);
    }

    if (bot.aiState === 'IDLE') {
      bot.workTimer -= realDt;
      if (bot.workTimer > 0) return;
      bot.workTimer = 0.14; // Сверхбыстрая реакция!

      // Если в руках уже что-то есть — несём на место!
      if (bot.carryingId) {
        var held = CS.State.getEquipmentById(bot.carryingId);
        if (!held) { bot.carryingId = null; return; }
        var needOrd = (held.defects.length === 0 && held.prepped && held.inspectedReturn && (held.charge === null || held.charge >= 82))
          ? CS.Orders.findActiveOrderNeeding(held.catalogId) : null;
        if (needOrd) {
          bot.targetItemId = held.id;
          bot.targetStationId = needOrd.targetStationId;
          bot.aiState = 'GO_DELIVER';
          goToStation(bot, needOrd.targetStationId);
          return;
        }
        var rk = CS.State.findRackForCategory(held.category);
        if (rk) {
          bot.targetItemId = held.id;
          bot.targetStationId = rk.id;
          bot.aiState = 'GO_DELIVER';
          goToStation(bot, rk.id);
          return;
        }
      }

      var items = s.equipment;

      // Приоритет 1: МГНОВЕННАЯ ВЫДАЧА готовой нужной техники по активным заказам!
      var readyForOrd = items.find(function (eq) {
        if (eq.claimedByNpc || !eq.stationId || eq.codexUnbacked) return false;
        if (eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE) return false;
        if (eq.defects.length > 0 || !eq.inspectedReturn || !eq.prepped) return false;
        if (eq.charge !== null && eq.charge < 82) return false;
        return CS.Orders.isCatalogNeededForActiveOrder(eq.catalogId);
      });
      if (readyForOrd) {
        var ordT = CS.Orders.findActiveOrderNeeding(readyForOrd.catalogId);
        if (ordT) {
          readyForOrd.claimedByNpc = bot.id;
          bot.targetItemId = readyForOrd.id;
          bot.targetStationId = ordT.targetStationId;
          bot.aiState = 'GO_PICKUP';
          bot.statusText = '⚡ Молниеносно везёт ' + readyForOrd.shortName + ' → ' + ordT.targetLabel;
          goToStation(bot, readyForOrd.stationId);
          return;
        }
      }

      // Приоритет 2: Умная логистика — подвозит неисправные/грязные/непроверенные кейсы на СВОБОДНУЮ станцию (не чинит сам!)
      var needsRoute = items.find(function (eq) {
        if (eq.claimedByNpc || !eq.stationId || eq.codexUnbacked) return false;
        if (eq.status === CS.STATUS.UNLOADING || eq.status === CS.STATUS.TESTING || eq.status === CS.STATUS.FOR_SALE || eq.status === CS.STATUS.RENTED) return false;
        var curSt = CS.Map.getStation(eq.stationId);
        if (!curSt) return false;
        // Уже на нужной рабочей станции — не трогаем, пусть работают живые мастера!
        if (curSt.type === 'PREP' || curSt.type === 'WASH' || curSt.type === 'OPTICS' || curSt.type === 'PRO_DROP' || curSt.type === 'ELECTRONICS' || curSt.type === 'MECHANICS') return false;
        if (eq.defects.length > 0 || !eq.inspectedReturn) return true;
        if (!eq.prepped && CS.Orders.isCatalogNeededForActiveOrder(eq.catalogId)) return true;
        return false;
      });
      if (needsRoute) {
        var targetType = 'PREP';
        if (needsRoute.defects.some(function (d) { return d === 'sdi_burn' || d === 'lemo_break' || d === 'mech_jam' || d === 'mount_play'; })) {
          targetType = 'PRO_DROP';
        } else if (needsRoute.defects.some(function (d) { return d === 'wet' || d === 'dusty'; })) {
          targetType = 'WASH';
        } else if (needsRoute.category === 'LENS' && needsRoute.defects.some(function (d) { return d === 'dirty_lens' || d === 'ffd_shift' || d === 'stiff_ring'; })) {
          targetType = 'OPTICS';
        }
        var dstWork = findFreeStation(targetType);
        if (dstWork) {
          needsRoute.claimedByNpc = bot.id;
          bot.targetItemId = needsRoute.id;
          bot.targetStationId = dstWork.id;
          bot.aiState = 'GO_PICKUP';
          bot.statusText = '🤖 Везёт ' + needsRoute.shortName + ' → ' + dstWork.name;
          goToStation(bot, needsRoute.stationId);
          return;
        }
      }

      // Приоритет 3: Зарядка разряженных батарей!
      var freeChg = findFreeStation('CHARGER');
      if (freeChg) {
        var lowBat = items.find(function (eq) {
          var cap = eq.maxCharge || 100;
          return eq.charge !== null && eq.charge < Math.min(88, cap - 3) && !eq.claimedByNpc && eq.stationId &&
            eq.status !== CS.STATUS.CHARGING && eq.status !== CS.STATUS.RENTED && eq.status !== CS.STATUS.UNLOADING;
        });
        if (lowBat) {
          lowBat.claimedByNpc = bot.id;
          bot.targetItemId = lowBat.id;
          bot.targetStationId = freeChg.id;
          bot.aiState = 'GO_PICKUP';
          bot.statusText = '🔋 Ставит батарею на зарядку';
          goToStation(bot, lowBat.stationId);
          return;
        }
      }

      // Приоритет 4: Разнос чистых возвратов / оптики / брошенного Красножоном на родные полки!
      var toShelf = items.find(function (eq) {
        if (eq.claimedByNpc || !eq.stationId || eq.codexUnbacked) return false;
        if (eq.defects.length > 0 || !eq.inspectedReturn) return false;
        if (eq.status === CS.STATUS.RETURNED || eq.status === CS.STATUS.OPTICS_READY || eq.misplacedByKrasnozhon) return true;
        var stCur = CS.Map.getStation(eq.stationId);
        return stCur && (stCur.type === 'PREP' || stCur.type === 'WASH' || stCur.type === 'PRO_DROP' || stCur.type === 'RETURN_ZONE' || stCur.type === 'RETURN_RACK');
      });
      if (toShelf) {
        var dstR = CS.State.findRackForCategory(toShelf.category);
        if (dstR && dstR.id !== toShelf.stationId) {
          toShelf.claimedByNpc = bot.id;
          bot.targetItemId = toShelf.id;
          bot.targetStationId = dstR.id;
          bot.aiState = 'GO_PICKUP';
          bot.statusText = '📦 Разносит ' + toShelf.shortName + ' на полку';
          goToStation(bot, toShelf.stationId);
          return;
        } else {
          toShelf.misplacedByKrasnozhon = false;
        }
      }

      bot.statusText = '🤖 MS-X1 на страже склада (100%)';
      return;
    }

    if (bot.aiState === 'GO_TURBO_FIX') {
      var eqF = CS.State.getEquipmentById(bot.targetItemId);
      if (!eqF || !eqF.stationId) { releaseClaim(bot); bot.aiState = 'IDLE'; return; }
      if (moveAlongPath(bot, speed, realDt)) {
        bot.aiState = 'TURBO_WORKING';
        bot.workDuration = 0.35; // В 6-7 раз быстрее человека!
        bot.workTimer = 0.35;
      }
      return;
    }

    if (bot.aiState === 'TURBO_WORKING') {
      var eqW = CS.State.getEquipmentById(bot.targetItemId);
      if (!eqW) { releaseClaim(bot); bot.aiState = 'IDLE'; return; }
      bot.workTimer -= realDt;
      if (bot.workTimer <= 0) {
        if (!eqW.inspectedReturn) {
          eqW.inspectedReturn = true;
          if (eqW.hiddenDefects && eqW.hiddenDefects.length > 0) {
            var comp = 0;
            eqW.hiddenDefects.forEach(function (dId) {
              if (CS.DEFECTS[dId]) comp += CS.DEFECTS[dId].clientCompensation;
            });
            eqW.hiddenDefects = [];
            if (s.upgrades && s.upgrades.smart_cctv_ai) comp = Math.round(comp * 1.30);
            if (comp > 0) {
              CS.State.addMoney(comp, 'compensationIncome', bot.x, bot.y - 14);
              bot.earnedCompany = (bot.earnedCompany || 0) + comp;
            }
          }
        }
        eqW.defects = [];
        eqW.missingAccName = null;
        eqW.condition = 100;
        eqW.prepped = true;
        if (CS.FX) CS.FX.trigger('PREP_DONE', bot.x, bot.y - 8, { label: '🤖 X1 OK ✓' });
        releaseClaim(bot);
        bot.aiState = 'IDLE';
        bot.workTimer = 0.08;
      }
      return;
    }

    if (bot.aiState === 'GO_PICKUP') {
      var eqP = CS.State.getEquipmentById(bot.targetItemId);
      if (!eqP || !eqP.stationId) { releaseClaim(bot); bot.aiState = 'IDLE'; return; }
      if (moveAlongPath(bot, speed, realDt)) {
        eqP.status = CS.STATUS.CARRIED;
        eqP.stationId = null;
        eqP.misplacedByKrasnozhon = false;
        bot.carryingId = eqP.id;
        bot.aiState = 'GO_DELIVER';
        goToStation(bot, bot.targetStationId);
      }
      return;
    }

    if (bot.aiState === 'GO_DELIVER') {
      var eqD = CS.State.getEquipmentById(bot.carryingId);
      var dest = CS.Map.getStation(bot.targetStationId);
      if (!eqD || !dest) { bot.carryingId = null; releaseClaim(bot); bot.aiState = 'IDLE'; return; }
      if (moveAlongPath(bot, speed, realDt)) {
        bot.carryingId = null;
        if (dest.type === 'DISPATCH_ZONE' || dest.type === 'TEST_ROOM' || dest.type === 'PAVILION_SET') {
          var del = CS.Orders.deliverItem(eqD, bot.x, bot.y - 12, dest.id, bot.id);
          if (!del.ok) {
            var fb = CS.State.findRackForCategory(eqD.category);
            eqD.stationId = fb ? fb.id : null;
            eqD.status = (fb && fb.type === 'CHARGER') ? CS.STATUS.CHARGING : CS.STATUS.SHELF;
          }
        } else if (dest.type === 'CHARGER') {
          eqD.stationId = dest.id;
          eqD.status = CS.STATUS.CHARGING;
        } else if (dest.type === 'PREP' || dest.type === 'WASH' || dest.type === 'OPTICS') {
          eqD.stationId = dest.id;
          eqD.status = CS.STATUS.PREP;
        } else if (dest.type === 'PRO_DROP') {
          eqD.stationId = dest.id;
          eqD.status = CS.STATUS.BROKEN;
        } else {
          eqD.stationId = dest.id;
          eqD.status = CS.STATUS.SHELF;
        }
        releaseClaim(bot);
        bot.aiState = 'IDLE';
        bot.workTimer = 0.08;
      }
    }
  }

  // ==================== КОНТАКТ С ГЕНДИРЕКТОРОМ КУЗЬМЕНКО: ПОГОВОРИТЬ ИЛИ ПОТРЕБОВАТЬ ПОВЫШЕНИЯ ЗП! ====================
  function talkToKuzmenko(playerActor) {
    var s = CS.State.data;
    var kb = s.kuzmenkoBoss;
    if (!kb || !kb.present) return { ok: false, msg: 'Кузьменко сейчас не на базе!' };

    kb.pauseTimer = Math.max(kb.pauseTimer || 0, 5.5);
    kb.talkCountToday = (kb.talkCountToday || 0) + 1;
    var dx = (playerActor ? playerActor.x : kb.x) - kb.x;
    var dy = (playerActor ? playerActor.y : kb.y) - kb.y;
    kb.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');

    if (playerActor) {
      say(playerActor, 'Вітаю, шефе! На складі повний порядок, нові камери вже в роботі!', 3.2);
    }

    if (kb.talkCountToday === 1) {
      var issuesK = inspectWarehouseIssues();
      if (issuesK.length === 0) {
        var bonus = 2500;
        CS.State.addMoney(bonus, 'compensationIncome', kb.x, kb.y - 16);
        CS.State.recordStaffCompanyEarning && CS.State.recordStaffCompanyEarning(s.activeCrewId, bonus);
        CS.State.changeReputation(0.15, kb.x, kb.y - 24);
        say(kb, 'Молодці! На базі порядок — тримайте премію +2 500 ₴! 👑', 4.0);
        CS.Audio.cashRegister();
        if (CS.FX) CS.FX.trigger('HIGH_FIVE', kb.x, kb.y - 8, { label: '👑 +2 500 ₴!' });
        CS.State.pushRadio('👑 Кузьменко', 'Похвалил команду за порядок на складе: премия +2 500 ₴!', 'ok');
        CS.UI && CS.UI.toast('👑 Кузьменко отметил порядок на базе! Премия +2 500 ₴ и +0.15 ★!', 'success');
        return { ok: true, bonus: bonus };
      } else {
        say(kb, 'Сергію Я не Розумію! Де відправка? Порядок спочатку (' + issuesK[0] + '), а тоді премія!', 4.2);
        CS.UI && CS.UI.toast('👑 Кузьменко: «Сергію Я не Розумію! Де відправка?» (' + issuesK[0] + ')', 'warn');
        return { ok: true, bonus: 0, line: kb.speech };
      }
    }

    var talkPool = [
      'Сергію Я не Розумію!',
      'Ти шо дикий?',
      'Де відправка?',
      'Працюйте чітко — скоро купимо ще ALEXA 35 і Sony BURANO!',
      'Головне — жодних прострочень клієнтам і чистота на стелажах!',
    ];
    // Первые реплики подряд гарантированно показывают все 3 коронные фразы Кузьменко
    var talkIdx = (kb.talkCountToday - 2) % talkPool.length;
    var chosenLine = talkPool[Math.max(0, talkIdx)];
    say(kb, chosenLine, 4.0);
    CS.Audio.click();
    if (CS.FX) CS.FX.trigger('SOCIAL_TALK', kb.x, kb.y - 8);
    CS.UI && CS.UI.toast('👑 Кузьменко: «' + chosenLine + '»', 'info');
    return { ok: true, bonus: 0, line: chosenLine };
  }

  function demandRaiseFromKuzmenko(playerActor) {
    var s = CS.State.data;
    var kb = s.kuzmenkoBoss;
    if (!kb || !kb.present) return { ok: false, msg: 'Кузьменко сейчас не на базе!' };
    if (!playerActor) playerActor = CS.State.getActiveActor();
    if (!playerActor) return { ok: false, msg: 'Нет активного героя' };

    kb.pauseTimer = Math.max(kb.pauseTimer || 0, 6.0);
    say(playerActor, 'Шефе, ми пашемо на максимум — вимагаю підвищення зарплати! 💸', 3.6);

    if (kb.raiseAskedToday) {
      say(kb, 'Ти шо дикий? Ми вже сьогодні вирішили питання по зарплаті! Де відправка?!', 4.2);
      CS.Audio.click();
      CS.UI && CS.UI.toast('👑 Кузьменко: «Ти шо дикий? Де відправка?!» (повышение уже обсуждали сегодня)', 'info');
      return { ok: false, alreadyAsked: true };
    }

    kb.raiseAskedToday = true;
    var issues = inspectWarehouseIssues();
    var deservesRaise = (s.reputation >= 3.0) || ((playerActor.earnedCompany || 0) >= 8000) || (issues.length <= 1);

    if (deservesRaise) {
      playerActor.salaryRaiseLevel = (playerActor.salaryRaiseLevel || 0) + 1;
      var pctTotal = playerActor.salaryRaiseLevel * 15;
      var raiseBonus = 3500 + Math.floor(Math.random() * 1501); // +3 500 – 5 000 ₴ премия лично!
      var eurB = Math.round(raiseBonus / (CS.UAH_PER_EUR || 45));

      CS.State.addStaffPersonalEarning && CS.State.addStaffPersonalEarning(playerActor.id, raiseBonus, playerActor.x, playerActor.y - 18);
      say(kb, 'Заслужив, ' + playerActor.name + '! Піднімаю твою ставку (+' + pctTotal + '%) і лови премію +' + raiseBonus.toLocaleString('ru-RU') + ' ₴! 👑', 4.8);
      if (CS.Audio.deliveryFanfare) CS.Audio.deliveryFanfare();
      CS.Audio.cashRegister();
      if (CS.FX) CS.FX.trigger('HIGH_FIVE', kb.x, kb.y - 10, { label: '📈 СТАВКА +' + pctTotal + '%!' });
      if (CS.Player) CS.Player.spawnParticles(playerActor.x, playerActor.y - 10, '#facc15', 16);

      CS.State.pushRadio('👑 Кузьменко', '📈 Одобрил повышение зарплаты для ' + playerActor.name + ' (ставка +' + pctTotal + '% навсегда) + премия ' + raiseBonus.toLocaleString('ru-RU') + ' ₴ (' + eurB + ' €) лично!', 'ok');
      CS.UI && CS.UI.toast('🎉 Кузьменко ПОВЫСИЛ зарплату ' + playerActor.name + ' (+' + pctTotal + '% к доходу) и выдал премию +' + raiseBonus.toLocaleString('ru-RU') + ' ₴ (' + eurB + ' €)!', 'success');
      return { ok: true, approved: true, bonus: raiseBonus, level: playerActor.salaryRaiseLevel };
    } else {
      var braveCash = 2500;
      CS.State.addStaffPersonalEarning && CS.State.addStaffPersonalEarning(playerActor.id, braveCash, playerActor.x, playerActor.y - 18);
      say(kb, 'Сергію Я не Розумію! Ти шо дикий?! Яке підвищення при безладі (' + (issues[0] || 'низька репутація') + ')? Але за сміливість +2 500 ₴!', 4.8);
      CS.Audio.error();
      CS.State.pushRadio('👑 Кузьменко', '«Сергію Я не Розумію! Ти шо дикий?!» — пока отказал в повышении, но выдал ' + playerActor.name + ' аванс +2 500 ₴ за смелость.', 'warn');
      CS.UI && CS.UI.toast('👑 Кузьменко: «Сергію Я не Розумію! Ти шо дикий?!» (+2 500 ₴ за смелость)', 'warn');
      return { ok: true, approved: false, bonus: braveCash };
    }
  }

  CS.NPC = {
    KUZMENKO_PHRASES: KUZMENKO_SIGNATURE_PHRASES,
    say: say,
    triggerSuppliersDelivery: triggerSuppliersDelivery,
    acceptSuppliersDelivery: acceptSuppliersDelivery,
    triggerVityaHurry: triggerVityaHurry,
    checkCctvCameras: checkCctvCameras,
    petDog: petDog,
    talkWithCrew: talkWithCrew,
    talkWithSpecialNpc: talkWithSpecialNpc,
    talkToKuzmenko: talkToKuzmenko,
    demandRaiseFromKuzmenko: demandRaiseFromKuzmenko,
    inviteToSmokeBreak: inviteToSmokeBreak,
    highFiveCrew: highFiveCrew,

    scareKrasnozhon: function (playerActor) {
      var kr = CS.State.getCrewById('krasnozhon');
      if (!kr || kr.id === playerActor.id) return false;
      if (kr.carryingId && !playerActor.carryingId) {
        var eq = CS.State.getEquipmentById(kr.carryingId);
        if (eq) {
          kr.carryingId = null;
          eq.claimedByNpc = null;
          eq.status = CS.STATUS.CARRIED;
          playerActor.carryingId = eq.id;
          CS.Player.carryingId = eq.id;
          CS.UI && CS.UI.toast('💪 Отобрали ' + eq.shortName + ' у Красножона!', 'success');
        }
      }
      kr.aiState = 'FLEE';
      kr.fleeTimer = 6.0;
      kr.stealCooldown = 16.0;
      kr.path = CS.Map.findPath(kr.x / T, kr.y / T, 33, 8);
      say(kr, 'Ладно-ладно! Всё равно всё пропало!', 3.2);
      if (CS.FX) CS.FX.trigger('NPC_CONTACT', kr.x, kr.y - 8);
      CS.Audio.click();
      return true;
    },

    VITYA_RUSLAN_PHRASE: VITYA_RUSLAN_PHRASE,
    MISHA_DED_PHRASE: MISHA_DED_PHRASE,
    ELECTRICIAN_BLACKOUT_LINE: ELECTRICIAN_BLACKOUT_LINE,
    ELECTRICIAN_RESTORE_LINE: ELECTRICIAN_RESTORE_LINE,

    triggerVityaRuslan: function () {
      var vitya = CS.State.getCrewById && CS.State.getCrewById('vitya');
      if (!vitya || vitya.offDuty) return false;
      say(vitya, VITYA_RUSLAN_PHRASE, 4.2);
      CS.State.pushRadio('👔 Витя', VITYA_RUSLAN_PHRASE, 'warn');
      return true;
    },

    triggerMishaTeaseAlex: function () {
      var misha = CS.State.getCrewById && CS.State.getCrewById('misha');
      var alex = CS.State.getCrewById && CS.State.getCrewById('alexander');
      if (!misha || !alex || misha.offDuty || alex.offDuty) return false;
      say(misha, MISHA_DED_PHRASE + '? 🛴', 3.6);
      say(alex, pick(ALEX_DED_COMEBACKS), 3.6);
      return true;
    },

    startKolobokSideJob: function (kind) {
      var kolobok = CS.State.getCrewById && CS.State.getCrewById('kolobok');
      if (!kolobok || kolobok.offDuty) return false;
      return startKolobokSideJobInternal(kolobok, kind || 'fpv');
    },

    startElectricianBlackout: function () {
      var s = CS.State.data;
      if (!s || !s.electrician) return false;
      var el = s.electrician;
      el.mode = 'BLACKOUT_RUN';
      el.queue = ['breaker_main', 'breaker_optics', 'breaker_pavilion', 'generator'];
      el.workTimer = 0;
      el.yellTimer = 0.2;
      el.path = [];
      say(el, ELECTRICIAN_BLACKOUT_LINE, 4.4);
      CS.State.pushRadio('⚡ Толик (Электрик)', ELECTRICIAN_BLACKOUT_LINE, 'danger');
      if (CS.Audio && CS.Audio.megaphoneYell) CS.Audio.megaphoneYell();
      return true;
    },

    startElectricianRestore: function () {
      var s = CS.State.data;
      if (!s || !s.electrician) return false;
      var el = s.electrician;
      el.mode = 'POWER_RESTORE';
      el.queue = ['breaker_main', 'breaker_optics', 'breaker_pavilion'];
      el.workTimer = 0;
      el.yellTimer = 0.2;
      el.path = [];
      say(el, ELECTRICIAN_RESTORE_LINE, 4.4);
      CS.State.pushRadio('💡 Толик (Электрик)', ELECTRICIAN_RESTORE_LINE, 'ok');
      return true;
    },

    dispatchMishaSalesPickup: function (urgent) {
      return dispatchMishaSalesPickupInternal(!!urgent);
    },

    update: function (dt) {
      var s = CS.State.data;
      if (!s || s.paused || s.dayOver) return;
      var realDt = dt * s.speedMultiplier;
      aStarBudget = 24; // Сброс лимита A* на кадр (+ кэш путей в CS.Map)

      if (s.vityaHurryTimer > 0) s.vityaHurryTimer = Math.max(0, s.vityaHurryTimer - realDt);
      if (s.vityaHurryCooldown > 0) s.vityaHurryCooldown = Math.max(0, s.vityaHurryCooldown - realDt);
      if ((s.salesBoostTimer || 0) > 0) s.salesBoostTimer = Math.max(0, s.salesBoostTimer - realDt);
      if (s.gadgetCooldowns) {
        Object.keys(s.gadgetCooldowns).forEach(function (gid) {
          if (s.gadgetCooldowns[gid] > 0) {
            s.gadgetCooldowns[gid] = Math.max(0, s.gadgetCooldowns[gid] - realDt);
          }
        });
      }

      // Периодические фирменные фразы: Витя («При Руслані такої хуйні не було») и Миша -> Саша Оптик («Шо ти Дед»)
      if (!s.isNightShift) {
        if (typeof s.vityaRuslanTimer !== 'number') s.vityaRuslanTimer = 18;
        s.vityaRuslanTimer -= realDt;
        if (s.vityaRuslanTimer <= 0) {
          s.vityaRuslanTimer = 26 + Math.random() * 18;
          var vitB = CS.State.getCrewById && CS.State.getCrewById('vitya');
          if (vitB && !vitB.offDuty && !vitB.speech) {
            say(vitB, VITYA_RUSLAN_PHRASE, 4.2);
          }
        }

        if (typeof s.mishaDedTimer !== 'number') s.mishaDedTimer = 22;
        s.mishaDedTimer -= realDt;
        if (s.mishaDedTimer <= 0) {
          s.mishaDedTimer = 28 + Math.random() * 18;
          var msh = CS.State.getCrewById && CS.State.getCrewById('misha');
          var alx = CS.State.getCrewById && CS.State.getCrewById('alexander');
          if (msh && alx && !msh.offDuty && !alx.offDuty && !msh.speech) {
            say(msh, MISHA_DED_PHRASE + '? 🛴', 3.6);
            say(alx, pick(ALEX_DED_COMEBACKS), 3.6);
          }
        }
      }

      s.crew.forEach(function (actor) { updateCrewMember(actor, realDt); });
      updatePatriotRobot(realDt); // Робот MS-X1 работает 24/7 (даже ночью вместе с Лёшей!)
      updateElectrician(realDt);  // Электрик Толик реагирует на блэкаут и возврат света!
      if (!s.isNightShift) {
        var hasPro = !CS.State.hasDepartment || CS.State.hasDepartment('dept_pro_service');
        var hasOpt = !CS.State.hasDepartment || CS.State.hasDepartment('dept_optics');
        var hasSales = !CS.State.hasDepartment || CS.State.hasDepartment('dept_sales');
        var hasTests = !CS.State.hasDepartment || CS.State.hasDepartment('dept_test_rooms');
        var hasPav = !CS.State.hasDepartment || CS.State.hasDepartment('dept_pavilion');
        if (Array.isArray(s.hiredStaff)) s.hiredStaff.forEach(function (hs) { updateCrewMember(hs, realDt); });
        if (hasPro && s.proServiceCrew) s.proServiceCrew.forEach(function (pm) { updateProServiceMember(pm, realDt); });
        if (hasOpt) updateKozlov(realDt);
        if (hasSales || CS.State.getItemsOnStation('sales_rack').length > 0) updateSalesBuyer(realDt);
        if (hasPro) updateChabannyi(realDt);
        if (!CS.State.isScratchMode || !CS.State.isScratchMode() || hasSales || hasPro) updateKuzmenkoBoss(realDt);
        updateSuppliers(realDt);
        updateRampMechanic(realDt);
        if (hasPav) {
          updateCelebrities(realDt);
          updateCateringVendor(realDt);
        }
        if (hasTests) updateTestRoom1ACs(realDt);
        updateWarehouseDog(realDt);
      }
      // Убывание кулдауна разговоров у 1AC в тест-румах и звёзд Павильона
      if (s.testRoom1ACs) s.testRoom1ACs.forEach(function (a) { if (a.talkCooldown > 0) a.talkCooldown = Math.max(0, a.talkCooldown - realDt); });
      if (s.celebrities) s.celebrities.forEach(function (c) { if (c.talkCooldown > 0) c.talkCooldown = Math.max(0, c.talkCooldown - realDt); });
      updatePrinters3d(realDt);
    },
  };

  function startKolobokSideJobInternal(actor, kind) {
    if (!actor) return false;
    releaseClaim(actor);
    actor.targetItemId = null;
    if (kind === 'pavilion') {
      var pavSt = CS.Map && CS.Map.getStation ? CS.Map.getStation('pavilion_set') : null;
      var ptx = pavSt ? pavSt.interactTx : 18;
      var pty = pavSt ? pavSt.interactTy : 28;
      actor.aiState = 'KOLOBOK_GO_PAVILION';
      actor.path = CS.Map.findPath(actor.x / T, actor.y / T, ptx, pty);
      actor.statusText = 'Идёт в Павильон работать механиком 🎬🔧';
      say(actor, 'Та ну цей склад, піду в Павільйон механіком попрацюю! 🎬🔧', 3.8);
      return true;
    } else {
      var prepSt = CS.Map && CS.Map.getStation ? CS.Map.getStation('prep_1') : null;
      var ftx = prepSt ? prepSt.interactTx : 29;
      var fty = prepSt ? prepSt.interactTy : 12;
      actor.aiState = 'KOLOBOK_GO_FPV';
      actor.fpvProgress = 0;
      actor.path = CS.Map.findPath(actor.x / T, actor.y / T, ftx, fty);
      actor.statusText = 'Идёт собирать FPV-дрон на рабочем месте 🛸🔧';
      say(actor, 'Замість рутини зберу FPV-дрон на робочому місці! 🛸🔧', 3.8);
      return true;
    }
  }

  function updateCateringVendor(realDt) {
    var s = CS.State.data;
    if (!s || !s.cateringVendor) return;
    var v = s.cateringVendor;
    if (v.speechTimer > 0) { v.speechTimer -= realDt; if (v.speechTimer <= 0) v.speech = null; }
    if ((v.chatCooldown || 0) > 0) v.chatCooldown = Math.max(0, v.chatCooldown - realDt);
    v.idleChatTimer = (v.idleChatTimer || 16) - realDt;
    if (v.idleChatTimer <= 0 && !v.speech) {
      v.idleChatTimer = 20 + Math.random() * 18;
      v.speech = pick([
        'Свіжий борщик, шаурма і гаряча кава біля Павільйону! 🍽️',
        'Хлопці з MOVIE SOLUTIONS, заходьте потеревенити — є чайові! ☕💸',
        'Гарячі круасани щойно з печі! 🥐',
      ]);
      v.speechTimer = 3.6;
    }
  }

  function updateElectrician(realDt) {
    var s = CS.State.data;
    if (!s || !s.electrician) return;
    var el = s.electrician;
    if (el.speechTimer > 0) { el.speechTimer -= realDt; if (el.speechTimer <= 0) el.speech = null; }

    if (el.mode === 'IDLE') {
      el.walkFrame = 0;
      return;
    }

    if (el.mode === 'BLACKOUT_RUN' || el.mode === 'POWER_RESTORE') {
      el.yellTimer = (el.yellTimer || 0) - realDt;
      if (el.yellTimer <= 0) {
        el.yellTimer = 4.2;
        if (el.mode === 'BLACKOUT_RUN') {
          say(el, pick([
            ELECTRICIAN_BLACKOUT_LINE,
            'ВИМИКАЙТЕ КОНДЬОРИ! МИ НА ГЕНЕРАТОРІ! ЗАРАЗ АВТОМАТ ВИБ\'Є!!',
            'ХЛОПЦІ, КОНДИЦІОНЕРИ ОФФ! ПЕРЕКИДАЮ ТУМБЛЕРИ НА ГЕНЕРАТОР!',
          ]), 3.8);
        } else {
          say(el, pick([
            ELECTRICIAN_RESTORE_LINE,
            'СВІТЛО Є! Вмикайте кондиціонери назад — перемикаю на міську мережу! 💡',
          ]), 3.8);
        }
      }

      if (el.workTimer > 0) {
        el.walkFrame = 0;
        el.workTimer -= realDt;
        if (Math.random() < 0.25 && CS.Player && CS.Player.spawnParticles) {
          CS.Player.spawnParticles(el.x, el.y - 10, el.mode === 'BLACKOUT_RUN' ? '#facc15' : '#4ade80', 2);
        }
        return;
      }

      if (!el.queue || el.queue.length === 0) {
        el.mode = 'RETURN_POST';
        el.path = CS.Map.findPath(el.x / T, el.y / T, 61, 20);
        return;
      }

      var targetId = el.queue[0];
      var st = CS.Map && CS.Map.getStation ? CS.Map.getStation(targetId) : null;
      if (!st) {
        el.queue.shift();
        return;
      }
      if (!el.path || el.path.length === 0) {
        el.path = CS.Map.findPath(el.x / T, el.y / T, st.interactTx, st.interactTy);
      }
      if (moveAlongPath(el, 152, realDt)) {
        el.queue.shift();
        el.path = [];
        el.workTimer = 0.75;
        if (!el.breakerStates) el.breakerStates = {};
        if (targetId === 'generator') {
          if (el.mode === 'BLACKOUT_RUN' && s.generator && !s.generator.running && s.generator.fuel > 0) {
            s.generator.running = true;
            if (CS.Audio && CS.Audio.generatorStart) CS.Audio.generatorStart();
            say(el, 'Генератор запустив! Тільки КОНДИЦІОНЕРИ НЕ ВМИКАЙТЕ! ⚡', 4.0);
          }
        } else {
          el.breakerStates[targetId] = (el.mode === 'BLACKOUT_RUN') ? 'GEN' : 'GRID';
          if (CS.Audio && CS.Audio.gadgetActivate) CS.Audio.gadgetActivate();
          else if (CS.Audio && CS.Audio.click) CS.Audio.click();
          if (CS.Player && CS.Player.spawnFloatingText) {
            CS.Player.spawnFloatingText(
              (st.tx + 0.5) * T,
              st.ty * T - 6,
              el.mode === 'BLACKOUT_RUN' ? '⚡ ТУМБЛЕР -> ГЕНЕРАТОР!' : '💡 ТУМБЛЕР -> МЕРЕЖА 220V!',
              el.mode === 'BLACKOUT_RUN' ? '#facc15' : '#4ade80'
            );
          }
        }
      }
      return;
    }

    if (el.mode === 'RETURN_POST') {
      if (moveAlongPath(el, 110, realDt)) {
        el.mode = 'IDLE';
        el.facing = 'down';
        el.path = [];
      }
    }
  }
})(window.CinemaSim);
