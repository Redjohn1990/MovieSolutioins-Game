// ============================================================
// ЗВУКОВОЙ ДВИЖОК v5 (WEB AUDIO API) — МИКШЕР КАНАЛОВ,
// ДЕЙСТВИЯ ПЕРСОНАЖЕЙ, РЕПЛИКИ, ПВО, ШАХЕДЫ И БАЛЛИСТИКА
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var ctx = null;
  var masterGain = null;
  var busGains = { actions: null, ui: null, alerts: null, voices: null };
  var unlocked = false;
  var lastVoiceTs = 0;
  var lastRadioTs = 0;
  var lastScooterTs = 0;
  var lastCartRollTs = 0;

  var config = {
    enabled: true,
    masterVolume: 85,      // 0..100 — общая громкость
    actionsVolume: 85,     // 0..100 — действия персонажей (шаги, кейсы, преп, ремонт, гаджеты)
    uiVolume: 80,          // 0..100 — интерфейс, касса, SMS, заказы
    alertsVolume: 85,      // 0..100 — сирена, ПВО, Шахеды, баллистика, генератор
    footstepsEnabled: true,
    voicesEnabled: true,
  };

  function clampVol(v, fallback) {
    var n = Number(v);
    if (!isFinite(n)) return fallback;
    return Math.max(0, Math.min(100, Math.round(n)));
  }

  function syncGains() {
    if (!ctx || !masterGain) return;
    var now = ctx.currentTime;
    var m = config.enabled ? (config.masterVolume / 100) : 0;
    try {
      masterGain.gain.setTargetAtTime(m, now, 0.015);
      if (busGains.actions) busGains.actions.gain.setTargetAtTime(config.actionsVolume / 100, now, 0.015);
      if (busGains.ui) busGains.ui.gain.setTargetAtTime(config.uiVolume / 100, now, 0.015);
      if (busGains.alerts) busGains.alerts.gain.setTargetAtTime(config.alertsVolume / 100, now, 0.015);
      if (busGains.voices) busGains.voices.gain.setTargetAtTime(config.voicesEnabled ? (config.actionsVolume / 100) : 0, now, 0.015);
    } catch (e) {
      masterGain.gain.value = m;
    }
  }

  function ensureContext(fromGesture) {
    if (!config.enabled || config.masterVolume <= 0) return null;
    if (fromGesture) unlocked = true;
    if (!unlocked) return null;
    if (!ctx) {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.connect(ctx.destination);
      busGains.actions = ctx.createGain();
      busGains.ui = ctx.createGain();
      busGains.alerts = ctx.createGain();
      busGains.voices = ctx.createGain();
      busGains.actions.connect(masterGain);
      busGains.ui.connect(masterGain);
      busGains.alerts.connect(masterGain);
      busGains.voices.connect(masterGain);
      syncGains();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function getBusNode(c, busName) {
    if (busName && busGains[busName]) return busGains[busName];
    return busGains.actions || masterGain || c.destination;
  }

  function onFirstUserGesture() {
    ensureContext(true);
    window.removeEventListener('pointerdown', onFirstUserGesture, true);
    window.removeEventListener('keydown', onFirstUserGesture, true);
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('pointerdown', onFirstUserGesture, true);
    window.addEventListener('keydown', onFirstUserGesture, true);
  }

  function tone(freq, dur, type, vol, delay, slideTo, busName) {
    var c = ensureContext(false);
    if (!c) return;
    var now = c.currentTime + (delay || 0);
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(Math.max(18, freq), now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(18, slideTo), now + dur);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol || 0.12, now + Math.min(0.015, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(getBusNode(c, busName));
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  function noise(dur, vol, filterFreq, delay, filterType, busName) {
    var c = ensureContext(false);
    if (!c) return;
    var now = c.currentTime + (delay || 0);
    var bufLen = Math.max(16, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, bufLen, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
    var src = c.createBufferSource();
    src.buffer = buf;

    var filter = c.createBiquadFilter();
    filter.type = filterType || 'bandpass';
    filter.frequency.setValueAtTime(filterFreq || 1200, now);

    var gain = c.createGain();
    gain.gain.setValueAtTime(vol || 0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(getBusNode(c, busName));
    src.start(now);
  }

  CS.Audio = {
    unlock: function () { ensureContext(true); },

    isEnabled: function () { return config.enabled; },

    setEnabled: function (flag) {
      config.enabled = !!flag;
      syncGains();
      return config.enabled;
    },

    getConfig: function () {
      return {
        enabled: config.enabled,
        masterVolume: config.masterVolume,
        actionsVolume: config.actionsVolume,
        uiVolume: config.uiVolume,
        alertsVolume: config.alertsVolume,
        footstepsEnabled: config.footstepsEnabled,
        voicesEnabled: config.voicesEnabled,
      };
    },

    applyConfig: function (partial) {
      if (!partial || typeof partial !== 'object') return this.getConfig();
      if (typeof partial.enabled === 'boolean') config.enabled = partial.enabled;
      if (typeof partial.soundEnabled === 'boolean') config.enabled = partial.soundEnabled;
      if (partial.masterVolume !== undefined) config.masterVolume = clampVol(partial.masterVolume, config.masterVolume);
      if (partial.actionsVolume !== undefined) config.actionsVolume = clampVol(partial.actionsVolume, config.actionsVolume);
      if (partial.uiVolume !== undefined) config.uiVolume = clampVol(partial.uiVolume, config.uiVolume);
      if (partial.alertsVolume !== undefined) config.alertsVolume = clampVol(partial.alertsVolume, config.alertsVolume);
      if (typeof partial.footstepsEnabled === 'boolean') config.footstepsEnabled = partial.footstepsEnabled;
      if (typeof partial.voicesEnabled === 'boolean') config.voicesEnabled = partial.voicesEnabled;
      syncGains();
      return this.getConfig();
    },

    toggle: function () {
      config.enabled = !config.enabled;
      syncGains();
      if (config.enabled) this.click();
      return config.enabled;
    },

    testBus: function (bus) {
      ensureContext(true);
      if (bus === 'actions') {
        this.pelicanLatch();
        this.wrenchTurn();
      } else if (bus === 'ui') {
        this.cashRegister();
      } else if (bus === 'alerts') {
        this.airAlert();
      } else if (bus === 'voices') {
        lastVoiceTs = 0;
        this.voiceBlip('kuzmenko');
      } else {
        this.click();
      }
    },

    // ==================== ИНТЕРФЕЙС И ОПОВЕЩЕНИЯ (UI BUS) ====================
    click: function () {
      tone(660, 0.045, 'square', 0.07, 0, 880, 'ui');
    },

    heroSwitch: function () {
      noise(0.025, 0.04, 2600, 0, 'bandpass', 'ui');
      tone(740, 0.04, 'triangle', 0.08, 0, 1080, 'ui');
      tone(1080, 0.05, 'sine', 0.06, 0.045, 1280, 'ui');
    },

    newOrder: function () {
      tone(587, 0.09, 'square', 0.08, 0, null, 'ui');
      tone(880, 0.09, 'square', 0.08, 0.10, null, 'ui');
      tone(1174, 0.16, 'square', 0.08, 0.20, null, 'ui');
    },

    smsPing: function () {
      tone(1200, 0.06, 'sine', 0.10, 0, null, 'ui');
      tone(1600, 0.08, 'sine', 0.10, 0.08, null, 'ui');
      tone(1200, 0.06, 'sine', 0.08, 0.17, null, 'ui');
      tone(1800, 0.12, 'sine', 0.10, 0.24, null, 'ui');
    },

    deliveryFanfare: function () {
      tone(523, 0.09, 'triangle', 0.11, 0, null, 'ui');
      tone(659, 0.09, 'triangle', 0.11, 0.09, null, 'ui');
      tone(784, 0.09, 'triangle', 0.11, 0.18, null, 'ui');
      tone(1046, 0.22, 'triangle', 0.12, 0.27, null, 'ui');
    },

    cashRegister: function () {
      tone(1046, 0.06, 'triangle', 0.11, 0, null, 'ui');
      tone(1318, 0.06, 'triangle', 0.11, 0.06, null, 'ui');
      tone(1568, 0.08, 'square', 0.08, 0.12, null, 'ui');
      tone(2093, 0.20, 'sine', 0.10, 0.19, null, 'ui');
    },

    error: function () {
      tone(240, 0.12, 'sawtooth', 0.09, 0, 160, 'ui');
      tone(175, 0.18, 'sawtooth', 0.09, 0.12, 110, 'ui');
    },

    radioBeep: function () {
      var nowMs = Date.now();
      if (nowMs - lastRadioTs < 380) return;
      lastRadioTs = nowMs;
      noise(0.025, 0.03, 2400, 0, 'bandpass', 'ui');
      tone(1480, 0.035, 'sine', 0.04, 0.02, 1680, 'ui');
    },

    staffUpgrade: function () {
      tone(523, 0.07, 'triangle', 0.10, 0, null, 'ui');
      tone(659, 0.07, 'triangle', 0.10, 0.06, null, 'ui');
      tone(784, 0.08, 'triangle', 0.11, 0.12, null, 'ui');
      tone(1046, 0.11, 'sine', 0.11, 0.19, null, 'ui');
      tone(1318, 0.20, 'sine', 0.12, 0.27, null, 'ui');
    },

    nightShiftChime: function () {
      tone(587, 0.18, 'triangle', 0.10, 0, null, 'ui');
      tone(494, 0.18, 'triangle', 0.10, 0.18, null, 'ui');
      tone(392, 0.34, 'sine', 0.11, 0.36, null, 'ui');
    },

    morningRooster: function () {
      tone(523, 0.10, 'triangle', 0.10, 0, null, 'ui');
      tone(659, 0.10, 'triangle', 0.10, 0.10, null, 'ui');
      tone(784, 0.10, 'triangle', 0.10, 0.20, null, 'ui');
      tone(1046, 0.24, 'triangle', 0.11, 0.30, null, 'ui');
    },

    // ==================== ДЕЙСТВИЯ ПЕРСОНАЖЕЙ (ACTIONS & VOICES BUS) ====================
    pelicanLatch: function () {
      tone(190, 0.05, 'triangle', 0.15, 0, 95, 'actions');
      noise(0.04, 0.10, 2200, 0.02, 'bandpass', 'actions');
      tone(520, 0.035, 'square', 0.06, 0.04, 340, 'actions');
    },

    placeCase: function () {
      tone(140, 0.07, 'triangle', 0.15, 0, 75, 'actions');
      noise(0.03, 0.05, 900, 0.01, 'lowpass', 'actions');
    },

    chargeBeep: function () {
      tone(1046, 0.06, 'sine', 0.08, 0, null, 'actions');
      tone(1318, 0.09, 'sine', 0.08, 0.07, null, 'actions');
    },

    chargeFull: function () {
      tone(880, 0.07, 'sine', 0.07, 0, null, 'actions');
      tone(1174, 0.07, 'sine', 0.07, 0.08, null, 'actions');
      tone(1568, 0.12, 'sine', 0.08, 0.16, null, 'actions');
    },

    prepDone: function () {
      tone(523, 0.07, 'triangle', 0.10, 0, null, 'actions');
      tone(659, 0.07, 'triangle', 0.10, 0.07, null, 'actions');
      tone(784, 0.07, 'triangle', 0.10, 0.14, null, 'actions');
      tone(1046, 0.14, 'triangle', 0.11, 0.21, null, 'actions');
    },

    sparkTick: function () {
      noise(0.05, 0.07, 3600, 0, 'bandpass', 'actions');
      tone(320 + Math.random() * 240, 0.03, 'sawtooth', 0.04, 0, null, 'actions');
    },

    washTick: function () {
      noise(0.08, 0.05, 1400 + Math.random() * 400, 0, 'bandpass', 'actions');
    },

    cartRoll: function () {
      var nowMs = Date.now();
      if (nowMs - lastCartRollTs < 240) return;
      lastCartRollTs = nowMs;
      tone(110, 0.055, 'triangle', 0.08, 0, 150, 'actions');
      noise(0.045, 0.035, 700, 0, 'lowpass', 'actions');
    },

    step: function (surface) {
      if (!config.footstepsEnabled) return;
      var jitter = 0.88 + Math.random() * 0.24;
      if (surface === 'wood') {
        tone(125 * jitter, 0.03, 'triangle', 0.045, 0, 75, 'actions');
        noise(0.02, 0.022, 900 * jitter, 0, 'bandpass', 'actions');
      } else if (surface === 'asphalt') {
        noise(0.028, 0.034, 1450 * jitter, 0, 'bandpass', 'actions');
        tone(95 * jitter, 0.025, 'triangle', 0.03, 0, 62, 'actions');
      } else if (surface === 'carpet') {
        noise(0.025, 0.018, 480 * jitter, 0, 'lowpass', 'actions');
      } else {
        noise(0.024, 0.028, 720 * jitter, 0, 'bandpass', 'actions');
        tone(110 * jitter, 0.022, 'sine', 0.025, 0, 70, 'actions');
      }
    },

    scooterZip: function () {
      if (!config.footstepsEnabled) return;
      var nowMs = Date.now();
      if (nowMs - lastScooterTs < 420) return;
      lastScooterTs = nowMs;
      tone(290, 0.14, 'sine', 0.045, 0, 440, 'actions');
      tone(580, 0.12, 'triangle', 0.022, 0.02, 760, 'actions');
    },

    // Живые голосовые блипы при репликах персонажей (с разным тембром!)
    voiceBlip: function (role) {
      if (!config.voicesEnabled) return;
      var nowMs = Date.now();
      if (nowMs - lastVoiceTs < 260) return;
      lastVoiceTs = nowMs;
      var r = Math.random() * 0.14 - 0.07;
      if (role === 'kuzmenko') {
        tone(175 * (1 + r), 0.065, 'sawtooth', 0.075, 0, 145, 'voices');
        tone(220 * (1 + r), 0.075, 'triangle', 0.08, 0.07, 165, 'voices');
        tone(195 * (1 + r), 0.08, 'triangle', 0.07, 0.15, 240, 'voices');
      } else if (role === 'boss') {
        tone(210 * (1 + r), 0.06, 'triangle', 0.065, 0, 185, 'voices');
        tone(245 * (1 + r), 0.065, 'triangle', 0.06, 0.065, 200, 'voices');
      } else if (role === 'panic') {
        tone(480 * (1 + r), 0.045, 'square', 0.055, 0, 620, 'voices');
        tone(560 * (1 + r), 0.05, 'square', 0.05, 0.05, 420, 'voices');
      } else if (role === 'vip') {
        tone(370 * (1 + r), 0.055, 'sine', 0.06, 0, 460, 'voices');
        tone(440 * (1 + r), 0.06, 'sine', 0.05, 0.06, 510, 'voices');
      } else {
        tone(310 * (1 + r), 0.05, 'triangle', 0.055, 0, 355, 'voices');
        tone(350 * (1 + r), 0.045, 'sine', 0.045, 0.055, 295, 'voices');
      }
    },

    // Крик Вити в мегафон [Q] — ускорение команды +40%!
    megaphoneYell: function () {
      if (!config.voicesEnabled) return;
      tone(340, 0.11, 'sawtooth', 0.11, 0, 560, 'voices');
      tone(580, 0.14, 'sawtooth', 0.11, 0.11, 410, 'voices');
      noise(0.18, 0.06, 1800, 0.02, 'bandpass', 'voices');
      tone(690, 0.16, 'square', 0.08, 0.24, 520, 'voices');
    },

    // Активация уникального гаджета сотрудника
    gadgetActivate: function () {
      tone(420, 0.08, 'triangle', 0.09, 0, 760, 'actions');
      tone(760, 0.09, 'sine', 0.09, 0.07, 1180, 'actions');
      noise(0.07, 0.045, 2600, 0.04, 'bandpass', 'actions');
      tone(1180, 0.14, 'triangle', 0.09, 0.15, 1480, 'actions');
    },

    // Быстрая передача данных Codex Rescue
    codexTransfer: function () {
      tone(980, 0.04, 'square', 0.05, 0, 1320, 'actions');
      tone(1320, 0.04, 'square', 0.05, 0.05, 1640, 'actions');
      tone(1640, 0.06, 'sine', 0.06, 0.10, 1980, 'actions');
    },

    // Слив в туалете после перерыва сотрудника
    toiletFlush: function () {
      noise(0.32, 0.055, 950, 0, 'bandpass', 'actions');
      tone(240, 0.28, 'sine', 0.035, 0.04, 110, 'actions');
    },

    barcodeScan: function () {
      tone(2200, 0.055, 'square', 0.06, 0, null, 'actions');
      tone(2640, 0.045, 'sine', 0.05, 0.05, null, 'actions');
    },

    dogBark: function () {
      tone(520, 0.06, 'triangle', 0.10, 0, 760, 'actions');
      tone(420, 0.05, 'sawtooth', 0.05, 0.02, 260, 'actions');
      tone(580, 0.07, 'triangle', 0.10, 0.11, 820, 'actions');
    },

    printerBeep: function () {
      tone(1320, 0.04, 'sine', 0.05, 0, null, 'actions');
      tone(1760, 0.07, 'sine', 0.06, 0.05, null, 'actions');
    },

    vanEngine: function () {
      tone(58, 0.22, 'sawtooth', 0.08, 0, 78, 'actions');
      tone(72, 0.28, 'triangle', 0.09, 0.14, 52, 'actions');
      noise(0.32, 0.05, 220, 0.02, 'lowpass', 'actions');
    },

    vanLiftgate: function () {
      tone(145, 0.26, 'sawtooth', 0.055, 0, 185, 'actions');
      noise(0.24, 0.035, 680, 0.02, 'bandpass', 'actions');
    },

    vanDoorSlam: function () {
      tone(110, 0.09, 'triangle', 0.16, 0, 42, 'actions');
      noise(0.06, 0.09, 450, 0, 'lowpass', 'actions');
    },

    dollyRoll: function () {
      tone(160, 0.06, 'triangle', 0.09, 0, 120, 'actions');
      tone(210, 0.05, 'sine', 0.06, 0.08, 175, 'actions');
      noise(0.09, 0.04, 1200, 0.02, 'bandpass', 'actions');
    },

    cameraShutter: function () {
      noise(0.03, 0.09, 3200, 0, 'bandpass', 'actions');
      tone(980, 0.03, 'square', 0.05, 0.02, 540, 'actions');
      noise(0.025, 0.06, 2600, 0.055, 'bandpass', 'actions');
    },

    opticsPuff: function () {
      noise(0.14, 0.07, 2800, 0, 'bandpass', 'actions');
      tone(640, 0.08, 'sine', 0.03, 0.04, 920, 'actions');
    },

    wrenchTurn: function () {
      tone(1450, 0.025, 'square', 0.05, 0, null, 'actions');
      tone(1680, 0.025, 'square', 0.05, 0.045, null, 'actions');
      tone(1520, 0.03, 'square', 0.05, 0.09, null, 'actions');
    },

    tapeRip: function () {
      noise(0.11, 0.08, 2200, 0, 'bandpass', 'actions');
      tone(380, 0.09, 'sawtooth', 0.03, 0, 620, 'actions');
    },

    smokeLighter: function () {
      noise(0.04, 0.08, 4200, 0, 'bandpass', 'actions');
      tone(1800, 0.03, 'triangle', 0.05, 0.03, 900, 'actions');
      noise(0.09, 0.04, 900, 0.05, 'lowpass', 'actions');
    },

    highFiveSlap: function () {
      noise(0.05, 0.13, 1700, 0, 'bandpass', 'actions');
      tone(320, 0.06, 'triangle', 0.10, 0, 140, 'actions');
      tone(880, 0.08, 'sine', 0.06, 0.05, 1180, 'actions');
    },

    krasnozhonSneak: function () {
      tone(680, 0.05, 'square', 0.05, 0, 520, 'actions');
      tone(520, 0.06, 'square', 0.05, 0.06, 390, 'actions');
      tone(740, 0.07, 'triangle', 0.05, 0.13, 880, 'actions');
    },

    coffeePour: function () {
      noise(0.24, 0.05, 1100, 0, 'bandpass', 'actions');
      tone(320, 0.18, 'sine', 0.04, 0.04, 480, 'actions');
    },

    washSpray: function () {
      noise(0.18, 0.06, 2600, 0, 'bandpass', 'actions');
      tone(520, 0.09, 'sine', 0.03, 0.05, 780, 'actions');
    },

    // ==================== ТРЕВОГИ, ПВО, ШАХЕДЫ И БАЛЛИСТИКА (ALERTS BUS) ====================
    eventAlert: function () {
      tone(440, 0.10, 'square', 0.08, 0, null, 'alerts');
      tone(330, 0.10, 'square', 0.08, 0.12, null, 'alerts');
      tone(440, 0.10, 'square', 0.08, 0.24, null, 'alerts');
      tone(660, 0.20, 'square', 0.08, 0.36, null, 'alerts');
    },

    generatorStart: function () {
      tone(65, 0.16, 'sawtooth', 0.12, 0, 95, 'alerts');
      tone(82, 0.22, 'sawtooth', 0.11, 0.16, 115, 'alerts');
      noise(0.35, 0.09, 260, 0.05, 'lowpass', 'alerts');
    },

    airAlert: function () {
      tone(420, 0.28, 'triangle', 0.10, 0, 740, 'alerts');
      tone(740, 0.30, 'triangle', 0.10, 0.30, 420, 'alerts');
    },

    // Сбитие Шахеда ПВО: короткая очередь зенитки + глухой взрыв
    shahedBoom: function () {
      tone(220, 0.05, 'sawtooth', 0.08, 0.00, 120, 'alerts');
      tone(240, 0.05, 'sawtooth', 0.08, 0.08, 120, 'alerts');
      tone(210, 0.05, 'sawtooth', 0.08, 0.16, 110, 'alerts');
      tone(95, 0.45, 'triangle', 0.24, 0.24, 26, 'alerts');
      noise(0.55, 0.22, 320, 0.24, 'lowpass', 'alerts');
      noise(0.30, 0.12, 1100, 0.26, 'bandpass', 'alerts');
    },

    // Срочный сигнал угрозы БАЛЛИСТИКИ (резкий и тревожный)
    ballisticWarning: function () {
      tone(880, 0.16, 'sawtooth', 0.11, 0, 440, 'alerts');
      tone(880, 0.16, 'sawtooth', 0.11, 0.20, 440, 'alerts');
      tone(980, 0.22, 'sawtooth', 0.12, 0.40, 360, 'alerts');
    },

    // МОЩНЫЙ ВЗРЫВ БАЛЛИСТИКИ: сверхзвуковой свист + сокрушительный саб-бас + дрожь стеллажей!
    ballisticBoom: function () {
      // Сверхзвуковой прилёт
      tone(1450, 0.24, 'sawtooth', 0.10, 0.0, 210, 'alerts');
      noise(0.24, 0.12, 2200, 0.0, 'bandpass', 'alerts');
      // Главный сокрушительный удар (суб-бас + ударная волна)
      tone(78, 1.15, 'sine', 0.36, 0.22, 18, 'alerts');
      tone(115, 0.85, 'triangle', 0.30, 0.22, 22, 'alerts');
      noise(1.25, 0.34, 210, 0.22, 'lowpass', 'alerts');
      noise(0.68, 0.20, 820, 0.25, 'bandpass', 'alerts');
      // Вторичное эхо и дребезг металлических стеллажей склада
      tone(62, 0.70, 'triangle', 0.18, 0.52, 20, 'alerts');
      noise(0.55, 0.14, 1750, 0.45, 'bandpass', 'alerts');
    },

    // Падение и разбитие 1 шт. оборудования со стеллажа от взрывной волны!
    equipmentShatter: function () {
      // Глухой удар корпуса о бетонный пол
      tone(160, 0.12, 'triangle', 0.20, 0.0, 48, 'alerts');
      noise(0.09, 0.16, 420, 0.0, 'lowpass', 'alerts');
      // Звон разбитого стекла / оптики + осколки
      noise(0.24, 0.16, 4200, 0.03, 'highpass', 'alerts');
      tone(2950, 0.07, 'square', 0.07, 0.04, 1720, 'alerts');
      tone(3640, 0.08, 'triangle', 0.07, 0.09, 2150, 'alerts');
      tone(2420, 0.09, 'sine', 0.06, 0.15, 1340, 'alerts');
      noise(0.18, 0.09, 5200, 0.14, 'highpass', 'alerts');
    },
  };
})(window.CinemaSim);
