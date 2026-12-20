// ============================================================
// ИГРОК v4 — MOVIE SOLUTIONS RENTAL:
// УНИКАЛЬНЫЕ ПЕРКИ 10 ГЕРОЕВ, ГЕНЕРАТОР, СПАСЕНИЕ CODEX,
// АКТ НЕДОВОЗА У ВИТИ, 2-ЭТАПНЫЕ ТЕСТ-КОМНАТЫ, TAP TO MOVE & ACT
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var T = CS.TILE_SIZE;
  var SPRINT_MULT = 1.45;
  var CART_MULT = 0.85;

  var keys = {};
  var touchInput = { dx: 0, dy: 0, actionHeld: false };

  var player = {
    x: 35 * T + 8,
    y: 16 * T + 8,
    facing: 'down',
    walkFrame: 0,
    stepTimer: 0,
    carryingId: null,
    attachedCartId: null,
    nearestStation: null,
    nearestCart: null,
    nearestCrew: null,
    nearKrasnozhon: false,
    nearDog: false,
    contextPrompt: '',
    holdProgress: 0,
    holdTargetId: null,
    holdSoundTimer: 0,
    autoHoldActive: false,
    actionJustPressed: false,
    actionHeld: false,
    tapPath: [],
    tapTarget: null,
    tapInteractStationId: null,
    tapInteractCartId: null,
    tapInteractKrasnozhon: false,
    tapInteractKuzmenko: false,
    tapInteractDog: false,
    tapInteractCrewId: null,
    tapInteractOrderId: null,
    tapInteractSpecialNpc: null,
    nearestClientOrder: null,
    nearestSpecialNpc: null,
    nearKuzmenko: false,
    tapWalkToSmoke: false,
    particles: [],
    floatingTexts: [],
  };

  function spawnParticles(x, y, color, count) {
    for (var i = 0; i < (count || 4); i++) {
      player.particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 32,
        vy: -12 - Math.random() * 24,
        color: color || '#facc15',
        size: Math.random() < 0.5 ? 2 : 1.5,
        life: 0.4 + Math.random() * 0.35,
        maxLife: 0.75,
      });
    }
  }

  function spawnFloatingText(x, y, text, color) {
    player.floatingTexts.push({ x: x, y: y, text: text, color: color || '#ffffff', life: 1.5 });
  }

  function clearTapNav() {
    player.tapPath = [];
    player.tapTarget = null;
    player.tapInteractStationId = null;
    player.tapInteractCartId = null;
    player.tapInteractKrasnozhon = false;
    player.tapInteractKuzmenko = false;
    player.tapInteractDog = false;
    player.tapInteractCrewId = null;
    player.tapInteractOrderId = null;
    player.tapInteractSpecialNpc = null;
    player.tapWalkToSmoke = false;
  }

  function syncFromActiveActor() {
    var actor = CS.State.getActiveActor();
    if (!actor) return;
    player.x = actor.x;
    player.y = actor.y;
    player.facing = actor.facing;
    player.walkFrame = 0;
    player.carryingId = actor.carryingId;
    player.attachedCartId = actor.attachedCartId;
    player.holdProgress = 0;
    player.holdTargetId = null;
    player.autoHoldActive = false;
    clearTapNav();
  }

  function syncToActiveActor() {
    var actor = CS.State.getActiveActor();
    if (!actor) return;
    actor.x = player.x;
    actor.y = player.y;
    actor.facing = player.facing;
    actor.walkFrame = player.walkFrame;
    actor.carryingId = player.carryingId;
    actor.attachedCartId = player.attachedCartId;
  }

  function getFacingPoint() {
    var dist = 14;
    var fx = player.x, fy = player.y - 2;
    if (player.facing === 'up') fy -= dist;
    else if (player.facing === 'down') fy += dist;
    else if (player.facing === 'left') fx -= dist;
    else if (player.facing === 'right') fx += dist;
    return { x: fx, y: fy };
  }

  function findNearestCart(maxDist) {
    var s = CS.State.data;
    var best = null, bestD = maxDist || 26;
    s.carts.forEach(function (c) {
      if (c.id === player.attachedCartId) return;
      var d = Math.hypot(player.x - c.x, player.y - c.y);
      if (d < bestD) { bestD = d; best = c; }
    });
    return best;
  }

  function pickBestItemFromRack(items) {
    if (items.length === 0) return null;
    var s = CS.State.data;
    if (s.activeCrewId === 'krasnozhon' && s.kuzmenkoOrder) {
      var forKuz = items.find(function (eq) { return eq.catalogId === s.kuzmenkoOrder.catalogId; });
      if (forKuz) return forKuz;
    }
    var wanted = items.find(function (eq) { return CS.Orders.isCatalogNeededForActiveOrder(eq.catalogId) && eq.defects.length === 0 && !eq.codexUnbacked; });
    if (wanted) return wanted;
    var defective = items.find(function (eq) { return eq.defects.length > 0; });
    if (defective) return defective;
    return items[0];
  }

  function pickBestReturnItem(items) {
    if (items.length === 0) return null;
    var unloading = items.find(function (e) { return e.status === CS.STATUS.UNLOADING; });
    if (unloading) return unloading;
    var codex = items.find(function (e) { return e.codexUnbacked; });
    if (codex) return codex;
    var wet = items.find(function (e) { return e.defects.indexOf('wet') !== -1; });
    if (wet) return wet;
    var uninspected = items.find(function (e) { return !e.inspectedReturn; });
    if (uninspected) return uninspected;
    return items[0];
  }

  function getFixableDefectForStation(eq, stationType) {
    for (var i = 0; i < eq.defects.length; i++) {
      var def = CS.DEFECTS[eq.defects[i]];
      if (def && def.station === stationType) return def;
    }
    return null;
  }

  // ==================== РЕЖИМ ПЛАНИРОВКИ СКЛАДА: ПЕРЕСТАНОВКА И УВЕЛИЧЕНИЕ СТЕЛЛАЖЕЙ ====================
  var layoutEdit = {
    active: false,
    wasPaused: false,
    selectedStationId: null,
    mode: 'SELECT', // SELECT | MOVE | NEW_RACK
    newRackCategory: 'ANY',
    hoverTx: -1,
    hoverTy: -1,
    camX: 33 * T,
    camY: 16 * T,
    quickDrag: {
      holding: false,
      dragging: false,
      fromLayoutEdit: false,
      pointerId: null,
      stationId: null,
      startX: 0,
      startY: 0,
      worldX: 0,
      worldY: 0,
      startedAt: 0,
      durationMs: 440,
      timer: null,
      wasPaused: false,
      origTx: 0,
      origTy: 0,
      hoverTx: -1,
      hoverTy: -1,
    },

    cancelQuickDrag: function (restorePause) {
      var q = this.quickDrag;
      if (q.timer) { clearTimeout(q.timer); q.timer = null; }
      var wasDraggingOutside = q.dragging && !q.fromLayoutEdit;
      var savedPause = q.wasPaused;
      q.holding = false;
      q.dragging = false;
      q.fromLayoutEdit = false;
      q.pointerId = null;
      q.stationId = null;
      if (restorePause && wasDraggingOutside && CS.State && CS.State.data && !this.active) {
        CS.State.data.paused = savedPause;
      }
    },

    open: function (preselectStationId, overrideWasPaused) {
      var s = CS.State.data;
      if (!s || s.dayOver) return;
      if (this.active) {
        if (preselectStationId) {
          this.selectedStationId = preselectStationId;
          this.mode = 'SELECT';
          CS.UI && CS.UI.renderLayoutEditBar && CS.UI.renderLayoutEditBar();
        }
        return;
      }
      this.active = true;
      this.wasPaused = (typeof overrideWasPaused === 'boolean') ? overrideWasPaused : !!s.paused;
      s.paused = true;
      this.mode = 'SELECT';
      this.selectedStationId = preselectStationId || null;
      this.camX = player.x;
      this.camY = player.y;
      CS.Audio.click();
      CS.UI && CS.UI.renderLayoutEditBar && CS.UI.renderLayoutEditBar();
      CS.UI && CS.UI.renderHud && CS.UI.renderHud();
    },

    close: function () {
      var s = CS.State.data;
      this.cancelQuickDrag(false);
      if (!this.active) return;
      this.active = false;
      this.selectedStationId = null;
      this.mode = 'SELECT';
      if (s) s.paused = this.wasPaused;
      CS.State.nudgeActorsOutOfSolids && CS.State.nudgeActorsOutOfSolids();
      CS.Audio.click();
      CS.UI && CS.UI.renderLayoutEditBar && CS.UI.renderLayoutEditBar();
      CS.UI && CS.UI.renderHud && CS.UI.renderHud();
    },

    toggle: function () {
      if (this.active) this.close();
      else this.open();
    },

    focusPoint: function (tx, ty) {
      this.camX = Math.max(8 * T, Math.min((CS.Map.W - 8) * T, tx * T));
      this.camY = Math.max(6 * T, Math.min((CS.Map.H - 6) * T, ty * T));
    },

    focusWarehouse: function (whId) {
      var def = (CS.EXTRA_WAREHOUSES || []).find(function (w) { return w.id === whId; });
      if (!def) return;
      this.focusPoint((def.rect.x1 + def.rect.x2) / 2, (def.rect.y1 + def.rect.y2) / 2);
    },

    handleTap: function (clientX, clientY) {
      var s = CS.State.data;
      if (!s || !this.active) return;
      var wp = CS.Renderer.screenToWorld(clientX, clientY);
      var gx = Math.floor(wp.x / T);
      var gy = Math.floor(wp.y / T);
      this.hoverTx = gx;
      this.hoverTy = gy;

      // 1. Установка нового докупленного стеллажа (4x1)
      if (this.mode === 'NEW_RACK') {
        var placeX = gx - 1;
        var resNew = CS.State.buyNewRack(placeX, gy, this.newRackCategory);
        CS.UI && CS.UI.toast(resNew.msg, resNew.ok ? 'success' : 'warn');
        if (resNew.ok) {
          this.selectedStationId = resNew.id;
          this.mode = 'SELECT';
        }
        CS.UI && CS.UI.renderLayoutEditBar && CS.UI.renderLayoutEditBar();
        CS.UI && CS.UI.renderHud && CS.UI.renderHud();
        return;
      }

      // Проверяем, тапнули ли по перемещаемому объекту (стеллаж, стол, зарядка, стенд)
      var hitSt = CS.Map.getStationAtWorldPos(wp.x, wp.y);
      if (hitSt && CS.Map.isStationMovable(hitSt)) {
        this.selectedStationId = hitSt.id;
        this.mode = 'SELECT';
        CS.Audio.click();
        CS.UI && CS.UI.renderLayoutEditBar && CS.UI.renderLayoutEditBar();
        return;
      }

      // Проверяем, не тапнули ли по закрытому Складу №4–№6 (чтобы предложить купить!)
      var uw = s.unlockedWarehouses || {};
      var closedWh = (CS.EXTRA_WAREHOUSES || []).find(function (w) {
        return !uw[w.id] && gx >= w.rect.x1 && gx <= w.rect.x2 && gy >= w.rect.y1 && gy <= w.rect.y2;
      });
      if (closedWh) {
        CS.Audio.click();
        CS.UI && CS.UI.toast('🔒 ' + closedWh.name + ' (' + closedWh.price.toLocaleString('ru-RU') + ' ₴) — купите в панели планировки или Магазине!', 'info');
        return;
      }

      // Если уже выбран объект — 1 тап по свободному полу переставляет его прямо туда!
      if (this.selectedStationId) {
        var selSt = CS.Map.getStation(this.selectedStationId);
        if (selSt) {
          var moveTx = gx - Math.floor(selSt.tw / 2);
          var moveTy = gy - Math.floor((selSt.th || 1) / 2);
          var resMove = CS.State.moveRack(selSt.id, moveTx, moveTy);
          CS.UI && CS.UI.toast(resMove.msg, resMove.ok ? 'success' : 'warn');
          if (resMove.ok) this.mode = 'SELECT';
          CS.UI && CS.UI.renderLayoutEditBar && CS.UI.renderLayoutEditBar();
          CS.UI && CS.UI.renderHud && CS.UI.renderHud();
        }
      }
    },
  };
  CS.LayoutEdit = layoutEdit;

  // ==================== ОБРАБОТКА НАЖАТИЯ (TAP / CLICK) НА CANVAS ====================
  function handleCanvasTap(clientX, clientY) {
    var s = CS.State.data;
    if (!s || s.dayOver) return;
    if (layoutEdit.active) {
      layoutEdit.handleTap(clientX, clientY);
      return;
    }
    if (s.paused) return;
    if (CS.UI && CS.UI.isTabletOpen()) return;
    CS.Audio.unlock();

    // В режиме «1AC в Павильоне» тапы управляют вашим ассистентом 1AC на площадке!
    if (CS.Mode1AC && CS.Mode1AC.isActive && CS.Mode1AC.isActive()) {
      var wp1ac = CS.Renderer.screenToWorld(clientX, clientY);
      CS.Mode1AC.handleTap(wp1ac.x, wp1ac.y);
      return;
    }

    if (s.activeCrewAuto) CS.State.toggleActiveCrewAuto(false);

    var wp = CS.Renderer.screenToWorld(clientX, clientY);
    if (CS.Net && CS.Net.sendClientTap) CS.Net.sendClientTap(wp.x, wp.y);
    clearTapNav();
    player.autoHoldActive = false;

    var kr = CS.State.getCrewById('krasnozhon');
    if (kr && kr.id !== s.activeCrewId && kr.carryingId && Math.hypot(wp.x - kr.x, wp.y - kr.y) < 16) {
      player.tapInteractKrasnozhon = true;
      player.tapTarget = { x: kr.x, y: kr.y };
      player.tapPath = CS.Map.findPath(player.x / T, player.y / T, Math.floor(kr.x / T), Math.floor(kr.y / T));
      return;
    }

    // Тап по 1AC, который вернулся на разгрузку (или по табличке «💰 ВЫГРУЗИТЬ» над ним!)
    if (s.returnArrival && s.returnArrival.phase === 'OFFERING' && s.returnArrival.actor && s.returnArrival.actor.visible) {
      var raAct = s.returnArrival.actor;
      if (Math.hypot(wp.x - raAct.x, wp.y - (raAct.y - 12)) < 38) {
        CS.Audio.click();
        CS.UI && CS.UI.openReturnOfferBar && CS.UI.openReturnOfferBar();
        clearTapNav();
        return;
      }
    }

    // Тап по Гендиректору Кузьменко — подойти и поговорить или потребовать повышения зарплаты!
    if (s.kuzmenkoBoss && s.kuzmenkoBoss.present && Math.hypot(wp.x - s.kuzmenkoBoss.x, wp.y - s.kuzmenkoBoss.y) < 22) {
      if (Math.hypot(player.x - s.kuzmenkoBoss.x, player.y - s.kuzmenkoBoss.y) < 42) {
        CS.UI && CS.UI.openKuzmenkoMenu && CS.UI.openKuzmenkoMenu();
        clearTapNav();
        return;
      }
      player.tapInteractKuzmenko = true;
      player.tapTarget = { x: s.kuzmenkoBoss.x, y: s.kuzmenkoBoss.y };
      player.tapPath = CS.Map.findPath(player.x / T, player.y / T, Math.floor(s.kuzmenkoBoss.x / T), Math.floor(s.kuzmenkoBoss.y / T));
      if (player.tapPath.length === 0) {
        CS.UI && CS.UI.openKuzmenkoMenu && CS.UI.openKuzmenkoMenu();
        clearTapNav();
      }
      return;
    }

    if (s.dog && s.dog.present && Math.hypot(wp.x - s.dog.x, wp.y - s.dog.y) < 18) {
      player.tapInteractDog = true;
      player.tapTarget = { x: s.dog.x, y: s.dog.y };
      player.tapPath = CS.Map.findPath(player.x / T, player.y / T, Math.floor(s.dog.x / T), Math.floor(s.dog.y / T));
      return;
    }

    // Тап по любому активному 1AC / клиенту — подойти и посмотреть, какая техника нужна именно этому человеку!
    for (var oi = 0; oi < s.orders.length; oi++) {
      var ordTap = s.orders[oi];
      if ((ordTap.status === 'ACTIVE' || ordTap.status === 'TESTING_WAIT') && ordTap.clientArrived && ordTap.clientPos) {
        if (Math.hypot(wp.x - ordTap.clientPos.x, wp.y - ordTap.clientPos.y) < 22) {
          var distToCli = Math.hypot(player.x - ordTap.clientPos.x, player.y - ordTap.clientPos.y);
          if (distToCli < 42) {
            player.nearestClientOrder = ordTap;
            if (CS.UI && CS.UI.openClientChecklist) CS.UI.openClientChecklist(ordTap.id);
            clearTapNav();
            return;
          }
          player.tapInteractOrderId = ordTap.id;
          player.tapTarget = { x: ordTap.clientPos.x, y: ordTap.clientPos.y - 10 };
          var cTx = Math.max(1, Math.min(CS.Map.W - 2, Math.floor(ordTap.clientPos.x / T)));
          var cTy = Math.max(2, Math.min(CS.Map.H - 2, Math.floor((ordTap.clientPos.y - 12) / T)));
          player.tapPath = CS.Map.findPath(player.x / T, player.y / T, cTx, cTy);
          if (player.tapPath.length === 0 && CS.UI && CS.UI.openClientChecklist) {
            CS.UI.openClientChecklist(ordTap.id);
            clearTapNav();
          }
          return;
        }
      }
    }

    // Тап по 1AC в Тестовой комнате или Звезде в Большом Павильоне — подойти и поговорить ради крупного бонуса!
    if (!s.isNightShift) {
      var specialList = [];
      if (Array.isArray(s.testRoom1ACs)) s.testRoom1ACs.forEach(function (a) { specialList.push({ npc: a, isCeleb: false }); });
      if (Array.isArray(s.celebrities)) s.celebrities.forEach(function (c) { specialList.push({ npc: c, isCeleb: true }); });
      for (var si = 0; si < specialList.length; si++) {
        var spItem = specialList[si];
        var sn = spItem.npc;
        if (Math.hypot(wp.x - sn.x, wp.y - sn.y) < 18) {
          if (Math.hypot(player.x - sn.x, player.y - sn.y) < 36) {
            CS.NPC && CS.NPC.talkWithSpecialNpc(CS.State.getActiveActor(), sn, spItem.isCeleb);
            clearTapNav();
            return;
          }
          player.tapInteractSpecialNpc = spItem;
          player.tapTarget = { x: sn.x, y: sn.y };
          player.tapPath = CS.Map.findPath(player.x / T, player.y / T, Math.floor(sn.x / T), Math.floor(sn.y / T));
          if (player.tapPath.length === 0) {
            CS.NPC && CS.NPC.talkWithSpecialNpc(CS.State.getActiveActor(), sn, spItem.isCeleb);
            clearTapNav();
          }
          return;
        }
      }
    }

    // Тап по любому другому коллеге — подойти и открыть контакт (Поговорить / Позвать на курилку / Подбодрить)!
    for (var ci = 0; ci < s.crew.length; ci++) {
      var col = s.crew[ci];
      if (col.id === s.activeCrewId) continue;
      if (Math.hypot(wp.x - col.x, wp.y - col.y) < 20) {
        if (Math.hypot(player.x - col.x, player.y - col.y) < 44 && CS.UI && CS.UI.openSocialMenu) {
          CS.UI.openSocialMenu(col.id);
          clearTapNav();
          return;
        }
        player.tapInteractCrewId = col.id;
        player.tapTarget = { x: col.x, y: col.y };
        player.tapPath = CS.Map.findPath(player.x / T, player.y / T, Math.floor(col.x / T), Math.floor(col.y / T));
        if (player.tapPath.length === 0 && CS.UI && CS.UI.openSocialMenu) {
          CS.UI.openSocialMenu(col.id);
          clearTapNav();
        }
        return;
      }
    }

    for (var c = 0; c < s.carts.length; c++) {
      var cart = s.carts[c];
      if (cart.id !== player.attachedCartId && Math.hypot(wp.x - cart.x, wp.y - cart.y) < 16) {
        player.tapInteractCartId = cart.id;
        player.tapTarget = { x: cart.x, y: cart.y };
        player.tapPath = CS.Map.findPath(player.x / T, player.y / T, Math.floor(cart.x / T), Math.floor(cart.y / T));
        return;
      }
    }

    var st = CS.Map.getStationAtWorldPos(wp.x, wp.y);
    if (st) {
      player.tapInteractStationId = st.id;
      player.tapTarget = { x: st.interactTx * T + 8, y: st.interactTy * T + 8 };
      player.tapPath = CS.Map.findPath(player.x / T, player.y / T, st.interactTx, st.interactTy);
      if (player.tapPath.length === 0) {
        player.nearestStation = st;
        triggerTapArrivalInteraction(st);
        clearTapNav();
      }
      return;
    }

    var gx = Math.max(1, Math.min(CS.Map.W - 2, Math.floor(wp.x / T)));
    var gy = Math.max(2, Math.min(CS.Map.H - 2, Math.floor(wp.y / T)));
    player.tapTarget = { x: gx * T + 8, y: gy * T + 8 };
    player.tapPath = CS.Map.findPath(player.x / T, player.y / T, gx, gy);
  }

  function triggerTapArrivalInteraction(st) {
    var cx = (st.tx + st.tw / 2) * T;
    var cy = (st.ty + st.th / 2) * T;
    if (Math.abs(cx - player.x) > Math.abs(cy - player.y)) player.facing = cx > player.x ? 'right' : 'left';
    else player.facing = cy > player.y ? 'down' : 'up';

    player.nearestStation = st;
    var stItems = CS.State.getItemsOnStation(st.id);
    if (!player.carryingId && !player.attachedCartId && stItems[0]) {
      var eq = stItems[0];
      var s = CS.State.data;
      var isKuzSale = st.type === 'SALES_DESK' && s.kuzmenkoOrder && eq.catalogId === s.kuzmenkoOrder.catalogId;
      var needsHold = isKuzSale ||
        ((st.type === 'PREP' || st.type === 'DOLLY_BAY') && (!eq.inspectedReturn || !!getFixableDefectForStation(eq, st.type) || (!eq.prepped && eq.defects.length === 0) || eq.codexUnbacked)) ||
        ((st.type === 'OPTICS') && (eq.category === 'LENS' && (!eq.prepped || !eq.inspectedReturn))) ||
        ((st.type === 'ELECTRONICS' || st.type === 'MECHANICS' || st.type === 'OPTICS' || st.type === 'WASH') && !!getFixableDefectForStation(eq, st.type));

      if (needsHold) {
        player.autoHoldActive = true;
        return;
      }
    }
    handleActionPress();
  }

  function evaluateContext() {
    var s = CS.State.data;
    var fp = getFacingPoint();
    player.nearestStation = CS.Map.findNearestStation(fp.x, fp.y, 20) || CS.Map.findNearestStation(player.x, player.y, 18);
    player.nearestCart = findNearestCart(24);
    var kr = CS.State.getCrewById('krasnozhon');
    player.nearKrasnozhon = kr && kr.id !== s.activeCrewId && Math.hypot(player.x - kr.x, player.y - kr.y) < 24;
    player.nearKuzmenko = !!(s.kuzmenkoBoss && s.kuzmenkoBoss.present && Math.hypot(player.x - s.kuzmenkoBoss.x, player.y - s.kuzmenkoBoss.y) < 36);
    player.nearDog = !!(s.dog && s.dog.present && Math.hypot(player.x - s.dog.x, player.y - s.dog.y) < 26);
    player.nearReturn1AC = !!(s.returnArrival && s.returnArrival.phase === 'OFFERING' && s.returnArrival.actor && s.returnArrival.actor.visible && Math.hypot(player.x - s.returnArrival.actor.x, player.y - s.returnArrival.actor.y) < 42);

    // Ищем ближайшего активного 1AC / клиента, чтобы выдающий мог поговорить и посмотреть его точный список техники!
    var bestCliOrd = null, bestCliD = 38;
    for (var co = 0; co < s.orders.length; co++) {
      var oCand = s.orders[co];
      if ((oCand.status === 'ACTIVE' || oCand.status === 'TESTING_WAIT') && oCand.clientArrived && oCand.clientPos) {
        var od = Math.hypot(player.x - oCand.clientPos.x, player.y - oCand.clientPos.y);
        if (od < bestCliD) { bestCliD = od; bestCliOrd = oCand; }
      }
    }
    player.nearestClientOrder = bestCliOrd;

    // Ищем ближайшего 1AC в Тест-комнате или звезду в Большом Павильоне для общения (+большой бонус после 3 бесед!)
    var bestSpec = null, bestSpecD = 34;
    if (!s.isNightShift) {
      if (Array.isArray(s.testRoom1ACs)) {
        s.testRoom1ACs.forEach(function (a) {
          var d = Math.hypot(player.x - a.x, player.y - a.y);
          if (d < bestSpecD) { bestSpecD = d; bestSpec = { npc: a, isCeleb: false }; }
        });
      }
      if (Array.isArray(s.celebrities)) {
        s.celebrities.forEach(function (c) {
          var d = Math.hypot(player.x - c.x, player.y - c.y);
          if (d < bestSpecD) { bestSpecD = d; bestSpec = { npc: c, isCeleb: true }; }
        });
      }
    }
    player.nearestSpecialNpc = bestSpec;

    // Ищем ближайшего коллегу для общения / приглашения на курилку!
    var bestCol = null, bestColD = 28;
    for (var nc = 0; nc < s.crew.length; nc++) {
      var cand = s.crew[nc];
      if (cand.id === s.activeCrewId) continue;
      var cd = Math.hypot(player.x - cand.x, player.y - cand.y);
      if (cd < bestColD) { bestColD = cd; bestCol = cand; }
    }
    player.nearestCrew = bestCol;

    var carryEq = player.carryingId ? CS.State.getEquipmentById(player.carryingId) : null;
    var attachedCart = player.attachedCartId ? s.carts.find(function (c) { return c.id === player.attachedCartId; }) : null;
    var st = player.nearestStation;

    if (player.nearKrasnozhon && !attachedCart && kr.carryingId) {
      player.contextPrompt = '[E] Прогнать Красножона и отобрать украденную технику!';
      return;
    }

    if (player.nearReturn1AC && !attachedCart) {
      var raPay = s.returnArrival.offerMoney || 0;
      player.contextPrompt = '[E] 🚐 ' + s.returnArrival.actor.name + ' (Возврат): Выгрузить за +' + raPay.toLocaleString('ru-RU') + ' ₴ или 1AC сам!';
      return;
    }

    if (player.nearKuzmenko && !attachedCart) {
      player.contextPrompt = '[E] 👑 Кузьменко (Гендиректор): Поговорить / 💸 Потребовать повышения зарплаты!';
      return;
    }

    if (player.nearDog && !attachedCart) {
      player.contextPrompt = '[E] 🐾 Погладить складского пса Патрона' + (s.dog.pettedToday ? ' (хороший мальчик!)' : ' (+0.15 ★ и +500 ₴ на удачу!)');
      return;
    }

    if (player.nearestClientOrder && !attachedCart) {
      var cOrd = player.nearestClientOrder;
      var needsHeld = carryEq && cOrd.requirements.some(function (r) { return !r.fulfilled && r.catalogId === carryEq.catalogId; });
      if (needsHeld) {
        player.contextPrompt = '[E] 📦 Выдать ' + carryEq.shortName + ' → ' + cOrd.client.name + ' (' + cOrd.deliveredIds.length + '/' + cOrd.requirements.length + ')';
      } else {
        player.contextPrompt = '[E] 📋 Поговорить с ' + cOrd.client.name + ' — посмотреть нужную ему технику (' + cOrd.deliveredIds.length + '/' + cOrd.requirements.length + ')';
      }
      return;
    }

    if (player.nearestSpecialNpc && !attachedCart && !carryEq) {
      var snObj = player.nearestSpecialNpc.npc;
      var bonusHint = snObj.bonusGivenToday
        ? '(бонус сегодня уже получен)'
        : ('(' + (snObj.talkCount || 0) + '/3 — поговорите ещё, чтобы получить БОЛЬШОЙ БОНУС!)');
      player.contextPrompt = '[E] 💬 Поговорить с ' + snObj.name + ' ' + bonusHint;
      return;
    }

    if (player.nearestCrew && !st && !attachedCart && !carryEq) {
      player.contextPrompt = '[E / T] 💬 ' + player.nearestCrew.name + ': Поговорить / 🚬 Позвать на курилку / 🤝 Подбодрить';
      return;
    }

    if (attachedCart) {
      if (st && (st.type === 'DISPATCH_ZONE' || st.type === 'TEST_ROOM' || st.type === 'PAVILION_SET')) {
        player.contextPrompt = '[E] Выдать заказ с тележки (' + attachedCart.items.length + ' поз.) | [F] Взять кейс';
      } else {
        player.contextPrompt = '[E] Отпустить тележку Magliner | [F] Снять кейс (' + attachedCart.items.length + '/' + attachedCart.capacity + ')';
      }
      return;
    }

    if (player.nearestCart && (!st || st.type === 'DISPATCH_ZONE')) {
      player.contextPrompt = carryEq
        ? '[E] Погрузить ' + carryEq.shortName + ' на Magliner (' + player.nearestCart.items.length + '/' + player.nearestCart.capacity + ')'
        : '[E] Катить Magliner (' + player.nearestCart.items.length + '/' + player.nearestCart.capacity + ') | [F] Взять кейс';
      return;
    }

    if (!st) {
      if (carryEq) {
        if (carryEq.codexUnbacked) {
          player.contextPrompt = '💾 НЕСЛИТЫЕ ДУБЛИ! Несите ' + carryEq.shortName + ' на СТОЛ ВИТИ (+7 000 ₴)! НЕ ФОРМАТИРУЙТЕ!';
        } else if (carryEq.defects.indexOf('missing_acc') !== -1) {
          player.contextPrompt = '📋 НЕДОВОЗ (' + (carryEq.missingAccName || 'мелочёвка') + ')! Отнесите на СТОЛ ВИТИ для акта!';
        } else {
          player.contextPrompt = 'В руках: ' + carryEq.name + (carryEq.prepped ? ' [Готово ✓]' : ' (тапните по столу или полке!)');
        }
      } else {
        player.contextPrompt = 'Тапайте по объектам/полу или WASD • 1–0 — смена героя (у каждого свой перк!)';
      }
      return;
    }

    var stItems = CS.State.getItemsOnStation(st.id);

    if (st.type === 'GENERATOR') {
      var fuelPct = Math.round(s.generator.fuel);
      if (s.generator.fuel <= 5) {
        player.contextPrompt = '[E] Дозаправить киногенератор MOVIE SOLUTIONS дизелем (-' + CS.GEN_REFUEL_COST + ' ₴)';
      } else if (!s.generator.running) {
        player.contextPrompt = '[E] ⚡ Запустить киногенератор MOVIE SOLUTIONS (дизель: ' + fuelPct + '%)';
      } else if (s.generator.fuel < 60) {
        player.contextPrompt = '[E] Долить дизель в работающий генератор (-' + CS.GEN_REFUEL_COST + ' ₴, сейчас ' + fuelPct + '%)';
      } else {
        player.contextPrompt = '[E] Заглушить генератор MOVIE SOLUTIONS (дизель: ' + fuelPct + '%)';
      }
    } else if (st.type === 'COFFEE') {
      player.contextPrompt = '[E] ☕ Выпить эспрессо MOVIE SOLUTIONS (вся команда +35% скорости!)';
    } else if (st.type === 'COFFEE_VENDING') {
      var cPrice = CS.COFFEE_VENDING_PRICE || 75;
      player.contextPrompt = '[E] ☕ Купить кофе в автомате (' + cPrice + ' ₴ — Эспрессо/Латте, +30% бодрости!)';
    } else if (st.type === 'URINAL') {
      player.contextPrompt = '[E] 💧 Сходить по-маленькому в писсуар (+25% лёгкости и скорости!)';
    } else if (st.type === 'TOILET') {
      var tBusyWho = (s.crew || []).concat(s.hiredStaff || []).find(function (a) { return a.aiState === 'TOILET_USE' && a.targetStationId === st.id; });
      player.contextPrompt = tBusyWho
        ? ('🚽 Кабинка занята (' + tBusyWho.name + ' сидит внутри!) — [E] постучать!')
        : '[E] 🚽 Сходить по-большому в кабинку (+25% скорости и бодрости!)';
    } else if (st.type === 'UPGRADE_PROP') {
      player.contextPrompt = '[E] ' + st.name + ' (активный апгрейд склада)';
    } else if (st.type === 'CREW_GADGET') {
      var gDef = (CS.CREW_GADGETS && st.crewId) ? CS.CREW_GADGETS[st.crewId] : null;
      var gCd = (s.gadgetCooldowns && s.gadgetCooldowns[st.id]) || 0;
      if (gDef) {
        var gAction = gDef.actionLabel || gDef.effectDesc || 'активировать устройство';
        player.contextPrompt = gCd > 0.1
          ? (gDef.icon + ' ' + gDef.name + ' — перезарядка ' + Math.ceil(gCd) + 'с')
          : ('[E] ' + gDef.icon + ' ' + gDef.name + ' — ' + gAction);
      } else {
        player.contextPrompt = '[E] ⚡ Активировать гаджет: ' + st.name;
      }
    } else if (st.type === 'SMOKE_ZONE') {
      player.contextPrompt = '[E] 🚬 Курилка MOVIE SOLUTIONS — перекурить и позвать коллегу (+30% скорости после перекура!)';
    } else if (st.type === 'CATERING') {
      var catCd = (s.cateringVendor && s.cateringVendor.chatCooldown > 0.1)
        ? (' • Оля занята ' + Math.ceil(s.cateringVendor.chatCooldown) + 'с')
        : ' • 💬 Пообщаться с Олей (+₴!)';
      player.contextPrompt = '[E] 🍽️ Кейтеринг у Павильона — купить еду (₴)' + catCd;
    } else if (st.type === 'LOCKER_BED') {
      player.contextPrompt = '[E] 🛋️ Раздевалка кладовщиков — кровать Лёши (ночью смотрит фильмы под пиво 🍺🎬)';
    } else if (st.type === 'LOCKER_CABINET') {
      player.contextPrompt = '[E] 🚪 Шкафчики кладовщиков — переодеться и освежиться (+20% бодрости!)';
    } else if (st.type === 'BREAKER_PANEL') {
      var brState = (s.electrician && s.electrician.breakerStates && s.electrician.breakerStates[st.id]) || 'GRID';
      player.contextPrompt = brState === 'GEN'
        ? '[E] ⚡ Электрощиток: НА ГЕНЕРАТОРЕ (кондиционеры отключены!)'
        : '[E] ⚡ Электрощиток MOVIE SOLUTIONS: Городская сеть 220V (все тумблеры ON)';
    } else if (st.type === 'PRINTER_3D') {
      var prList = s.printers3d || [];
      var prObj = prList[st.printerIndex || 0];
      if (prObj && prObj.readyCount > 0) {
        player.contextPrompt = '[E] 🖨️ Собрать ' + prObj.readyCount + '× ' + prObj.name + ' (+' + (prObj.readyCount * 350) + ' ₴!)';
      } else {
        var pctPr = prObj ? Math.round(prObj.progress * 100) : 0;
        player.contextPrompt = '🖨️ ' + st.name + ' — печатает (' + pctPr + '%)...';
      }
    } else if (st.type === 'OFFICE') {
      if (s.suppliers && s.suppliers.state === 'WAITING_VITIA') {
        player.contextPrompt = '[E] Принять новую технику от Андрея Петровича и Миколы!';
      } else if (carryEq && carryEq.codexUnbacked) {
        player.contextPrompt = '[E] 💾 Слить дубли с ' + carryEq.shortName + ' на RAID (+7 000 ₴, спасти съёмку!)';
      } else if (carryEq && carryEq.defects.indexOf('missing_acc') !== -1) {
        player.contextPrompt = '[E] 📋 Закрыть акт недовоза (' + (carryEq.missingAccName || 'мелочёвка') + ') и получить +2 600 ₴!';
      } else if (s.cctvDisputes && s.cctvDisputes.length > 0) {
        player.contextPrompt = '[E] 📹 Проверить камеры CCTV (' + s.cctvDisputes.length + ' спор) — доказать что выдали целой!';
      } else {
        player.contextPrompt = '[E] 💻 Ноутбук Вити — Заказы (5–20/день), Камеры CCTV, Магазин, Склад';
      }
    } else if (st.type === 'SALES_RACK') {
      if (carryEq) {
        var warnBad = (!carryEq.prepped || carryEq.defects.length > 0) ? ' ⚠️ НЕ ПОДГОТОВЛЕНА — штраф от Кузьменко!' : ' ✓ Готово к продаже!';
        player.contextPrompt = '[E] Выставить ' + carryEq.shortName + ' на стеллаж продаж' + warnBad;
      } else if (stItems.length > 0) {
        var badOne = stItems.find(function (e) { return !e.prepped || e.defects.length > 0; });
        player.contextPrompt = badOne
          ? '[E] Снять ' + badOne.shortName + ' со стеллажа продаж на подготовку (иначе штраф Кузьменко!)'
          : '[E] Взять ' + stItems[0].shortName + ' со стеллажа продаж (' + stItems.length + '/' + st.capacity + ')';
      } else {
        player.contextPrompt = 'Стеллаж на продажу у Красножона (выставьте проверенную технику для операторов!)';
      }
    } else if (st.type === 'SALES_DESK') {
      if (carryEq) {
        player.contextPrompt = '[E] Положить ' + carryEq.shortName + ' на Стол Красножона (продажа Кузьменко)';
      } else if (stItems[0]) {
        if (s.kuzmenkoOrder && stItems[0].catalogId === s.kuzmenkoOrder.catalogId) {
          var bonusNote = s.activeCrewId === 'krasnozhon' ? ' (+20% перк!)' : '';
          player.contextPrompt = '[Удерживать E / Тап] ПРОДАТЬ ' + stItems[0].shortName + ' Кузьменко' + bonusNote + '!';
        } else {
          player.contextPrompt = '[E] Забрать ' + stItems[0].shortName + ' со стола Красножона';
        }
      } else {
        player.contextPrompt = 'Стол Красножона (для SMS-заказов Кузьменко)';
      }
    } else if (st.type === 'OPTICS_DROP') {
      player.contextPrompt = carryEq
        ? '[E] Положить чистую оптику на Склад №1 под разнос'
        : (stItems[0] ? '[E] Взять чистую ' + stItems[0].shortName + ' на стеллаж' : 'Тумба чистой оптики от Александра');
    } else if (st.type === 'RETURN_ZONE' || st.type === 'RETURN_RACK') {
      if (carryEq) {
        player.contextPrompt = '[E] Положить ' + carryEq.shortName + ' на ' + st.name + ' (' + stItems.length + '/' + st.capacity + ')';
      } else if (stItems.length > 0) {
        var bRet = pickBestReturnItem(stItems);
        player.contextPrompt = bRet.status === CS.STATUS.UNLOADING
          ? '[E] Выгрузить ' + bRet.shortName + ' со Starwagen (+600 ₴!)'
          : (bRet.codexUnbacked ? '[E] 💾 Взять карту с НЕСЛИТЫМИ ДУБЛЯМИ (→ Стол Вити!)' : '[E] Взять возврат: ' + bRet.name + ' (' + stItems.length + '/' + st.capacity + ')');
      } else {
        player.contextPrompt = st.name + ' — свободно (' + st.capacity + ' мест под возвраты)';
      }
    } else if (st.type === 'TEST_ROOM') {
      var readyFromTest = stItems.find(function (e) { return e.status === CS.STATUS.SHELF; });
      if (carryEq) {
        player.contextPrompt = '[E] Отдать ' + carryEq.shortName + ' на тест в ' + st.name + '!';
      } else if (readyFromTest) {
        player.contextPrompt = '[E] Забрать тейпованную ' + readyFromTest.shortName + ' из тест-комнаты на отгрузку!';
      } else if (stItems.length > 0) {
        player.contextPrompt = st.name + ': 1AC тестирует комплект по мире Siemens Star...';
      } else {
        player.contextPrompt = st.name + ' — принесите заказанную технику сюда!';
      }
    } else if (st.type === 'PAVILION_SET' || st.type === 'DISPATCH_ZONE') {
      player.contextPrompt = carryEq
        ? '[E] Отсканировать и выдать ' + carryEq.shortName + ' → ' + st.name + '!'
        : st.name + ' — принесите заказанную технику сюда!';
    } else if (st.type === 'DOLLY_BAY') {
      if (carryEq) player.contextPrompt = '[E] Поставить ' + carryEq.shortName + ' на стенд Долли';
      else if (stItems[0]) player.contextPrompt = (!stItems[0].prepped || !stItems[0].inspectedReturn)
        ? '[Удерживать E / Тап] Проверить ' + stItems[0].shortName
        : '[E] Взять проверенную ' + stItems[0].shortName + ' на выдачу';
      else player.contextPrompt = st.name;
    } else if (st.type === 'RACK') {
      if (carryEq) {
        player.contextPrompt = '[E] Поставить ' + carryEq.shortName + ' на ' + st.name;
      } else if (stItems.length > 0) {
        var uniqMap = {};
        var uniqCnt = 0;
        stItems.forEach(function (it) { if (!uniqMap[it.catalogId]) { uniqMap[it.catalogId] = true; uniqCnt++; } });
        player.contextPrompt = uniqCnt >= 2
          ? ('[E] Выбрать технику со стеллажа (' + uniqCnt + ' моделей / ' + stItems.length + ' шт.)')
          : ('[E] Взять ' + pickBestItemFromRack(stItems).name);
      } else {
        player.contextPrompt = st.name + ' (пусто)';
      }
    } else if (st.type === 'CHARGER') {
      player.contextPrompt = carryEq
        ? '[E] Поставить батарею на Battery Wall' + (s.activeCrewId === 'zhenya' ? ' (+15% перк Жени!)' : '')
        : (stItems[0] ? '[E] Снять ' + stItems[0].shortName + ' (' + Math.round(stItems[0].charge) + '% / макс ' + Math.round(stItems[0].maxCharge || 100) + '%)' : st.name);
    } else if (st.type === 'PRO_DROP') {
      if (carryEq) {
        player.contextPrompt = '[E] Сдать ' + carryEq.shortName + ' в PRO Service (Андрей и Миша заберут и вернут!)';
      } else if (stItems[0]) {
        var readyBack = stItems.find(function (e) { return e.defects.length === 0; });
        player.contextPrompt = readyBack
          ? '[E] Забрать починенную ' + readyBack.shortName + ' после PRO Service!'
          : 'Ждёт забора мастерами PRO Service (Андрей — электроника, Миша — механика)';
      } else {
        player.contextPrompt = 'Сдача / Возврат PRO Service — положите сломанную технику сюда!';
      }
    } else if (st.type === 'PREP' || st.type === 'ELECTRONICS' || st.type === 'MECHANICS' || st.type === 'OPTICS' || st.type === 'WASH') {
      if (carryEq) {
        player.contextPrompt = (st.type === 'PREP' && carryEq.codexUnbacked)
          ? '⚠️ ОСТОРОЖНО! На карте неслитые дубли! Отнесите её на СТОЛ ВИТИ, НЕ форматируйте!'
          : '[E] Положить ' + carryEq.shortName + ' на ' + st.name;
      } else if (stItems[0]) {
        var e2 = stItems[0];
        var fix = getFixableDefectForStation(e2, st.type);
        if (e2.codexUnbacked) player.contextPrompt = '⚠️ [E] Заберите карту с дублями (если зажать E — ФОРМАТ и ШТРАФ!)';
        else if (fix) player.contextPrompt = '[Удерживать E / Тап] PRO Service: «' + fix.short + '»';
        else if (!e2.inspectedReturn) player.contextPrompt = '[Удерживать E / Тап] Диагностика возврата: ' + e2.shortName;
        else if (!e2.prepped && (st.type === 'PREP' || st.type === 'OPTICS')) player.contextPrompt = '[Удерживать E / Тап] Проверить: ' + e2.shortName;
        else player.contextPrompt = '[E] Забрать ' + e2.shortName + ' (готово!)';
      } else {
        player.contextPrompt = st.name;
      }
    } else {
      player.contextPrompt = st.name;
    }
  }

  function handleActionPress() {
    var s = CS.State.data;
    if (s.paused || s.dayOver) return;

    var activeActor = CS.State.getActiveActor();
    var carryEq = player.carryingId ? CS.State.getEquipmentById(player.carryingId) : null;
    var attachedCart = player.attachedCartId ? s.carts.find(function (c) { return c.id === player.attachedCartId; }) : null;
    var st = player.nearestStation;
    var kr = CS.State.getCrewById('krasnozhon');

    if (player.nearKrasnozhon && !attachedCart && kr && (kr.carryingId || !st)) {
      CS.NPC.scareKrasnozhon(activeActor);
      syncToActiveActor();
      return;
    }

    if (player.nearReturn1AC && !attachedCart) {
      CS.Audio.click();
      CS.UI && CS.UI.openReturnOfferBar && CS.UI.openReturnOfferBar();
      return;
    }

    if (player.nearKuzmenko && !attachedCart) {
      CS.UI && CS.UI.openKuzmenkoMenu && CS.UI.openKuzmenkoMenu();
      return;
    }

    if (player.nearDog && !attachedCart) {
      CS.NPC && CS.NPC.petDog(activeActor);
      return;
    }

    // Контакт выдающего/игрока с конкретным 1AC / клиентом: выдача нужного кейса или просмотр его личного списка!
    if (player.nearestClientOrder && !attachedCart) {
      var clOrd = player.nearestClientOrder;
      var matchReq = carryEq && clOrd.requirements.some(function (r) { return !r.fulfilled && r.catalogId === carryEq.catalogId; });
      if (matchReq) {
        var delivRes = CS.Orders.deliverItem(carryEq, clOrd.clientPos.x, clOrd.clientPos.y - 12, clOrd.targetStationId, s.activeCrewId);
        if (delivRes.ok) {
          player.carryingId = null;
          if (CS.FX) CS.FX.trigger('DISPATCH_DELIVER', clOrd.clientPos.x, clOrd.clientPos.y - 10, { label: '📦 ' + clOrd.client.name });
        } else {
          CS.Audio.error();
          CS.UI && CS.UI.toast(delivRes.msg, 'warn');
        }
        return;
      }
      if (CS.UI && CS.UI.openClientChecklist) {
        CS.NPC && CS.NPC.say(activeActor, 'Привіт, ' + clOrd.client.name + '! Що тобі треба зібрати?', 2.8);
        CS.UI.openClientChecklist(clOrd.id);
        CS.Audio.click();
        return;
      }
    }

    if (player.nearestSpecialNpc && !attachedCart && !carryEq) {
      CS.NPC && CS.NPC.talkWithSpecialNpc(activeActor, player.nearestSpecialNpc.npc, player.nearestSpecialNpc.isCeleb);
      return;
    }

    if (player.nearestCrew && !st && !attachedCart && !carryEq) {
      if (CS.UI && CS.UI.openSocialMenu) CS.UI.openSocialMenu(player.nearestCrew.id);
      else if (CS.NPC) CS.NPC.talkWithCrew(activeActor, player.nearestCrew, false);
      return;
    }

    if (attachedCart) {
      if (st && (st.type === 'DISPATCH_ZONE' || st.type === 'TEST_ROOM' || st.type === 'PAVILION_SET')) {
        var deliveredAny = 0;
        for (var i = attachedCart.items.length - 1; i >= 0; i--) {
          var item = CS.State.getEquipmentById(attachedCart.items[i]);
          if (!item) continue;
          var res = CS.Orders.deliverItem(item, attachedCart.x, attachedCart.y - 10, st.id, s.activeCrewId);
          if (res.ok) { attachedCart.items.splice(i, 1); deliveredAny++; }
        }
        if (deliveredAny === 0) { CS.Audio.error(); CS.UI && CS.UI.toast('На тележке нет нужных позиций (или нет свободного Film Crew)!', 'warn'); }
        else if (CS.FX) CS.FX.trigger('DISPATCH_DELIVER', attachedCart.x, attachedCart.y - 8, { stationId: st.id });
        return;
      }
      if (CS.FX) CS.FX.trigger('CART_CONTACT', attachedCart.x, attachedCart.y - 4, { label: '🛒 СТОП' });
      player.attachedCartId = null;
      CS.Audio.cartRoll();
      return;
    }

    if (player.nearestCart && (!st || st.type === 'DISPATCH_ZONE')) {
      var cart = player.nearestCart;
      if (carryEq) {
        if (cart.items.length >= cart.capacity) { CS.Audio.error(); return; }
        carryEq.status = CS.STATUS.CART;
        carryEq.stationId = null;
        cart.items.push(carryEq.id);
        player.carryingId = null;
        if (CS.FX) CS.FX.trigger('CART_CONTACT', cart.x, cart.y - 6, { label: '+ ' + carryEq.shortName });
        CS.Audio.pelicanLatch();
      } else {
        player.attachedCartId = cart.id;
        if (CS.FX) CS.FX.trigger('CART_CONTACT', cart.x, cart.y - 4, { label: '🛒 ПОЕХАЛИ!' });
        CS.Audio.cartRoll();
      }
      return;
    }

    if (!st) return;
    var stItems = CS.State.getItemsOnStation(st.id);
    var stCx = (st.tx + st.tw / 2) * T;
    var stCy = (st.ty + st.th / 2) * T;

    // 3 постоянно работающих 3D-принтера у стола Красножона!
    if (st.type === 'PRINTER_3D') {
      var prArr = s.printers3d || [];
      var pr = prArr[st.printerIndex || 0];
      if (pr && pr.readyCount > 0) {
        var cnt = pr.readyCount;
        var reward = cnt * 350;
        var companyPart = Math.round(reward * 0.5);
        var personalPart = reward - companyPart;
        pr.readyCount = 0;
        CS.State.addMoney(companyPart, 'printerIncome', stCx, stCy - 10);
        CS.State.recordStaffCompanyEarning && CS.State.recordStaffCompanyEarning(s.activeCrewId, companyPart);
        CS.State.addStaffPersonalEarning && CS.State.addStaffPersonalEarning(s.activeCrewId, personalPart, stCx, stCy - 20);
        if (CS.Audio && CS.Audio.printerBeep) CS.Audio.printerBeep(); else CS.Audio.cashRegister();
        if (CS.FX) CS.FX.trigger('PRINTER_COLLECT', stCx, stCy - 4, { stationId: st.id, color: pr.color, label: '+' + reward + ' ₴ (3D)' });
        CS.UI && CS.UI.toast('🖨️ Собрано ' + cnt + '× ' + pr.name + ': +' + companyPart + ' ₴ компании и 👛 +' + personalPart + ' ₴ лично!', 'success');
      } else {
        CS.Audio.click();
        if (CS.FX) CS.FX.trigger('PRINTER_DONE', stCx, stCy - 4, { stationId: st.id, color: st.filamentColor || '#38bdf8' });
        CS.UI && CS.UI.toast('🖨️ ' + st.name + ' печатает (' + (pr ? Math.round(pr.progress * 100) : 0) + '%)!', 'info');
      }
      return;
    }

    // Киногенератор MOVIE SOLUTIONS во дворе!
    if (st.type === 'GENERATOR') {
      if (s.generator.fuel <= 5 || (s.generator.running && s.generator.fuel < 60)) {
        if (s.money < CS.GEN_REFUEL_COST) { CS.Audio.error(); CS.UI && CS.UI.toast('Не хватает на дизель!', 'danger'); return; }
        CS.State.addMoney(-CS.GEN_REFUEL_COST, 'electricityExpense', player.x, player.y - 14);
        s.generator.fuel = 100;
        s.generator.running = true;
        CS.Audio.generatorStart ? CS.Audio.generatorStart() : CS.Audio.prepDone();
        if (CS.FX) CS.FX.trigger('GENERATOR_CONTACT', stCx, stCy, { stationId: st.id, label: '⛽ 100% ДИЗЕЛЬ' });
        CS.State.pushRadio(activeActor.name, '⛽ Заправил и запустил киногенератор MOVIE SOLUTIONS (100% дизеля)!', 'ok');
        CS.UI && CS.UI.toast('⛽ Киногенератор заправлен и работает!', 'success');
      } else if (!s.generator.running) {
        s.generator.running = true;
        CS.Audio.generatorStart ? CS.Audio.generatorStart() : CS.Audio.prepDone();
        if (CS.FX) CS.FX.trigger('GENERATOR_CONTACT', stCx, stCy, { stationId: st.id, label: '⚡ 220V ON!' });
        CS.State.pushRadio(activeActor.name, '⚡ Запустил киногенератор MOVIE SOLUTIONS! Свет и зарядки в норме!', 'ok');
        CS.UI && CS.UI.toast('⚡ Киногенератор MOVIE SOLUTIONS запущен!', 'success');
      } else {
        s.generator.running = false;
        CS.Audio.click();
        if (CS.FX) CS.FX.trigger('GENERATOR_CONTACT', stCx, stCy, { stationId: st.id, label: 'ГЕНЕРАТОР OFF' });
        CS.UI && CS.UI.toast('Генератор заглушен (экономия дизеля).', 'info');
      }
      return;
    }

    if (st.type === 'COFFEE') {
      if (CS.Audio.coffeePour) CS.Audio.coffeePour(); else CS.Audio.chargeBeep();
      if (CS.FX) CS.FX.trigger('COFFEE_DRINK', stCx, stCy - 4, { stationId: st.id });
      spawnFloatingText(player.x, player.y - 16, '☕ Эспрессо!', '#fde047');
      CS.NPC && CS.NPC.say(activeActor, 'Смачна кава! Працюємо далі!', 2.2);
      return;
    }

    if (st.type === 'COFFEE_VENDING') {
      var coffeeRes = CS.State.buyCoffeeFromVending(s.activeCrewId, stCx, stCy, false);
      CS.UI && CS.UI.toast(coffeeRes.msg, coffeeRes.ok ? 'success' : 'danger');
      return;
    }

    if (st.type === 'URINAL') {
      activeActor.toiletBuffTimer = 35;
      activeActor.toiletCooldown = 65;
      CS.Audio.click();
      spawnParticles(stCx, stCy - 2, '#38bdf8', 7);
      spawnFloatingText(player.x, player.y - 16, '💧 Облегчение! +25% скорости!', '#7dd3fc');
      CS.NPC && CS.NPC.say(activeActor, 'Фух, стало легше! Погнали працювати! 💧', 2.4);
      CS.UI && CS.UI.toast('💧 ' + activeActor.name + ' сходил по-маленькому в писсуар (+25% скорости на 35с!)', 'info');
      return;
    }

    if (st.type === 'TOILET') {
      var occupant = (s.crew || []).concat(s.hiredStaff || []).find(function (a) {
        return a.id !== activeActor.id && a.aiState === 'TOILET_USE' && a.targetStationId === st.id;
      });
      if (occupant) {
        CS.Audio.error();
        var busyLine = occupant.id === 'vitya'
          ? 'ЗАЙНЯТО! Я тут з телефону камери CCTV дивлюсь! 🚽📱'
          : (occupant.id === 'krasnozhon' ? 'ЗАЙНЯТО! Грижа схопила, ще 5 хвилин! 🚽😖' : 'ЗАЙНЯТО! Почекай хвилинку! 🚽');
        CS.NPC && CS.NPC.say(occupant, busyLine, 3.2);
        CS.UI && CS.UI.toast('🚽 Кабинка занята — там сидит ' + occupant.name + '!', 'warn');
        return;
      }
      activeActor.toiletBuffTimer = 45;
      activeActor.toiletCooldown = 80;
      CS.Audio.click();
      spawnParticles(stCx, stCy - 2, '#4ade80', 9);
      spawnFloatingText(player.x, player.y - 16, '🚽 Свежая голова! +25% скорости!', '#4ade80');
      CS.NPC && CS.NPC.say(activeActor, 'Клас, передихнув у кабінці — тепер як новий! 🚽✨', 2.6);
      CS.UI && CS.UI.toast('🚽 ' + activeActor.name + ' сходил по-большому в кабинку (+25% скорости на 45с!)', 'success');
      return;
    }

    if (st.type === 'UPGRADE_PROP') {
      var upgDescMap = {
        fast_chargers:      '⚡ Блок 6A TURBO: все зарядки Battery Wall работают в 2× раза быстрее!',
        printer_3d:         '🖨️ Стойка PRO-филамента: 3D-принтеры печатают в 2× быстрее, ремонт дешевле на 50%!',
        auto_gen:           '🔋 Щит АВР: при блэкауте киногенератор MOVIE SOLUTIONS запускается автоматически!',
        patriot_robot:      '🤖 Док-станция Робота MS-X1: кибер-бот работает 24/7 со скоростью ×2.8!',
        solar_roof:         '☀️ Солнечный инвертор: -60% расходов на свет и 100% скорость зарядок даже при блэкауте!',
        vip_lounge:         '🛋️ VIP-лаунж звёзд: +35% к бонусам от общения со звёздами и +20% к аренде в Павильоне!',
        patriot_brand_sign: '✨ Неоновая вывеска MOVIE SOLUTIONS RENTAL: +0.5 ★ к репутации и +12% ко всем выплатам!',
      };
      CS.Audio.click();
      if (CS.FX) CS.FX.trigger('OFFICE_CONTACT', stCx, stCy - 4, { stationId: st.id, label: '✓ РАБОТАЕТ' });
      CS.UI && CS.UI.toast(upgDescMap[st.upgradeId] || ('✓ Активный апгрейд: ' + st.name), 'success');
      return;
    }

    // Персональные интерактивные гаджеты команды (открываются на Ур. 2+ улучшения персонажа!)
    if (st.type === 'CREW_GADGET') {
      if (CS.State.useCrewGadget) {
        var gRes = CS.State.useCrewGadget(st.id, activeActor);
        if (gRes.ok) {
          if (CS.Audio.prepDone) CS.Audio.prepDone(); else CS.Audio.click();
          spawnParticles(stCx, stCy - 4, '#22d3ee', 14);
          spawnFloatingText(stCx, stCy - 16, gRes.shortFx || '⚡ ГАДЖЕТ!', '#fde047');
        } else {
          CS.Audio.error();
        }
        CS.UI && CS.UI.toast(gRes.msg, gRes.ok ? 'success' : 'warn');
        CS.UI && CS.UI.renderHud && CS.UI.renderHud();
      }
      return;
    }

    // Курилка MOVIE SOLUTIONS во дворе: перекур + позвать ближайшего коллегу поболтать!
    if (st.type === 'SMOKE_ZONE') {
      activeActor.isSmoking = true;
      activeActor.socialTimer = 9.0;
      activeActor.smokeBuffTimer = 45;
      if (CS.Audio && CS.Audio.smokeLighter) CS.Audio.smokeLighter();
      if (CS.FX) CS.FX.trigger('SMOKE_BREAK', stCx, stCy - 4, { stationId: st.id, label: '🚬 ПЕРЕКУР +30%!' });
      CS.NPC && CS.NPC.inviteToSmokeBreak(activeActor, null, false);
      return;
    }

    // Кейтеринг возле Павильона: меню еды (за ₴) + общение с продавщицей Олей (приносит ₴!)
    if (st.type === 'CATERING') {
      if (CS.Audio && CS.Audio.click) CS.Audio.click();
      if (CS.UI && CS.UI.openCateringModal) CS.UI.openCateringModal();
      return;
    }

    // Раздевалка кладовщиков (кровать и шкафчики)
    if (st.type === 'LOCKER_BED') {
      if (CS.Audio && CS.Audio.click) CS.Audio.click();
      CS.NPC && CS.NPC.say(activeActor, 'Тут Льоша вночі дивиться фільми під пивко! 🍺🎬', 3.2);
      CS.UI && CS.UI.toast('🛋️ Кровать в раздевалке кладовщиков — ночью Лёша сам приходит сюда смотреть фильмы под пиво!', 'info');
      return;
    }
    if (st.type === 'LOCKER_CABINET') {
      activeActor.smokeBuffTimer = Math.max(activeActor.smokeBuffTimer || 0, 30);
      if (CS.Audio && CS.Audio.pelicanLatch) CS.Audio.pelicanLatch();
      spawnParticles(stCx, stCy - 4, '#fde047', 8);
      CS.NPC && CS.NPC.say(activeActor, 'Перевдягнув свіжу футболку MOVIE SOLUTIONS — працюємо далі! 👕', 2.8);
      CS.UI && CS.UI.toast('🚪 ' + activeActor.name + ' освежился у шкафчиков (+бодрость!)', 'success');
      return;
    }

    // Электрощиток с тумблерами
    if (st.type === 'BREAKER_PANEL') {
      var bSt = (s.electrician && s.electrician.breakerStates && s.electrician.breakerStates[st.id]) || 'GRID';
      if (CS.Audio && CS.Audio.gadgetActivate) CS.Audio.gadgetActivate();
      CS.UI && CS.UI.toast(
        bSt === 'GEN'
          ? '⚡ ' + st.name + ': переключён на ГЕНЕРАТОР! Кондиционеры отключены электриком Толиком.'
          : '💡 ' + st.name + ': питание от городской сети 220V в норме!',
        bSt === 'GEN' ? 'warn' : 'info'
      );
      return;
    }

    // Стол Вити: поставки / Спасение Codex / Закрытие акта недовоза / Планшет MOVIE SOLUTIONS OS
    if (st.type === 'OFFICE') {
      if (CS.FX) CS.FX.trigger('OFFICE_CONTACT', stCx, stCy - 4, { stationId: st.id });
      if (s.suppliers && s.suppliers.state === 'WAITING_VITIA') {
        CS.NPC.acceptSuppliersDelivery();
        return;
      }
      if (carryEq && carryEq.codexUnbacked) {
        carryEq.codexUnbacked = false;
        carryEq.prepped = true;
        if (CS.Audio && CS.Audio.codexTransfer) CS.Audio.codexTransfer();
        if (s.activeEvent && s.activeEvent.id === 'CODEX_RESCUE') s.activeEvent = null;
        CS.State.addMoney(7000, 'compensationIncome', player.x, player.y - 16);
        CS.State.recordStaffCompanyEarning && CS.State.recordStaffCompanyEarning(s.activeCrewId, 7000);
        CS.State.changeReputation(0.3, player.x, player.y - 24);
        CS.Audio.cashRegister();
        spawnParticles(player.x, player.y - 10, '#4ade80', 12);
        CS.State.pushRadio('Продюсер', '💾 СПАСИБО! Дубли с ' + carryEq.shortName + ' слиты на RAID! Вы спасли съёмку (+7 000 ₴)!', 'ok');
        CS.UI && CS.UI.toast('💾 Дубли спасены на RAID Вити! Премия +7 000 ₴ и +0.3 ★!', 'success');
        return;
      }
      if (carryEq && carryEq.defects.indexOf('missing_acc') !== -1) {
        var mIdx = carryEq.defects.indexOf('missing_acc');
        carryEq.defects.splice(mIdx, 1);
        var accName = carryEq.missingAccName || 'мелочёвку';
        carryEq.missingAccName = null;
        var comp = CS.DEFECTS.missing_acc.clientCompensation;
        CS.State.addMoney(comp, 'compensationIncome', player.x, player.y - 14);
        CS.State.recordStaffCompanyEarning && CS.State.recordStaffCompanyEarning(s.activeCrewId, comp);
        CS.Audio.cashRegister();
        CS.State.pushRadio('Витя', '📋 Клиент оплатил недовоз (' + accName + ') по ' + carryEq.shortName + ': +' + comp.toLocaleString('ru-RU') + ' ₴!', 'ok');
        CS.UI && CS.UI.toast('📋 Акт недовоза (' + accName + ') закрыт! +' + comp.toLocaleString('ru-RU') + ' ₴!', 'success');
        return;
      }
      if (s.cctvDisputes && s.cctvDisputes.length > 0) {
        CS.NPC && CS.NPC.checkCctvCameras(true);
        return;
      }
      CS.Audio.click();
      CS.UI && CS.UI.openTablet('orders');
      return;
    }

    // Стеллаж на продажу возле Красножона!
    if (st.type === 'SALES_RACK') {
      if (carryEq) {
        if (stItems.length >= st.capacity) { CS.Audio.error(); return; }
        carryEq.status = CS.STATUS.FOR_SALE;
        carryEq.stationId = st.id;
        player.carryingId = null;
        if (CS.FX) CS.FX.trigger('SALES_CONTACT', stCx, stCy - 4, { stationId: st.id, label: '🏷️ НА ПРОДАЖУ' });
        CS.Audio.placeCase();
        var isKuzItem = !!(s.kuzmenkoOrder && carryEq.catalogId === s.kuzmenkoOrder.catalogId);
        if (CS.NPC && CS.NPC.dispatchMishaSalesPickup) CS.NPC.dispatchMishaSalesPickup(isKuzItem);
        if (isKuzItem) {
          CS.UI && CS.UI.toast('🚐 ' + carryEq.shortName + ' на стеллаже Продажи — Миша (Перевозчик) уже идёт забирать для Кузьменко!', 'success');
        } else if (!carryEq.prepped || carryEq.defects.length > 0) {
          CS.UI && CS.UI.toast('⚠️ ' + carryEq.shortName + ' на продаже НЕ подготовлена — проверьте её до прихода Миши (Перевозчика), иначе Кузьменко оштрафует Красножона!', 'warn');
        } else {
          CS.UI && CS.UI.toast('🚐 ' + carryEq.shortName + ' на стеллаже Продажи — Миша (Перевозчик) скоро заберёт для Кузьменко!', 'success');
        }
      } else if (stItems.length > 0) {
        var pickSale = stItems.find(function (e) { return !e.prepped || e.defects.length > 0; }) || stItems[0];
        pickSale.status = CS.STATUS.CARRIED;
        pickSale.stationId = null;
        pickSale.claimedByNpc = null;
        player.carryingId = pickSale.id;
        if (CS.FX) CS.FX.trigger('SALES_CONTACT', stCx, stCy - 4, { stationId: st.id, label: pickSale.shortName });
        CS.Audio.pelicanLatch();
      }
      return;
    }

    // Стол Красножона
    if (st.type === 'SALES_DESK') {
      if (carryEq) {
        if (stItems.length >= st.capacity) { CS.Audio.error(); return; }
        carryEq.status = CS.STATUS.STOLEN;
        carryEq.stationId = st.id;
        player.carryingId = null;
        if (CS.FX) CS.FX.trigger('SALES_CONTACT', stCx, stCy - 4, { stationId: st.id, label: '📱 КРАСНОЖОН' });
        CS.Audio.placeCase();
        if (s.kuzmenkoOrder && carryEq.catalogId === s.kuzmenkoOrder.catalogId) {
          CS.UI && CS.UI.toast('📱 Зажмите [E] или тапните по столу, чтобы продать Кузьменко!', 'warn');
        }
      } else if (stItems[0]) {
        var isKuz = s.kuzmenkoOrder && stItems[0].catalogId === s.kuzmenkoOrder.catalogId;
        if (!isKuz) {
          var stolen = stItems[0];
          stolen.status = CS.STATUS.CARRIED;
          stolen.stationId = null;
          stolen.claimedByNpc = null;
          player.carryingId = stolen.id;
          if (CS.FX) CS.FX.trigger('SALES_CONTACT', stCx, stCy - 4, { stationId: st.id, label: stolen.shortName });
          CS.Audio.pelicanLatch();
        }
      }
      return;
    }

    if (st.type === 'OPTICS_DROP') {
      if (carryEq) {
        if (stItems.length >= st.capacity) { CS.Audio.error(); return; }
        carryEq.status = CS.STATUS.OPTICS_READY;
        carryEq.stationId = st.id;
        player.carryingId = null;
        if (CS.FX) CS.FX.trigger('OPTICS_CLEAN', stCx, stCy - 4, { stationId: st.id, label: '🔭 ОПТИКА' });
        CS.Audio.placeCase();
      } else if (stItems[0]) {
        var optEq = stItems[0];
        optEq.status = CS.STATUS.CARRIED;
        optEq.stationId = null;
        optEq.claimedByNpc = null;
        player.carryingId = optEq.id;
        if (CS.FX) CS.FX.trigger('OPTICS_CLEAN', stCx, stCy - 4, { stationId: st.id, label: optEq.shortName });
        CS.Audio.pelicanLatch();
      }
      return;
    }

    // Паллеты и стеллажи приёмки / возвратов Starwagen!
    if (st.type === 'RETURN_ZONE' || st.type === 'RETURN_RACK') {
      if (carryEq) {
        if (stItems.length >= st.capacity) { CS.Audio.error(); CS.UI && CS.UI.toast('Стеллаж/паллета приёмки заполнены!', 'warn'); return; }
        carryEq.status = CS.STATUS.RETURNED;
        carryEq.stationId = st.id;
        player.carryingId = null;
        if (CS.FX) CS.FX.trigger('RETURN_UNLOAD', stCx, stCy - 4, { stationId: st.id, label: carryEq.shortName });
        CS.Audio.placeCase();
        return;
      }
      if (stItems.length > 0) {
        var rBest = pickBestReturnItem(stItems);
        if (rBest.status === CS.STATUS.UNLOADING) {
          rBest.status = CS.STATUS.RETURNED;
          CS.State.addStaffPersonalEarning && CS.State.addStaffPersonalEarning(s.activeCrewId, 600, player.x, player.y - 14);
          s.todayFinance.unloadIncome = (s.todayFinance.unloadIncome || 0) + 600;
          CS.Audio.cashRegister();
          if (CS.FX) CS.FX.trigger('RETURN_UNLOAD', stCx, stCy - 4, { stationId: st.id, label: '👛 +600 ₴' });
          spawnFloatingText(player.x, player.y - 22, '👛 Личные +600 ₴', '#fde047');
          return;
        }
        rBest.status = CS.STATUS.CARRIED;
        rBest.stationId = null;
        rBest.claimedByNpc = null;
        player.carryingId = rBest.id;
        if (CS.FX) CS.FX.trigger('RETURN_UNLOAD', stCx, stCy - 4, { stationId: st.id, label: rBest.shortName });
        CS.Audio.pelicanLatch();
      }
      return;
    }

    // Тест-комнаты 1–3 (Этап 1: сдать на тест; После теста: забрать тейпованные кейсы на отгрузку!)
    if (st.type === 'TEST_ROOM') {
      if (carryEq) {
        var resT = CS.Orders.deliverItem(carryEq, player.x, player.y - 12, st.id, s.activeCrewId);
        if (resT.ok) {
          player.carryingId = null;
          if (CS.FX) CS.FX.trigger('DISPATCH_DELIVER', stCx, stCy - 4, { stationId: st.id, label: '🎬 НА ТЕСТ!' });
        } else { CS.Audio.error(); CS.UI && CS.UI.toast(resT.msg, 'warn'); }
      } else {
        var readyT = stItems.find(function (e) { return e.status === CS.STATUS.SHELF; });
        if (readyT) {
          readyT.status = CS.STATUS.CARRIED;
          readyT.stationId = null;
          readyT.claimedByNpc = null;
          player.carryingId = readyT.id;
          if (CS.FX) CS.FX.trigger('RACK_PICK', stCx, stCy - 4, { stationId: st.id, label: '📦 НА ОТГРУЗКУ' });
          CS.Audio.pelicanLatch();
        }
      }
      return;
    }

    // Рампа Starwagen / Большой Павильон
    if (st.type === 'DISPATCH_ZONE' || st.type === 'PAVILION_SET') {
      if (carryEq) {
        var result = CS.Orders.deliverItem(carryEq, player.x, player.y - 12, st.id, s.activeCrewId);
        if (result.ok) {
          player.carryingId = null;
          if (CS.FX) CS.FX.trigger('DISPATCH_DELIVER', stCx, stCy - 4, { stationId: st.id, label: '🎬 ВЫДАНО!' });
        } else { CS.Audio.error(); CS.UI && CS.UI.toast(result.msg, 'warn'); }
      }
      return;
    }

    if (st.type === 'DOLLY_BAY') {
      if (carryEq) {
        if (carryEq.category !== 'DOLLY' || stItems.length >= st.capacity) { CS.Audio.error(); return; }
        carryEq.status = CS.STATUS.SHELF;
        carryEq.stationId = st.id;
        player.carryingId = null;
        if (CS.FX) CS.FX.trigger('DOLLY_CONTACT', stCx, stCy - 4, { stationId: st.id, label: '🛤️ НА СТЕНД' });
        CS.Audio.placeCase();
      } else if (stItems[0] && stItems[0].prepped && stItems[0].inspectedReturn && stItems[0].defects.length === 0) {
        var dl = stItems[0];
        dl.status = CS.STATUS.CARRIED; dl.stationId = null; dl.claimedByNpc = null;
        player.carryingId = dl.id;
        if (CS.FX) CS.FX.trigger('DOLLY_CONTACT', stCx, stCy - 4, { stationId: st.id, label: dl.shortName });
        CS.Audio.pelicanLatch();
      }
      return;
    }

    if (st.type === 'RACK') {
      if (carryEq) {
        if (st.category !== 'ANY' && st.category !== carryEq.category && carryEq.category !== 'BATTERY') {
          CS.Audio.error();
          CS.UI && CS.UI.toast('Не тот стеллаж! Это ' + CS.CATEGORIES[carryEq.category].name + ' (Склад №' + CS.CATEGORIES[carryEq.category].warehouse + ').', 'warn');
          return;
        }
        if (stItems.length >= st.capacity) { CS.Audio.error(); return; }
        carryEq.status = CS.STATUS.SHELF;
        carryEq.stationId = st.id;
        player.carryingId = null;
        if (CS.FX) CS.FX.trigger('RACK_PLACE', stCx, stCy - 6, { stationId: st.id, label: carryEq.shortName });
        CS.Audio.placeCase();
      } else {
        // Если на стеллаже 2+ разных модели техники (камер/оптики/др.) — открываем окно выбора модели!
        var uniqueCats = {};
        var uniqueCount = 0;
        stItems.forEach(function (it) { if (!uniqueCats[it.catalogId]) { uniqueCats[it.catalogId] = true; uniqueCount++; } });
        if (uniqueCount >= 2 && CS.UI && CS.UI.openRackPicker) {
          CS.Audio.click();
          CS.UI.openRackPicker(st.id);
          return;
        }
        var best = pickBestItemFromRack(stItems);
        if (best) {
          best.status = CS.STATUS.CARRIED; best.stationId = null; best.claimedByNpc = null;
          player.carryingId = best.id;
          if (CS.FX) CS.FX.trigger('RACK_PICK', stCx, stCy - 6, { stationId: st.id, label: best.shortName });
          CS.Audio.pelicanLatch();
          if (!s.tutorialDone && s.tutorialStep === 0) s.tutorialStep = 1;
        }
      }
      return;
    }

    if (st.type === 'CHARGER') {
      if (carryEq) {
        if (carryEq.charge === null || stItems.length >= 1) { CS.Audio.error(); return; }
        carryEq.status = CS.STATUS.CHARGING;
        carryEq.stationId = st.id;
        if (s.activeCrewId === 'zhenya') {
          carryEq.charge = Math.min(carryEq.maxCharge || 100, carryEq.charge + 15);
          spawnFloatingText(player.x, player.y - 14, '+15% Женя!', '#4ade80');
        }
        player.carryingId = null;
        if (CS.FX) CS.FX.trigger('CHARGER_PLUG', stCx, stCy - 6, { stationId: st.id });
        CS.Audio.chargeBeep();
      } else if (stItems[0]) {
        var b = stItems[0];
        b.status = CS.STATUS.CARRIED; b.stationId = null; b.claimedByNpc = null;
        player.carryingId = b.id;
        if (CS.FX) CS.FX.trigger('CHARGER_UNPLUG', stCx, stCy - 6, { stationId: st.id, label: Math.round(b.charge) + '%' });
        CS.Audio.pelicanLatch();
      }
      return;
    }

    if (st.type === 'PRO_DROP') {
      if (carryEq) {
        if (stItems.length >= st.capacity) { CS.Audio.error(); return; }
        carryEq.status = carryEq.defects.length > 0 ? CS.STATUS.BROKEN : CS.STATUS.SHELF;
        carryEq.stationId = st.id;
        player.carryingId = null;
        if (CS.FX) CS.FX.trigger('ELECTRONICS_FIX', stCx, stCy - 4, { stationId: st.id, label: '🔧 PRO SERVICE' });
        CS.Audio.placeCase();
        if (carryEq.defects.length > 0) {
          CS.UI && CS.UI.toast('🔧 Сдано в PRO Service: Андрей / Миша скоро заберут в ремонт и вернут!', 'info');
        }
      } else if (stItems.length > 0) {
        var pickPro = stItems.find(function (e) { return e.defects.length === 0; }) || stItems[0];
        pickPro.status = CS.STATUS.CARRIED;
        pickPro.stationId = null;
        pickPro.claimedByNpc = null;
        player.carryingId = pickPro.id;
        if (CS.FX) CS.FX.trigger('MECHANICS_FIX', stCx, stCy - 4, { stationId: st.id, label: pickPro.shortName });
        CS.Audio.pelicanLatch();
      }
      return;
    }

    if (st.type === 'PREP' || st.type === 'ELECTRONICS' || st.type === 'MECHANICS' || st.type === 'OPTICS' || st.type === 'WASH') {
      var fxMap = {
        PREP: 'PREP_TICK',
        ELECTRONICS: 'ELECTRONICS_FIX',
        MECHANICS: 'MECHANICS_FIX',
        OPTICS: 'OPTICS_CLEAN',
        WASH: 'WASH_CLEAN',
      };
      if (carryEq) {
        if (stItems.length >= (st.capacity || 1)) { CS.Audio.error(); return; }
        carryEq.status = CS.STATUS.PREP; carryEq.stationId = st.id; player.carryingId = null;
        if (CS.FX) CS.FX.trigger(fxMap[st.type] || 'RACK_PLACE', stCx, stCy - 4, { stationId: st.id, label: carryEq.shortName });
        CS.Audio.placeCase();
      } else if (stItems[0]) {
        var eq = stItems[0];
        if (eq.codexUnbacked) {
          eq.status = CS.STATUS.CARRIED; eq.stationId = null; eq.claimedByNpc = null;
          player.carryingId = eq.id;
          if (CS.FX) CS.FX.trigger('OFFICE_CONTACT', stCx, stCy - 4, { stationId: st.id, label: '💾 СПАСТИ!' });
          CS.Audio.pelicanLatch();
          return;
        }
        var needsHold = ((st.type === 'PREP') && (!eq.inspectedReturn || !!getFixableDefectForStation(eq, st.type) || (!eq.prepped && eq.defects.length === 0))) ||
          ((st.type === 'OPTICS') && (eq.category === 'LENS' && (!eq.prepped || !eq.inspectedReturn))) ||
          ((st.type !== 'PREP') && !!getFixableDefectForStation(eq, st.type));
        if (!needsHold) {
          eq.status = CS.STATUS.CARRIED; eq.stationId = null; eq.claimedByNpc = null;
          player.carryingId = eq.id;
          if (CS.FX) CS.FX.trigger('RACK_PICK', stCx, stCy - 4, { stationId: st.id, label: eq.shortName });
          CS.Audio.pelicanLatch();
        }
      }
    }
  }

  function handleCartUnload() {
    var s = CS.State.data;
    if (s.paused || s.dayOver || player.carryingId) return;
    var cart = player.attachedCartId ? s.carts.find(function (c) { return c.id === player.attachedCartId; }) : player.nearestCart;
    if (!cart || cart.items.length === 0) return;
    var eq = CS.State.getEquipmentById(cart.items.pop());
    if (eq) {
      eq.status = CS.STATUS.CARRIED; eq.stationId = null;
      player.carryingId = eq.id; player.attachedCartId = null;
      if (CS.FX) CS.FX.trigger('CART_CONTACT', cart.x, cart.y - 6, { label: eq.shortName });
      CS.Audio.pelicanLatch();
    }
  }

  function updateHoldAction(dt) {
    var s = CS.State.data;
    var holding = player.actionHeld || player.autoHoldActive;
    if (!holding || player.carryingId || player.attachedCartId || !player.nearestStation) {
      player.holdProgress = 0;
      player.holdTargetId = null;
      player.autoHoldActive = false;
      return;
    }

    var st = player.nearestStation;
    var stItems = CS.State.getItemsOnStation(st.id);
    var eq = stItems[0];
    if (!eq) { player.holdProgress = 0; player.autoHoldActive = false; return; }

    var mode = null, duration = 2.0, defectToFix = null;

    if (st.type === 'SALES_DESK' && s.kuzmenkoOrder && eq.catalogId === s.kuzmenkoOrder.catalogId) {
      mode = 'KUZMENKO_SALE';
      duration = 2.0;
    } else if (st.type === 'PREP' && eq.codexUnbacked) {
      mode = 'CODEX_BAD_FORMAT';
      duration = 2.2;
    } else if (st.type === 'PREP' || st.type === 'DOLLY_BAY') {
      defectToFix = getFixableDefectForStation(eq, st.type);
      if (!eq.inspectedReturn) { mode = 'INSPECT_RETURN'; duration = 1.8; }
      else if (defectToFix) { mode = 'REPAIR'; duration = defectToFix.repairTime; }
      else if (!eq.prepped && eq.defects.length === 0) { mode = 'PREP_CHECK'; duration = 1.8; }
    } else if (st.type === 'ELECTRONICS' || st.type === 'MECHANICS' || st.type === 'OPTICS' || st.type === 'WASH') {
      defectToFix = getFixableDefectForStation(eq, st.type);
      if (defectToFix) { mode = 'REPAIR'; duration = defectToFix.repairTime; }
      else if (st.type === 'OPTICS' && eq.category === 'LENS' && !eq.inspectedReturn) { mode = 'INSPECT_RETURN'; duration = 1.7; }
      else if (st.type === 'OPTICS' && eq.category === 'LENS' && !eq.prepped) { mode = 'PREP_CHECK'; duration = 1.7; }
    }

    if (!mode) { player.holdProgress = 0; player.autoHoldActive = false; return; }

    // Уникальные перки скорости 10 героев + множитель уровня прокачки + бафф калибратора Лёши!
    var aid = s.activeCrewId;
    var activeActHold = CS.State.getActiveActor();
    var perkSpeed = 1.0;
    if (aid === 'kolobok' && (st.type === 'ELECTRONICS' || st.type === 'MECHANICS' || (st.type === 'PREP' && eq.category === 'CAMERA'))) perkSpeed = 2.0;
    else if (aid === 'alexander' && st.type === 'OPTICS') perkSpeed = 2.2;
    else if (aid === 'misha' && (mode === 'INSPECT_RETURN' || (defectToFix && defectToFix.id === 'unformatted'))) perkSpeed = 2.0;
    else if (aid === 'lesha' && (st.type === 'WASH' || (defectToFix && defectToFix.id === 'ronin_calib'))) perkSpeed = 2.0;
    else if (aid === 'max' && st.type === 'DOLLY_BAY') perkSpeed = 1.6;
    if (CS.State.getCrewWorkMult) perkSpeed *= CS.State.getCrewWorkMult(aid);
    if (activeActHold && (activeActHold.leshaBoostTimer || 0) > 0) perkSpeed *= 1.45;
    duration = duration / perkSpeed;

    if (player.holdTargetId !== eq.id) { player.holdTargetId = eq.id; player.holdProgress = 0; }
    player.holdProgress += dt / duration;
    player.holdSoundTimer -= dt;

    if (player.holdSoundTimer <= 0) {
      player.holdSoundTimer = 0.25;
      var sx = (st.tx + st.tw / 2) * T, sy = (st.ty + 0.7) * T;
      if (st.type === 'ELECTRONICS') {
        CS.Audio.sparkTick();
        if (CS.FX) CS.FX.trigger('ELECTRONICS_FIX', sx, sy, { stationId: st.id });
      } else if (st.type === 'MECHANICS') {
        if (CS.Audio.wrenchTurn) CS.Audio.wrenchTurn(); else CS.Audio.sparkTick();
        if (CS.FX) CS.FX.trigger('MECHANICS_FIX', sx, sy, { stationId: st.id });
      } else if (st.type === 'OPTICS') {
        if (CS.Audio.opticsPuff) CS.Audio.opticsPuff(); else CS.Audio.click();
        if (CS.FX) CS.FX.trigger('OPTICS_CLEAN', sx, sy, { stationId: st.id });
      } else if (st.type === 'WASH') {
        CS.Audio.washTick();
        if (CS.FX) CS.FX.trigger('WASH_CLEAN', sx, sy, { stationId: st.id });
      } else if (st.type === 'DOLLY_BAY') {
        if (CS.Audio.dollyRoll) CS.Audio.dollyRoll(); else CS.Audio.click();
        if (CS.FX) CS.FX.trigger('DOLLY_CONTACT', sx, sy, { stationId: st.id });
      } else if (st.type === 'SALES_DESK') {
        if (CS.Audio.cameraShutter) CS.Audio.cameraShutter(); else CS.Audio.click();
        if (CS.FX) CS.FX.trigger('SALES_CONTACT', sx, sy, { stationId: st.id });
      } else {
        if (CS.Audio.cameraShutter) CS.Audio.cameraShutter(); else CS.Audio.click();
        if (CS.FX) CS.FX.trigger('PREP_TICK', sx, sy, { stationId: st.id });
      }
    }

    if (player.holdProgress >= 1) {
      player.holdProgress = 0;
      player.holdTargetId = null;
      player.autoHoldActive = false;
      var fxX = (st.tx + st.tw / 2) * T, fxY = (st.ty + 0.7) * T;

      if (mode === 'CODEX_BAD_FORMAT') {
        eq.codexUnbacked = false;
        eq.prepped = true;
        if (s.activeEvent && s.activeEvent.id === 'CODEX_RESCUE') s.activeEvent = null;
        CS.State.addMoney(-6000, 'penalties', player.x, player.y - 16);
        CS.State.changeReputation(-0.35, player.x, player.y - 24);
        CS.Audio.error();
        if (CS.FX) CS.FX.trigger('NPC_CONTACT', fxX, fxY, { stationId: st.id, label: '😱 ФОРМАТ!' });
        CS.State.pushRadio('Продюсер', '😱 ВЫ ОТФОРМАТИРОВАЛИ НЕСЛИТУЮ КАРТУ ' + eq.shortName + '! Штраф -6 000 ₴!', 'danger');
        CS.UI && CS.UI.toast('😱 КАТАСТРОФА! Вы форматнули дубли клиента! Штраф -6 000 ₴!', 'danger');
      } else if (mode === 'KUZMENKO_SALE') {
        if (CS.FX) CS.FX.trigger('SALES_CONTACT', fxX, fxY, { stationId: st.id, label: '💰 ПРОДАНО!' });
        CS.Orders.completeKuzmenkoSale(eq, player.x, player.y - 16);
      } else if (mode === 'INSPECT_RETURN') {
        eq.inspectedReturn = true;
        if (eq.hiddenDefects.length > 0) {
          var totalComp = 0;
          var foundList = [];
          eq.hiddenDefects.forEach(function (dId) {
            if (eq.defects.indexOf(dId) === -1) eq.defects.push(dId);
            if (CS.DEFECTS[dId]) {
              if (dId !== 'missing_acc') totalComp += CS.DEFECTS[dId].clientCompensation;
              foundList.push(dId === 'missing_acc' ? ('Недовоз: ' + (eq.missingAccName || 'деталь')) : CS.DEFECTS[dId].short);
            }
          });
          eq.hiddenDefects = [];
          if (aid === 'misha') totalComp = Math.round(totalComp * 1.20);
          if (totalComp > 0) {
            CS.State.addMoney(totalComp, 'compensationIncome', player.x, player.y - 16);
            CS.Audio.cashRegister();
          } else {
            CS.Audio.eventAlert();
          }
          if (CS.FX) CS.FX.trigger('PREP_DONE', fxX, fxY, { stationId: st.id, color: '#f97316', label: '🔍 ДЕФЕКТ!' });
          CS.State.pushRadio('Диагностика', 'На ' + eq.shortName + ' выявлено: ' + foundList.join(', ') + '!', 'warn');
          CS.UI && CS.UI.toast('🔍 Выявлено: ' + foundList.join(', ') + (totalComp > 0 ? (' (+' + totalComp.toLocaleString('ru-RU') + ' ₴)') : ''), 'warn');
        } else {
          eq.prepped = (eq.defects.length === 0);
          CS.Audio.prepDone();
          if (CS.FX) CS.FX.trigger('PREP_DONE', fxX, fxY, { stationId: st.id, label: '✅ ВОЗВРАТ ОК!' });
          spawnFloatingText(player.x, player.y - 16, 'Возврат ОК!', '#4ade80');
        }
      } else if (mode === 'PREP_CHECK') {
        eq.prepped = true;
        if (CS.Audio.tapeRip) CS.Audio.tapeRip();
        CS.Audio.prepDone();
        var doneKind = st.type === 'OPTICS' ? 'OPTICS_CLEAN' : (st.type === 'DOLLY_BAY' ? 'DOLLY_CONTACT' : 'PREP_DONE');
        if (CS.FX) CS.FX.trigger(doneKind, fxX, fxY, { stationId: st.id, label: '✅ ПРОВЕРЕНО!' });
        spawnFloatingText(player.x, player.y - 16, 'Проверено ✓', '#4ade80');
        if (!s.tutorialDone && s.tutorialStep === 1) s.tutorialStep = 2;
      } else if (mode === 'REPAIR' && defectToFix) {
        var cost = CS.State.getRepairCost(defectToFix.id, aid);
        if (s.money < cost) { CS.Audio.error(); CS.UI && CS.UI.toast('Не хватает средств на запчасти!', 'danger'); return; }
        if (cost > 0) CS.State.addMoney(-cost, 'partsExpense', player.x, player.y - 14);
        var idx = eq.defects.indexOf(defectToFix.id);
        if (idx !== -1) eq.defects.splice(idx, 1);
        if (defectToFix.id === 'wet') eq.wetTimer = 0;
        eq.condition = Math.min(100, eq.condition + 35);
        if (eq.defects.length === 0) eq.prepped = true;
        CS.Audio.prepDone();
        var repKind = st.type === 'ELECTRONICS' ? 'ELECTRONICS_FIX' : (st.type === 'MECHANICS' ? 'MECHANICS_FIX' : (st.type === 'OPTICS' ? 'OPTICS_CLEAN' : (st.type === 'WASH' ? 'WASH_CLEAN' : 'PREP_DONE')));
        if (CS.FX) CS.FX.trigger(repKind, fxX, fxY, { stationId: st.id, label: '✅ ПОЧИНЕНО!' });
        spawnFloatingText(player.x, player.y - 16, defectToFix.id === 'unformatted' ? 'Отформатировано ✓' : 'Починено ✓', '#4ade80');
      }
    }
  }

  CS.Player = Object.assign(player, {
    syncFromActiveActor: syncFromActiveActor,
    handleCanvasTap: handleCanvasTap,
    takeSpecificEquipment: function (eq, st) {
      var s = CS.State.data;
      if (!eq || !s || player.carryingId) return false;
      eq.status = CS.STATUS.CARRIED;
      eq.stationId = null;
      eq.claimedByNpc = null;
      player.carryingId = eq.id;
      var act = CS.State.getActiveActor();
      if (act) act.carryingId = eq.id;
      if (st && CS.FX) {
        CS.FX.trigger('RACK_PICK', (st.tx + st.tw / 2) * T, (st.ty + st.th / 2) * T - 6, { stationId: st.id, label: eq.shortName });
      }
      CS.Audio.pelicanLatch();
      if (!s.tutorialDone && s.tutorialStep === 0) s.tutorialStep = 1;
      return true;
    },
    walkToSmokeZone: function (tx, ty) {
      clearTapNav();
      player.tapWalkToSmoke = true;
      player.tapTarget = { x: tx * T + 8, y: ty * T + 8 };
      player.tapPath = CS.Map.findPath(player.x / T, player.y / T, tx, ty);
      if (player.tapPath.length === 0) {
        var act = CS.State.getActiveActor();
        if (act) { act.isSmoking = true; act.socialTimer = 9.0; }
        clearTapNav();
      }
    },

    init: function () {
      syncFromActiveActor();

      var canvasEl = document.getElementById('game-canvas');
      if (canvasEl) {
        var pinchActive = false;
        var lastPinchDist = 0;

        canvasEl.addEventListener('touchstart', function (e) {
          if (e.touches && e.touches.length === 2) {
            pinchActive = true;
            layoutEdit.cancelQuickDrag(true);
            var dx = e.touches[0].clientX - e.touches[1].clientX;
            var dy = e.touches[0].clientY - e.touches[1].clientY;
            lastPinchDist = Math.hypot(dx, dy);
          }
        }, { passive: true });

        canvasEl.addEventListener('touchmove', function (e) {
          if (e.touches && e.touches.length === 2 && CS.Renderer) {
            e.preventDefault();
            pinchActive = true;
            var dx = e.touches[0].clientX - e.touches[1].clientX;
            var dy = e.touches[0].clientY - e.touches[1].clientY;
            var dist = Math.hypot(dx, dy);
            if (lastPinchDist > 10 && Math.abs(dist - lastPinchDist) > 2) {
              CS.Renderer.adjustZoom((dist - lastPinchDist) * 0.004);
              lastPinchDist = dist;
            }
          }
        }, { passive: false });

        canvasEl.addEventListener('touchend', function (e) {
          if (!e.touches || e.touches.length < 2) {
            setTimeout(function () { pinchActive = false; }, 120);
          }
          if (!e.touches || e.touches.length === 0) {
            var qEnd = layoutEdit.quickDrag;
            if (qEnd.holding && !qEnd.dragging) {
              var wasFromLeEnd = qEnd.fromLayoutEdit;
              var sxEnd = qEnd.startX, syEnd = qEnd.startY;
              layoutEdit.cancelQuickDrag(false);
              if (!wasFromLeEnd && !pinchActive) {
                try { handleCanvasTap(sxEnd, syEnd); } catch (errE) {}
              }
            }
          }
        }, { passive: true });

        canvasEl.addEventListener('touchcancel', function () {
          pinchActive = false;
          dragLayout.down = false;
          dragLayout.moved = false;
          layoutEdit.cancelQuickDrag(true);
        }, { passive: true });

        canvasEl.addEventListener('contextmenu', function (e) {
          e.preventDefault();
        });

        canvasEl.addEventListener('wheel', function (e) {
          if (CS.UI && CS.UI.isTabletOpen()) return;
          e.preventDefault();
          if (CS.Renderer) CS.Renderer.adjustZoom(e.deltaY < 0 ? 0.12 : -0.12);
        }, { passive: false });

        var dragLayout = { down: false, moved: false, startX: 0, startY: 0, camStartX: 0, camStartY: 0 };

        function startStationLongPress(e, hitSt, fromLayoutEdit) {
          var q = layoutEdit.quickDrag;
          layoutEdit.cancelQuickDrag(true);
          var wp = CS.Renderer.screenToWorld(e.clientX, e.clientY);
          q.holding = true;
          q.dragging = false;
          q.fromLayoutEdit = !!fromLayoutEdit;
          q.pointerId = e.pointerId;
          q.stationId = hitSt.id;
          q.startX = e.clientX;
          q.startY = e.clientY;
          q.worldX = wp.x;
          q.worldY = wp.y;
          q.startedAt = performance.now();
          q.durationMs = fromLayoutEdit ? 280 : 440;
          q.origTx = hitSt.tx;
          q.origTy = hitSt.ty;
          q.hoverTx = Math.floor(wp.x / T);
          q.hoverTy = Math.floor(wp.y / T);

          q.timer = setTimeout(function () {
            q.timer = null;
            if (!q.holding || pinchActive) return;
            var sNow = CS.State && CS.State.data;
            if (!sNow || sNow.dayOver) { layoutEdit.cancelQuickDrag(false); return; }
            var stNow = CS.Map.getStation(q.stationId);
            if (!stNow || !CS.Map.isStationMovable(stNow)) { layoutEdit.cancelQuickDrag(false); return; }

            q.holding = false;
            q.dragging = true;
            if (q.fromLayoutEdit) {
              dragLayout.down = false;
              dragLayout.moved = false;
              layoutEdit.selectedStationId = stNow.id;
              layoutEdit.mode = 'SELECT';
              CS.UI && CS.UI.renderLayoutEditBar && CS.UI.renderLayoutEditBar();
            } else {
              q.wasPaused = !!sNow.paused;
              sNow.paused = true;
            }
            CS.Audio.unlock();
            if (CS.Audio.pelicanLatch) CS.Audio.pelicanLatch(); else CS.Audio.click();
            try { if (navigator.vibrate) navigator.vibrate(25); } catch (vibErr) {}
            CS.UI && CS.UI.toast('✋ Перетащите «' + stNow.name + '» на новое место и отпустите!', 'info');
          }, q.durationMs);
        }

        canvasEl.addEventListener('pointerdown', function (e) {
          if (pinchActive) return;
          if (typeof e.button === 'number' && e.button !== 0) return;
          var sNow = CS.State && CS.State.data;
          if (layoutEdit.active) {
            dragLayout.down = true;
            dragLayout.moved = false;
            dragLayout.startX = e.clientX;
            dragLayout.startY = e.clientY;
            dragLayout.camStartX = layoutEdit.camX;
            dragLayout.camStartY = layoutEdit.camY;
            if (layoutEdit.mode !== 'NEW_RACK' && CS.Renderer && CS.Map) {
              var wpLe = CS.Renderer.screenToWorld(e.clientX, e.clientY);
              var hitLe = CS.Map.getStationAtWorldPos(wpLe.x, wpLe.y);
              if (hitLe && CS.Map.isStationMovable(hitLe)) {
                startStationLongPress(e, hitLe, true);
              }
            }
            return;
          }

          // Обычный режим игры: при длительном зажатии стеллажа или мебели — подхватываем для перетаскивания!
          var canLongPress = sNow && !sNow.dayOver && !sNow.paused &&
            !(CS.UI && CS.UI.isTabletOpen && CS.UI.isTabletOpen()) &&
            !(CS.Mode1AC && CS.Mode1AC.isActive && CS.Mode1AC.isActive()) &&
            CS.Renderer && CS.Map;
          if (canLongPress) {
            var wpDown = CS.Renderer.screenToWorld(e.clientX, e.clientY);
            var hitDown = CS.Map.getStationAtWorldPos(wpDown.x, wpDown.y);
            if (hitDown && CS.Map.isStationMovable(hitDown)) {
              startStationLongPress(e, hitDown, false);
              return;
            }
          }

          try {
            handleCanvasTap(e.clientX, e.clientY);
          } catch (err) {
            console.error('[MOVIE SOLUTIONS tap]', err && err.stack ? err.stack : err);
          }
        });

        canvasEl.addEventListener('pointermove', function (e) {
          var q = layoutEdit.quickDrag;
          if (q.holding && (q.pointerId === null || q.pointerId === e.pointerId)) {
            if (Math.hypot(e.clientX - q.startX, e.clientY - q.startY) > 22) {
              var wasFromLeMv = q.fromLayoutEdit;
              var tapXMv = q.startX, tapYMv = q.startY;
              layoutEdit.cancelQuickDrag(false);
              if (!wasFromLeMv && !pinchActive) {
                try { handleCanvasTap(tapXMv, tapYMv); } catch (errM) {}
              }
            } else {
              var wpH = CS.Renderer.screenToWorld(e.clientX, e.clientY);
              q.worldX = wpH.x;
              q.worldY = wpH.y;
              q.hoverTx = Math.floor(wpH.x / T);
              q.hoverTy = Math.floor(wpH.y / T);
            }
          }
          if (q.dragging && (q.pointerId === null || q.pointerId === e.pointerId)) {
            var wpD = CS.Renderer.screenToWorld(e.clientX, e.clientY);
            q.worldX = wpD.x;
            q.worldY = wpD.y;
            q.hoverTx = Math.floor(wpD.x / T);
            q.hoverTy = Math.floor(wpD.y / T);
            layoutEdit.hoverTx = q.hoverTx;
            layoutEdit.hoverTy = q.hoverTy;
            return;
          }

          if (!layoutEdit.active) return;
          var wp = CS.Renderer.screenToWorld(e.clientX, e.clientY);
          layoutEdit.hoverTx = Math.floor(wp.x / T);
          layoutEdit.hoverTy = Math.floor(wp.y / T);
          if (dragLayout.down && !pinchActive) {
            var ddx = e.clientX - dragLayout.startX;
            var ddy = e.clientY - dragLayout.startY;
            if (Math.hypot(ddx, ddy) > 8) {
              dragLayout.moved = true;
              var sc = (CS.Renderer && CS.Renderer.getScale) ? CS.Renderer.getScale() : 2.5;
              layoutEdit.camX = Math.max(8 * T, Math.min((CS.Map.W - 8) * T, dragLayout.camStartX - ddx / sc));
              layoutEdit.camY = Math.max(6 * T, Math.min((CS.Map.H - 6) * T, dragLayout.camStartY - ddy / sc));
            }
          }
        });

        window.addEventListener('pointerup', function (e) {
          var q = layoutEdit.quickDrag;
          if (q.holding || q.dragging) {
            if (q.dragging) {
              var stDrag = CS.Map.getStation(q.stationId);
              var fromLe = q.fromLayoutEdit;
              var savedPause = q.wasPaused;
              var origTx = q.origTx, origTy = q.origTy;
              var htx = q.hoverTx, hty = q.hoverTy;
              layoutEdit.cancelQuickDrag(false);
              dragLayout.down = false;
              dragLayout.moved = false;

              if (stDrag) {
                var moveTx = htx - Math.floor(stDrag.tw / 2);
                var moveTy = hty - Math.floor((stDrag.th || 1) / 2);
                if (moveTx === origTx && moveTy === origTy) {
                  // Просто подержали на месте — открываем панель планировки с уже выбранным объектом!
                  if (!fromLe) {
                    layoutEdit.open(stDrag.id, savedPause);
                  }
                } else {
                  var resMove = CS.State.moveRack(stDrag.id, moveTx, moveTy);
                  CS.UI && CS.UI.toast(resMove.msg, resMove.ok ? 'success' : 'warn');
                  if (!fromLe && CS.State && CS.State.data) {
                    CS.State.data.paused = savedPause;
                  }
                  CS.UI && CS.UI.renderLayoutEditBar && CS.UI.renderLayoutEditBar();
                  CS.UI && CS.UI.renderHud && CS.UI.renderHud();
                }
              } else if (!fromLe && CS.State && CS.State.data) {
                CS.State.data.paused = savedPause;
              }
              return;
            }
            if (q.holding) {
              var wasFromLe = q.fromLayoutEdit;
              var tapX = q.startX, tapY = q.startY;
              layoutEdit.cancelQuickDrag(false);
              if (!wasFromLe && !pinchActive) {
                try {
                  handleCanvasTap(tapX, tapY);
                } catch (err) {
                  console.error('[MOVIE SOLUTIONS tap]', err && err.stack ? err.stack : err);
                }
                return;
              }
            }
          }

          if (!dragLayout.down) return;
          var wasMoved = dragLayout.moved;
          dragLayout.down = false;
          dragLayout.moved = false;
          if (layoutEdit.active && !wasMoved && !pinchActive && e.target === canvasEl) {
            layoutEdit.handleTap(e.clientX, e.clientY);
          }
        });

        window.addEventListener('pointercancel', function () {
          dragLayout.down = false;
          dragLayout.moved = false;
          layoutEdit.cancelQuickDrag(true);
        });
      }

      window.addEventListener('keydown', function (e) {
        CS.Audio.unlock();
        var code = e.code;

        // Если открыто Главное меню или Меню паузы — передаём управление меню и блокируем игровые хоткеи!
        if (CS.Menu && CS.Menu.isMenuOpen && CS.Menu.isMenuOpen()) {
          if (CS.Menu.handleKeyDown) CS.Menu.handleKeyDown(e);
          return;
        }

        if (code === 'Tab') { e.preventDefault(); CS.UI && CS.UI.toggleTablet(); return; }
        if (code === 'Escape') {
          e.preventDefault();
          var closedAny = false;
          var dlg = document.getElementById('game-dialog-modal');
          if (dlg && !dlg.classList.contains('hidden')) { dlg.classList.add('hidden'); return; }
          if (layoutEdit.active) { layoutEdit.close(); return; }
          if (CS.Menu && CS.Menu.closeSubModals && CS.Menu.closeSubModals()) { return; }
          if (CS.UI && CS.UI.isTabletOpen && CS.UI.isTabletOpen()) { CS.UI.closeTablet(); closedAny = true; }
          var mm = document.getElementById('minimap-modal');
          if (mm && !mm.classList.contains('hidden')) { CS.UI && CS.UI.closeMinimap && CS.UI.closeMinimap(); closedAny = true; }
          var rp = document.getElementById('rack-picker-modal');
          if (rp && !rp.classList.contains('hidden')) { CS.UI && CS.UI.closeRackPicker && CS.UI.closeRackPicker(); closedAny = true; }
          var cc = document.getElementById('client-checklist-modal');
          if (cc && !cc.classList.contains('hidden')) { CS.UI && CS.UI.closeClientChecklist && CS.UI.closeClientChecklist(); closedAny = true; }
          var nm = document.getElementById('notif-modal');
          if (nm && !nm.classList.contains('hidden')) { CS.UI && CS.UI.closeNotifHistory && CS.UI.closeNotifHistory(); closedAny = true; }
          var rm = document.getElementById('radio-modal');
          if (rm && !rm.classList.contains('hidden')) { CS.UI && CS.UI.closeRadioChat && CS.UI.closeRadioChat(); closedAny = true; }
          if (!closedAny && CS.Menu && CS.Menu.openPause) {
            CS.Audio && CS.Audio.click && CS.Audio.click();
            CS.Menu.openPause();
          }
          return;
        }
        if (code === 'KeyM' && !(CS.UI && CS.UI.isTabletOpen())) {
          e.preventDefault();
          CS.UI && CS.UI.toggleMinimap && CS.UI.toggleMinimap();
          return;
        }
        if (layoutEdit.active) { keys[code] = true; return; }
        if (CS.UI && CS.UI.isTabletOpen()) return;

        if (code.indexOf('Digit') === 0) {
          var num = parseInt(code.replace('Digit', ''), 10);
          var idx = (num === 0) ? 9 : (num - 1);
          if (idx >= 0 && idx < CS.CREW_ROSTER.length) {
            CS.State.switchActiveCrew(CS.CREW_ROSTER[idx].id);
            return;
          }
        }

        if (!keys[code]) {
          if (code === 'KeyE' || code === 'Space') {
            e.preventDefault();
            player.actionJustPressed = true;
            player.actionHeld = true;
          }
          if (code === 'KeyF') { e.preventDefault(); handleCartUnload(); }
          if (code === 'KeyQ') { e.preventDefault(); CS.NPC && CS.NPC.triggerVityaHurry(true); }
          if (code === 'KeyR') { e.preventDefault(); CS.State.toggleActiveCrewAuto(); }
          if (code === 'KeyP') {
            e.preventDefault();
            if (CS.Mode1AC) {
              if (CS.Mode1AC.isActive()) CS.Mode1AC.exit();
              else CS.Mode1AC.enter();
            }
          }
          if (code === 'KeyT') {
            e.preventDefault();
            if (player.nearestCrew && CS.UI && CS.UI.openSocialMenu) CS.UI.openSocialMenu(player.nearestCrew.id);
            else CS.UI && CS.UI.toast('Подойдите к коллеге или тапните по нему, чтобы поговорить / позвать на курилку!', 'info');
          }
        }
        keys[code] = true;
      });

      window.addEventListener('keyup', function (e) {
        keys[e.code] = false;
        if (e.code === 'KeyE' || e.code === 'Space') player.actionHeld = false;
      });
    },

    setTouchMove: function (dx, dy) {
      if (dx !== 0 || dy !== 0) {
        clearTapNav();
        player.autoHoldActive = false;
        if (layoutEdit.quickDrag && (layoutEdit.quickDrag.holding || layoutEdit.quickDrag.dragging)) {
          layoutEdit.cancelQuickDrag(true);
        }
      }
      touchInput.dx = dx;
      touchInput.dy = dy;
    },

    triggerTouchActionDown: function () {
      CS.Audio.unlock();
      player.actionJustPressed = true;
      player.actionHeld = true;
      touchInput.actionHeld = true;
    },

    triggerTouchActionUp: function () {
      player.actionHeld = false;
      touchInput.actionHeld = false;
    },

    triggerCartUnload: function () { CS.Audio.unlock(); handleCartUnload(); },
    walkToTile: function (tx, ty) {
      var s = CS.State && CS.State.data;
      if (!s || s.dayOver) return;
      if (s.activeCrewAuto) CS.State.toggleActiveCrewAuto(false);
      clearTapNav();
      player.tapTarget = { x: tx * T + 8, y: ty * T + 8 };
      player.tapPath = CS.Map.findPath(player.x / T, player.y / T, tx, ty);
    },
    walkToStation: function (stationId) {
      var s = CS.State && CS.State.data;
      if (!s || s.dayOver) return false;
      var st = CS.Map && CS.Map.getStation ? CS.Map.getStation(stationId) : null;
      if (!st || !CS.Map.isStationVisible(st, s.upgrades)) return false;
      if (s.activeCrewAuto) CS.State.toggleActiveCrewAuto(false);
      clearTapNav();
      player.tapInteractStationId = st.id;
      player.tapTarget = { x: st.interactTx * T + 8, y: st.interactTy * T + 8 };
      player.tapPath = CS.Map.findPath(player.x / T, player.y / T, st.interactTx, st.interactTy);
      if (player.tapPath.length === 0) {
        player.nearestStation = st;
        triggerTapArrivalInteraction(st);
        clearTapNav();
      }
      return true;
    },
    spawnParticles: spawnParticles,
    spawnFloatingText: spawnFloatingText,

    update: function (dt) {
      var s = CS.State.data;
      if (!s) return;

      for (var i = player.particles.length - 1; i >= 0; i--) {
        var pt = player.particles[i];
        pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 45 * dt; pt.life -= dt;
        if (pt.life <= 0) player.particles.splice(i, 1);
      }
      for (var f = player.floatingTexts.length - 1; f >= 0; f--) {
        var ft = player.floatingTexts[f];
        ft.y -= 16 * dt; ft.life -= dt;
        if (ft.life <= 0) player.floatingTexts.splice(f, 1);
      }

      // Свободное перемещение камеры клавишами WASD/стрелками в режиме планировки!
      if (layoutEdit.active) {
        var camSpd = 260 * dt;
        if (keys['KeyW'] || keys['ArrowUp']) layoutEdit.camY -= camSpd;
        if (keys['KeyS'] || keys['ArrowDown']) layoutEdit.camY += camSpd;
        if (keys['KeyA'] || keys['ArrowLeft']) layoutEdit.camX -= camSpd;
        if (keys['KeyD'] || keys['ArrowRight']) layoutEdit.camX += camSpd;
        layoutEdit.camX = Math.max(8 * T, Math.min((CS.Map.W - 8) * T, layoutEdit.camX));
        layoutEdit.camY = Math.max(6 * T, Math.min((CS.Map.H - 6) * T, layoutEdit.camY));
        return;
      }

      if (s.paused || s.dayOver) return;

      // Если активен доп. режим «🎬 1AC в Павильоне» — передаём движение и действие модулю 1AC (а склад живёт сам!)
      if (CS.Mode1AC && CS.Mode1AC.isActive && CS.Mode1AC.isActive()) {
        var mdx = touchInput.dx, mdy = touchInput.dy;
        if (keys['KeyW'] || keys['ArrowUp']) mdy -= 1;
        if (keys['KeyS'] || keys['ArrowDown']) mdy += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) mdx -= 1;
        if (keys['KeyD'] || keys['ArrowRight']) mdx += 1;
        if (player.actionJustPressed) {
          player.actionJustPressed = false;
          CS.Mode1AC.triggerAction();
        }
        CS.Mode1AC.update(dt, mdx, mdy);
        return;
      }

      var activeActor = CS.State.getActiveActor();

      // Ночью играть за Лёшу не нужно — он сам уходит в раздевалку смотреть фильмы под пиво
      if (s.isNightShift && s.nightAutoWatch) {
        var leshaAuto = CS.State.getCrewById('lesha');
        if (leshaAuto) { player.x = leshaAuto.x; player.y = leshaAuto.y; }
        player.contextPrompt = '🌙 Ночь — Лёша в раздевалке смотрит кино под пиво 🍺 (жми ⏭ До утра или смотри)';
        return;
      }

      // Если на текущем выбранном персонаже включён режим АВТО — синхронизируем камеру и хотбар за ним,
      // а при нажатии клавиш движения автоматически возвращаем ручное управление!
      if (s.activeCrewAuto && activeActor) {
        var manualKey = keys['KeyW'] || keys['ArrowUp'] || keys['KeyS'] || keys['ArrowDown'] ||
          keys['KeyA'] || keys['ArrowLeft'] || keys['KeyD'] || keys['ArrowRight'] ||
          touchInput.dx !== 0 || touchInput.dy !== 0;
        if (manualKey) {
          CS.State.toggleActiveCrewAuto(false);
        } else {
          player.x = activeActor.x;
          player.y = activeActor.y;
          player.facing = activeActor.facing;
          player.walkFrame = activeActor.walkFrame;
          player.carryingId = activeActor.carryingId;
          player.contextPrompt = '🤖 АВТО (' + activeActor.name + '): ' + (activeActor.statusText || 'Работает') + ' — нажмите [R] или двигайтесь для ручного';
          return;
        }
      }

      var baseSpd = (activeActor && activeActor.speed) ? activeActor.speed : 76;
      if (activeActor && CS.State.getCrewSpeedMult) baseSpd *= CS.State.getCrewSpeedMult(activeActor.id);
      if (activeActor && activeActor.smokeBuffTimer > 0) baseSpd *= 1.28; // Бодрость после перекура/кофе!
      if (activeActor && (activeActor.toiletBuffTimer || 0) > 0) {
        activeActor.toiletBuffTimer = Math.max(0, activeActor.toiletBuffTimer - dt);
        baseSpd *= 1.25; // Лёгкость после туалета!
      }
      if (activeActor && activeActor.ridingGadgetScooter) baseSpd *= 1.50; // Турбо-самокат Миши (+50% скорости!)
      if (activeActor && (activeActor.powerGripTimer || 0) > 0) baseSpd *= 1.25; // Экзо-перчатки Макса (+25% скорости!)
      if (activeActor && (activeActor.herniaLimpTimer || 0) > 0) baseSpd *= 0.62; // Приступ 2 грыж у Красножона: хромает!
      var aid = s.activeCrewId;

      // Модификаторы скорости по уникальным перкам героев + Power-Grip + Электро-Magliner!
      var carryEq = player.carryingId ? CS.State.getEquipmentById(player.carryingId) : null;
      var heavyMult = 1.0;
      if (carryEq) {
        var catDef = CS.CATEGORIES[carryEq.category];
        var hasPowerGrip = activeActor && (activeActor.powerGripTimer || 0) > 0;
        if (catDef && catDef.heavy && aid !== 'max' && !hasPowerGrip) heavyMult = 0.76; // Тяжёлые Долли и Свет HMI: Макс или Power-Grip носят легко!
        if (aid === 'dima') heavyMult *= 1.18; // Дима быстрее бегает с кейсами!
      }
      var attachedCartObj = player.attachedCartId ? s.carts.find(function (c) { return c.id === player.attachedCartId; }) : null;
      var cartMult = attachedCartObj
        ? (attachedCartObj.isElectric ? 1.35 : (aid === 'anton' ? 1.02 : CART_MULT))
        : 1.0;

      var dx = touchInput.dx, dy = touchInput.dy;
      if (keys['KeyW'] || keys['ArrowUp']) dy -= 1;
      if (keys['KeyS'] || keys['ArrowDown']) dy += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) dx -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) dx += 1;

      var len = Math.hypot(dx, dy);
      if (len > 0) {
        clearTapNav();
        player.autoHoldActive = false;
        dx /= len; dy /= len;

        var isSprint = !!(keys['ShiftLeft'] || keys['ShiftRight']);
        var speed = baseSpd * (isSprint ? SPRINT_MULT : 1.0) * cartMult * heavyMult;
        var nx = player.x + dx * speed * dt;
        var ny = player.y + dy * speed * dt;
        // Мягкое угловое скольжение вдоль стен и дверных проёмов (персонаж не цепляется за углы!)
        if (!CS.Map.isBlockedAt(nx, player.y, 4.2, 3.2)) {
          player.x = nx;
        } else if (dx !== 0 && dy === 0) {
          if (!CS.Map.isBlockedAt(nx, player.y - 5, 4.2, 3.2)) player.y -= speed * 0.45 * dt;
          else if (!CS.Map.isBlockedAt(nx, player.y + 5, 4.2, 3.2)) player.y += speed * 0.45 * dt;
        }
        if (!CS.Map.isBlockedAt(player.x, ny, 4.2, 3.2)) {
          player.y = ny;
        } else if (dy !== 0 && dx === 0) {
          if (!CS.Map.isBlockedAt(player.x - 5, ny, 4.2, 3.2)) player.x -= speed * 0.45 * dt;
          else if (!CS.Map.isBlockedAt(player.x + 5, ny, 4.2, 3.2)) player.x += speed * 0.45 * dt;
        }

        if (Math.abs(dx) > Math.abs(dy)) player.facing = dx > 0 ? 'right' : 'left';
        else player.facing = dy > 0 ? 'down' : 'up';

        player.walkFrame += dt * (isSprint ? 10 : 7);
        player.stepTimer -= dt;
        if (player.stepTimer <= 0) {
          player.stepTimer = isSprint ? 0.24 : 0.36;
          var fTile = (CS.Map && CS.Map.getFloor) ? CS.Map.getFloor(Math.floor(player.x / T), Math.floor(player.y / T)) : 0;
          var surf = (fTile === CS.FLOOR.WOOD) ? 'wood' : ((fTile === CS.FLOOR.ASPHALT || fTile === CS.FLOOR.PAVING) ? 'asphalt' : ((fTile === CS.FLOOR.CARPET || fTile === CS.FLOOR.SALES_RUG) ? 'carpet' : 'concrete'));
          if (activeActor && activeActor.hasScooter && CS.Audio.scooterZip) CS.Audio.scooterZip();
          else CS.Audio.step(surf);
          if (player.attachedCartId && CS.Audio.cartRoll) CS.Audio.cartRoll();
          if (CS.FX && CS.FX.spawnStepDust) CS.FX.spawnStepDust(player.x, player.y);
        }
      } else if (player.tapPath && player.tapPath.length > 0) {
        var next = player.tapPath[0];
        var tx = next.tx * T + 8, ty = next.ty * T + 8;
        var tdx = tx - player.x, tdy = ty - player.y;
        var tdist = Math.hypot(tdx, tdy);
        var tSpeed = baseSpd * 1.05 * cartMult * heavyMult;

        if (tdist < 2.5) {
          player.x = tx; player.y = ty;
          player.tapPath.shift();
          if (player.tapPath.length === 0) {
            var stId = player.tapInteractStationId;
            var cartId = player.tapInteractCartId;
            var hitKr = player.tapInteractKrasnozhon;
            var hitKuz = player.tapInteractKuzmenko;
            var hitDog = player.tapInteractDog;
            var hitCrewId = player.tapInteractCrewId;
            var hitOrderId = player.tapInteractOrderId;
            var hitSpec = player.tapInteractSpecialNpc;
            var goSmoke = player.tapWalkToSmoke;
            clearTapNav();
            if (hitKr) {
              CS.NPC.scareKrasnozhon(activeActor);
            } else if (hitKuz) {
              CS.UI && CS.UI.openKuzmenkoMenu && CS.UI.openKuzmenkoMenu();
            } else if (hitDog) {
              CS.NPC && CS.NPC.petDog(activeActor);
            } else if (hitSpec) {
              CS.NPC && CS.NPC.talkWithSpecialNpc(activeActor, hitSpec.npc, hitSpec.isCeleb);
            } else if (hitOrderId) {
              if (CS.UI && CS.UI.openClientChecklist) {
                CS.NPC && CS.NPC.say(activeActor, 'Привіт! Дивлюсь, що тобі треба зібрати!', 2.6);
                CS.UI.openClientChecklist(hitOrderId);
              }
            } else if (hitCrewId) {
              if (CS.UI && CS.UI.openSocialMenu) CS.UI.openSocialMenu(hitCrewId);
              else CS.NPC && CS.NPC.talkWithCrew(activeActor, CS.State.getCrewById(hitCrewId), false);
            } else if (goSmoke) {
              if (activeActor) {
                activeActor.isSmoking = true;
                activeActor.socialTimer = 9.5;
                activeActor.facing = 'left';
                if (CS.Audio && CS.Audio.smokeLighter) CS.Audio.smokeLighter();
                CS.NPC && CS.NPC.say(activeActor, 'Фух, класно на курилці! 🚬', 3.0);
                if (CS.FX) CS.FX.trigger('SMOKE_BREAK', player.x, player.y - 6, { stationId: 'smoke_zone', label: '🚬 ПЕРЕКУР' });
              }
            } else if (cartId) {
              player.nearestCart = s.carts.find(function (c) { return c.id === cartId; });
              handleActionPress();
            } else if (stId) {
              var destSt = CS.Map.getStation(stId);
              if (destSt) triggerTapArrivalInteraction(destSt);
            }
          }
        } else {
          player.x += (tdx / tdist) * Math.min(tSpeed * dt, tdist);
          player.y += (tdy / tdist) * Math.min(tSpeed * dt, tdist);
          player.walkFrame += dt * 7.5;
          if (Math.abs(tdx) > Math.abs(tdy)) player.facing = tdx > 0 ? 'right' : 'left';
          else player.facing = tdy > 0 ? 'down' : 'up';
          player.stepTimer -= dt;
          if (player.stepTimer <= 0) {
            player.stepTimer = 0.32;
            var tapTile = (CS.Map && CS.Map.getFloor) ? CS.Map.getFloor(Math.floor(player.x / T), Math.floor(player.y / T)) : 0;
            var tapSurf = (tapTile === CS.FLOOR.WOOD) ? 'wood' : ((tapTile === CS.FLOOR.ASPHALT || tapTile === CS.FLOOR.PAVING) ? 'asphalt' : ((tapTile === CS.FLOOR.CARPET || tapTile === CS.FLOOR.SALES_RUG) ? 'carpet' : 'concrete'));
            if (activeActor && activeActor.hasScooter && CS.Audio.scooterZip) CS.Audio.scooterZip();
            else CS.Audio.step(tapSurf);
            if (player.attachedCartId && CS.Audio.cartRoll) CS.Audio.cartRoll();
            if (CS.FX && CS.FX.spawnStepDust) CS.FX.spawnStepDust(player.x, player.y);
          }
        }
      } else {
        player.walkFrame = 0;
      }

      if (player.attachedCartId) {
        var cart = s.carts.find(function (c) { return c.id === player.attachedCartId; });
        if (cart) {
          var offX = 0, offY = 0;
          if (player.facing === 'up') offY = -16;
          else if (player.facing === 'down') offY = 16;
          else if (player.facing === 'left') offX = -17;
          else if (player.facing === 'right') offX = 17;
          var cx = player.x + offX, cy = player.y + offY;
          if (!CS.Map.isBlockedAt(cx, cy, 6, 4)) {
            cart.x += (cx - cart.x) * 0.25;
            cart.y += (cy - cart.y) * 0.25;
          }
        }
      }

      evaluateContext();
      if (player.actionJustPressed) {
        player.actionJustPressed = false;
        handleActionPress();
      }
      updateHoldAction(dt);
      syncToActiveActor();
    },
  });
})(window.CinemaSim);
