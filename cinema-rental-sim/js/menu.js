// ============================================================
// СОВРЕМЕННОЕ ГЛАВНОЕ МЕНЮ И МЕНЮ ПАУЗЫ (STANDARD GAME FLOW)
// TITLE ↔ NEW_GAME / LOAD_GAME / SETTINGS ↔ PLAYING ↔ PAUSE ↔ SAVE_GAME
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var introAnimId = null;
  var introStartTs = 0;

  // Режим: 'TITLE' (титульный экран) | 'PAUSE' (пауза поверх живого склада) | 'PLAYING' (активная игра)
  var menuMode = 'TITLE';
  // Подэкран правой сцены: 'HOME' | 'NEW_GAME' | 'LOAD_GAME' | 'SAVE_GAME' | 'SETTINGS'
  var menuView = 'HOME';
  var sessionActive = false;
  var focusedNavIdx = 0;

  // Состояние экрана «Новая игра»
  var newGameMode = 'full'; // 'full' | 'scratch'
  var newGameNights = true;
  var newGameSlotId = 'slot_1';

  var mpTab = 'wifi'; // wifi | bt | internet

  function $(id) { return document.getElementById(id); }

  function fmtMoney(uah) {
    var val = Math.round(uah || 0);
    var eur = Math.floor(val / (CS.UAH_PER_EUR || 45));
    var s = CS.State && CS.State.data;
    if (s && s.currencyMode === 'EUR') {
      return eur.toLocaleString('ru-RU') + ' € (' + val.toLocaleString('ru-RU') + ' ₴)';
    }
    return val.toLocaleString('ru-RU') + ' ₴ (' + eur.toLocaleString('ru-RU') + ' €)';
  }

  function formatClock(min) {
    var m = Math.max(0, Math.floor(min || 540));
    var hh = Math.floor(m / 60) % 24;
    var mm = m % 60;
    return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
  }

  function slotModeLabel(sl) {
    if (!sl) return '';
    if (sl.ceoWarehouse) return 'СЕО: ' + sl.ceoWarehouse;
    return sl.startMode === 'scratch' ? 'С нуля (Стартап)' : 'Полный склад MOVIE SOLUTIONS';
  }

  function tr(str) {
    return (CS.I18n && CS.I18n.t) ? CS.I18n.t(str) : str;
  }

  // ==================== ЧИСТАЯ ЛОГИКА СОСТАВА ПУНКТОВ МЕНЮ (ТЕСТИРУЕМАЯ) ====================
  function buildNavItems(mode, hasSave, latestSave) {
    if (mode === 'PAUSE') {
      return [
        { id: 'resume',     label: tr('Продолжить игру'),      kbd: 'Esc', primary: true },
        { id: 'save_game',  label: tr('Сохранить игру'),       activeView: 'SAVE_GAME' },
        { id: 'load_game',  label: tr('Загрузить игру'),       activeView: 'LOAD_GAME' },
        { id: 'settings',   label: tr('Настройки'),            activeView: 'SETTINGS' },
        { id: 'mp',         label: tr('Кооператив') },
        { id: 'divider_1',  divider: true },
        { id: 'exit_title', label: tr('Выйти в главное меню'), danger: true },
      ];
    }

    var items = [];
    if (hasSave && latestSave) {
      var dayWord = (CS.I18n && CS.I18n.isEnglish && CS.I18n.isEnglish()) ? 'Day' : 'День';
      items.push({
        id: 'continue',
        label: tr('Продолжить'),
        meta: dayWord + ' ' + latestSave.day + ' · ' + Math.round(latestSave.money || 0).toLocaleString('ru-RU') + ' ₴ · ' + tr(slotModeLabel(latestSave)),
        primary: true,
      });
    }
    items.push({
      id: 'new_game',
      label: tr('Новая игра'),
      activeView: 'NEW_GAME',
      primary: !hasSave,
    });
    items.push({
      id: 'load_game',
      label: tr('Загрузить игру'),
      meta: hasSave ? '' : tr('Нет сохранений · Импорт JSON'),
      activeView: 'LOAD_GAME',
    });
    items.push({
      id: 'mp',
      label: tr('Кооператив'),
    });
    items.push({
      id: 'settings',
      label: tr('Настройки'),
      activeView: 'SETTINGS',
    });
    return items;
  }

  // ==================== АНИМИРОВАННЫЙ ФОН ТИТУЛЬНОГО ЭКРАНА ====================
  function startMenuCanvasAnim() {
    var c = $('menu-bg-canvas');
    if (!c) return;
    var g = c.getContext('2d');
    introStartTs = performance.now();

    function draw(ts) {
      if (menuMode !== 'TITLE') {
        introAnimId = null;
        return;
      }
      var w = Math.max(320, Math.floor(window.innerWidth / 3));
      var h = Math.max(180, Math.floor(window.innerHeight / 3));
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
      g.imageSmoothingEnabled = false;
      var t = (ts - introStartTs) / 1000;

      // Ночное небо Киева
      var grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#070b15');
      grad.addColorStop(0.55, '#131d33');
      grad.addColorStop(1, '#1e2536');
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);

      // Звёзды
      for (var s = 0; s < 36; s++) {
        var sx = (s * 73 + 17) % w;
        var sy = (s * 31 + 9) % Math.floor(h * 0.5);
        var tw = Math.sin(t * 2.5 + s) > 0.25 ? 0.9 : 0.3;
        g.fillStyle = 'rgba(255,250,225,' + tw + ')';
        g.fillRect(sx, sy, 1, 1);
      }

      // Горизонт Киева и база MOVIE SOLUTIONS RENTAL справа
      var horizon = Math.floor(h * 0.68);
      g.fillStyle = '#0e1424';
      g.fillRect(0, horizon - 26, w, 26);

      var px = Math.floor(w * 0.54);
      g.fillStyle = '#1b2438';
      g.fillRect(px, horizon - 46, 108, 46);
      g.fillStyle = '#f59e0b';
      g.fillRect(px + 6, horizon - 40, 96, 3);
      for (var wx = 0; wx < 6; wx++) {
        g.fillStyle = (Math.sin(t * 1.2 + wx) > -0.75) ? '#fde68a' : '#334155';
        g.fillRect(px + 8 + wx * 16, horizon - 28, 10, 8);
      }

      // Прожектор кинопавильона
      g.fillStyle = 'rgba(245, 158, 11, 0.08)';
      g.beginPath();
      g.moveTo(px + 54, horizon - 46);
      g.lineTo(px + 14 + Math.sin(t * 0.65) * 34, 0);
      g.lineTo(px + 54 + Math.sin(t * 0.65) * 34, 0);
      g.closePath();
      g.fill();

      // Дорога и разметка
      g.fillStyle = '#1f2532';
      g.fillRect(0, horizon, w, h - horizon);
      g.fillStyle = '#f59e0b';
      var dashShift = Math.floor(t * 44) % 24;
      for (var dx = -24; dx < w + 24; dx += 24) {
        g.fillRect(dx - dashShift, horizon + 12, 12, 2);
      }

      // Проезжающий камерваген Starwagen
      var vanX = ((t * 44) % (w + 130)) - 95;
      var vanY = horizon - 18 + (Math.sin(t * 20) > 0 ? 0 : 1);
      var vspr = CS.Sprites && CS.Sprites.get('van_grip');
      if (vspr) {
        g.drawImage(vspr, Math.round(vanX), Math.round(vanY));
      } else {
        g.fillStyle = '#e2e8f0';
        g.fillRect(Math.round(vanX), Math.round(vanY + 8), 64, 20);
        g.fillStyle = '#f59e0b';
        g.fillRect(Math.round(vanX), Math.round(vanY + 20), 64, 3);
      }
      g.fillStyle = 'rgba(254, 240, 138, 0.24)';
      g.beginPath();
      g.moveTo(vanX + 82, vanY + 22);
      g.lineTo(vanX + 138, vanY + 8);
      g.lineTo(vanX + 138, vanY + 34);
      g.closePath();
      g.fill();

      introAnimId = requestAnimationFrame(draw);
    }

    if (introAnimId) cancelAnimationFrame(introAnimId);
    introAnimId = requestAnimationFrame(draw);
  }

  function stopMenuCanvasAnim() {
    if (introAnimId) {
      cancelAnimationFrame(introAnimId);
      introAnimId = null;
    }
  }

  // ==================== ЗАПУСК / ЗАГРУЗКА / СОХРАНЕНИЕ ИГРЫ ====================
  function resetActiveOverlaysForNewSession() {
    if (CS.LayoutEdit) {
      CS.LayoutEdit.cancelQuickDrag && CS.LayoutEdit.cancelQuickDrag(false);
      if (CS.LayoutEdit.active) CS.LayoutEdit.close();
    }
    if (CS.Mode1AC && CS.Mode1AC.isActive && CS.Mode1AC.isActive()) CS.Mode1AC.exit();
    if (CS.UI) {
      CS.UI.closeTablet && CS.UI.closeTablet();
      CS.UI.closeRadioChat && CS.UI.closeRadioChat();
      CS.UI.closeNotifHistory && CS.UI.closeNotifHistory();
      CS.UI.closeMinimap && CS.UI.closeMinimap();
      CS.UI.closeRackPicker && CS.UI.closeRackPicker();
      CS.UI.closeClientChecklist && CS.UI.closeClientChecklist();
    }
  }

  function applySettingsToRuntime(settings) {
    if (!settings) return;
    if (settings.language && CS.I18n && CS.I18n.getLang && CS.I18n.getLang() !== settings.language) {
      CS.I18n.setLang(settings.language, { persist: false });
    }
    if (CS.Audio) {
      if (CS.Audio.applyConfig) CS.Audio.applyConfig(settings);
      if (CS.Audio.setEnabled) CS.Audio.setEnabled(settings.soundEnabled);
    }
    var soundBtn = $('btn-sound');
    if (soundBtn) soundBtn.textContent = settings.soundEnabled ? '🔊' : '🔇';

    var mob = $('mobile-controls');
    var autoTouch = (typeof window !== 'undefined') && (
      ('ontouchstart' in window) ||
      (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
      (window.innerWidth <= 640 && window.innerHeight > window.innerWidth)
    );
    if (mob) mob.classList.toggle('visible', !!settings.touchControls || autoTouch);

    if (CS.State && CS.State.data) {
      CS.State.data.currencyMode = settings.currencyMode;
      CS.State.data.nightShiftEnabled = settings.nightShiftEnabled;
      CS.State.data.skipDaySummary = !!settings.skipDaySummary;
      CS.State.data.mapZoom = settings.mapZoom;
    }
    if (CS.Renderer && CS.Renderer.setZoom) CS.Renderer.setZoom(settings.mapZoom);
    if (CS.UI && CS.UI.renderHud) CS.UI.renderHud();
  }

  function executeStartNewGame(slotId, mode, nightsEnabled) {
    CS.Audio && CS.Audio.unlock && CS.Audio.unlock();
    CS.Audio && CS.Audio.pelicanLatch && CS.Audio.pelicanLatch();
    resetActiveOverlaysForNewSession();

    var targetSlot = slotId || (CS.State.findFirstEmptySlot ? CS.State.findFirstEmptySlot() : 'slot_1');
    CS.State.startNewGameInSlot(targetSlot, mode);
    var settings = CS.State.saveSettings ? CS.State.saveSettings({ nightShiftEnabled: !!nightsEnabled }) : null;
    if (CS.State.data) {
      CS.State.data.nightShiftEnabled = !!nightsEnabled;
      if (settings) {
        CS.State.data.currencyMode = settings.currencyMode;
        CS.State.data.skipDaySummary = !!settings.skipDaySummary;
        CS.State.data.mapZoom = settings.mapZoom;
      }
      CS.State.data.paused = false;
      CS.State.save();
    }
    if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
    else if (CS.Map && CS.Map.rebuildCollisions) CS.Map.rebuildCollisions();
    if (CS.Player && CS.Player.syncFromActiveActor) CS.Player.syncFromActiveActor();
    if (CS.Renderer && CS.Renderer.resetCamera) CS.Renderer.resetCamera();
    if (CS.Orders && CS.Orders.startDay) CS.Orders.startDay();

    sessionActive = true;
    CS.Menu.hide();
    if (settings) applySettingsToRuntime(settings);
    CS.UI && CS.UI.renderHud && CS.UI.renderHud();

    if (mode === 'scratch') {
      CS.UI && CS.UI.toast('Старт с пустого склада! Откройте Ноутбук [Tab] → Магазин, чтобы купить стеллажи, отделы и технику.', 'success');
    } else {
      CS.UI && CS.UI.toast('Новая игра: Полный склад MOVIE SOLUTIONS RENTAL готов к работе!', 'success');
    }
  }

  function loadGameFromSlot(slotId) {
    CS.Audio && CS.Audio.unlock && CS.Audio.unlock();
    CS.Audio && CS.Audio.pelicanLatch && CS.Audio.pelicanLatch();
    resetActiveOverlaysForNewSession();
    if (CS.State.loadFromSlot(slotId)) {
      if (CS.State.data) {
        CS.State.data.paused = false;
        if (CS.State.data.dayOver && CS.Orders && CS.Orders.nextDay) {
          CS.State.data.dayOver = false;
        }
      }
      if (CS.Map && CS.Map.syncFromState) CS.Map.syncFromState();
      else if (CS.Map && CS.Map.rebuildCollisions) CS.Map.rebuildCollisions();
      if (CS.Orders && CS.Orders.ensureParkedFleet) CS.Orders.ensureParkedFleet();
      if (CS.Player && CS.Player.syncFromActiveActor) CS.Player.syncFromActiveActor();
      if (CS.Renderer && CS.Renderer.resetCamera) CS.Renderer.resetCamera();
      var settings = CS.State.getSettings ? CS.State.getSettings() : null;
      sessionActive = true;
      CS.Menu.hide();
      if (settings) applySettingsToRuntime(settings);
      if (CS.UI && CS.UI.forceRefreshHud) CS.UI.forceRefreshHud();
      CS.UI && CS.UI.renderHud && CS.UI.renderHud();
      CS.UI && CS.UI.toast('Сохранение загружено · День ' + CS.State.data.day, 'success');
      return true;
    }
    CS.UI && CS.UI.toast('Не удалось загрузить выбранный слот', 'danger');
    return false;
  }

  function continueLatestGame() {
    var latest = CS.State.getLatestSaveSlot ? CS.State.getLatestSaveSlot() : null;
    if (latest) {
      loadGameFromSlot(latest.id);
    } else {
      setView('NEW_GAME');
    }
  }

  function saveGameToSlot(slotId, label, isOccupied) {
    var doSave = function () {
      CS.Audio && CS.Audio.click && CS.Audio.click();
      if (CS.State.saveToSlot(slotId)) {
        CS.UI && CS.UI.toast('Игра сохранена в «' + label + '»', 'success');
        renderAll();
      } else {
        CS.UI && CS.UI.toast('Ошибка сохранения', 'danger');
      }
    };
    if (isOccupied && slotId !== CS.State.getCurrentSlotId() && CS.UI && CS.UI.showConfirm) {
      CS.UI.showConfirm(
        'Перезаписать сохранение?',
        'В слоте «' + label + '» уже есть сохранённый прогресс. Перезаписать его текущей игрой?',
        doSave,
        { confirmText: 'Перезаписать', cancelText: 'Отмена', danger: true }
      );
    } else {
      doSave();
    }
  }

  // ==================== РЕНДЕР ЛЕВОЙ ПАНЕЛИ И ПРАВОЙ СЦЕНЫ ====================
  function setView(nextView) {
    menuView = nextView || 'HOME';
    renderAll();
  }

  function handleNavAction(itemId) {
    CS.Audio && CS.Audio.unlock && CS.Audio.unlock();
    CS.Audio && CS.Audio.click && CS.Audio.click();

    if (itemId === 'resume') {
      CS.Menu.hide();
    } else if (itemId === 'continue') {
      continueLatestGame();
    } else if (itemId === 'new_game') {
      var settings = CS.State.getSettings ? CS.State.getSettings() : { nightShiftEnabled: true };
      newGameNights = settings.nightShiftEnabled !== false;
      newGameSlotId = CS.State.findFirstEmptySlot ? CS.State.findFirstEmptySlot() : 'slot_1';
      setView(menuView === 'NEW_GAME' ? 'HOME' : 'NEW_GAME');
    } else if (itemId === 'load_game') {
      setView(menuView === 'LOAD_GAME' ? 'HOME' : 'LOAD_GAME');
    } else if (itemId === 'save_game') {
      setView(menuView === 'SAVE_GAME' ? 'HOME' : 'SAVE_GAME');
    } else if (itemId === 'settings') {
      setView(menuView === 'SETTINGS' ? 'HOME' : 'SETTINGS');
    } else if (itemId === 'mp') {
      CS.Menu.openMultiplayer();
    } else if (itemId === 'exit_title') {
      if (CS.UI && CS.UI.showConfirm) {
        CS.UI.showConfirm(
          'Выйти в главное меню?',
          'Текущий прогресс будет автоматически сохранён перед выходом на титульный экран.',
          function () {
            if (CS.State && CS.State.save) CS.State.save();
            CS.Menu.openTitle();
          },
          { confirmText: 'Сохранить и выйти', cancelText: 'Отмена' }
        );
      } else {
        if (CS.State && CS.State.save) CS.State.save();
        CS.Menu.openTitle();
      }
    }
  }

  function renderNav() {
    var nav = $('menu-nav-list');
    var ov = $('main-menu-overlay');
    if (!nav || !ov) return;

    ov.classList.toggle('menu-mode-pause', menuMode === 'PAUSE');
    ov.classList.toggle('menu-mode-title', menuMode === 'TITLE');

    var kicker = $('menu-brand-kicker');
    var title = $('menu-brand-title');
    var sub = $('menu-brand-sub');
    if (kicker) kicker.textContent = menuMode === 'PAUSE' ? 'Игра на паузе' : 'Київ · Cinema Rental Sim';
    if (title) title.textContent = 'MOVIE SOLUTIONS RENTAL';
    if (sub) {
      sub.textContent = menuMode === 'PAUSE'
        ? ('День ' + ((CS.State.data && CS.State.data.day) || 1) + ' · ' + formatClock(CS.State.data && CS.State.data.timeMin))
        : 'Симулятор склада кинотехники';
    }

    var hasSave = CS.State.hasAnySave ? CS.State.hasAnySave() : false;
    var latestSave = CS.State.getLatestSaveSlot ? CS.State.getLatestSaveSlot() : null;
    var items = buildNavItems(menuMode, hasSave, latestSave);

    var clickable = items.filter(function (it) { return !it.divider; });
    if (focusedNavIdx < 0) focusedNavIdx = 0;
    if (focusedNavIdx >= clickable.length) focusedNavIdx = Math.max(0, clickable.length - 1);

    var html = '';
    var btnIdx = 0;
    items.forEach(function (it) {
      if (it.divider) {
        html += '<div class="menu-nav-divider" role="separator"></div>';
        return;
      }
      var cls = 'menu-nav-btn';
      if (it.primary) cls += ' is-primary';
      if (it.danger) cls += ' is-danger';
      if (it.activeView && menuView === it.activeView) cls += ' is-active';
      if (btnIdx === focusedNavIdx && menuView === 'HOME') cls += ' is-focused';

      html += '<button type="button" class="' + cls + '" data-menu-action="' + it.id + '" data-nav-idx="' + btnIdx + '">';
      html += '<span class="menu-nav-row"><span class="menu-nav-label">' + it.label + '</span>' +
        (it.kbd ? '<span class="menu-nav-kbd">' + it.kbd + '</span>' : '') + '</span>';
      if (it.meta) {
        html += '<span class="menu-nav-meta">' + it.meta + '</span>';
      }
      html += '</button>';
      btnIdx++;
    });
    nav.innerHTML = html;

    nav.querySelectorAll('[data-menu-action]').forEach(function (btn) {
      btn.addEventListener('mouseenter', function () {
        focusedNavIdx = parseInt(btn.dataset.navIdx, 10) || 0;
        nav.querySelectorAll('.menu-nav-btn').forEach(function (b) {
          b.classList.toggle('is-focused', menuView === 'HOME' && b === btn);
        });
      });
      btn.addEventListener('click', function () {
        focusedNavIdx = parseInt(btn.dataset.navIdx, 10) || 0;
        handleNavAction(btn.dataset.menuAction);
      });
    });

    // Переключатель языка (Українська / English) прямо в главном меню и меню паузы
    var langBar = $('menu-lang-bar');
    if (langBar) {
      var curLang = (CS.I18n && CS.I18n.getLang) ? CS.I18n.getLang() : 'uk';
      langBar.innerHTML =
        '<button type="button" class="menu-lang-btn' + (curLang === 'uk' ? ' is-active' : '') + '" data-menu-lang="uk">🇺🇦 Українська</button>' +
        '<button type="button" class="menu-lang-btn' + (curLang === 'en' ? ' is-active' : '') + '" data-menu-lang="en">🇬🇧 English</button>';
      langBar.querySelectorAll('[data-menu-lang]').forEach(function (lb) {
        lb.addEventListener('click', function () {
          CS.Audio && CS.Audio.unlock && CS.Audio.unlock();
          CS.Audio && CS.Audio.click && CS.Audio.click();
          var nextLang = lb.dataset.menuLang === 'en' ? 'en' : 'uk';
          var next = CS.State && CS.State.saveSettings ? CS.State.saveSettings({ language: nextLang }) : { language: nextLang };
          if (CS.I18n && CS.I18n.setLang) CS.I18n.setLang(nextLang, { persist: false });
          applySettingsToRuntime(next);
          renderAll();
        });
      });
    }
  }

  function renderHomeStage(stage) {
    stage.classList.remove('is-panel-open');

    if (menuMode === 'PAUSE') {
      var s = CS.State.data || {};
      var curSlotId = CS.State.getCurrentSlotId ? CS.State.getCurrentSlotId() : 'autosave';
      var slots = CS.State.listSaveSlots ? CS.State.listSaveSlots() : [];
      var curSlot = slots.find(function (sl) { return sl.id === curSlotId; });
      var slotName = curSlot ? curSlot.label : 'Автосохранение';
      var rep = typeof s.reputation === 'number' ? s.reputation.toFixed(1) : '3.2';
      stage.innerHTML =
        '<div class="menu-hero-footer">' +
          '<div class="menu-hero-kicker">Текущая сессия · ' + slotName + '</div>' +
          '<h2 class="menu-hero-title">' + (s.startMode === 'scratch' ? 'Режим «С нуля · Стартап»' : 'Полный склад MOVIE SOLUTIONS RENTAL') + '</h2>' +
          '<div class="menu-hero-meta">День ' + (s.day || 1) + ' · ' + formatClock(s.timeMin) + ' · ' + fmtMoney(s.money) + ' · ★ ' + rep + '</div>' +
          '<div class="menu-hero-actions">' +
            '<button type="button" class="menu-btn primary sm" id="btn-pause-quicksave">Быстрое сохранение</button>' +
            '<button type="button" class="menu-btn sm" id="btn-pause-resume-inline">Вернуться на склад</button>' +
          '</div>' +
        '</div>';
      var qs = $('btn-pause-quicksave');
      if (qs) {
        qs.addEventListener('click', function () {
          CS.Audio && CS.Audio.click && CS.Audio.click();
          if (CS.State && CS.State.save) {
            CS.State.save();
            CS.UI && CS.UI.toast('Прогресс сохранён в «' + slotName + '»', 'success');
            renderAll();
          }
        });
      }
      var resBtn = $('btn-pause-resume-inline');
      if (resBtn) resBtn.addEventListener('click', function () { CS.Menu.hide(); });
      return;
    }

    // Титульный экран HOME: чистый вид на ночную базу + аккуратный блок последнего сохранения или описания
    var latest = CS.State.getLatestSaveSlot ? CS.State.getLatestSaveSlot() : null;
    if (latest) {
      stage.innerHTML =
        '<div class="menu-hero-footer">' +
          '<div class="menu-hero-kicker">Последнее сохранение · ' + latest.label + '</div>' +
          '<h2 class="menu-hero-title">' + slotModeLabel(latest) + '</h2>' +
          '<div class="menu-hero-meta">День ' + latest.day + ' · ' + fmtMoney(latest.money) + ' · ★ ' + (latest.reputation || 3.2).toFixed(1) + ' · ' + latest.savedAt + '</div>' +
          '<p class="menu-hero-desc">Управляйте складом, командой из 10 героев, цехом PRO Service и развивайте собственный кинорентал.</p>' +
        '</div>';
    } else {
      stage.innerHTML =
        '<div class="menu-hero-footer">' +
          '<div class="menu-hero-kicker">Київ · Cinema Rental Sim</div>' +
          '<h2 class="menu-hero-title">Добро пожаловать в MOVIE SOLUTIONS RENTAL</h2>' +
          '<p class="menu-hero-desc">Комплектуйте съёмочные группы, прокачивайте персонал и гаджеты, чините камеры в PRO Service и вырастите до собственного кинохаба. Нажмите «Новая игра», чтобы выбрать режим старта.</p>' +
        '</div>';
    }
  }

  function renderNewGameStage(stage) {
    stage.classList.add('is-panel-open');
    var slots = CS.State.listSaveSlots ? CS.State.listSaveSlots() : [];
    var slotButtons = '';
    slots.forEach(function (sl) {
      var active = sl.id === newGameSlotId ? ' is-active' : '';
      var tag = sl.empty ? '' : ' •';
      slotButtons += '<button type="button" class="menu-seg-btn' + active + '" data-ng-slot="' + sl.id + '">' + sl.label + tag + '</button>';
    });
    var chosenSlot = slots.find(function (sl) { return sl.id === newGameSlotId; });
    var overwriteHint = (chosenSlot && !chosenSlot.empty)
      ? 'Слот занят (День ' + chosenSlot.day + ') — при старте будет запрошено подтверждение перезаписи'
      : 'Свободный слот — прогресс сохранится автоматически';

    stage.innerHTML =
      '<div class="menu-panel">' +
        '<div class="menu-panel-head">' +
          '<div>' +
            '<h2 class="menu-panel-title">Новая игра</h2>' +
            '<div class="menu-panel-sub">Выберите стартовый режим, расписание смен и слот сохранения</div>' +
          '</div>' +
          '<button type="button" class="menu-back-btn" id="btn-stage-back">← Назад</button>' +
        '</div>' +

        '<div class="menu-mode-grid" role="radiogroup" aria-label="Режим новой игры">' +
          '<button type="button" class="menu-mode-card' + (newGameMode === 'full' ? ' is-selected' : '') + '" data-ng-mode="full" role="radio" aria-checked="' + (newGameMode === 'full') + '">' +
            '<span class="menu-mode-kicker">Стандартный режим · MOVIE SOLUTIONS RENTAL</span>' +
            '<span class="menu-mode-name">Полный склад</span>' +
            '<span class="menu-mode-desc">Готовая база со всеми отделами, цехом PRO Service, оптической лабораторией, тест-комнатами и большим павильоном с первого дня.</span>' +
            '<span class="menu-mode-specs">220+ ед. техники · 10 героев · Все цеха</span>' +
          '</button>' +
          '<button type="button" class="menu-mode-card' + (newGameMode === 'scratch' ? ' is-selected' : '') + '" data-ng-mode="scratch" role="radio" aria-checked="' + (newGameMode === 'scratch') + '">' +
            '<span class="menu-mode-kicker">Хардкор · Стартап</span>' +
            '<span class="menu-mode-name">С нуля (Пустой склад)</span>' +
            '<span class="menu-mode-desc">Пустое помещение и стартовый капитал. Покупайте каждый стеллаж, отдел сервиса, технику и собирайте команду постепенно.</span>' +
            '<span class="menu-mode-specs">280 000 ₴ капитал · 1 сотрудник · Сборка с нуля</span>' +
          '</button>' +
        '</div>' +

        '<div class="menu-rows">' +
          '<div class="menu-setting-row">' +
            '<div>' +
              '<div class="menu-setting-label">Ночные смены Лёши (18:00–08:00)</div>' +
              '<div class="menu-setting-hint">Ночной разбор возвратов и зарядка батарей между рабочими днями</div>' +
            '</div>' +
            '<div class="menu-segmented">' +
              '<button type="button" class="menu-seg-btn' + (newGameNights ? ' is-active' : '') + '" data-ng-nights="1">Вкл</button>' +
              '<button type="button" class="menu-seg-btn' + (!newGameNights ? ' is-active' : '') + '" data-ng-nights="0">Выкл</button>' +
            '</div>' +
          '</div>' +
          '<div class="menu-setting-row">' +
            '<div>' +
              '<div class="menu-setting-label">Слот сохранения</div>' +
              '<div class="menu-setting-hint">' + overwriteHint + '</div>' +
            '</div>' +
            '<div class="menu-segmented">' + slotButtons + '</div>' +
          '</div>' +
        '</div>' +

        '<div class="menu-cta-bar">' +
          '<button type="button" class="menu-btn" id="btn-ng-cancel">Отмена</button>' +
          '<button type="button" class="menu-btn primary" id="btn-ng-start">Начать игру</button>' +
        '</div>' +
      '</div>';

    if ($('btn-stage-back')) $('btn-stage-back').addEventListener('click', function () { CS.Audio.click(); setView('HOME'); });
    if ($('btn-ng-cancel')) $('btn-ng-cancel').addEventListener('click', function () { CS.Audio.click(); setView('HOME'); });
    stage.querySelectorAll('[data-ng-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.Audio.click();
        newGameMode = b.dataset.ngMode;
        renderStage();
      });
    });
    stage.querySelectorAll('[data-ng-nights]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.Audio.click();
        newGameNights = b.dataset.ngNights === '1';
        renderStage();
      });
    });
    stage.querySelectorAll('[data-ng-slot]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.Audio.click();
        newGameSlotId = b.dataset.ngSlot;
        renderStage();
      });
    });
    if ($('btn-ng-start')) {
      $('btn-ng-start').addEventListener('click', function () {
        var slotObj = slots.find(function (sl) { return sl.id === newGameSlotId; });
        if (slotObj && !slotObj.empty && CS.UI && CS.UI.showConfirm) {
          CS.UI.showConfirm(
            'Перезаписать слот «' + slotObj.label + '»?',
            'В этом слоте уже есть сохранение (День ' + slotObj.day + ', ' + Math.round(slotObj.money || 0).toLocaleString('ru-RU') + ' ₴). Начать новую игру и перезаписать его?',
            function () { executeStartNewGame(newGameSlotId, newGameMode, newGameNights); },
            { confirmText: 'Начать и перезаписать', cancelText: 'Отмена', danger: true }
          );
        } else {
          executeStartNewGame(newGameSlotId, newGameMode, newGameNights);
        }
      });
    }
  }

  function renderSlotsStage(stage, isSaveView) {
    stage.classList.add('is-panel-open');
    var slots = CS.State.listSaveSlots ? CS.State.listSaveSlots() : [];
    var curSlotId = CS.State.getCurrentSlotId ? CS.State.getCurrentSlotId() : 'autosave';

    var rowsHtml = '';
    slots.forEach(function (sl) {
      var isCurrent = sessionActive && sl.id === curSlotId;
      rowsHtml += '<div class="save-slot-row' + (isCurrent ? ' is-current' : '') + '">';
      if (sl.empty) {
        rowsHtml += '<div>' +
          '<div class="save-slot-title">' + sl.label + '</div>' +
          '<div class="save-slot-meta">Пустой слот</div>' +
        '</div>';
        rowsHtml += '<div class="save-slot-actions">';
        if (isSaveView) {
          rowsHtml += '<button type="button" class="menu-btn primary sm" data-save-slot="' + sl.id + '" data-slot-label="' + sl.label + '" data-occupied="0">Сохранить сюда</button>';
        } else {
          rowsHtml += '<button type="button" class="menu-btn sm" data-new-in-slot="' + sl.id + '">Новая игра здесь</button>';
        }
        rowsHtml += '</div>';
      } else {
        rowsHtml += '<div>' +
          '<div class="save-slot-title">' + sl.label + ' · День ' + sl.day + ' · ' + slotModeLabel(sl) + (isCurrent ? ' (текущий)' : '') + '</div>' +
          '<div class="save-slot-meta">' + fmtMoney(sl.money) + ' · ★ ' + (sl.reputation || 3.2).toFixed(1) + ' · ' + sl.savedAt + '</div>' +
        '</div>';
        rowsHtml += '<div class="save-slot-actions">';
        if (isSaveView) {
          rowsHtml += '<button type="button" class="menu-btn primary sm" data-save-slot="' + sl.id + '" data-slot-label="' + sl.label + '" data-occupied="1">' + (isCurrent ? 'Сохранить' : 'Перезаписать') + '</button>';
        } else {
          rowsHtml += '<button type="button" class="menu-btn primary sm" data-load-slot="' + sl.id + '">Загрузить</button>';
        }
        rowsHtml += '<button type="button" class="menu-btn danger sm" data-del-slot="' + sl.id + '" data-slot-label="' + sl.label + '" title="Удалить слот">Удалить</button>';
        rowsHtml += '</div>';
      }
      rowsHtml += '</div>';
    });

    rowsHtml += '<div class="save-slot-row" style="border-style:dashed">' +
      '<div>' +
        '<div class="save-slot-title">Резервная копия (JSON)</div>' +
        '<div class="save-slot-meta">Перенос сохранения между устройствами или браузерами</div>' +
      '</div>' +
      '<div class="save-slot-actions">' +
        '<button type="button" class="menu-btn sm" id="btn-backup-export">Экспорт</button>' +
        '<button type="button" class="menu-btn sm" id="btn-backup-import">Импорт</button>' +
      '</div>' +
    '</div>';

    stage.innerHTML =
      '<div class="menu-panel">' +
        '<div class="menu-panel-head">' +
          '<div>' +
            '<h2 class="menu-panel-title">' + (isSaveView ? 'Сохранить игру' : 'Загрузить игру') + '</h2>' +
            '<div class="menu-panel-sub">' + (isSaveView ? 'Выберите слот для записи текущего прогресса' : 'Выберите сохранённую игру или импортируйте резервную копию') + '</div>' +
          '</div>' +
          '<button type="button" class="menu-back-btn" id="btn-stage-back">← Назад</button>' +
        '</div>' +
        '<div>' + rowsHtml + '</div>' +
      '</div>';

    if ($('btn-stage-back')) $('btn-stage-back').addEventListener('click', function () { CS.Audio.click(); setView('HOME'); });

    stage.querySelectorAll('[data-load-slot]').forEach(function (b) {
      b.addEventListener('click', function () {
        loadGameFromSlot(b.dataset.loadSlot);
      });
    });
    stage.querySelectorAll('[data-save-slot]').forEach(function (b) {
      b.addEventListener('click', function () {
        saveGameToSlot(b.dataset.saveSlot, b.dataset.slotLabel || b.dataset.saveSlot, b.dataset.occupied === '1');
      });
    });
    stage.querySelectorAll('[data-new-in-slot]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.Audio.click();
        newGameSlotId = b.dataset.newInSlot;
        setView('NEW_GAME');
      });
    });
    stage.querySelectorAll('[data-del-slot]').forEach(function (b) {
      b.addEventListener('click', function () {
        var sid = b.dataset.delSlot;
        var lbl = b.dataset.slotLabel || sid;
        if (CS.UI && CS.UI.showConfirm) {
          CS.UI.showConfirm(
            'Удалить «' + lbl + '»?',
            'Слот сохранения будет удалён без возможности восстановления.',
            function () {
              CS.State.deleteSlot(sid);
              renderAll();
            },
            { confirmText: 'Удалить', cancelText: 'Отмена', danger: true }
          );
        } else {
          CS.State.deleteSlot(sid);
          renderAll();
        }
      });
    });

    var expBtn = $('btn-backup-export');
    if (expBtn) {
      expBtn.addEventListener('click', function () {
        CS.Audio.click();
        var dataStr = CS.State.exportSaveString ? CS.State.exportSaveString() : '';
        if (!dataStr) { CS.UI && CS.UI.toast('Нет данных для экспорта', 'warn'); return; }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(dataStr).then(function () {
            CS.UI && CS.UI.toast('Резервная копия скопирована в буфер обмена', 'success');
          }).catch(function () {
            CS.UI && CS.UI.showPrompt && CS.UI.showPrompt('Экспорт сохранения', 'Скопируйте строку сохранения:', dataStr, null, { readOnly: true, cancelText: 'Готово' });
          });
        } else {
          CS.UI && CS.UI.showPrompt && CS.UI.showPrompt('Экспорт сохранения', 'Скопируйте строку сохранения:', dataStr, null, { readOnly: true, cancelText: 'Готово' });
        }
      });
    }
    var impBtn = $('btn-backup-import');
    if (impBtn) {
      impBtn.addEventListener('click', function () {
        CS.Audio.click();
        CS.UI && CS.UI.showPrompt && CS.UI.showPrompt('Импорт сохранения', 'Вставьте строку бэкапа (JSON):', '', function (raw) {
          if (!raw) return;
          var res = CS.State.importSaveString ? CS.State.importSaveString(raw) : { ok: false, msg: 'Не поддерживается' };
          CS.UI && CS.UI.toast(res.msg, res.ok ? 'success' : 'danger');
          if (res.ok) {
            CS.Map && CS.Map.syncFromState && CS.Map.syncFromState();
            CS.Player && CS.Player.syncFromActiveActor && CS.Player.syncFromActiveActor();
            renderAll();
            CS.UI && CS.UI.renderHud && CS.UI.renderHud();
          }
        }, { confirmText: 'Импортировать', cancelText: 'Отмена' });
      });
    }
  }

  function renderSettingsStage(stage) {
    stage.classList.add('is-panel-open');
    var st = CS.State.getSettings ? CS.State.getSettings() : {
      soundEnabled: CS.Audio ? CS.Audio.isEnabled() : true,
      masterVolume: 85,
      actionsVolume: 85,
      uiVolume: 80,
      alertsVolume: 85,
      footstepsEnabled: true,
      voicesEnabled: true,
      currencyMode: (CS.State.data && CS.State.data.currencyMode) || 'UAH',
      nightShiftEnabled: !(CS.State.data && CS.State.data.nightShiftEnabled === false),
      skipDaySummary: !!(CS.State.data && CS.State.data.skipDaySummary),
      touchControls: false,
      mapZoom: (CS.State.data && CS.State.data.mapZoom) || 1.0,
    };

    var zooms = [0.75, 1.0, 1.25, 1.5];
    var zoomBtns = zooms.map(function (z) {
      var active = Math.abs((st.mapZoom || 1.0) - z) < 0.08 ? ' is-active' : '';
      return '<button type="button" class="menu-seg-btn' + active + '" data-set-zoom="' + z + '">' + Math.round(z * 100) + '%</button>';
    }).join('');

    stage.innerHTML =
      '<div class="menu-panel">' +
        '<div class="menu-panel-head">' +
          '<div>' +
            '<h2 class="menu-panel-title">Настройки</h2>' +
            '<div class="menu-panel-sub">Изменения применяются сразу и сохраняются между запусками</div>' +
          '</div>' +
          '<button type="button" class="menu-back-btn" id="btn-stage-back">← Назад</button>' +
        '</div>' +

        '<div class="menu-rows">' +
          '<div class="menu-setting-row">' +
            '<div>' +
              '<div class="menu-setting-label">Язык интерфейса / Language</div>' +
              '<div class="menu-setting-hint">Українська або English — переклад усіх меню, чату та складу</div>' +
            '</div>' +
            '<div class="menu-segmented">' +
              '<button type="button" class="menu-seg-btn' + ((st.language || 'uk') === 'uk' ? ' is-active' : '') + '" data-set-lang="uk">🇺🇦 Українська</button>' +
              '<button type="button" class="menu-seg-btn' + (st.language === 'en' ? ' is-active' : '') + '" data-set-lang="en">🇬🇧 English</button>' +
            '</div>' +
          '</div>' +

          '<div class="menu-setting-row">' +
            '<div>' +
              '<div class="menu-setting-label">Звук и эффекты</div>' +
              '<div class="menu-setting-hint">Главный переключатель всего звукового движка</div>' +
            '</div>' +
            '<div class="menu-segmented">' +
              '<button type="button" class="menu-seg-btn' + (st.soundEnabled ? ' is-active' : '') + '" data-set-sound="1">Вкл</button>' +
              '<button type="button" class="menu-seg-btn' + (!st.soundEnabled ? ' is-active' : '') + '" data-set-sound="0">Выкл</button>' +
            '</div>' +
          '</div>' +

          '<div class="audio-mixer-card">' +
            '<div class="audio-slider-row">' +
              '<div><div class="audio-slider-title">🔊 Общая громкость</div><div class="audio-slider-sub">Мастер-уровень всех каналов</div></div>' +
              '<input type="range" min="0" max="100" step="5" value="' + (st.masterVolume != null ? st.masterVolume : 85) + '" class="audio-range" data-audio-vol="masterVolume" />' +
              '<span class="audio-pct" data-audio-pct="masterVolume">' + (st.masterVolume != null ? st.masterVolume : 85) + '%</span>' +
            '</div>' +
            '<div class="audio-slider-row">' +
              '<div><div class="audio-slider-title">🔧 Действия персонажей</div><div class="audio-slider-sub">Кейсы, ремонт, мойка, зарядка, гаджеты, самокат</div></div>' +
              '<input type="range" min="0" max="100" step="5" value="' + (st.actionsVolume != null ? st.actionsVolume : 85) + '" class="audio-range" data-audio-vol="actionsVolume" />' +
              '<span class="audio-pct" data-audio-pct="actionsVolume">' + (st.actionsVolume != null ? st.actionsVolume : 85) + '%</span>' +
            '</div>' +
            '<div class="audio-slider-row">' +
              '<div><div class="audio-slider-title">💵 Интерфейс и касса</div><div class="audio-slider-sub">Кнопки, заказы, SMS, переключение героев</div></div>' +
              '<input type="range" min="0" max="100" step="5" value="' + (st.uiVolume != null ? st.uiVolume : 80) + '" class="audio-range" data-audio-vol="uiVolume" />' +
              '<span class="audio-pct" data-audio-pct="uiVolume">' + (st.uiVolume != null ? st.uiVolume : 80) + '%</span>' +
            '</div>' +
            '<div class="audio-slider-row">' +
              '<div><div class="audio-slider-title">🚨 Тревоги, ПВО и баллистика</div><div class="audio-slider-sub">Сирена, Шахеды, взрывы баллистики, генератор</div></div>' +
              '<input type="range" min="0" max="100" step="5" value="' + (st.alertsVolume != null ? st.alertsVolume : 85) + '" class="audio-range" data-audio-vol="alertsVolume" />' +
              '<span class="audio-pct" data-audio-pct="alertsVolume">' + (st.alertsVolume != null ? st.alertsVolume : 85) + '%</span>' +
            '</div>' +
            '<div class="audio-test-bar">' +
              '<button type="button" class="audio-test-btn" data-audio-test="actions">🔧 Тест действий</button>' +
              '<button type="button" class="audio-test-btn" data-audio-test="voices">💬 Тест голоса</button>' +
              '<button type="button" class="audio-test-btn" data-audio-test="ui">💵 Тест UI</button>' +
              '<button type="button" class="audio-test-btn" data-audio-test="alerts">🚨 Тест тревоги</button>' +
            '</div>' +
          '</div>' +

          '<div class="menu-setting-row">' +
            '<div>' +
              '<div class="menu-setting-label">Шаги и ролики тележки</div>' +
              '<div class="menu-setting-hint">Звук шагов по бетону/дереву/асфальту и самоката Миши</div>' +
            '</div>' +
            '<div class="menu-segmented">' +
              '<button type="button" class="menu-seg-btn' + (st.footstepsEnabled !== false ? ' is-active' : '') + '" data-set-footsteps="1">Вкл</button>' +
              '<button type="button" class="menu-seg-btn' + (st.footstepsEnabled === false ? ' is-active' : '') + '" data-set-footsteps="0">Выкл</button>' +
            '</div>' +
          '</div>' +

          '<div class="menu-setting-row">' +
            '<div>' +
              '<div class="menu-setting-label">Голоса и реплики команды</div>' +
              '<div class="menu-setting-hint">Озвучка диалогов, фраз Кузьменко и крика Вити в мегафон</div>' +
            '</div>' +
            '<div class="menu-segmented">' +
              '<button type="button" class="menu-seg-btn' + (st.voicesEnabled !== false ? ' is-active' : '') + '" data-set-voices="1">Вкл</button>' +
              '<button type="button" class="menu-seg-btn' + (st.voicesEnabled === false ? ' is-active' : '') + '" data-set-voices="0">Выкл</button>' +
            '</div>' +
          '</div>' +

          '<div class="menu-setting-row">' +
            '<div>' +
              '<div class="menu-setting-label">Основная валюта</div>' +
              '<div class="menu-setting-hint">Отображение баланса и цен в интерфейсе (курс 1 € = 45 ₴)</div>' +
            '</div>' +
            '<div class="menu-segmented">' +
              '<button type="button" class="menu-seg-btn' + (st.currencyMode !== 'EUR' ? ' is-active' : '') + '" data-set-cur="UAH">₴ Гривна</button>' +
              '<button type="button" class="menu-seg-btn' + (st.currencyMode === 'EUR' ? ' is-active' : '') + '" data-set-cur="EUR">€ Евро</button>' +
            '</div>' +
          '</div>' +

          '<div class="menu-setting-row">' +
            '<div>' +
              '<div class="menu-setting-label">Ночные смены Лёши</div>' +
              '<div class="menu-setting-hint">Ночной разбор возвратов и подзарядка с 18:00 до 08:00</div>' +
            '</div>' +
            '<div class="menu-segmented">' +
              '<button type="button" class="menu-seg-btn' + (st.nightShiftEnabled ? ' is-active' : '') + '" data-set-nights="1">Вкл</button>' +
              '<button type="button" class="menu-seg-btn' + (!st.nightShiftEnabled ? ' is-active' : '') + '" data-set-nights="0">Выкл</button>' +
            '</div>' +
          '</div>' +

          '<div class="menu-setting-row">' +
            '<div>' +
              '<div class="menu-setting-label">Итоги дня</div>' +
              '<div class="menu-setting-hint">Отчёт смены после окончания дня — выберите «Без итогов» для непрерывной игры</div>' +
            '</div>' +
            '<div class="menu-segmented">' +
              '<button type="button" class="menu-seg-btn' + (!st.skipDaySummary ? ' is-active' : '') + '" data-set-skipsummary="0">Показывать</button>' +
              '<button type="button" class="menu-seg-btn' + (st.skipDaySummary ? ' is-active' : '') + '" data-set-skipsummary="1">Без итогов</button>' +
            '</div>' +
          '</div>' +

          '<div class="menu-setting-row">' +
            '<div>' +
              '<div class="menu-setting-label">Сенсорное управление</div>' +
              '<div class="menu-setting-hint">Экранная крестовина и кнопки действий для телефона или планшета</div>' +
            '</div>' +
            '<div class="menu-segmented">' +
              '<button type="button" class="menu-seg-btn' + (!st.touchControls ? ' is-active' : '') + '" data-set-touch="0">Выкл</button>' +
              '<button type="button" class="menu-seg-btn' + (st.touchControls ? ' is-active' : '') + '" data-set-touch="1">Вкл</button>' +
            '</div>' +
          '</div>' +

          '<div class="menu-setting-row">' +
            '<div>' +
              '<div class="menu-setting-label">Масштаб камеры</div>' +
              '<div class="menu-setting-hint">Приближение обзора склада во время игры</div>' +
            '</div>' +
            '<div class="menu-segmented">' + zoomBtns + '</div>' +
          '</div>' +
        '</div>' +

        '<div>' +
          '<div class="menu-setting-label" style="margin-bottom:8px">Управление на клавиатуре</div>' +
          '<div class="menu-keybinds">' +
            '<div class="menu-keybind-item"><span>Движение</span><kbd>WASD / Стрелки</kbd></div>' +
            '<div class="menu-keybind-item"><span>Взаимодействие / Гаджет</span><kbd>E / Пробел</kbd></div>' +
            '<div class="menu-keybind-item"><span>Ноутбук (Заказы, Персонал)</span><kbd>Tab</kbd></div>' +
            '<div class="menu-keybind-item"><span>Меню паузы / Назад</span><kbd>Esc</kbd></div>' +
            '<div class="menu-keybind-item"><span>Снять кейс с тележки</span><kbd>F</kbd></div>' +
            '<div class="menu-keybind-item"><span>Смена героя (10 чел.)</span><kbd>1 – 0</kbd></div>' +
            '<div class="menu-keybind-item"><span>Авто-режим героя</span><kbd>R</kbd></div>' +
            '<div class="menu-keybind-item"><span>Интерактивная карта</span><kbd>M</kbd></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    if ($('btn-stage-back')) $('btn-stage-back').addEventListener('click', function () { CS.Audio.click(); setView('HOME'); });

    stage.querySelectorAll('[data-set-lang]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.Audio && CS.Audio.click && CS.Audio.click();
        var nextLang = b.dataset.setLang === 'en' ? 'en' : 'uk';
        var next = CS.State.saveSettings({ language: nextLang });
        if (CS.I18n && CS.I18n.setLang) CS.I18n.setLang(nextLang, { persist: false });
        applySettingsToRuntime(next);
        renderAll();
      });
    });

    stage.querySelectorAll('[data-set-sound]').forEach(function (b) {
      b.addEventListener('click', function () {
        var on = b.dataset.setSound === '1';
        var next = CS.State.saveSettings({ soundEnabled: on });
        applySettingsToRuntime(next);
        if (on && CS.Audio && CS.Audio.click) CS.Audio.click();
        renderStage();
      });
    });
    stage.querySelectorAll('[data-audio-vol]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var key = inp.dataset.audioVol;
        var val = parseInt(inp.value, 10);
        if (!isFinite(val)) val = 80;
        var pctEl = stage.querySelector('[data-audio-pct="' + key + '"]');
        if (pctEl) pctEl.textContent = val + '%';
        var patch = {};
        patch[key] = val;
        var next = CS.State.saveSettings(patch);
        applySettingsToRuntime(next);
      });
      inp.addEventListener('change', function () {
        CS.Audio && CS.Audio.unlock && CS.Audio.unlock();
        var key = inp.dataset.audioVol;
        if (CS.Audio && CS.Audio.testBus) {
          if (key === 'actionsVolume') CS.Audio.testBus('actions');
          else if (key === 'alertsVolume') CS.Audio.testBus('alerts');
          else CS.Audio.testBus('ui');
        }
      });
    });
    stage.querySelectorAll('[data-audio-test]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        CS.Audio && CS.Audio.unlock && CS.Audio.unlock();
        CS.Audio && CS.Audio.testBus && CS.Audio.testBus(btn.dataset.audioTest);
      });
    });
    stage.querySelectorAll('[data-set-footsteps]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.Audio.click();
        var on = b.dataset.setFootsteps === '1';
        var next = CS.State.saveSettings({ footstepsEnabled: on });
        applySettingsToRuntime(next);
        if (on && CS.Audio && CS.Audio.step) CS.Audio.step('concrete');
        renderStage();
      });
    });
    stage.querySelectorAll('[data-set-voices]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.Audio.click();
        var on = b.dataset.setVoices === '1';
        var next = CS.State.saveSettings({ voicesEnabled: on });
        applySettingsToRuntime(next);
        if (on && CS.Audio && CS.Audio.testBus) CS.Audio.testBus('voices');
        renderStage();
      });
    });
    stage.querySelectorAll('[data-set-cur]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.Audio.click();
        var next = CS.State.saveSettings({ currencyMode: b.dataset.setCur });
        applySettingsToRuntime(next);
        renderAll();
      });
    });
    stage.querySelectorAll('[data-set-nights]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.Audio.click();
        var next = CS.State.saveSettings({ nightShiftEnabled: b.dataset.setNights === '1' });
        applySettingsToRuntime(next);
        renderStage();
      });
    });
    stage.querySelectorAll('[data-set-skipsummary]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.Audio.click();
        var next = CS.State.saveSettings({ skipDaySummary: b.dataset.setSkipsummary === '1' });
        applySettingsToRuntime(next);
        renderStage();
      });
    });
    stage.querySelectorAll('[data-set-touch]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.Audio.click();
        var next = CS.State.saveSettings({ touchControls: b.dataset.setTouch === '1' });
        applySettingsToRuntime(next);
        renderStage();
      });
    });
    stage.querySelectorAll('[data-set-zoom]').forEach(function (b) {
      b.addEventListener('click', function () {
        CS.Audio.click();
        var next = CS.State.saveSettings({ mapZoom: parseFloat(b.dataset.setZoom) || 1.0 });
        applySettingsToRuntime(next);
        renderStage();
      });
    });
  }

  function renderStage() {
    var stage = $('menu-stage');
    if (!stage) return;
    if (menuView === 'NEW_GAME') renderNewGameStage(stage);
    else if (menuView === 'LOAD_GAME') renderSlotsStage(stage, false);
    else if (menuView === 'SAVE_GAME') renderSlotsStage(stage, true);
    else if (menuView === 'SETTINGS') renderSettingsStage(stage);
    else renderHomeStage(stage);
    if (CS.I18n && CS.I18n.applyToDom) CS.I18n.applyToDom(stage);
  }

  function renderAll() {
    if (menuMode === 'PLAYING') return;
    renderNav();
    renderStage();
    if (CS.I18n && CS.I18n.applyToDom) CS.I18n.applyToDom($('main-menu-overlay'));
  }

  // ==================== ОКНО МУЛЬТИПЛЕЕРА (ВСЕ 3 ВАРИАНТА) ====================
  function renderMultiplayerModal() {
    var body = $('mp-body');
    if (!body || !CS.Net) return;
    var st = CS.Net.getStatus();

    document.querySelectorAll('[data-mp-tab]').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.mpTab === mpTab);
    });

    var html = '<div class="mp-status-bar">' +
      '<div><b>Статус:</b> ' + st.statusText + (st.pingMs ? (' • Пинг: <b>' + st.pingMs + ' мс</b>') : '') + '</div>' +
      '<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">' +
      '<button class="px-btn accent" id="mp-test-ping">📡 Тест-пинг + Рация</button>' +
      (st.mode !== 'OFFLINE' ? '<button class="px-btn danger" id="mp-disconnect">🔌 Отключиться</button>' : '') +
      '</div></div>';

    if (st.peers.length > 0) {
      html += '<div class="section-heading">Подключённые игроки (' + st.peers.length + ')</div>';
      st.peers.forEach(function (p) {
        html += '<div class="item-card"><b>🎮 ' + p.name + '</b> — играет за героя: <b>' + p.crewId + '</b></div>';
      });
    }

    if (mpTab === 'wifi') {
      html += '<div class="section-heading">📶 1. Локальный Wi-Fi (LAN / Точка доступа — БЕЗ интернета)</div>';
      html += '<p style="font-size:12px;color:#cbd5e1;margin:0 0 8px">Телефон-хост запускает встроенный HTTP + WebSocket сервер (порты 8088/8089). Друзья подключаются из APK по IP или просто открывают ссылку в браузере!</p>';
      html += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
        '<button class="px-btn green" id="mp-wifi-host">📡 Создать Wi-Fi сервер (Хост)</button>' +
        '</div>';
      if (st.transport === 'WIFI' && st.mode === 'HOST' && st.hostIp) {
        html += '<div class="item-card" style="box-shadow:inset 0 0 0 1px #4ade80">' +
          '<div><b>IP Хоста:</b> <span style="color:#facc15">' + st.hostIp + '</span></div>' +
          '<div style="font-size:11.5px">Браузер друга (iPhone/ПК/Android): <b>http://' + st.hostIp + ':8088</b></div>' +
          '<div style="font-size:11.5px">WebSocket адрес для APK: <b>' + st.hostIp + '</b> (порт 8089)</div></div>';
      }
      var defaultIp = (location.hostname && location.hostname !== '') ? location.hostname : (st.hostIp || '192.168.43.1');
      html += '<div class="mp-input-row">' +
        '<input id="mp-wifi-ip" class="px-input" value="' + defaultIp + '" placeholder="IP хоста (напр. 192.168.1.5)" />' +
        '<button class="px-btn accent" id="mp-wifi-join">🔗 Подключиться</button>' +
        '</div>';
    } else if (mpTab === 'bt') {
      html += '<div class="section-heading">🔵 2. Bluetooth (Android ↔ Android — без Wi-Fi и интернета)</div>';
      html += '<p style="font-size:12px;color:#cbd5e1;margin:0 0 8px">Сначала спарьте два телефона в системных настройках Bluetooth. Затем один жмёт «Bluetooth Хост», а второй выбирает его ниже.</p>';
      html += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
        '<button class="px-btn green" id="mp-bt-host">🔵 Запустить Bluetooth Хост</button>' +
        '<button class="px-btn" id="mp-bt-refresh">🔄 Список спаренных телефонов</button>' +
        '</div>';
      var devs = CS.Net.getBluetoothDevices();
      if (!st.isAndroid) {
        html += '<div class="item-card">⚠️ Нативный Bluetooth доступен при запуске из Android APK на телефоне.</div>';
      } else if (devs.length === 0) {
        html += '<div class="item-card">Спаренных устройств пока не найдено (или дайте разрешение Bluetooth и нажмите «Обновить»).</div>';
      } else {
        html += '<div class="grid-cards">';
        devs.forEach(function (d) {
          html += '<div class="item-card"><div class="item-card-head"><span>📱 ' + d.name + '</span><span class="badge blue">' + d.address + '</span></div>' +
            '<button class="px-btn accent" data-bt-addr="' + d.address + '">🔵 Подключиться</button></div>';
        });
        html += '</div>';
      }
    } else if (mpTab === 'internet') {
      html += '<div class="section-heading">🌐 3. Интернет (WebRTC P2P — Android / iPhone / ПК из любого города)</div>';
      html += '<p style="font-size:12px;color:#cbd5e1;margin:0 0 8px">Прямое P2P-соединение без платного сервера: Хост создаёт код приглашения и шлёт другу в Telegram → друг вставляет его, получает ответный код и шлёт обратно Хосту!</p>';
      html += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
        '<button class="px-btn green" id="mp-rtc-create">🌐 1. Создать Интернет-код (Хост)</button>' +
        '</div>';
      html += '<label style="font-size:11px;color:#94a3b8">Ваш код (скопируйте и отправьте другу):</label>' +
        '<textarea id="mp-rtc-local" class="px-textarea" readonly placeholder="Нажмите «Создать Интернет-код» или «Принять код»...">' + (st.rtcLocalCode || '') + '</textarea>';
      html += '<label style="font-size:11px;color:#94a3b8;margin-top:6px;display:block">Вставьте код от друга (Offer — если вы клиент, Answer — если вы хост):</label>' +
        '<textarea id="mp-rtc-remote" class="px-textarea" placeholder="Вставьте сюда код от друга..."></textarea>';
      html += '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">' +
        '<button class="px-btn accent" id="mp-rtc-accept-offer">🔗 2. Я Клиент (принять Offer-код)</button>' +
        '<button class="px-btn green" id="mp-rtc-apply-answer">✅ 3. Я Хост (применить Answer-код)</button>' +
        '</div>';
    }

    body.innerHTML = html;

    if ($('mp-test-ping')) $('mp-test-ping').addEventListener('click', function () { CS.Net.sendTestPing(); });
    if ($('mp-disconnect')) $('mp-disconnect').addEventListener('click', function () { CS.Net.disconnectAll(); });
    if ($('mp-wifi-host')) $('mp-wifi-host').addEventListener('click', function () { CS.Net.startWifiHost(); });
    if ($('mp-wifi-join')) $('mp-wifi-join').addEventListener('click', function () { CS.Net.connectWifiClient($('mp-wifi-ip').value); });
    if ($('mp-bt-host')) $('mp-bt-host').addEventListener('click', function () { CS.Net.startBluetoothHost(); });
    if ($('mp-bt-refresh')) $('mp-bt-refresh').addEventListener('click', function () { renderMultiplayerModal(); });
    body.querySelectorAll('[data-bt-addr]').forEach(function (b) {
      b.addEventListener('click', function () { CS.Net.connectBluetoothClient(b.dataset.btAddr); });
    });
    if ($('mp-rtc-create')) $('mp-rtc-create').addEventListener('click', function () { CS.Net.createInternetOffer(); });
    if ($('mp-rtc-accept-offer')) $('mp-rtc-accept-offer').addEventListener('click', function () { CS.Net.acceptInternetOffer($('mp-rtc-remote').value); });
    if ($('mp-rtc-apply-answer')) $('mp-rtc-apply-answer').addEventListener('click', function () { CS.Net.applyInternetAnswer($('mp-rtc-remote').value); });
  }

  // ==================== ПАНЕЛЬ СЕО (СОБСТВЕННЫЙ СКЛАД ЗА 40 000 €+) ====================
  function renderCeoOverlay() {
    var modal = $('ceo-modal');
    var body = $('ceo-body');
    if (!modal || !body || !CS.CEO) return;

    var info = CS.CEO.getSummary();
    if (!info) return;
    var ceo = info.ceo;
    var s = CS.State.data;
    var rate = CS.CEO.UAH_PER_EUR || 45;
    var pctToFirst = Math.min(100, Math.round((info.moneyEur / 40000) * 100));

    var personalPool = CS.State.getTotalPersonalPool ? CS.State.getTotalPersonalPool() : 0;
    var personalEur = Math.round(personalPool / rate);
    var html = '<div class="ceo-top-stats">' +
      '<div><b>Капитал:</b> <span style="color:#4ade80">' + Math.round(s.money).toLocaleString('ru-RU') + ' ₴</span> <small style="color:#fde047">(≈ ' + info.moneyEur.toLocaleString('ru-RU') + ' €, курс 1 € = ' + rate + ' ₴)</small></div>' +
      (info.activeWh
        ? ('<div><b>Ваш склад:</b> <span style="color:#facc15">' + info.activeWh.icon + ' ' + info.activeWh.name + '</span> • Множитель: <b>×' + info.incomeMult + '</b> • Пассив: <b style="color:#4ade80">+' + info.passiveEur.toLocaleString('ru-RU') + ' €/цикл</b></div>')
        : ('<div><b>Цель на первый свой склад:</b> ' + info.moneyEur.toLocaleString('ru-RU') + ' € / 40 000 € (' + pctToFirst + '%)</div>')) +
      (personalPool > 0
        ? ('<div style="margin-top:6px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">' +
           '<span style="color:#fde047">👛 Личные деньги команды (выгрузки/чаевые): <b>' + personalPool.toLocaleString('ru-RU') + ' ₴ (' + personalEur.toLocaleString('ru-RU') + ' €)</b></span>' +
           '<button class="px-btn green" id="btn-ceo-pool-all">🏦 Скинуть в общую казну на покупку рентала!</button></div>')
        : '') +
      '</div>';

    html += '<div class="section-heading">🏢 1. Собственный камерный склад (выберите из 3 вариантов)</div><div class="grid-cards">';
    CS.CEO_WAREHOUSES.forEach(function (wh) {
      var owned = ceo.ownedWarehouses.indexOf(wh.id) !== -1;
      var isAct = ceo.activeWarehouseId === wh.id;
      var canBuy = s.money >= wh.priceUah;
      html += '<div class="item-card" style="' + (isAct ? 'box-shadow:inset 0 0 0 2px #facc15' : '') + '">';
      html += '<div class="item-card-head"><span>' + wh.icon + ' ' + wh.name + '</span><span class="badge ' + (owned ? 'ok' : 'warn') + '">' + (owned ? 'ВАШ' : (wh.priceEur.toLocaleString('ru-RU') + ' €')) + '</span></div>';
      html += '<div class="item-card-desc">' + wh.desc + '</div>';
      html += '<div class="item-meta"><span class="badge ok">Доход ×' + wh.incomeMult + '</span><span class="badge blue">Пассив +' + wh.passiveEurPerMin.toLocaleString('ru-RU') + ' €</span><span class="badge">' + wh.priceUah.toLocaleString('ru-RU') + ' ₴</span></div>';
      if (isAct && ceo.modeActive) {
        html += '<button class="px-btn" disabled>✅ Вы сейчас СЕО здесь</button>';
      } else if (owned) {
        html += '<button class="px-btn accent" data-ceo-wh="' + wh.id + '">👑 Управлять этим складом</button>';
      } else {
        html += '<button class="px-btn green" data-ceo-wh="' + wh.id + '"' + (canBuy ? '' : ' disabled') + '>Купить за ' + wh.priceEur.toLocaleString('ru-RU') + ' €</button>';
      }
      html += '</div>';
    });
    html += '</div>';

    if (info.activeWh) {
      html += '<div class="section-heading">📝 2. Крупные контракты СЕО (требуют репутацию базы ★)</div>';
      if (ceo.activeContracts.length > 0) {
        html += '<div class="grid-cards" style="margin-bottom:8px">';
        ceo.activeContracts.forEach(function (ac) {
          var acEur = ac.finalEur || ac.finalUsd || 0;
          html += '<div class="item-card" style="box-shadow:inset 0 0 0 1px #4ade80"><div class="item-card-head"><span>' + ac.icon + ' ' + ac.title + '</span><span class="badge ok">+' + acEur.toLocaleString('ru-RU') + ' €</span></div><div class="item-card-desc">Выполняется командой... Осталось: <b>' + Math.ceil(ac.timer) + ' сек</b></div></div>';
        });
        html += '</div>';
      }
      html += '<div class="grid-cards">';
      ceo.availableContracts.forEach(function (c) {
        var est = Math.round((c.rewardEur || c.rewardUsd || 2500) * info.incomeMult);
        var reqRep = c.minRep || 3.0;
        var hasRep = (s.reputation || 0) >= reqRep;
        html += '<div class="item-card"><div class="item-card-head"><span>' + c.icon + ' ' + c.title + '</span><span class="badge warn">~' + est.toLocaleString('ru-RU') + ' €</span></div>';
        html += '<div class="item-card-desc">Срок: ' + c.durSec + ' сек (~' + (est * rate).toLocaleString('ru-RU') + ' ₴) • Нужно: <b>' + reqRep.toFixed(1) + ' ★</b></div>';
        html += '<button class="px-btn green" data-ceo-sign="' + c.id + '"' + (!hasRep ? ' disabled' : '') + '>' + (hasRep ? '✍️ Подписать контракт' : '★ Нужна реп. ' + reqRep.toFixed(1)) + '</button></div>';
      });
      html += '</div>';

      html += '<div class="section-heading">👷 3. Команда вашего склада: нанять новых ИЛИ забрать со старого склада MOVIE SOLUTIONS</div>';
      html += '<div class="grid-cards">';
      CS.CEO_MARKET_STAFF.forEach(function (m) {
        var hired = ceo.hiredMarketIds.indexOf(m.id) !== -1;
        html += '<div class="item-card"><div class="item-card-head"><span>' + m.icon + ' ' + m.name + '</span><span class="badge ' + (hired ? 'ok' : 'warn') + '">' + (hired ? 'В ШТАТЕ' : (m.hireEur.toLocaleString('ru-RU') + ' €')) + '</span></div>';
        html += '<div class="item-card-desc">' + m.desc + '</div>';
        if (!hired) html += '<button class="px-btn accent" data-ceo-hire="' + m.id + '"' + (info.moneyEur >= m.hireEur ? '' : ' disabled') + '>Нанять нового (' + m.hireEur.toLocaleString('ru-RU') + ' €)</button>';
        html += '</div>';
      });
      CS.CREW_ROSTER.forEach(function (oldC) {
        var poached = ceo.poachedCrewIds.indexOf(oldC.id) !== -1;
        var isLesha = oldC.id === 'lesha';
        html += '<div class="item-card" style="box-shadow:inset 0 0 0 1px #38bdf8"><div class="item-card-head"><span>' + oldC.icon + ' ' + oldC.name + ' (из MOVIE SOLUTIONS)</span><span class="badge ' + (poached ? 'ok' : 'blue') + '">' + (poached ? 'В ФИЛИАЛЕ ✓' : (isLesha ? 'НОЧНОЙ' : '6 500 €')) + '</span></div>';
        html += '<div class="item-card-desc">' + oldC.roleTitle + ' — реально уйдёт со старой базы в ваш филиал (+15% к контрактам + 650 € пассивно).</div>';
        if (!poached && !isLesha) html += '<button class="px-btn" data-ceo-poach="' + oldC.id + '"' + (info.moneyEur >= 6500 ? '' : ' disabled') + '>🔄 Перевести в филиал СЕО (6 500 €)</button>';
        html += '</div>';
      });
      html += '</div>';

      html += '<div class="section-heading">📈 4. Инвестиции и расширение империи СЕО</div><div class="grid-cards">';
      CS.CEO_INVESTMENTS.forEach(function (inv) {
        var owned = ceo.investments.indexOf(inv.id) !== -1;
        html += '<div class="item-card"><div class="item-card-head"><span>' + inv.icon + ' ' + inv.name + '</span><span class="badge ' + (owned ? 'ok' : 'warn') + '">' + (owned ? 'АКТИВНО' : (inv.costEur.toLocaleString('ru-RU') + ' €')) + '</span></div>';
        html += '<div class="item-card-desc">' + inv.desc + '</div>';
        if (!owned) html += '<button class="px-btn green" data-ceo-inv="' + inv.id + '"' + (info.moneyEur >= inv.costEur ? '' : ' disabled') + '>Инвестировать (' + inv.costEur.toLocaleString('ru-RU') + ' €)</button>';
        html += '</div>';
      });
      html += '</div>';

      html += '<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="px-btn accent" id="btn-ceo-return-old" style="padding:10px 14px;font-size:14px">🔄 Вернуться на старый склад MOVIE SOLUTIONS (работать руками и докупить технику)</button>' +
        '</div>';
    } else {
      html += '<div class="item-card" style="margin-top:10px;color:#cbd5e1;font-size:12px">' +
        '💡 Работайте на складе MOVIE SOLUTIONS, копите <b>40 000 € (1 800 000 ₴)</b> — и вы сможете купить свой первый бутиковый рентал на Подоле, нанять команду и постепенно вырасти до международного кинохаба!' +
        '</div>';
    }

    body.innerHTML = html;

    body.querySelectorAll('[data-ceo-wh]').forEach(function (b) {
      b.addEventListener('click', function () {
        var res = CS.CEO.buyWarehouse(b.dataset.ceoWh);
        CS.UI && CS.UI.toast(res.msg, res.ok ? 'success' : 'danger');
        renderCeoOverlay();
      });
    });
    body.querySelectorAll('[data-ceo-sign]').forEach(function (b) {
      b.addEventListener('click', function () {
        var res = CS.CEO.signContract(b.dataset.ceoSign);
        CS.UI && CS.UI.toast(res.msg, res.ok ? 'success' : 'warn');
        renderCeoOverlay();
      });
    });
    body.querySelectorAll('[data-ceo-hire]').forEach(function (b) {
      b.addEventListener('click', function () {
        var res = CS.CEO.hireMarketStaff(b.dataset.ceoHire);
        CS.UI && CS.UI.toast(res.msg, res.ok ? 'success' : 'danger');
        renderCeoOverlay();
      });
    });
    body.querySelectorAll('[data-ceo-poach]').forEach(function (b) {
      b.addEventListener('click', function () {
        var res = CS.CEO.poachFromOldWarehouse(b.dataset.ceoPoach);
        CS.UI && CS.UI.toast(res.msg, res.ok ? 'success' : 'danger');
        renderCeoOverlay();
      });
    });
    body.querySelectorAll('[data-ceo-inv]').forEach(function (b) {
      b.addEventListener('click', function () {
        var res = CS.CEO.buyInvestment(b.dataset.ceoInv);
        CS.UI && CS.UI.toast(res.msg, res.ok ? 'success' : 'danger');
        renderCeoOverlay();
      });
    });
    if ($('btn-ceo-pool-all')) {
      $('btn-ceo-pool-all').addEventListener('click', function () {
        var res = CS.State.contributePersonalToTreasury('ALL');
        CS.UI && CS.UI.toast(res.msg, res.ok ? 'success' : 'warn');
        renderCeoOverlay();
        CS.UI && CS.UI.renderHud && CS.UI.renderHud();
      });
    }
    if ($('btn-ceo-return-old')) {
      $('btn-ceo-return-old').addEventListener('click', function () {
        CS.CEO.returnToOldWarehouse();
        CS.Menu.closeCeo();
      });
    }
  }

  // ==================== ПУБЛИЧНЫЙ API CS.Menu ====================
  CS.Menu = {
    isMenuOpen: function () { return menuMode !== 'PLAYING'; },
    isPauseMode: function () { return menuMode === 'PAUSE'; },
    isTitleMode: function () { return menuMode === 'TITLE'; },
    isSessionActive: function () { return sessionActive; },
    getMode: function () { return menuMode; },
    getView: function () { return menuView; },
    getMenuItems: buildNavItems,

    init: function () {
      if (CS.Net) CS.Net.setUiCallback(renderMultiplayerModal);

      // Применяем сохранённые настройки сразу при запуске
      if (CS.State && CS.State.getSettings) {
        applySettingsToRuntime(CS.State.getSettings());
      }

      // Кнопки окна мультиплеера и СЕО
      if ($('btn-close-mp')) $('btn-close-mp').addEventListener('click', function () { CS.Menu.closeMultiplayer(); });
      document.querySelectorAll('[data-mp-tab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          CS.Audio.click();
          mpTab = btn.dataset.mpTab;
          renderMultiplayerModal();
        });
      });
      if ($('btn-close-ceo')) $('btn-close-ceo').addEventListener('click', function () { CS.Menu.closeCeo(); });

      var autostart = false;
      try {
        autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
      } catch (e) {}
      if (autostart) {
        sessionActive = true;
        this.hide();
      } else {
        this.openTitle();
      }
    },

    openTitle: function () {
      menuMode = 'TITLE';
      menuView = 'HOME';
      sessionActive = false;
      focusedNavIdx = 0;
      if (CS.State && CS.State.data) CS.State.data.paused = true;
      var ov = $('main-menu-overlay');
      if (ov) ov.classList.remove('hidden');
      renderAll();
      startMenuCanvasAnim();
    },

    openPause: function () {
      if (!sessionActive) {
        this.openTitle();
        return;
      }
      menuMode = 'PAUSE';
      menuView = 'HOME';
      focusedNavIdx = 0;
      stopMenuCanvasAnim();
      if (CS.State && CS.State.data) CS.State.data.paused = true;
      var ov = $('main-menu-overlay');
      if (ov) ov.classList.remove('hidden');
      renderAll();
    },

    // Обратная совместимость: show(false) из игры открывает Паузу, show(true) открывает Титульник
    show: function (playIntro) {
      if (!playIntro && sessionActive) {
        this.openPause();
      } else {
        this.openTitle();
      }
    },

    hide: function () {
      menuMode = 'PLAYING';
      menuView = 'HOME';
      sessionActive = true;
      stopMenuCanvasAnim();
      var ov = $('main-menu-overlay');
      if (ov) ov.classList.add('hidden');
      if (CS.LayoutEdit && CS.LayoutEdit.cancelQuickDrag) CS.LayoutEdit.cancelQuickDrag(false);
      if (CS.State && CS.State.data) CS.State.data.paused = false;
      if (CS.Player && CS.Player.syncFromActiveActor) CS.Player.syncFromActiveActor();
    },

    setView: setView,

    handleKeyDown: function (e) {
      if (menuMode === 'PLAYING') return false;
      // Не перехватываем ввод в текстовых полях (например, в окне Кооператива / Импорта)
      var tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return false;

      var code = e.code;

      // Если открыт системный диалог подтверждения — пусть закрывается отдельно
      var dlg = $('game-dialog-modal');
      if (dlg && !dlg.classList.contains('hidden')) {
        if (code === 'Escape') {
          e.preventDefault();
          var cancelBtn = dlg.querySelector('[data-dialog-cancel], .px-btn:not(.green):not(.danger)');
          if (cancelBtn) cancelBtn.click();
          else dlg.classList.add('hidden');
          return true;
        }
        return true;
      }

      // Если открыто окно Кооператива или СЕО поверх меню — Esc закрывает его
      var mp = $('mp-modal');
      if (mp && !mp.classList.contains('hidden')) {
        if (code === 'Escape') { e.preventDefault(); this.closeMultiplayer(); }
        return true;
      }
      var ceo = $('ceo-modal');
      if (ceo && !ceo.classList.contains('hidden')) {
        if (code === 'Escape') { e.preventDefault(); this.closeCeo(); }
        return true;
      }

      if (code === 'Escape') {
        e.preventDefault();
        if (menuView !== 'HOME') {
          CS.Audio && CS.Audio.click && CS.Audio.click();
          setView('HOME');
        } else if (menuMode === 'PAUSE') {
          CS.Audio && CS.Audio.click && CS.Audio.click();
          this.hide();
        }
        return true;
      }

      var hasSave = CS.State.hasAnySave ? CS.State.hasAnySave() : false;
      var latestSave = CS.State.getLatestSaveSlot ? CS.State.getLatestSaveSlot() : null;
      var clickable = buildNavItems(menuMode, hasSave, latestSave).filter(function (it) { return !it.divider; });

      if (menuView === 'HOME' && clickable.length > 0) {
        if (code === 'ArrowDown' || code === 'KeyS') {
          e.preventDefault();
          focusedNavIdx = (focusedNavIdx + 1) % clickable.length;
          CS.Audio && CS.Audio.click && CS.Audio.click();
          renderNav();
          return true;
        }
        if (code === 'ArrowUp' || code === 'KeyW') {
          e.preventDefault();
          focusedNavIdx = (focusedNavIdx - 1 + clickable.length) % clickable.length;
          CS.Audio && CS.Audio.click && CS.Audio.click();
          renderNav();
          return true;
        }
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          var cur = clickable[focusedNavIdx];
          if (cur) handleNavAction(cur.id);
          return true;
        }
      }
      return true;
    },

    openMultiplayer: function () {
      var m = $('mp-modal');
      if (m) m.classList.remove('hidden');
      renderMultiplayerModal();
    },

    closeMultiplayer: function () {
      var m = $('mp-modal');
      if (m) m.classList.add('hidden');
    },

    openCeo: function () {
      var m = $('ceo-modal');
      if (m) m.classList.remove('hidden');
      renderCeoOverlay();
    },

    closeCeo: function () {
      var m = $('ceo-modal');
      if (m) m.classList.add('hidden');
    },

    refreshCeoIfOpen: function () {
      var m = $('ceo-modal');
      if (m && !m.classList.contains('hidden')) renderCeoOverlay();
    },

    openSettings: function () {
      if (this.openPause) this.openPause();
      else this.show(false);
      setView('SETTINGS');
    },

    closeSubModals: function () {
      var closed = false;
      var mp = $('mp-modal');
      if (mp && !mp.classList.contains('hidden')) { mp.classList.add('hidden'); closed = true; }
      var ceo = $('ceo-modal');
      if (ceo && !ceo.classList.contains('hidden')) { ceo.classList.add('hidden'); closed = true; }
      if (menuMode !== 'PLAYING' && menuView !== 'HOME') {
        setView('HOME');
        closed = true;
      }
      return closed;
    },
  };
})(window.CinemaSim);
