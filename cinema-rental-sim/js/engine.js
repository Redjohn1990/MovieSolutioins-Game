// ============================================================
// ГЛАВНЫЙ ИГРОВОЙ ДВИЖОК И ЦИКЛ (GAME LOOP)
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var lastTime = 0;

  var lastErrLogTs = 0;
  function safeStep(name, fn) {
    try {
      fn();
    } catch (err) {
      var now = Date.now();
      if (now - lastErrLogTs > 2000) {
        lastErrLogTs = now;
        console.error('[MOVIE SOLUTIONS loop:' + name + ']', err && err.stack ? err.stack : err);
      }
    }
  }

  function loop(timestamp) {
    requestAnimationFrame(loop);

    if (!lastTime) lastTime = timestamp;
    var dt = Math.min(0.05, Math.max(0, (timestamp - lastTime) / 1000));
    lastTime = timestamp;

    var timeSec = timestamp / 1000;

    safeStep('Player', function () { CS.Player.update(dt); });
    safeStep('Orders', function () { CS.Orders.update(dt); });
    safeStep('NPC', function () { CS.NPC.update(dt); });
    if (CS.FX) safeStep('FX', function () { CS.FX.update(dt); });
    if (CS.CEO) safeStep('CEO', function () { CS.CEO.update(dt); });
    if (CS.Net) safeStep('Net', function () { CS.Net.update(dt); });
    safeStep('UI', function () { CS.UI.update(dt); });
    if (!(CS.Menu && CS.Menu.isTitleMode && CS.Menu.isTitleMode())) {
      safeStep('Renderer', function () { CS.Renderer.render(timeSec); });
    }
  }

  function boot() {
    CS.Sprites.init();
    CS.Map.init();
    CS.State.init();
    if (CS.CEO) CS.CEO.ensureState();
    CS.Map.rebuildCollisions();
    CS.State.assignItemsToRacks();

    CS.Player.init();
    CS.Renderer.init(document.getElementById('game-canvas'));
    CS.UI.init();

    // Если активных заказов ещё нет (первый запуск) — запускаем смену
    var s = CS.State.data;
    if (s.orders.length === 0 && s.timeMin <= CS.DAY_START_MIN + 2) {
      CS.Orders.startDay();
    }

    // Показываем современное главное меню (без принудительной блокирующей заставки)
    if (CS.Menu) CS.Menu.init();

    // Автосохранение каждые 40 секунд + при сворачивании/закрытии (ТОЛЬКО если игровая сессия активна!)
    var safeAutoSave = function () {
      var sessionOn = !CS.Menu || !CS.Menu.isSessionActive || CS.Menu.isSessionActive();
      if (sessionOn && CS.State && CS.State.data && !CS.State.data.dayOver) {
        CS.State.save();
      }
    };
    setInterval(function () {
      if (!(CS.Menu && CS.Menu.isMenuOpen())) safeAutoSave();
    }, 40000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') safeAutoSave();
    });
    window.addEventListener('pagehide', safeAutoSave);
    window.addEventListener('beforeunload', safeAutoSave);

    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.CinemaSim);
