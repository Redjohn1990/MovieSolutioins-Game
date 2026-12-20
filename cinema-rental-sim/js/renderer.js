// ============================================================
// 2D CANVAS РЕНДЕРЕР v3: 3 СКЛАДА, ПАВИЛЬОН, АРТИСТЫ, ПВО, TAP-TARGET
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var canvas = null;
  var ctx = null;
  var cam = { x: 0, y: 0, scale: CS.PIXEL_SCALE };
  var T = CS.TILE_SIZE;

  // Чёткий вывод Hi-Res силуэта оборудования (64x56 -> мировые единицы) + визуальные дефекты на корпусе!
  function drawEquipSprite(g, catalogId, x, y, eq, timeSec, scale) {
    var spr = CS.Sprites.getEquipmentSprite(catalogId);
    if (!spr) return null;
    var sc = scale || 1.0;
    var w = (spr.worldW || 16) * sc;
    var h = (spr.worldH || 14) * sc;

    var prevSmooth = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = true;
    if (g.imageSmoothingQuality !== undefined) g.imageSmoothingQuality = 'high';
    g.drawImage(spr, x, y, w, h);
    g.imageSmoothingEnabled = prevSmooth;

    if (eq) {
      var ts = timeSec || 0;
      if (eq.tapeColor) {
        g.fillStyle = eq.tapeColor;
        g.fillRect(x + w * 0.16, y + h * 0.22, w * 0.34, Math.max(1.5, h * 0.13));
      }
      var defs = eq.defects || [];
      if (defs.indexOf('wet') !== -1) {
        // Живые капли воды на мокром приборе
        var dropOff = (ts * 8) % 3.5;
        g.fillStyle = '#38bdf8';
        g.fillRect(x + w * 0.28, y + h * 0.35 + dropOff, 1.4, 2.2);
        g.fillRect(x + w * 0.65, y + h * 0.22 + ((dropOff + 1.8) % 3.5), 1.4, 2.2);
      }
      if (defs.indexOf('dusty') !== -1) {
        // Пыльные пятна на корпусе
        g.fillStyle = 'rgba(214, 195, 160, 0.72)';
        g.fillRect(x + w * 0.22, y + h * 0.52, 2.2, 1.4);
        g.fillRect(x + w * 0.56, y + h * 0.36, 2.0, 1.4);
      }
      if (defs.indexOf('dirty_lens') !== -1) {
        // Мутное пятно на стекле оптики
        g.fillStyle = 'rgba(226, 232, 240, 0.65)';
        g.beginPath();
        g.arc(x + w * 0.72, y + h * 0.52, Math.max(1.8, w * 0.14), 0, Math.PI * 2);
        g.fill();
      }
      if ((defs.indexOf('sdi_burn') !== -1 || defs.indexOf('lemo_break') !== -1) && Math.sin(ts * 14) > 0) {
        // Мигающая красная искра выгоревшего разъёма
        g.fillStyle = '#ef4444';
        g.fillRect(x + w * 0.62, y + h * 0.28, 2.2, 2.2);
        g.fillStyle = '#fde047';
        g.fillRect(x + w * 0.66, y + h * 0.31, 1.2, 1.2);
      }
    }
    return { w: w, h: h };
  }

  function drawSpeechBubble(g, cx, topY, text, style) {
    if (!text) return;
    g.font = 'bold 4.8px monospace';

    var maxChars = 25;
    var lines = [];
    if (text.length <= maxChars) {
      lines = [text];
    } else {
      var words = text.split(' ');
      var cur = '';
      words.forEach(function (w) {
        if ((cur + ' ' + w).trim().length <= maxChars) cur = (cur + ' ' + w).trim();
        else { if (cur) lines.push(cur); cur = w; }
      });
      if (cur) lines.push(cur);
      if (lines.length > 2) lines = [lines[0], lines.slice(1).join(' ').slice(0, maxChars)];
    }

    var maxW = 0;
    lines.forEach(function (l) {
      var m = g.measureText(l).width;
      if (m > maxW) maxW = m;
    });

    var bw = Math.max(30, Math.ceil(maxW) + 8);
    var bh = lines.length * 6.5 + 5;
    var bx = Math.round(cx - bw / 2);
    var by = Math.round(topY - bh - 4);

    var bg = '#ffffff', border = '#14171f', fg = '#0f172a';
    if (style === 'krasnozhon') { bg = '#fef2f2'; border = '#dc2626'; fg = '#991b1b'; }
    else if (style === 'boss')  { bg = '#fefce8'; border = '#b45309'; fg = '#78350f'; }
    else if (style === 'bigboss'){ bg = '#1e1b4b'; border = '#facc15'; fg = '#fef08a'; }
    else if (style === 'pro')   { bg = '#fff7ed'; border = '#ea580c'; fg = '#9a3412'; }
    else if (style === 'celeb') { bg = '#fdf2f8'; border = '#db2777'; fg = '#831843'; }
    else if (style === 'supply'){ bg = '#ecfdf5'; border = '#059669'; fg = '#065f46'; }

    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(bx + 1, by + 1, bw, bh);
    g.fillStyle = border;
    g.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    g.fillStyle = bg;
    g.fillRect(bx, by, bw, bh);
    g.fillStyle = border;
    g.fillRect(Math.round(cx - 2), by + bh + 1, 4, 2);
    g.fillStyle = bg;
    g.fillRect(Math.round(cx - 1), by + bh, 2, 2);

    g.fillStyle = fg;
    g.textAlign = 'center';
    for (var i = 0; i < lines.length; i++) {
      g.fillText(lines[i], Math.round(cx), by + 6 + i * 6.5);
    }
  }

  function drawRack(g, st, items, timeSec) {
    var anim = CS.FX ? CS.FX.getStationAnim(st.id) : null;
    var x = st.tx * T + (anim ? anim.shakeX : 0);
    var y = st.ty * T + (anim ? anim.offsetY : 0);
    var w = st.tw * T, h = st.th * T;
    var isSalesRack = st.type === 'SALES_RACK';
    var isReturnRack = st.type === 'RETURN_RACK';
    var catInfo = isSalesRack
      ? { rackLabel: 'ПРОДАЖА', color: '#f87171' }
      : (isReturnRack
        ? { rackLabel: 'ВОЗВРАТ/ПРИЁМКА', color: '#4ade80' }
        : (CS.CATEGORIES[st.category] || { rackLabel: 'VIP СКЛАД', color: '#facc15' }));

    g.fillStyle = 'rgba(0,0,0,0.36)';
    g.fillRect(st.tx * T + 1, st.ty * T + h - 1, w - 2, 4);

    var topY = y - 13, fullH = h + 13;
    g.fillStyle = isSalesRack ? '#450a0a' : (isReturnRack ? '#052e16' : '#141821');
    g.fillRect(x, topY, w, fullH);
    g.fillStyle = isSalesRack ? '#5c1d24' : (isReturnRack ? '#14532d' : '#333b4d');
    g.fillRect(x + 1, topY + 1, w - 2, fullH - 2);
    g.fillStyle = isSalesRack ? '#991b1b' : (isReturnRack ? '#166534' : '#5a667e');
    g.fillRect(x + 2, topY + 11, w - 4, 2);
    g.fillRect(x + 2, topY + 23, w - 4, 3);
    g.fillStyle = isSalesRack ? '#facc15' : catInfo.color;
    g.fillRect(x + 2, topY + 1, w - 4, 2);

    var cols = Math.max(2, Math.floor((w - 4) / 11));
    var useThreeRows = items.length > cols * 2;
    var maxDraw = Math.min(items.length, cols * (useThreeRows ? 3 : 2));
    if (useThreeRows) {
      // Дополнительная средняя полка, чтобы плотно показывать большой запас оптики/техники
      g.fillStyle = isSalesRack ? '#7f1d1d' : '#4b556b';
      g.fillRect(x + 2, topY + 17, w - 4, 1);
    }
    for (var i = 0; i < maxDraw; i++) {
      var eq = items[i];
      var col = i % cols;
      var row = Math.floor(i / cols);
      var ix = x + 1 + col * 11;
      var iy = useThreeRows
        ? (topY - 1 + row * 8)
        : (topY + (row === 0 ? 0 : 11));
      drawEquipSprite(g, eq.catalogId, ix, iy, eq, timeSec, 0.90);
      if (eq.codexUnbacked) {
        g.fillStyle = (Math.sin(timeSec * 12) > 0) ? '#f43f5e' : '#38bdf8';
        g.fillRect(ix + 10, iy, 4, 4);
      } else if (eq.defects.length > 0) {
        g.fillStyle = (Math.sin(timeSec * 8) > 0) ? '#ef4444' : '#f97316';
        g.fillRect(ix + 11, iy + 1, 3, 3);
      } else if (eq.prepped) {
        g.fillStyle = '#4ade80';
        g.fillRect(ix + 11, iy + 1, 3, 3);
      } else if (isSalesRack) {
        g.fillStyle = (Math.sin(timeSec * 7) > 0) ? '#facc15' : '#f97316';
        g.fillRect(ix + 11, iy + 1, 3, 3);
      }
    }

    g.fillStyle = '#64748b';
    g.fillRect(x + 1, topY, 2, fullH);
    g.fillRect(x + w - 3, topY, 2, fullH);

    // Скан-луч и светящаяся рамка при контакте со стеллажом!
    if (anim) {
      if (anim.scanColor) {
        g.fillStyle = anim.scanColor;
        g.globalAlpha = 0.55;
        g.fillRect(x + 2, Math.round(topY + anim.scanFrac * (fullH - 2)), w - 4, 2);
        g.globalAlpha = 1;
      }
      g.strokeStyle = anim.glowColor;
      g.globalAlpha = anim.glowAlpha;
      g.lineWidth = 1.2;
      g.strokeRect(x - 0.5, topY - 0.5, w + 1, fullH + 1);
      g.globalAlpha = 1;
    }

    g.fillStyle = 'rgba(15, 20, 30, 0.84)';
    g.fillRect(x, topY - 8, w, 7);
    if ((st.level || 1) > 1) {
      g.strokeStyle = '#facc15';
      g.lineWidth = 1;
      g.strokeRect(x + 0.5, topY + 0.5, w - 1, fullH - 1);
    }

    // Подсветка стеллажа, если на нём лежит техника для ЗАКРЕПЛЁННОГО заказа (📌)!
    var sData = CS.State && CS.State.data;
    if (sData && sData.pinnedOrderId && items && items.length > 0) {
      var pinOrd = sData.orders.find(function (o) { return o.id === sData.pinnedOrderId && o.status === 'ACTIVE'; });
      if (pinOrd) {
        var hasNeeded = items.some(function (it) {
          return pinOrd.requirements.some(function (r) { return !r.fulfilled && r.catalogId === it.catalogId; });
        });
        if (hasNeeded) {
          var pulse = 0.55 + Math.sin(timeSec * 8) * 0.45;
          g.save();
          g.strokeStyle = '#4ade80';
          g.globalAlpha = pulse;
          g.lineWidth = 1.6;
          g.strokeRect(x - 1, topY - 1, w + 2, fullH + 2);
          var arrowY = topY - 12 + Math.sin(timeSec * 7) * 1.8;
          g.fillStyle = '#4ade80';
          g.beginPath();
          g.moveTo(x + w / 2, arrowY + 4);
          g.lineTo(x + w / 2 - 3.5, arrowY);
          g.lineTo(x + w / 2 + 3.5, arrowY);
          g.closePath();
          g.fill();
          g.restore();
        }
      }
    }
    g.fillStyle = catInfo.color;
    g.font = 'bold 4.4px monospace';
    g.textAlign = 'center';
    var lvlTag = (st.level || 1) > 1 ? (' ★' + st.level) : '';
    g.fillText(catInfo.rackLabel + lvlTag + ' ' + items.length + '/' + st.capacity, x + w / 2, topY - 3);
  }

  function drawCharger(g, st, items, timeSec, isBlackout) {
    var x = st.tx * T, y = st.ty * T;
    var item = items[0] || null;
    var hasTurbo = !!(CS.State.data && CS.State.data.upgrades && CS.State.data.upgrades.fast_chargers);
    g.fillStyle = '#14171f';
    g.fillRect(x + 1, y - 8, 14, 22);
    g.fillStyle = hasTurbo ? '#1e3a5f' : '#2d3545';
    g.fillRect(x + 2, y - 7, 12, 20);
    if (hasTurbo && !isBlackout) {
      // Физическая синяя турбо-шина 6A сверху каждой зарядки!
      g.fillStyle = (Math.sin(timeSec * 12 + st.tx) > 0) ? '#38bdf8' : '#0284c7';
      g.fillRect(x + 2, y - 8, 12, 2);
    }
    g.fillStyle = '#141820';
    g.fillRect(x + 4, y - 2, 8, 10);
    if (item) {
      drawEquipSprite(g, item.catalogId, x + 1, y - 1, item, timeSec, 0.88);
      var pct = item.charge != null ? item.charge : 100;
      var ledCol = pct >= 95 ? '#4ade80' : (pct >= 40 ? '#facc15' : '#ef4444');
      var pulse = pct < 95 ? (Math.sin(timeSec * (isBlackout ? 3 : (hasTurbo ? 14 : 8))) > 0) : true;
      g.fillStyle = pulse ? ledCol : '#334155';
      g.fillRect(x + 6, y - 6, 4, 2);
      g.fillStyle = '#0f172a';
      g.fillRect(x + 2, y + 11, 12, 3);
      g.fillStyle = hasTurbo && pct < 95 ? '#38bdf8' : ledCol;
      g.fillRect(x + 3, y + 12, Math.round(10 * (pct / 100)), 1);
    } else {
      g.fillStyle = isBlackout ? '#475569' : '#38bdf8';
      g.fillRect(x + 6, y - 6, 4, 2);
    }
  }

  function drawTableStation(g, st, items, timeSec) {
    var anim = CS.FX ? CS.FX.getStationAnim(st.id) : null;
    var x = st.tx * T + (anim ? anim.shakeX : 0);
    var y = st.ty * T + (anim ? anim.offsetY : 0);
    var w = st.tw * T;
    var h = st.th * T;

    // Физические купленные в магазине апгрейды склада (6A Turbo, PRO-филамент, Щит АВР)
    if (st.type === 'UPGRADE_PROP') {
      var upgSpr = CS.Sprites.get('upgrade_' + st.upgradeId);
      if (upgSpr) g.drawImage(upgSpr, x, y);
      var isPowerOff = CS.State.isPowerOut();
      if (st.upgradeId === 'fast_chargers' && !isPowerOff) {
        g.fillStyle = (Math.sin(timeSec * 14) > 0) ? '#38bdf8' : '#7dd3fc';
        g.fillRect(x + 4, y + 6, 8, 2);
        if (Math.sin(timeSec * 18) > 0.3) {
          g.fillStyle = '#fef08a';
          g.fillRect(x + 7, y + 10, 2, 3);
        }
      } else if (st.upgradeId === 'printer_3d' && !isPowerOff) {
        g.fillStyle = (Math.sin(timeSec * 9) > 0) ? '#facc15' : '#4ade80';
        g.fillRect(x + 10, y + 25, 3, 2);
      } else if (st.upgradeId === 'auto_gen') {
        var genOn = CS.State.data.generator && CS.State.data.generator.running;
        g.fillStyle = genOn ? '#4ade80' : (isPowerOff ? '#ef4444' : '#facc15');
        g.fillRect(x + 6, y + 6, 4, 2);
        // Силовой кабель от щита АВР к киногенератору справа
        g.fillStyle = '#1e293b';
        g.fillRect(x + 15, y + 11, 5, 2);
        g.fillStyle = genOn ? '#4ade80' : '#f97316';
        g.fillRect(x + 16, y + 11, 3, 1);
      } else if (st.upgradeId === 'patriot_robot') {
        g.fillStyle = (Math.sin(timeSec * 12) > 0) ? '#38bdf8' : '#facc15';
        g.fillRect(x + 4, y + 5, 8, 2);
      } else if (st.upgradeId === 'solar_roof') {
        g.fillStyle = (Math.sin(timeSec * 6) > 0) ? '#4ade80' : '#facc15';
        g.fillRect(x + 4, y + 9, 8, 2);
      } else if (st.upgradeId === 'patriot_brand_sign') {
        g.fillStyle = (Math.sin(timeSec * 10) > 0) ? '#facc15' : '#38bdf8';
        g.fillRect(x + 4, y + 6, 24, 3);
      }
      var upgLabels = {
        fast_chargers:      { t: '⚡ 6A TURBO',  c: '#38bdf8' },
        printer_3d:         { t: '🖨️ PRO×2',    c: '#facc15' },
        auto_gen:           { t: '🔋 АВР',       c: '#4ade80' },
        patriot_robot:      { t: '🤖 ДОК X1',    c: '#38bdf8' },
        solar_roof:         { t: '☀️ СОЛНЦЕ',    c: '#facc15' },
        vip_lounge:         { t: '🛋️ VIP ЛАУНЖ', c: '#f472b6' },
        patriot_brand_sign: { t: '✨ MOVIE SOL.', c: '#facc15' },
      };
      var uMeta = upgLabels[st.upgradeId] || { t: '★ АПГРЕЙД', c: '#facc15' };
      g.fillStyle = 'rgba(15,20,30,0.86)';
      g.fillRect(x - 6, y - 8, st.tw * T + 12, 6);
      g.fillStyle = uMeta.c;
      g.font = 'bold 4px monospace';
      g.textAlign = 'center';
      g.fillText(uMeta.t, x + (st.tw * T) / 2, y - 3.5);
      if (anim) {
        g.strokeStyle = anim.glowColor;
        g.globalAlpha = anim.glowAlpha;
        g.lineWidth = 1.2;
        g.strokeRect(x, y, st.tw * T, st.th * T);
        g.globalAlpha = 1;
      }
      return;
    }

    // 3 постоянно работающих 3D-принтера возле стола Красножона!
    if (st.type === 'PRINTER_3D') {
      var pspr = CS.Sprites.get('station_printer_single');
      if (pspr) g.drawImage(pspr, x, y);
      var hasProPrinter = !!(CS.State.data && CS.State.data.upgrades && CS.State.data.upgrades.printer_3d);
      if (hasProPrinter) {
        // Золотой PRO-ободок после покупки апгрейда 3D-принтеров в магазине!
        g.strokeStyle = '#facc15';
        g.lineWidth = 1;
        g.strokeRect(x + 0.5, y + 3.5, 15, 25);
      }

      var prArr = CS.State.data.printers3d || [];
      var pr = prArr[st.printerIndex || 0] || { progress: (timeSec * 0.15) % 1, color: st.filamentColor || '#facc15', readyCount: 0, name: '3D' };
      var isOff = CS.State.isPowerOut();
      var col = pr.color || st.filamentColor || '#facc15';

      // Вращающаяся катушка цветного филамента сверху корпуса!
      g.fillStyle = '#0f172a';
      g.fillRect(x + 4, y - 2, 8, 6);
      g.fillStyle = col;
      g.fillRect(x + 5, y - 1, 6, 4);
      var spoolSpin = Math.floor(timeSec * (isOff ? 0 : 8) + (st.printerIndex || 0) * 2) % 4;
      g.fillStyle = '#1e293b';
      g.fillRect(x + 6 + (spoolSpin % 2) * 2, y + (spoolSpin > 1 ? 1 : 0), 2, 1);

      if (!isOff) {
        // Живая подсветка камеры печати
        g.fillStyle = 'rgba(186, 230, 253, 0.16)';
        g.fillRect(x + 4, y + 7, 8, 6);

        // Растущая по высоте Z 3D-деталь на PEI-столике!
        var buildH = Math.max(1, Math.min(5, Math.ceil(pr.progress * 5)));
        g.fillStyle = col;
        g.fillRect(x + 6, y + 13 - buildH, 4, buildH);

        // Бегающая по X каретка экструдера + горячий светящийся хотэнд!
        var phase = timeSec * (5.5 + (st.printerIndex || 0) * 1.3) + (st.printerIndex || 0) * 2.1;
        var headX = Math.round(x + 7 + Math.sin(phase) * 2.8);
        var headY = Math.round(y + 11 - buildH);
        g.fillStyle = '#94a3b8';
        g.fillRect(x + 4, headY, 8, 1); // балка X
        g.fillStyle = '#38bdf8';
        g.fillRect(headX - 1, headY - 1, 3, 3); // экструдер
        g.fillStyle = (Math.sin(timeSec * 24) > 0) ? '#fef08a' : '#f97316';
        g.fillRect(headX, headY + 2, 1, 1); // раскалённое сопло!
      }

      // Мини-прогрессбар печати внизу корпуса
      g.fillStyle = '#0f172a';
      g.fillRect(x + 2, y + 19, 12, 2);
      g.fillStyle = isOff ? '#64748b' : col;
      g.fillRect(x + 2, y + 19, Math.round(12 * Math.max(0, Math.min(1, pr.progress))), 2);

      // Значок готовых 3D-деталей в лотке (можно забрать на [E]!)
      if (pr.readyCount > 0) {
        g.fillStyle = (Math.sin(timeSec * 8) > 0) ? '#15803d' : '#22c55e';
        g.fillRect(x + 1, y - 9, 14, 7);
        g.fillStyle = '#ffffff';
        g.font = 'bold 4.2px monospace';
        g.textAlign = 'center';
        g.fillText('+' + pr.readyCount + ' 3D', x + 8, y - 4);
      } else {
        g.fillStyle = 'rgba(15,20,30,0.82)';
        g.fillRect(x, y - 8, 16, 6);
        g.fillStyle = col;
        g.font = 'bold 3.8px monospace';
        g.textAlign = 'center';
        g.fillText('3D#' + ((st.printerIndex || 0) + 1), x + 8, y - 3.5);
      }

      if (anim) {
        g.strokeStyle = anim.glowColor;
        g.globalAlpha = anim.glowAlpha;
        g.lineWidth = 1.2;
        g.strokeRect(x, y + 3, 16, 26);
        g.globalAlpha = 1;
      }
      return;
    }

    var sprMap = {
      PREP: 'station_prep',
      ELECTRONICS: 'station_electronics',
      MECHANICS: 'station_mechanics',
      PRO_DROP: 'station_pro_drop',
      OPTICS: 'station_optics',
      WASH: 'station_wash',
      OFFICE: 'station_office',
      PRINTER_3D: 'station_printer',
      DOLLY_BAY: 'station_dolly_bay',
      SALES_DESK: 'station_sales_desk',
      OPTICS_DROP: 'station_optics_drop',
      TEST_ROOM: 'station_test_room',
      PAVILION_SET: 'station_pavilion_set',
      GENERATOR: 'station_generator',
      COFFEE: 'station_coffee',
      COFFEE_VENDING: 'station_coffee_vending',
      SMOKE_ZONE: 'station_smoke_zone',
      URINAL: 'station_urinal',
      TOILET: 'station_toilet',
    };
    var spr = CS.Sprites.get(sprMap[st.type]);
    var gx = x, gy = y;
    if (st.type === 'GENERATOR' && CS.State.data.generator && CS.State.data.generator.running) {
      gx += (Math.sin(timeSec * 45) > 0 ? 0.5 : -0.5);
    }
    if (spr) g.drawImage(spr, gx, gy);

    // ==================== НОВЫЕ СТАНЦИИ: РАЗДЕВАЛКА (КРОВАТЬ + ШКАФЧИКИ), КЕЙТЕРИНГ, ЭЛЕКТРОЩИТКИ ====================
    if (st.type === 'LOCKER_BED') {
      var bw = st.tw * T;
      var bh = st.th * T;
      var sNight = CS.State.data && CS.State.data.isNightShift;
      // Каркас деревянной кровати
      g.fillStyle = '#451a03';
      g.fillRect(x + 1, y + 2, bw - 14, bh - 3);
      // Матрас и одеяло
      g.fillStyle = '#1e3a8a';
      g.fillRect(x + 3, y + 3, bw - 18, bh - 5);
      g.fillStyle = '#2563eb';
      g.fillRect(x + 11, y + 4, bw - 27, bh - 7);
      // Белая подушка слева
      g.fillStyle = '#f8fafc';
      g.fillRect(x + 3, y + 4, 7, bh - 7);
      g.fillStyle = '#cbd5e1';
      g.fillRect(x + 9, y + 4, 1, bh - 7);
      // Тумбочка справа с ноутбуком/TV и кружкой пива 🍺!
      g.fillStyle = '#78350f';
      g.fillRect(x + bw - 12, y + 2, 11, bh - 3);
      // Экран TV/ноутбука (мерцает кино ночью!)
      var tvFlick = sNight ? (Math.sin(timeSec * 9) > 0 ? '#38bdf8' : '#818cf8') : '#0f172a';
      g.fillStyle = '#1e293b';
      g.fillRect(x + bw - 11, y + 3, 7, 5);
      g.fillStyle = tvFlick;
      g.fillRect(x + bw - 10, y + 4, 5, 3);
      if (sNight) {
        g.fillStyle = 'rgba(56, 189, 248, 0.22)';
        g.fillRect(x + bw - 22, y + 1, 14, bh);
      }
      // Бокал пива с пеной 🍺
      g.fillStyle = '#f59e0b';
      g.fillRect(x + bw - 4, y + 8, 3, 5);
      g.fillStyle = '#fef3c7';
      g.fillRect(x + bw - 4, y + 7, 3, 2);
    } else if (st.type === 'LOCKER_CABINET') {
      var cw = st.tw * T;
      var ch = st.th * T;
      // 3 металлических шкафчика кладовщиков для переодевания
      g.fillStyle = '#334155';
      g.fillRect(x + 1, y + 1, cw - 2, ch - 2);
      for (var li = 0; li < 3; li++) {
        var lx = x + 2 + li * 15;
        g.fillStyle = li === 1 ? '#475569' : '#64748b';
        g.fillRect(lx, y + 2, 13, ch - 4);
        // Вентиляционные прорези
        g.fillStyle = '#0f172a';
        g.fillRect(lx + 2, y + 4, 9, 1);
        g.fillRect(lx + 2, y + 6, 9, 1);
        // Ручка и табличка
        g.fillStyle = '#facc15';
        g.fillRect(lx + 10, y + 9, 2, 3);
        g.fillStyle = '#38bdf8';
        g.fillRect(lx + 3, y + 9, 5, 2);
      }
    } else if (st.type === 'CATERING') {
      var kw = st.tw * T;
      var kh = st.th * T;
      // Прилавок кейтеринга с полосатым тентом
      g.fillStyle = '#78350f';
      g.fillRect(x + 1, y + 4, kw - 2, kh - 4);
      g.fillStyle = '#fef3c7';
      g.fillRect(x + 2, y + 5, kw - 4, 4);
      // Зелёно-белый полосатый козырёк сверху
      for (var cs = 0; cs < kw - 2; cs += 6) {
        g.fillStyle = (Math.floor(cs / 6) % 2 === 0) ? '#10b981' : '#f8fafc';
        g.fillRect(x + 1 + cs, y + 1, Math.min(6, kw - 2 - cs), 4);
      }
      // Горячие мармиты с едой, кофейник и круасаны
      g.fillStyle = '#cbd5e1';
      g.fillRect(x + 5, y + 6, 10, 5);
      g.fillStyle = '#ef4444';
      g.fillRect(x + 7, y + 7, 6, 3); // Борщ
      g.fillStyle = '#f59e0b';
      g.fillRect(x + 19, y + 6, 9, 5); // Круасаны / шаурма
      g.fillStyle = '#1e293b';
      g.fillRect(x + 33, y + 5, 8, 6); // Кофемашина кейтеринга
      // Пар над борщом и кофе
      var cSteam = y + 3 - ((timeSec * 6) % 5);
      g.fillStyle = 'rgba(255,255,255,0.55)';
      g.fillRect(x + 9, Math.round(cSteam), 2, 2);
      g.fillRect(x + 36, Math.round(cSteam), 2, 2);
    } else if (st.type === 'BREAKER_PANEL') {
      var el = CS.State.data && CS.State.data.electrician;
      var brMode = (el && el.breakerStates && el.breakerStates[st.id]) || 'GRID';
      var isGenMode = brMode === 'GEN';
      // Металлический электрощиток с 3 тумблерами!
      g.fillStyle = '#334155';
      g.fillRect(x + 2, y + 1, 12, 14);
      g.fillStyle = '#64748b';
      g.fillRect(x + 3, y + 2, 10, 12);
      // Индикаторная лампа (зелёная сеть / мигающая оранжевая на генераторе)
      g.fillStyle = isGenMode ? (Math.sin(timeSec * 10) > 0 ? '#facc15' : '#ef4444') : '#4ade80';
      g.fillRect(x + 4, y + 3, 8, 2);
      // 3 физических тумблера (вверх = сеть, вниз = генератор!)
      for (var ti = 0; ti < 3; ti++) {
        g.fillStyle = '#0f172a';
        g.fillRect(x + 4 + ti * 3, y + 6, 2, 6);
        g.fillStyle = isGenMode ? '#f97316' : '#e2e8f0';
        g.fillRect(x + 4 + ti * 3, isGenMode ? (y + 10) : (y + 6), 2, 2);
      }
    }

    // Живые постоянные микро-анимации оборудования на станциях!
    if (st.type === 'PREP' && !CS.State.isPowerOut()) {
      // Живая волна на вейвформ-мониторе стола проверки + мягкий свет инспекционной лампы!
      var wfX = Math.floor(timeSec * 10) % 6;
      g.fillStyle = '#4ade80';
      g.fillRect(x + 14 + wfX, y + 3 + (Math.sin(timeSec * 14 + wfX) > 0 ? 1 : 2), 2, 1);
      if (Math.sin(timeSec * 4) > 0.2) {
        g.fillStyle = '#ef4444';
        g.fillRect(x + 20, y + 2, 1, 1);
      }
      g.fillStyle = 'rgba(254, 240, 138, 0.14)';
      g.fillRect(x + 34, y + 4, 9, 6);
    } else if (st.type === 'SALES_DESK' && !CS.State.isPowerOut()) {
      // Пульсирующая кольцевая лампа смартфона и бегущая строка CRM на столе Красножона!
      if (Math.sin(timeSec * 4.5) > 0) {
        g.fillStyle = '#7dd3fc';
        g.fillRect(x + 34, y + 3, 2, 3);
      }
      var crmBar = 2 + (Math.floor(timeSec * 3) % 4);
      g.fillStyle = '#4ade80';
      g.fillRect(x + 8, y + 8 - crmBar, 1, crmBar);
    } else if (st.type === 'ELECTRONICS' && !CS.State.isPowerOut()) {
      // Бегущая зелёная осциллограмма на осциллографе Андрея PRO!
      var oscX = Math.floor(timeSec * 12) % 6;
      g.fillStyle = '#4ade80';
      g.fillRect(x + 35 + oscX, y + 3 + (Math.sin(timeSec * 16) > 0 ? 0 : 1), 2, 1);
    } else if (st.type === 'OFFICE' && !CS.State.isPowerOut()) {
      // Мигающий красный REC на 4-камерном мониторе CCTV + мерцание камер + пар от кофе Вити!
      if (Math.sin(timeSec * 5) > 0) {
        g.fillStyle = '#ef4444';
        g.fillRect(x + 4, y + 2, 2, 1);
      }
      var scanCam = Math.floor(timeSec * 2) % 4;
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.fillRect(x + (scanCam % 2 === 0 ? 3 : 11), y + (scanCam < 2 ? 1 : 6), 7, 1);
      var cupSteam = y + 9 - ((timeSec * 6) % 5);
      g.fillStyle = 'rgba(255,255,255,0.45)';
      g.fillRect(x + 42, Math.round(cupSteam), 2, 2);
    } else if (st.type === 'OPTICS' && !CS.State.isPowerOut()) {
      // Тонкий зелёный луч коллиматора в кабинете Александра
      if (items && items.length > 0 && Math.sin(timeSec * 7) > -0.2) {
        g.fillStyle = 'rgba(74, 222, 128, 0.7)';
        g.fillRect(x + 19, y + 5, 16, 1);
      }
    }

    if (st.type === 'GENERATOR') {
      var gen = CS.State.data.generator || { running: false, fuel: 100 };
      var powerOut = CS.State.isPowerOut();
      g.fillStyle = gen.running ? '#4ade80' : (powerOut && Math.sin(timeSec * 10) > 0 ? '#ef4444' : '#64748b');
      g.fillRect(x + 38, y + 14, 3, 3);
      g.fillStyle = '#0f172a';
      g.fillRect(x + 5, y + 23, 38, 3);
      g.fillStyle = gen.fuel > 30 ? '#facc15' : '#ef4444';
      g.fillRect(x + 6, y + 24, Math.round(36 * (gen.fuel / 100)), 1);
      if (gen.running) {
        var puffY = y - 2 - ((timeSec * 12) % 8);
        g.fillStyle = 'rgba(203, 213, 225, 0.52)';
        g.fillRect(x + 7, Math.round(puffY), 4, 3);
        g.fillRect(x + 9, Math.round(puffY - 3), 3, 2);
      }
    }

    if (st.type === 'COFFEE') {
      var steamY = y - 1 - ((timeSec * 7) % 5);
      g.fillStyle = 'rgba(255, 255, 255, 0.5)';
      g.fillRect(x + 7, Math.round(steamY), 2, 2);
    }

    if (st.type === 'COFFEE_VENDING') {
      // Живые мигающие кнопки выбора напитков, зелёный купюроприёмник и пар из окошка выдачи!
      if (!CS.State.isPowerOut()) {
        var btnBlink = Math.floor(timeSec * 3) % 3;
        g.fillStyle = btnBlink === 0 ? '#facc15' : '#f97316';
        g.fillRect(x + 4, y + 9, 4, 2);
        g.fillStyle = btnBlink === 1 ? '#7dd3fc' : '#38bdf8';
        g.fillRect(x + 4, y + 12, 4, 2);
        g.fillStyle = (Math.sin(timeSec * 6) > 0) ? '#4ade80' : '#15803d';
        g.fillRect(x + 11, y + 9, 1, 2);
      }
      var vSteam = y + 21 - ((timeSec * 7) % 5);
      g.fillStyle = 'rgba(255, 255, 255, 0.48)';
      g.fillRect(x + 7, Math.round(vSteam), 2, 2);
    }

    if (st.type === 'SMOKE_ZONE') {
      // Тонкий сизый дымок над пепельницей и пар от стаканчика на скамейке Курилки!
      var sY1 = y + 6 - ((timeSec * 6) % 8);
      var sX1 = x + 25 + Math.sin(timeSec * 3.5) * 1.5;
      g.fillStyle = 'rgba(203, 213, 225, 0.48)';
      g.fillRect(Math.round(sX1), Math.round(sY1), 2, 2);
      var cY1 = y + 8 - ((timeSec * 5) % 5);
      g.fillStyle = 'rgba(255, 255, 255, 0.42)';
      g.fillRect(x + 16, Math.round(cY1), 1, 2);
    }

    // Светящийся контур и скан-луч при контакте со станцией!
    if (anim) {
      var sw = st.tw * T, sh = st.th * T;
      if (anim.scanColor) {
        g.fillStyle = anim.scanColor;
        g.globalAlpha = 0.45;
        g.fillRect(x + 2, Math.round(y + anim.scanFrac * (sh - 2)), sw - 4, 2);
        g.globalAlpha = 1;
      }
      g.strokeStyle = anim.glowColor;
      g.globalAlpha = anim.glowAlpha;
      g.lineWidth = 1.2;
      g.strokeRect(x + 0.5, y + 2, sw - 1, sh - 2);
      g.globalAlpha = 1;
    }

    if (items && items.length > 0) {
      if (st.type === 'DOLLY_BAY') {
        items.slice(0, 4).forEach(function (eq, idx) {
          var dx = x + 5 + idx * 17, dy = y + 7;
          drawEquipSprite(g, eq.catalogId, dx, dy, eq, timeSec, 1.05);
          g.fillStyle = eq.prepped ? '#4ade80' : '#facc15';
          g.fillRect(dx + 14, dy - 1, 3, 3);
        });
      } else if (st.type === 'OPTICS_DROP') {
        // Тумба чистой оптики (2×2 тайла = 32×32px): компактная сетка 2×2 строго внутри границ!
        var maxVis = 4;
        items.slice(0, maxVis).forEach(function (eq, idx) {
          var col = idx % 2, row = Math.floor(idx / 2);
          var sx = x + 3 + col * 13;
          var sy = y + 3 + row * 12;
          drawEquipSprite(g, eq.catalogId, sx, sy, eq, timeSec, 0.78);
          g.fillStyle = '#c084fc';
          g.fillRect(sx + 9, sy, 2, 2);
        });
        if (items.length > maxVis) {
          g.fillStyle = 'rgba(15, 23, 42, 0.90)';
          g.fillRect(x + w - 13, y + h - 7, 12, 6);
          g.fillStyle = '#e9d5ff';
          g.font = 'bold 4.5px monospace';
          g.textAlign = 'center';
          g.fillText('+' + (items.length - maxVis), x + w - 7, y + h - 2.5);
          g.textAlign = 'left';
        }
      } else if (st.type === 'SALES_DESK' || st.type === 'TEST_ROOM' || st.type === 'PRO_DROP') {
        items.slice(0, 6).forEach(function (eq, idx) {
          var sx = x + 4 + (idx % 3) * 13, sy = y + 6 + Math.floor(idx / 3) * 6;
          drawEquipSprite(g, eq.catalogId, sx, sy, eq, timeSec, 0.90);
          if (st.type === 'SALES_DESK') {
            g.fillStyle = (Math.sin(timeSec * 9) > 0) ? '#ef4444' : '#facc15';
          } else if (st.type === 'TEST_ROOM') {
            g.fillStyle = eq.status === CS.STATUS.TESTING ? '#38bdf8' : ((Math.sin(timeSec * 8) > 0) ? '#4ade80' : '#facc15');
          } else if (st.type === 'PRO_DROP') {
            g.fillStyle = eq.defects.length > 0 ? ((Math.sin(timeSec * 8) > 0) ? '#ef4444' : '#f97316') : '#4ade80';
          } else {
            g.fillStyle = '#c084fc';
          }
          g.fillRect(sx + 10, sy - 1, 3, 3);
        });
      } else {
        var eq = items[0];
        drawEquipSprite(g, eq.catalogId, x + 15, y + 4, eq, timeSec, 1.18);
        if (eq.codexUnbacked) { g.fillStyle = (Math.sin(timeSec * 12) > 0) ? '#f43f5e' : '#38bdf8'; g.fillRect(x + 31, y + 3, 4, 4); }
        else if (eq.defects.length > 0) { g.fillStyle = '#ef4444'; g.fillRect(x + 31, y + 3, 4, 4); }
        else if (!eq.inspectedReturn) { g.fillStyle = '#facc15'; g.fillRect(x + 31, y + 3, 4, 4); }
        else if (eq.prepped) { g.fillStyle = '#4ade80'; g.fillRect(x + 31, y + 3, 4, 4); }
      }
    }

    var shortLabel = '';
    var lblColor = '#e2e8f0';
    if (st.type === 'PREP') shortLabel = 'ПРЕП-СТОЛ';
    else if (st.type === 'ELECTRONICS') { shortLabel = 'АНДРЕЙ (ЭЛЕКТР.)'; lblColor = '#38bdf8'; }
    else if (st.type === 'MECHANICS') { shortLabel = 'МИША (МЕХАНИКА)'; lblColor = '#fb923c'; }
    else if (st.type === 'PRO_DROP') { shortLabel = 'PRO SERVICE ПРИЁМ'; lblColor = '#f97316'; }
    else if (st.type === 'OPTICS') {
      var hasKozlov = CS.State.data.kozlov && CS.State.data.kozlov.present;
      shortLabel = hasKozlov ? 'ОПТИКА (АЛЕКСАНДР + КОЗЛОВ)' : 'ОПТИКА (АЛЕКСАНДР)';
      lblColor = '#d8b4fe';
    }
    else if (st.type === 'WASH') shortLabel = 'СУШКА/МОЙКА';
    else if (st.type === 'OFFICE') {
      var sup = CS.State.data.suppliers;
      var pendingCctv = CS.State.data.cctvDisputes && CS.State.data.cctvDisputes.length > 0;
      shortLabel = (sup && sup.state === 'WAITING_VITIA')
        ? '📦 ПРИНЯТЬ ПОСТАВКУ!'
        : (pendingCctv ? '📹 ПРОВЕРИТЬ CCTV!' : 'СТОЛ ВИТИ (НОУТБУК / CCTV)');
      lblColor = (sup && sup.state === 'WAITING_VITIA') ? '#4ade80' : (pendingCctv ? '#38bdf8' : '#fde047');
    }
    else if (st.type === 'PRINTER_3D') shortLabel = '3D-ПРИНТЕР';
    else if (st.type === 'DOLLY_BAY') { shortLabel = 'ДОЛЛИ / РЕЛЬСЫ (МАКС)'; lblColor = '#fb923c'; }
    else if (st.type === 'SALES_DESK') { shortLabel = 'КРАСНОЖОН'; lblColor = '#f87171'; }
    else if (st.type === 'OPTICS_DROP') { shortLabel = 'ЧИСТАЯ ОПТИКА'; lblColor = '#c084fc'; }
    else if (st.type === 'TEST_ROOM') {
      var hasReady = items && items.some(function (e) { return e.status === CS.STATUS.SHELF; });
      shortLabel = hasReady ? '📦 ЗАБРАТЬ НА ОТГРУЗКУ!' : st.name.toUpperCase();
      lblColor = hasReady ? '#4ade80' : '#7dd3fc';
    }
    else if (st.type === 'PAVILION_SET') { shortLabel = 'ПЛОЩАДКА ПАВИЛЬОНА'; lblColor = '#f472b6'; }
    else if (st.type === 'GENERATOR') {
      var g2 = CS.State.data.generator || { running: false, fuel: 100 };
      shortLabel = CS.State.isPowerOut()
        ? '⚡ ЗАПУСТИ ГЕНЕРАТОР!'
        : (g2.running ? 'ГЕНЕРАТОР ON (' + Math.round(g2.fuel) + '%)' : 'ГЕНЕРАТОР MS');
      lblColor = CS.State.isPowerOut() ? '#ef4444' : (g2.running ? '#4ade80' : '#fb923c');
    }
    else if (st.type === 'COFFEE') { shortLabel = '☕'; lblColor = '#fde047'; }
    else if (st.type === 'COFFEE_VENDING') { shortLabel = '☕ АВТОМАТ 75₴'; lblColor = '#fde047'; }
    else if (st.type === 'SMOKE_ZONE') { shortLabel = '🚬 КУРИЛКА'; lblColor = '#7dd3fc'; }
    else if (st.type === 'URINAL') {
      var uBusy = (CS.State.data.crew || []).concat(CS.State.data.hiredStaff || []).some(function (a) {
        return a.aiState === 'TOILET_USE' && a.targetStationId === st.id;
      });
      shortLabel = uBusy ? '💧 ЗАНЯТО' : '💧 ПИССУАР';
      lblColor = uBusy ? '#facc15' : '#7dd3fc';
    }
    else if (st.type === 'TOILET') {
      var tWho = (CS.State.data.crew || []).concat(CS.State.data.hiredStaff || []).find(function (a) {
        return a.aiState === 'TOILET_USE' && a.targetStationId === st.id;
      });
      shortLabel = tWho ? ('🚽 ' + tWho.name.toUpperCase() + '!') : '🚽 WC';
      lblColor = tWho ? '#f87171' : '#bae6fd';
    }
    else if (st.type === 'LOCKER_BED') {
      var isNightChill = CS.State.data && CS.State.data.isNightShift;
      shortLabel = isNightChill ? '🍺🎬 ЛЁША СМОТРИТ КИНО' : '🛏️ КРОВАТЬ + TV';
      lblColor = isNightChill ? '#38bdf8' : '#fde68a';
    }
    else if (st.type === 'LOCKER_CABINET') { shortLabel = '🚪 ШКАФЧИКИ'; lblColor = '#cbd5e1'; }
    else if (st.type === 'CATERING') { shortLabel = '🍽️ КЕЙТЕРИНГ (ЕДА / ОЛЯ)'; lblColor = '#4ade80'; }
    else if (st.type === 'BREAKER_PANEL') {
      var elSt = CS.State.data && CS.State.data.electrician;
      var bm = (elSt && elSt.breakerStates && elSt.breakerStates[st.id]) || 'GRID';
      shortLabel = bm === 'GEN' ? '⚡ ГЕНЕРАТОР!' : '⚡ ЩИТОК';
      lblColor = bm === 'GEN' ? '#facc15' : '#4ade80';
    }

    if (shortLabel) {
      var lw = st.tw * T;
      g.fillStyle = 'rgba(15,20,30,0.82)';
      g.fillRect(x - 2, y - 7, lw + 4, 6);
      g.fillStyle = lblColor;
      g.font = 'bold 4.2px monospace';
      g.textAlign = 'center';
      g.fillText(shortLabel, x + lw / 2, y - 2.5);
    }
  }

  function drawCrewGadget(g, st, timeSec) {
    var x = st.tx * T, y = st.ty * T;
    var w = st.tw * T, h = st.th * T;
    var s = CS.State.data;
    var crewId = st.crewId || (st.requiresCrewUpgrade && st.requiresCrewUpgrade.crewId);
    var gDef = (CS.CREW_GADGETS && crewId) ? CS.CREW_GADGETS[crewId] : null;
    var lvl = (CS.State.getCrewUpgradeLevel && crewId) ? CS.State.getCrewUpgradeLevel(crewId) : 2;
    var cd = (s && s.gadgetCooldowns && s.gadgetCooldowns[st.id]) ? s.gadgetCooldowns[st.id] : 0;
    var ready = cd <= 0.05;
    var tierCol = lvl >= 4 ? '#facc15' : (lvl >= 3 ? '#38bdf8' : '#22d3ee');

    // Светящаяся площадка на полу под интерактивным гаджетом
    g.save();
    g.fillStyle = ready
      ? (lvl >= 4 ? 'rgba(250, 204, 21, 0.16)' : 'rgba(34, 211, 238, 0.14)')
      : 'rgba(15, 23, 42, 0.25)';
    g.fillRect(x - 1, y - 1, w + 2, h + 2);
    g.strokeStyle = ready ? tierCol : '#475569';
    g.lineWidth = ready ? 1.1 : 0.7;
    if (ready) {
      g.globalAlpha = 0.55 + Math.sin(timeSec * 5 + st.tx) * 0.35;
    }
    g.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
    g.restore();

    // Основной 32×24 пиксель-арт спрайт гаджета
    var spr = CS.Sprites.get(st.id);
    if (spr) {
      var drawY = y + h - spr.height;
      g.drawImage(spr, x, drawY);
    } else {
      g.fillStyle = '#1e293b';
      g.fillRect(x + 2, y + 1, w - 4, h - 2);
      g.fillStyle = tierCol;
      g.fillRect(x + 4, y + 3, w - 8, 3);
    }

    // Индикатор готовности [E] или полоса перезарядки
    var cx = x + w / 2;
    if (ready) {
      var bob = Math.sin(timeSec * 6 + st.tx) * 1.4;
      g.fillStyle = lvl >= 4 ? '#854d0e' : '#0e7490';
      g.fillRect(Math.round(cx - 11), Math.round(y - 16 + bob), 22, 6.5);
      g.strokeStyle = tierCol;
      g.lineWidth = 0.7;
      g.strokeRect(Math.round(cx - 11), Math.round(y - 16 + bob), 22, 6.5);
      g.fillStyle = '#fef08a';
      g.font = 'bold 4.2px monospace';
      g.textAlign = 'center';
      g.fillText('⚡ [E]', cx, y - 11.2 + bob);
    } else {
      var tier = CS.State.getCrewUpgradeTier ? CS.State.getCrewUpgradeTier(crewId) : { cooldownMult: 1 };
      var maxCd = Math.max(5, (gDef ? gDef.cooldownSec : 45) * (tier.cooldownMult || 1));
      var frac = Math.max(0, Math.min(1, 1 - cd / maxCd));
      g.fillStyle = 'rgba(15, 23, 42, 0.90)';
      g.fillRect(x + 2, y - 14, w - 4, 5);
      g.fillStyle = '#38bdf8';
      g.fillRect(x + 3, y - 13, Math.round((w - 6) * frac), 3);
      g.fillStyle = '#e2e8f0';
      g.font = 'bold 3.8px monospace';
      g.textAlign = 'center';
      g.fillText(Math.ceil(cd) + 'с', cx, y - 15.2);
    }

    // Компактная табличка гаджета + звёзды уровня героя
    var stars = lvl >= 4 ? '★★★' : (lvl >= 3 ? '★★' : '★');
    var lbl = (gDef ? (gDef.icon + ' ' + gDef.shortName) : st.name) + ' ' + stars;
    var lw = Math.max(w + 6, lbl.length * 3.1 + 6);
    g.fillStyle = 'rgba(15, 20, 30, 0.88)';
    g.fillRect(Math.round(cx - lw / 2), y - 7.5, Math.round(lw), 6.2);
    g.fillStyle = ready ? tierCol : '#94a3b8';
    g.font = 'bold 4px monospace';
    g.textAlign = 'center';
    g.fillText(lbl, cx, y - 3);
  }

  function drawReturnPallet(g, st, items, timeSec) {
    var x = st.tx * T, y = st.ty * T, w = st.tw * T, h = st.th * T;
    g.strokeStyle = '#facc15';
    g.lineWidth = 1;
    g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    g.fillStyle = '#7c5838';
    g.fillRect(x + 3, y + 3, w - 6, h - 6);
    g.fillStyle = '#604228';
    for (var py = y + 6; py < y + h - 4; py += 5) g.fillRect(x + 3, py, w - 6, 1);

    var unloadingCount = 0;
    items.forEach(function (it) { if (it.status === CS.STATUS.UNLOADING) unloadingCount++; });
    var maxShow = Math.min(items.length, 15);
    for (var i = 0; i < maxShow; i++) {
      var eq = items[i];
      var col = i % 5, row = Math.floor(i / 5);
      var ix = x + 3 + col * 14, iy = y + 2 + row * 9;
      drawEquipSprite(g, eq.catalogId, ix, iy, eq, timeSec, 0.92);

      if (eq.status === CS.STATUS.UNLOADING) {
        g.fillStyle = (Math.sin(timeSec * 9) > 0) ? '#4ade80' : '#facc15';
        g.fillRect(ix + 9, iy, 4, 4);
      } else if (eq.codexUnbacked) {
        g.fillStyle = (Math.sin(timeSec * 12) > 0) ? '#f43f5e' : '#38bdf8';
        g.fillRect(ix + 9, iy, 4, 4);
      } else if (eq.defects.indexOf('wet') !== -1) {
        g.fillStyle = (Math.sin(timeSec * 10) > 0) ? '#38bdf8' : '#0284c7';
        g.fillRect(ix + 10, iy, 3, 3);
      } else if (!eq.inspectedReturn || eq.defects.length > 0) {
        g.fillStyle = (Math.sin(timeSec * 6) > 0) ? '#facc15' : '#f97316';
        g.fillRect(ix + 10, iy, 3, 3);
      }
    }

    g.fillStyle = 'rgba(15,20,30,0.82)';
    g.fillRect(x, y - 7, w, 6);
    g.fillStyle = unloadingCount > 0 ? '#4ade80' : (items.length > 0 ? '#facc15' : '#94a3b8');
    g.font = 'bold 4.2px monospace';
    g.textAlign = 'center';
    var lbl = unloadingCount > 0 ? 'РАЗГРУЗКА +₴ (' + unloadingCount + ')' : 'ПРИЁМКА (' + items.length + '/' + st.capacity + ')';
    g.fillText(lbl, x + w / 2, y - 2.5);
  }

  function drawCart(g, cart, isAttached) {
    var spr = CS.Sprites.get(cart.isElectric ? 'cart_emagliner' : 'cart_magliner') || CS.Sprites.get('cart_magliner');
    var x = Math.round(cart.x - 11), y = Math.round(cart.y - 12);
    if (cart.isElectric) {
      g.strokeStyle = isAttached ? '#facc15' : 'rgba(56, 189, 248, 0.85)';
      g.lineWidth = isAttached ? 1.3 : 0.9;
      g.strokeRect(x - 1, y - 1, 24, 21);
    } else if (isAttached) {
      g.strokeStyle = '#facc15';
      g.lineWidth = 1;
      g.strokeRect(x - 1, y - 1, 24, 21);
    }
    if (spr) g.drawImage(spr, x, y);
    for (var i = 0; i < cart.items.length; i++) {
      var eq = CS.State.getEquipmentById(cart.items[i]);
      if (!eq) continue;
      drawEquipSprite(g, eq.catalogId, x + 3 + (i % 2) * 2, y - 3 - i * 3, eq, 0, 0.94);
    }
    if (cart.items.length > 0 || cart.isElectric) {
      g.fillStyle = cart.isElectric ? 'rgba(12, 74, 110, 0.92)' : 'rgba(15,23,42,0.88)';
      g.fillRect(x + 2, y + 16, 18, 6);
      g.fillStyle = cart.isElectric ? '#7dd3fc' : '#facc15';
      g.font = 'bold 4.6px monospace';
      g.textAlign = 'center';
      g.fillText((cart.isElectric ? '⚡' : '') + cart.items.length + '/' + cart.capacity, x + 11, y + 20.5);
    }
  }

  function drawClient(g, order, timeSec, shaking) {
    if (!order.clientPos) return;
    var cx = order.clientPos.x, cy = order.clientPos.y;
    var isContactTarget = CS.Player && CS.Player.nearestClientOrder && CS.Player.nearestClientOrder.id === order.id;
    if (isContactTarget) {
      g.strokeStyle = '#38bdf8';
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(cx, cy + 1, 8 + Math.sin(timeSec * 8) * 0.8, 3.6, 0, 0, Math.PI * 2);
      g.stroke();
    }
    var headTop = CS.Sprites.drawCharacter(g, cx, cy, {
      facing: order.targetStationId === 'dock_dispatch' ? 'up' : 'down',
      walkFrame: 0,
      shirt: order.client.shirt,
      hat: order.client.hat,
      shaking: shaking,
      timeSec: timeSec,
    });

    var bob = Math.sin(timeSec * 4) * 1.5;
    var bx = Math.round(cx - 21), by = Math.round(headTop - 16 + bob);
    var bw = 42, bh = 13;

    g.fillStyle = order.isVip ? '#422006' : (order.isPavilion ? '#500724' : (order.isTestRoom ? '#0c4a6e' : '#1e2430'));
    g.fillRect(bx, by, bw, bh);
    g.strokeStyle = order.isVip ? '#facc15' : (order.isPavilion ? '#f472b6' : (order.isTestRoom ? '#38bdf8' : '#94a3b8'));
    g.lineWidth = 1;
    g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    var delivered = order.deliveredIds.length;
    var total = order.requirements.length;
    g.fillStyle = '#f8fafc';
    g.font = 'bold 4.6px monospace';
    g.textAlign = 'center';
    if (order.status === 'TESTING_WAIT') {
      g.fillText('ТЕСТ ' + Math.ceil(order.testTimer) + 'с', cx, by + 6);
      var tFrac = Math.max(0, Math.min(1, 1 - (order.testTimer / 14.0)));
      g.fillStyle = '#0f172a';
      g.fillRect(bx + 3, by + 8, bw - 6, 3);
      g.fillStyle = '#38bdf8';
      g.fillRect(bx + 3, by + 8, Math.round((bw - 6) * tFrac), 3);
      return;
    }
    var tag = order.isPavilion ? 'ПАВ ' : (order.isTestRoom ? 'ТЕСТ ' : (order.projectType === 'FEATURE' ? 'КИНО ' : (order.isBranch ? 'ФИЛ ' : (order.isVip ? 'VIP ' : ''))));
    g.fillText(tag + delivered + '/' + total + ' поз.', cx, by + 6);

    var rem = Math.max(0, order.deadlineMin - CS.State.data.timeMin);
    var maxSpan = Math.max(30, order.deadlineMin - order.createdMin);
    var frac = Math.min(1, rem / maxSpan);
    g.fillStyle = '#0f172a';
    g.fillRect(bx + 3, by + 8, bw - 6, 3);
    g.fillStyle = frac > 0.4 ? '#4ade80' : (frac > 0.2 ? '#facc15' : '#ef4444');
    g.fillRect(bx + 3, by + 8, Math.round((bw - 6) * frac), 3);
  }

  function drawActor(g, actor, isPlayerControlled, timeSec, speechesToDraw, shaking, badgeOverride) {
    var carryEq = actor.carryingId ? CS.State.getEquipmentById(actor.carryingId) : null;

    if (isPlayerControlled) {
      g.strokeStyle = '#facc15';
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(actor.x, actor.y + 1, 8 + Math.sin(timeSec * 6) * 0.8, 3.6, 0, 0, Math.PI * 2);
      g.stroke();
    } else if (CS.Player && CS.Player.nearestCrew && CS.Player.nearestCrew.id === actor.id) {
      // Голубое кольцо и индикатор контакта 💬 у ближайшего коллеги!
      g.strokeStyle = '#38bdf8';
      g.lineWidth = 1.0;
      g.beginPath();
      g.ellipse(actor.x, actor.y + 1, 7.5 + Math.sin(timeSec * 7) * 0.6, 3.2, 0, 0, Math.PI * 2);
      g.stroke();
    }

    var crewUpgLvl = (CS.State.getCrewUpgradeLevel && actor.id && !badgeOverride)
      ? CS.State.getCrewUpgradeLevel(actor.id)
      : 1;

    // Лёша ночью лежит в раздевалке на кровати и смотрит фильмы под пиво!
    if (actor.isNightChilling) {
      g.save();
      g.translate(Math.round(actor.x), Math.round(actor.y));
      // Тело под одеялом горизонтально
      g.fillStyle = actor.shirt || '#6366f1';
      g.fillRect(-10, -4, 14, 7);
      g.fillStyle = '#2563eb';
      g.fillRect(-4, -4, 12, 7);
      // Голова на подушке слева
      g.fillStyle = actor.skin || '#f4c5a0';
      g.fillRect(-16, -4, 6, 6);
      g.fillStyle = actor.hair || '#2c1e16';
      g.fillRect(-17, -5, 6, 3);
      // Наушники Лёши
      g.fillStyle = '#38bdf8';
      g.fillRect(-15, -5, 2, 7);
      // Кружка пива в руке 🍺
      g.fillStyle = '#f59e0b';
      g.fillRect(4, -7 + Math.round(Math.sin(timeSec * 3) * 0.8), 3, 4);
      g.fillStyle = '#fef3c7';
      g.fillRect(4, -8 + Math.round(Math.sin(timeSec * 3) * 0.8), 3, 1.5);
      g.restore();

      g.fillStyle = 'rgba(15,23,42,0.88)';
      g.fillRect(Math.round(actor.x - 18), Math.round(actor.y + 5), 36, 6.5);
      g.fillStyle = '#38bdf8';
      g.font = 'bold 4.2px monospace';
      g.textAlign = 'center';
      g.fillText('🍺 Лёша (Кино)', actor.x, actor.y + 9.8);
      if (actor.speech) {
        speechesToDraw.push({ x: actor.x, y: actor.y - 10, text: actor.speech, style: 'crew' });
      }
      return;
    }

    var headTop = CS.Sprites.drawCharacter(g, actor.x, actor.y, {
      facing: actor.facing,
      walkFrame: actor.walkFrame,
      carrying: !!carryEq || !!actor.carryingNewBox || !!actor.carryingSpriteId,
      bodyType: actor.bodyType,
      shirt: actor.shirt,
      vest: actor.vest,
      pants: actor.pants,
      hair: actor.hair,
      hairStyle: actor.hairStyle,
      gait: actor.gait,
      accessory: actor.accessory,
      talking: !!actor.speech,
      smoking: !!actor.isSmoking,
      relaxed: (actor.smokeBuffTimer || 0) > 0 || (actor.toiletBuffTimer || 0) > 0,
      limping: (actor.herniaLimpTimer || 0) > 0,
      working: actor.aiState === 'WORKING' || actor.aiState === 'KOLOBOK_FPV_BUILD' || actor.aiState === 'KOLOBOK_PAVILION_WORK',
      sitting: !!actor.isSittingToilet,
      onScooter: (!!actor.hasScooter || !!actor.ridingGadgetScooter) && actor.aiState !== 'TOILET_USE' && actor.aiState !== 'WORKING',
      upgradeLevel: crewUpgLvl,
      powerGrip: (actor.powerGripTimer || 0) > 0,
      beard: actor.beard,
      skin: actor.skin,
      hat: actor.hat,
      glasses: actor.glasses,
      bald: actor.bald,
      prop: actor.prop,
      isBoss: actor.id === 'chabannyi',
      isBigBoss: actor.id === 'kuzmenko_boss',
      isKrasnozhon: actor.id === 'krasnozhon',
      shaking: shaking,
      timeSec: timeSec,
    });

    // Сборка FPV-дрона Колобком на рабочем месте!
    if (actor.aiState === 'KOLOBOK_FPV_BUILD') {
      var dx = Math.round(actor.x);
      var dy = Math.round(actor.y - 16);
      // X-рама FPV-дрона + 4 пропеллера + камера + полоса прогресса
      g.strokeStyle = '#1e293b';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(dx - 6, dy - 4); g.lineTo(dx + 6, dy + 4);
      g.moveTo(dx + 6, dy - 4); g.lineTo(dx - 6, dy + 4);
      g.stroke();
      g.fillStyle = '#0f172a';
      g.fillRect(dx - 2.5, dy - 2, 5, 4);
      g.fillStyle = '#ef4444';
      g.fillRect(dx - 1, dy - 3, 2, 2);
      // Вращающиеся микро-пропеллеры
      var spinCol = (Math.floor(timeSec * 20) % 2 === 0) ? '#38bdf8' : '#facc15';
      g.fillStyle = spinCol;
      g.fillRect(dx - 8, dy - 5, 4, 1.5);
      g.fillRect(dx + 4, dy - 5, 4, 1.5);
      g.fillRect(dx - 8, dy + 3.5, 4, 1.5);
      g.fillRect(dx + 4, dy + 3.5, 4, 1.5);
      // Прогресс-бар сборки FPV
      var fpvPct = Math.max(0, Math.min(1, actor.fpvProgress || 0));
      g.fillStyle = 'rgba(15,23,42,0.92)';
      g.fillRect(dx - 13, dy - 12, 26, 4);
      g.fillStyle = '#38bdf8';
      g.fillRect(dx - 12, dy - 11, Math.round(24 * fpvPct), 2);
    }

    if (carryEq) {
      var espr = CS.Sprites.getEquipmentSprite(carryEq.catalogId);
      var cw = (espr && espr.worldW ? espr.worldW : 16) * 1.12;
      var ch = (espr && espr.worldH ? espr.worldH : 14) * 1.12;
      var bobY = (Math.floor(actor.walkFrame) % 2 === 1) ? -1 : 0;
      drawEquipSprite(g, carryEq.catalogId, Math.round(actor.x - cw / 2), Math.round(headTop - ch - 1 + bobY), carryEq, timeSec, 1.12);
      if (isPlayerControlled) {
        g.fillStyle = 'rgba(15,20,30,0.84)';
        g.fillRect(Math.round(actor.x - 19), Math.round(headTop - ch - 7 + bobY), 38, 6);
        g.fillStyle = carryEq.defects.length > 0 ? '#f87171' : (carryEq.prepped ? '#4ade80' : '#facc15');
        g.font = 'bold 4.4px monospace';
        g.textAlign = 'center';
        g.fillText(carryEq.shortName, actor.x, headTop - ch - 2.5 + bobY);
      }
    } else if (actor.carryingSpriteId) {
      var bspr = CS.Sprites.getEquipmentSprite(actor.carryingSpriteId);
      var bw = (bspr && bspr.worldW ? bspr.worldW : 16) * 1.1;
      var bh = (bspr && bspr.worldH ? bspr.worldH : 14) * 1.1;
      drawEquipSprite(g, actor.carryingSpriteId, Math.round(actor.x - bw / 2), Math.round(headTop - bh - 1), null, timeSec, 1.1);
    } else if (actor.carryingNewBox) {
      // Коробка новой техники у Миколы!
      g.fillStyle = '#78350f';
      g.fillRect(Math.round(actor.x - 6), Math.round(headTop - 11), 12, 9);
      g.fillStyle = '#facc15';
      g.fillRect(Math.round(actor.x - 1), Math.round(headTop - 11), 2, 9);
    }

    var badgeCol = '#141821', nameCol = '#e2e8f0';
    if (isPlayerControlled) { badgeCol = '#854d0e'; nameCol = '#fef08a'; }
    else if (actor.id === 'krasnozhon') { badgeCol = '#7f1d1d'; nameCol = '#fecaca'; }
    else if (actor.id === 'kuzmenko_boss') { badgeCol = '#1e1b4b'; nameCol = '#facc15'; }
    else if (actor.id === 'chabannyi') { badgeCol = '#78350f'; nameCol = '#fde047'; }
    else if (badgeOverride === 'pro') { badgeCol = '#9a3412'; nameCol = '#fed7aa'; }
    else if (badgeOverride === 'kozlov') { badgeCol = '#312e81'; nameCol = '#c7d2fe'; }
    else if (badgeOverride === 'buyer') { badgeCol = '#065f46'; nameCol = '#fde047'; }
    else if (badgeOverride === 'oneac') { badgeCol = '#0c4a6e'; nameCol = '#bae6fd'; }
    else if (badgeOverride === 'celeb') { badgeCol = '#500724'; nameCol = '#fbcfe8'; }
    else if (badgeOverride === 'supply') { badgeCol = '#064e3b'; nameCol = '#6ee7b7'; }
    else if (crewUpgLvl >= 4) { badgeCol = '#713f12'; nameCol = '#fef08a'; }
    else if (crewUpgLvl >= 3) { badgeCol = '#0c4a6e'; nameCol = '#bae6fd'; }

    var rankSuffix = (!badgeOverride && crewUpgLvl >= 2)
      ? (crewUpgLvl >= 4 ? ' ★★★' : (crewUpgLvl >= 3 ? ' ★★' : ' ★'))
      : '';
    var label = isPlayerControlled
      ? '▶ ' + actor.name + rankSuffix
      : (actor.id === 'kuzmenko_boss'
        ? '👑 ' + actor.name
        : (badgeOverride === 'kozlov'
          ? '🔬 ' + actor.name
          : (badgeOverride === 'buyer' ? '💰 ' + actor.name : (actor.name + rankSuffix))));
    var bw = Math.max(26, label.length * 3.3 + 6);
    g.fillStyle = badgeCol;
    g.fillRect(Math.round(actor.x - bw / 2), Math.round(actor.y + 3), Math.round(bw), 6.5);
    if (crewUpgLvl >= 3 && !badgeOverride) {
      g.strokeStyle = crewUpgLvl >= 4 ? '#facc15' : '#38bdf8';
      g.lineWidth = 0.7;
      g.strokeRect(Math.round(actor.x - bw / 2), Math.round(actor.y + 3), Math.round(bw), 6.5);
    }
    g.fillStyle = nameCol;
    g.font = 'bold 4.4px monospace';
    g.textAlign = 'center';
    g.fillText(label, actor.x, actor.y + 7.8);

    if (isPlayerControlled && CS.Player.holdProgress > 0) {
      var pbw = 26, pbx = Math.round(actor.x - pbw / 2), pby = Math.round(headTop - 9);
      g.fillStyle = '#0f172a'; g.fillRect(pbx, pby, pbw, 5);
      g.fillStyle = '#facc15'; g.fillRect(pbx + 1, pby + 1, Math.round((pbw - 2) * CS.Player.holdProgress), 3);
    } else if (!isPlayerControlled && actor.workDuration > 0 && actor.workTimer > 0) {
      var prog = Math.max(0, Math.min(1, 1 - (actor.workTimer / actor.workDuration)));
      g.fillStyle = '#0f172a'; g.fillRect(Math.round(actor.x - 10), Math.round(headTop - 6), 20, 3);
      g.fillStyle = '#38bdf8'; g.fillRect(Math.round(actor.x - 9), Math.round(headTop - 5), Math.round(18 * prog), 1);
    }

    if (actor.speech && actor.speechTimer > 0) {
      var style = badgeOverride || (actor.id === 'krasnozhon' ? 'krasnozhon' : (actor.id === 'kuzmenko_boss' ? 'bigboss' : (actor.id === 'chabannyi' ? 'boss' : 'normal')));
      speechesToDraw.push({
        x: actor.x,
        y: carryEq ? headTop - 15 : headTop - 3,
        text: actor.speech,
        style: style,
      });
    }
  }

  // Анимация взрыва при сбитии Шахеда ПВО рядом со складом!
  function drawShahedExplosion(g, shahed, timeSec) {
    if (!shahed || !shahed.active) return;
    var ex = shahed.x, ey = shahed.y;

    if (shahed.phase === 'INCOMING') {
      // Трассеры зенитки ПВО летят в небо!
      g.strokeStyle = '#fef08a';
      g.lineWidth = 1.5;
      for (var i = 0; i < 3; i++) {
        var ox = ex - 25 + i * 20;
        var oy = ey + 30;
        g.beginPath();
        g.moveTo(ox, oy);
        g.lineTo(ex + Math.sin(timeSec * 30 + i) * 6, ey);
        g.stroke();
      }
      // Силуэт сбиваемого БПЛА
      g.fillStyle = '#ef4444';
      g.fillRect(ex - 4, ey - 2, 8, 4);
    } else if (shahed.phase === 'EXPLODING') {
      var t = Math.max(0, Math.min(1.2, 1 - ((shahed.phaseTimer || 0) / 1.8)));
      var r = Math.max(3, 8 + t * 48);
      // Ударная волна
      g.strokeStyle = 'rgba(255, 235, 160, ' + Math.max(0, 1 - t) + ')';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(ex, ey, r * 1.35, 0, Math.PI * 2);
      g.stroke();

      // Огненный шар
      var grad = g.createRadialGradient(ex, ey, 2, ex, ey, r);
      grad.addColorStop(0, 'rgba(255, 255, 240, ' + Math.max(0, 1 - t * 0.7) + ')');
      grad.addColorStop(0.4, 'rgba(251, 146, 60, ' + Math.max(0, 1 - t * 0.85) + ')');
      grad.addColorStop(0.8, 'rgba(220, 38, 38, ' + Math.max(0, 0.8 - t) + ')');
      grad.addColorStop(1, 'rgba(30, 30, 35, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(ex, ey, r, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Анимация мощного удара баллистики + падающее и разбивающееся оборудование со стеллажа!
  function drawBallisticEvent(g, b, timeSec) {
    if (!b || !b.active) return;
    var ex = b.x, ey = b.y;

    if (b.phase === 'WARNING') {
      var pulse = 0.45 + 0.45 * Math.sin(timeSec * 18);
      // Приближающийся сверхзвуковой след с неба
      var prog = Math.max(0, Math.min(1, 1 - (b.phaseTimer || 0) / 4.2));
      var mx = ex + (1 - prog) * 140;
      var my = ey - (1 - prog) * 190;
      g.save();
      g.strokeStyle = 'rgba(248, 113, 113, ' + (0.35 + pulse * 0.45) + ')';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(mx + 34, my - 46);
      g.lineTo(mx, my);
      g.stroke();
      g.fillStyle = '#fef08a';
      g.beginPath();
      g.arc(mx, my, 3.2, 0, Math.PI * 2);
      g.fill();
      // Пульсирующая метка угрозы
      g.strokeStyle = 'rgba(239, 68, 68, ' + pulse + ')';
      g.lineWidth = 1.8;
      g.beginPath();
      g.arc(ex, ey, 16 + Math.sin(timeSec * 12) * 5, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    } else if (b.phase === 'IMPACT' || b.phase === 'AFTERSHOCK') {
      var t = (b.phase === 'IMPACT')
        ? Math.max(0, Math.min(1.2, 1 - ((b.phaseTimer || 0) / 2.6)))
        : 1.2;
      if (b.phase === 'IMPACT') {
        var r1 = Math.max(6, 14 + t * 145);
        var r2 = Math.max(4, 8 + t * 95);
        // Двойная мощнейшая ударная волна на весь склад
        g.strokeStyle = 'rgba(255, 245, 210, ' + Math.max(0, 0.95 - t * 0.8) + ')';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(ex, ey, r1, 0, Math.PI * 2);
        g.stroke();

        g.strokeStyle = 'rgba(251, 146, 60, ' + Math.max(0, 0.85 - t * 0.75) + ')';
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(ex, ey, r2, 0, Math.PI * 2);
        g.stroke();

        var grad = g.createRadialGradient(ex, ey, 4, ex, ey, r2 * 0.95);
        grad.addColorStop(0, 'rgba(255, 255, 255, ' + Math.max(0, 0.95 - t * 0.75) + ')');
        grad.addColorStop(0.35, 'rgba(253, 186, 116, ' + Math.max(0, 0.85 - t * 0.75) + ')');
        grad.addColorStop(0.7, 'rgba(220, 38, 38, ' + Math.max(0, 0.7 - t * 0.7) + ')');
        grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(ex, ey, r2 * 0.95, 0, Math.PI * 2);
        g.fill();
      }

      // Падающая и разбивающаяся со стеллажа единица техники
      if (b.fallingItem) {
        var fi = b.fallingItem;
        g.save();
        g.translate(fi.x, fi.y);
        if (!fi.smashed) {
          g.rotate(fi.progress * 2.4);
          g.fillStyle = '#0f172a';
          g.fillRect(-7, -5, 14, 10);
          g.strokeStyle = '#facc15';
          g.lineWidth = 1.2;
          g.strokeRect(-7, -5, 14, 10);
          g.fillStyle = '#ef4444';
          g.fillRect(-4, -2, 8, 4);
        } else {
          // Осколки и треснувший корпус на полу
          g.fillStyle = '#1e293b';
          g.fillRect(-8, -3, 7, 5);
          g.fillRect(1, -1, 6, 4);
          g.fillStyle = '#f87171';
          g.fillRect(-5, 2, 3, 2);
          g.fillRect(4, -4, 3, 2);
          g.fillStyle = '#bae6fd';
          g.fillRect(-1, -3, 2, 2);
          g.fillRect(2, 3, 2, 2);
          g.font = 'bold 5.5px monospace';
          g.textAlign = 'center';
          g.fillStyle = '#0f172a';
          g.fillText('💥 ' + fi.shortName + ' РАЗБИТО!', 0.6, -7.4);
          g.fillStyle = '#fca5a5';
          g.fillText('💥 ' + fi.shortName + ' РАЗБИТО!', 0, -8);
        }
        g.restore();
      }
    }
  }

  var lightWarmSpr = null;
  var lightBlackoutSpr = null;

  function buildLightSprites() {
    if (lightWarmSpr && lightBlackoutSpr) return;
    function makeGlow(innerColor, outerColor) {
      var c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      var g = c.getContext('2d');
      var gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, innerColor);
      gr.addColorStop(1, outerColor);
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
      return c;
    }
    lightWarmSpr = makeGlow('rgba(255, 232, 175, 0.24)', 'rgba(255, 220, 150, 0)');
    lightBlackoutSpr = makeGlow('rgba(255, 145, 60, 0.22)', 'rgba(255, 145, 60, 0)');
  }

  CS.Renderer = {
    init: function (canvasEl) {
      canvas = canvasEl;
      ctx = canvas.getContext('2d', { alpha: false });
      buildLightSprites();
      this.resize();
      var boundResize = this.resize.bind(this);
      window.addEventListener('resize', boundResize);
      window.addEventListener('orientationchange', function () {
        boundResize();
        setTimeout(boundResize, 120);
      });
      canvas.addEventListener('contextlost', function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault();
        ctx = null;
      });
      canvas.addEventListener('contextrestored', function () {
        ctx = canvas.getContext('2d', { alpha: false });
        buildLightSprites();
        CS.Renderer.resize();
      });
    },

    resize: function () {
      if (!canvas) return;
      var isMobile = ('ontouchstart' in window) || window.innerWidth <= 1024;
      // Для пиксель-арта на Android WebView dpr=1 снижает нагрузку на GPU/VRAM в 4-9 раз и убирает сбой 4 GPU-тайлов!
      var dpr = isMobile ? 1 : Math.max(1, Math.min(2, window.devicePixelRatio || 1));
      cam.dpr = dpr;
      cam.cssW = Math.max(320, window.innerWidth || 800);
      cam.cssH = Math.max(200, window.innerHeight || 480);
      canvas.width = Math.round(cam.cssW * dpr);
      canvas.height = Math.round(cam.cssH * dpr);
      canvas.style.width = cam.cssW + 'px';
      canvas.style.height = cam.cssH + 'px';
      if (ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.mozImageSmoothingEnabled = false;
        ctx.webkitImageSmoothingEnabled = false;
        ctx.msImageSmoothingEnabled = false;
      }
    },

    // Преобразование координат клика/тапа на экране в координаты мира!
    screenToWorld: function (clientX, clientY) {
      if (!canvas) return { x: 0, y: 0 };
      var rect = canvas.getBoundingClientRect();
      var sx = clientX - rect.left;
      var sy = clientY - rect.top;
      return {
        x: sx / cam.scale + cam.x,
        y: sy / cam.scale + cam.y,
      };
    },

    getScale: function () {
      return cam.scale || 2.5;
    },

    // Управление масштабом (зумом) ТОЛЬКО карты — меню и окна UI не масштабируются!
    setZoom: function (val) {
      if (!CS.State.data) return 1;
      CS.State.data.mapZoom = Math.max(0.55, Math.min(2.4, +val.toFixed(2)));
      return CS.State.data.mapZoom;
    },

    adjustZoom: function (delta) {
      if (!CS.State.data) return 1;
      return this.setZoom((CS.State.data.mapZoom || 1.0) + delta);
    },

    resetCamera: function () {
      cam.x = 0;
      cam.y = 0;
      if (ctx) {
        try {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          ctx.setLineDash([]);
        } catch (e) {}
      }
    },

    render: function (timeSec) {
      if (!ctx || !CS.State.data) return;
      if (!canvas || canvas.width < 2 || canvas.height < 2) {
        this.resize();
        if (!canvas || canvas.width < 2 || canvas.height < 2) return;
      }
      // Железный сброс матрицы и состояния контекста на каждом кадре — исключает «чёрно-серый экран» навсегда!
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.setLineDash([]);

      var s = CS.State.data;
      var p = CS.Player;
      var dpr = cam.dpr || 1;
      var cssW = cam.cssW || window.innerWidth || 800;
      var cssH = cam.cssH || window.innerHeight || 480;

      var isPortrait = cssH > cssW;
      var baseCssScale = CS.PIXEL_SCALE;
      if (isPortrait && cssW <= 540) baseCssScale = 1.75;
      else if (isPortrait && cssW <= 820) baseCssScale = 2.0;
      else if (cssW < 680 || cssH < 430) baseCssScale = 2.0;
      else if (cssW < 1024) baseCssScale = 2.5;

      // Целочисленный физический масштаб на HiDPI буфере; в узком портрете — плавный шаг 0.25 для удобного обзора!
      var zoomVal = (typeof s.mapZoom === 'number' && Number.isFinite(s.mapZoom)) ? s.mapZoom : 1.0;
      var rawPhys = baseCssScale * dpr * zoomVal;
      var physScale = (isPortrait && dpr === 1)
        ? Math.max(0.75, Math.round(rawPhys * 4) / 4)
        : Math.max(1, Math.round(rawPhys));
      var scale = physScale / dpr;
      cam.scale = scale;

      var viewW = canvas.width / physScale;
      var viewH = canvas.height / physScale;

      var mapPxW = CS.Map.W * T;
      var mapPxH = CS.Map.H * T;
      var mode1acOn = !!(CS.Mode1AC && CS.Mode1AC.isActive && CS.Mode1AC.isActive());
      var st1ac = mode1acOn ? CS.Mode1AC.getState() : null;
      var nightLesha = (s.isNightShift && CS.State.getCrewById) ? CS.State.getCrewById('lesha') : null;
      var focusX = (CS.LayoutEdit && CS.LayoutEdit.active)
        ? CS.LayoutEdit.camX
        : (nightLesha ? nightLesha.x : (mode1acOn && st1ac && st1ac.actor ? st1ac.actor.x : p.x));
      var focusY = (CS.LayoutEdit && CS.LayoutEdit.active)
        ? CS.LayoutEdit.camY
        : (nightLesha ? nightLesha.y : (mode1acOn && st1ac && st1ac.actor ? st1ac.actor.y : p.y));
      if (!Number.isFinite(focusX)) focusX = mapPxW / 2;
      if (!Number.isFinite(focusY)) focusY = mapPxH / 2;
      var targetCamX = focusX - viewW / 2;
      var targetCamY = focusY - viewH * (isPortrait ? 0.45 : 0.5);

      if (mapPxW > viewW) targetCamX = Math.max(0, Math.min(mapPxW - viewW, targetCamX));
      else targetCamX = -(viewW - mapPxW) / 2;
      if (mapPxH > viewH) targetCamY = Math.max(0, Math.min(mapPxH - viewH, targetCamY));
      else targetCamY = -(viewH - mapPxH) / 2;

      if (!Number.isFinite(cam.x)) cam.x = targetCamX;
      if (!Number.isFinite(cam.y)) cam.y = targetCamY;
      cam.x += (targetCamX - cam.x) * 0.14;
      cam.y += (targetCamY - cam.y) * 0.14;
      if (!Number.isFinite(cam.x)) cam.x = 0;
      if (!Number.isFinite(cam.y)) cam.y = 0;

      // Тряска камеры при взрыве ПВО / Шахеда или мощнейшем ударе баллистики!
      var shShake = (s.shahed && s.shahed.shakePower > 0) ? s.shahed.shakePower : 0;
      var balShake = (s.ballistic && s.ballistic.shakePower > 0) ? s.ballistic.shakePower : 0;
      var shakePower = Math.max(shShake, balShake);
      var shakeOx = shakePower > 0 ? (Math.random() - 0.5) * shakePower * 2.2 : 0;
      var shakeOy = shakePower > 0 ? (Math.random() - 0.5) * shakePower * 2.2 : 0;
      var isShaking = shakePower > 0.3;

      ctx.fillStyle = '#141720';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      try {
      ctx.imageSmoothingEnabled = false;
      ctx.mozImageSmoothingEnabled = false;
      ctx.webkitImageSmoothingEnabled = false;
      ctx.msImageSmoothingEnabled = false;
      ctx.scale(physScale, physScale);
      ctx.translate(-Math.round(cam.x + shakeOx), -Math.round(cam.y + shakeOy));

      // 1. Полы и стены
      var floorNames = {};
      floorNames[CS.FLOOR.CARPET] = 'floor_carpet';
      floorNames[CS.FLOOR.WOOD] = 'floor_wood';
      floorNames[CS.FLOOR.PAVING] = 'floor_paving';
      floorNames[CS.FLOOR.ASPHALT] = 'floor_asphalt';
      floorNames[CS.FLOOR.HAZARD] = 'floor_hazard';
      floorNames[CS.FLOOR.WALL_TOP] = 'wall_top';
      floorNames[CS.FLOOR.WALL_MID] = 'wall_mid';
      floorNames[CS.FLOOR.DOLLY_PAD] = 'floor_dolly_pad';
      floorNames[CS.FLOOR.SALES_RUG] = 'floor_sales_rug';
      floorNames[CS.FLOOR.OPTICS_LAB] = 'floor_optics_lab';
      floorNames[CS.FLOOR.PAVILION] = 'floor_pavilion';
      floorNames[CS.FLOOR.CYC_WHITE] = 'floor_cyc_white';
      floorNames[CS.FLOOR.TEST_CARPET] = 'floor_test_carpet';
      floorNames[CS.FLOOR.PRO_SERVICE] = 'floor_pro_service';
      floorNames[CS.FLOOR.DOOR_MAT] = 'floor_door_mat';
      floorNames[CS.FLOOR.CLIENT_HALL] = 'floor_client_hall';
      floorNames[CS.FLOOR.TOILET_TILE] = 'floor_toilet_tile';

      // Viewport culling: рисуем ТОЛЬКО видимые тайлы карты (снижает нагрузку на GPU Android в 8–10 раз!)
      var txStart = Math.max(0, Math.floor((cam.x - 32) / T));
      var txEnd = Math.min(CS.Map.W - 1, Math.ceil((cam.x + viewW + 32) / T));
      var tyStart = Math.max(0, Math.floor((cam.y - 32) / T));
      var tyEnd = Math.min(CS.Map.H - 1, Math.ceil((cam.y + viewH + 32) / T));
      for (var ty = tyStart; ty <= tyEnd; ty++) {
        for (var tx = txStart; tx <= txEnd; tx++) {
          var fl = CS.Map.tiles[ty][tx];
          var sprName = floorNames[fl] || ('floor_concrete_' + ((tx * 7 + ty * 13) % 4));
          var tileSpr = CS.Sprites.get(sprName);
          if (tileSpr) ctx.drawImage(tileSpr, tx * T, ty * T);
        }
      }

      // ЧЁТКАЯ 2.5D ОБВОДКА СТЕН И ПАДАЮЩИЕ ТЕНИ НА ПОЛ (СРАЗУ ПОНЯТНО ГДЕ СТЕНА, А ГДЕ ПРОХОД!)
      var isWall = (CS.Map && typeof CS.Map.isWallTile === 'function')
        ? CS.Map.isWallTile
        : function (x, y) {
            if (x < 0 || y < 0 || x >= CS.Map.W || y >= CS.Map.H) return true;
            var f = CS.Map.tiles[y] && CS.Map.tiles[y][x];
            return f === CS.FLOOR.WALL_TOP || f === CS.FLOOR.WALL_MID;
          };
      for (var wy = tyStart; wy <= tyEnd; wy++) {
        for (var wx = txStart; wx <= txEnd; wx++) {
          if (!isWall(wx, wy)) {
            // Тень на полу под стеной сверху
            if (wy > 0 && isWall(wx, wy - 1)) {
              ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
              ctx.fillRect(wx * T, wy * T, T, 5);
            }
            // Тень на полу справа от вертикальной стены
            if (wx > 0 && isWall(wx - 1, wy)) {
              ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
              ctx.fillRect(wx * T, wy * T, 3, T);
            }
            // Подсветка дверных косяков на DOOR_MAT
            if (CS.Map.tiles[wy][wx] === CS.FLOOR.DOOR_MAT) {
              ctx.fillStyle = '#facc15';
              if (wx > 0 && isWall(wx - 1, wy)) ctx.fillRect(wx * T, wy * T, 2, T);
              if (wx < CS.Map.W - 1 && isWall(wx + 1, wy)) ctx.fillRect((wx + 1) * T - 2, wy * T, 2, T);
              if (wy > 0 && isWall(wx, wy - 1)) ctx.fillRect(wx * T, wy * T, T, 2);
              if (wy < CS.Map.H - 1 && isWall(wx, wy + 1)) ctx.fillRect(wx * T, (wy + 1) * T - 2, T, 2);
            }
          } else {
            // Светлый контрастный кант по краю стены, граничащей с проходимым полом
            ctx.fillStyle = '#94a3b8';
            if (wx > 0 && !isWall(wx - 1, wy)) ctx.fillRect(wx * T, wy * T, 1.5, T);
            if (wx < CS.Map.W - 1 && !isWall(wx + 1, wy)) ctx.fillRect((wx + 1) * T - 1.5, wy * T, 1.5, T);
            if (wy > 0 && !isWall(wx, wy - 1)) ctx.fillRect(wx * T, wy * T, T, 1.5);
          }
        }
      }

      var posterSpr = CS.Sprites.get('poster_cinema');
      if (posterSpr) {
        ctx.drawImage(posterSpr, 4 * T, 1 * T + 1);
        ctx.drawImage(posterSpr, 15 * T, 1 * T + 1);
        ctx.drawImage(posterSpr, 44 * T, 1 * T + 1);
      }
      // Чёткая разметка эргономичных U-Flow магистралей склада (72×44 Hub-and-Spoke)
      ctx.save();
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 4]);
      // Вертикальная экспресс-магистраль между Складами №1/№2/№3 и Центральным Хабом (x=23.5)
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.34)';
      ctx.beginPath(); ctx.moveTo(23.5 * T, 2 * T); ctx.lineTo(23.5 * T, 17.5 * T); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(24.5 * T, 2 * T); ctx.lineTo(24.5 * T, 17.5 * T); ctx.stroke();
      // Главная горизонтальная логистическая аллея выдачи/возвратов (y=16.5)
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.32)';
      ctx.beginPath(); ctx.moveTo(2 * T, 16.5 * T); ctx.lineTo(70 * T, 16.5 * T); ctx.stroke();
      // Граница Центрального Препа и Терминала Приёмки (x=48.5)
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
      ctx.beginPath(); ctx.moveTo(48.5 * T, 9 * T); ctx.lineTo(48.5 * T, 17.5 * T); ctx.stroke();
      // Прямой завоз из Рампы в Большой Павильон (y=28)
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.38)';
      ctx.beginPath(); ctx.moveTo(25.5 * T, 28.5 * T); ctx.lineTo(31 * T, 28.5 * T); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // ==================== РАЗМЕТКА ПАРКОВКИ STARWAGEN И РАМПЫ ЗА СКЛАДОМ (x=28..70, y=23..33) ====================
      ctx.save();
      var rampBays = (CS.Orders && CS.Orders.RAMP_DOCK_BAYS) || [];
      var stalls = (CS.Orders && CS.Orders.STARWAGEN_STALLS) || [];
      var hasExtraBays = !!(s.fleetUpgrades && s.fleetUpgrades.extraBays);

      // Полосы движения на асфальте (y=27.4)
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.36)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(28.5 * T, 27.6 * T);
      ctx.lineTo(70.2 * T, 27.6 * T);
      ctx.stroke();
      ctx.setLineDash([]);

      // Стрелки направления движения на полосе
      ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
      ctx.font = 'bold 5.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('◄  К РАМПЕ ПОГРУЗКИ   •   ВЫЕЗД MOVIE SOLUTIONS RENTAL  ►', 49.5 * T, 27.2 * T);

      // 6 зон погрузки вдоль рампы (B1–B6)
      for (var bi = 0; bi < rampBays.length; bi++) {
        var rb = rampBays[bi];
        var bx = rb.tx * T;
        var by = rb.ty * T + 4;
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx - 12, by, 92, 34);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.52)';
        ctx.font = 'bold 5px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('РАМПА B' + (bi + 1), bx - 8, by + 7);
      }

      // 6–8 парковочных мест автопарка Starwagen (P1–P8) внизу двора (y=29.8)
      for (var si = 0; si < stalls.length; si++) {
        var st = stalls[si];
        var locked = !!st.extra && !hasExtraBays;
        var sx = st.tx * T;
        var sy = st.ty * T + 3;
        ctx.strokeStyle = locked ? 'rgba(148, 163, 184, 0.22)' : 'rgba(248, 250, 252, 0.42)';
        ctx.lineWidth = 1.1;
        if (locked) ctx.setLineDash([3, 3]);
        ctx.strokeRect(sx - 2, sy, 78, 35);
        ctx.setLineDash([]);

        // Жёлтый колёсный отбойник внизу парковочного места
        if (!locked) {
          ctx.fillStyle = '#ca8a04';
          ctx.fillRect(sx + 10, sy + 31, 54, 3);
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(sx + 20, sy + 31, 6, 3);
          ctx.fillRect(sx + 48, sy + 31, 6, 3);
        }

        ctx.fillStyle = locked ? 'rgba(148, 163, 184, 0.32)' : 'rgba(248, 250, 252, 0.46)';
        ctx.font = 'bold 5.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(locked ? (st.code + ' 🔒') : st.code, sx + 37, sy + 20);
      }
      ctx.restore();

      var starSpr = CS.Sprites.get('siemens_star');
      if (starSpr) {
        // Оптическая лаборатория (северная стена y=8) + 3 Тест-комнаты (стена y=18)
        ctx.drawImage(starSpr, 2 * T, 8 * T);
        ctx.drawImage(starSpr, 9.5 * T, 8 * T);
        ctx.drawImage(starSpr, 2 * T, 18 * T);
        ctx.drawImage(starSpr, 10 * T, 18 * T);
        ctx.drawImage(starSpr, 18 * T, 18 * T);
      }
      // Настенные таблицы ColorChecker (24 цвета) и стенд инструментов PRO Service!
      var chartSpr = CS.Sprites.get('decor_colorchart');
      if (chartSpr) {
        ctx.drawImage(chartSpr, 11.2 * T, 8 * T + 1);
        ctx.drawImage(chartSpr, 5 * T, 18 * T + 1);
        ctx.drawImage(chartSpr, 13 * T, 18 * T + 1);
        ctx.drawImage(chartSpr, 20.5 * T, 18 * T + 1);
      }
      var toolSpr = CS.Sprites.get('decor_toolboard');
      if (toolSpr) {
        ctx.drawImage(toolSpr, 50 * T, 1 * T + 1);
        ctx.drawImage(toolSpr, 54 * T, 1 * T + 1);
        ctx.drawImage(toolSpr, 58 * T, 1 * T + 1);
        ctx.drawImage(toolSpr, 61 * T, 1 * T + 1);
      }

      // Следы лапок пса Патрона на полу
      if (CS.FX && CS.FX.renderFloorDecals) CS.FX.renderFloorDecals(ctx);

      // Живой анимированный луч прожектора и софиты в Большом Павильоне!
      var spotShift = Math.sin(timeSec * 0.9) * 16;
      ctx.fillStyle = 'rgba(244, 114, 182, 0.14)';
      ctx.beginPath(); ctx.ellipse(9 * T + spotShift, 29 * T, 48, 22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.beginPath(); ctx.ellipse(17 * T - spotShift, 29 * T, 46, 22, 0, 0, Math.PI * 2); ctx.fill();

      // Маркер цели при тап/клик-навигации!
      if (p.tapTarget) {
        var tr = 4 + Math.sin(timeSec * 10) * 1.8;
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(p.tapTarget.x, p.tapTarget.y, tr, tr * 0.55, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Зона выдачи — пунктир на рампе Starwagen (x=29..52, y=19..20)
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.62)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(29 * T + 1, 19 * T + 1, 24 * T - 2, 2 * T - 2);
      ctx.setLineDash([]);

      CS.Map.zoneLabels.forEach(function (lbl) {
        var lx = lbl.tx * T, ly = lbl.ty * T;
        if (lx < cam.x - 140 || lx > cam.x + viewW + 140 || ly < cam.y - 30 || ly > cam.y + viewH + 30) return;
        ctx.font = 'bold 4.8px monospace';
        ctx.textAlign = 'center';
        var tw = Math.ceil(ctx.measureText(lbl.text).width) + 8;
        var px = Math.round(lx - tw / 2);
        var py = Math.round(ly - 6.2);
        ctx.fillStyle = lbl.bg || 'rgba(15, 20, 30, 0.86)';
        ctx.fillRect(px, py, tw, 7.6);
        if (lbl.accent) {
          ctx.fillStyle = lbl.accent;
          ctx.fillRect(px, py, 2, 7.6);
        }
        ctx.fillStyle = lbl.color;
        ctx.fillText(lbl.text, lx + 1, ly - 0.8);
      });

      if (p.nearestStation) {
        var ns = p.nearestStation;
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
        ctx.lineWidth = 1;
        ctx.strokeRect(ns.tx * T - 1, ns.ty * T - 1, ns.tw * T + 2, ns.th * T + 2);
      }

      // Все 3 большие паллеты приёмки и разгрузки возвратов!
      CS.Map.stations.forEach(function (st) {
        if (st.type === 'RETURN_ZONE') {
          drawReturnPallet(ctx, st, CS.State.getItemsOnStation(st.id), timeSec);
        }
      });

      // 2. Y-сортировка
      var drawables = [];
      var speechesToDraw = [];
      var isBlackout = CS.State.isPowerOut();

      CS.Map.stations.forEach(function (st) {
        if (st.type === 'RETURN_ZONE' || st.type === 'DISPATCH_ZONE') return;
        if (!CS.Map.isStationVisible(st, s.upgrades)) return;
        // Viewport culling: не рисуем станции и десятки их спрайтов, если они далеко за пределами экрана!
        var stX1 = st.tx * T, stY1 = st.ty * T - 24;
        var stX2 = (st.tx + st.tw) * T, stY2 = (st.ty + st.th) * T + 24;
        if (stX2 < cam.x - 48 || stX1 > cam.x + viewW + 48 || stY2 < cam.y - 48 || stY1 > cam.y + viewH + 48) return;
        var items = CS.State.getItemsOnStation(st.id);
        drawables.push({
          y: (st.ty + st.th) * T,
          draw: function () {
            if (st.type === 'RACK' || st.type === 'SALES_RACK' || st.type === 'RETURN_RACK') drawRack(ctx, st, items, timeSec);
            else if (st.type === 'CHARGER') drawCharger(ctx, st, items, timeSec, isBlackout);
            else if (st.type === 'CREW_GADGET') drawCrewGadget(ctx, st, timeSec);
            else drawTableStation(ctx, st, items, timeSec);
          },
        });
      });

      s.carts.forEach(function (cart) {
        drawables.push({
          y: cart.y + 4,
          draw: function () { drawCart(ctx, cart, p.attachedCartId === cart.id); },
        });
      });

      // Автономный супер-робот «MS-X1» (работает 24/7 — и днём, и ночью с Лёшей!)
      if (s.patriotRobot && s.patriotRobot.active) {
        var bot = s.patriotRobot;
        drawables.push({
          y: bot.y,
          draw: function () {
            var botCarry = bot.carryingId ? CS.State.getEquipmentById(bot.carryingId) : null;
            var bTop = CS.Sprites.drawRobot(ctx, bot.x, bot.y, {
              carrying: !!botCarry,
              working: bot.aiState === 'TURBO_WORKING',
              timeSec: timeSec,
            });
            if (botCarry) {
              var bSpr = CS.Sprites.getEquipmentSprite(botCarry.catalogId);
              var rw = (bSpr && bSpr.worldW ? bSpr.worldW : 16) * 1.08;
              var rh = (bSpr && bSpr.worldH ? bSpr.worldH : 14) * 1.08;
              drawEquipSprite(ctx, botCarry.catalogId, Math.round(bot.x - rw / 2), Math.round(bTop - rh - 1), botCarry, timeSec, 1.08);
            }
            ctx.fillStyle = 'rgba(14, 116, 144, 0.92)';
            ctx.fillRect(Math.round(bot.x - 19), Math.round(bot.y + 3), 38, 6.5);
            ctx.fillStyle = '#fde047';
            ctx.font = 'bold 4.2px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('🤖 MS-X1', bot.x, bot.y + 7.8);
            if (bot.speech && bot.speechTimer > 0) {
              speechesToDraw.push({ x: bot.x, y: bTop - 4, text: bot.speech, style: 'supply' });
            }
          },
        });
      }

      // Персонаж и площадка съёмки клипа в доп. режиме «🎬 1AC в Павильоне»!
      if (mode1acOn && st1ac && st1ac.actor) {
        var ac = st1ac.actor;
        // Визуальный маркер активной точки съёмки (Камера / DIT / Оптика / Хлопушка)
        if (st1ac.currentTask) {
          var t1 = st1ac.currentTask;
          drawables.push({
            y: t1.targetY - 2,
            draw: function () {
              var pr = 11 + Math.sin(timeSec * 8) * 2.5;
              ctx.save();
              ctx.strokeStyle = '#facc15';
              ctx.lineWidth = 1.6;
              ctx.setLineDash([4, 2]);
              ctx.beginPath();
              ctx.ellipse(t1.targetX, t1.targetY + 2, pr, pr * 0.55, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
              var ay = t1.targetY - 20 + Math.sin(timeSec * 7) * 2;
              ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
              ctx.fillRect(Math.round(t1.targetX - 30), Math.round(ay - 7), 60, 7);
              ctx.fillStyle = '#fde047';
              ctx.font = 'bold 4.4px monospace';
              ctx.textAlign = 'center';
              ctx.fillText(t1.targetLabel, t1.targetX, ay - 2);
              ctx.restore();
            },
          });
        }
        // Съёмочная камера ALEXA 35 на Долли в центре Павильона + тележка оптики
        drawables.push({
          y: 29 * T + 8,
          draw: function () {
            drawEquipSprite(ctx, 'dolly_panther', 13.4 * T, 28.6 * T, null, timeSec, 1.05);
            drawEquipSprite(ctx, 'arri_alexa_35', 13.7 * T, 27.9 * T, null, timeSec, 0.95);
            drawEquipSprite(ctx, 'cooke_s4i', 20.6 * T, 30.8 * T, null, timeSec, 0.95);
            drawEquipSprite(ctx, 'smallhd_cine18', 23.6 * T, 26.6 * T, null, timeSec, 1.0);
          },
        });
        // Сам ассистент оператора 1AC (ВЫ!)
        drawables.push({
          y: ac.y,
          draw: function () {
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.ellipse(ac.x, ac.y + 1, 7.5 + Math.sin(timeSec * 7) * 0.6, 3.2, 0, 0, Math.PI * 2);
            ctx.stroke();
            var hTop = CS.Sprites.drawCharacter(ctx, ac.x, ac.y, {
              facing: ac.facing || 'down',
              walkFrame: ac.walkFrame || 0,
              shirt: '#0ea5e9',
              vest: '#0f172a',
              pants: '#18181b',
              hair: '#2b1d14',
              skin: '#f4c5a0',
              hat: '#facc15',
              accessory: 'gaffer_scanner',
              timeSec: timeSec,
            });
            ctx.fillStyle = 'rgba(124, 45, 18, 0.92)';
            ctx.fillRect(Math.round(ac.x - 16), Math.round(ac.y + 3), 32, 6.5);
            ctx.fillStyle = '#fef08a';
            ctx.font = 'bold 4.4px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('🎬 ВЫ (1AC)', ac.x, ac.y + 7.8);
            if (ac.speech) {
              speechesToDraw.push({ x: ac.x, y: hTop, text: ac.speech, style: 'supply' });
            }
          },
        });
      }

      // 10 героев команды (после 18:00 ушедшие домой скрываются — на базе остаётся один Лёша!)
      s.crew.forEach(function (actor) {
        if (actor.homeLeft) return;
        drawables.push({
          y: actor.y,
          draw: function () { drawActor(ctx, actor, actor.id === s.activeCrewId, timeSec, speechesToDraw, isShaking); },
        });
      });

      // Дневной персонал + все нанятые сотрудники склада (до 100 чел.) и PRO Service (до 50 чел.)
      if (!s.isNightShift) {
        if (Array.isArray(s.hiredStaff)) {
          s.hiredStaff.forEach(function (hs) {
            drawables.push({
              y: hs.y,
              draw: function () { drawActor(ctx, hs, false, timeSec, speechesToDraw, isShaking, hs.role === 'OPTICIAN' ? 'kozlov' : null); },
            });
          });
        }
        if (s.rampMechanic) {
          drawables.push({
            y: s.rampMechanic.y,
            draw: function () { drawActor(ctx, s.rampMechanic, false, timeSec, speechesToDraw, isShaking); },
          });
        }
        if (s.cateringVendor) {
          drawables.push({
            y: s.cateringVendor.y,
            draw: function () { drawActor(ctx, s.cateringVendor, false, timeSec, speechesToDraw, isShaking, 'buyer'); },
          });
        }
        if (s.electrician) {
          drawables.push({
            y: s.electrician.y,
            draw: function () { drawActor(ctx, s.electrician, false, timeSec, speechesToDraw, isShaking, 'pro'); },
          });
        }
        var hasProVis = !CS.State.hasDepartment || CS.State.hasDepartment('dept_pro_service');
        var hasOptVis = !CS.State.hasDepartment || CS.State.hasDepartment('dept_optics');
        var hasSalesVis = !CS.State.hasDepartment || CS.State.hasDepartment('dept_sales');
        var hasPavVis = !CS.State.hasDepartment || CS.State.hasDepartment('dept_pavilion');
        if (hasProVis && s.chabannyi && s.chabannyi.present) {
          drawables.push({
            y: s.chabannyi.y,
            draw: function () { drawActor(ctx, s.chabannyi, false, timeSec, speechesToDraw, isShaking); },
          });
        }
        if (s.kuzmenkoBoss && s.kuzmenkoBoss.present) {
          drawables.push({
            y: s.kuzmenkoBoss.y,
            draw: function () {
              var kb = s.kuzmenkoBoss;
              ctx.strokeStyle = '#facc15';
              ctx.lineWidth = 1.3;
              ctx.beginPath();
              ctx.ellipse(kb.x, kb.y + 1, 8.5 + Math.sin(timeSec * 7) * 0.9, 3.8, 0, 0, Math.PI * 2);
              ctx.stroke();
              drawActor(ctx, kb, false, timeSec, speechesToDraw, isShaking, 'bigboss');
              if (!kb.raiseAskedToday) {
                ctx.fillStyle = 'rgba(30, 27, 75, 0.92)';
                ctx.fillRect(Math.round(kb.x - 16), Math.round(kb.y - 26), 32, 6);
                ctx.fillStyle = '#facc15';
                ctx.font = 'bold 4px monospace';
                ctx.textAlign = 'center';
                ctx.fillText('👑 КЛИК / [E]', kb.x, kb.y - 21.5);
              }
            },
          });
        }
        if (hasProVis && s.proServiceCrew) {
          s.proServiceCrew.forEach(function (pm) {
            drawables.push({
              y: pm.y,
              draw: function () { drawActor(ctx, pm, false, timeSec, speechesToDraw, isShaking, 'pro'); },
            });
          });
        }
        if (hasOptVis && s.kozlov && s.kozlov.present) {
          drawables.push({
            y: s.kozlov.y,
            draw: function () { drawActor(ctx, s.kozlov, false, timeSec, speechesToDraw, isShaking, 'kozlov'); },
          });
        }
        if (hasSalesVis && s.salesBuyer && s.salesBuyer.present) {
          drawables.push({
            y: s.salesBuyer.y,
            draw: function () { drawActor(ctx, s.salesBuyer, false, timeSec, speechesToDraw, isShaking, 'buyer'); },
          });
        }
        if (s.suppliers && s.suppliers.present) {
          drawables.push({
            y: s.suppliers.andrey.y,
            draw: function () { drawActor(ctx, s.suppliers.andrey, false, timeSec, speechesToDraw, isShaking, 'supply'); },
          });
          drawables.push({
            y: s.suppliers.mykola.y,
            draw: function () { drawActor(ctx, s.suppliers.mykola, false, timeSec, speechesToDraw, isShaking, 'supply'); },
          });
        }
        if (hasPavVis && s.celebrities) {
          s.celebrities.forEach(function (cel) {
            drawables.push({
              y: cel.y,
              draw: function () {
                if (CS.Player && CS.Player.nearestSpecialNpc && CS.Player.nearestSpecialNpc.npc.id === cel.id) {
                  ctx.strokeStyle = '#f472b6';
                  ctx.lineWidth = 1.2;
                  ctx.beginPath();
                  ctx.ellipse(cel.x, cel.y + 1, 8 + Math.sin(timeSec * 8) * 0.8, 3.6, 0, 0, Math.PI * 2);
                  ctx.stroke();
                }
                drawActor(ctx, cel, false, timeSec, speechesToDraw, isShaking, 'celeb');
                if (!cel.bonusGivenToday) {
                  ctx.fillStyle = 'rgba(80, 7, 36, 0.88)';
                  ctx.fillRect(Math.round(cel.x - 10), Math.round(cel.y - 25), 20, 6);
                  ctx.fillStyle = (cel.talkCount || 0) >= 2 ? '#facc15' : '#fbcfe8';
                  ctx.font = 'bold 4px monospace';
                  ctx.textAlign = 'center';
                  ctx.fillText(((cel.talkCount || 0) >= 2 ? '🎁 ' : '💬 ') + (cel.talkCount || 0) + '/3', cel.x, cel.y - 20.5);
                }
              },
            });
          });
        }
      }

      // Клиенты (на рампе, в 3 тест-комнатах и в Павильоне!)
      s.orders.forEach(function (ord) {
        if ((ord.status === 'ACTIVE' || ord.status === 'TESTING_WAIT') && ord.clientArrived) {
          drawables.push({
            y: ord.clientPos.y,
            draw: function () { drawClient(ctx, ord, timeSec, isShaking); },
          });
        }
      });

      // Постоянные 1AC в 3 Тест-комнатах (днём!) — можно общаться за крупный бонус!
      if (!s.isNightShift && s.testRoom1ACs && (!CS.State.hasDepartment || CS.State.hasDepartment('dept_test_rooms'))) {
        s.testRoom1ACs.forEach(function (ac) {
          drawables.push({
            y: ac.y,
            draw: function () {
              if (CS.Player && CS.Player.nearestSpecialNpc && CS.Player.nearestSpecialNpc.npc.id === ac.id) {
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.ellipse(ac.x, ac.y + 1, 8 + Math.sin(timeSec * 8) * 0.8, 3.6, 0, 0, Math.PI * 2);
                ctx.stroke();
              }
              drawActor(ctx, ac, false, timeSec, speechesToDraw, isShaking, 'oneac');
              if (!ac.bonusGivenToday) {
                ctx.fillStyle = 'rgba(12, 74, 110, 0.88)';
                ctx.fillRect(Math.round(ac.x - 10), Math.round(ac.y - 25), 20, 6);
                ctx.fillStyle = (ac.talkCount || 0) >= 2 ? '#facc15' : '#bae6fd';
                ctx.font = 'bold 4px monospace';
                ctx.textAlign = 'center';
                ctx.fillText(((ac.talkCount || 0) >= 2 ? '🎁 ' : '💬 ') + (ac.talkCount || 0) + '/3', ac.x, ac.y - 20.5);
              }
              if (Math.sin(timeSec * 6 + ac.x) > 0) {
                ctx.fillStyle = '#38bdf8';
                ctx.fillRect(Math.round(ac.x - 1), Math.round(ac.y + 10), 3, 2);
              }
            },
          });
        });
      }

      // 1AC, которые садятся в камерваген после сборки заказа!
      if (Array.isArray(s.departing1ACs)) {
        s.departing1ACs.forEach(function (dep) {
          drawables.push({
            y: dep.y,
            draw: function () {
              drawActor(ctx, dep, false, timeSec, speechesToDraw, isShaking, 'oneac');
            },
          });
        });
      }

      // 1AC, который вернулся на камервагене с заказом и предлагает выгрузку!
      if (s.returnArrival && s.returnArrival.actor && s.returnArrival.actor.visible) {
        var raAct = s.returnArrival.actor;
        drawables.push({
          y: raAct.y,
          draw: function () {
            drawActor(ctx, raAct, false, timeSec, speechesToDraw, isShaking, 'oneac');
            if (s.returnArrival.phase === 'OFFERING') {
              var pulse = Math.sin(timeSec * 7) * 1.4;
              var payTxt = '💰 ВЫГРУЗИТЬ +' + (s.returnArrival.offerMoney || 0).toLocaleString('ru-RU') + ' ₴? [ТАП/E]';
              ctx.font = 'bold 4.8px monospace';
              var tw = Math.max(76, Math.ceil(ctx.measureText(payTxt).width) + 10);
              var bx = Math.round(raAct.x - tw / 2);
              var by = Math.round(raAct.y - 36 + pulse);
              ctx.fillStyle = '#0f172a';
              ctx.fillRect(bx - 1, by - 1, tw + 2, 11);
              ctx.fillStyle = '#15803d';
              ctx.fillRect(bx, by, tw, 9);
              ctx.strokeStyle = '#facc15';
              ctx.lineWidth = 0.8;
              ctx.strokeRect(bx, by, tw, 9);
              ctx.fillStyle = '#fef08a';
              ctx.textAlign = 'center';
              ctx.fillText(payTxt, Math.round(raAct.x), by + 6.5);
            } else if (s.returnArrival.phase === 'SELF_UNLOADING' && s.returnArrival.workDuration > 0) {
              var pr = Math.max(0, Math.min(1, 1 - s.returnArrival.workTimer / s.returnArrival.workDuration));
              ctx.fillStyle = '#0f172a';
              ctx.fillRect(Math.round(raAct.x - 11), Math.round(raAct.y - 24), 22, 4);
              ctx.fillStyle = '#4ade80';
              ctx.fillRect(Math.round(raAct.x - 10), Math.round(raAct.y - 23), Math.round(20 * pr), 2);
            }
          },
        });
      }

      // Оборудование съёмочной площадки Павильона и экстерьер двора (без лишних неинтерактивных пропов по складам)
      var lifeProps = [
        { spr: 'decor_cstand',        tx: 2.2,  ty: 25.3 },
        { spr: 'decor_cstand',        tx: 13.2, ty: 25.3 },
        { spr: 'decor_pavilion_lamp', tx: 6.2,  ty: 25.2 },
        { spr: 'decor_pavilion_lamp', tx: 16.5, ty: 25.2 },
        { spr: 'decor_pavilion_cam',  tx: 19.6, ty: 28.4, recLed: true },
        { spr: 'decor_diesel_barrel', tx: 66.2, ty: 19.3 },
        { spr: 'decor_diesel_barrel', tx: 66.2, ty: 20.5 },
        { spr: 'decor_cone',          tx: 28.2, ty: 19.2 },
        { spr: 'decor_cone',          tx: 53.2, ty: 19.2 },
        { spr: 'decor_barrier',       tx: 64.5, ty: 23.2 },
        { spr: 'decor_bush',          tx: 67.8, ty: 31.2 },
        { spr: 'decor_bush',          tx: 69.6, ty: 31.2 },
      ];
      lifeProps.forEach(function (lp) {
        var sp = CS.Sprites.get(lp.spr);
        if (!sp) return;
        drawables.push({
          y: lp.ty * T + sp.height * 0.7,
          draw: function () {
            var lx = Math.round(lp.tx * T), ly = Math.round(lp.ty * T);
            ctx.drawImage(sp, lx, ly);
            if (lp.recLed && Math.sin(timeSec * 6) > 0) {
              ctx.fillStyle = '#ef4444';
              ctx.fillRect(lx + 2, ly + 6, 2, 2);
            }
          },
        });
      });

      // Складская собака «Патрон» (раз в день бегает по всему складу!)
      if (s.dog && s.dog.present) {
        var dog = s.dog;
        drawables.push({
          y: dog.y,
          draw: function () {
            var dTop = CS.Sprites.drawDog(ctx, dog.x, dog.y, {
              facing: dog.facing,
              walkFrame: dog.walkFrame,
              happyTimer: dog.happyTimer,
              timeSec: timeSec,
            });
            ctx.fillStyle = 'rgba(120, 53, 15, 0.88)';
            ctx.fillRect(Math.round(dog.x - 14), Math.round(dog.y + 3), 28, 6);
            ctx.fillStyle = '#fde047';
            ctx.font = 'bold 4.2px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('🐾 ' + dog.name, dog.x, dog.y + 7.5);
            if (dog.speech) {
              speechesToDraw.push({ x: dog.x, y: dTop, text: dog.speech, style: 'supply' });
            }
          },
        });
      }

      // ВСЕ камервагены Starwagen (парковка за складом + подъезд к рампе + гидроборт + фары + мигалки!)
      var vansList = Array.isArray(s.vans) ? s.vans : [];
      var activeOrdersMap = {};
      if (Array.isArray(s.orders)) {
        s.orders.forEach(function (ord) { activeOrdersMap[ord.id] = ord; });
      }
      vansList.forEach(function (v) {
        if (!v || v.state === 'gone' || v.phase === 'OFF_SITE') return;
        drawables.push({
          y: v.y + 34,
          draw: function () {
            var isMoving = (v.phase === 'PULLING_OUT' || v.phase === 'DRIVING_TO_DOCK' || v.phase === 'DEPARTING' || v.phase === 'RETURNING_TO_STALL');
            var engineOn = v.phase !== 'STALL_PARKED';
            var bounce = isMoving
              ? Math.sin(timeSec * 24 + (v.stallIdx || 0)) * 0.55
              : (v.phase === 'ENGINE_START' ? Math.sin(timeSec * 36) * 0.45 : 0);

            var vw = 76;
            var vh = 32;
            var cx = Math.round(v.x + vw / 2);
            var cy = Math.round(v.y + vh / 2 + 4 + bounce);
            var dir = v.facingDir === -1 ? -1 : 1;
            var ramp = Math.max(0, Math.min(1, v.rampOpen || 0));
            var blinkOn = Math.sin(timeSec * 8 + (v.stallIdx || 0)) > 0;
            var beaconOn = Math.sin(timeSec * 12 + (v.stallIdx || 0) * 1.7) > 0;

            ctx.save();
            ctx.translate(cx, cy);
            if (v.angle) ctx.rotate(v.angle);

            // Мягкая тень под фургоном на асфальте
            ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
            ctx.beginPath();
            ctx.ellipse(0, 12, vw * 0.49, 7, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.save();
            ctx.scale(dir, 1);

            var x0 = -vw / 2;
            var y0 = -vh / 2;

            // --- ОТКРЫВАЮЩИЙСЯ ЗАДНИЙ ГИДРОБОРТ / РАМПА (сзади слева в локальных координатах x0) ---
            if (ramp > 0.02) {
              var rampLen = Math.round(14 * ramp);
              // Металлическая платформа гидроборта на асфальте
              ctx.fillStyle = '#64748b';
              ctx.fillRect(x0 - rampLen, y0 + 8, rampLen + 2, 16);
              ctx.fillStyle = '#94a3b8';
              ctx.fillRect(x0 - rampLen + 1, y0 + 9, Math.max(1, rampLen - 1), 14);
              // Жёлто-чёрные полосы безопасности на краю гидроборта
              ctx.fillStyle = '#facc15';
              ctx.fillRect(x0 - rampLen, y0 + 8, 2, 16);
              // Открытые створки дверей (сверху и снизу кузова)
              ctx.fillStyle = '#cbd5e1';
              ctx.fillRect(x0 - Math.round(6 * ramp), y0 + 3, Math.round(6 * ramp) + 2, 3);
              ctx.fillRect(x0 - Math.round(6 * ramp), y0 + 24, Math.round(6 * ramp) + 2, 3);
              // Тёплая LED-подсветка внутри грузового отсека
              ctx.fillStyle = 'rgba(254, 240, 138, ' + (0.45 * ramp).toFixed(2) + ')';
              ctx.fillRect(x0 - 2, y0 + 7, 8, 16);

              // Видимые кейсы Pelican, погруженные в заказ!
              var ordRef = v.ownerId ? activeOrdersMap[v.ownerId] : null;
              var caseCount = ordRef && Array.isArray(ordRef.deliveredIds) ? Math.min(4, ordRef.deliveredIds.length) : (v.isReturn ? 3 : 0);
              for (var ci = 0; ci < caseCount; ci++) {
                ctx.fillStyle = ci % 2 === 0 ? '#0f172a' : '#1e293b';
                ctx.fillRect(x0 - rampLen + 3 + (ci % 2) * 5, y0 + 10 + Math.floor(ci / 2) * 6, 4, 4);
                ctx.fillStyle = '#f59e0b';
                ctx.fillRect(x0 - rampLen + 4 + (ci % 2) * 5, y0 + 11 + Math.floor(ci / 2) * 6, 2, 1);
              }
            }

            // --- КОЛЁСА (с анимацией вращения спиц!) ---
            var wPhase = v.wheelPhase || 0;
            var wheelXs = [x0 + 12, x0 + 57];
            for (var wi = 0; wi < wheelXs.length; wi++) {
              var wx = wheelXs[wi];
              // Переднее/заднее колесо (нижняя кромка)
              ctx.fillStyle = '#090d16';
              ctx.fillRect(wx - 4, y0 + vh - 6, 9, 7);
              ctx.fillStyle = '#94a3b8';
              ctx.fillRect(wx - 2, y0 + vh - 4, 5, 3);
              ctx.fillStyle = '#1e293b';
              var spokeOff = Math.round(Math.cos(wPhase) * 1.5);
              ctx.fillRect(wx + spokeOff, y0 + vh - 4, 1, 3);
            }

            // --- ГРУЗОВОЙ КУЗОВ STARWAGEN ---
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(x0, y0 + 2, 54, vh - 6);
            ctx.fillStyle = '#e2e8f0';
            ctx.fillRect(x0 + 1, y0 + 3, 52, vh - 8);
            // Крыша фургона + багажник кинотехники (roof rack)
            ctx.fillStyle = '#f8fafc';
            ctx.fillRect(x0 + 2, y0 + 4, 50, 10);
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 0.9;
            ctx.strokeRect(x0 + 5, y0 + 5.5, 42, 7);
            // Кондиционер на крыше Starwagen
            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(x0 + 20, y0 + 6.5, 11, 5);
            // Фирменная цветная полоса MOVIE SOLUTIONS RENTAL / заказчика на борту
            ctx.fillStyle = v.stripe || '#f59e0b';
            ctx.fillRect(x0 + 1, y0 + 16, 52, 4.5);
            // Надпись MOVIE SOLUTIONS на борту
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 3.1px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('MOVIE SOLUTIONS', x0 + 27, y0 + 19.5);
            // Нижний тёмный бампер/молдинг
            ctx.fillStyle = '#334155';
            ctx.fillRect(x0 + 1, y0 + 22, 52, 3);

            // --- КАБИНА ВОДИТЕЛЯ (справа в локальных координатах) ---
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(x0 + 53, y0 + 4, 22, vh - 8);
            ctx.fillStyle = '#e2e8f0';
            ctx.fillRect(x0 + 54, y0 + 5, 20, vh - 10);
            // Лобовое стекло с бликом
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(x0 + 62, y0 + 7, 10, 14);
            ctx.fillStyle = '#38bdf8';
            ctx.fillRect(x0 + 63, y0 + 8, 8, 12);
            ctx.fillStyle = 'rgba(255,255,255,0.35)';
            ctx.fillRect(x0 + 64, y0 + 8, 2, 11);
            // Боковые зеркала
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(x0 + 66, y0 + 2, 3, 3);
            ctx.fillRect(x0 + 66, y0 + vh - 6, 3, 3);
            // Полоса на капоте
            ctx.fillStyle = v.stripe || '#f59e0b';
            ctx.fillRect(x0 + 54, y0 + 16, 14, 3);
            // Передний бампер
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(x0 + 73, y0 + 6, 3, vh - 12);

            // --- ОРАНЖЕВЫЙ МАЯЧОК НА КРЫШЕ КАБИНЫ ---
            ctx.fillStyle = (engineOn && beaconOn) ? '#facc15' : '#92400e';
            ctx.fillRect(x0 + 56, y0 + 9, 4, 3);
            if (engineOn && beaconOn) {
              ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
              ctx.beginPath();
              ctx.arc(x0 + 58, y0 + 10.5, 6.5, 0, Math.PI * 2);
              ctx.fill();
            }

            // --- ЗАДНИЕ СТОП-СИГНАЛЫ / ФОНАРИ ЗАДНЕГО ХОДА ---
            if (v.braking) {
              ctx.fillStyle = '#ef4444';
              ctx.fillRect(x0 - 1, y0 + 5, 2.5, 5);
              ctx.fillRect(x0 - 1, y0 + 20, 2.5, 5);
              ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
              ctx.fillRect(x0 - 6, y0 + 4, 6, 22);
            } else if (v.reversing) {
              ctx.fillStyle = '#f8fafc';
              ctx.fillRect(x0 - 1, y0 + 10, 2.5, 4);
              ctx.fillRect(x0 - 1, y0 + 16, 2.5, 4);
            }

            // --- ПОВОРОТНИКИ / АВАРИЙКА ---
            if (v.blinker && blinkOn) {
              ctx.fillStyle = '#facc15';
              if (v.blinker === 'hazard' || v.blinker === 'left') {
                ctx.fillRect(x0, y0 + 3, 3, 2.5);
                ctx.fillRect(x0 + 72, y0 + 5, 3, 3);
              }
              if (v.blinker === 'hazard' || v.blinker === 'right') {
                ctx.fillRect(x0, y0 + 24, 3, 2.5);
                ctx.fillRect(x0 + 72, y0 + 21, 3, 3);
              }
            }

            // --- СВЕТ ФАР (ярче в движении и на ночной смене!) ---
            if (engineOn) {
              var beamAlpha = s.isNightShift ? 0.42 : (isMoving ? 0.30 : 0.16);
              var beamLen = s.isNightShift ? 46 : 34;
              ctx.fillStyle = '#fef08a';
              ctx.fillRect(x0 + 74, y0 + 7, 2, 4);
              ctx.fillRect(x0 + 74, y0 + 19, 2, 4);
              ctx.fillStyle = 'rgba(254, 240, 138, ' + beamAlpha + ')';
              ctx.beginPath();
              ctx.moveTo(x0 + 76, y0 + 7);
              ctx.lineTo(x0 + 76 + beamLen, y0 - 2);
              ctx.lineTo(x0 + 76 + beamLen, y0 + 16);
              ctx.lineTo(x0 + 76, y0 + 11);
              ctx.closePath();
              ctx.fill();
              ctx.beginPath();
              ctx.moveTo(x0 + 76, y0 + 19);
              ctx.lineTo(x0 + 76 + beamLen, y0 + 14);
              ctx.lineTo(x0 + 76 + beamLen, y0 + 32);
              ctx.lineTo(x0 + 76, y0 + 23);
              ctx.closePath();
              ctx.fill();
            }

            ctx.restore(); // undo horizontal flip so text is never mirrored

            // Компактная подпись над крышей Starwagen
            var tagText = v.label
              ? ((v.stallCode ? v.stallCode + ' · ' : '') + String(v.label).slice(0, 13))
              : ((v.stallCode || 'SW') + ' · ПАРКОВКА');
            ctx.fillStyle = engineOn ? 'rgba(13, 19, 32, 0.88)' : 'rgba(13, 19, 32, 0.68)';
            ctx.fillRect(-30, -23, 60, 7.5);
            ctx.fillStyle = engineOn ? '#fbbf24' : '#94a3b8';
            ctx.font = 'bold 4.2px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(tagText, 0, -17.8);

            ctx.restore();
          },
        });
      });

      drawables.sort(function (a, b) { return a.y - b.y; });
      for (var d = 0; d < drawables.length; d++) drawables[d].draw();

      // Взрыв сбитого Шахеда рядом со складом
      drawShahedExplosion(ctx, s.shahed, timeSec);
      drawBallisticEvent(ctx, s.ballistic, timeSec);

      // Слой 5+ контактных анимаций (FX: искры, шестерёнки, лазеры, пузыри, сердечки, кольца, монеты, бейджи!)
      if (CS.FX && CS.FX.render) CS.FX.render(ctx);

      // Слой визуализации режима планировки и перестановки стеллажей (🏗️)
      if (CS.LayoutEdit && CS.LayoutEdit.active) {
        var le = CS.LayoutEdit;
        var uw = s.unlockedWarehouses || {};
        // Подсвечиваем контуры всех докупаемых складов №4–№6
        (CS.EXTRA_WAREHOUSES || []).forEach(function (wh) {
          var rx = wh.rect.x1 * T, ry = wh.rect.y1 * T;
          var rw = (wh.rect.x2 - wh.rect.x1 + 1) * T, rh = (wh.rect.y2 - wh.rect.y1 + 1) * T;
          ctx.save();
          ctx.strokeStyle = uw[wh.id] ? 'rgba(74, 222, 128, 0.7)' : 'rgba(250, 204, 21, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(rx, ry, rw, rh);
          ctx.setLineDash([]);
          ctx.restore();
        });

        // Подсвечиваем все перемещаемые стеллажи и рабочую мебель/станции
        CS.Map.stations.forEach(function (st) {
          if (!CS.Map.isStationMovable(st) || !CS.Map.isStationVisible(st, s.upgrades)) return;
          var isSel = (st.id === le.selectedStationId);
          var isUpg = CS.Map.isRackUpgradeable(st);
          ctx.save();
          ctx.strokeStyle = isSel ? '#facc15' : (isUpg ? 'rgba(56, 189, 248, 0.72)' : 'rgba(167, 139, 250, 0.68)');
          ctx.lineWidth = isSel ? 2.0 : 1.0;
          if (!isSel) ctx.setLineDash([3, 2]);
          var topPad = isUpg ? 13 : 4;
          ctx.strokeRect(st.tx * T - 1, st.ty * T - topPad, st.tw * T + 2, st.th * T + topPad + 2);
          ctx.setLineDash([]);
          ctx.restore();
        });

        // Призрак размещения (зелёный = можно, красный = занято/стена)
        if (le.hoverTx >= 1 && le.hoverTy >= 2) {
          var ghostTw = 0, ghostTh = 1, ignoreId = null;
          if (le.mode === 'NEW_RACK') {
            ghostTw = 4; ghostTh = 1; ignoreId = null;
          } else if (le.selectedStationId) {
            var sel = CS.Map.getStation(le.selectedStationId);
            if (sel) { ghostTw = sel.tw; ghostTh = sel.th || 1; ignoreId = sel.id; }
          }
          if (ghostTw > 0) {
            var gtx = le.hoverTx - Math.floor(ghostTw / 2);
            var gty = le.hoverTy - Math.floor(ghostTh / 2);
            var ok = CS.Map.canPlaceRackAt(gtx, gty, ghostTw, ghostTh, ignoreId);
            ctx.save();
            ctx.fillStyle = ok ? 'rgba(74, 222, 128, 0.34)' : 'rgba(239, 68, 68, 0.36)';
            ctx.strokeStyle = ok ? '#4ade80' : '#ef4444';
            ctx.lineWidth = 1.5;
            ctx.fillRect(gtx * T, gty * T, ghostTw * T, ghostTh * T);
            ctx.strokeRect(gtx * T, gty * T, ghostTw * T, ghostTh * T);
            ctx.restore();
          }
        }
      }

      // Визуализация длительного зажатия (кольцо прогресса) и прямого перетаскивания объекта пальцем
      if (CS.LayoutEdit && CS.LayoutEdit.quickDrag) {
        var qd = CS.LayoutEdit.quickDrag;
        if (qd.holding && qd.stationId) {
          var elapsed = performance.now() - qd.startedAt;
          if (elapsed > 85) {
            var prog = Math.min(1, elapsed / Math.max(120, qd.durationMs));
            var stHold = CS.Map.getStation(qd.stationId);
            if (stHold) {
              ctx.save();
              ctx.strokeStyle = 'rgba(250, 204, 21, ' + (0.35 + prog * 0.65).toFixed(2) + ')';
              ctx.lineWidth = 1.6;
              ctx.strokeRect(stHold.tx * T - 1, stHold.ty * T - 4, stHold.tw * T + 2, stHold.th * T + 6);
              // Кольцо прогресса в точке удержания
              var cxH = qd.worldX, cyH = qd.worldY - 6;
              ctx.beginPath();
              ctx.arc(cxH, cyH, 10, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
              ctx.fill();
              ctx.beginPath();
              ctx.arc(cxH, cyH, 8.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
              ctx.strokeStyle = '#facc15';
              ctx.lineWidth = 2.4;
              ctx.stroke();
              ctx.restore();
            }
          }
        } else if (qd.dragging && qd.stationId) {
          var stDr = CS.Map.getStation(qd.stationId);
          if (stDr) {
            var dTw = stDr.tw, dTh = stDr.th || 1;
            var dtx = qd.hoverTx - Math.floor(dTw / 2);
            var dty = qd.hoverTy - Math.floor(dTh / 2);
            var samePos = (dtx === stDr.tx && dty === stDr.ty);
            var canDrop = samePos || CS.Map.canPlaceRackAt(dtx, dty, dTw, dTh, stDr.id);

            ctx.save();
            // Исходное место объекта (золотой пунктир)
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([3, 2]);
            ctx.strokeRect(stDr.tx * T - 1, stDr.ty * T - 4, dTw * T + 2, dTh * T + 6);
            ctx.setLineDash([]);

            // Целевой призрак под пальцем
            ctx.fillStyle = canDrop ? 'rgba(74, 222, 128, 0.42)' : 'rgba(239, 68, 68, 0.44)';
            ctx.strokeStyle = canDrop ? '#4ade80' : '#ef4444';
            ctx.lineWidth = 2.0;
            ctx.fillRect(dtx * T, dty * T, dTw * T, dTh * T);
            ctx.strokeRect(dtx * T, dty * T, dTw * T, dTh * T);

            // Подпись действия прямо над призраком
            var lbl = samePos ? '⚙️ ОТПУСТИТЕ ДЛЯ МЕНЮ' : (canDrop ? '✓ ОТПУСТИТЕ' : '✕ ЗАНЯТО');
            ctx.font = 'bold 7px monospace';
            var twPx = ctx.measureText(lbl).width + 8;
            var bx = (dtx + dTw / 2) * T - twPx / 2;
            var by = dty * T - 13;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
            ctx.fillRect(bx, by, twPx, 10);
            ctx.fillStyle = samePos ? '#fde047' : (canDrop ? '#86efac' : '#fca5a5');
            ctx.textAlign = 'center';
            ctx.fillText(lbl, (dtx + dTw / 2) * T, by + 7.5);
            ctx.textAlign = 'left';
            ctx.restore();
          }
        }
      }

      // Частицы
      p.particles.forEach(function (pt) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
      });
      ctx.globalAlpha = 1;

      // Освещение: плавный вечерний закат (16:00–18:00) -> мягкий переход в ночную смену Лёши (nightFade 0..1)
      var hourFrac = Math.max(0, Math.min(1, (s.timeMin - CS.DAY_START_MIN) / (CS.DAY_END_MIN - CS.DAY_START_MIN)));
      var sunsetAlpha = Math.max(0, (hourFrac - 0.72) / 0.28) * 0.24;
      var duskAlpha = s.isNightShift ? (0.24 + 0.14 * Math.max(0, Math.min(1, s.nightFade || 0))) : sunsetAlpha;
      if (isBlackout) {
        ctx.fillStyle = 'rgba(10, 14, 26, 0.54)';
        ctx.fillRect(0, 0, mapPxW, mapPxH);
      } else if (duskAlpha > 0.02) {
        ctx.fillStyle = 'rgba(14, 20, 46, ' + duskAlpha.toFixed(2) + ')';
        ctx.fillRect(0, 0, mapPxW, mapPxH);
      }

      // Вспышка на весь склад в момент взрыва ПВО / баллистики!
      if (s.shahed && s.shahed.active && s.shahed.phase === 'EXPLODING' && s.shahed.phaseTimer > 1.35) {
        ctx.fillStyle = 'rgba(255, 220, 140, 0.35)';
        ctx.fillRect(0, 0, mapPxW, mapPxH);
      }
      if (s.ballistic && s.ballistic.flashAlpha > 0.02) {
        ctx.fillStyle = 'rgba(255, 235, 200, ' + Math.min(0.68, s.ballistic.flashAlpha * 0.78).toFixed(2) + ')';
        ctx.fillRect(0, 0, mapPxW, mapPxH);
      }

      // Запечённые спрайты света вместо 20 createRadialGradient + globalCompositeOperation='lighter' каждый кадр
      // (убирает мерцание 4 GPU-тайлов и чёрный экран на Android WebView!)
      var glowSpr = isBlackout ? lightBlackoutSpr : lightWarmSpr;
      if (glowSpr) {
        CS.Map.lights.forEach(function (lt) {
          var lx = lt.tx * T, ly = lt.ty * T;
          var lr = lt.r * T * (isBlackout ? 0.62 : 1.0);
          if (lx + lr < cam.x - 16 || lx - lr > cam.x + viewW + 16 || ly + lr < cam.y - 16 || ly - lr > cam.y + viewH + 16) return;
          ctx.drawImage(glowSpr, Math.round(lx - lr), Math.round(ly - lr), Math.round(lr * 2), Math.round(lr * 2));
        });
      }

      // Речевые облачка поверх света
      speechesToDraw.forEach(function (sp) {
        drawSpeechBubble(ctx, sp.x, sp.y, sp.text, sp.style);
      });

      // Всплывающий текст
      p.floatingTexts.forEach(function (ft) {
        ctx.globalAlpha = Math.min(1, ft.life / 0.4);
        ctx.font = 'bold 6px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(ft.text, ft.x + 0.7, ft.y + 0.7);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      });
      ctx.globalAlpha = 1;
      } finally {
        ctx.restore();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.setLineDash([]);
      }

      // Экранный компас-указатель на краю экрана, если срочная цель / закреплённый заказ за экраном!
      if (!(CS.LayoutEdit && CS.LayoutEdit.active) && !s.dayOver) {
        drawOffscreenCompass(ctx, s, p, physScale, cam.x, cam.y, viewW, viewH, timeSec);
      }
    },

    renderMinimap: function (mmCanvas) {
      if (!mmCanvas || !CS.Map || !CS.State || !CS.State.data) return;
      var mg = mmCanvas.getContext('2d');
      var s = CS.State.data;
      var W = CS.Map.W, H = CS.Map.H;
      var cw = mmCanvas.width, ch = mmCanvas.height;
      var sx = cw / W, sy = ch / H;

      mg.fillStyle = '#0b0f19';
      mg.fillRect(0, 0, cw, ch);

      // Полы и стены
      for (var y = 0; y < H; y++) {
        for (var x = 0; x < W; x++) {
          var fl = CS.Map.tiles[y][x];
          if (fl === CS.FLOOR.WALL_TOP || fl === CS.FLOOR.WALL_MID) mg.fillStyle = '#1e293b';
          else if (fl === CS.FLOOR.ASPHALT) mg.fillStyle = '#141824';
          else if (fl === CS.FLOOR.PAVING) mg.fillStyle = '#475569';
          else if (fl === CS.FLOOR.HAZARD) mg.fillStyle = '#ca8a04';
          else if (fl === CS.FLOOR.DOOR_MAT) mg.fillStyle = '#94a3b8';
          else if (fl === CS.FLOOR.OPTICS_LAB) mg.fillStyle = '#6d28d9';
          else if (fl === CS.FLOOR.PRO_SERVICE) mg.fillStyle = '#9a3412';
          else if (fl === CS.FLOOR.PAVILION || fl === CS.FLOOR.CYC_WHITE) mg.fillStyle = '#4c1d95';
          else if (fl === CS.FLOOR.TEST_CARPET || fl === CS.FLOOR.CLIENT_HALL) mg.fillStyle = '#1d4ed8';
          else mg.fillStyle = '#334155';
          mg.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
        }
      }

      // Стеллажи, ключевые станции и разблокированные гаджеты персонала
      CS.Map.stations.forEach(function (st) {
        if (!CS.Map.isStationVisible(st, s.upgrades)) return;
        if (st.type === 'RACK' || st.type === 'DOLLY_BAY') mg.fillStyle = '#4ade80';
        else if (st.type === 'PREP' || st.type === 'WASH') mg.fillStyle = '#22d3ee';
        else if (st.type === 'OPTICS' || st.type === 'ELECTRONICS' || st.type === 'MECHANICS' || st.type === 'PRO_DROP') mg.fillStyle = '#fb923c';
        else if (st.type === 'GENERATOR') mg.fillStyle = CS.State.isPowerOut() ? '#ef4444' : '#facc15';
        else if (st.type === 'OFFICE') mg.fillStyle = '#fde047';
        else if (st.type === 'SALES_RACK' || st.type === 'SALES_DESK') mg.fillStyle = '#f87171';
        else if (st.type === 'CREW_GADGET') mg.fillStyle = '#e879f9';
        else return;
        mg.fillRect(st.tx * sx, st.ty * sy, Math.max(2, st.tw * sx), Math.max(2, st.th * sy));
      });

      // Бусы на рампе
      (s.vans || []).forEach(function (v) {
        if (v.state === 'gone') return;
        mg.fillStyle = '#e2e8f0';
        mg.fillRect((v.x / T) * sx, (v.y / T) * sy, 5 * sx, 2 * sy);
      });

      // Команда и активный герой
      (s.crew || []).forEach(function (c) {
        if (c.homeLeft) return;
        var isAct = c.id === s.activeCrewId;
        mg.fillStyle = isAct ? '#facc15' : '#38bdf8';
        mg.beginPath();
        mg.arc((c.x / T) * sx, (c.y / T) * sy, isAct ? 4.2 : 2.6, 0, Math.PI * 2);
        mg.fill();
        if (isAct) {
          mg.strokeStyle = '#0f172a';
          mg.lineWidth = 1.2;
          mg.stroke();
        }
      });

      // Короткие подписи зон (72×44 Hub-and-Spoke)
      mg.font = 'bold 10px monospace';
      mg.textAlign = 'center';
      mg.fillStyle = 'rgba(255,255,255,0.90)';
      var tags = [
        [10, 4, 'С1'], [7, 11, 'ОПТ'], [18, 11, 'С2'], [8, 15, 'С3'],
        [34, 7, 'ПРОД'], [44, 5, 'ВИТЯ'], [55, 5, 'PRO'], [67, 5, 'WC'],
        [37, 13, 'ПРЕП'], [60, 14, 'ВОЗВР'], [11, 21, 'ТЕСТ'], [13, 29, 'ПАВИЛЬОН'], [46, 22, 'РАМПА'],
      ];
      var uw = s.unlockedWarehouses || {};
      tags.push([12, 39, uw.wh4 ? 'С4 ✓' : '🔒С4']);
      tags.push([36, 39, uw.wh5 ? 'С5 ✓' : '🔒С5']);
      tags.push([60, 39, uw.wh6 ? 'С6 ✓' : '🔒С6']);
      tags.forEach(function (tg) {
        mg.fillText(tg[2], tg[0] * sx, tg[1] * sy);
      });
    },
  };

  function drawOffscreenCompass(g, s, p, physScale, camX, camY, viewW, viewH, timeSec) {
    var target = null;
    if (CS.State.isPowerOut()) {
      var gst = CS.Map.getStation('generator');
      if (gst) target = { x: (gst.tx + 1.5) * T, y: (gst.ty + 1) * T, label: '⚡ ГЕНЕРАТОР', color: '#ef4444' };
    }
    if (!target) {
      var codexEq = s.equipment.find(function (e) { return e.codexUnbacked; });
      if (codexEq) {
        var ost = CS.Map.getStation('office_pc');
        if (ost) target = { x: (ost.tx + 2) * T, y: (ost.ty + 1) * T, label: '💾 CODEX → ВИТЯ', color: '#f43f5e' };
      }
    }
    if (!target && s.returnArrival && s.returnArrival.phase === 'OFFERING' && s.returnArrival.actor) {
      target = { x: s.returnArrival.actor.x, y: s.returnArrival.actor.y, label: '🚐 ВОЗВРАТ', color: '#4ade80' };
    }
    if (!target && s.pinnedOrderId) {
      var pin = s.orders.find(function (o) { return o.id === s.pinnedOrderId && o.status === 'ACTIVE'; });
      if (pin) {
        var held = p.carryingId ? CS.State.getEquipmentById(p.carryingId) : null;
        var heldMatches = held && pin.requirements.some(function (r) { return !r.fulfilled && r.catalogId === held.catalogId; });
        if (heldMatches && pin.clientPos) {
          target = { x: pin.clientPos.x, y: pin.clientPos.y, label: '📦 ' + pin.targetLabel, color: '#facc15' };
        } else {
          var needReq = pin.requirements.find(function (r) { return !r.fulfilled; });
          if (needReq) {
            var eqNeed = s.equipment.find(function (e) { return e.catalogId === needReq.catalogId && e.stationId && e.status !== CS.STATUS.RENTED; });
            var nSt = eqNeed ? CS.Map.getStation(eqNeed.stationId) : null;
            if (nSt) target = { x: (nSt.tx + nSt.tw / 2) * T, y: (nSt.ty + 0.5) * T, label: '📌 ' + needReq.name, color: '#38bdf8' };
          }
        }
      }
    }
    if (!target) return;

    // Если цель уже на экране — стрелка не нужна
    if (target.x >= camX + 12 && target.x <= camX + viewW - 12 && target.y >= camY + 12 && target.y <= camY + viewH - 12) return;

    var cx = camX + viewW / 2;
    var cy = camY + viewH / 2;
    var ang = Math.atan2(target.y - cy, target.x - cx);
    var distM = Math.max(1, Math.round(Math.hypot(target.x - p.x, target.y - p.y) / T));

    var pad = 42 * (cam.dpr || 1);
    var halfW = canvas.width / 2 - pad;
    var halfH = canvas.height / 2 - pad;
    var cosA = Math.cos(ang), sinA = Math.sin(ang);
    var tEdge = Math.min(
      Math.abs(cosA) > 0.001 ? halfW / Math.abs(cosA) : 99999,
      Math.abs(sinA) > 0.001 ? halfH / Math.abs(sinA) : 99999
    );
    var sx = canvas.width / 2 + cosA * tEdge;
    var sy = canvas.height / 2 + sinA * tEdge;
    var dpr = cam.dpr || 1;

    g.save();
    var pulse = 1 + Math.sin(timeSec * 8) * 0.06;
    g.translate(sx, sy);
    g.scale(pulse, pulse);

    // Стрелка направления
    g.save();
    g.rotate(ang);
    g.fillStyle = target.color;
    g.strokeStyle = '#0f172a';
    g.lineWidth = 2 * dpr;
    g.beginPath();
    g.moveTo(14 * dpr, 0);
    g.lineTo(-6 * dpr, -8 * dpr);
    g.lineTo(-2 * dpr, 0);
    g.lineTo(-6 * dpr, 8 * dpr);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();

    // Подпись цели + расстояние
    var txt = target.label + ' (' + distM + 'м)';
    g.font = 'bold ' + Math.round(11 * dpr) + 'px monospace';
    var tw = g.measureText(txt).width + 12 * dpr;
    var bh = 18 * dpr;
    var bx = -tw / 2;
    var by = (sy > canvas.height / 2 ? -28 * dpr : 14 * dpr);
    g.fillStyle = 'rgba(15, 23, 42, 0.9)';
    g.fillRect(bx, by, tw, bh);
    g.strokeStyle = target.color;
    g.lineWidth = 1.5 * dpr;
    g.strokeRect(bx, by, tw, bh);
    g.fillStyle = '#f8fafc';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(txt, 0, by + bh / 2);
    g.restore();
  }
})(window.CinemaSim);
