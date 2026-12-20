// ============================================================
// ДОП. РЕЖИМ «1AC В ПАВИЛЬОНЕ»: ПОМОЩНИК ОПЕРАТОРА НА СЪЁМКЕ КЛИПА!
// 8-ЧАСОВАЯ СМЕНА (ДО 30 000+ ₴), ЖИВЫЕ ЗАДАЧИ 1AC (ФОКУС HI-5,
// БАТАРЕИ, CODEX, ОПТИКА, ХЛОПУШКА) ПРИ ПОЛНОСТЬЮ АВТОНОМНОМ СКЛАДЕ!
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var T = CS.TILE_SIZE;
  var SHIFT_DURATION_MIN = 480; // 8 игровых часов!
  var BASE_SHIFT_PAY = 30000;   // 30 000 ₴ за полную 8-часовую смену клипа!

  var CLIP_TITLES = [
    '«Неонові вогні Києва»',
    '«Нічний ритм»',
    '«Шлях до мрії»',
    '«Стихія кадру»',
    '«У світлі софітів»',
    '«Голос великого міста»',
    '«Кіно без дублів»',
  ];

  // Рабочие точки внутри Большого Павильона (x=2..25, y=25..32)
  var PAV_SPOTS = {
    CAMERA_DOLLY: { tx: 13, ty: 29, label: 'Камера ALEXA 35 (Долли)' },
    DIT_DESK:     { tx: 19, ty: 28, label: 'DIT-станция / Плейбек' },
    LENS_CART:    { tx: 18, ty: 31, label: 'Операторская тележка' },
    CYC_CENTER:   { tx: 7,  ty: 29, label: 'Циклорама (Сцена)' },
  };

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function ensureState() {
    var s = CS.State && CS.State.data;
    if (!s) return null;
    if (!s.shoot1ac) {
      s.shoot1ac = {
        active: false,
        shiftRunning: false,
        starId: null,
        starName: '',
        clipTitle: '',
        elapsedMin: 0,
        durationMin: SHIFT_DURATION_MIN,
        basePay: BASE_SHIFT_PAY,
        tasksDone: 0,
        tasksMissed: 0,
        quality: 82,
        bonusEarned: 0,
        warehouseStartMoney: 0,
        clipsCompleted: 0,
        totalEarned: 0,
        currentTask: null,
        nextTaskDelay: 1.5,
        actor: {
          x: 13 * T + 8,
          y: 29 * T + 8,
          facing: 'down',
          walkFrame: 0,
          targetX: null,
          targetY: null,
          speech: null,
          speechTimer: 0,
        },
      };
    }
    return s.shoot1ac;
  }

  function sayActor(st, text, dur) {
    if (!st || !st.actor) return;
    st.actor.speech = text;
    st.actor.speechTimer = dur || 3.2;
  }

  function getStarObj(st) {
    var s = CS.State && CS.State.data;
    if (!s || !s.celebrities || s.celebrities.length === 0) return null;
    if (st && st.starId) {
      var found = s.celebrities.find(function (c) { return c.id === st.starId; });
      if (found) return found;
    }
    return s.celebrities[0];
  }

  function spawnNextTask(st) {
    var star = getStarObj(st);
    var starX = star ? star.x : (10 * T + 8);
    var starY = star ? star.y : (29 * T + 8);
    var starName = star ? star.name : 'Звезда';

    var taskPool = [
      {
        type: 'FOCUS_PULL',
        icon: '🎯',
        title: 'Потянуть фокус (ARRI Hi-5)!',
        desc: starName + ' движется к камере — подойди и поймай резкость в зелёной зоне!',
        targetX: PAV_SPOTS.CAMERA_DOLLY.tx * T + 8,
        targetY: PAV_SPOTS.CAMERA_DOLLY.ty * T + 8,
        targetLabel: '🎯 КАМЕРА / ФОКУС',
        maxTimer: 26,
        isFocusMinigame: true,
        focusActive: false,
        focusPos: 0.1,
        focusDir: 1,
        focusSpeed: 1.35,
        zoneStart: 0.38,
        zoneWidth: 0.24,
        rewardQuality: 6,
        bonusUah: 1200,
      },
      {
        type: 'SLATE',
        icon: '🎬',
        title: 'Отбить хлопушку (Кадр / Дубль)!',
        desc: 'Режиссёр кричит «Мотор!» — подбеги к ' + starName + ' и отбей хлопушку!',
        targetX: starX,
        targetY: starY,
        targetLabel: '🎬 ХЛОПУШКА: ' + starName,
        maxTimer: 24,
        rewardQuality: 5,
        bonusUah: 900,
      },
      {
        type: 'BATTERY_SWAP',
        icon: '🔋',
        title: 'Срочно сменить V-Mount на камере!',
        desc: 'Заряд на ALEXA 35 упал до 6% — смени батарею на площадке!',
        targetX: PAV_SPOTS.CAMERA_DOLLY.tx * T + 8,
        targetY: PAV_SPOTS.CAMERA_DOLLY.ty * T + 8,
        targetLabel: '🔋 ЗАМЕНА БАТАРЕИ',
        maxTimer: 22,
        rewardQuality: 5,
        bonusUah: 850,
      },
      {
        type: 'LENS_SWAP',
        icon: '🔭',
        title: 'Переставить оптику (Cooke → 85mm)!',
        desc: 'Оператор просит крупный план + ND 0.9 — возьми объектив на тележке!',
        targetX: PAV_SPOTS.LENS_CART.tx * T + 8,
        targetY: PAV_SPOTS.LENS_CART.ty * T + 8,
        targetLabel: '🔭 СМЕНА ОПТИКИ',
        maxTimer: 25,
        rewardQuality: 6,
        bonusUah: 1000,
      },
      {
        type: 'CODEX_DUMP',
        icon: '💾',
        title: 'Отнести карту Codex 2TB на DIT!',
        desc: 'Карта заполнена на 98%! Сдай дубли на DIT-станцию для бэкапа!',
        targetX: PAV_SPOTS.DIT_DESK.tx * T + 8,
        targetY: PAV_SPOTS.DIT_DESK.ty * T + 8,
        targetLabel: '💾 DIT БЭКАП CODEX',
        maxTimer: 24,
        rewardQuality: 6,
        bonusUah: 1100,
      },
      {
        type: 'FLOOR_MARK',
        icon: '📏',
        title: 'Отмерить фокус и наклеить метку!',
        desc: 'Поставь Т-метку гаффером на циклораме для ' + starName + '!',
        targetX: PAV_SPOTS.CYC_CENTER.tx * T + 8,
        targetY: PAV_SPOTS.CYC_CENTER.ty * T + 8,
        targetLabel: '📏 МЕТКА НА ЦИКЛОРАМЕ',
        maxTimer: 24,
        rewardQuality: 5,
        bonusUah: 850,
      },
    ];

    var chosen = pick(taskPool);
    chosen.id = CS.State.genId('t1ac');
    chosen.timer = chosen.maxTimer;
    st.currentTask = chosen;

    if (star && Math.random() < 0.7) {
      CS.NPC && CS.NPC.say(star, pick([
        'Асистенте 1AC, ти готовий? Знімаємо дубль!',
        'Перевір фокус, будь ласка — зараз буде проліт!',
        'Супер темп у Павільйоні MOVIE SOLUTIONS! Мотор!',
      ]), 3.5);
    }
    if (CS.Audio && CS.Audio.newOrder) CS.Audio.newOrder();
  }

  function completeCurrentTask(st, perfectFocus) {
    var task = st.currentTask;
    if (!task) return;
    st.tasksDone += 1;
    var qAdd = task.rewardQuality + (perfectFocus ? 4 : 0);
    st.quality = Math.min(100, st.quality + qAdd);
    var bAdd = task.bonusUah + (perfectFocus ? 600 : 0);
    st.bonusEarned += bAdd;

    // Каждая выполненная задача чуть приближает завершение сцены (дополнительно +18 мин съёмочного прогресса!)
    st.elapsedMin = Math.min(st.durationMin, st.elapsedMin + 18);

    if (CS.Audio && CS.Audio.prepDone) CS.Audio.prepDone();
    if (CS.FX && CS.FX.trigger) {
      CS.FX.trigger('PREP_DONE', st.actor.x, st.actor.y - 10, {
        label: perfectFocus ? '🎯 ИДЕАЛЬНЫЙ ФОКУС!' : (task.icon + ' СНЯТО ✓'),
      });
    }
    if (CS.Player && CS.Player.spawnParticles) {
      CS.Player.spawnParticles(st.actor.x, st.actor.y - 8, perfectFocus ? '#facc15' : '#4ade80', 12);
    }

    var replyMap = {
      FOCUS_PULL: perfectFocus ? 'Різкість як бритва! Оператор в захваті! 🎯' : 'Фокус зловив, дубль у скарбничці! 🎯',
      SLATE: 'Кадр 14, дубль 2 — *ХЛОП!* Мотор! 🎬',
      BATTERY_SWAP: 'Свіжий V-Mount на камері — живлення 100%! 🔋',
      LENS_SWAP: 'Cooke 85mm + ND 0.9 встановлено чисто! 🔭',
      CODEX_DUMP: 'Дублі з Codex злито в 2 копії на DIT! 💾',
      FLOOR_MARK: 'Т-мітка гаффером на циклорамі готова! 📏',
    };
    sayActor(st, replyMap[task.type] || 'Зроблено! Працюємо далі!', 3.0);

    st.currentTask = null;
    st.nextTaskDelay = 2.6;

    if (st.elapsedMin >= st.durationMin) {
      finishShift(st, false);
    }
  }

  function finishShift(st, isPartial) {
    if (!st || !st.shiftRunning) return 0;
    var s = CS.State.data;
    var frac = Math.max(0, Math.min(1, st.elapsedMin / Math.max(1, st.durationMin)));
    var qualMult = 0.75 + (st.quality / 100) * 0.35; // от 0.75× до 1.10×!
    var baseEarned = Math.round(st.basePay * frac * qualMult);
    var totalPay = Math.max(0, baseEarned + Math.round(st.bonusEarned * 0.5));
    if (!isPartial && st.tasksDone >= 4) {
      // Полная 8-часовая смена гарантирует достойный гонорар ~28 000 – 36 000 ₴!
      totalPay = Math.max(26000, Math.min(38000, totalPay));
    }

    st.shiftRunning = false;
    st.currentTask = null;
    if (totalPay > 0) {
      CS.State.addMoney(totalPay, 'rentalIncome', st.actor.x, st.actor.y - 16);
      st.totalEarned += totalPay;
      if (!isPartial) st.clipsCompleted += 1;
      CS.State.changeReputation(isPartial ? 0.15 : 0.40, st.actor.x, st.actor.y - 24);
      if (CS.Audio && CS.Audio.deliveryFanfare) CS.Audio.deliveryFanfare();
      CS.Audio.cashRegister();
      var lbl = isPartial
        ? ('🎬 Смена 1AC завершена досрочно (' + (st.elapsedMin / 60).toFixed(1) + 'ч): гонорар +' + totalPay.toLocaleString('ru-RU') + ' ₴!')
        : ('🏆 Клип ' + st.clipTitle + ' (' + st.starName + ') СНЯТ за 8 часов! Гонорар 1AC: +' + totalPay.toLocaleString('ru-RU') + ' ₴!');
      CS.State.pushRadio('🎬 1AC Павильон', lbl, 'ok');
      CS.UI && CS.UI.toast(lbl, 'success');
    }
    CS.State.save();
    CS.UI && CS.UI.render1ACPanel && CS.UI.render1ACPanel();
    return totalPay;
  }

  CS.Mode1AC = {
    isActive: function () {
      var st = ensureState();
      return !!(st && st.active);
    },

    getState: function () {
      return ensureState();
    },

    isInPavilion: function (actorOrPos) {
      var target = actorOrPos;
      if (!target) {
        if (CS.Player && typeof CS.Player.x === 'number' && typeof CS.Player.y === 'number') {
          target = CS.Player;
        } else if (CS.State && CS.State.getActiveActor) {
          target = CS.State.getActiveActor();
        }
      }
      if (!target || typeof target.x !== 'number' || typeof target.y !== 'number') return false;
      var tx = target.x / T;
      var ty = target.y / T;
      // Большой Павильон (включая площадку, проход и вход у циклорамы)
      return tx >= 1 && tx <= 27 && ty >= 24 && ty <= 34;
    },

    enter: function (opts) {
      var s = CS.State && CS.State.data;
      if (!s) return false;
      if (CS.State.hasDepartment && !CS.State.hasDepartment('dept_pavilion')) {
        CS.Audio.error();
        CS.UI && CS.UI.toast('🔒 Сначала купите «Большой Кинопавильон» в Магазине → Отделы!', 'warn');
        return false;
      }
      if (s.isNightShift) {
        CS.Audio.error();
        CS.UI && CS.UI.toast('🌙 Ночью Павильон закрыт — съёмки клипов начинаются утром с 09:00!', 'warn');
        return false;
      }
      var inPav = (opts && opts.fromPavilion) ? true : this.isInPavilion();
      if (!inPav) {
        CS.Audio.click();
        if (CS.Player && CS.Player.walkToStation) {
          CS.Player.walkToStation('pavilion_set');
        }
        CS.UI && CS.UI.toast('🎬 Режим 1AC (Клип) доступен только в Павильоне — идём в Павильон!', 'warn');
        return false;
      }
      if (CS.LayoutEdit && CS.LayoutEdit.active) CS.LayoutEdit.close();
      var st = ensureState();
      st.active = true;
      // Переводим выбранного складского героя в авто-режим, чтобы ВЕСЬ склад жил и зарабатывал сам!
      if (!s.activeCrewAuto) {
        var curHero = CS.State.getActiveActor();
        if (curHero) {
          curHero.aiState = (curHero.id === 'krasnozhon') ? 'ROAM' : 'IDLE';
          curHero.path = [];
          curHero.workTimer = 0.2;
          curHero.statusText = '🤖 Склад работает автономно';
        }
      }
      st.warehouseStartMoney = Math.round(s.money || 0);
      st.actor.targetX = null;
      st.actor.targetY = null;
      sayActor(st, 'Я на майданчику Павільйону! Готовий знімати кліп як 1AC! 🎬', 3.6);
      CS.Audio.click();
      CS.UI && CS.UI.toast('🎬 Режим 1AC в Павильоне! Весь склад MOVIE SOLUTIONS теперь работает полностью автономно!', 'success');
      CS.UI && CS.UI.renderHud && CS.UI.renderHud();
      CS.UI && CS.UI.render1ACPanel && CS.UI.render1ACPanel();
      return true;
    },

    exit: function (switchToCrewId) {
      var st = ensureState();
      if (!st || !st.active) return;
      st.active = false;
      var s = CS.State.data;
      if (switchToCrewId) {
        CS.State.switchActiveCrew(switchToCrewId);
      } else {
        var act = CS.State.getActiveActor();
        if (act) {
          act.aiState = 'PLAYER';
          act.path = [];
          act.statusText = 'Под вашим управлением';
        }
        s.activeCrewAuto = false;
        CS.Player && CS.Player.syncFromActiveActor && CS.Player.syncFromActiveActor();
      }
      CS.UI && CS.UI.renderHud && CS.UI.renderHud();
      CS.UI && CS.UI.render1ACPanel && CS.UI.render1ACPanel();
    },

    startClipShift: function (starId) {
      var s = CS.State && CS.State.data;
      var st = ensureState();
      if (!s || !st) return false;
      if (s.isNightShift) {
        CS.UI && CS.UI.toast('🌙 Ночью Павильон закрыт — дождитесь утра!', 'warn');
        return false;
      }
      var list = s.celebrities || [];
      var chosenStar = (starId && list.find(function (c) { return c.id === starId; })) || pick(list) || { id: 'cel_dorofeeva', name: 'DOROFEEVA' };
      st.shiftRunning = true;
      st.starId = chosenStar.id;
      st.starName = chosenStar.name;
      st.clipTitle = pick(CLIP_TITLES);
      st.elapsedMin = 0;
      st.durationMin = SHIFT_DURATION_MIN;
      st.basePay = BASE_SHIFT_PAY;
      st.tasksDone = 0;
      st.tasksMissed = 0;
      st.quality = 80;
      st.bonusEarned = 0;
      st.currentTask = null;
      st.nextTaskDelay = 0.8;
      st.warehouseStartMoney = Math.round(s.money || 0);
      st.actor.x = 13 * T + 8;
      st.actor.y = 29 * T + 8;
      sayActor(st, 'Поїхали! Знімаємо кліп ' + st.clipTitle + ' для ' + st.starName + '! 🎬', 3.8);
      if (CS.Audio && CS.Audio.deliveryFanfare) CS.Audio.deliveryFanfare();
      CS.State.pushRadio('🎬 Павильон', 'Начата 8-часовая смена 1AC: съёмка клипа ' + st.clipTitle + ' (' + st.starName + ')! Ставка ~30 000 ₴. Склад работает автономно!', 'ok');
      CS.UI && CS.UI.toast('🎬 Стартовала 8-часовая смена 1AC с ' + st.starName + ' (ставка ~30 000 ₴)!', 'success');
      CS.UI && CS.UI.render1ACPanel && CS.UI.render1ACPanel();
      return true;
    },

    finishShiftEarly: function () {
      var st = ensureState();
      if (!st || !st.shiftRunning) return 0;
      return finishShift(st, true);
    },

    handleTap: function (wx, wy) {
      var st = ensureState();
      if (!st || !st.active) return;
      // Ограничиваем движение 1AC внутри Большого Павильона (x=2..29, y=25..34)
      var cx = Math.max(2 * T + 8, Math.min(25 * T + 8, wx));
      var cy = Math.max(25 * T + 8, Math.min(32 * T + 8, wy));

      // Если тапнули рядом с активной задачей и уже близко — сразу выполняем!
      if (st.currentTask && Math.hypot(wx - st.currentTask.targetX, wy - st.currentTask.targetY) < 28 &&
          Math.hypot(st.actor.x - st.currentTask.targetX, st.actor.y - st.currentTask.targetY) < 38) {
        this.triggerAction();
        return;
      }

      st.actor.targetX = cx;
      st.actor.targetY = cy;
    },

    // Выполнить текущую задачу 1AC (или поймать фокус в мини-игре ARRI Hi-5!)
    triggerAction: function () {
      var st = ensureState();
      if (!st || !st.active || !st.shiftRunning) return false;
      var task = st.currentTask;
      if (!task) return false;

      // Если уже открыта мини-игра фокуса Hi-5 — фиксируем резкость!
      if (task.isFocusMinigame && task.focusActive) {
        return this.catchFocusRing();
      }

      var dist = Math.hypot(st.actor.x - task.targetX, st.actor.y - task.targetY);
      if (dist > 44) {
        // Автоматически бежим прямо к точке задачи!
        st.actor.targetX = Math.max(2 * T + 8, Math.min(25 * T + 8, task.targetX));
        st.actor.targetY = Math.max(25 * T + 8, Math.min(32 * T + 8, task.targetY));
        sayActor(st, 'Біжу до точки: ' + task.targetLabel + '!', 2.0);
        return false;
      }

      if (task.isFocusMinigame) {
        task.focusActive = true;
        task.focusPos = 0.08;
        task.focusDir = 1;
        CS.Audio.click();
        CS.UI && CS.UI.render1ACPanel && CS.UI.render1ACPanel();
        return true;
      }

      completeCurrentTask(st, false);
      CS.UI && CS.UI.render1ACPanel && CS.UI.render1ACPanel();
      return true;
    },

    catchFocusRing: function () {
      var st = ensureState();
      if (!st || !st.currentTask || !st.currentTask.isFocusMinigame) return false;
      var task = st.currentTask;
      var inZone = (task.focusPos >= task.zoneStart && task.focusPos <= task.zoneStart + task.zoneWidth);
      var center = task.zoneStart + task.zoneWidth / 2;
      var isPerfect = Math.abs(task.focusPos - center) <= task.zoneWidth * 0.25;
      task.focusActive = false;

      if (inZone) {
        completeCurrentTask(st, isPerfect);
      } else {
        st.quality = Math.max(40, st.quality - 6);
        CS.Audio.error();
        sayActor(st, 'Ой, трохи промахнувся по фокусу! Спробую ще раз! 🎯', 2.4);
        CS.UI && CS.UI.toast('🎯 Фокус чуть смазался (-6% качества) — попробуйте поймать зелёную зону!', 'warn');
        task.focusActive = true;
      }
      CS.UI && CS.UI.render1ACPanel && CS.UI.render1ACPanel();
      return inZone;
    },

    update: function (dt, moveDx, moveDy) {
      var s = CS.State && CS.State.data;
      var st = ensureState();
      if (!s || !st || s.paused || s.dayOver) return;

      // Если наступила ночь (18:00), а смена 1AC ещё шла — честно закрываем и выплачиваем заработанное!
      if (s.isNightShift) {
        if (st.shiftRunning) finishShift(st, true);
        if (st.active) {
          this.exit('lesha');
          CS.UI && CS.UI.toast('🌙 18:00 — Павильон закрыт, возвращаемся к ночной смене Лёши!', 'info');
        }
        return;
      }

      var realDt = dt * (s.speedMultiplier || 1);
      var act = st.actor;
      if (act.speechTimer > 0) {
        act.speechTimer -= realDt;
        if (act.speechTimer <= 0) act.speech = null;
      }

      // Движение ассистента 1AC по Павильону (WASD / тач / тап-навигация)
      if (st.active) {
        var spd = 118;
        var dx = moveDx || 0, dy = moveDy || 0;
        var len = Math.hypot(dx, dy);
        if (len > 0) {
          act.targetX = null;
          act.targetY = null;
          dx /= len; dy /= len;
          act.x = Math.max(2 * T + 8, Math.min(25 * T + 8, act.x + dx * spd * dt));
          act.y = Math.max(25 * T + 8, Math.min(32 * T + 8, act.y + dy * spd * dt));
          act.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
          act.walkFrame += dt * 9;
        } else if (act.targetX != null && act.targetY != null) {
          var tdx = act.targetX - act.x, tdy = act.targetY - act.y;
          var tdist = Math.hypot(tdx, tdy);
          if (tdist < 4) {
            act.x = act.targetX; act.y = act.targetY;
            act.targetX = null; act.targetY = null;
            act.walkFrame = 0;
            // Пришли точно на маркер задачи — выполняем автоматически!
            if (st.currentTask && Math.hypot(act.x - st.currentTask.targetX, act.y - st.currentTask.targetY) < 42) {
              this.triggerAction();
            }
          } else {
            act.x += (tdx / tdist) * Math.min(spd * dt, tdist);
            act.y += (tdy / tdist) * Math.min(spd * dt, tdist);
            act.facing = Math.abs(tdx) > Math.abs(tdy) ? (tdx > 0 ? 'right' : 'left') : (tdy > 0 ? 'down' : 'up');
            act.walkFrame += dt * 9;
          }
        } else {
          act.walkFrame = 0;
        }
      }

      // Течение 8-часовой съёмочной смены (480 игровых минут, синхронизировано в приятном темпе ~3.5–4 мин реала на 1x)
      if (st.shiftRunning) {
        // Чуть ускоряем счётчик смены клипа (2.1 мин/сек на 1x + бонусы за выполненные задачи), чтобы 8ч смена ощущалась динамично!
        st.elapsedMin = Math.min(st.durationMin, st.elapsedMin + realDt * 2.1);

        if (st.currentTask) {
          var t = st.currentTask;
          // Обновляем координаты, если задача привязана к живой звезде
          if (t.type === 'SLATE') {
            var star = getStarObj(st);
            if (star) { t.targetX = star.x; t.targetY = star.y; }
          }
          // Бегунок мини-игры фокуса ARRI Hi-5
          if (t.isFocusMinigame && t.focusActive) {
            t.focusPos += t.focusDir * t.focusSpeed * dt;
            if (t.focusPos >= 0.96) { t.focusPos = 0.96; t.focusDir = -1; }
            if (t.focusPos <= 0.04) { t.focusPos = 0.04; t.focusDir = 1; }
          }
          t.timer -= realDt;
          if (t.timer <= 0) {
            st.tasksMissed += 1;
            st.quality = Math.max(40, st.quality - 8);
            st.currentTask = null;
            st.nextTaskDelay = 2.2;
            CS.Audio.error();
            sayActor(st, 'Не встиг на дубль — перезнімаємо наступний! ⏱️', 2.8);
            CS.UI && CS.UI.toast('⏱️ Не успели выполнить задачу 1AC (-8% качества клипа)!', 'warn');
          }
        } else {
          st.nextTaskDelay -= realDt;
          if (st.nextTaskDelay <= 0) {
            spawnNextTask(st);
          }
        }

        if (st.elapsedMin >= st.durationMin) {
          finishShift(st, false);
        }
      }
    },
  };
})(window.CinemaSim);
