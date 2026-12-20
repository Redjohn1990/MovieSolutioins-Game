// ============================================================
// UI / HUD v4 — MOVIE SOLUTIONS RENTAL OS:
// РАЦИЯ/ЧАТ СКЛАДА, FILM CREW, ГЕНЕРАТОР, ВОЗДУШНАЯ ТРЕВОГА,
// 2-ЭТАПНЫЕ ТЕСТ-КОМНАТЫ, МНОГОДНЕВНОЕ КИНО, ПЕРЕПАКОВКА БАТАРЕЙ
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var tabletOpen = false;
  var activeTab = 'orders';
  var hudSyncTimer = 0;
  var ceoRefreshTimer = 0;
  var socialMenuCrewId = null;
  var lastSwitcherActiveId = null;
  var lastRadioHash = '';
  var lastAlertPhase = '';
  var lastReturnOfferId = '';
  var lastCompactOrdersHash = '';
  var last1ACHash = '';
  var toastHideTimer = null;
  var notifFilter = 'all';
  var ordersFilter = 'all';
  var ordersSort = 'urgency';
  var ordersSearch = '';
  var warehouseFilter = 'all';
  var warehouseSort = 'issues';
  var warehouseSearch = '';
  var shopSection = 'equipment';
  var shopCat = 'all';
  var shopSort = 'price_asc';
  var shopSearch = '';
  var shopAffordableOnly = false;
  var shopNeededOnly = false;
  var staffSubTab = 'core';
  var staffSort = 'default';
  var lastBackPressTs = 0;
  var unreadNotifs = 0;
  var fallbackNotifHistory = [];

  function getNotifList() {
    var s = CS.State && CS.State.data;
    if (s) {
      if (!Array.isArray(s.notifHistory)) s.notifHistory = fallbackNotifHistory.slice();
      return s.notifHistory;
    }
    return fallbackNotifHistory;
  }

  function updateToastCounter() {
    var cntEl = $('toast-count');
    if (!cntEl) return;
    var list = getNotifList();
    if (unreadNotifs > 0) {
      cntEl.textContent = '+' + unreadNotifs;
      cntEl.classList.add('has-unread');
    } else {
      cntEl.textContent = String(list.length);
      cntEl.classList.remove('has-unread');
    }
  }

  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function $(id) { return document.getElementById(id); }
  function toEur(uah) { var rate = (CS.CEO && CS.CEO.UAH_PER_EUR) ? CS.CEO.UAH_PER_EUR : 45; return Math.round((uah || 0) / rate); }
  function isEurMode() { return !!(CS.State && CS.State.data && CS.State.data.currencyMode === 'EUR'); }
  function fmtMoney(n) {
    if (isEurMode()) return toEur(n).toLocaleString('ru-RU') + ' €';
    return Math.round(n || 0).toLocaleString('ru-RU') + ' ₴';
  }
  function fmtMoneyDual(n) { return fmtMoney(n); }

  function equipThumbHtml(catalogId, w, h) {
    var url = (CS.Sprites && CS.Sprites.getEquipmentDataUrl) ? CS.Sprites.getEquipmentDataUrl(catalogId) : '';
    if (url) {
      var ww = w || 26, hh = h || 22;
      return '<img class="equip-thumb" src="' + url + '" width="' + ww + '" height="' + hh + '" alt="">';
    }
    var def = CS.CATALOG_MAP[catalogId];
    var cat = def && CS.CATEGORIES[def.category];
    return cat ? cat.icon : '📦';
  }

  function starsHtml(rep) {
    var full = Math.floor(rep), str = '';
    for (var i = 0; i < 5; i++) str += i < full ? '★' : '☆';
    return str + ' ' + rep.toFixed(1);
  }

  function toast(msg, type) {
    var t = type || 'info';
    var cleanMsg = String(msg == null ? '' : msg).replace(/\s+/g, ' ').trim();
    if (!cleanMsg) return;

    var s = CS.State && CS.State.data;
    var timeStr = (s && CS.Orders && CS.Orders.formatTime)
      ? ('День ' + (s.day || 1) + ' • ' + CS.Orders.formatTime(s.timeMin || 540))
      : '';

    var list = getNotifList();
    list.unshift({ msg: cleanMsg, type: t, time: timeStr });
    if (list.length > 80) list.pop();

    var modal = $('notif-modal');
    var modalOpen = modal && !modal.classList.contains('hidden');
    if (modalOpen) {
      unreadNotifs = 0;
      renderNotifHistoryModal();
    } else {
      unreadNotifs = Math.min(99, unreadNotifs + 1);
    }

    var box = $('toast-container');
    var bar = $('toast-bar');
    var txt = $('toast-text');
    var ico = $('toast-icon');
    if (!box || !bar || !txt) return;

    box.classList.remove('is-idle');
    bar.classList.remove('success', 'warn', 'danger', 'info', 'pop');
    bar.classList.add(t);
    // Перезапуск короткой анимации появления новой строки
    void bar.offsetWidth;
    bar.classList.add('pop');

    if (ico) ico.textContent = t === 'danger' ? '🚨' : (t === 'warn' ? '⚠️' : (t === 'success' ? '✅' : '🔔'));
    txt.textContent = cleanMsg;
    updateToastCounter();

    if (toastHideTimer) clearTimeout(toastHideTimer);
    toastHideTimer = setTimeout(function () {
      box.classList.add('is-idle');
      if (ico) ico.textContent = '🔔';
      toastHideTimer = null;
    }, 4500);
  }

  function renderNotifHistoryModal() {
    var win = $('notif-window');
    if (!win) return;
    var list = getNotifList();
    var filtered = list.filter(function (item) {
      if (notifFilter === 'all') return true;
      if (notifFilter === 'important') return item.type === 'danger' || item.type === 'warn';
      return item.type === notifFilter;
    });

    var typeLabels = {
      danger: '🚨 Срочно',
      warn: '⚠️ Внимание',
      success: '✅ Успех',
      info: 'ℹ️ Инфо',
    };

    var html = '<div class="day-summary-head">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
        '<div class="day-summary-title">🔔 История уведомлений (' + list.length + ')</div>' +
        '<button type="button" class="px-btn danger" id="btn-close-notif" style="padding:3px 8px">✕ Закрыть</button>' +
      '</div>' +
      '<div class="notif-toolbar">' +
        '<div class="notif-filters">' +
          '<button type="button" class="px-btn notif-filter-btn' + (notifFilter === 'all' ? ' active' : '') + '" data-nf="all">Все (' + list.length + ')</button>' +
          '<button type="button" class="px-btn notif-filter-btn' + (notifFilter === 'important' ? ' active' : '') + '" data-nf="important">⚠️ Важные</button>' +
          '<button type="button" class="px-btn notif-filter-btn' + (notifFilter === 'success' ? ' active' : '') + '" data-nf="success">✅ Успех</button>' +
          '<button type="button" class="px-btn notif-filter-btn' + (notifFilter === 'info' ? ' active' : '') + '" data-nf="info">ℹ️ Инфо</button>' +
        '</div>' +
        '<button type="button" class="px-btn" id="btn-clear-notif" style="padding:3px 7px;font-size:11px"' + (list.length === 0 ? ' disabled' : '') + '>🗑️ Очистить</button>' +
      '</div>' +
    '</div>';

    html += '<div class="notif-list">';
    if (filtered.length === 0) {
      html += '<div style="color:#94a3b8;font-size:12px;text-align:center;padding:18px 8px">Пока нет уведомлений в этой категории.</div>';
    } else {
      filtered.forEach(function (it) {
        html += '<div class="notif-row ' + escHtml(it.type) + '">' +
          '<div class="notif-row-meta"><span>' + (typeLabels[it.type] || '🔔 Событие') + '</span><span>' + escHtml(it.time || '') + '</span></div>' +
          '<div class="notif-row-text">' + escHtml(it.msg) + '</div>' +
        '</div>';
      });
    }
    html += '</div>';

    win.innerHTML = html;

    var closeBtn = $('btn-close-notif');
    if (closeBtn) closeBtn.addEventListener('click', function () { CS.UI.closeNotifHistory(); });
    var clearBtn = $('btn-clear-notif');
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        CS.Audio.click();
        list.length = 0;
        unreadNotifs = 0;
        updateToastCounter();
        renderNotifHistoryModal();
      });
    }
    win.querySelectorAll('[data-nf]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        CS.Audio.click();
        notifFilter = btn.getAttribute('data-nf') || 'all';
        renderNotifHistoryModal();
      });
    });
  }

  function buildCrewSwitcher() {
    var s = CS.State.data;
    var box = $('crew-switcher');
    if (!box || !s) return;

    var html = '';
    var is1acOn = !!(CS.Mode1AC && CS.Mode1AC.isActive && CS.Mode1AC.isActive());
    var inPavilion = !!(CS.Mode1AC && CS.Mode1AC.isInPavilion && CS.Mode1AC.isInPavilion());
    var hasPavDept = !CS.State.hasDepartment || CS.State.hasDepartment('dept_pavilion');
    s.crew.forEach(function (c, idx) {
      var isAct = !is1acOn && (c.id === s.activeCrewId);
      var keyLbl = (idx === 9) ? '0' : String(idx + 1);
      var goneHome = s.isNightShift && c.id !== 'lesha';
      var lvl = CS.State.getCrewUpgradeLevel ? CS.State.getCrewUpgradeLevel(c.id) : 1;
      var chipStars = lvl >= 5 ? ' ✦' : (lvl >= 4 ? ' ★★★' : (lvl >= 3 ? ' ★★' : (lvl >= 2 ? ' ★' : '')));
      var starColor = lvl >= 5 ? '#22d3ee' : '#facc15';
      html += '<button class="crew-chip' + (isAct ? ' active' : '') + (goneHome ? ' off-duty' : '') + '" data-switch-crew="' + c.id + '" title="' + c.name + ' (Ур.' + lvl + ') — ' + (goneHome ? 'Ушёл домой до 08:00' : (c.roleTitle + ' | ' + (c.perkShort || ''))) + ' [' + keyLbl + ']">';
      html += '<span class="crew-chip-key">' + keyLbl + '</span>';
      html += '<span>' + (goneHome ? '🏠' : c.icon) + ' ' + c.name + (chipStars ? ('<b style="color:' + starColor + '">' + chipStars + '</b>') : '') + '</span>';
      html += '</button>';
    });
    // Режим «🎬 1AC (Клип)» допустим ТОЛЬКО внутри Большого Павильона!
    if (is1acOn || (inPavilion && hasPavDept && !s.isNightShift)) {
      html += '<button class="crew-chip chip-1ac' + (is1acOn ? ' active' : '') + '" id="btn-switch-1ac" title="Режим 1AC в Павильоне: съёмка клипа 8ч (~30 000 ₴), склад работает сам! [P]">' +
        '<span class="crew-chip-key">P</span><span>🎬 1AC (Клип)</span></button>';
    }
    box.innerHTML = html;

    box.querySelectorAll('[data-switch-crew]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        CS.Audio.unlock();
        if (CS.Mode1AC && CS.Mode1AC.isActive()) CS.Mode1AC.exit(btn.dataset.switchCrew);
        else CS.State.switchActiveCrew(btn.dataset.switchCrew);
        lastSwitcherActiveId = null;
        renderHud();
      });
    });
    var btn1ac = $('btn-switch-1ac');
    if (btn1ac) {
      btn1ac.addEventListener('click', function () {
        CS.Audio.unlock();
        if (CS.Mode1AC) {
          if (CS.Mode1AC.isActive()) CS.Mode1AC.exit();
          else CS.Mode1AC.enter();
        }
        lastSwitcherActiveId = null;
        renderHud();
      });
    }
    lastSwitcherActiveId = s.activeCrewId + '|' + (s.crew ? s.crew.length : 0) + '|' + (s.isNightShift ? 'N' : 'D') + '|' + (is1acOn ? '1AC' : (inPavilion ? 'PAV' : 'W'));
  }

  var lastSeenRadioTop = '';
  var radioUnreadCount = 0;

  function renderRadioFeed(s) {
    var pill = $('radio-pill-btn');
    var cntEl = $('radio-pill-count');
    if (!pill || !cntEl || !s) return;
    var logs = s.radioLog || [];
    var topKey = logs[0] ? (logs[0].time + '|' + logs[0].sender + '|' + logs[0].text) : '';
    var modal = $('radio-modal');
    var isOpen = modal && !modal.classList.contains('hidden');
    if (topKey && topKey !== lastSeenRadioTop) {
      if (lastSeenRadioTop !== '' && !isOpen) {
        radioUnreadCount = Math.min(99, radioUnreadCount + 1);
      }
      lastSeenRadioTop = topKey;
      if (isOpen && CS.UI && CS.UI.renderRadioModal) CS.UI.renderRadioModal();
    }
    cntEl.textContent = radioUnreadCount > 0 ? String(radioUnreadCount) : String(logs.length);
    cntEl.classList.toggle('has-unread', radioUnreadCount > 0);
    pill.classList.toggle('has-unread', radioUnreadCount > 0);
  }

  function renderAlertBanner(s) {
    var box = $('alert-choice-banner');
    if (!box) return;
    var sh = s.shahed;
    var bal = s.ballistic;

    if (s.shelterTimer > 0) {
      box.classList.remove('hidden');
      box.style.animation = 'none';
      box.innerHTML = '<strong>🛡️ Команда в укритті (' + Math.ceil(s.shelterTimer) + 'с)</strong><br>Таймери замовлень заморожені, техніка в безпеці.';
      lastAlertPhase = 'SHELTER';
      return;
    }

    if (bal && bal.active && bal.phase === 'WARNING') {
      box.classList.remove('hidden');
      box.style.animation = '';
      var secLeft = Math.max(1, Math.ceil(bal.phaseTimer));
      if (lastAlertPhase !== 'BALLISTIC_WARN') {
        box.innerHTML =
          '<div><strong>🚀 ЗАГРОЗА БАЛІСТИКИ! Удар за ' + secLeft + 'с!</strong></div>' +
          '<div style="font-size:10.5px;color:#fecaca;margin-top:2px">Потужна ударна хвиля — техніка на стелажах під загрозою!</div>';
        lastAlertPhase = 'BALLISTIC_WARN';
      } else {
        var bHdr = box.querySelector('div');
        if (bHdr) bHdr.innerHTML = '<strong>🚀 ЗАГРОЗА БАЛІСТИКИ! Удар за ' + secLeft + 'с!</strong>';
      }
      return;
    }

    if (bal && bal.active && bal.phase === 'IMPACT') {
      box.classList.remove('hidden');
      box.style.animation = '';
      if (lastAlertPhase !== 'BALLISTIC_IMPACT') {
        var smashLine = bal.smashedItemName
          ? '💥 З полки впало й розбилось: <b>' + bal.smashedItemName + '</b>!'
          : 'Потужна вібрація — стелажі цього разу витримали!';
        box.innerHTML =
          '<div><strong>💥 БАЛІСТИЧНИЙ ВИБУХ ПОБЛИЗУ!</strong></div>' +
          '<div style="font-size:10.5px;color:#fde68a;margin-top:2px">' + smashLine + '</div>';
        lastAlertPhase = 'BALLISTIC_IMPACT';
      }
      return;
    }

    if (sh && sh.active && sh.phase === 'SIREN') {
      box.classList.remove('hidden');
      box.style.animation = '';
      if (lastAlertPhase !== 'SIREN') {
        box.innerHTML =
          '<div><strong>🚨 ПОВІТРЯНА ТРИВОГА В КИЄВІ!</strong> (' + Math.ceil(sh.phaseTimer) + 'с)</div>' +
          '<div class="alert-choice-btns">' +
          '<button class="px-btn green" id="btn-alert-shelter">🛡️ В укриття (10с)</button>' +
          '<button class="px-btn accent" id="btn-alert-brave">⚡ Працюємо (+15%)</button>' +
          '</div>';
        $('btn-alert-shelter').addEventListener('click', function () {
          CS.Orders.chooseAirAlertAction('SHELTER');
          lastAlertPhase = '';
          renderHud();
        });
        $('btn-alert-brave').addEventListener('click', function () {
          CS.Orders.chooseAirAlertAction('BRAVE');
          lastAlertPhase = '';
          renderHud();
        });
        lastAlertPhase = 'SIREN';
      } else {
        var hdr = box.querySelector('div');
        if (hdr) hdr.innerHTML = '<strong>🚨 ПОВІТРЯНА ТРИВОГА В КИЄВІ!</strong> (' + Math.ceil(sh.phaseTimer) + 'с)';
      }
      return;
    }

    box.classList.add('hidden');
    lastAlertPhase = '';
  }

  function renderReturnOfferBanner(s) {
    var box = $('return-offer-banner');
    if (!box) return;
    var ra = s.returnArrival;
    if (ra && ra.phase === 'OFFERING') {
      box.classList.remove('hidden');
      if (lastReturnOfferId !== ra.id) {
        lastReturnOfferId = ra.id;
        box.innerHTML =
          '<div><strong>🚐 ' + ra.actor.name + ' вернулся с заказа!</strong> (' + ra.ret.itemIds.length + ' поз., <span id="ret-offer-sec">' + Math.ceil(ra.offerTimer) + '</span>с)</div>' +
          '<div style="font-size:10.5px;color:#bbf7d0;margin-top:2px">Помочь выгрузить (~3с, оплата в кассу + чаевые) или 1AC выгрузит сам (~5с)?</div>' +
          '<div class="alert-choice-btns">' +
          '<button type="button" class="px-btn green" id="btn-ret-player" data-ret-choice="PLAYER">💰 Выгрузить (+' + fmtMoney(ra.offerMoney) + ')</button>' +
          '<button type="button" class="px-btn" id="btn-ret-self" data-ret-choice="SELF">🔧 1AC сам</button>' +
          '</div>';
      } else {
        var secEl = $('ret-offer-sec');
        if (secEl) secEl.textContent = String(Math.max(0, Math.ceil(ra.offerTimer)));
      }
      return;
    }
    if (ra && ra.phase === 'PLAYER_UNLOADING') {
      box.classList.remove('hidden');
      box.innerHTML = '<strong>📦 Выгружаем возврат на паллету...</strong> (' + Math.ceil(ra.workTimer) + 'с)';
      lastReturnOfferId = 'PLAYER_WORK';
      return;
    }
    if (ra && ra.phase === 'SELF_UNLOADING') {
      box.classList.remove('hidden');
      box.innerHTML = '<strong>🔧 ' + ra.actor.name + ' сам выгружает возврат...</strong> (' + Math.ceil(ra.workTimer) + 'с)';
      lastReturnOfferId = 'SELF';
      return;
    }
    if (lastReturnOfferId !== '') {
      box.classList.add('hidden');
      lastReturnOfferId = '';
    }
  }

  function applyCollapsedUi(s) {
    if (!s.uiCollapsed) s.uiCollapsed = { orders: false, topRight: false, bottom: false };
    var col = s.uiCollapsed;

    var leftBody = $('hud-left-body');
    var leftBtn = $('btn-collapse-left');
    if (leftBody && leftBtn) {
      leftBody.classList.toggle('collapsed', !!col.orders);
      var actCnt = s.orders.filter(function (o) { return o.status === 'ACTIVE' || o.status === 'TESTING_WAIT'; }).length;
      var hasRet = (s.returnArrival && s.returnArrival.phase === 'OFFERING') ? ' 🚐!' : '';
      leftBtn.textContent = (col.orders ? '▸ Заказы (' + actCnt + ')' : '▾ Заказы') + hasRet;
    }

    var rightBody = $('hud-right-body');
    var rightPanel = $('hud-top-right');
    var rightBtn = $('btn-collapse-right');
    var rightMini = $('hud-right-mini-summary');
    if (rightBody && rightPanel && rightBtn) {
      rightBody.classList.toggle('collapsed', !!col.topRight);
      rightPanel.classList.toggle('is-collapsed', !!col.topRight);
      rightBtn.textContent = col.topRight ? '◂' : '▾';
      if (rightMini) {
        rightMini.textContent = col.topRight
          ? (CS.Orders.formatTime(s.timeMin) + ' | ' + fmtMoney(s.money))
          : 'MOVIE SOLUTIONS RENTAL';
      }
    }

    var botBody = $('hud-bottom-body');
    var botBtn = $('btn-collapse-bottom');
    if (botBody && botBtn) {
      botBody.classList.toggle('collapsed', !!col.bottom);
      if (document.body) document.body.classList.toggle('bottom-hud-collapsed', !!col.bottom);
      var act = CS.State.getActiveActor();
      botBtn.textContent = col.bottom
        ? ('▴ ' + (act ? (act.icon + ' ' + act.name) : 'Герои') + (s.activeCrewAuto ? ' [АВТО]' : ''))
        : '▾ Панель / Герои';
    }
  }

  function renderHud() {
    var s = CS.State.data;
    if (!s) return;

    var is1acActiveNow = !!(CS.Mode1AC && CS.Mode1AC.isActive && CS.Mode1AC.isActive());
    var inPavNow = !!(CS.Mode1AC && CS.Mode1AC.isInPavilion && CS.Mode1AC.isInPavilion());
    var swKey = s.activeCrewId + '|' + (s.crew ? s.crew.length : 0) + '|' + (s.isNightShift ? 'N' : 'D') + '|' + (is1acActiveNow ? '1AC' : (inPavNow ? 'PAV' : 'W'));
    if (lastSwitcherActiveId !== swKey) {
      buildCrewSwitcher();
      lastSwitcherActiveId = swKey;
    }

    applyCollapsedUi(s);
    renderReturnOfferBanner(s);
    if (CS.UI && CS.UI.render1ACPanel) CS.UI.render1ACPanel();

    var nightModeBtn = $('btn-night-mode');
    if (nightModeBtn) {
      var nOn = s.nightShiftEnabled !== false;
      nightModeBtn.textContent = nOn ? '🌙 Ночи: ВКЛ' : '☀️ Ночи: ВЫКЛ';
      nightModeBtn.classList.toggle('green', nOn);
    }

    var skipSumBtn = $('btn-skip-summary');
    if (skipSumBtn) {
      var skipOn = !!s.skipDaySummary;
      skipSumBtn.textContent = skipOn ? '⏭ Без итогов' : '📊 Итоги: ВКЛ';
      skipSumBtn.classList.toggle('green', skipOn);
    }

    var autoBtn = $('btn-auto-hero');
    if (autoBtn) {
      autoBtn.classList.toggle('active-auto', !!s.activeCrewAuto);
      autoBtn.textContent = s.activeCrewAuto ? '🤖 АВТО: ВКЛ' : '🤖 Авто';
    }
    var zoomResetBtn = $('btn-zoom-reset');
    if (zoomResetBtn) {
      zoomResetBtn.textContent = Math.round((s.mapZoom || 1.0) * 100) + '%';
    }
    var pauseBtn = $('btn-pause');
    if (pauseBtn) {
      pauseBtn.classList.toggle('paused-active', !!s.paused && !tabletOpen);
      pauseBtn.textContent = (s.paused && !tabletOpen) ? '▶' : '⏸';
    }
    var spdBtn = $('btn-speed');
    if (spdBtn) {
      spdBtn.textContent = s.speedMultiplier + 'x';
    }

    var weekday = CS.WEEKDAYS[(s.day - 1) % 7];
    $('hud-day-text').textContent = (s.isNightShift ? '🌙 Ночь (Лёша) • ' : '') + 'День ' + s.day + ' (' + weekday + ')';
    $('hud-clock-text').textContent = CS.Orders.formatTime(s.timeMin);
    var eurVal = CS.CEO ? CS.CEO.toEur(s.money) : Math.floor(s.money / 45);
    $('hud-money-text').textContent = fmtMoney(s.money);
    $('hud-rep-text').textContent = starsHtml(s.reputation);

    // Кнопка быстрого пропуска ночной смены (видна только ночью с 18:00 до 08:00!)
    var nightRow = $('hud-night-row');
    if (nightRow) nightRow.classList.toggle('hidden', !s.isNightShift);

    var curBtn = $('btn-currency-toggle');
    if (curBtn) curBtn.textContent = isEurMode() ? '€ EUR' : '₴ UAH';

    // Личный заработок команды (выгрузки/чаевые) — можно в 1 клик скинуть в общую казну!
    var pRow = $('hud-personal-row');
    var pTxt = $('hud-personal-text');
    if (pRow && pTxt && CS.State.getTotalPersonalPool) {
      var poolSum = CS.State.getTotalPersonalPool();
      if (poolSum > 0) {
        pRow.classList.remove('hidden');
        pTxt.textContent = '👛 Личные: ' + fmtMoney(poolSum);
      } else {
        pRow.classList.add('hidden');
      }
    }

    // Индикатор кнопки СЕО (подсвечивается при капитале >= 40 000 € или наличии своего склада)
    var ceoBtn = $('btn-open-ceo');
    if (ceoBtn && CS.CEO) {
      var ceo = CS.CEO.ensureState();
      var canBuy = eurVal >= 40000;
      ceoBtn.classList.toggle('green', !!ceo.activeWarehouseId || canBuy);
      ceoBtn.textContent = ceo.activeWarehouseId ? (ceo.modeActive ? '🏆 СЕО (Актив)' : '🏆 Офис СЕО') : (canBuy ? '🏆 Купить!' : '🏆 СЕО');
    }
    var mpBtn = $('btn-open-mp');
    if (mpBtn && CS.Net) {
      var nst = CS.Net.getStatus();
      mpBtn.classList.toggle('green', nst.mode !== 'OFFLINE');
      mpBtn.textContent = nst.mode === 'HOST' ? ('🧪 Хост (' + nst.peers.length + ')') : (nst.mode === 'CLIENT' ? '🧪 В сети' : '🧪 Кооп');
    }

    // Мини-статусы Штат / Film Crew и Киногенератора MOVIE SOLUTIONS
    var freeCrew = s.fieldCrew.total - s.fieldCrew.busy;
    var crewEl = $('hud-crew-text');
    if (crewEl) {
      var totStaff = CS.State.getTotalStaffCount ? CS.State.getTotalStaffCount() : s.crew.length;
      var maxSt = CS.MAX_TOTAL_HIRED_STAFF || 40;
      crewEl.textContent = '👷 Штат: ' + totStaff + '/' + maxSt + ' • Мех: ' + freeCrew + '/' + s.fieldCrew.total;
      crewEl.style.color = freeCrew === 0 ? '#f87171' : '#fde68a';
    }
    var genEl = $('hud-gen-text');
    if (genEl) {
      var pOut = CS.State.isPowerOut();
      genEl.textContent = pOut
        ? '⚡ БЛЕКАУТ! ЗАПУСТИ!'
        : (s.generator.running ? '⚡ Ген ON: ' + Math.round(s.generator.fuel) + '%' : '⛽ Ген: ' + Math.round(s.generator.fuel) + '%');
      genEl.style.color = pOut ? '#ef4444' : (s.generator.running ? '#4ade80' : '#94a3b8');
    }

    // Кнопка крика Вити в тулбаре
    var yellBtn = $('btn-vitya-yell');
    if (yellBtn) {
      if (s.vityaHurryTimer > 0) {
        yellBtn.textContent = '🔥' + Math.ceil(s.vityaHurryTimer) + 'с';
        yellBtn.classList.add('green');
      } else if (s.vityaHurryCooldown > 0) {
        yellBtn.textContent = '📢' + Math.ceil(s.vityaHurryCooldown);
        yellBtn.classList.remove('green');
      } else {
        yellBtn.textContent = '📢';
        yellBtn.classList.remove('green');
      }
    }

    renderAlertBanner(s);
    renderRadioFeed(s);

    var evBanner = $('event-banner');
    if (s.activeEvent) {
      evBanner.classList.remove('hidden');
      var genNote = (s.activeEvent.id === 'BLACKOUT' && s.generator.running)
        ? ' <span style="color:#4ade80">[Генератор MOVIE SOLUTIONS працює!]</span>' : '';
      evBanner.innerHTML = '<strong>' + s.activeEvent.icon + ' ' + s.activeEvent.title + '</strong>' + genNote + '<br>' + s.activeEvent.desc;
    } else {
      evBanner.classList.add('hidden');
    }

    // Все окна по заказам — в Планшете / Ноутбуке! На главном экране только компактная кнопка + опционально 1 закреплённый заказ!
    var compactBox = $('hud-orders-compact');
    if (compactBox) {
      var activeOrders = s.orders.filter(function (o) { return o.status === 'ACTIVE' || o.status === 'TESTING_WAIT'; });
      var pinned = s.pinnedOrderId ? activeOrders.find(function (o) { return o.id === s.pinnedOrderId; }) : null;
      if (s.pinnedOrderId && !pinned) s.pinnedOrderId = null;

      var supAlert = (s.suppliers && s.suppliers.present && s.suppliers.state !== 'LEAVING') ? '🚚 Поставка у Вити' : '';
      var kuzAlert = s.kuzmenkoOrder ? ('📱 SMS Кузьменко: ' + s.kuzmenkoOrder.shortName) : '';
      var cctvAlert = (s.cctvDisputes && s.cctvDisputes.length > 0) ? ('📹 CCTV спор (' + s.cctvDisputes.length + ')') : '';
      var hurryAlert = s.vityaHurryTimer > 0 ? ('🔥 Витя ускорил сборку +40% (' + Math.ceil(s.vityaHurryTimer) + 'с)') : '';

      var cHash = activeOrders.length + '|' + s.completedOrdersToday + '|' + (s.dayTargetOrders || 7) + '|' +
        (s.isNightShift ? 'NIGHT' : 'DAY') + '|' + ((s.vans && s.vans.length) || 0) + '|' +
        supAlert + '|' + kuzAlert + '|' + cctvAlert + '|' + hurryAlert + '|' +
        (pinned ? (pinned.id + ':' + pinned.deliveredIds.length + ':' + pinned.status + ':' + Math.ceil(pinned.testTimer || 0)) : 'none');

      if (cHash !== lastCompactOrdersHash) {
        lastCompactOrdersHash = cHash;
        var html = '<button id="btn-open-orders-laptop" class="px-panel orders-pill-btn">';
        html += '<div class="orders-pill-top"><span>💻 Заказы (Ноутбук / Планшет)</span><span>' + activeOrders.length + ' акт.</span></div>';
        html += '<div class="orders-pill-sub"><span>Выездов: <b>' + s.completedOrdersToday + '/' + (s.dayTargetOrders || 7) + '</b> • 🚐 ' + ((s.vans && s.vans.length) || 0) + '</span><span>[Tab] открыть</span></div>';
        if (s.isNightShift) html += '<div class="orders-pill-sub" style="color:#93c5fd;font-weight:bold">🌙 18:00–08:00: дежурит один Лёша</div>';
        if (supAlert) html += '<div class="orders-pill-sub" style="color:#4ade80">' + supAlert + '</div>';
        if (kuzAlert) html += '<div class="orders-pill-sub orders-pill-alert">' + kuzAlert + '</div>';
        if (cctvAlert) html += '<div class="orders-pill-sub" style="color:#38bdf8;font-weight:bold">' + cctvAlert + '</div>';
        if (hurryAlert) html += '<div class="orders-pill-sub" style="color:#4ade80;font-weight:bold">' + hurryAlert + '</div>';
        html += '</button>';
        if (s.isNightShift) {
          html += '<button id="btn-finish-night" class="px-btn accent" style="width:100%;padding:5px 8px;font-size:11px">☀️ Завершить ночь → 08:00 (Итоги дня)</button>';
        }

        if (pinned) {
          var rem = Math.max(0, Math.round(pinned.deadlineMin - s.timeMin));
          var urgent = rem < 40 && pinned.status === 'ACTIVE';
          html += '<div class="px-panel order-card" style="box-shadow:inset 0 0 0 2px #38bdf8">';
          html += '<div class="order-header"><span>📌 ' + pinned.targetLabel + '</span>';
          html += '<span><span class="order-timer' + (urgent ? ' urgent' : '') + '">' + (pinned.status === 'TESTING_WAIT' ? ('ТЕСТ ' + Math.ceil(pinned.testTimer) + 'с') : ('до ' + CS.Orders.formatTime(pinned.deadlineMin))) + '</span> ';
          html += '<button id="btn-unpin-order" class="px-btn" style="padding:0 4px;font-size:10px">✕</button></span></div>';
          html += '<div class="order-reqs">';
          pinned.requirements.forEach(function (r) {
            var icon = CS.CATEGORIES[r.category] ? CS.CATEGORIES[r.category].icon : '📦';
            html += '<span class="req-pill' + (r.fulfilled ? ' done' : '') + '">' + icon + ' ' + r.name + '</span>';
          });
          html += '</div></div>';
        }

        compactBox.innerHTML = html;
        var openBtn = $('btn-open-orders-laptop');
        if (openBtn) openBtn.addEventListener('click', function () { CS.Audio.unlock(); CS.UI.openTablet('orders'); });
        var unpinBtn = $('btn-unpin-order');
        if (unpinBtn) unpinBtn.addEventListener('click', function () { s.pinnedOrderId = null; lastCompactOrdersHash = ''; renderHud(); });
        var finNightBtn = $('btn-finish-night');
        if (finNightBtn) finNightBtn.addEventListener('click', function () { CS.Audio.click(); CS.Orders.endDay(); });
      }
    }

    var tutEl = $('tutorial-banner');
    if (!s.tutorialDone) {
      tutEl.classList.remove('hidden');
      var stepsText = [
        'MOVIE SOLUTIONS RENTAL! Тапайте по стеллажам/полу (или WASD) — возьмите технику. У каждого из 10 героев свой уникальный перк!',
        'Отнесите кейс на Длинную проверку PRO Service и проверьте. При блэкауте запускайте киногенератор MOVIE SOLUTIONS во дворе!',
        'Выдайте комплект на Рампу Starwagen, в Тест-комнату (2 этапа!) или в Павильон. Следите за рацией справа!',
      ];
      var idx = Math.min(2, s.tutorialStep);
      $('tut-step-num').textContent = 'ШАГ ' + (idx + 1) + '/3';
      $('tut-step-text').textContent = stepsText[idx];
    } else {
      tutEl.classList.add('hidden');
    }

    $('context-prompt').textContent = CS.Player.contextPrompt || '';

    var activeActor = CS.State.getActiveActor();
    var carryEq = CS.Player.carryingId ? CS.State.getEquipmentById(CS.Player.carryingId) : null;
    var attachedCart = CS.Player.attachedCartId
      ? s.carts.find(function (c) { return c.id === CS.Player.attachedCartId; })
      : null;

    var hotbarIcon = $('hotbar-icon');
    var hotbarTitle = $('hotbar-title');
    var hotbarSub = $('hotbar-sub');

    if (is1acActiveNow) {
      var st1 = CS.Mode1AC.getState();
      $('context-prompt').textContent = (st1 && st1.currentTask)
        ? (st1.currentTask.icon + ' ' + st1.currentTask.title + ' — подойдите или нажмите [E]')
        : '🎬 Режим 1AC в Павильоне: выберите звезду для съёмки клипа (8ч = ~30 000 ₴)! Склад работает сам!';
      hotbarIcon.textContent = '🎬';
      hotbarTitle.textContent = '1AC Павильон (Помощник оператора)';
      hotbarSub.textContent = 'WASD / тап по площадке • [E] действие / фокус Hi-5 • [P] или 1–0 — обратно на склад';
    } else if (attachedCart) {
      hotbarIcon.textContent = '🛒';
      hotbarTitle.textContent = (activeActor ? activeActor.name + ': ' : '') + 'Magliner (' + attachedCart.items.length + '/' + attachedCart.capacity + ')';
      var names = attachedCart.items.map(function (id) { var e = CS.State.getEquipmentById(id); return e ? e.shortName : ''; }).filter(Boolean);
      hotbarSub.textContent = names.length ? names.join(', ') : ('Пустая — сложите до ' + (attachedCart.capacity || 15) + ' кейсов');
    } else if (carryEq) {
      var thUrl = (CS.Sprites && CS.Sprites.getEquipmentDataUrl) ? CS.Sprites.getEquipmentDataUrl(carryEq.catalogId) : '';
      if (thUrl) {
        hotbarIcon.innerHTML = '<img class="equip-thumb hotbar-equip-img" src="' + thUrl + '" alt="">';
      } else {
        var cat = CS.CATEGORIES[carryEq.category];
        hotbarIcon.textContent = cat ? cat.icon : '📦';
      }
      var ledClass = (carryEq.defects.length > 0 || carryEq.codexUnbacked) ? 'led-red' : (carryEq.prepped ? 'led-green' : 'led-yellow');
      hotbarTitle.innerHTML = '<span class="led-dot ' + ledClass + '"></span>' + (activeActor ? activeActor.name + ': ' : '') + carryEq.name;
      var parts = ['Сост: ' + carryEq.condition + '%'];
      if (carryEq.charge !== null) parts.push('Заряд: ' + Math.round(carryEq.charge) + '/' + Math.round(carryEq.maxCharge || 100) + '%');
      if (carryEq.codexUnbacked) parts.push('💾 НЕСЛИТЫЕ ДУБЛИ → Стол Вити!');
      else if (!carryEq.inspectedReturn) parts.push('⚠️ Нужна диагностика!');
      else if (carryEq.defects.length > 0) parts.push('Дефект: ' + CS.DEFECTS[carryEq.defects[0]].short);
      else if (carryEq.prepped) parts.push('✓ Проверено');
      else parts.push('Не проверено');
      hotbarSub.textContent = parts.join(' • ');
    } else {
      hotbarIcon.textContent = activeActor ? activeActor.icon : '✋';
      hotbarTitle.textContent = activeActor ? (activeActor.name + ' (' + activeActor.roleTitle + ')') : 'Руки свободны';
      hotbarSub.textContent = (activeActor && activeActor.perkShort) ? ('Перк: ' + activeActor.perkShort) : 'WASD / тап • 1–0 — смена героя';
    }
  }

  function renderTabletChrome(s) {
    var kpiEl = $('tablet-kpis');
    var activeOrders = (s.orders || []).filter(function (o) { return o.status === 'ACTIVE' || o.status === 'TESTING_WAIT'; });
    var issuesCnt = (s.equipment || []).filter(function (e) { return e.defects.length > 0 || e.codexUnbacked || !e.inspectedReturn; }).length;
    var totalStaff = CS.State.getTotalStaffCount ? CS.State.getTotalStaffCount() : ((s.crew && s.crew.length) || 0);
    var vans = s.vans || [];
    var busyVans = vans.filter(function (v) { return v.phase && v.phase !== 'STALL_PARKED'; }).length;
    var cap = CS.State.getTotalCapacity ? CS.State.getTotalCapacity() : 0;
    var timeStr = (CS.Orders && CS.Orders.formatTime) ? CS.Orders.formatTime(s.timeMin || 540) : '09:00';

    if (kpiEl) {
      kpiEl.innerHTML =
        '<span class="pos-kpi-item"><span class="pos-kpi-lbl">Баланс</span><span class="pos-kpi-val money">' + fmtMoney(s.money) + '</span></span>' +
        '<span class="pos-kpi-item"><span class="pos-kpi-lbl">Смена</span><span class="pos-kpi-val">День ' + s.day + ' · ' + timeStr + '</span></span>' +
        '<span class="pos-kpi-item"><span class="pos-kpi-lbl">Склад</span><span class="pos-kpi-val ' + (s.equipment.length >= cap && cap > 0 ? 'bad' : 'info') + '">' + s.equipment.length + '/' + cap + '</span></span>' +
        '<span class="pos-kpi-item"><span class="pos-kpi-lbl">Рейтинг</span><span class="pos-kpi-val warn">' + (s.reputation || 0).toFixed(1) + ' ★</span></span>';
    }

    var counts = {
      orders: activeOrders.length ? String(activeOrders.length) : '0',
      shop: s.activeCrewId === 'vitya' ? '-10%' : '',
      warehouse: issuesCnt > 0 ? (issuesCnt + '!') : String(s.equipment.length),
      staff: String(totalStaff),
      fleet: busyVans > 0 ? (busyVans + '/' + vans.length) : String(vans.length),
      summary: '',
      guide: '',
    };
    document.querySelectorAll('[data-tab-count]').forEach(function (el) {
      var key = el.getAttribute('data-tab-count');
      el.textContent = counts[key] || '';
      el.classList.toggle('has-alert', (key === 'warehouse' && issuesCnt > 0) || (key === 'orders' && activeOrders.some(function (o) { return o.isDosyl; })));
    });
  }

  function getActiveOrderCatalogDemand(s) {
    var map = {};
    (s.orders || []).forEach(function (o) {
      if (o.status !== 'ACTIVE' && o.status !== 'TESTING_WAIT') return;
      (o.requirements || []).forEach(function (r) {
        if (!r.fulfilled && r.catalogId) {
          map[r.catalogId] = (map[r.catalogId] || 0) + 1;
        }
      });
    });
    return map;
  }

  function getAvailableStockCount(s, catalogId) {
    var cnt = 0;
    for (var i = 0; i < s.equipment.length; i++) {
      var eq = s.equipment[i];
      if (eq.catalogId !== catalogId) continue;
      if (eq.status === CS.STATUS.RENTED || eq.status === CS.STATUS.STOLEN) continue;
      cnt++;
    }
    return cnt;
  }

  function findFirstStationForCatalog(s, catalogId) {
    for (var i = 0; i < s.equipment.length; i++) {
      var eq = s.equipment[i];
      if (eq.catalogId === catalogId && eq.stationId && eq.status !== CS.STATUS.RENTED) {
        return eq.stationId;
      }
    }
    return null;
  }

  function renderTabletBody() {
    var s = CS.State.data;
    var body = $('tablet-body');
    if (!body || !s) return;
    renderTabletChrome(s);
    document.querySelectorAll('#tablet-window .tab-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.tab === activeTab);
    });
    if (activeTab === 'orders') renderOrdersTab(body, s);
    else if (activeTab === 'shop') renderShopTab(body, s);
    else if (activeTab === 'warehouse') renderWarehouseTab(body, s);
    else if (activeTab === 'staff') renderStaffTab(body, s);
    else if (activeTab === 'fleet') renderFleetTab(body, s);
    else if (activeTab === 'summary') renderSummaryTab(body, s);
    else if (activeTab === 'guide') renderGuideTab(body);
  }

  function renderGuideTab(body) {
    var html = '<div class="pos-section-head"><h2 class="pos-section-title">Справка MOVIE SOLUTIONS RENTAL</h2><span class="pos-section-sub">Київ · Cinema Hub</span></div>';
    html += '<div class="pos-grid">' +
      '<div class="pos-card"><div class="pos-card-head"><span class="pos-card-title">Основной цикл выдачи</span><span class="pos-card-price info">1 → 2 → 3</span></div>' +
      '<div class="pos-desc">1. Закрепите заказ в «Заказах» — нужные стеллажи засветятся, а стрелка укажет путь.<br>2. Проверьте технику на Преп-столах и зарядите батареи на Battery Wall.<br>3. Отвезите комплект (вручную или на тележке Magliner) на Рампу, в Павильон или Тест-рум.</div></div>' +

      '<div class="pos-card"><div class="pos-card-head"><span class="pos-card-title">Starwagen и Автопарк</span><span class="pos-card-price ok">За складом</span></div>' +
      '<div class="pos-desc">Фирменные камервагены MOVIE SOLUTIONS стоят на парковке за складом (места P1–P8). Как только клиент оформляет выезд, ближайший свободный Starwagen заводится, выезжает к нужной рампе и открывает гидроборт для погрузки.</div></div>' +

      '<div class="pos-card"><div class="pos-card-head"><span class="pos-card-title">PRO Service, Оптика и Мойка</span><span class="pos-card-price warn">Сервис</span></div>' +
      '<div class="pos-desc">Сгорел SDI / LEMO / Механика — сдавайте на стол PRO Service (Андрей и Миша PRO). Линзы с пылью или сбитым FFD — в кабинет Оптики (Александр и Козлов). Мокрые кейсы — на Мойку и Сушку.</div></div>' +

      '<div class="pos-card"><div class="pos-card-head"><span class="pos-card-title">Особые события и VIP</span><span class="pos-card-price bad">Важно</span></div>' +
      '<div class="pos-desc">Не форматируйте Codex с неслитыми дублями — несите на Стол Вити (+7 000 ₴). При блэкауте запускайте и заправляйте генератор во дворе или дистанционно во вкладке «Автопарк».</div></div>' +

      '<div class="pos-card"><div class="pos-card-head"><span class="pos-card-title">Закупки, Скидка Вити и ROI</span><span class="pos-card-price ok">-10%</span></div>' +
      '<div class="pos-desc">В «Магазине» можно сортировать технику по окупаемости (ROI), цене и наличию, закупать партиями по 3 шт. и переключаться на Витю в один клик для скидки -10%. Лишнюю технику можно продать на вкладке «Склад».</div></div>' +

      '<div class="pos-card"><div class="pos-card-head"><span class="pos-card-title">Горячие клавиши</span><span class="pos-card-price info">ПК / Тач</span></div>' +
      '<div class="pos-desc">Tab — открыть MOVIE SOLUTIONS OS · 1–0 — переключение героя · E — действие · F — снять кейс с тележки · M — карта комплекса · P — режим 1AC · K — карьера · Esc — пауза и сохранения.</div></div>' +
    '</div>';
    body.innerHTML = html;
  }

  /* ==================== ВКЛАДКА «ЗАКАЗЫ» ==================== */
  function renderOrdersListHtml(s) {
    var active = (s.orders || []).filter(function (o) { return o.status === 'ACTIVE' || o.status === 'TESTING_WAIT'; });
    var q = ordersSearch.trim().toLowerCase();
    var filtered = active.filter(function (o) {
      if (ordersFilter === 'urgent' && !o.isDosyl && (o.deadlineMin - (s.timeMin || 540)) > 90) return false;
      if (ordersFilter === 'test' && o.projectType !== 'TEST_TO_SHOOT' && o.status !== 'TESTING_WAIT') return false;
      if (ordersFilter === 'ramp' && (o.projectType === 'TEST_TO_SHOOT' || o.status === 'TESTING_WAIT')) return false;
      if (q) {
        var hay = ((o.title || '') + ' ' + (o.client ? o.client.name : '') + ' ' + (o.targetLabel || '') + ' ' +
          (o.requirements || []).map(function (r) { return r.fullName || ''; }).join(' ')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    filtered.sort(function (a, b) {
      if (ordersSort === 'pay_desc') return (b.basePay || 0) - (a.basePay || 0);
      if (ordersSort === 'progress_desc') {
        var pa = a.requirements.length ? a.requirements.filter(function (r) { return r.fulfilled; }).length / a.requirements.length : 0;
        var pb = b.requirements.length ? b.requirements.filter(function (r) { return r.fulfilled; }).length / b.requirements.length : 0;
        return pb - pa;
      }
      // urgency: dosyl first, then earliest deadline
      if (a.isDosyl !== b.isDosyl) return a.isDosyl ? -1 : 1;
      return (a.deadlineMin || 9999) - (b.deadlineMin || 9999);
    });

    var html = '';
    if (filtered.length === 0) {
      html += '<div class="pos-empty">' + (active.length === 0 ? 'Активных заказов пока нет — скоро поступят новые заявки.' : 'По фильтру заказов не найдено.') + '</div>';
    } else {
      html += '<div class="pos-grid">';
      filtered.forEach(function (o) {
        var isPinned = s.pinnedOrderId === o.id;
        var doneCnt = o.requirements.filter(function (r) { return r.fulfilled; }).length;
        var totalCnt = o.requirements.length || 1;
        var pct = Math.round((doneCnt / totalCnt) * 100);
        var missingCatalogIds = [];
        var firstNeededStation = null;

        var reqRows = '';
        o.requirements.forEach(function (r) {
          var avail = getAvailableStockCount(s, r.catalogId);
          var stateCls = r.fulfilled ? 'done' : (avail > 0 ? 'ready' : 'missing');
          var stateTxt = r.fulfilled ? '✓ Сдано' : (avail > 0 ? ('На складе: ' + avail) : 'Нет в наличии');
          if (!r.fulfilled && avail === 0 && r.catalogId) missingCatalogIds.push(r.catalogId);
          if (!r.fulfilled && !firstNeededStation && avail > 0 && r.catalogId) {
            firstNeededStation = findFirstStationForCatalog(s, r.catalogId);
          }
          reqRows += '<div class="pos-req-row' + (r.fulfilled ? ' done' : '') + '">' +
            '<span class="pos-req-name">' + escHtml(r.fullName) + '</span>' +
            '<span class="pos-req-state ' + stateCls + '">' + stateTxt + '</span>' +
          '</div>';
        });

        var metaParts = [];
        metaParts.push('<span>' + escHtml(o.client ? o.client.name : 'Клиент') + '</span>');
        if (o.status === 'TESTING_WAIT') {
          metaParts.push('<span class="info">Тест ' + Math.ceil(o.testTimer || 0) + 'с</span>');
        } else {
          var leftMin = (o.deadlineMin || 1080) - (s.timeMin || 540);
          metaParts.push('<span class="' + (leftMin <= 60 ? 'bad' : 'mono') + '">До ' + CS.Orders.formatTime(o.deadlineMin) + '</span>');
        }
        if (o.isDosyl) metaParts.push('<span class="bad">Срочный досыл</span>');
        if (o.projectType === 'FEATURE') metaParts.push('<span class="warn">Кино · 3 смены</span>');
        if (o.projectType === 'TEST_TO_SHOOT') metaParts.push('<span class="info">' + (o.stage === 'TEST' ? 'Этап 1/2: Тест' : 'Этап 2/2: Отгрузка') + '</span>');
        if (o.requiresFieldCrew) metaParts.push('<span class="warn">Film Crew</span>');
        if (o.isBranch) metaParts.push('<span class="info">Филиал</span>');

        var cardCls = 'pos-card' + (isPinned ? ' pinned' : '') + (o.isDosyl ? ' urgent' : '');
        html += '<div class="' + cardCls + '">';
        html += '<div class="pos-card-head"><span class="pos-card-title">' + escHtml(o.targetLabel) + '</span><span class="pos-card-price">' + fmtMoney(o.basePay) + '</span></div>';
        html += '<div class="pos-meta">' + metaParts.join(' · ') + '</div>';
        html += '<div class="pos-bar-track"><div class="pos-bar-fill ' + (pct === 100 ? '' : 'info') + '" style="width:' + pct + '%"></div></div>';
        html += '<div class="pos-req-list">' + reqRows + '</div>';
        html += '<div class="pos-actions">';
        html += '<button type="button" class="pos-btn sm ' + (isPinned ? 'primary' : '') + ' grow" data-pin-order="' + o.id + '">' + (isPinned ? 'Открепить' : 'Закрепить на HUD') + '</button>';
        if (firstNeededStation) {
          html += '<button type="button" class="pos-btn sm" data-walk-station="' + firstNeededStation + '" title="Отправить активного героя к стеллажу">К стеллажу</button>';
        }
        if (missingCatalogIds.length > 0) {
          html += '<button type="button" class="pos-btn sm success" data-buy-missing="' + escHtml(missingCatalogIds.join(',')) + '" title="Докупить отсутствующую технику для этого заказа">Докупить (' + missingCatalogIds.length + ')</button>';
        }
        html += '</div></div>';
      });
      html += '</div>';
    }
    return html;
  }

  function bindOrderListEvents(container, s) {
    container.querySelectorAll('[data-pin-order]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var oid = btn.dataset.pinOrder;
        s.pinnedOrderId = (s.pinnedOrderId === oid) ? null : oid;
        lastCompactOrdersHash = '';
        CS.Audio.click();
        renderTabletBody(); renderHud();
      });
    });
    container.querySelectorAll('[data-walk-station]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var stId = btn.dataset.walkStation;
        CS.UI.closeTablet();
        if (CS.Player && CS.Player.walkToStation) {
          var ok = CS.Player.walkToStation(stId);
          if (ok) toast('Идём к нужному стеллажу...', 'info');
        }
      });
    });
    container.querySelectorAll('[data-buy-missing]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var ids = (btn.dataset.buyMissing || '').split(',').filter(Boolean);
        var okCnt = 0;
        var lastErr = '';
        ids.forEach(function (cid) {
          var res = CS.State.buyEquipmentBulk(cid, 1);
          if (res.ok) okCnt++;
          else lastErr = res.msg;
        });
        if (okCnt > 0) toast('Заказано недостающих позиций: ' + okCnt + ' шт. (поставщики в пути!)', 'success');
        else if (lastErr) toast(lastErr, 'danger');
        renderTabletBody(); renderHud();
      });
    });
  }

  function renderOrdersTab(body, s) {
    var cctvCount = s.cctvDisputes ? s.cctvDisputes.length : 0;
    var active = (s.orders || []).filter(function (o) { return o.status === 'ACTIVE' || o.status === 'TESTING_WAIT'; });
    var urgentCnt = active.filter(function (o) { return o.isDosyl || (o.deadlineMin - (s.timeMin || 540)) <= 90; }).length;
    var freeCrew = s.fieldCrew.total - s.fieldCrew.busy;

    var html = '';
    html += '<div class="pos-strip accent">';
    html += '<div class="pos-strip-info"><span class="pos-strip-title">Пульт завсклада Вити</span>' +
      '<span class="pos-strip-sub">План выездов: <b>' + s.completedOrdersToday + '/' + (s.dayTargetOrders || 7) + '</b> · Film Crew свободно: <b>' + freeCrew + '/' + s.fieldCrew.total + '</b> · Споры CCTV: <b>' + cctvCount + '</b></span></div>';
    html += '<div class="pos-strip-actions">' +
      '<button type="button" class="pos-btn sm ' + (cctvCount > 0 ? 'success' : '') + '" id="btn-tab-cctv">Камеры CCTV ' + (cctvCount > 0 ? '(' + cctvCount + ')' : '(Чисто)') + '</button>' +
      '<button type="button" class="pos-btn sm primary" id="btn-tab-hurry"' + (s.vityaHurryCooldown > 0 ? ' disabled' : '') + '>' + (s.vityaHurryTimer > 0 ? ('Ускорение ' + Math.ceil(s.vityaHurryTimer) + 'с') : 'Ускорить сборку +40%') + '</button>' +
      '<button type="button" class="pos-btn sm" id="btn-orders-go-shop">Открыть Магазин</button>' +
      '</div></div>';

    if (s.kuzmenkoOrder) {
      html += '<div class="pos-strip danger"><div class="pos-strip-info"><span class="pos-strip-title">Распоряжение Кузьменко: ' + escHtml(s.kuzmenkoOrder.name) + '</span>' +
        '<span class="pos-strip-sub">Принесите эту технику на Стол Красножона для продажи за +' + fmtMoney(s.kuzmenkoOrder.salePrice) + ' (+20% бонус).</span></div>' +
        '<button type="button" class="pos-btn sm" id="btn-walk-krasnozhon">К столу Красножона</button></div>';
    }

    html += '<div class="pos-toolbar">' +
      '<div class="pos-seg">' +
        '<button type="button" class="pos-seg-btn' + (ordersFilter === 'all' ? ' active' : '') + '" data-ord-filter="all">Все (' + active.length + ')</button>' +
        '<button type="button" class="pos-seg-btn' + (ordersFilter === 'urgent' ? ' active' : '') + '" data-ord-filter="urgent">Срочные (' + urgentCnt + ')</button>' +
        '<button type="button" class="pos-seg-btn' + (ordersFilter === 'ramp' ? ' active' : '') + '" data-ord-filter="ramp">Рампа / Павильон</button>' +
        '<button type="button" class="pos-seg-btn' + (ordersFilter === 'test' ? ' active' : '') + '" data-ord-filter="test">Тест-рум</button>' +
      '</div>' +
      '<input type="search" id="pos-orders-search" class="pos-search" placeholder="Поиск по клиенту или технике..." value="' + escHtml(ordersSearch) + '" />' +
      '<select id="pos-orders-sort" class="pos-select">' +
        '<option value="urgency"' + (ordersSort === 'urgency' ? ' selected' : '') + '>Сначала срочные</option>' +
        '<option value="pay_desc"' + (ordersSort === 'pay_desc' ? ' selected' : '') + '>Оплата ↓</option>' +
        '<option value="progress_desc"' + (ordersSort === 'progress_desc' ? ' selected' : '') + '>Готовность ↓</option>' +
      '</select>' +
    '</div>';

    html += '<div id="pos-orders-list">' + renderOrdersListHtml(s) + '</div>';

    // Стеллаж продаж и Ожидаемые возвраты Starwagen (компактно в 2 колонки или строками)
    var onSalesRack = CS.State.getItemsOnStation('sales_rack');
    if (onSalesRack.length > 0) {
      var salesRackSt = CS.Map && CS.Map.getStation ? CS.Map.getStation('sales_rack') : null;
      var salesRackCap = (salesRackSt && salesRackSt.capacity) ? salesRackSt.capacity : 35;
      html += '<div class="pos-section-head"><h3 class="pos-section-title">Витрина продаж возле Красножона</h3><span class="pos-section-sub">' + onSalesRack.length + '/' + salesRackCap + '</span></div>';
      html += '<div class="pos-grid compact">';
      onSalesRack.forEach(function (eq) {
        var isKuzReq = !!(s.kuzmenkoOrder && eq.catalogId === s.kuzmenkoOrder.catalogId);
        var ready = eq.prepped && eq.defects.length === 0 && eq.inspectedReturn;
        var cardOk = isKuzReq || ready;
        html += '<div class="pos-card ' + (cardOk ? 'owned' : 'urgent') + '"><div class="pos-card-head"><span class="pos-card-title">' + escHtml(eq.name) + '</span>' +
          '<span class="pos-card-price ' + (cardOk ? 'ok' : 'bad') + '">' + (isKuzReq ? fmtMoney(s.kuzmenkoOrder.salePrice) : (ready ? ('~' + fmtMoney(Math.round(eq.buyPrice * 1.15))) : 'Нужен преп')) + '</span></div>' +
          '<div class="pos-desc">' + (isKuzReq ? 'Миша (Перевозчик) уже забирает для Кузьменко!' : (ready ? 'Миша (Перевозчик) заберёт для Кузьменко.' : 'Снимите на проверку/чистку, иначе штраф -3 500 ₴!')) + '</div></div>';
      });
      html += '</div>';
    }

    html += '<div class="pos-section-head"><h3 class="pos-section-title">Ожидаемые возвраты Starwagen</h3><span class="pos-section-sub">' + s.pendingReturns.length + ' рейсов</span></div>';
    if (s.pendingReturns.length === 0) {
      html += '<div class="pos-empty">Возвратов в пути пока нет.</div>';
    } else {
      html += '<div class="pos-table-wrap"><table class="pos-table"><thead><tr><th>Прибытие</th><th>Комплект</th><th class="num">Доплата</th></tr></thead><tbody>';
      s.pendingReturns.forEach(function (ret) {
        var names = ret.itemIds.map(function (id) { var e = CS.State.getEquipmentById(id); return e ? e.shortName : '?'; }).join(', ');
        html += '<tr><td class="mono">День ' + ret.returnDay + ' · ' + CS.Orders.formatTime(ret.returnMin) + '</td>' +
          '<td>' + escHtml(names) + (ret.hadFieldCrew ? ' · Film Crew' : '') + '</td>' +
          '<td class="num pos">' + (ret.remainingPay > 0 ? ('+' + fmtMoney(ret.remainingPay)) : 'Оплачено') + '</td></tr>';
      });
      html += '</tbody></table></div>';
    }

    body.innerHTML = html;

    var listWrap = $('pos-orders-list');
    if (listWrap) bindOrderListEvents(listWrap, s);

    var cctvBtn = $('btn-tab-cctv');
    if (cctvBtn) cctvBtn.addEventListener('click', function () { CS.NPC && CS.NPC.checkCctvCameras(true); renderTabletBody(); renderHud(); });
    var hurryBtn = $('btn-tab-hurry');
    if (hurryBtn) hurryBtn.addEventListener('click', function () { CS.NPC && CS.NPC.triggerVityaHurry(true); renderTabletBody(); renderHud(); });
    var goShopBtn = $('btn-orders-go-shop');
    if (goShopBtn) goShopBtn.addEventListener('click', function () { CS.Audio.click(); activeTab = 'shop'; renderTabletBody(); });
    var walkKr = $('btn-walk-krasnozhon');
    if (walkKr) walkKr.addEventListener('click', function () { CS.UI.closeTablet(); CS.Player && CS.Player.walkToStation && CS.Player.walkToStation('krasnozhon_desk'); });

    body.querySelectorAll('[data-ord-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        CS.Audio.click();
        ordersFilter = btn.getAttribute('data-ord-filter') || 'all';
        renderTabletBody();
      });
    });
    var searchInp = $('pos-orders-search');
    if (searchInp) {
      searchInp.addEventListener('input', function () {
        ordersSearch = searchInp.value || '';
        if (listWrap) {
          listWrap.innerHTML = renderOrdersListHtml(s);
          bindOrderListEvents(listWrap, s);
        }
      });
    }
    var sortSel = $('pos-orders-sort');
    if (sortSel) {
      sortSel.addEventListener('change', function () {
        ordersSort = sortSel.value || 'urgency';
        if (listWrap) {
          listWrap.innerHTML = renderOrdersListHtml(s);
          bindOrderListEvents(listWrap, s);
        }
      });
    }
  }

  /* ==================== ВКЛАДКА «МАГАЗИН» ==================== */
  function renderShopListHtml(s) {
    var q = shopSearch.trim().toLowerCase();
    var demandMap = getActiveOrderCatalogDemand(s);
    var html = '';

    if (shopSection === 'departments') {
      var depts = CS.SCRATCH_DEPARTMENTS || [];
      var rackPrice = CS.State.getNewRackCost ? CS.State.getNewRackCost() : 8000;
      html += '<div class="pos-strip"><div class="pos-strip-info"><span class="pos-strip-title">Старт с пустого склада</span>' +
        '<span class="pos-strip-sub">Вместимость стеллажей: <b>' + s.equipment.length + ' / ' + CS.State.getTotalCapacity() + '</b></span></div>' +
        '<button type="button" class="pos-btn sm success" id="btn-shop-quick-rack">+ Купить и поставить стеллаж (' + fmtMoney(rackPrice) + ')</button></div>';
      html += '<div class="pos-grid">';
      depts.forEach(function (d) {
        var opened = CS.State.hasDepartment(d.id);
        html += '<div class="pos-card' + (opened ? ' owned' : '') + '"><div class="pos-card-head"><span class="pos-card-title">' + escHtml(d.name) + '</span>' +
          '<span class="pos-card-price ' + (opened ? 'ok' : '') + '">' + (opened ? 'Открыт' : fmtMoney(d.price)) + '</span></div>' +
          '<div class="pos-desc">' + escHtml(d.desc) + '</div>' +
          (!opened ? '<div class="pos-actions"><button type="button" class="pos-btn sm primary grow" data-buy-dept="' + d.id + '"' + (s.money >= d.price ? '' : ' disabled') + '>Открыть отдел (' + fmtMoney(d.price) + ')</button></div>' : '') +
        '</div>';
      });
      html += '</div>';
      return html;
    }

    if (shopSection === 'warehouses') {
      var uw = s.unlockedWarehouses || {};
      var whList = (CS.EXTRA_WAREHOUSES || []).slice();
      whList.sort(function (a, b) { return (!!uw[a.id] ? 1 : 0) - (!!uw[b.id] ? 1 : 0) || a.price - b.price; });
      html += '<div class="pos-grid">';
      whList.forEach(function (w) {
        var ownedWh = !!uw[w.id];
        html += '<div class="pos-card' + (ownedWh ? ' owned' : '') + '">';
        html += '<div class="pos-card-head"><span class="pos-card-title">' + escHtml(w.name) + '</span><span class="pos-card-price ' + (ownedWh ? 'ok' : '') + '">' + (ownedWh ? 'Открыт' : fmtMoney(w.price)) + '</span></div>';
        html += '<div class="pos-meta"><span>+' + w.areaTiles + ' тайлов</span> · <span class="ok">+' + w.bonusCapacity + ' мест</span> · <span>+1 Magliner</span> · <span class="warn">+' + w.repBonus.toFixed(2) + ' ★</span></div>';
        html += '<div class="pos-desc">' + escHtml(w.desc) + '</div>';
        html += '<div class="pos-actions">';
        if (!ownedWh) {
          html += '<button type="button" class="pos-btn sm primary grow" data-buy-wh="' + w.id + '"' + (s.money >= w.price ? '' : ' disabled') + '>Купить ' + escHtml(w.shortName) + ' (' + fmtMoney(w.price) + ')</button>';
        } else {
          html += '<button type="button" class="pos-btn sm grow" data-goto-wh="' + w.id + '">Открыть в Планировке</button>';
        }
        html += '</div></div>';
      });
      html += '</div>';
      return html;
    }

    if (shopSection === 'upgrades') {
      var upgs = CS.UPGRADES.filter(function (u) {
        if (shopAffordableOnly && !s.upgrades[u.id] && s.money < u.price) return false;
        if (q && (u.name + ' ' + u.desc).toLowerCase().indexOf(q) === -1) return false;
        return true;
      }).slice();
      upgs.sort(function (a, b) {
        var oa = !!s.upgrades[a.id] ? 2 : (s.money >= a.price ? 0 : 1);
        var ob = !!s.upgrades[b.id] ? 2 : (s.money >= b.price ? 0 : 1);
        if (oa !== ob) return oa - ob;
        return a.price - b.price;
      });
      if (upgs.length === 0) return '<div class="pos-empty">По фильтру апгрейдов не найдено.</div>';
      html += '<div class="pos-grid">';
      upgs.forEach(function (u) {
        var owned = !!s.upgrades[u.id];
        html += '<div class="pos-card' + (owned ? ' owned' : (u.isSuper ? ' pinned' : '')) + '">';
        html += '<div class="pos-card-head"><span class="pos-card-title">' + escHtml(u.name) + '</span><span class="pos-card-price ' + (owned ? 'ok' : (u.isSuper ? 'info' : '')) + '">' + (owned ? 'Установлено' : fmtMoney(u.price)) + '</span></div>';
        html += '<div class="pos-desc">' + escHtml(u.desc) + '</div>';
        if (!owned) {
          html += '<div class="pos-actions"><button type="button" class="pos-btn sm ' + (u.isSuper ? 'success' : 'primary') + ' grow" data-buy-upgrade="' + u.id + '"' + (s.money >= u.price ? '' : ' disabled') + '>Установить (' + fmtMoney(u.price) + ')</button></div>';
        }
        html += '</div>';
      });
      html += '</div>';
      return html;
    }

    // Раздел «Техника» — полный каталог с поиском, сортировкой, ROI и оптовой закупкой ×1 / ×3
    var items = CS.CATALOG.filter(function (item) {
      if (shopCat === 'CAMERA' && item.category !== 'CAMERA') return false;
      if (shopCat === 'LENS' && item.category !== 'LENS') return false;
      if (shopCat === 'GRIP_DOLLY' && item.category !== 'GRIP' && item.category !== 'DOLLY') return false;
      if (shopCat === 'ACCESSORIES' && (item.category === 'CAMERA' || item.category === 'LENS' || item.category === 'GRIP' || item.category === 'DOLLY')) return false;
      var effPrice = CS.State.getEffectiveBuyPrice(item.id);
      if (shopAffordableOnly && s.money < effPrice) return false;
      if (shopNeededOnly && !demandMap[item.id]) return false;
      if (q) {
        var hay = ((item.name || '') + ' ' + (item.shortName || '') + ' ' + (item.desc || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }).map(function (item) {
      var ownedCount = s.equipment.filter(function (e) { return e.catalogId === item.id; }).length;
      var effPrice = CS.State.getEffectiveBuyPrice(item.id);
      var roiDays = item.rentPrice > 0 ? Math.ceil(effPrice / item.rentPrice) : 999;
      return { item: item, ownedCount: ownedCount, effPrice: effPrice, roiDays: roiDays, needed: demandMap[item.id] || 0 };
    });

    items.sort(function (a, b) {
      if (shopSort === 'price_desc') return b.effPrice - a.effPrice;
      if (shopSort === 'rent_desc') return (b.item.rentPrice || 0) - (a.item.rentPrice || 0);
      if (shopSort === 'roi_asc') return a.roiDays - b.roiDays || a.effPrice - b.effPrice;
      if (shopSort === 'out_of_stock') return a.ownedCount - b.ownedCount || a.effPrice - b.effPrice;
      if (shopSort === 'owned_desc') return b.ownedCount - a.ownedCount || a.effPrice - b.effPrice;
      if (shopSort === 'name_asc') return (a.item.name || '').localeCompare(b.item.name || '', 'ru');
      return a.effPrice - b.effPrice; // price_asc
    });

    if (items.length === 0) {
      return '<div class="pos-empty">По выбранным фильтрам ничего не найдено. Сбросьте поиск или фильтр.</div>';
    }

    html += '<div class="pos-grid compact">';
    items.forEach(function (row) {
      var item = row.item;
      var cat = CS.CATEGORIES[item.category];
      var canBuy1 = s.money >= row.effPrice;
      var canBuy3 = s.money >= row.effPrice * 3;
      html += '<div class="pos-card' + (row.needed > 0 ? ' pinned' : '') + '">';
      html += '<div class="pos-card-head"><span class="pos-card-title-wrap">' + equipThumbHtml(item.id, 28, 24) + '<span class="pos-card-title">' + escHtml(item.name) + '</span></span>' +
        '<span class="pos-card-price">' + fmtMoney(row.effPrice) + '</span></div>';
      html += '<div class="pos-meta">' +
        '<span>Склад №' + (cat ? cat.warehouse : 1) + '</span> · ' +
        '<span class="' + (row.ownedCount === 0 ? 'bad' : 'info') + '">Есть: ' + row.ownedCount + '</span> · ' +
        '<span class="ok">+' + fmtMoney(item.rentPrice) + '/см</span> · ' +
        '<span class="mono">ROI ~' + row.roiDays + ' см</span>' +
        (row.needed > 0 ? ' · <span class="warn">Нужно в заказы: ' + row.needed + '</span>' : '') +
        (item.requiresCrew ? ' · <span class="warn">Film Crew</span>' : '') +
      '</div>';
      html += '<div class="pos-desc">' + escHtml(item.desc) + '</div>';
      html += '<div class="pos-actions">' +
        '<button type="button" class="pos-btn sm primary grow" data-buy-eq="' + item.id + '" data-buy-qty="1"' + (canBuy1 ? '' : ' disabled') + '>Купить 1 (' + fmtMoney(row.effPrice) + ')</button>' +
        '<button type="button" class="pos-btn sm success" data-buy-eq="' + item.id + '" data-buy-qty="3"' + (canBuy3 ? '' : ' disabled') + ' title="Заказать партию из 3 шт.">×3</button>' +
      '</div></div>';
    });
    html += '</div>';
    return html;
  }

  function bindShopListEvents(container) {
    var quickRackBtn = $('btn-shop-quick-rack');
    if (quickRackBtn) {
      quickRackBtn.addEventListener('click', function () {
        CS.UI.closeTablet();
        if (CS.LayoutEdit) {
          CS.LayoutEdit.open();
          CS.LayoutEdit.mode = 'NEW_RACK';
          CS.UI.renderLayoutEditBar();
          toast('Тапните по свободному полу в зале, чтобы поставить новый стеллаж!', 'info');
        }
      });
    }
    container.querySelectorAll('[data-buy-dept]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var res = CS.State.buyDepartment(btn.dataset.buyDept);
        toast(res.msg, res.ok ? 'success' : 'danger');
        renderTabletBody(); renderHud();
      });
    });
    container.querySelectorAll('[data-buy-wh]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var res = CS.State.buyWarehouseExpansion(btn.dataset.buyWh);
        toast(res.msg, res.ok ? 'success' : 'danger');
        renderTabletBody(); renderHud();
      });
    });
    container.querySelectorAll('[data-goto-wh]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var wid = btn.dataset.gotoWh;
        CS.UI.closeTablet();
        if (CS.LayoutEdit) {
          CS.LayoutEdit.open();
          CS.LayoutEdit.focusWarehouse(wid);
          renderLayoutEditBar();
        }
      });
    });
    container.querySelectorAll('[data-buy-upgrade]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var res = CS.State.buyUpgrade(btn.dataset.buyUpgrade);
        toast(res.msg, res.ok ? 'success' : 'danger');
        renderTabletBody(); renderHud();
      });
    });
    container.querySelectorAll('[data-buy-eq]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var qty = parseInt(btn.dataset.buyQty || '1', 10);
        var res = CS.State.buyEquipmentBulk(btn.dataset.buyEq, qty);
        toast(res.msg, res.ok ? 'success' : 'danger');
        renderTabletBody(); renderHud();
      });
    });
  }

  function renderShopTab(body, s) {
    var vityaDisc = (s.activeCrewId === 'vitya');
    var isScratch = CS.State.isScratchMode && CS.State.isScratchMode();
    var depts = CS.SCRATCH_DEPARTMENTS || [];
    var openedDeptCnt = CS.State.getOpenedDepartmentsCount ? CS.State.getOpenedDepartmentsCount() : depts.length;
    var uw = s.unlockedWarehouses || {};
    var openedWhCnt = (CS.EXTRA_WAREHOUSES || []).filter(function (w) { return !!uw[w.id]; }).length;
    var boughtCount = CS.UPGRADES.filter(function (u) { return !!s.upgrades[u.id]; }).length;
    var demandCnt = Object.keys(getActiveOrderCatalogDemand(s)).length;
    var hasVitya = (s.crew || []).some(function (c) { return c.id === 'vitya'; });

    if (!isScratch && shopSection === 'departments') shopSection = 'equipment';

    var html = '';
    // Верхняя строка: скидка Вити -10% и быстрый переход в планировку
    html += '<div class="pos-strip ' + (vityaDisc ? 'accent' : '') + '">';
    html += '<div class="pos-strip-info"><span class="pos-strip-title">' + (vityaDisc ? 'Активна скидка Вити −10% на всю технику' : 'Закупка техники и развитие базы') + '</span>' +
      '<span class="pos-strip-sub">Свободно мест на складах: <b>' + Math.max(0, CS.State.getTotalCapacity() - s.equipment.length) + '</b> · В пути от поставщиков: <b>' + ((s.suppliers && s.suppliers.pendingCatalogIds) ? s.suppliers.pendingCatalogIds.length : 0) + '</b></span></div>';
    html += '<div class="pos-strip-actions">';
    if (!vityaDisc && hasVitya) {
      html += '<button type="button" class="pos-btn sm primary" id="btn-switch-vitya-disc">Переключиться на Витю (−10%)</button>';
    }
    html += '<button type="button" class="pos-btn sm" id="btn-shop-open-layout">Планировка и стеллажи</button>';
    html += '</div></div>';

    // Переключатель разделов магазина
    html += '<div class="pos-toolbar"><div class="pos-seg">';
    html += '<button type="button" class="pos-seg-btn' + (shopSection === 'equipment' ? ' active' : '') + '" data-shop-sec="equipment">Техника (' + CS.CATALOG.length + ')</button>';
    html += '<button type="button" class="pos-seg-btn' + (shopSection === 'upgrades' ? ' active' : '') + '" data-shop-sec="upgrades">Апгрейды (' + boughtCount + '/' + CS.UPGRADES.length + ')</button>';
    html += '<button type="button" class="pos-seg-btn' + (shopSection === 'warehouses' ? ' active' : '') + '" data-shop-sec="warehouses">Склады №4–6 (' + openedWhCnt + '/3)</button>';
    if (isScratch) {
      html += '<button type="button" class="pos-seg-btn' + (shopSection === 'departments' ? ' active' : '') + '" data-shop-sec="departments">Отделы (' + openedDeptCnt + '/' + depts.length + ')</button>';
    }
    html += '</div>';

    if (shopSection === 'equipment' || shopSection === 'upgrades') {
      html += '<input type="search" id="pos-shop-search" class="pos-search" placeholder="Поиск по названию..." value="' + escHtml(shopSearch) + '" />';
      html += '<button type="button" class="pos-toggle-btn' + (shopAffordableOnly ? ' active' : '') + '" id="btn-shop-affordable">По карману</button>';
    }
    html += '</div>';

    // Подпанель категорий и сортировки для Техники
    if (shopSection === 'equipment') {
      html += '<div class="pos-toolbar">' +
        '<div class="pos-seg">' +
          '<button type="button" class="pos-seg-btn' + (shopCat === 'all' ? ' active' : '') + '" data-shop-cat="all">Все</button>' +
          '<button type="button" class="pos-seg-btn' + (shopCat === 'CAMERA' ? ' active' : '') + '" data-shop-cat="CAMERA">Камеры</button>' +
          '<button type="button" class="pos-seg-btn' + (shopCat === 'LENS' ? ' active' : '') + '" data-shop-cat="LENS">Оптика</button>' +
          '<button type="button" class="pos-seg-btn' + (shopCat === 'ACCESSORIES' ? ' active' : '') + '" data-shop-cat="ACCESSORIES">Аксессуары</button>' +
          '<button type="button" class="pos-seg-btn' + (shopCat === 'GRIP_DOLLY' ? ' active' : '') + '" data-shop-cat="GRIP_DOLLY">Грип / Долли</button>' +
        '</div>' +
        '<button type="button" class="pos-toggle-btn' + (shopNeededOnly ? ' active' : '') + '" id="btn-shop-needed">Нужно в заказы (' + demandCnt + ')</button>' +
        '<select id="pos-shop-sort" class="pos-select">' +
          '<option value="price_asc"' + (shopSort === 'price_asc' ? ' selected' : '') + '>Цена ↑</option>' +
          '<option value="price_desc"' + (shopSort === 'price_desc' ? ' selected' : '') + '>Цена ↓</option>' +
          '<option value="rent_desc"' + (shopSort === 'rent_desc' ? ' selected' : '') + '>Аренда / смена ↓</option>' +
          '<option value="roi_asc"' + (shopSort === 'roi_asc' ? ' selected' : '') + '>Быстрая окупаемость (ROI ↑)</option>' +
          '<option value="out_of_stock"' + (shopSort === 'out_of_stock' ? ' selected' : '') + '>Сначала нет на складе</option>' +
          '<option value="owned_desc"' + (shopSort === 'owned_desc' ? ' selected' : '') + '>Сначала больше на складе</option>' +
          '<option value="name_asc"' + (shopSort === 'name_asc' ? ' selected' : '') + '>Название А–Я</option>' +
        '</select>' +
      '</div>';
    }

    html += '<div id="pos-shop-list">' + renderShopListHtml(s) + '</div>';
    body.innerHTML = html;

    var listWrap = $('pos-shop-list');
    if (listWrap) bindShopListEvents(listWrap);

    var swVitya = $('btn-switch-vitya-disc');
    if (swVitya) {
      swVitya.addEventListener('click', function () {
        CS.State.switchActiveCrew('vitya');
        lastSwitcherActiveId = null;
        toast('Вы переключились на Витю — скидка −10% активна!', 'success');
        renderTabletBody(); renderHud();
      });
    }
    var openLayBtn = $('btn-shop-open-layout');
    if (openLayBtn) {
      openLayBtn.addEventListener('click', function () {
        CS.UI.closeTablet();
        CS.LayoutEdit && CS.LayoutEdit.open();
      });
    }
    body.querySelectorAll('[data-shop-sec]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        CS.Audio.click();
        shopSection = btn.getAttribute('data-shop-sec') || 'equipment';
        renderTabletBody();
      });
    });
    body.querySelectorAll('[data-shop-cat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        CS.Audio.click();
        shopCat = btn.getAttribute('data-shop-cat') || 'all';
        renderTabletBody();
      });
    });
    var affBtn = $('btn-shop-affordable');
    if (affBtn) {
      affBtn.addEventListener('click', function () {
        CS.Audio.click();
        shopAffordableOnly = !shopAffordableOnly;
        renderTabletBody();
      });
    }
    var needBtn = $('btn-shop-needed');
    if (needBtn) {
      needBtn.addEventListener('click', function () {
        CS.Audio.click();
        shopNeededOnly = !shopNeededOnly;
        renderTabletBody();
      });
    }
    var searchInp = $('pos-shop-search');
    if (searchInp) {
      searchInp.addEventListener('input', function () {
        shopSearch = searchInp.value || '';
        if (listWrap) {
          listWrap.innerHTML = renderShopListHtml(s);
          bindShopListEvents(listWrap);
        }
      });
    }
    var sortSel = $('pos-shop-sort');
    if (sortSel) {
      sortSel.addEventListener('change', function () {
        shopSort = sortSel.value || 'price_asc';
        if (listWrap) {
          listWrap.innerHTML = renderShopListHtml(s);
          bindShopListEvents(listWrap);
        }
      });
    }
  }

  /* ==================== ВКЛАДКА «СКЛАД» ==================== */
  function renderWarehouseListHtml(s) {
    var q = warehouseSearch.trim().toLowerCase();
    var list = (s.equipment || []).filter(function (eq) {
      if (warehouseFilter === 'defects' && !(eq.defects.length > 0 || eq.codexUnbacked || !eq.inspectedReturn)) return false;
      if (warehouseFilter === 'low_bat' && eq.charge === null) return false;
      if (warehouseFilter === 'CAMERA' && eq.category !== 'CAMERA') return false;
      if (warehouseFilter === 'LENS' && eq.category !== 'LENS') return false;
      if (warehouseFilter === 'GRIP_DOLLY' && eq.category !== 'GRIP' && eq.category !== 'DOLLY') return false;
      if (warehouseFilter === 'OTHER' && (eq.category === 'CAMERA' || eq.category === 'LENS' || eq.category === 'GRIP' || eq.category === 'DOLLY')) return false;
      if (q) {
        var hay = ((eq.name || '') + ' ' + (eq.shortName || '') + ' ' + (CS.STATUS_LABELS[eq.status] || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    }).slice();

    list.sort(function (a, b) {
      if (warehouseSort === 'cond_asc') return (a.condition || 100) - (b.condition || 100);
      if (warehouseSort === 'charge_asc') return (a.charge == null ? 999 : a.charge) - (b.charge == null ? 999 : b.charge);
      if (warehouseSort === 'price_desc') return (b.buyPrice || 0) - (a.buyPrice || 0);
      if (warehouseSort === 'name_asc') return (a.name || '').localeCompare(b.name || '', 'ru');
      // issues first
      var ia = (a.codexUnbacked ? 4 : 0) + (a.defects.length > 0 ? 3 : 0) + (!a.inspectedReturn ? 2 : 0) + ((a.charge != null && a.charge < 60) ? 1 : 0);
      var ib = (b.codexUnbacked ? 4 : 0) + (b.defects.length > 0 ? 3 : 0) + (!b.inspectedReturn ? 2 : 0) + ((b.charge != null && b.charge < 60) ? 1 : 0);
      if (ib !== ia) return ib - ia;
      return (a.name || '').localeCompare(b.name || '', 'ru');
    });

    if (list.length === 0) {
      return '<div class="pos-empty">В выбранной категории сейчас нет позиций.</div>';
    }

    var html = '<div class="pos-grid compact">';
    list.forEach(function (eq) {
      var cat = CS.CATEGORIES[eq.category];
      var statusLabel = CS.STATUS_LABELS[eq.status] || eq.status;
      var hasIssue = eq.defects.length > 0 || eq.status === CS.STATUS.STOLEN || eq.codexUnbacked;
      var statusCls = hasIssue ? 'bad' : (eq.status === CS.STATUS.SHELF || eq.status === CS.STATUS.CHARGING ? 'ok' : 'info');
      var cond = Math.round(eq.condition || 100);
      var canSell = eq.status !== CS.STATUS.RENTED && eq.status !== CS.STATUS.TESTING && eq.status !== CS.STATUS.UNLOADING && eq.status !== CS.STATUS.CARRIED;
      var sellVal = Math.max(400, Math.round((eq.buyPrice || 2000) * 0.68 * Math.max(0.4, cond / 100)));

      html += '<div class="pos-card' + (hasIssue ? ' urgent' : '') + '">';
      html += '<div class="pos-card-head"><span class="pos-card-title-wrap">' + equipThumbHtml(eq.catalogId, 26, 22) + '<span class="pos-card-title">' + escHtml(eq.name) + '</span></span>' +
        '<span class="pos-card-price ' + statusCls + '">' + escHtml(statusLabel) + '</span></div>';

      var meta = [];
      meta.push('<span>Склад №' + (cat ? cat.warehouse : 1) + '</span>');
      meta.push('<span class="mono">Сост. ' + cond + '%</span>');
      if (eq.charge !== null) {
        var worn = (eq.maxCharge || 100) <= 78;
        meta.push('<span class="' + (worn ? 'bad' : (eq.charge >= 80 ? 'ok' : 'warn')) + '">Заряд ' + Math.round(eq.charge) + '/' + Math.round(eq.maxCharge || 100) + '%</span>');
      }
      if (eq.prepped) meta.push('<span class="ok">Преп ✓</span>');
      if (eq.codexUnbacked) meta.push('<span class="bad">Неслитые дубли → Витя!</span>');
      eq.defects.forEach(function (dId) {
        var d = CS.DEFECTS[dId];
        if (d) {
          var txt = dId === 'missing_acc' && eq.missingAccName ? ('Недовоз: ' + eq.missingAccName) : d.short;
          meta.push('<span class="bad">' + escHtml(txt) + '</span>');
        }
      });
      html += '<div class="pos-meta">' + meta.join(' · ') + '</div>';
      html += '<div class="pos-bar-track"><div class="pos-bar-fill ' + (cond < 50 ? 'bad' : (cond < 80 ? 'warn' : '')) + '" style="width:' + cond + '%"></div></div>';

      html += '<div class="pos-actions">';
      if (eq.stationId && eq.status !== CS.STATUS.RENTED) {
        html += '<button type="button" class="pos-btn sm" data-wh-walk="' + eq.stationId + '">К месту</button>';
      }
      if (eq.maxCharge != null && eq.maxCharge < 90 && eq.status !== CS.STATUS.RENTED) {
        html += '<button type="button" class="pos-btn sm primary" data-recell-bat="' + eq.id + '"' + (s.money >= CS.BATTERY_RECELL_COST ? '' : ' disabled') + '>Перепаковать (' + fmtMoney(CS.BATTERY_RECELL_COST) + ')</button>';
      }
      if (canSell) {
        html += '<button type="button" class="pos-btn sm danger" data-sell-eq="' + eq.id + '" data-sell-name="' + escHtml(eq.name) + '" data-sell-val="' + sellVal + '" style="margin-left:auto">Продать +' + fmtMoney(sellVal) + '</button>';
      }
      html += '</div></div>';
    });
    html += '</div>';
    return html;
  }

  function bindWarehouseListEvents(container) {
    container.querySelectorAll('[data-wh-walk]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var stId = btn.dataset.whWalk;
        CS.UI.closeTablet();
        if (CS.Player && CS.Player.walkToStation) {
          CS.Player.walkToStation(stId);
          toast('Идём к выбранной позиции на складе...', 'info');
        }
      });
    });
    container.querySelectorAll('[data-recell-bat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var res = CS.State.recellBattery(btn.dataset.recellBat);
        toast(res.msg, res.ok ? 'success' : 'danger');
        renderTabletBody(); renderHud();
      });
    });
    container.querySelectorAll('[data-sell-eq]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.dataset.sellEq;
        var nm = btn.dataset.sellName || 'технику';
        var val = parseInt(btn.dataset.sellVal || '0', 10);
        CS.UI.showConfirm(
          'Продать позицию со склада?',
          'Продать «' + nm + '» за +' + fmtMoney(val) + '? Позиция будет списана со склада.',
          function () {
            var res = CS.State.sellEquipmentItem(id);
            toast(res.msg, res.ok ? 'success' : 'danger');
            renderTabletBody(); renderHud();
          },
          { confirmText: 'Продать', cancelText: 'Отмена', danger: true }
        );
      });
    });
  }

  function renderWarehouseTab(body, s) {
    var defCnt = s.equipment.filter(function (e) { return e.defects.length > 0 || e.codexUnbacked || !e.inspectedReturn; }).length;
    var wornBats = s.equipment.filter(function (e) { return e.maxCharge != null && e.maxCharge < 90 && e.status !== CS.STATUS.RENTED; });

    var html = '<div class="pos-strip">';
    html += '<div class="pos-strip-info"><span class="pos-strip-title">Инвентарь MOVIE SOLUTIONS RENTAL</span>' +
      '<span class="pos-strip-sub">Занято мест: <b>' + s.equipment.length + ' / ' + CS.State.getTotalCapacity() + '</b> · Требуют внимания: <b>' + defCnt + '</b> · Изношенных батарей: <b>' + wornBats.length + '</b></span></div>';
    html += '<div class="pos-strip-actions">';
    if (wornBats.length > 0) {
      html += '<button type="button" class="pos-btn sm primary" id="btn-wh-recell-all">Перепаковать все батареи (' + wornBats.length + ' шт.)</button>';
    }
    html += '<button type="button" class="pos-btn sm" id="btn-wh-open-layout">Планировка</button>';
    html += '</div></div>';

    html += '<div class="pos-toolbar">' +
      '<div class="pos-seg">' +
        '<button type="button" class="pos-seg-btn' + (warehouseFilter === 'all' ? ' active' : '') + '" data-wh-filter="all">Все (' + s.equipment.length + ')</button>' +
        '<button type="button" class="pos-seg-btn' + (warehouseFilter === 'defects' ? ' active' : '') + '" data-wh-filter="defects">Проблемы (' + defCnt + ')</button>' +
        '<button type="button" class="pos-seg-btn' + (warehouseFilter === 'low_bat' ? ' active' : '') + '" data-wh-filter="low_bat">Батареи</button>' +
        '<button type="button" class="pos-seg-btn' + (warehouseFilter === 'CAMERA' ? ' active' : '') + '" data-wh-filter="CAMERA">Камеры</button>' +
        '<button type="button" class="pos-seg-btn' + (warehouseFilter === 'LENS' ? ' active' : '') + '" data-wh-filter="LENS">Оптика</button>' +
        '<button type="button" class="pos-seg-btn' + (warehouseFilter === 'GRIP_DOLLY' ? ' active' : '') + '" data-wh-filter="GRIP_DOLLY">Грип/Долли</button>' +
        '<button type="button" class="pos-seg-btn' + (warehouseFilter === 'OTHER' ? ' active' : '') + '" data-wh-filter="OTHER">Прочее</button>' +
      '</div>' +
      '<input type="search" id="pos-wh-search" class="pos-search" placeholder="Поиск по инвентарю..." value="' + escHtml(warehouseSearch) + '" />' +
      '<select id="pos-wh-sort" class="pos-select">' +
        '<option value="issues"' + (warehouseSort === 'issues' ? ' selected' : '') + '>Сначала проблемы</option>' +
        '<option value="cond_asc"' + (warehouseSort === 'cond_asc' ? ' selected' : '') + '>Состояние ↑</option>' +
        '<option value="charge_asc"' + (warehouseSort === 'charge_asc' ? ' selected' : '') + '>Заряд ↑</option>' +
        '<option value="price_desc"' + (warehouseSort === 'price_desc' ? ' selected' : '') + '>Цена ↓</option>' +
        '<option value="name_asc"' + (warehouseSort === 'name_asc' ? ' selected' : '') + '>Название А–Я</option>' +
      '</select>' +
    '</div>';

    html += '<div id="pos-wh-list">' + renderWarehouseListHtml(s) + '</div>';
    body.innerHTML = html;

    var listWrap = $('pos-wh-list');
    if (listWrap) bindWarehouseListEvents(listWrap);

    var recellAllBtn = $('btn-wh-recell-all');
    if (recellAllBtn) {
      recellAllBtn.addEventListener('click', function () {
        var res = CS.State.recellAllWornBatteries();
        toast(res.msg, res.ok ? 'success' : 'warn');
        renderTabletBody(); renderHud();
      });
    }
    var layBtn = $('btn-wh-open-layout');
    if (layBtn) layBtn.addEventListener('click', function () { CS.UI.closeTablet(); CS.LayoutEdit && CS.LayoutEdit.open(); });

    body.querySelectorAll('[data-wh-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        CS.Audio.click();
        warehouseFilter = btn.getAttribute('data-wh-filter') || 'all';
        renderTabletBody();
      });
    });
    var searchInp = $('pos-wh-search');
    if (searchInp) {
      searchInp.addEventListener('input', function () {
        warehouseSearch = searchInp.value || '';
        if (listWrap) {
          listWrap.innerHTML = renderWarehouseListHtml(s);
          bindWarehouseListEvents(listWrap);
        }
      });
    }
    var sortSel = $('pos-wh-sort');
    if (sortSel) {
      sortSel.addEventListener('change', function () {
        warehouseSort = sortSel.value || 'issues';
        if (listWrap) {
          listWrap.innerHTML = renderWarehouseListHtml(s);
          bindWarehouseListEvents(listWrap);
        }
      });
    }
  }

  /* ==================== ВКЛАДКА «ПЕРСОНАЛ» ==================== */
  function renderStaffTab(body, s) {
    var freeCrew = s.fieldCrew.total - s.fieldCrew.busy;
    var totalStaff = CS.State.getTotalStaffCount();
    var maxStaff = CS.MAX_TOTAL_HIRED_STAFF || 40;
    var proCount = CS.State.getProServiceCount();
    var maxPro = CS.MAX_PRO_SERVICE_STAFF || 12;
    var payroll = CS.State.getDailyPayroll();
    var personalPool = CS.State.getTotalPersonalPool ? CS.State.getTotalPersonalPool() : 0;

    var html = '<div class="pos-strip">';
    html += '<div class="pos-strip-info"><span class="pos-strip-title">Штат MOVIE SOLUTIONS: ' + totalStaff + ' / ' + maxStaff + ' чел.</span>' +
      '<span class="pos-strip-sub">PRO Service: <b>' + proCount + '/' + maxPro + '</b> · Film Crew: <b>' + freeCrew + '/' + s.fieldCrew.total + '</b> · Зарплаты: <b>' + fmtMoney(payroll) + '/день</b> · Личные: <b>' + fmtMoney(personalPool) + '</b></span></div>';
    html += '<div class="pos-strip-actions">';
    if (personalPool > 0) {
      html += '<button type="button" class="pos-btn sm success" id="btn-contribute-all-treasury">Скинуть личные в казну (+' + fmtMoney(personalPool) + ')</button>';
    }
    html += '</div></div>';

    html += '<div class="pos-toolbar">' +
      '<div class="pos-seg">' +
        '<button type="button" class="pos-seg-btn' + (staffSubTab === 'core' ? ' active' : '') + '" data-staff-sub="core">Основная команда (' + s.crew.length + '/' + CS.CREW_ROSTER.length + ')</button>' +
        '<button type="button" class="pos-seg-btn' + (staffSubTab === 'training' ? ' active' : '') + '" data-staff-sub="training">Апгрейды и Тренинг</button>' +
        '<button type="button" class="pos-seg-btn' + (staffSubTab === 'hire' ? ' active' : '') + '" data-staff-sub="hire">Найм и Film Crew</button>' +
        '<button type="button" class="pos-seg-btn' + (staffSubTab === 'mgmt' ? ' active' : '') + '" data-staff-sub="mgmt">Руководство и PRO Service</button>' +
      '</div>';
    if (staffSubTab === 'core') {
      html += '<select id="pos-staff-sort" class="pos-select">' +
        '<option value="default"' + (staffSort === 'default' ? ' selected' : '') + '>По порядку [1–0]</option>' +
        '<option value="lvl_asc"' + (staffSort === 'lvl_asc' ? ' selected' : '') + '>Сначала ниже уровень</option>' +
        '<option value="earned_desc"' + (staffSort === 'earned_desc' ? ' selected' : '') + '>Вклад в компанию ↓</option>' +
        '<option value="personal_desc"' + (staffSort === 'personal_desc' ? ' selected' : '') + '>Личные деньги ↓</option>' +
      '</select>';
    }
    html += '</div>';

    if (staffSubTab === 'training') {
      var bSpd = Math.round((CS.State.getStaffTrainingBonus ? CS.State.getStaffTrainingBonus('staff_boots') : 0) * 100);
      var bWrk = Math.round((CS.State.getStaffTrainingBonus ? CS.State.getStaffTrainingBonus('staff_tools') : 0) * 100);
      var bBat = Math.round((CS.State.getStaffTrainingBonus ? CS.State.getStaffTrainingBonus('staff_battery_cert') : 0) * 100);
      var bPay = Math.round((CS.State.getStaffTrainingBonus ? CS.State.getStaffTrainingBonus('staff_morale') : 0) * 100);
      html += '<div class="pos-strip">' +
        '<div class="pos-strip-item"><span>Скорость штата</span><b class="ok">+' + bSpd + '%</b></div>' +
        '<div class="pos-strip-item"><span>Преп и ремонт</span><b class="info">+' + bWrk + '%</b></div>' +
        '<div class="pos-strip-item"><span>Зарядка батарей</span><b class="warn">+' + bBat + '%</b></div>' +
        '<div class="pos-strip-item"><span>Экономия ЗП</span><b class="ok">−' + bPay + '%</b></div>' +
      '</div>';

      html += '<div class="pos-grid">';
      (CS.STAFF_TRAINING_UPGRADES || []).forEach(function (tr) {
        var lvl = CS.State.getStaffTrainingLevel ? CS.State.getStaffTrainingLevel(tr.id) : 0;
        var maxL = (tr.costs && tr.costs.length) ? tr.costs.length : 3;
        var curPct = lvl > 0 ? Math.round((tr.values[lvl - 1] || 0) * 100) : 0;
        var nextCost = lvl < maxL ? (tr.costs[lvl] || 20000) : 0;
        var nextPct = lvl < maxL ? Math.round((tr.values[lvl] || 0) * 100) : curPct;
        var segs = '';
        for (var sl = 1; sl <= maxL; sl++) {
          segs += '<span class="pos-lvl-seg' + (sl <= lvl ? (lvl >= maxL ? ' max' : ' filled') : '') + '"></span>';
        }
        html += '<div class="pos-card' + (lvl >= maxL ? ' owned' : '') + '">';
        html += '<div class="pos-card-head"><span class="pos-card-title">' + tr.icon + ' ' + escHtml(tr.name) + '</span>' +
          '<span class="pos-card-price ' + (lvl >= maxL ? 'ok' : (lvl > 0 ? 'info' : '')) + '">Ур.' + lvl + '/' + maxL + (curPct > 0 ? (' · +' + curPct + '%') : '') + '</span></div>';
        html += '<div class="pos-lvl-segs">' + segs + '</div>';
        html += '<div class="pos-desc">' + escHtml(tr.desc) + '</div>';
        html += '<div class="pos-actions">';
        if (lvl < maxL) {
          html += '<button type="button" class="pos-btn sm primary grow" data-upgrade-training="' + tr.id + '"' + (s.money >= nextCost ? '' : ' disabled') + '>Ур.' + (lvl + 1) + ' (+' + nextPct + '%) · ' + fmtMoney(nextCost) + '</button>';
        } else {
          html += '<button type="button" class="pos-btn sm success grow" disabled>✓ Изучено на максимум (+' + curPct + '%)</button>';
        }
        html += '</div></div>';
      });
      html += '</div>';
    } else if (staffSubTab === 'core') {
      var maxCrewLvl = CS.State.getCrewMaxLevel ? CS.State.getCrewMaxLevel() : 5;
      var roster = s.crew.map(function (c, idx) { return { c: c, idx: idx }; });
      roster.sort(function (a, b) {
        if (staffSort === 'lvl_asc') {
          var la = CS.State.getCrewUpgradeLevel ? CS.State.getCrewUpgradeLevel(a.c.id) : 1;
          var lb = CS.State.getCrewUpgradeLevel ? CS.State.getCrewUpgradeLevel(b.c.id) : 1;
          return la - lb || a.idx - b.idx;
        }
        if (staffSort === 'earned_desc') return (b.c.earnedCompany || 0) - (a.c.earnedCompany || 0);
        if (staffSort === 'personal_desc') return (b.c.earnedPersonal || 0) - (a.c.earnedPersonal || 0);
        return a.idx - b.idx;
      });

      html += '<div class="pos-grid">';
      roster.forEach(function (entry) {
        var c = entry.c;
        var idx = entry.idx;
        var def = CS.CREW_ROSTER.find(function (r) { return r.id === c.id; }) || {};
        var isAct = c.id === s.activeCrewId;
        var kLbl = idx === 9 ? '0' : (idx + 1);
        var upgLvl = CS.State.getCrewUpgradeLevel ? CS.State.getCrewUpgradeLevel(c.id) : 1;
        var tier = CS.State.getCrewUpgradeTier ? CS.State.getCrewUpgradeTier(upgLvl) : { level: 1, title: 'Базовый', speedMult: 1, workMult: 1, visualDesc: 'Штатная форма' };
        var nextCost = CS.State.getCrewUpgradeCost ? CS.State.getCrewUpgradeCost(c.id) : 0;
        var nextTier = (CS.CREW_UPGRADE_TIERS && upgLvl < maxCrewLvl) ? CS.CREW_UPGRADE_TIERS[upgLvl] : null;
        var gDef = (CS.CREW_GADGETS && CS.CREW_GADGETS[c.id]) || null;
        var gCd = (gDef && s.gadgetCooldowns && s.gadgetCooldowns[gDef.stationId]) || 0;
        var tierLabel = tier.title || tier.name || 'Базовый';
        var nextTierLabel = nextTier ? (nextTier.title || nextTier.name || ('Ур.' + (upgLvl + 1))) : '';
        var specs = (CS.CREW_SPECIALIZATIONS && CS.CREW_SPECIALIZATIONS[c.id]) || [];
        var activeSpec = CS.State.getCrewSpec ? CS.State.getCrewSpec(c.id) : null;

        html += '<div class="pos-card' + (isAct ? ' active-hero' : '') + '">';
        html += '<div class="pos-card-head"><span class="pos-card-title">' + escHtml(c.name) + ' <span style="color:#64748b;font-weight:500">[' + kLbl + ']</span></span>' +
          '<span class="pos-card-price ' + (upgLvl >= maxCrewLvl ? 'ok' : (upgLvl >= 2 ? 'info' : '')) + '">Ур.' + upgLvl + '/' + maxCrewLvl + ' · ' + escHtml(tierLabel) + '</span></div>';

        var segs = '';
        for (var lv = 1; lv <= maxCrewLvl; lv++) {
          segs += '<span class="pos-lvl-seg' + (lv <= upgLvl ? (upgLvl >= maxCrewLvl ? ' max' : ' filled') : '') + '"></span>';
        }
        html += '<div class="pos-lvl-segs">' + segs + '</div>';
        html += '<div class="pos-meta"><span>Скорость <b class="mono">×' + (CS.State.getCrewSpeedMult ? CS.State.getCrewSpeedMult(c.id) : (tier.speedMult || 1)).toFixed(2) + '</b></span> · <span>Работа <b class="mono">×' + (CS.State.getCrewWorkMult ? CS.State.getCrewWorkMult(c.id) : (tier.workMult || 1)).toFixed(2) + '</b></span> · <span>' + escHtml(tier.visualDesc || '') + '</span></div>';
        html += '<div class="pos-desc"><span style="color:#fbbf24">' + escHtml(def.perkShort || '') + '</span> · Сейчас: <span style="color:#38bdf8">' + escHtml(c.statusText) + '</span></div>';

        if (specs.length > 0) {
          html += '<div class="pos-meta" style="display:flex;gap:5px;flex-wrap:wrap;margin:4px 0">';
          specs.forEach(function (sp) {
            var spActive = upgLvl >= 2 && activeSpec === sp.id;
            html += '<button type="button" class="pos-btn sm' + (spActive ? ' primary' : '') + '" data-crew-spec="' + c.id + ':' + sp.id + '" title="' + escHtml(sp.desc) + '"' + (upgLvl >= 2 ? '' : ' disabled') + '>' + escHtml(sp.label) + '</button>';
          });
          html += '</div>';
        }

        if (gDef) {
          var unlocked = upgLvl >= 2;
          html += '<div class="pos-gadget-box' + (unlocked ? ' unlocked' : '') + '">';
          html += '<div class="pos-card-head"><span style="font-size:12px;font-weight:700;color:' + (unlocked ? '#e0f2fe' : '#94a3b8') + '">' + escHtml(gDef.name) + '</span>' +
            '<span class="pos-card-price ' + (unlocked ? (gCd > 0.1 ? '' : 'ok') : '') + '" style="font-size:11px">' + (unlocked ? (gCd > 0.1 ? ('КД ' + Math.ceil(gCd) + 'с') : 'Готов [E]') : 'С Ур. 2') + '</span></div>';
          html += '<div class="pos-desc">' + escHtml(gDef.effectDesc || gDef.desc || '') + '</div>';
          if (unlocked) {
            html += '<button type="button" class="pos-btn sm" data-goto-gadget="' + gDef.stationId + '">Подойти к гаджету</button>';
          }
          html += '</div>';
        }

        html += '<div class="pos-meta"><span>Компании: <b class="ok">' + fmtMoney(c.earnedCompany || 0) + '</b></span> · <span>Личные: <b class="warn">' + fmtMoney(c.earnedPersonal || 0) + '</b></span></div>';

        html += '<div class="pos-actions">';
        if (nextCost > 0 && nextTier) {
          html += '<button type="button" class="pos-btn sm primary grow" data-upgrade-crew="' + c.id + '"' + (s.money >= nextCost ? '' : ' disabled') + '>Ур.' + (upgLvl + 1) + ' (' + escHtml(nextTierLabel) + ') · ' + fmtMoney(nextCost) + '</button>';
        }
        if ((c.earnedPersonal || 0) > 0) {
          html += '<button type="button" class="pos-btn sm success" data-contribute-one="' + c.id + '">В казну</button>';
        }
        if (!isAct) {
          html += '<button type="button" class="pos-btn sm" data-play-crew="' + c.id + '">Играть</button>';
          html += '<button type="button" class="pos-btn sm" data-smoke-crew="' + c.id + '">Перекур</button>';
        } else {
          html += '<button type="button" class="pos-btn sm" disabled>Активен</button>';
        }
        html += '</div></div>';
      });

      // Ненанятые герои (режим «С нуля»)
      CS.CREW_ROSTER.forEach(function (def) {
        if (CS.State.isMainCrewHired && CS.State.isMainCrewHired(def.id)) return;
        var hCost = (CS.CREW_HIRE_COSTS && CS.CREW_HIRE_COSTS[def.id]) || 16000;
        html += '<div class="pos-card"><div class="pos-card-head"><span class="pos-card-title">' + escHtml(def.name) + '</span><span class="pos-card-price">' + fmtMoney(hCost) + '</span></div>' +
          '<div class="pos-desc">' + escHtml(def.perkShort || '') + ' — ' + escHtml(def.desc || '') + '</div>' +
          '<div class="pos-actions"><button type="button" class="pos-btn sm primary grow" data-hire-main-crew="' + def.id + '"' + (s.money >= hCost ? '' : ' disabled') + '>Нанять в команду (' + fmtMoney(hCost) + ')</button></div></div>';
      });
      html += '</div>';
    } else if (staffSubTab === 'hire') {
      html += '<div class="pos-grid">';
      (CS.HIREABLE_ROLES || []).forEach(function (role) {
        var cnt = CS.State.getHiredCountByRole(role.id);
        var isPro = role.department === 'PRO_SERVICE';
        var canHire = (totalStaff < maxStaff) && (!isPro || proCount < maxPro) && (s.money >= role.hirePrice);
        var canFire = isPro ? (cnt > 1) : (cnt > 0);
        html += '<div class="pos-card">';
        html += '<div class="pos-card-head"><span class="pos-card-title">' + escHtml(role.name) + '</span><span class="pos-card-price ' + (cnt > 0 ? 'ok' : 'info') + '">В штате: ' + cnt + '</span></div>';
        html += '<div class="pos-meta"><span>Найм: <b class="warn">' + fmtMoney(role.hirePrice) + '</b></span> · <span>ЗП: <b class="bad">' + fmtMoney(role.dailySalary) + '/день</b></span></div>';
        html += '<div class="pos-desc">' + escHtml(role.desc) + '</div>';
        html += '<div class="pos-actions">' +
          '<button type="button" class="pos-btn sm primary grow" data-hire-role="' + role.id + '" data-hire-qty="1"' + (canHire ? '' : ' disabled') + '>+1 Нанять</button>' +
          '<button type="button" class="pos-btn sm success" data-hire-role="' + role.id + '" data-hire-qty="5"' + (canHire ? '' : ' disabled') + '>+5</button>' +
          (canFire ? '<button type="button" class="pos-btn sm danger" data-fire-role="' + role.id + '">−1</button>' : '') +
        '</div></div>';
      });

      var canFc = (s.fieldCrew.total < CS.MAX_FILM_CREW) && (totalStaff < maxStaff) && (s.money >= CS.FILM_CREW_HIRE_COST);
      html += '<div class="pos-card pinned">';
      html += '<div class="pos-card-head"><span class="pos-card-title">Механики Film Crew</span><span class="pos-card-price ' + (freeCrew > 0 ? 'ok' : 'bad') + '">Свободно ' + freeCrew + '/' + s.fieldCrew.total + '</span></div>';
      html += '<div class="pos-meta"><span>Найм: <b class="warn">' + fmtMoney(CS.FILM_CREW_HIRE_COST) + '</b></span> · <span>ЗП: <b class="bad">' + fmtMoney(1400) + '/день</b></span></div>';
      html += '<div class="pos-desc">Выездные механики камер и дольщики сопровождают топовую технику (ALEXA, Venice 2, Phantom, Panther Dolly).</div>';
      html += '<div class="pos-actions">' +
        '<button type="button" class="pos-btn sm primary grow" id="btn-hire-field-crew"' + (canFc ? '' : ' disabled') + '>+1</button>' +
        '<button type="button" class="pos-btn sm success" id="btn-hire-field-crew-5"' + (canFc ? '' : ' disabled') + '>+5</button>' +
        '<button type="button" class="pos-btn sm success" id="btn-hire-field-crew-10"' + (canFc ? '' : ' disabled') + '>+10</button>' +
        (s.fieldCrew.total > 2 ? '<button type="button" class="pos-btn sm danger" data-fire-role="FILM_CREW">−1</button>' : '') +
      '</div></div>';
      html += '</div>';
    } else {
      html += '<div class="pos-grid">';
      html += '<div class="pos-card"><div class="pos-card-head"><span class="pos-card-title">Кузьменко</span><span class="pos-card-price">Генеральный</span></div><div class="pos-desc">Руководит всей группой MOVIE SOLUTIONS, проводит обходы, даёт распоряжения Красножону и выписывает премии +5 000 ₴.</div></div>';
      html += '<div class="pos-card"><div class="pos-card-head"><span class="pos-card-title">Чабанный</span><span class="pos-card-price">Склады + PRO</span></div><div class="pos-desc">Инспектирует порядок на складах и в цеху PRO Service — за образцовую работу выдаёт премию +3 000 ₴.</div></div>';
      if (s.proServiceCrew) {
        s.proServiceCrew.slice(0, 6).forEach(function (pm) {
          html += '<div class="pos-card"><div class="pos-card-head"><span class="pos-card-title">' + escHtml(pm.name) + '</span><span class="pos-card-price info">' + escHtml(pm.roleTitle) + '</span></div>' +
            '<div class="pos-desc">Автономно забирает сломанную технику в PRO Service и возвращает после ремонта. Сейчас: ' + escHtml(pm.statusText) + '</div></div>';
        });
      }
      var kz = s.kozlov;
      html += '<div class="pos-card"><div class="pos-card-head"><span class="pos-card-title">Козлов</span><span class="pos-card-price ' + ((kz && kz.present) ? 'ok' : 'info') + '">Оптика</span></div><div class="pos-desc">' +
        ((kz && kz.present) ? ('Сейчас помогает Александру в кабинете оптики (~' + Math.max(1, Math.ceil(kz.stayTimer || 0)) + 'с).') : 'Вне базы — зайдёт помочь в оптический цех позже.') + '</div></div>';
      html += '<div class="pos-card"><div class="pos-card-head"><span class="pos-card-title">Андрей Петрович и Микола</span><span class="pos-card-price ok">Поставки</span></div><div class="pos-desc">Привозят закупленную технику к столу Вити. При заказе за Витю действует скидка −10%.</div></div>';
      html += '</div>';
    }

    body.innerHTML = html;

    body.querySelectorAll('[data-staff-sub]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        CS.Audio.click();
        staffSubTab = btn.getAttribute('data-staff-sub') || 'core';
        renderTabletBody();
      });
    });
    var stSort = $('pos-staff-sort');
    if (stSort) {
      stSort.addEventListener('change', function () {
        staffSort = stSort.value || 'default';
        renderTabletBody();
      });
    }
    var contribAllBtn = $('btn-contribute-all-treasury');
    if (contribAllBtn) {
      contribAllBtn.addEventListener('click', function () {
        var res = CS.State.contributePersonalToTreasury('ALL');
        toast(res.msg, res.ok ? 'success' : 'warn');
        renderTabletBody(); renderHud();
      });
    }
    body.querySelectorAll('[data-hire-main-crew]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var res = CS.State.hireMainCrew(btn.dataset.hireMainCrew);
        toast(res.msg, res.ok ? 'success' : 'danger');
        renderTabletBody(); renderHud();
      });
    });
    body.querySelectorAll('[data-contribute-one]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var res = CS.State.contributePersonalToTreasury(btn.dataset.contributeOne);
        toast(res.msg, res.ok ? 'success' : 'warn');
        renderTabletBody(); renderHud();
      });
    });
    var hireBtn = $('btn-hire-field-crew');
    if (hireBtn) hireBtn.addEventListener('click', function () { var r = CS.State.hireFieldCrew(1); toast(r.msg, r.ok ? 'success' : 'danger'); renderTabletBody(); renderHud(); });
    var hireBtn5 = $('btn-hire-field-crew-5');
    if (hireBtn5) hireBtn5.addEventListener('click', function () { var r = CS.State.hireFieldCrew(5); toast(r.msg, r.ok ? 'success' : 'danger'); renderTabletBody(); renderHud(); });
    var hireBtn10 = $('btn-hire-field-crew-10');
    if (hireBtn10) hireBtn10.addEventListener('click', function () { var r = CS.State.hireFieldCrew(10); toast(r.msg, r.ok ? 'success' : 'danger'); renderTabletBody(); renderHud(); });
    body.querySelectorAll('[data-hire-role]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var res = CS.State.hireStaff(btn.dataset.hireRole, parseInt(btn.dataset.hireQty || '1', 10));
        toast(res.msg, res.ok ? 'success' : 'danger');
        renderTabletBody(); renderHud();
      });
    });
    body.querySelectorAll('[data-fire-role]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var res = CS.State.fireStaff(btn.dataset.fireRole);
        toast(res.msg, res.ok ? 'info' : 'warn');
        renderTabletBody(); renderHud();
      });
    });
    body.querySelectorAll('[data-play-crew]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        CS.State.switchActiveCrew(btn.dataset.playCrew);
        CS.UI.closeTablet();
        renderHud();
      });
    });
    body.querySelectorAll('[data-smoke-crew]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var act = CS.State.getActiveActor();
        CS.UI.closeTablet();
        CS.NPC && CS.NPC.inviteToSmokeBreak(act, btn.dataset.smokeCrew, true);
        renderHud();
      });
    });
    body.querySelectorAll('[data-upgrade-crew]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!CS.State.upgradeCrew) return;
        var res = CS.State.upgradeCrew(btn.dataset.upgradeCrew);
        toast(res.msg, res.ok ? 'success' : 'danger');
        if (res.ok && CS.Audio && CS.Audio.cashRegister) CS.Audio.cashRegister();
        lastSwitcherActiveId = null;
        renderTabletBody(); renderHud();
      });
    });
    body.querySelectorAll('[data-upgrade-training]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!CS.State.upgradeStaffTraining) return;
        var res = CS.State.upgradeStaffTraining(btn.dataset.upgradeTraining);
        toast(res.msg, res.ok ? 'success' : 'danger');
        renderTabletBody(); renderHud();
      });
    });
    body.querySelectorAll('[data-crew-spec]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!CS.State.setCrewSpec) return;
        var parts = (btn.dataset.crewSpec || '').split(':');
        if (parts.length !== 2) return;
        var res = CS.State.setCrewSpec(parts[0], parts[1]);
        toast(res.msg, res.ok ? 'info' : 'warn');
        renderTabletBody();
      });
    });
    body.querySelectorAll('[data-goto-gadget]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var stId = btn.dataset.gotoGadget;
        CS.UI.closeTablet();
        if (CS.Player && CS.Player.walkToStation) {
          var ok = CS.Player.walkToStation(stId);
          if (ok) toast('Идём к гаджету — активация автоматически по прибытии!', 'info');
        }
      });
    });
  }

  /* ==================== НОВАЯ ВКЛАДКА «АВТОПАРК» (STARWAGEN И ГЕНЕРАТОР) ==================== */
  function formatVanPhase(v) {
    var map = {
      STALL_PARKED:       { text: 'На парковке ' + (v.plate || ''), cls: 'ok' },
      ENGINE_START:       { text: 'Заводит двигатель', cls: 'warn' },
      PULLING_OUT:        { text: 'Выезжает с места', cls: 'warn' },
      DRIVING_TO_DOCK:    { text: 'Едет к рампе', cls: 'info' },
      DOCKED_LOADING:     { text: 'Погрузка у рампы', cls: 'warn' },
      CLOSING_RAMP:       { text: 'Закрывает гидроборт', cls: 'info' },
      DEPARTING:          { text: 'Выезжает на съёмку', cls: 'info' },
      OFF_SITE:           { text: 'На съёмочной площадке', cls: 'info' },
      RETURNING_TO_STALL: { text: 'Паркуется на место', cls: 'ok' },
    };
    return map[v.phase] || { text: 'В движении', cls: 'info' };
  }

  function renderFleetTab(body, s) {
    if (CS.Orders && CS.Orders.ensureParkedFleet) CS.Orders.ensureParkedFleet();
    var vans = s.vans || [];
    var parkedCnt = vans.filter(function (v) { return v.phase === 'STALL_PARKED'; }).length;
    var activeCnt = vans.length - parkedCnt;
    var gen = s.generator || { running: false, fuel: 100 };
    var fuelPct = Math.round(Math.max(0, Math.min(100, gen.fuel || 0)));
    var fu = s.fleetUpgrades || { turbo: false, hydrolift: false, extraBays: false };

    var html = '<div class="pos-kpi-grid">' +
      '<div class="pos-kpi-card"><span class="pos-kpi-card-lbl">Всего Starwagen</span><span class="pos-kpi-card-val">' + vans.length + '</span></div>' +
      '<div class="pos-kpi-card"><span class="pos-kpi-card-lbl">Свободно на парковке</span><span class="pos-kpi-card-val" style="color:#34d399">' + parkedCnt + '</span></div>' +
      '<div class="pos-kpi-card"><span class="pos-kpi-card-lbl">На рампе / в рейсе</span><span class="pos-kpi-card-val" style="color:#38bdf8">' + activeCnt + '</span></div>' +
      '<div class="pos-kpi-card"><span class="pos-kpi-card-lbl">Топливо генератора</span><span class="pos-kpi-card-val" style="color:' + (fuelPct < 25 ? '#f87171' : '#fbbf24') + '">' + fuelPct + '%</span></div>' +
    '</div>';

    // Дизельный генератор во дворе
    html += '<div class="pos-strip">' +
      '<div class="pos-strip-info"><span class="pos-strip-title">Дизельный киногенератор (Двор)</span>' +
      '<span class="pos-strip-sub">Статус: <b>' + (gen.running ? 'Работает (резервное питание)' : 'В режиме ожидания') + '</b> · Топливо: <b>' + fuelPct + '%</b></span></div>' +
      '<div class="pos-strip-actions">' +
        '<button type="button" class="pos-btn sm primary" id="btn-fleet-refuel"' + (fuelPct >= 99 || s.money < 1500 ? ' disabled' : '') + '>Заправить до 100% (1 500 ₴)</button>' +
        '<button type="button" class="pos-btn sm" id="btn-fleet-walk-ramp">Подойти к рампе</button>' +
      '</div></div>';

    // Монитор камервагенов MOVIE SOLUTIONS Starwagen
    html += '<div class="pos-section-head"><h3 class="pos-section-title">Камервагены MOVIE SOLUTIONS Starwagen (Парковка за складом)</h3><span class="pos-section-sub">P1–P' + (fu.extraBays ? '8' : '6') + '</span></div>';
    html += '<div class="pos-grid compact">';
    vans.forEach(function (v) {
      var st = formatVanPhase(v);
      var busy = v.phase !== 'STALL_PARKED';
      html += '<div class="pos-card' + (busy ? ' pinned' : '') + '">';
      html += '<div class="pos-card-head"><span class="pos-card-title">' + escHtml(v.plate || 'MOVIE SOLUTIONS') + ' · ' + escHtml(v.specialty || 'STARWAGEN') + '</span>' +
        '<span class="pos-card-price ' + st.cls + '">' + escHtml(st.text) + '</span></div>';
      html += '<div class="pos-meta"><span>' + (v.label ? ('Рейс: ' + escHtml(v.label)) : 'Ожидает заявку у южной стоянки') + '</span>' +
        (v.dockBayId ? (' · <span class="mono">Бокс ' + escHtml(v.dockBayId) + '</span>') : '') +
        (v.rampOpen > 0.15 ? ' · <span class="warn">Гидроборт открыт</span>' : '') +
      '</div>';
      html += '</div>';
    });
    html += '</div>';

    // Апгрейды автопарка
    var fleetUpgDefs = [
      { id: 'turbo',     name: 'Турбо-логистика Starwagen',        price: 24000, desc: '+45% к скорости подъезда, разворота и подачи камервагенов к рампе.' },
      { id: 'hydrolift', name: 'Гидроборты с автоподъёмом',        price: 29000, desc: 'Ускоренное открытие рампы и бонус +450 ₴ за каждую разгрузку Starwagen.' },
      { id: 'extraBays', name: 'Расширение парковки (8 Starwagen)', price: 36000, desc: 'Открывает места P7–P8 за складом и добавляет +2 фирменных Starwagen.' },
    ];
    html += '<div class="pos-section-head"><h3 class="pos-section-title">Модернизация автопарка</h3><span class="pos-section-sub">Логистика</span></div>';
    html += '<div class="pos-grid">';
    fleetUpgDefs.forEach(function (u) {
      var owned = !!fu[u.id];
      html += '<div class="pos-card' + (owned ? ' owned' : '') + '">' +
        '<div class="pos-card-head"><span class="pos-card-title">' + escHtml(u.name) + '</span><span class="pos-card-price ' + (owned ? 'ok' : '') + '">' + (owned ? 'Установлено' : fmtMoney(u.price)) + '</span></div>' +
        '<div class="pos-desc">' + escHtml(u.desc) + '</div>' +
        (!owned ? '<div class="pos-actions"><button type="button" class="pos-btn sm primary grow" data-buy-fleet="' + u.id + '"' + (s.money >= u.price ? '' : ' disabled') + '>Установить (' + fmtMoney(u.price) + ')</button></div>' : '') +
      '</div>';
    });
    html += '</div>';

    body.innerHTML = html;

    var refBtn = $('btn-fleet-refuel');
    if (refBtn) {
      refBtn.addEventListener('click', function () {
        var res = CS.State.refuelGeneratorRemote();
        toast(res.msg, res.ok ? 'success' : 'warn');
        renderTabletBody(); renderHud();
      });
    }
    var rampBtn = $('btn-fleet-walk-ramp');
    if (rampBtn) {
      rampBtn.addEventListener('click', function () {
        CS.UI.closeTablet();
        CS.Player && CS.Player.walkToStation && CS.Player.walkToStation('ramp_out');
      });
    }
    body.querySelectorAll('[data-buy-fleet]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var res = CS.State.buyFleetUpgrade(btn.dataset.buyFleet);
        toast(res.msg, res.ok ? 'success' : 'danger');
        renderTabletBody(); renderHud();
      });
    });
  }

  /* ==================== ВКЛАДКА «ФИНАНСЫ» ==================== */
  function renderSummaryTab(body, s) {
    var f = s.todayFinance;
    var inc = (f.rentalIncome || 0) + (f.salesIncome || 0) + (f.unloadIncome || 0) + (f.compensationIncome || 0) + (f.printerIncome || 0);
    var exp = (f.partsExpense || 0) + (f.purchasesExpense || 0) + (f.penalties || 0) + (f.electricityExpense || 0);
    var net = inc - exp;

    var html = '<div class="pos-kpi-grid">' +
      '<div class="pos-kpi-card"><span class="pos-kpi-card-lbl">Доход за смену</span><span class="pos-kpi-card-val" style="color:#34d399">+' + fmtMoney(inc) + '</span></div>' +
      '<div class="pos-kpi-card"><span class="pos-kpi-card-lbl">Расходы за смену</span><span class="pos-kpi-card-val" style="color:#f87171">-' + fmtMoney(exp) + '</span></div>' +
      '<div class="pos-kpi-card"><span class="pos-kpi-card-lbl">Чистый итог</span><span class="pos-kpi-card-val" style="color:' + (net >= 0 ? '#34d399' : '#f87171') + '">' + (net >= 0 ? '+' : '') + fmtMoney(net) + '</span></div>' +
      '<div class="pos-kpi-card"><span class="pos-kpi-card-lbl">Выезды сегодня</span><span class="pos-kpi-card-val">' + s.completedOrdersToday + ' ✓ / ' + s.failedOrdersToday + ' ✗</span></div>' +
    '</div>';

    html += '<div class="pos-section-head"><h3 class="pos-section-title">Отчёт по смене — День ' + s.day + '</h3><span class="pos-section-sub">MOVIE SOLUTIONS RENTAL</span></div>';
    html += '<div class="pos-table-wrap"><table class="pos-table"><tbody>';
    html += '<tr><td>Доход от аренды (Starwagen, Тесты, Павильон, Кино, Филиалы)</td><td class="num pos">+' + fmtMoney(f.rentalIncome) + '</td></tr>';
    html += '<tr><td>Продажи техники (Кузьменко / Красножон / Склад)</td><td class="num pos">+' + fmtMoney(f.salesIncome) + '</td></tr>';
    html += '<tr><td>Оплата за разгрузку Starwagen</td><td class="num pos">+' + fmtMoney(f.unloadIncome) + '</td></tr>';
    html += '<tr><td>Компенсации (дефекты/недовозы/Codex/Чабанный) + 3D-принтер</td><td class="num pos">+' + fmtMoney(f.compensationIncome + f.printerIncome) + '</td></tr>';
    html += '<tr><td>Запчасти PRO Service, дизель, закупки и штрафы</td><td class="num neg">-' + fmtMoney(exp) + '</td></tr>';
    html += '</tbody></table></div>';

    html += '<div class="pos-strip"><div class="pos-strip-info"><span class="pos-strip-title">Управление сменой и сохранениями</span><span class="pos-strip-sub">Сохраните прогресс в любой слот или завершите смену досрочно.</span></div>' +
      '<div class="pos-strip-actions">' +
        '<button type="button" class="pos-btn sm primary" id="btn-end-day-now">Завершить смену</button>' +
        '<button type="button" class="pos-btn sm success" id="btn-save-now">Быстрое сохр.</button>' +
        '<button type="button" class="pos-btn sm" data-save-slot="slot_1">Слот 1</button>' +
        '<button type="button" class="pos-btn sm" data-save-slot="slot_2">Слот 2</button>' +
        '<button type="button" class="pos-btn sm" data-save-slot="slot_3">Слот 3</button>' +
        '<button type="button" class="pos-btn sm danger" id="btn-reset-game">Новая игра</button>' +
      '</div></div>';

    if (s.dayHistory.length > 0) {
      html += '<div class="pos-section-head"><h3 class="pos-section-title">История прошлых смен</h3><span class="pos-section-sub">' + s.dayHistory.length + ' дн.</span></div>';
      html += '<div class="pos-table-wrap"><table class="pos-table"><thead><tr><th>День</th><th>Заказы</th><th class="num">Доход</th><th class="num">Расход</th><th class="num">Итог</th></tr></thead><tbody>';
      s.dayHistory.forEach(function (h) {
        html += '<tr><td class="mono">День ' + h.day + '</td><td class="mono">' + h.completed + ' ✓ / ' + h.failed + ' ✗</td><td class="num pos">+' + fmtMoney(h.income) + '</td><td class="num neg">-' + fmtMoney(h.expense) + '</td><td class="num ' + (h.net >= 0 ? 'pos' : 'neg') + '">' + (h.net >= 0 ? '+' : '') + fmtMoney(h.net) + '</td></tr>';
      });
      html += '</tbody></table></div>';
    }
    body.innerHTML = html;

    $('btn-end-day-now').addEventListener('click', function () { CS.UI.closeTablet(); CS.Orders.endDay(); });
    $('btn-save-now').addEventListener('click', function () { CS.State.save(); CS.Audio.click(); toast('Прогресс сохранён!', 'success'); });
    body.querySelectorAll('[data-save-slot]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.State.saveToSlot(b.dataset.saveSlot);
        CS.Audio.click();
        toast('Игра сохранена в ' + b.textContent + '!', 'success');
      });
    });
    $('btn-reset-game').addEventListener('click', function () {
      CS.UI.showConfirm(
        'Начать новую игру?',
        'Весь текущий прогресс в этом слоте будет сброшен и игра начнётся с Дня 1. Продолжить?',
        function () {
          CS.State.resetNewGame(); CS.Map.rebuildCollisions(); CS.Player.syncFromActiveActor(); CS.Orders.startDay();
          lastSwitcherActiveId = null; lastRadioHash = ''; CS.UI.closeTablet(); toast('Новая игра начата!', 'info');
        },
        { confirmText: 'Начать заново', cancelText: 'Отмена', danger: true }
      );
    });
  }

  function showDaySummary() {
    var s = CS.State.data, f = s.todayFinance;
    var evalRes = (CS.Orders && CS.Orders.evaluateShiftGrade) ? CS.Orders.evaluateShiftGrade(s) : null;
    var totalInc = evalRes ? evalRes.totalInc : (f.rentalIncome + f.salesIncome + f.unloadIncome + f.compensationIncome + f.printerIncome);
    var totalExp = evalRes ? evalRes.totalExp : (f.rentExpense + f.electricityExpense + f.salaryExpense + f.partsExpense + f.purchasesExpense + f.penalties);
    var net = evalRes ? evalRes.net : (totalInc - totalExp);
    var totalOrd = evalRes ? evalRes.totalOrd : (s.completedOrdersToday + s.failedOrdersToday);
    var successRate = evalRes ? evalRes.successRate : (totalOrd > 0 ? Math.round((s.completedOrdersToday / totalOrd) * 100) : 100);
    var grade = evalRes ? evalRes.grade : 'B';
    var verdict = evalRes ? evalRes.verdict : 'Хорошая рабочая смена. Команда держит темп!';
    var bonus = evalRes ? evalRes.bonus : 0;
    if (bonus > 0) {
      s.money += bonus;
      net += bonus;
      CS.State.save();
    }

    // Сотрудник дня (MVP) — по вкладу в компанию
    var mvp = null;
    (s.crew || []).forEach(function (c) {
      var sc = (c.earnedCompany || 0) + (c.earnedPersonal || 0) * 2;
      if (!mvp || sc > ((mvp.earnedCompany || 0) + (mvp.earnedPersonal || 0) * 2)) mvp = c;
    });

    // Состояние парка техники
    var eqTotal = s.equipment.length;
    var eqBroken = s.equipment.filter(function (e) { return e.defects && e.defects.length > 0; }).length;
    var eqReady = eqTotal - eqBroken;
    var eqPct = eqTotal > 0 ? Math.round((eqReady / eqTotal) * 100) : 100;

    // Прогресс к ближайшей крупной цели (Офис СЕО 40 000 € или следующий склад)
    var seoGoalUah = 40000 * (CS.UAH_PER_EUR || 45);
    var goalPct = Math.max(0, Math.min(100, Math.round((s.money / seoGoalUah) * 100)));

    var html = '<div class="day-summary-head">' +
      '<div class="ds-top-grid">' +
        '<div class="ds-grade-badge ds-grade-' + grade + '"><div class="ds-grade-letter">' + grade + '</div><div class="ds-grade-lbl">РАНГИ</div></div>' +
        '<div>' +
          '<div class="day-summary-title">🌙 Итоги смены MOVIE SOLUTIONS — День ' + s.day + ' (' + CS.WEEKDAYS[(s.day - 1) % 7] + ')</div>' +
          '<div class="day-summary-sub">' + verdict + '</div>' +
        '</div>' +
      '</div>' +
    '</div>';

    html += '<div class="day-summary-scroll">';

    // 4 KPI-карточки смены
    html += '<div class="ds-kpi-row">' +
      '<div class="ds-kpi-card">📋 Заказы / Качество<b class="' + (successRate >= 65 ? 'pos' : 'neg') + '">' + s.completedOrdersToday + ' / ' + totalOrd + ' (' + successRate + '%)</b></div>' +
      '<div class="ds-kpi-card">📦 Принято возвратов<b style="color:#38bdf8">' + (s.returnsProcessedToday || 0) + ' шт.</b></div>' +
      '<div class="ds-kpi-card">🎥 Исправность парка<b style="color:' + (eqPct >= 85 ? '#4ade80' : '#fb923c') + '">' + eqReady + '/' + eqTotal + ' (' + eqPct + '%)</b></div>' +
      '<div class="ds-kpi-card">⭐ Репутация<b style="color:#fde047">' + starsHtml(s.reputation) + '</b></div>' +
    '</div>';

    // Сотрудник дня (MVP)
    if (mvp) {
      html += '<div class="ds-mvp-card">' +
        '<div><b>🏆 Сотрудник дня (MVP): ' + mvp.icon + ' ' + mvp.name + '</b> — <span style="color:#cbd5e1">' + mvp.roleTitle + '</span></div>' +
        '<div style="color:#4ade80;font-weight:bold">Вклад: ' + fmtMoney((mvp.earnedCompany || 0) + (mvp.earnedPersonal || 0)) + '</div>' +
      '</div>';
    }

    // Финансовая таблица
    html += '<table class="finance-table">';
    html += '<tr><td>Аренда (Starwagen / Тесты / Павильон / Карьера)</td><td class="num pos">+' + fmtMoney(f.rentalIncome) + '</td></tr>';
    if (f.salesIncome > 0) html += '<tr><td>Продажи Кузьменко (Красножон)</td><td class="num pos">+' + fmtMoney(f.salesIncome) + '</td></tr>';
    if (f.unloadIncome > 0) html += '<tr><td>Разгрузка возвратов</td><td class="num pos">+' + fmtMoney(f.unloadIncome) + '</td></tr>';
    if (f.compensationIncome + f.printerIncome > 0) html += '<tr><td>Компенсации, премии, Codex + 3D-принтер</td><td class="num pos">+' + fmtMoney(f.compensationIncome + f.printerIncome) + '</td></tr>';
    if (bonus > 0) html += '<tr><td>🏆 Премия руководства за ранг ' + grade + '</td><td class="num pos">+' + fmtMoney(bonus) + '</td></tr>';
    html += '<tr><td>Аренда базы + свет/дизель</td><td class="num neg">-' + fmtMoney(f.rentExpense + f.electricityExpense) + '</td></tr>';
    html += '<tr><td>Зарплаты персонала (' + CS.State.getTotalStaffCount() + ' чел., PRO: ' + CS.State.getProServiceCount() + ')</td><td class="num neg">-' + fmtMoneyDual(f.salaryExpense) + '</td></tr>';
    if (f.partsExpense + f.penalties > 0) html += '<tr><td>Запчасти PRO Service + штрафы</td><td class="num neg">-' + fmtMoney(f.partsExpense + f.penalties) + '</td></tr>';
    if (f.purchasesExpense > 0) html += '<tr><td>Закупки техники, отделов и найм</td><td class="num neg">-' + fmtMoney(f.purchasesExpense) + '</td></tr>';
    html += '<tr><td><b>Чистый итог дня</b></td><td class="num ' + (net >= 0 ? 'pos' : 'neg') + '">' + (net >= 0 ? '+' : '') + fmtMoneyDual(net) + '</td></tr>';
    html += '<tr><td><b>Текущий капитал</b></td><td class="num" style="color:#facc15">' + fmtMoneyDual(s.money) + '</td></tr></table>';

    // Мини-график прибыли за последние 7 дней
    var hist = (s.dayHistory || []).slice(0, 7).reverse();
    if (hist.length > 0) {
      var maxAbs = 1;
      hist.forEach(function (h) { var a = Math.abs(h.net || 0); if (a > maxAbs) maxAbs = a; });
      html += '<div class="ds-chart-wrap"><div style="font-size:11px;color:#cbd5e1;display:flex;justify-content:space-between"><span>📈 Динамика прибыли (последние ' + hist.length + ' дн.)</span><span style="color:#94a3b8">Пик: ' + fmtMoney(maxAbs) + '</span></div><div class="ds-chart-bars">';
      hist.forEach(function (h) {
        var hPct = Math.max(12, Math.round((Math.abs(h.net || 0) / maxAbs) * 100));
        var col = (h.net || 0) >= 0 ? '#4ade80' : '#ef4444';
        html += '<div class="ds-bar-col" title="День ' + h.day + ': ' + ((h.net || 0) >= 0 ? '+' : '') + fmtMoney(h.net || 0) + '">' +
          '<div class="ds-bar-fill" style="height:' + hPct + '%;background:' + col + '"></div>' +
          '<div class="ds-bar-lbl">Д' + h.day + '</div>' +
        '</div>';
      });
      html += '</div></div>';
    }

    // Прогресс к Офису СЕО (40 000 €)
    html += '<div class="ds-chart-wrap">' +
      '<div style="font-size:11px;display:flex;justify-content:space-between"><span>🏆 Путь к Офису СЕО (40 000 € / ' + fmtMoney(seoGoalUah) + ')</span><b style="color:#fde047">' + goalPct + '%</b></div>' +
      '<div class="ds-progress-bar"><div class="ds-progress-fill" style="width:' + goalPct + '%"></div></div>' +
    '</div>';

    // Прогноз и совет на завтра
    var nextWeekday = CS.WEEKDAYS[s.day % 7];
    var tip = eqBroken > 12
      ? '🔧 На складе ' + eqBroken + ' ед. с дефектами — проверьте PRO Service и мойку с утра!'
      : (s.isScratchMode && CS.State.isScratchMode()
        ? '🏗️ Режим «С нуля»: вкладывайте прибыль в отделы сервиса и новые стеллажи!'
        : '☀️ Завтра (' + nextWeekday + ') ожидается плотный поток съёмок — зарядите батареи V/B-Mount на 100%!');
    html += '<div class="ds-forecast">📅 <b>Прогноз на День ' + (s.day + 1) + ' (' + nextWeekday + '):</b> ' + tip + '</div>';

    html += '</div>';
    html += '<button class="px-btn green day-summary-cta" id="btn-start-next-day">☀️ Начать День ' + (s.day + 1) + '</button>';

    $('day-summary-window').innerHTML = html;
    $('day-summary-modal').classList.remove('hidden');
    $('btn-start-next-day').addEventListener('click', function () {
      $('day-summary-modal').classList.add('hidden');
      CS.Orders.nextDay(); renderHud();
    });
  }

  var userHidTouchControls = false;

  function syncOrientationAndTouch() {
    var isPortrait = window.innerHeight > window.innerWidth;
    if (document.body) document.body.classList.toggle('is-portrait', isPortrait);
    var mob = $('mobile-controls');
    if (!mob || userHidTouchControls) return;
    var settingsTouch = (CS.State && CS.State.getSettings) ? !!CS.State.getSettings().touchControls : false;
    var isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0 || window.innerWidth <= 860 || (isPortrait && window.innerWidth <= 1024);
    if (isTouch || settingsTouch) mob.classList.add('visible');
  }

  function setupMobileControls() {
    syncOrientationAndTouch();
    window.addEventListener('resize', syncOrientationAndTouch);
    window.addEventListener('orientationchange', function () {
      syncOrientationAndTouch();
      setTimeout(syncOrientationAndTouch, 140);
    });

    var dirMap = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    document.querySelectorAll('.dpad-btn[data-dir]').forEach(function (btn) {
      var d = dirMap[btn.dataset.dir];
      var start = function (e) { e.preventDefault(); btn.classList.add('active'); CS.Player.setTouchMove(d[0], d[1]); };
      var stop = function (e) { e.preventDefault(); btn.classList.remove('active'); CS.Player.setTouchMove(0, 0); };
      btn.addEventListener('touchstart', start, { passive: false });
      btn.addEventListener('touchend', stop, { passive: false });
      btn.addEventListener('touchcancel', stop, { passive: false });
      btn.addEventListener('mousedown', start);
      btn.addEventListener('mouseup', stop);
      btn.addEventListener('mouseleave', stop);
    });

    var actBtn = $('mob-action-e');
    var actDown = function (e) { e.preventDefault(); CS.Player.triggerTouchActionDown(); };
    var actUp = function (e) { e.preventDefault(); CS.Player.triggerTouchActionUp(); };
    actBtn.addEventListener('touchstart', actDown, { passive: false });
    actBtn.addEventListener('touchend', actUp, { passive: false });
    actBtn.addEventListener('touchcancel', actUp, { passive: false });
    actBtn.addEventListener('mousedown', actDown);
    actBtn.addEventListener('mouseup', actUp);

    $('mob-action-f').addEventListener('click', function () { CS.Player.triggerCartUnload(); });
    $('mob-action-tab').addEventListener('click', function () { CS.UI.toggleTablet(); });
  }

  CS.UI = {
    init: function () {
      $('btn-tablet').addEventListener('click', function () { CS.Audio.unlock(); CS.UI.toggleTablet(); });
      if ($('btn-hud-treasury')) {
        $('btn-hud-treasury').addEventListener('click', function (ev) {
          if (ev) ev.stopPropagation();
          CS.Audio.unlock();
          var res = CS.State.contributePersonalToTreasury('ALL');
          toast(res.msg, res.ok ? 'success' : 'warn');
          renderHud();
        });
      }
      if ($('btn-vitya-yell')) $('btn-vitya-yell').addEventListener('click', function () { CS.Audio.unlock(); CS.NPC && CS.NPC.triggerVityaHurry(true); renderHud(); });
      $('btn-sound').addEventListener('click', function () {
        var on = CS.Audio.toggle();
        $('btn-sound').textContent = on ? '🔊' : '🔇';
        CS.State && CS.State.saveSettings && CS.State.saveSettings({ soundEnabled: on });
      });
      $('btn-speed').addEventListener('click', function () {
        CS.Audio.click();
        var s = CS.State.data;
        var opts = CS.SPEED_OPTIONS || [0.5, 1, 1.5, 2, 3, 5];
        var idx = opts.indexOf(s.speedMultiplier);
        s.speedMultiplier = opts[(idx + 1) % opts.length];
        $('btn-speed').textContent = s.speedMultiplier + 'x';
        toast('⏱️ Скорость игры: ' + s.speedMultiplier + 'x', 'info');
      });
      if ($('btn-pause')) {
        $('btn-pause').addEventListener('click', function () {
          CS.Audio.click();
          if (tabletOpen) return;
          CS.State.data.paused = !CS.State.data.paused;
          renderHud();
        });
      }
      if ($('btn-auto-hero')) {
        $('btn-auto-hero').addEventListener('click', function () {
          CS.Audio.unlock();
          CS.State.toggleActiveCrewAuto();
          renderHud();
        });
      }
      if ($('btn-zoom-out')) {
        $('btn-zoom-out').addEventListener('click', function () {
          CS.Audio.click();
          CS.Renderer && CS.Renderer.adjustZoom(-0.15);
          renderHud();
        });
      }
      if ($('btn-zoom-in')) {
        $('btn-zoom-in').addEventListener('click', function () {
          CS.Audio.click();
          CS.Renderer && CS.Renderer.adjustZoom(0.15);
          renderHud();
        });
      }
      if ($('btn-zoom-reset')) {
        $('btn-zoom-reset').addEventListener('click', function () {
          CS.Audio.click();
          CS.Renderer && CS.Renderer.setZoom(1.0);
          renderHud();
        });
      }
      if ($('btn-collapse-left')) {
        $('btn-collapse-left').addEventListener('click', function () {
          CS.Audio.click();
          var c = CS.State.data.uiCollapsed || (CS.State.data.uiCollapsed = {});
          c.orders = !c.orders;
          renderHud();
        });
      }
      if ($('btn-collapse-right')) {
        $('btn-collapse-right').addEventListener('click', function () {
          CS.Audio.click();
          var c = CS.State.data.uiCollapsed || (CS.State.data.uiCollapsed = {});
          c.topRight = !c.topRight;
          renderHud();
        });
      }
      if ($('btn-collapse-bottom')) {
        $('btn-collapse-bottom').addEventListener('click', function () {
          CS.Audio.click();
          var c = CS.State.data.uiCollapsed || (CS.State.data.uiCollapsed = {});
          c.bottom = !c.bottom;
          renderHud();
        });
      }
      var openRadioHandler = function (ev) {
        if (ev) ev.stopPropagation();
        CS.Audio.unlock();
        CS.Audio.click();
        CS.UI.openRadioChat();
      };
      if ($('btn-radio')) $('btn-radio').addEventListener('click', openRadioHandler);
      if ($('radio-pill-btn')) $('radio-pill-btn').addEventListener('click', openRadioHandler);
      var radioModal = $('radio-modal');
      if (radioModal) {
        radioModal.addEventListener('click', function (ev) {
          if (ev.target === radioModal) CS.UI.closeRadioChat();
        });
      }
      if ($('btn-night-mode')) {
        $('btn-night-mode').addEventListener('click', function () {
          var on = CS.State.toggleNightShiftMode();
          toast(on ? '🌙 Режим с ночными сменами Лёши ВКЛЮЧЁН (18:00–08:00)' : '☀️ Режим БЕЗ ночных смен: в 18:00 сразу завершение дня!', 'info');
          renderHud();
        });
      }
      if ($('btn-skip-summary')) {
        $('btn-skip-summary').addEventListener('click', function () {
          var skipOn = CS.State.toggleSkipDaySummary();
          toast(
            skipOn
              ? '⏭ Режим «Без итогов дня» ВКЛЮЧЁН — смены переходят бесшовно без отчётного окна!'
              : '📊 Окно «Итоги дня» снова включено после каждой смены.',
            'info'
          );
          renderHud();
        });
      }

      // Безотказный делегированный обработчик (touch + click) на баннере выгрузки возврата 1AC!
      var retBox = $('return-offer-banner');
      if (retBox) {
        var lastRetTapTs = 0;
        var handleRetBannerAction = function (ev) {
          var btn = ev.target && ev.target.closest ? ev.target.closest('[data-ret-choice]') : null;
          if (!btn) return;
          var now = Date.now();
          if (now - lastRetTapTs < 280) return;
          lastRetTapTs = now;
          ev.preventDefault();
          ev.stopPropagation();
          CS.Audio.unlock();
          var ch = btn.getAttribute('data-ret-choice');
          CS.Orders.chooseReturnUnload(ch);
          lastReturnOfferId = '';
          CS.UI.closeSocialMenu();
          renderHud();
        };
        retBox.addEventListener('touchend', handleRetBannerAction, { passive: false });
        retBox.addEventListener('click', handleRetBannerAction);
      }

      if ($('btn-open-minimap')) {
        $('btn-open-minimap').addEventListener('click', function () {
          CS.Audio.unlock();
          CS.UI.toggleMinimap();
        });
      }
      if ($('btn-close-minimap')) {
        $('btn-close-minimap').addEventListener('click', function () { CS.UI.closeMinimap(); });
      }
      var mmModal = $('minimap-modal');
      if (mmModal) {
        mmModal.addEventListener('click', function (ev) {
          if (ev.target === mmModal) CS.UI.closeMinimap();
        });
      }
      var mmCan = $('minimap-canvas');
      if (mmCan) {
        mmCan.addEventListener('click', function (ev) {
          var rect = mmCan.getBoundingClientRect();
          var rx = (ev.clientX - rect.left) / rect.width;
          var ry = (ev.clientY - rect.top) / rect.height;
          var tx = Math.max(1, Math.min(CS.Map.W - 2, Math.floor(rx * CS.Map.W)));
          var ty = Math.max(2, Math.min(CS.Map.H - 2, Math.floor(ry * CS.Map.H)));
          CS.UI.closeMinimap();
          if (CS.LayoutEdit && CS.LayoutEdit.active) {
            CS.LayoutEdit.focusPoint(tx, ty);
          } else if (CS.Player && CS.Player.walkToTile) {
            CS.Player.walkToTile(tx, ty);
            toast('🗺️ Идём в выбранную точку склада...', 'info');
          }
        });
      }
      if ($('btn-layout-edit')) {
        $('btn-layout-edit').addEventListener('click', function () {
          CS.Audio.unlock();
          CS.LayoutEdit && CS.LayoutEdit.toggle();
        });
      }
      if ($('btn-open-ceo')) $('btn-open-ceo').addEventListener('click', function () { CS.Audio.unlock(); CS.Audio.click(); CS.Menu && CS.Menu.openCeo(); });
      if ($('btn-open-mp')) $('btn-open-mp').addEventListener('click', function () { CS.Audio.unlock(); CS.Audio.click(); CS.Menu && CS.Menu.openMultiplayer(); });
      if ($('btn-open-main-menu')) $('btn-open-main-menu').addEventListener('click', function () { CS.Audio.click(); CS.Menu && (CS.Menu.openPause ? CS.Menu.openPause() : CS.Menu.show(false)); });
      if ($('btn-audio-settings')) {
        $('btn-audio-settings').addEventListener('click', function (ev) {
          if (ev) ev.stopPropagation();
          CS.Audio.unlock();
          CS.Audio.click();
          var dr = $('hud-more-drawer');
          if (dr) dr.classList.add('hidden');
          if ($('btn-hud-more')) $('btn-hud-more').classList.remove('active-drawer');
          if (CS.Menu && CS.Menu.openSettings) CS.Menu.openSettings();
        });
      }
      if ($('btn-hud-more')) {
        $('btn-hud-more').addEventListener('click', function (ev) {
          if (ev) ev.stopPropagation();
          CS.Audio.unlock();
          CS.Audio.click();
          var dr = $('hud-more-drawer');
          if (dr) {
            var isHidden = dr.classList.toggle('hidden');
            $('btn-hud-more').classList.toggle('active-drawer', !isHidden);
            if (!isHidden && $('btn-sound') && CS.Audio && CS.Audio.isEnabled) {
              $('btn-sound').textContent = CS.Audio.isEnabled() ? '🔊' : '🔇';
            }
          }
        });
        document.addEventListener('click', function (ev) {
          var dr = $('hud-more-drawer');
          if (!dr || dr.classList.contains('hidden')) return;
          var panel = $('hud-top-right');
          if (panel && ev.target && panel.contains(ev.target)) return;
          dr.classList.add('hidden');
          if ($('btn-hud-more')) $('btn-hud-more').classList.remove('active-drawer');
        });
      }
      if ($('btn-skip-night')) {
        $('btn-skip-night').addEventListener('click', function () {
          CS.Audio.unlock();
          CS.Audio.click();
          CS.Orders && CS.Orders.skipNightShift && CS.Orders.skipNightShift();
          renderHud();
        });
      }
      if ($('btn-currency-toggle')) {
        $('btn-currency-toggle').addEventListener('click', function () {
          CS.Audio.click();
          var s = CS.State.data;
          if (!s) return;
          s.currencyMode = (s.currencyMode === 'EUR') ? 'UAH' : 'EUR';
          CS.State.save();
          toast('💱 Основная валюта интерфейса: ' + (s.currencyMode === 'EUR' ? 'Евро (€, 1 € = 45 ₴)' : 'Гривна (₴)'), 'info');
          renderHud();
          if (tabletOpen) renderTabletBody();
        });
      }
      $('btn-touch-toggle').addEventListener('click', function () {
        CS.Audio.click();
        var vis = $('mobile-controls').classList.toggle('visible');
        userHidTouchControls = !vis;
      });
      $('btn-skip-tut').addEventListener('click', function () { CS.Audio.click(); CS.State.data.tutorialDone = true; renderHud(); });
      $('btn-close-tablet').addEventListener('click', function () { CS.UI.closeTablet(); });
      var tabletModalEl = $('tablet-modal');
      if (tabletModalEl) {
        tabletModalEl.addEventListener('click', function (ev) {
          if (ev.target === tabletModalEl) CS.UI.closeTablet();
        });
      }

      // Клик/тап по однострочной панели уведомлений сверху -> открывает окно истории уведомлений!
      var toastBar = $('toast-bar');
      if (toastBar) {
        toastBar.addEventListener('click', function (ev) {
          ev.stopPropagation();
          CS.Audio.unlock();
          CS.UI.openNotifHistory();
        });
      }
      var notifModal = $('notif-modal');
      if (notifModal) {
        notifModal.addEventListener('click', function (ev) {
          if (ev.target === notifModal) CS.UI.closeNotifHistory();
        });
      }
      updateToastCounter();
      document.querySelectorAll('#tablet-window .tab-btn').forEach(function (btn) {
        btn.addEventListener('click', function () { CS.Audio.click(); activeTab = btn.dataset.tab; renderTabletBody(); });
      });
      setupMobileControls();
      buildCrewSwitcher();
      renderHud();
    },

    isTabletOpen: function () {
      var rp = $('rack-picker-modal');
      var cc = $('client-checklist-modal');
      var nm = $('notif-modal');
      var mm = $('minimap-modal');
      var gd = $('game-dialog-modal');
      return tabletOpen ||
        (rp && !rp.classList.contains('hidden')) ||
        (cc && !cc.classList.contains('hidden')) ||
        (nm && !nm.classList.contains('hidden')) ||
        (mm && !mm.classList.contains('hidden')) ||
        (gd && !gd.classList.contains('hidden'));
    },
    openMinimap: function () {
      var m = $('minimap-modal');
      var c = $('minimap-canvas');
      if (!m || !c) return;
      m.classList.remove('hidden');
      if (CS.Renderer && CS.Renderer.renderMinimap) CS.Renderer.renderMinimap(c);
      CS.Audio.click();
    },
    closeMinimap: function () {
      var m = $('minimap-modal');
      if (!m || m.classList.contains('hidden')) return;
      m.classList.add('hidden');
      CS.Audio.click();
    },
    toggleMinimap: function () {
      var m = $('minimap-modal');
      if (m && !m.classList.contains('hidden')) this.closeMinimap();
      else this.openMinimap();
    },
    handleHardwareBack: function () {
      // 1. Закрываем любые открытые всплывающие окна/панели в игре
      var mm = $('minimap-modal');
      if (mm && !mm.classList.contains('hidden')) { this.closeMinimap(); return 'HANDLED'; }
      var nm = $('notif-modal');
      if (nm && !nm.classList.contains('hidden')) { this.closeNotifHistory(); return 'HANDLED'; }
      var rm = $('radio-modal');
      if (rm && !rm.classList.contains('hidden')) { this.closeRadioChat(); return 'HANDLED'; }
      var rp = $('rack-picker-modal');
      if (rp && !rp.classList.contains('hidden')) { this.closeRackPicker(); return 'HANDLED'; }
      var cc = $('client-checklist-modal');
      if (cc && !cc.classList.contains('hidden')) { this.closeClientChecklist(); return 'HANDLED'; }
      if (tabletOpen) { this.closeTablet(); return 'HANDLED'; }
      if (CS.LayoutEdit && CS.LayoutEdit.active) { CS.LayoutEdit.close(); return 'HANDLED'; }
      if (CS.Mode1AC && CS.Mode1AC.isActive && CS.Mode1AC.isActive()) { CS.Mode1AC.exit(); return 'HANDLED'; }
      if (CS.Menu && CS.Menu.closeSubModals && CS.Menu.closeSubModals()) { return 'HANDLED'; }
      if (socialMenuCrewId) { this.closeSocialMenu(); return 'HANDLED'; }
      var dr = $('hud-more-drawer');
      if (dr && !dr.classList.contains('hidden')) {
        dr.classList.add('hidden');
        if ($('btn-hud-more')) $('btn-hud-more').classList.remove('active-drawer');
        return 'HANDLED';
      }
      // 2. Если мы в игре — открываем Меню паузы, а не выкидываем из приложения!
      if (CS.Menu && CS.Menu.isMenuOpen && !CS.Menu.isMenuOpen()) {
        if (CS.Menu.openPause) CS.Menu.openPause();
        else CS.Menu.show(false);
        return 'HANDLED';
      }
      // 2b. Если открыто Меню паузы (главный экран) — «Назад» продолжает игру
      if (CS.Menu && CS.Menu.isPauseMode && CS.Menu.isPauseMode()) {
        CS.Menu.hide();
        return 'HANDLED';
      }
      // 3. Если уже в Главном меню — повторное нажатие «Назад» за 2.5 сек выходит из приложения
      var now = Date.now();
      if (now - lastBackPressTs < 2500) {
        return 'EXIT_ALLOWED';
      }
      lastBackPressTs = now;
      toast('Нажмите «Назад» ещё раз для выхода из игры', 'info');
      return 'HANDLED';
    },
    openNotifHistory: function () {
      var modal = $('notif-modal');
      if (!modal) return;
      unreadNotifs = 0;
      updateToastCounter();
      renderNotifHistoryModal();
      modal.classList.remove('hidden');
      CS.Audio.click();
    },
    closeNotifHistory: function () {
      var modal = $('notif-modal');
      if (!modal || modal.classList.contains('hidden')) return;
      modal.classList.add('hidden');
      CS.Audio.click();
    },
    openTablet: function (tabName) {
      if (tabName) activeTab = tabName;
      tabletOpen = true; CS.State.data.paused = true;
      $('tablet-modal').classList.remove('hidden'); renderTabletBody();
    },
    closeTablet: function () {
      if (!tabletOpen) return;
      tabletOpen = false; CS.State.data.paused = false;
      $('tablet-modal').classList.add('hidden'); CS.Audio.click();
    },
    toggleTablet: function () { if (tabletOpen) this.closeTablet(); else this.openTablet(); },

    openSocialMenu: function (crewId) {
      var s = CS.State.data;
      var target = CS.State.getCrewById(crewId);
      var act = CS.State.getActiveActor();
      var bar = $('social-action-bar');
      if (!bar || !target || !act || target.id === act.id) return;
      socialMenuCrewId = crewId;
      bar.classList.remove('hidden');

      var def = CS.CREW_ROSTER.find(function (r) { return r.id === target.id; }) || {};
      var html = '<div class="social-bar-head">' +
        '<span>' + target.icon + ' ' + target.name + ' <span style="color:#94a3b8;font-weight:normal">(' + target.roleTitle + ')</span></span>' +
        '<button class="px-btn" id="btn-social-close" style="padding:1px 6px;font-size:10px">✕</button></div>';
      if (def.habitText) html += '<div class="social-bar-habit">🚶 ' + def.habitText + '</div>';
      html += '<div class="social-bar-btns">' +
        '<button class="px-btn green" id="btn-social-switch">🎮 Играть за ' + target.name + '</button>' +
        '<button class="px-btn accent" id="btn-social-talk">💬 Поговорить</button>' +
        '<button class="px-btn" id="btn-social-smoke">🚬 Курилка (+30%)</button>' +
        '<button class="px-btn" id="btn-social-h5">🤝 Подбодрить</button>' +
        (target.id === 'krasnozhon' && target.carryingId ? '<button class="px-btn danger" id="btn-social-scare">💪 Отобрать технику</button>' : '') +
        '</div>';
      bar.innerHTML = html;

      var closeBar = function () {
        socialMenuCrewId = null;
        bar.classList.add('hidden');
      };
      $('btn-social-close').addEventListener('click', closeBar);
      $('btn-social-switch').addEventListener('click', function () {
        CS.State.switchActiveCrew(target.id);
        lastSwitcherActiveId = null;
        closeBar();
        renderHud();
      });
      $('btn-social-talk').addEventListener('click', function () {
        CS.NPC && CS.NPC.talkWithCrew(act, target, false);
        closeBar();
      });
      $('btn-social-smoke').addEventListener('click', function () {
        CS.NPC && CS.NPC.inviteToSmokeBreak(act, target.id, true);
        closeBar();
      });
      $('btn-social-h5').addEventListener('click', function () {
        CS.NPC && CS.NPC.highFiveCrew(act, target);
        closeBar();
      });
      if ($('btn-social-scare')) {
        $('btn-social-scare').addEventListener('click', function () {
          CS.NPC && CS.NPC.scareKrasnozhon(act);
          closeBar();
        });
      }
    },

    openKuzmenkoMenu: function () {
      var s = CS.State.data;
      var kb = s && s.kuzmenkoBoss;
      var act = CS.State.getActiveActor();
      var bar = $('social-action-bar');
      if (!bar || !kb || !kb.present || !act) return;
      socialMenuCrewId = 'kuzmenko_boss';
      bar.classList.remove('hidden');

      var curPct = (act.salaryRaiseLevel || 0) * 15;
      var html = '<div class="social-bar-head">' +
        '<span>👑 Кузьменко <span style="color:#fde047;font-weight:normal">(Главный над всеми • MOVIE SOLUTIONS)</span></span>' +
        '<button type="button" class="px-btn" id="btn-kuz-close" style="padding:1px 6px;font-size:10px">✕</button></div>';
      html += '<div class="social-bar-habit">«Сергію Я не Розумію! · Ти шо дикий? · Де відправка?» • Вы: <b>' + act.name + '</b> (+' + curPct + '% ЗП)</div>';
      html += '<div class="social-bar-btns">' +
        '<button type="button" class="px-btn accent" id="btn-kuz-talk">💬 Поговорить с шефом</button>' +
        '<button type="button" class="px-btn green" id="btn-kuz-raise"' + (kb.raiseAskedToday ? ' disabled' : '') + '>' +
          (kb.raiseAskedToday ? '✓ Повышение уже обсуждали' : '💸 Потребовать повышения зарплаты (+15% + премия!)') +
        '</button>' +
        '</div>';
      bar.innerHTML = html;

      var closeBar = function () {
        socialMenuCrewId = null;
        bar.classList.add('hidden');
      };
      $('btn-kuz-close').addEventListener('click', closeBar);
      $('btn-kuz-talk').addEventListener('click', function () {
        CS.NPC && CS.NPC.talkToKuzmenko(act);
        closeBar();
        renderHud();
      });
      $('btn-kuz-raise').addEventListener('click', function () {
        CS.NPC && CS.NPC.demandRaiseFromKuzmenko(act);
        closeBar();
        renderHud();
      });
    },

    closeSocialMenu: function () {
      socialMenuCrewId = null;
      var bar = $('social-action-bar');
      if (bar) bar.classList.add('hidden');
    },

    // Контакт выдающего/игрока с конкретным 1AC / клиентом — просмотр точного списка нужной техники!
    openClientChecklist: function (orderId) {
      var s = CS.State.data;
      var modal = $('client-checklist-modal');
      var win = $('client-checklist-window');
      if (!s || !modal || !win) return;
      var ord = s.orders.find(function (o) { return o.id === orderId; });
      if (!ord || (ord.status !== 'ACTIVE' && ord.status !== 'TESTING_WAIT')) {
        modal.classList.add('hidden');
        return;
      }

      var carryEq = CS.Player && CS.Player.carryingId ? CS.State.getEquipmentById(CS.Player.carryingId) : null;
      var remMin = Math.max(0, Math.round(ord.deadlineMin - s.timeMin));
      var neededLeft = ord.requirements.filter(function (r) { return !r.fulfilled; }).length;

      function findWhereItemIs(catalogId) {
        var eq = s.equipment.find(function (e) {
          return e.catalogId === catalogId && e.status !== CS.STATUS.RENTED && e.status !== CS.STATUS.TESTING && e.defects.length === 0;
        }) || s.equipment.find(function (e) {
          return e.catalogId === catalogId && e.status !== CS.STATUS.RENTED;
        });
        if (!eq) return 'Нет свободной (сейчас на смене)';
        if (eq.status === CS.STATUS.CARRIED) return 'У кого-то в руках';
        if (eq.status === CS.STATUS.CART) return 'На тележке Magliner';
        var st = eq.stationId ? CS.Map.getStation(eq.stationId) : null;
        var stName = st ? st.name : ('Склад №' + (CS.CATEGORIES[eq.category] ? CS.CATEGORIES[eq.category].warehouse : 1));
        var tag = eq.defects.length > 0 ? '⚠️ требует ремонт/мойку' : (eq.prepped ? '✓ проверено' : 'нужен преп');
        return stName + ' (' + tag + ')';
      }

      var html = '<div class="day-summary-head">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
          '<div class="day-summary-title">📋 ' + ord.client.name + ' — ' + ord.title + '</div>' +
          '<button type="button" class="px-btn danger" id="btn-close-client-chk" style="padding:3px 8px">✕</button>' +
        '</div>' +
        '<div class="day-summary-sub">📍 ' + ord.targetLabel + ' • Выдано: <b class="pos">' + ord.deliveredIds.length + '/' + ord.requirements.length + '</b> • Осталось: <b>' + remMin + ' мин</b> • Оплата: <b style="color:#facc15">' + fmtMoneyDual(ord.basePay) + '</b></div>' +
        '<div style="font-size:11.5px;color:#bae6fd;background:#0f172a;padding:5px 8px;border:1px solid #334155">💬 «Привіт! Мені на зміну ще залишилось зібрати <b>' + neededLeft + ' поз.</b> — ось точний список:»</div>' +
      '</div>';

      html += '<div class="client-req-list">';
      ord.requirements.forEach(function (req) {
        var catDef = CS.CATALOG_MAP[req.catalogId];
        var cat = catDef ? CS.CATEGORIES[catDef.category] : null;
        var icon = cat ? cat.icon : '📦';
        var locTxt = req.fulfilled ? 'Уже выдано клиенту ✓' : ('📍 Где взять: ' + findWhereItemIs(req.catalogId));
        html += '<div class="client-req-row' + (req.fulfilled ? ' done' : '') + '">' +
          '<div style="display:flex;align-items:center;gap:8px">' + equipThumbHtml(req.catalogId, 28, 24) +
          '<div><div><b>' + req.name + '</b></div><div class="client-req-loc">' + locTxt + '</div></div></div>' +
          '<span class="badge ' + (req.fulfilled ? 'ok' : 'warn') + '">' + (req.fulfilled ? '✅ ВЫДАНО' : '⏳ НУЖНО') + '</span>' +
          '</div>';
      });
      html += '</div>';

      var canDeliverHeld = carryEq && ord.requirements.some(function (r) { return !r.fulfilled && r.catalogId === carryEq.catalogId; });
      html += '<div style="display:flex;gap:8px;flex-wrap:wrap;flex-shrink:0">';
      if (canDeliverHeld) {
        html += '<button type="button" class="px-btn green" id="btn-deliver-to-1ac" style="flex:1">📦 Выдать ' + carryEq.shortName + ' этому 1AC сейчас!</button>';
      }
      html += '<button type="button" class="px-btn accent" id="btn-ok-client-chk" style="flex:1">👍 Понял, пошёл собирать!</button>';
      html += '</div>';

      win.innerHTML = html;
      modal.classList.remove('hidden');

      var closeFn = function () { modal.classList.add('hidden'); };
      $('btn-close-client-chk').addEventListener('click', closeFn);
      $('btn-ok-client-chk').addEventListener('click', closeFn);
      if ($('btn-deliver-to-1ac') && carryEq) {
        $('btn-deliver-to-1ac').addEventListener('click', function () {
          var res = CS.Orders.deliverItem(carryEq, ord.clientPos.x, ord.clientPos.y - 12, ord.targetStationId, s.activeCrewId);
          if (res.ok) {
            CS.Player.carryingId = null;
            var act = CS.State.getActiveActor();
            if (act) act.carryingId = null;
            CS.UI.openClientChecklist(ord.id);
            renderHud();
          } else {
            toast(res.msg, 'warn');
          }
        });
      }
    },

    closeClientChecklist: function () {
      var modal = $('client-checklist-modal');
      if (modal) modal.classList.add('hidden');
    },

    // Интерактивное окно Кейтеринга возле Павильона: покупка еды за ₴ + общение с продавщицей Олей за ₴!
    openCateringModal: function () {
      var s = CS.State.data;
      var modal = $('client-checklist-modal');
      var win = $('client-checklist-window');
      if (!s || !modal || !win) return;
      var vendor = s.cateringVendor || { name: 'Оля (Кейтеринг)', chatCooldown: 0, chatsToday: 0 };
      var menu = CS.CATERING_MENU || [];
      var cdSec = Math.ceil(vendor.chatCooldown || 0);

      var html = '<div class="day-summary-head">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
          '<div class="day-summary-title">🍽️ Кейтеринг у Павильона — Продавщица Оля</div>' +
          '<button type="button" class="px-btn danger" id="btn-close-catering" style="padding:3px 8px">✕</button>' +
        '</div>' +
        '<div class="day-summary-sub">Касса: <b style="color:#4ade80">' + fmtMoneyDual(s.money) + '</b> • Разговоров сегодня: <b>' + (vendor.chatsToday || 0) + '</b></div>' +
        '<div style="font-size:11.5px;color:#bbf7d0;background:#0f172a;padding:6px 8px;border:1px solid #10b981">' +
          '👩‍🍳 <b>Оля:</b> «Привіт! Свіженька їжа для команди MOVIE SOLUTIONS! А якщо забіжиш потеревенити чи допомогти — поділюсь чайовими від знімальної групи!»' +
        '</div>' +
      '</div>';

      html += '<div style="margin:8px 0">' +
        '<button type="button" class="px-btn green" id="btn-catering-chat" style="width:100%;padding:8px 10px;font-size:12px"' + (cdSec > 0 ? ' disabled' : '') + '>' +
          (cdSec > 0
            ? ('💬 Оля занята заказом (' + cdSec + 'с до следующего разговора)')
            : '💬 Пообщаться с продавщицей Олей (+450…1 200 ₴!)') +
        '</button>' +
      '</div>';

      html += '<div class="client-req-list">';
      menu.forEach(function (item) {
        var canAfford = s.money >= item.price;
        html += '<div class="client-req-row">' +
          '<div style="display:flex;align-items:center;gap:8px">' +
            '<span style="font-size:20px">' + item.icon + '</span>' +
            '<div><div><b>' + item.name + '</b></div><div class="client-req-loc">' + item.desc + '</div></div>' +
          '</div>' +
          '<button type="button" class="px-btn ' + (canAfford ? 'accent' : '') + ' btn-buy-catering" data-item-id="' + item.id + '"' + (canAfford ? '' : ' disabled') + '>' +
            item.price + ' ₴</button>' +
        '</div>';
      });
      html += '</div>';

      win.innerHTML = html;
      modal.classList.remove('hidden');

      $('btn-close-catering').addEventListener('click', function () {
        modal.classList.add('hidden');
      });
      var chatBtn = $('btn-catering-chat');
      if (chatBtn) {
        chatBtn.addEventListener('click', function () {
          var res = CS.State.chatWithCateringVendor(s.activeCrewId);
          toast(res.msg, res.ok ? 'success' : 'warn');
          renderHud();
          CS.UI.openCateringModal();
        });
      }
      win.querySelectorAll('.btn-buy-catering').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var res = CS.State.buyCateringFood(btn.dataset.itemId, s.activeCrewId);
          toast(res.msg, res.ok ? 'success' : 'danger');
          renderHud();
          CS.UI.openCateringModal();
        });
      });
      if (CS.I18n && CS.I18n.applyToDom) CS.I18n.applyToDom(win);
    },

    // Интерактивная панель выгрузки при нажатии на 1AC на разгрузке (или [E] рядом с ним!)
    openReturnOfferBar: function () {
      var s = CS.State.data;
      var bar = $('social-action-bar');
      var ra = s && s.returnArrival;
      if (!bar || !ra || ra.phase !== 'OFFERING') return;

      socialMenuCrewId = 'return_1ac';
      bar.classList.remove('hidden');
      var pay = ra.offerMoney || (ra.ret.itemIds.length * 600);
      bar.innerHTML =
        '<div class="social-bar-head">' +
          '<span>🚐 ' + ra.actor.name + ' <span style="color:#4ade80;font-weight:normal">(Возврат заказа: ' + ra.ret.itemIds.length + ' поз.)</span></span>' +
          '<button type="button" class="px-btn" id="btn-retbar-close" style="padding:1px 6px;font-size:10px">✕</button>' +
        '</div>' +
        '<div class="social-bar-habit">💬 «Привіт! Давай ти вивантажиш кейси за <b>+' + fmtMoney(pay) + ' (' + toEur(pay) + ' €)</b> собі в кишеню, чи я сам?»</div>' +
        '<div class="social-bar-btns">' +
          '<button type="button" class="px-btn green" id="btn-retbar-player">💰 Давай выгружу (+' + fmtMoney(pay) + ')</button>' +
          '<button type="button" class="px-btn" id="btn-retbar-self">🔧 1AC сам (0 ₴)</button>' +
        '</div>';

      var closeBar = function () {
        socialMenuCrewId = null;
        bar.classList.add('hidden');
      };
      $('btn-retbar-close').addEventListener('click', closeBar);
      $('btn-retbar-player').addEventListener('click', function () {
        CS.Audio.unlock();
        CS.Orders.chooseReturnUnload('PLAYER');
        lastReturnOfferId = '';
        closeBar();
        renderHud();
      });
      $('btn-retbar-self').addEventListener('click', function () {
        CS.Audio.unlock();
        CS.Orders.chooseReturnUnload('SELF');
        lastReturnOfferId = '';
        closeBar();
        renderHud();
      });
    },

    // Окно выбора конкретной камеры / оптики / техники со стеллажа (когда на полке 2+ разных моделей!)
    openRackPicker: function (stationId) {
      var s = CS.State.data;
      var modal = $('rack-picker-modal');
      var win = $('rack-picker-window');
      var st = CS.Map && CS.Map.getStation(stationId);
      if (!s || !modal || !win || !st) return;

      var items = CS.State.getItemsOnStation(stationId).filter(function (e) {
        return e.status !== CS.STATUS.CARRIED && e.status !== CS.STATUS.RENTED && e.status !== CS.STATUS.TESTING;
      });
      if (items.length === 0) {
        modal.classList.add('hidden');
        return;
      }

      // Собираем какие модели прямо сейчас нужны в активных заказах (и у Кузьменко!)
      var neededMap = {};
      s.orders.forEach(function (o) {
        if (o.status !== 'ACTIVE' && o.status !== 'TESTING_WAIT') return;
        o.requirements.forEach(function (r) {
          if (!r.fulfilled) neededMap[r.catalogId] = (neededMap[r.catalogId] || 0) + 1;
        });
      });
      if (s.kuzmenkoOrder && s.activeCrewId === 'krasnozhon') {
        neededMap[s.kuzmenkoOrder.catalogId] = (neededMap[s.kuzmenkoOrder.catalogId] || 0) + 1;
      }

      // Группируем по catalogId
      var groupsMap = {};
      var groups = [];
      items.forEach(function (eq) {
        if (!groupsMap[eq.catalogId]) {
          groupsMap[eq.catalogId] = { catalogId: eq.catalogId, items: [], needed: neededMap[eq.catalogId] || 0 };
          groups.push(groupsMap[eq.catalogId]);
        }
        groupsMap[eq.catalogId].items.push(eq);
      });

      // Сортируем: сначала нужные в заказ, потом по алфавиту
      groups.sort(function (a, b) {
        if (b.needed !== a.needed) return b.needed - a.needed;
        var na = (CS.CATALOG_MAP[a.catalogId] && CS.CATALOG_MAP[a.catalogId].name) || a.catalogId;
        var nb = (CS.CATALOG_MAP[b.catalogId] && CS.CATALOG_MAP[b.catalogId].name) || b.catalogId;
        return na.localeCompare(nb);
      });

      var html = '<div class="day-summary-head">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
          '<div class="day-summary-title">📦 ' + st.name + '</div>' +
          '<button type="button" class="px-btn danger" id="btn-close-rack-picker" style="padding:3px 8px">✕</button>' +
        '</div>' +
        '<div class="day-summary-sub">Выберите, какую именно модель взять (' + items.length + ' шт. / ' + groups.length + ' моделей):</div>' +
      '</div>';

      html += '<div class="rack-picker-list">';
      groups.forEach(function (g) {
        var def = CS.CATALOG_MAP[g.catalogId] || g.items[0];
        var cat = CS.CATEGORIES[def.category] || { icon: '📦', name: '' };
        var preppedCnt = g.items.filter(function (e) { return e.prepped && e.defects.length === 0; }).length;
        var defectCnt = g.items.filter(function (e) { return e.defects.length > 0; }).length;
        var statusBits = [];
        if (preppedCnt > 0) statusBits.push('<span style="color:#4ade80">✓ Проверено: ' + preppedCnt + '</span>');
        if (g.items.length - preppedCnt - defectCnt > 0) statusBits.push('Без препа: ' + (g.items.length - preppedCnt - defectCnt));
        if (defectCnt > 0) statusBits.push('<span style="color:#f87171">⚠️ Дефект: ' + defectCnt + '</span>');
        if (def.rentPrice) statusBits.push(fmtMoney(def.rentPrice) + '/см');

        html += '<div class="rack-pick-row' + (g.needed > 0 ? ' needed' : '') + '" data-pick-cat="' + g.catalogId + '">' +
          '<div class="rack-pick-info" style="display:flex;align-items:center;gap:8px">' +
            equipThumbHtml(g.catalogId, 34, 30) +
            '<div><div class="rack-pick-name">' + def.name + ' <span style="color:#facc15">×' + g.items.length + '</span>' +
              (g.needed > 0 ? ' <span class="badge ok" style="margin-left:4px">🔥 В ЗАКАЗ (' + g.needed + ')</span>' : '') +
            '</div>' +
            '<div class="rack-pick-meta">' + statusBits.join(' • ') + '</div></div>' +
          '</div>' +
          '<button type="button" class="px-btn ' + (g.needed > 0 ? 'green' : 'accent') + '" data-pick-cat="' + g.catalogId + '" style="flex-shrink:0">✋ Взять</button>' +
        '</div>';
      });
      html += '</div>';

      win.innerHTML = html;
      modal.classList.remove('hidden');

      var closeFn = function () { modal.classList.add('hidden'); };
      $('btn-close-rack-picker').addEventListener('click', closeFn);

      win.querySelectorAll('.rack-pick-row').forEach(function (row) {
        row.addEventListener('click', function () {
          var cid = row.getAttribute('data-pick-cat');
          var grp = groupsMap[cid];
          if (!grp || grp.items.length === 0) return;
          // Берём лучшую из выбранной модели (проверенная и без дефектов в приоритете)
          var chosen = grp.items.find(function (e) { return e.prepped && e.defects.length === 0 && (e.charge === null || e.charge >= 80); })
            || grp.items.find(function (e) { return e.defects.length === 0; })
            || grp.items[0];
          if (chosen && CS.Player && CS.Player.takeSpecificEquipment) {
            CS.Player.takeSpecificEquipment(chosen, st);
          }
          closeFn();
          renderHud();
        });
      });
    },

    closeRackPicker: function () {
      var modal = $('rack-picker-modal');
      if (modal) modal.classList.add('hidden');
    },

    renderLayoutEditBar: function () {
      var bar = $('layout-edit-bar');
      var s = CS.State && CS.State.data;
      var le = CS.LayoutEdit;
      if (!bar || !s || !le) return;
      if (!le.active) {
        bar.classList.add('hidden');
        document.body && document.body.classList.remove('layout-editing');
        return;
      }
      bar.classList.remove('hidden');
      document.body && document.body.classList.add('layout-editing');

      var selSt = le.selectedStationId ? CS.Map.getStation(le.selectedStationId) : null;
      var uw = s.unlockedWarehouses || {};
      var newRackCost = CS.State.getNewRackCost ? CS.State.getNewRackCost() : (CS.NEW_RACK_COST || 14000);

      var html = '<div class="le-head">' +
        '<div class="le-title">🏗️ Планировка склада • Баланс: <span style="color:#4ade80">' + fmtMoney(s.money) + '</span></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
          '<button type="button" class="px-btn ' + (le.mode === 'NEW_RACK' ? 'green' : 'accent') + '" id="btn-le-new-rack"' + (s.money >= newRackCost ? '' : ' disabled') + '>' +
            (le.mode === 'NEW_RACK' ? '📍 Тапните по полу' : ('➕ Новый стеллаж (' + fmtMoney(newRackCost) + ')')) +
          '</button>' +
          '<button type="button" class="px-btn" id="btn-le-reset" title="Вернуть все базовые стеллажи на стандартные места">🔄 Сброс</button>' +
          '<button type="button" class="px-btn green" id="btn-le-done">✅ Готово</button>' +
        '</div>' +
      '</div>';

      if (le.mode === 'NEW_RACK') {
        html += '<div class="le-hint" style="color:#86efac">📍 Выберите свободное место (4×1) в любом открытом складе. Тяните карту или WASD для прокрутки!</div>';
      } else if (selSt) {
        var isUpgRack = CS.Map.isRackUpgradeable && CS.Map.isRackUpgradeable(selSt);
        var curItems = CS.State.getItemsOnStation(selSt.id).length;
        var curLvl = selSt.level || 1;
        var maxLvl = CS.RACK_MAX_LEVEL || 4;
        var upgCost = isUpgRack ? CS.State.getRackUpgradeCost(selSt.id) : 0;
        var capInfo = isUpgRack
          ? (' • Ур. <b>' + curLvl + '/' + maxLvl + '</b> • Занято: <b>' + curItems + '/' + selSt.capacity + '</b>')
          : (selSt.capacity > 0 ? (' • Занято: <b>' + curItems + '/' + selSt.capacity + '</b>') : '');
        html += '<div class="le-row" style="justify-content:space-between;background:#1e293b;padding:5px 7px;border:1px solid #334155">' +
          '<div style="font-size:11.5px"><b style="color:#fde047">' + (isUpgRack ? '📦 ' : '🛠️ ') + escHtml(selSt.name) + '</b> • Размер: <b>' + selSt.tw + '×' + (selSt.th || 1) + '</b>' + capInfo +
            '<div class="le-hint">Зажмите и перетащите объект пальцем или тапните по свободному полу!</div>' +
          '</div>' +
          '<div class="le-row">' +
            (isUpgRack
              ? (curLvl < maxLvl
                  ? ('<button type="button" class="px-btn green" id="btn-le-upg"' + (s.money >= upgCost ? '' : ' disabled') + '>⬆️ Увеличить +1 тайл/+40 (' + fmtMoney(upgCost) + ')</button>')
                  : '<span class="badge ok">МАКС. УРОВЕНЬ ★4</span>')
              : '<span class="badge info">ПЕРЕМЕЩАЕМЫЙ ОБЪЕКТ</span>') +
            (selSt.isCustomRack
              ? '<button type="button" class="px-btn danger" id="btn-le-sell">🗑️ Продать</button>'
              : '') +
          '</div>' +
        '</div>';

        if (selSt.type === 'RACK') {
          var catOpts = '<option value="ANY"' + (selSt.category === 'ANY' ? ' selected' : '') + '>📦 Универсальный (Любое)</option>';
          Object.keys(CS.CATEGORIES).forEach(function (ck) {
            var c = CS.CATEGORIES[ck];
            catOpts += '<option value="' + ck + '"' + (selSt.category === ck ? ' selected' : '') + '>' + c.icon + ' ' + c.name + '</option>';
          });
          html += '<div class="le-row"><span class="le-hint">🏷️ Назначение стеллажа:</span><select id="sel-le-cat" class="le-select">' + catOpts + '</select></div>';
        }
      } else {
        html += '<div class="le-hint">👆 Тапните или зажмите любой стеллаж (голубой) или стол/зарядку/стенд (фиолетовый), чтобы переставить! В обычной игре тоже можно зажать объект на 0.5 сек и сразу перетащить.</div>';
      }

      // Быстрая полоса докупки и перехода к новым складам №4, №5, №6
      html += '<div class="le-row" style="border-top:1px dashed #334155;padding-top:5px">';
      html += '<span class="le-hint">🏢 Склады:</span>';
      html += '<button type="button" class="px-btn" data-le-focus="main">📍 Основной (1–3)</button>';
      (CS.EXTRA_WAREHOUSES || []).forEach(function (w) {
        if (uw[w.id]) {
          html += '<button type="button" class="px-btn accent" data-le-focus="' + w.id + '">📍 ' + w.shortName + ' ✓</button>';
        } else {
          html += '<button type="button" class="px-btn ' + (s.money >= w.price ? 'green' : '') + '" data-le-buywh="' + w.id + '">🔒 ' + w.shortName + ' (' + fmtMoney(w.price) + ')</button>';
        }
      });
      html += '</div>';

      bar.innerHTML = html;

      var doneBtn = $('btn-le-done');
      if (doneBtn) doneBtn.addEventListener('click', function () { le.close(); });
      var resetBtn = $('btn-le-reset');
      if (resetBtn) {
        resetBtn.addEventListener('click', function () {
          CS.UI.showConfirm(
            '🏗️ Сбросить расстановку стеллажей?',
            'Вернуть все базовые стеллажи на стандартные места? Вся техника и уровни сохранятся.',
            function () {
              var resR = CS.State.resetRackLayout();
              toast(resR.msg, resR.ok ? 'success' : 'warn');
              le.selectedStationId = null;
              CS.UI.renderLayoutEditBar();
            },
            { confirmText: '✓ Сбросить', cancelText: 'Отмена', danger: true }
          );
        });
      }
      var sellBtn = $('btn-le-sell');
      if (sellBtn && selSt) {
        sellBtn.addEventListener('click', function () {
          var resS = CS.State.deleteCustomRack(selSt.id);
          toast(resS.msg, resS.ok ? 'success' : 'warn');
          if (resS.ok) le.selectedStationId = null;
          CS.UI.renderLayoutEditBar();
          renderHud();
        });
      }
      var newBtn = $('btn-le-new-rack');
      if (newBtn) {
        newBtn.addEventListener('click', function () {
          CS.Audio.click();
          le.mode = (le.mode === 'NEW_RACK') ? 'SELECT' : 'NEW_RACK';
          CS.UI.renderLayoutEditBar();
        });
      }
      var upgBtn = $('btn-le-upg');
      if (upgBtn && selSt) {
        upgBtn.addEventListener('click', function () {
          var res = CS.State.upgradeRack(selSt.id);
          toast(res.msg, res.ok ? 'success' : 'warn');
          CS.UI.renderLayoutEditBar();
          renderHud();
        });
      }
      var catSel = $('sel-le-cat');
      if (catSel && selSt) {
        catSel.addEventListener('change', function () {
          var res = CS.State.setRackCategory(selSt.id, catSel.value);
          toast(res.msg, res.ok ? 'success' : 'warn');
          CS.UI.renderLayoutEditBar();
        });
      }
      bar.querySelectorAll('[data-le-focus]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          CS.Audio.click();
          var target = btn.getAttribute('data-le-focus');
          if (target === 'main') le.focusPoint(28, 10);
          else le.focusWarehouse(target);
        });
      });
      bar.querySelectorAll('[data-le-buywh]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var wid = btn.getAttribute('data-le-buywh');
          var res = CS.State.buyWarehouseExpansion(wid);
          toast(res.msg, res.ok ? 'success' : 'warn');
          if (res.ok) le.focusWarehouse(wid);
          CS.UI.renderLayoutEditBar();
          renderHud();
        });
      });
    },

    render1ACPanel: function () {
      var panel = $('panel-1ac');
      var s = CS.State && CS.State.data;
      if (!panel || !s || !CS.Mode1AC) return;
      var st = CS.Mode1AC.getState();
      if (!st || !st.active) {
        panel.classList.add('hidden');
        last1ACHash = '';
        return;
      }
      panel.classList.remove('hidden');

      var t = st.currentTask;
      var pct = Math.min(100, Math.round((st.elapsedMin / Math.max(1, st.durationMin)) * 100));
      var hrsStr = (st.elapsedMin / 60).toFixed(1) + ' / ' + (st.durationMin / 60).toFixed(0) + 'ч';
      var estPay = Math.round(st.basePay * (0.75 + (st.quality / 100) * 0.35) + st.bonusEarned * 0.5);
      var whIncome = s.todayFinance ? Math.round((s.todayFinance.rentalIncome || 0) + (s.todayFinance.salesIncome || 0) + (s.todayFinance.unloadIncome || 0)) : 0;

      var hash = [
        st.shiftRunning ? 1 : 0,
        st.starId || '',
        Math.floor(st.elapsedMin / 5),
        st.tasksDone,
        st.quality,
        st.bonusEarned,
        Math.floor(whIncome / 500),
        t ? (t.id + ':' + (t.focusActive ? 1 : 0) + ':' + Math.ceil(t.timer)) : 'none',
      ].join('|');

      if (hash === last1ACHash) return;
      last1ACHash = hash;

      var html = '<div class="p1ac-head">' +
        '<span>🎬 РЕЖИМ 1AC — Павильон MOVIE SOLUTIONS</span>' +
        '<div style="display:flex;gap:5px;align-items:center">' +
          '<span class="badge ok">🤖 Склад сам: +' + fmtMoney(whIncome) + '</span>' +
          '<button type="button" class="px-btn" id="btn-1ac-exit" style="padding:2px 7px;font-size:11px">📦 На склад</button>' +
        '</div>' +
      '</div>';

      if (!st.shiftRunning) {
        html += '<div class="p1ac-meta"><span>Выберите артиста в Павильоне и отработайте <b>8-часовую смену</b> помощником оператора 1AC!</span>' +
          '<span style="color:#4ade80;font-weight:bold">Ставка: ~' + fmtMoney(st.basePay) + '</span></div>';
        html += '<div class="p1ac-stars">';
        (s.celebrities || []).slice(0, 6).forEach(function (cel) {
          html += '<button type="button" class="px-btn accent" data-start-clip="' + cel.id + '">🎬 ' + cel.name + '</button>';
        });
        html += '<button type="button" class="px-btn green" data-start-clip="">🎲 Любой клип (8ч = ' + fmtMoney(st.basePay) + ')</button>';
        html += '</div>';
        if (st.clipsCompleted > 0) {
          html += '<div style="font-size:10.5px;color:#cbd5e1">🏆 Снято клипов: <b>' + st.clipsCompleted + '</b> • Всего заработано 1AC: <b style="color:#4ade80">' + fmtMoney(st.totalEarned) + '</b></div>';
        }
      } else {
        html += '<div class="p1ac-meta">' +
          '<span>🎵 Клип <b>' + escHtml(st.clipTitle) + '</b> (' + escHtml(st.starName) + ')</span>' +
          '<span>⏱️ <b>' + hrsStr + '</b> • Качество: <b style="color:' + (st.quality >= 80 ? '#4ade80' : '#facc15') + '">' + st.quality + '%</b> • Гонорар: <b style="color:#4ade80">~' + fmtMoney(estPay) + '</b></span>' +
        '</div>';
        html += '<div class="p1ac-progress"><div class="p1ac-progress-fill" style="width:' + pct + '%"></div></div>';

        if (t) {
          html += '<div class="p1ac-task-box">';
          html += '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:11.5px">' +
            '<b style="color:#fde047">' + t.icon + ' ' + escHtml(t.title) + '</b>' +
            '<span class="badge ' + (t.timer < 8 ? 'bad' : 'warn') + '">' + Math.ceil(t.timer) + 'с</span>' +
          '</div>';
          html += '<div style="font-size:10.5px;color:#cbd5e1">' + escHtml(t.desc) + '</div>';
          if (t.isFocusMinigame && t.focusActive) {
            html += '<div class="focus-track">' +
              '<div class="focus-zone" style="left:' + Math.round(t.zoneStart * 100) + '%;width:' + Math.round(t.zoneWidth * 100) + '%"></div>' +
              '<div class="focus-cursor" id="focus-cursor-1ac" style="left:' + (t.focusPos * 100).toFixed(1) + '%"></div>' +
            '</div>';
            html += '<button type="button" class="px-btn green" id="btn-1ac-catch-focus" style="width:100%">🎯 ЗАФИКСИРОВАТЬ ФОКУС [E / Тап]!</button>';
          } else {
            html += '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
              '<button type="button" class="px-btn green" id="btn-1ac-do-task" style="flex:1">' + t.icon + ' Подойти / Выполнить [E]</button>' +
              '<button type="button" class="px-btn" id="btn-1ac-finish-early" style="font-size:10.5px">🏁 Сдать смену</button>' +
            '</div>';
          }
          html += '</div>';
        } else {
          html += '<div class="p1ac-meta"><span style="color:#86efac">🎬 Идёт дубль... готовим следующую сцену! (Выполнено задач: ' + st.tasksDone + ')</span>' +
            '<button type="button" class="px-btn" id="btn-1ac-finish-early" style="padding:2px 7px;font-size:10.5px">🏁 Завершить и забрать гонорар</button></div>';
        }
      }

      panel.innerHTML = html;

      var exitBtn = $('btn-1ac-exit');
      if (exitBtn) exitBtn.addEventListener('click', function () { CS.Mode1AC.exit(); });
      panel.querySelectorAll('[data-start-clip]').forEach(function (b) {
        b.addEventListener('click', function () {
          CS.Audio.unlock();
          CS.Mode1AC.startClipShift(b.getAttribute('data-start-clip') || null);
          last1ACHash = '';
          CS.UI.render1ACPanel();
        });
      });
      var doBtn = $('btn-1ac-do-task');
      if (doBtn) doBtn.addEventListener('click', function () { CS.Mode1AC.triggerAction(); });
      var catchBtn = $('btn-1ac-catch-focus');
      if (catchBtn) catchBtn.addEventListener('click', function () { CS.Mode1AC.catchFocusRing(); });
      var finBtn = $('btn-1ac-finish-early');
      if (finBtn) finBtn.addEventListener('click', function () {
        CS.Mode1AC.finishShiftEarly();
        last1ACHash = '';
        CS.UI.render1ACPanel();
        renderHud();
      });
    },

    // Внутриигровые диалоги подтверждения и ввода (полностью заменяют системные confirm/prompt с file://)
    showConfirm: function (title, message, onConfirm, opts) {
      var modal = $('game-dialog-modal');
      var win = $('game-dialog-window');
      if (!modal || !win) return;
      opts = opts || {};
      var okTxt = opts.confirmText || '✓ Подтвердить';
      var cancelTxt = opts.cancelText || 'Отмена';
      var okCls = opts.danger ? 'danger' : 'green';
      win.innerHTML =
        '<div class="game-dialog-title">' + title + '</div>' +
        '<div class="game-dialog-msg">' + message + '</div>' +
        '<div class="game-dialog-btns">' +
          '<button type="button" class="px-btn" id="btn-gdlg-cancel">' + cancelTxt + '</button>' +
          '<button type="button" class="px-btn ' + okCls + '" id="btn-gdlg-ok">' + okTxt + '</button>' +
        '</div>';
      modal.classList.remove('hidden');
      var closeFn = function () { modal.classList.add('hidden'); };
      $('btn-gdlg-cancel').addEventListener('click', function () { CS.Audio && CS.Audio.click(); closeFn(); });
      $('btn-gdlg-ok').addEventListener('click', function () {
        CS.Audio && CS.Audio.click();
        closeFn();
        if (typeof onConfirm === 'function') onConfirm();
      });
    },

    showPrompt: function (title, message, defaultValue, onSubmit, opts) {
      var modal = $('game-dialog-modal');
      var win = $('game-dialog-window');
      if (!modal || !win) return;
      opts = opts || {};
      var okTxt = opts.confirmText || '✓ Применить';
      var cancelTxt = opts.cancelText || 'Закрыть';
      var readOnly = !!opts.readOnly;
      win.innerHTML =
        '<div class="game-dialog-title">' + title + '</div>' +
        '<div class="game-dialog-msg">' + message + '</div>' +
        '<textarea class="game-dialog-input" id="gdlg-textarea"' + (readOnly ? ' readonly' : '') + '></textarea>' +
        '<div class="game-dialog-btns">' +
          '<button type="button" class="px-btn" id="btn-gdlg-cancel">' + cancelTxt + '</button>' +
          (readOnly ? '' : '<button type="button" class="px-btn green" id="btn-gdlg-ok">' + okTxt + '</button>') +
        '</div>';
      var ta = $('gdlg-textarea');
      if (ta) {
        ta.value = defaultValue || '';
        setTimeout(function () { ta.focus(); if (readOnly) ta.select(); }, 30);
      }
      modal.classList.remove('hidden');
      var closeFn = function () { modal.classList.add('hidden'); };
      $('btn-gdlg-cancel').addEventListener('click', function () { CS.Audio && CS.Audio.click(); closeFn(); });
      var okBtn = $('btn-gdlg-ok');
      if (okBtn) {
        okBtn.addEventListener('click', function () {
          var val = ta ? ta.value : '';
          CS.Audio && CS.Audio.click();
          closeFn();
          if (typeof onSubmit === 'function') onSubmit(val);
        });
      }
    },

    closeGameDialog: function () {
      var modal = $('game-dialog-modal');
      if (modal) modal.classList.add('hidden');
    },

    openRadioChat: function () {
      var modal = $('radio-modal');
      if (!modal) return;
      radioUnreadCount = 0;
      this.renderRadioModal();
      modal.classList.remove('hidden');
      renderRadioFeed(CS.State && CS.State.data);
    },

    closeRadioChat: function () {
      var modal = $('radio-modal');
      if (modal) modal.classList.add('hidden');
    },

    renderRadioModal: function () {
      var win = $('radio-window');
      var s = CS.State && CS.State.data;
      if (!win || !s) return;
      var logs = s.radioLog || [];
      var html = '<div class="day-summary-head" style="display:flex;justify-content:space-between;align-items:center;gap:8px">' +
        '<div class="day-summary-title">📻 MOVIE SOLUTIONS Чат складу (' + logs.length + ')</div>' +
        '<button type="button" class="px-btn danger" id="btn-close-radio-modal" style="padding:3px 8px">✕ Закрыть</button>' +
      '</div><div class="day-summary-scroll" style="display:flex;flex-direction:column;gap:5px">';
      if (logs.length === 0) {
        html += '<div style="color:#94a3b8;font-size:12px;padding:10px">Сообщений в чате пока нет.</div>';
      } else {
        logs.forEach(function (m) {
          html += '<div class="radio-msg ' + (m.level || 'info') + '" style="padding:5px 7px;background:#111827;border:1px solid #334155">' +
            '<span class="radio-time">' + escHtml(m.time) + '</span> ' +
            '<span class="radio-sender">' + escHtml(m.sender) + ':</span> ' +
            '<span>' + escHtml(m.text) + '</span></div>';
        });
      }
      html += '</div>';
      win.innerHTML = html;
      var cb = $('btn-close-radio-modal');
      if (cb) cb.addEventListener('click', function () { CS.UI.closeRadioChat(); });
    },

    renderHud: renderHud,
    forceRefreshHud: function () {
      lastCompactOrdersHash = '';
      lastSwitcherActiveId = null;
      lastRadioHash = '';
      buildCrewSwitcher();
      renderHud();
      if (tabletOpen) renderTabletBody();
    },
    showDaySummary: showDaySummary,
    toast: toast,
    update: function (dt) {
      // Плавное 60 FPS движение бегунка фокуса ARRI Hi-5 без перерисовки DOM!
      if (CS.Mode1AC && CS.Mode1AC.isActive && CS.Mode1AC.isActive()) {
        var st1 = CS.Mode1AC.getState();
        var curEl = $('focus-cursor-1ac');
        if (curEl && st1 && st1.currentTask && st1.currentTask.focusActive) {
          curEl.style.left = (st1.currentTask.focusPos * 100).toFixed(1) + '%';
        }
      }
      hudSyncTimer -= dt;
      if (hudSyncTimer <= 0) {
        hudSyncTimer = 0.14;
        renderHud();
        // Автоматически скрываем панель общения, если отошли далеко от коллеги или Кузьменко/1AC ушёл
        if (socialMenuCrewId && CS.State && CS.State.data) {
          if (socialMenuCrewId === 'return_1ac') {
            var raChk = CS.State.data.returnArrival;
            if (!raChk || raChk.phase !== 'OFFERING') this.closeSocialMenu();
          } else if (socialMenuCrewId === 'kuzmenko_boss') {
            var kbChk = CS.State.data.kuzmenkoBoss;
            if (!kbChk || !kbChk.present || Math.hypot(CS.Player.x - kbChk.x, CS.Player.y - kbChk.y) > 95) {
              this.closeSocialMenu();
            }
          } else {
            var tgt = CS.State.getCrewById(socialMenuCrewId);
            if (!tgt || Math.hypot(CS.Player.x - tgt.x, CS.Player.y - tgt.y) > 76) {
              this.closeSocialMenu();
            }
          }
        }
      }
      ceoRefreshTimer -= dt;
      if (ceoRefreshTimer <= 0) {
        ceoRefreshTimer = 0.75;
        if (CS.Menu && CS.Menu.refreshCeoIfOpen) CS.Menu.refreshCeoIfOpen();
      }
    },
  };
})(window.CinemaSim);
