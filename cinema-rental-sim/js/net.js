// ============================================================
// МУЛЬТИПЛЕЕР MOVIE SOLUTIONS RENTAL (КООПЕРАТИВ 3 ТРАНСПОРТА):
// 1) ИНТЕРНЕТ (WebRTC DataChannel P2P)
// 2) ЛОКАЛЬНЫЙ WI-FI (Встроенный Android HTTP+WS сервер / WebSocket)
// 3) BLUETOOTH (Нативный Android RFCOMM мост)
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var mode = 'OFFLINE';      // OFFLINE | HOST | CLIENT
  var transport = 'NONE';    // NONE | WEBRTC | WIFI | BT
  var statusText = 'Офлайн (одиночная игра)';
  var hostIp = '';
  var lastPingMs = null;
  var syncTimer = 0;

  // Удалённые игроки на хосте: { peerId -> { name, crewId, dx, dy } }
  var remotePeers = {};

  // WebSocket (клиент Wi-Fi)
  var ws = null;

  // WebRTC (Интернет P2P)
  var rtcPc = null;
  var rtcDc = null;
  var rtcLocalCode = '';
  var onUiUpdateCb = null;

  function hasAndroidBridge() {
    return typeof window.AndroidNet !== 'undefined' && window.AndroidNet !== null;
  }

  function notifyUi() {
    if (onUiUpdateCb) onUiUpdateCb();
  }

  function b64EncodeUnicode(str) {
    return btoa(unescape(encodeURIComponent(str)));
  }

  function b64DecodeUnicode(b64) {
    return decodeURIComponent(escape(atob(b64.trim())));
  }

  function sendRaw(obj) {
    var json = JSON.stringify(obj);
    if (transport === 'WIFI') {
      if (mode === 'HOST' && hasAndroidBridge()) {
        window.AndroidNet.wifiBroadcast(json);
      } else if (mode === 'CLIENT' && ws && ws.readyState === 1) {
        ws.send(json);
      }
    } else if (transport === 'BT') {
      if (hasAndroidBridge()) window.AndroidNet.btSend(json);
    } else if (transport === 'WEBRTC') {
      if (rtcDc && rtcDc.readyState === 'open') {
        rtcDc.send(json);
      }
    }
  }

  // ==================== ОБРАБОТКА СЕТЕВЫХ ПАКЕТОВ ====================
  function handleIncomingPacket(peerId, rawText) {
    var msg = null;
    try { msg = JSON.parse(rawText); } catch (e) { return; }
    if (!msg || !msg.t) return;

    if (msg.t === 'PING') {
      sendRaw({ t: 'PONG', ts: msg.ts, from: mode });
      return;
    }
    if (msg.t === 'PONG') {
      lastPingMs = Math.max(1, Date.now() - (msg.ts || Date.now()));
      CS.UI && CS.UI.toast('📡 Пинг (' + transport + '): ' + lastPingMs + ' мс!', 'success');
      notifyUi();
      return;
    }

    if (msg.t === 'RADIO') {
      CS.State && CS.State.pushRadio(msg.sender || 'Друг', msg.text || '', 'ok');
      CS.UI && CS.UI.toast('📻 ' + (msg.sender || 'Друг') + ': ' + (msg.text || ''), 'info');
      if (mode === 'HOST') sendRaw(msg); // ретранслируем всем
      return;
    }

    // --- ХОСТ ПОЛУЧАЕТ ДЕЙСТВИЯ ОТ КЛИЕНТА ---
    if (mode === 'HOST') {
      var peer = remotePeers[peerId];
      if (!peer) {
        // Выдаём свободному другу первого незанятого героя (например Антона)
        var s = CS.State.data;
        var taken = {};
        taken[s.activeCrewId] = true;
        Object.keys(remotePeers).forEach(function (k) { taken[remotePeers[k].crewId] = true; });
        var freeHero = s.crew.find(function (c) { return !taken[c.id]; }) || s.crew[1];
        peer = remotePeers[peerId] = {
          id: peerId,
          name: msg.name || ('Игрок ' + (Object.keys(remotePeers).length + 2)),
          crewId: freeHero.id,
          dx: 0,
          dy: 0,
        };
        CS.State.pushRadio('Кооператив', '🎮 ' + peer.name + ' подключился (' + transport + ') за героя ' + freeHero.name + '!', 'ok');
        CS.UI && CS.UI.toast('🎮 Подключился ' + peer.name + ' (' + freeHero.name + ')!', 'success');
        notifyUi();
      }

      if (msg.t === 'SWITCH_CREW' && msg.crewId) {
        peer.crewId = msg.crewId;
        var actorSw = CS.State.getCrewById(peer.crewId);
        if (actorSw) {
          actorSw.path = [];
          actorSw.statusText = '🎮 ' + peer.name;
        }
        notifyUi();
      } else if (msg.t === 'MOVE') {
        peer.dx = Math.max(-1, Math.min(1, msg.dx || 0));
        peer.dy = Math.max(-1, Math.min(1, msg.dy || 0));
      } else if (msg.t === 'TAP' && msg.x != null && msg.y != null) {
        var actorT = CS.State.getCrewById(peer.crewId);
        if (actorT) {
          var T = CS.TILE_SIZE;
          actorT.path = CS.Map.findPath(actorT.x / T, actorT.y / T, Math.floor(msg.x / T), Math.floor(msg.y / T));
          actorT.statusText = '🎮 ' + peer.name;
        }
      }
      return;
    }

    // --- КЛИЕНТ ПОЛУЧАЕТ СНАПШОТ МИРА ОТ ХОСТА ---
    if (mode === 'CLIENT' && msg.t === 'STATE_SYNC' && CS.State && CS.State.data) {
      var st = CS.State.data;
      st.day = msg.day;
      st.timeMin = msg.timeMin;
      st.money = msg.money;
      st.reputation = msg.reputation;
      if (typeof msg.isNightShift === 'boolean') st.isNightShift = msg.isNightShift;
      if (Array.isArray(msg.vans)) {
        st.vans = msg.vans.map(function (rv) {
          return {
            id: rv.id,
            ownerId: rv.o,
            slotIdx: rv.si || 0,
            x: rv.x,
            y: rv.y,
            targetX: rv.tx,
            state: rv.st,
            present: rv.st !== 'gone',
            label: rv.lb || 'STARWAGEN',
            stripe: rv.cl || '#1e3a8a',
          };
        });
      } else if (msg.van) {
        st.van.x = msg.van.x;
        st.van.state = msg.van.state;
        st.van.present = msg.van.state !== 'gone';
      }
      if (Array.isArray(msg.crew)) {
        msg.crew.forEach(function (rc) {
          var loc = CS.State.getCrewById(rc.id);
          if (!loc) return;
          loc.x += (rc.x - loc.x) * 0.45;
          loc.y += (rc.y - loc.y) * 0.45;
          loc.facing = rc.f;
          loc.walkFrame = rc.w;
          loc.carryingId = rc.c;
          loc.speech = rc.sp;
          loc.speechTimer = rc.sp ? 1.5 : 0;
        });
      }
    }
  }

  function buildCompactSnapshot() {
    var s = CS.State.data;
    if (!s) return null;
    return {
      t: 'STATE_SYNC',
      day: s.day,
      timeMin: Math.round(s.timeMin * 10) / 10,
      money: Math.round(s.money),
      reputation: s.reputation,
      isNightShift: !!s.isNightShift,
      van: { x: Math.round(s.van.x), state: s.van.state },
      vans: (s.vans || []).map(function (v) {
        return {
          id: v.id,
          o: v.ownerId,
          si: v.slotIdx || 0,
          x: Math.round(v.x),
          y: Math.round(v.y),
          tx: Math.round(v.targetX || v.x),
          st: v.state,
          lb: v.label || 'STARWAGEN',
          cl: v.stripe || '#1e3a8a',
        };
      }),
      crew: s.crew.map(function (c) {
        return {
          id: c.id,
          x: Math.round(c.x),
          y: Math.round(c.y),
          f: c.facing,
          w: Math.round(c.walkFrame * 10) / 10,
          c: c.carryingId,
          sp: c.speechTimer > 0 ? c.speech : null,
        };
      }),
    };
  }

  // ==================== 1) ИНТЕРНЕТ: WEBRTC DATACHANNEL P2P ====================
  function createRtcPeer() {
    if (rtcPc) { try { rtcPc.close(); } catch (e) {} }
    rtcPc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    rtcPc.oniceconnectionstatechange = function () {
      if (!rtcPc) return;
      if (rtcPc.iceConnectionState === 'connected' || rtcPc.iceConnectionState === 'completed') {
        statusText = '🌐 Интернет (WebRTC P2P) — Подключено!';
        CS.UI && CS.UI.toast('🌐 Интернет P2P соединение установлено!', 'success');
        notifyUi();
      } else if (rtcPc.iceConnectionState === 'disconnected' || rtcPc.iceConnectionState === 'failed') {
        statusText = '🌐 WebRTC: соединение разорвано';
        notifyUi();
      }
    };
    return rtcPc;
  }

  function wireDataChannel(dc, peerId) {
    rtcDc = dc;
    dc.onopen = function () {
      statusText = '🌐 Интернет P2P — Связь активна!';
      if (mode === 'CLIENT') sendRaw({ t: 'HELLO', name: 'Друг (Интернет)' });
      notifyUi();
    };
    dc.onmessage = function (ev) {
      handleIncomingPacket(peerId, ev.data);
    };
    dc.onclose = function () {
      delete remotePeers[peerId];
      statusText = '🌐 WebRTC канал закрыт';
      notifyUi();
    };
  }

  function waitIceGathering(pc) {
    return new Promise(function (resolve) {
      if (pc.iceGatheringState === 'complete') { resolve(); return; }
      var done = false;
      var finish = function () { if (!done) { done = true; resolve(); } };
      pc.onicegatheringstatechange = function () {
        if (pc.iceGatheringState === 'complete') finish();
      };
      setTimeout(finish, 2600);
    });
  }

  CS.Net = {
    getStatus: function () {
      return {
        mode: mode,
        transport: transport,
        statusText: statusText,
        hostIp: hostIp,
        pingMs: lastPingMs,
        peers: Object.keys(remotePeers).map(function (k) { return remotePeers[k]; }),
        isAndroid: hasAndroidBridge(),
        rtcLocalCode: rtcLocalCode,
      };
    },

    setUiCallback: function (fn) { onUiUpdateCb = fn; },

    isRemoteControlledCrew: function (crewId) {
      if (mode !== 'HOST') return false;
      return Object.keys(remotePeers).some(function (k) { return remotePeers[k].crewId === crewId; });
    },

    disconnectAll: function () {
      if (ws) { try { ws.close(); } catch (e) {} ws = null; }
      if (rtcPc) { try { rtcPc.close(); } catch (e) {} rtcPc = null; rtcDc = null; }
      if (hasAndroidBridge()) {
        try { window.AndroidNet.stopWifiHost(); } catch (e) {}
        try { window.AndroidNet.stopBt(); } catch (e) {}
      }
      mode = 'OFFLINE';
      transport = 'NONE';
      remotePeers = {};
      rtcLocalCode = '';
      lastPingMs = null;
      statusText = 'Офлайн (одиночная игра)';
      notifyUi();
    },

    // --- 📶 WI-FI LAN ---
    startWifiHost: function () {
      this.disconnectAll();
      if (!hasAndroidBridge()) {
        statusText = '📶 Wi-Fi Хост запускается из Android APK (из браузера можно подключаться как клиент!)';
        CS.UI && CS.UI.toast(statusText, 'warn');
        notifyUi();
        return null;
      }
      hostIp = window.AndroidNet.startWifiHost();
      mode = 'HOST';
      transport = 'WIFI';
      statusText = '📶 Wi-Fi Хост запущен! Браузер: http://' + hostIp + ':8088 | WS: ' + hostIp + ':8089';
      CS.UI && CS.UI.toast('📶 Wi-Fi сервер открыт: ' + hostIp + ':8088', 'success');
      notifyUi();
      return hostIp;
    },

    connectWifiClient: function (ipInput) {
      this.disconnectAll();
      var ip = (ipInput || '').trim() || (location.hostname && location.hostname !== '' ? location.hostname : '192.168.43.1');
      ip = ip.replace(/^https?:\/\//, '').replace(/^wss?:\/\//, '').split(':')[0];
      var url = 'ws://' + ip + ':8089';
      mode = 'CLIENT';
      transport = 'WIFI';
      hostIp = ip;
      statusText = '📶 Подключение к ' + url + '...';
      notifyUi();

      try {
        ws = new WebSocket(url);
        ws.onopen = function () {
          statusText = '📶 Подключено по Wi-Fi к ' + ip + '!';
          sendRaw({ t: 'HELLO', name: 'Игрок Wi-Fi' });
          CS.UI && CS.UI.toast('📶 Подключено к Wi-Fi складу ' + ip + '!', 'success');
          notifyUi();
        };
        ws.onmessage = function (ev) {
          handleIncomingPacket('wifi_host', ev.data);
        };
        ws.onerror = function () {
          statusText = '📶 Ошибка Wi-Fi: проверьте IP (' + ip + ') и одну Wi-Fi сеть!';
          notifyUi();
        };
        ws.onclose = function () {
          if (transport === 'WIFI' && mode === 'CLIENT') {
            statusText = '📶 Wi-Fi соединение закрыто';
            notifyUi();
          }
        };
      } catch (e) {
        statusText = '📶 Ошибка WebSocket: ' + e.message;
        notifyUi();
      }
    },

    // --- 🔵 BLUETOOTH (ANDROID ↔ ANDROID) ---
    getBluetoothDevices: function () {
      if (!hasAndroidBridge()) return [];
      try {
        window.AndroidNet.requestBtPermissions();
        return JSON.parse(window.AndroidNet.getBtPairedDevices() || '[]');
      } catch (e) {
        return [];
      }
    },

    startBluetoothHost: function () {
      this.disconnectAll();
      if (!hasAndroidBridge()) {
        statusText = '🔵 Bluetooth доступен только в Android-приложении!';
        CS.UI && CS.UI.toast(statusText, 'warn');
        notifyUi();
        return false;
      }
      mode = 'HOST';
      transport = 'BT';
      statusText = '🔵 Запуск Bluetooth RFCOMM хоста...';
      window.AndroidNet.startBtHost();
      notifyUi();
      return true;
    },

    connectBluetoothClient: function (macAddress) {
      this.disconnectAll();
      if (!hasAndroidBridge()) {
        statusText = '🔵 Bluetooth доступен только в Android-приложении!';
        notifyUi();
        return false;
      }
      mode = 'CLIENT';
      transport = 'BT';
      statusText = '🔵 Подключение по Bluetooth к ' + macAddress + '...';
      window.AndroidNet.connectBt(macAddress);
      notifyUi();
      return true;
    },

    // --- 🌐 ИНТЕРНЕТ (WebRTC P2P) ---
    createInternetOffer: function (cb) {
      this.disconnectAll();
      if (typeof RTCPeerConnection === 'undefined') {
        statusText = '🌐 WebRTC не поддерживается этим браузером';
        notifyUi();
        return;
      }
      mode = 'HOST';
      transport = 'WEBRTC';
      statusText = '🌐 Генерация Интернет-кода приглашения (WebRTC)...';
      notifyUi();

      var pc = createRtcPeer();
      var dc = pc.createDataChannel('patriot-coop');
      wireDataChannel(dc, 'rtc_guest');

      pc.createOffer().then(function (offer) {
        return pc.setLocalDescription(offer);
      }).then(function () {
        return waitIceGathering(pc);
      }).then(function () {
        rtcLocalCode = b64EncodeUnicode(JSON.stringify(pc.localDescription));
        statusText = '🌐 Код создан! Отправьте его другу и вставьте его ответный код ниже.';
        notifyUi();
        if (cb) cb(rtcLocalCode);
      }).catch(function (err) {
        statusText = '🌐 Ошибка WebRTC: ' + err.message;
        notifyUi();
      });
    },

    acceptInternetOffer: function (offerCode, cb) {
      this.disconnectAll();
      if (typeof RTCPeerConnection === 'undefined') {
        statusText = '🌐 WebRTC не поддерживается';
        notifyUi();
        return;
      }
      try {
        var offerDesc = JSON.parse(b64DecodeUnicode(offerCode));
        mode = 'CLIENT';
        transport = 'WEBRTC';
        statusText = '🌐 Создание ответного кода...';
        notifyUi();

        var pc = createRtcPeer();
        pc.ondatachannel = function (ev) {
          wireDataChannel(ev.channel, 'rtc_host');
        };
        pc.setRemoteDescription(new RTCSessionDescription(offerDesc)).then(function () {
          return pc.createAnswer();
        }).then(function (ans) {
          return pc.setLocalDescription(ans);
        }).then(function () {
          return waitIceGathering(pc);
        }).then(function () {
          rtcLocalCode = b64EncodeUnicode(JSON.stringify(pc.localDescription));
          statusText = '🌐 Отправьте ответный код Хосту — и игра соединится!';
          notifyUi();
          if (cb) cb(rtcLocalCode);
        }).catch(function (err) {
          statusText = '🌐 Неверный код приглашения: ' + err.message;
          notifyUi();
        });
      } catch (e) {
        statusText = '🌐 Ошибка чтения кода приглашения!';
        notifyUi();
      }
    },

    applyInternetAnswer: function (answerCode) {
      if (!rtcPc || mode !== 'HOST') return;
      try {
        var ansDesc = JSON.parse(b64DecodeUnicode(answerCode));
        rtcPc.setRemoteDescription(new RTCSessionDescription(ansDesc)).then(function () {
          statusText = '🌐 Ответ принят! Устанавливаем прямое P2P соединение...';
          notifyUi();
        }).catch(function (err) {
          statusText = '🌐 Ошибка ответа: ' + err.message;
          notifyUi();
        });
      } catch (e) {
        statusText = '🌐 Некорректный ответный код!';
        notifyUi();
      }
    },

    // Тестовый пинг и рация по текущему соединению
    sendTestPing: function () {
      if (mode === 'OFFLINE') {
        CS.UI && CS.UI.toast('Сначала запустите Хост или подключитесь по Wi-Fi / BT / Интернету!', 'warn');
        return;
      }
      sendRaw({ t: 'PING', ts: Date.now() });
      sendRaw({ t: 'RADIO', sender: mode === 'HOST' ? 'Хост' : 'Друг', text: 'Проверка связи (' + transport + ')! Приём!' });
    },

    // Отправка ввода клиента на хост
    sendClientSwitchCrew: function (crewId) {
      if (mode === 'CLIENT') sendRaw({ t: 'SWITCH_CREW', crewId: crewId });
    },

    sendClientTap: function (wx, wy) {
      if (mode === 'CLIENT') sendRaw({ t: 'TAP', x: Math.round(wx), y: Math.round(wy) });
    },

    // Обработчик нативных событий из Kotlin MainActivity
    _onNativeEvent: function (jsonStr) {
      var ev = null;
      try { ev = JSON.parse(jsonStr); } catch (e) { return; }
      if (!ev) return;

      if (ev.type === 'wifi_connected') {
        CS.UI && CS.UI.toast('📶 Новый игрок подключился по Wi-Fi (' + ev.peerId + ')!', 'success');
        notifyUi();
      } else if (ev.type === 'wifi_disconnected') {
        delete remotePeers[ev.peerId];
        CS.UI && CS.UI.toast('📶 Игрок Wi-Fi отключился', 'warn');
        notifyUi();
      } else if (ev.type === 'wifi_msg') {
        handleIncomingPacket(ev.peerId, ev.payload);
      } else if (ev.type === 'bt_status') {
        if (ev.peerId === 'host_ready') statusText = '🔵 ' + ev.payload;
        else if (ev.peerId === 'client_connected') {
          statusText = '🔵 Подключено по Bluetooth к ' + ev.payload + '!';
          sendRaw({ t: 'HELLO', name: 'Игрок BT' });
          CS.UI && CS.UI.toast(statusText, 'success');
        } else if (ev.peerId === 'peer_connected') {
          statusText = '🔵 Игрок подключился по Bluetooth!';
          CS.UI && CS.UI.toast(statusText, 'success');
        } else if (ev.peerId === 'peer_disconnected') {
          delete remotePeers[ev.payload];
          statusText = '🔵 Bluetooth игрок отключился';
        } else if (ev.peerId === 'error') {
          statusText = '🔵 ' + ev.payload;
          CS.UI && CS.UI.toast(statusText, 'danger');
        }
        notifyUi();
      } else if (ev.type === 'bt_msg') {
        handleIncomingPacket(ev.peerId, ev.payload);
      }
    },

    update: function (dt) {
      if (mode === 'HOST') {
        // Двигаем героев удалённых игроков на хосте
        Object.keys(remotePeers).forEach(function (k) {
          var peer = remotePeers[k];
          var actor = CS.State.getCrewById(peer.crewId);
          if (!actor) return;
          if (peer.dx !== 0 || peer.dy !== 0) {
            var sp = (actor.speed || 76) * dt;
            var nx = actor.x + peer.dx * sp;
            var ny = actor.y + peer.dy * sp;
            if (!CS.Map.isBlockedAt(nx, actor.y, 4.2, 3.2)) actor.x = nx;
            if (!CS.Map.isBlockedAt(actor.x, ny, 4.2, 3.2)) actor.y = ny;
            actor.walkFrame += dt * 7;
          }
        });

        // 10 раз/сек шлём снапшот всем подключённым друзьям
        syncTimer -= dt;
        if (syncTimer <= 0) {
          syncTimer = 0.1;
          if (Object.keys(remotePeers).length > 0 || (rtcDc && rtcDc.readyState === 'open')) {
            var snap = buildCompactSnapshot();
            if (snap) sendRaw(snap);
          }
        }
      }
    },
  };
})(window.CinemaSim);
