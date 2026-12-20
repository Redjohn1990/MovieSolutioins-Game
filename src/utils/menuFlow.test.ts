import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
    removeItem(key: string) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
  };
}

function loadMenuAndStateSandbox() {
  const root = path.resolve(process.cwd(), 'cinema-rental-sim', 'js');
  const storage = createMemoryStorage();
  let soundFlag = true;

  const sandbox: Record<string, unknown> = {
    window: {} as Record<string, unknown>,
    localStorage: storage,
    document: {
      getElementById: () => null,
      querySelectorAll: () => [],
      createElement: () => ({}),
    },
    performance: { now: () => 0 },
    console,
    Math,
    Date,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  };
  (sandbox.window as Record<string, unknown>).CinemaSim = {};
  (sandbox.window as Record<string, unknown>).location = { search: '' };
  const ctx = vm.createContext(sandbox);

  const constantsSrc = fs.readFileSync(path.join(root, 'constants.js'), 'utf8');
  const stateSrc = fs.readFileSync(path.join(root, 'state.js'), 'utf8');
  const menuSrc = fs.readFileSync(path.join(root, 'menu.js'), 'utf8');

  vm.runInContext(constantsSrc, ctx, { filename: 'constants.js' });
  const CS = (sandbox.window as { CinemaSim: any }).CinemaSim;
  CS.Audio = {
    isEnabled: () => soundFlag,
    setEnabled: (flag: boolean) => { soundFlag = !!flag; },
    click: () => {},
  };
  vm.runInContext(stateSrc, ctx, { filename: 'state.js' });
  vm.runInContext(menuSrc, ctx, { filename: 'menu.js' });

  return { CS, storage, getSoundFlag: () => soundFlag };
}

test('Fresh Title Screen without saves hides Continue and promotes New Game as primary', () => {
  const { CS } = loadMenuAndStateSandbox();
  assert.equal(CS.State.hasAnySave(), false);
  assert.equal(CS.State.getLatestSaveSlot(), null);
  assert.equal(CS.State.findFirstEmptySlot(), 'slot_1');

  const items = CS.Menu.getMenuItems('TITLE', false, null);
  assert.equal(items.some((i: any) => i.id === 'continue'), false, 'Continue must NOT exist when no save exists');
  assert.equal(items[0].id, 'new_game');
  assert.equal(items[0].primary, true);
  assert.deepEqual(
    Array.from(items, (i: any) => i.id),
    ['new_game', 'load_game', 'mp', 'settings']
  );
});

test('Title Screen with save promotes Continue first with metadata and demotes New Game', () => {
  const { CS } = loadMenuAndStateSandbox();
  const latest = {
    id: 'slot_2',
    label: 'Слот 2',
    empty: false,
    day: 7,
    money: 124500,
    reputation: 4.4,
    startMode: 'scratch',
    savedAtTs: 1700000000000,
    savedAt: '14.11 22:13',
  };

  const items = CS.Menu.getMenuItems('TITLE', true, latest);
  assert.equal(items[0].id, 'continue');
  assert.equal(items[0].primary, true);
  assert.ok(items[0].meta.includes('День 7'), 'Continue meta must show saved day');
  assert.ok(items[0].meta.includes('Стартап'), 'Continue meta must reflect mode');
  assert.equal(items[1].id, 'new_game');
  assert.equal(items[1].primary, false);
});

test('Pause Menu returns standard modern game order with Esc Resume and Exit to Title', () => {
  const { CS } = loadMenuAndStateSandbox();
  const items = CS.Menu.getMenuItems('PAUSE', true, null);
  assert.deepEqual(
    Array.from(items, (i: any) => i.id),
    ['resume', 'save_game', 'load_game', 'settings', 'mp', 'divider_1', 'exit_title']
  );
  assert.equal(items[0].primary, true);
  assert.equal(items[0].kbd, 'Esc');
  assert.equal(items[items.length - 1].danger, true);
});

test('State save slot detection picks latest timestamp and first empty manual slot accurately', () => {
  const { CS, storage } = loadMenuAndStateSandbox();
  storage.setItem(
    'patriot_rental_sim_slot_slot_1',
    JSON.stringify({ savedAt: 1000, state: { day: 2, money: 50000, startMode: 'full', reputation: 3.5 } })
  );
  storage.setItem(
    'patriot_rental_sim_slot_slot_3',
    JSON.stringify({ savedAt: 5000, state: { day: 9, money: 290000, startMode: 'scratch', reputation: 4.8 } })
  );

  assert.equal(CS.State.hasAnySave(), true);
  const latest = CS.State.getLatestSaveSlot();
  assert.ok(latest);
  assert.equal(latest.id, 'slot_3');
  assert.equal(latest.day, 9);
  assert.equal(latest.money, 290000);
  assert.equal(latest.reputation, 4.8);

  // slot_1 is occupied, slot_2 is empty -> findFirstEmptySlot must pick slot_2
  assert.equal(CS.State.findFirstEmptySlot(), 'slot_2');
});

test('Persisted settings round-trip, clamp mapZoom, and sync with CS.Audio', () => {
  const { CS, getSoundFlag } = loadMenuAndStateSandbox();
  const defaults = CS.State.getSettings();
  assert.equal(defaults.soundEnabled, true);
  assert.equal(defaults.currencyMode, 'UAH');
  assert.equal(defaults.nightShiftEnabled, true);
  assert.equal(defaults.touchControls, false);
  assert.equal(defaults.mapZoom, 1.0);

  CS.State.saveSettings({
    soundEnabled: false,
    currencyMode: 'EUR',
    nightShiftEnabled: false,
    touchControls: true,
    mapZoom: 9.99, // out of bounds -> should clamp to 1.6
  });

  const saved = CS.State.getSettings();
  assert.equal(saved.soundEnabled, false);
  assert.equal(saved.currencyMode, 'EUR');
  assert.equal(saved.nightShiftEnabled, false);
  assert.equal(saved.touchControls, true);
  assert.equal(saved.mapZoom, 1.6);
  assert.equal(getSoundFlag(), false);
});

function loadFullSimSandbox() {
  const root = path.resolve(process.cwd(), 'cinema-rental-sim', 'js');
  const storage = createMemoryStorage();
  const sandbox: Record<string, unknown> = {
    window: {} as Record<string, unknown>,
    localStorage: storage,
    document: {
      getElementById: () => null,
      querySelectorAll: () => [],
      createElement: () => ({}),
    },
    performance: { now: () => 0 },
    console,
    Math,
    Date,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  };
  (sandbox.window as Record<string, unknown>).CinemaSim = {};
  (sandbox.window as Record<string, unknown>).location = { search: '' };
  const ctx = vm.createContext(sandbox);

  const loadJs = (name: string) => {
    const src = fs.readFileSync(path.join(root, name), 'utf8');
    vm.runInContext(src, ctx, { filename: name });
  };

  loadJs('constants.js');
  const CS = (sandbox.window as { CinemaSim: any }).CinemaSim;
  CS.Audio = new Proxy({ isEnabled: () => true }, {
    get(target, prop) {
      if (prop in target) return (target as any)[prop];
      return () => {};
    },
  });
  CS.UI = new Proxy({}, { get: () => () => {} });
  CS.NPC = new Proxy({}, { get: () => () => {} });
  CS.FX = new Proxy({}, { get: () => () => {} });
  loadJs('map.js');
  loadJs('state.js');
  loadJs('orders.js');
  loadJs('menu.js');
  CS.Map.init();
  return { CS, storage };
}

test('Save and Load round-trip restores day, money, fleet upgrades, and equipment without errors', () => {
  const { CS } = loadFullSimSandbox();
  CS.State.startNewGameInSlot('slot_1', 'full');
  assert.ok(CS.State.data.equipment.length > 50, 'Full mode should spawn initial warehouse equipment');

  CS.State.data.day = 4;
  CS.State.data.money = 314159;
  CS.State.data.reputation = 4.6;
  CS.State.data.fleetUpgrades.turbo = true;
  const savedOk = CS.State.saveToSlot('slot_1');
  assert.equal(savedOk, true, 'saveToSlot should return true');

  // Mutate state drastically to prove loadFromSlot truly restores persisted snapshot
  CS.State.startNewGameInSlot('slot_2', 'scratch');
  assert.equal(CS.State.data.day, 1);

  const loadedOk = CS.State.loadFromSlot('slot_1');
  assert.equal(loadedOk, true, 'loadFromSlot must succeed on full save with equipment');
  assert.equal(CS.State.data.day, 4);
  assert.equal(CS.State.data.money, 314159);
  assert.equal(CS.State.data.reputation, 4.6);
  assert.equal(CS.State.data.fleetUpgrades.turbo, true);
  assert.ok(CS.State.data.equipment.length > 50);
  assert.ok(CS.State.data.vans.length >= 6, 'Parked Starwagen fleet should be present after load');
});

test('Starwagen parking fleet dispatches from parking stall to ramp with open liftgate and returns to stall', () => {
  const { CS } = loadFullSimSandbox();
  CS.State.startNewGameInSlot('slot_1', 'full');
  CS.Orders.ensureParkedFleet();
  assert.equal(CS.State.data.vans.length, 6, '6 PATRIOT Starwagens should start parked behind warehouse');
  assert.ok(CS.State.data.vans.every((v: any) => v.phase === 'STALL_PARKED'));

  const van = CS.Orders.spawnVanForOwner('order_test_1', 'Netflix UA', { isClientPickup: true });
  assert.ok(van, 'spawnVanForOwner must assign a Starwagen');
  assert.equal(van.phase, 'ENGINE_START', 'Dispatched parked van should start engine first');
  assert.equal(van.ownerId, 'order_test_1');

  // Step simulation until van docks at loading bay and opens hydraulic liftgate
  for (let i = 0; i < 400; i++) {
    CS.Orders.update(0.05);
    if (van.phase === 'DOCKED_LOADING' && van.rampOpen >= 0.99) break;
  }
  assert.equal(van.phase, 'DOCKED_LOADING');
  assert.equal(van.state, 'parked');
  assert.ok(van.rampOpen >= 0.95, 'Liftgate ramp should be fully open while loading');

  // Release van -> should close liftgate, depart, go off-site, then return to its parking stall
  CS.Orders.releaseVanForOwner('order_test_1');
  assert.equal(van.phase, 'CLOSING_RAMP');

  for (let i = 0; i < 900; i++) {
    CS.Orders.update(0.05);
    if (van.phase === 'STALL_PARKED') break;
  }
  assert.equal(van.phase, 'STALL_PARKED', 'Fleet Starwagen must return neatly to its parking stall');
  assert.equal(van.ownerId, null);
  assert.equal(van.rampOpen, 0);
});

test('New Shop, Warehouse, and Fleet helpers support bulk buy, sell, batch recell, refuel, and fleet upgrades', () => {
  const { CS } = loadFullSimSandbox();
  CS.State.startNewGameInSlot('slot_1', 'full');
  CS.State.data.money = 500000;

  // Bulk buy x3
  const firstCat = CS.CATALOG[0];
  const bulkRes = CS.State.buyEquipmentBulk(firstCat.id, 3);
  assert.equal(bulkRes.ok, true);
  assert.equal(CS.State.data.suppliers.pendingCatalogIds.length, 3);

  // Sell surplus shelf item
  const shelfItem = CS.State.data.equipment.find((e: any) => e.status === CS.STATUS.SHELF);
  assert.ok(shelfItem);
  const beforeLen = CS.State.data.equipment.length;
  const beforeMoney = CS.State.data.money;
  const sellRes = CS.State.sellEquipmentItem(shelfItem.id);
  assert.equal(sellRes.ok, true);
  assert.equal(CS.State.data.equipment.length, beforeLen - 1);
  assert.ok(CS.State.data.money > beforeMoney);

  // Batch recell worn batteries
  const bats = CS.State.data.equipment.filter((e: any) => e.maxCharge != null).slice(0, 2);
  bats.forEach((b: any) => { b.maxCharge = 70; b.charge = 40; b.status = CS.STATUS.SHELF; });
  const recellRes = CS.State.recellAllWornBatteries();
  assert.equal(recellRes.ok, true);
  assert.ok(bats.every((b: any) => b.maxCharge === 100));

  // Remote generator refuel
  CS.State.data.generator.fuel = 42;
  const fuelRes = CS.State.refuelGeneratorRemote();
  assert.equal(fuelRes.ok, true);
  assert.equal(CS.State.data.generator.fuel, 100);

  // Fleet expansion upgrade -> expands parking lot from 6 to 8 Starwagens
  CS.Orders.ensureParkedFleet();
  assert.equal(CS.State.data.vans.length, 6);
  const upgRes = CS.State.buyFleetUpgrade('extraBays');
  assert.equal(upgRes.ok, true);
  assert.equal(CS.State.data.vans.length, 8);
});

test('skipDaySummary setting persists and advances days seamlessly without opening Day Summary', () => {
  const { CS } = loadFullSimSandbox();
  let summaryOpenedCount = 0;
  CS.UI = new Proxy({ showDaySummary: () => { summaryOpenedCount++; } }, {
    get(target, prop) {
      if (prop in target) return (target as any)[prop];
      return () => {};
    },
  });

  CS.State.startNewGameInSlot('slot_1', 'full');
  assert.equal(CS.State.getSettings().skipDaySummary, false);

  // Toggle ON -> persists in both runtime state and settings
  const enabled = CS.State.toggleSkipDaySummary();
  assert.equal(enabled, true);
  assert.equal(CS.State.data.skipDaySummary, true);
  assert.equal(CS.State.getSettings().skipDaySummary, true);

  // Simulate a strong Day 1 and end the day
  CS.State.data.completedOrdersToday = 5;
  CS.State.data.failedOrdersToday = 0;
  CS.State.data.todayFinance.rentalIncome = 60000;
  CS.Orders.endDay();

  assert.equal(summaryOpenedCount, 0, 'Day Summary modal must NOT open when skipDaySummary is enabled');
  assert.equal(CS.State.data.day, 2, 'Day should immediately advance from 1 to 2');
  assert.equal(CS.State.data.dayOver, false, 'Game must stay active (dayOver === false) for seamless play');
  assert.equal(CS.State.data.dayHistory.length, 1, 'Completed shift must still be recorded in dayHistory');
  assert.equal(CS.State.data.dayHistory[0].grade, 'S', 'Shift grade S must still be computed silently');
});

test('Kuzmenko includes and speaks all 3 signature Ukrainian phrases', () => {
  const root = path.resolve(process.cwd(), 'cinema-rental-sim', 'js');
  const storage = createMemoryStorage();
  const sandbox: Record<string, unknown> = {
    window: {} as Record<string, unknown>,
    localStorage: storage,
    document: { getElementById: () => null, querySelectorAll: () => [], createElement: () => ({}) },
    performance: { now: () => 0 },
    console, Math, Date, setTimeout, clearTimeout,
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
  };
  (sandbox.window as Record<string, unknown>).CinemaSim = {};
  (sandbox.window as Record<string, unknown>).location = { search: '' };
  const ctx = vm.createContext(sandbox);
  const loadJs = (name: string) => {
    vm.runInContext(fs.readFileSync(path.join(root, name), 'utf8'), ctx, { filename: name });
  };
  loadJs('constants.js');
  const CS = (sandbox.window as { CinemaSim: any }).CinemaSim;
  CS.Audio = new Proxy({ isEnabled: () => true }, {
    get(target, prop) { return prop in target ? (target as any)[prop] : () => {}; },
  });
  CS.UI = new Proxy({}, { get: () => () => {} });
  CS.FX = new Proxy({}, { get: () => () => {} });
  loadJs('map.js');
  loadJs('state.js');
  loadJs('orders.js');
  loadJs('npc.js');
  CS.Map.init();
  CS.State.startNewGameInSlot('slot_1', 'full');

  const expected = ['Сергію Я не Розумію!', 'Ти шо дикий?', 'Де відправка?'];
  assert.deepEqual(Array.from(CS.NPC.KUZMENKO_PHRASES), expected);

  // Place Kuzmenko on base and chat with him multiple times
  const kb = CS.State.data.kuzmenkoBoss;
  kb.present = true;
  kb.talkCountToday = 1; // skip first inspection greeting to test direct chat pool
  const actor = CS.State.getActiveActor();
  const spoken: string[] = [];
  for (let i = 0; i < 3; i++) {
    const res = CS.NPC.talkToKuzmenko(actor);
    spoken.push(res.line);
  }
  assert.deepEqual(spoken, expected, 'Kuzmenko must deliver all 3 exact signature phrases');
});

test('Detailed audio settings persist, clamp 0..100, and sync with CS.Audio.applyConfig', () => {
  const { CS } = loadMenuAndStateSandbox();
  let lastApplied: any = null;
  CS.Audio.applyConfig = (cfg: any) => { lastApplied = Object.assign({}, cfg); };

  const defaults = CS.State.getSettings();
  assert.equal(defaults.masterVolume, 85);
  assert.equal(defaults.actionsVolume, 85);
  assert.equal(defaults.uiVolume, 80);
  assert.equal(defaults.alertsVolume, 85);
  assert.equal(defaults.footstepsEnabled, true);
  assert.equal(defaults.voicesEnabled, true);

  CS.State.saveSettings({
    masterVolume: 150,   // should clamp to 100
    actionsVolume: -20,  // should clamp to 0
    uiVolume: 42,
    alertsVolume: 64,
    footstepsEnabled: false,
    voicesEnabled: false,
  });

  const saved = CS.State.getSettings();
  assert.equal(saved.masterVolume, 100);
  assert.equal(saved.actionsVolume, 0);
  assert.equal(saved.uiVolume, 42);
  assert.equal(saved.alertsVolume, 64);
  assert.equal(saved.footstepsEnabled, false);
  assert.equal(saved.voicesEnabled, false);
  assert.ok(lastApplied, 'CS.Audio.applyConfig must be called when audio settings are saved');
  assert.equal(lastApplied.masterVolume, 100);
  assert.equal(lastApplied.footstepsEnabled, false);
});

test('Ballistic strike causes heavier shake than Shahed and smashes at most 1 shelf item per 7-day week', () => {
  const { CS } = loadFullSimSandbox();
  CS.State.startNewGameInSlot('slot_1', 'full');

  assert.equal(CS.Orders.getGameWeek(1), 0);
  assert.equal(CS.Orders.getGameWeek(7), 0);
  assert.equal(CS.Orders.getGameWeek(8), 1);

  const initialCount = CS.State.data.equipment.length;
  assert.ok(initialCount > 10, 'Full start should have plenty of shelf equipment');

  // Strike #1 in Week 1 (Day 2) -> must smash exactly 1 item and shake harder than Shahed (6.5)
  CS.State.data.day = 2;
  const started1 = CS.Orders.triggerBallisticStrike({ warningSec: 0.1 });
  assert.equal(started1, true);
  for (let i = 0; i < 6; i++) CS.Orders.update(0.05);

  const bal1 = CS.State.data.ballistic;
  assert.equal(bal1.phase, 'IMPACT');
  assert.ok(bal1.shakePower >= 12 && bal1.shakePower > 6.5, 'Ballistic shake must be dramatically stronger than Shahed');
  assert.ok(bal1.smashedItemName, 'First ballistic impact of week must smash an equipment item');
  assert.equal(CS.State.data.equipment.length, initialCount - 1, 'Exactly 1 equipment item must be destroyed in Week 1');
  assert.equal(CS.State.data.lastBallisticSmashWeek, 0);

  // Let impact animation finish
  for (let i = 0; i < 120; i++) CS.Orders.update(0.1);
  assert.equal(CS.State.data.ballistic.active, false);

  // Strike #2 still in Week 1 (Day 5) -> strong shake, but 0 additional items smashed
  CS.State.data.day = 5;
  const started2 = CS.Orders.triggerBallisticStrike({ warningSec: 0.1 });
  assert.equal(started2, true);
  for (let i = 0; i < 6; i++) CS.Orders.update(0.05);

  assert.equal(CS.State.data.ballistic.phase, 'IMPACT');
  assert.equal(CS.State.data.ballistic.smashedItemName, null, 'Second ballistic strike in the same week must NOT smash another item');
  assert.equal(CS.State.data.equipment.length, initialCount - 1, 'Inventory count must remain unchanged within same week');

  for (let i = 0; i < 120; i++) CS.Orders.update(0.1);

  // Strike #3 in Week 2 (Day 8) -> allowed to smash 1 item again!
  CS.State.data.day = 8;
  const started3 = CS.Orders.triggerBallisticStrike({ warningSec: 0.1 });
  assert.equal(started3, true);
  for (let i = 0; i < 6; i++) CS.Orders.update(0.05);

  assert.ok(CS.State.data.ballistic.smashedItemName, 'Ballistic strike in Week 2 should smash 1 item again');
  assert.equal(CS.State.data.equipment.length, initialCount - 2);
  assert.equal(CS.State.data.lastBallisticSmashWeek, 1);
});

test('Warehouse life features: Lesha locker night chill, Vitya/Misha phrases, Kolobok Pavilion & FPV, Catering, and Blackout Electrician', () => {
  const root = path.resolve(process.cwd(), 'cinema-rental-sim', 'js');
  const storage = createMemoryStorage();
  const sandbox: Record<string, unknown> = {
    window: {} as Record<string, unknown>,
    localStorage: storage,
    document: { getElementById: () => null, querySelectorAll: () => [], createElement: () => ({}) },
    performance: { now: () => 0 },
    console, Math, Date, setTimeout, clearTimeout,
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
  };
  (sandbox.window as Record<string, unknown>).CinemaSim = {};
  (sandbox.window as Record<string, unknown>).location = { search: '' };
  const ctx = vm.createContext(sandbox);
  const loadJs = (name: string) => {
    vm.runInContext(fs.readFileSync(path.join(root, name), 'utf8'), ctx, { filename: name });
  };
  loadJs('constants.js');
  const CS = (sandbox.window as { CinemaSim: any }).CinemaSim;
  CS.Audio = new Proxy({ isEnabled: () => true }, {
    get(target, prop) { return prop in target ? (target as any)[prop] : () => {}; },
  });
  CS.UI = new Proxy({}, { get: () => () => {} });
  CS.FX = new Proxy({}, { get: () => () => {} });
  loadJs('map.js');
  loadJs('state.js');
  loadJs('orders.js');
  loadJs('npc.js');
  CS.Map.init();
  CS.State.startNewGameInSlot('slot_1', 'full');

  // 1. Vitya exact phrase & Misha teasing Sasha Optik
  assert.equal(CS.NPC.VITYA_RUSLAN_PHRASE, 'При Руслані такої хуйні не було');
  assert.equal(CS.NPC.MISHA_DED_PHRASE, 'Шо ти Дед');
  assert.equal(CS.NPC.triggerVityaRuslan(), true);
  assert.equal(CS.State.getCrewById('vitya').speech, 'При Руслані такої хуйні не було');

  assert.equal(CS.NPC.triggerMishaTeaseAlex(), true);
  assert.ok(CS.State.getCrewById('misha').speech.includes('Шо ти Дед'));
  assert.ok(CS.State.getCrewById('alexander').speech.length > 3);

  // 2. Catering near Pavilion: buy food (spends money) + chat with Olya (earns money)
  const moneyBeforeFood = CS.State.data.money;
  const foodRes = CS.State.buyCateringFood('borsch_pampushky', 'vitya');
  assert.equal(foodRes.ok, true);
  assert.equal(CS.State.data.money, moneyBeforeFood - 380);

  const moneyBeforeChat = CS.State.data.money;
  const chatRes = CS.State.chatWithCateringVendor('vitya');
  assert.equal(chatRes.ok, true);
  assert.ok(chatRes.reward >= 450 && chatRes.reward <= 1200);
  assert.equal(CS.State.data.money, moneyBeforeChat + chatRes.reward);

  // 3. Kolobok FPV drone build + Pavilion mechanic job
  CS.NPC.startKolobokSideJob('fpv');
  for (let i = 0; i < 400; i++) {
    CS.NPC.update(0.1);
    if (CS.State.data.kolobokFpvCount >= 1) break;
  }
  assert.equal(CS.State.data.kolobokFpvCount, 1, 'Kolobok should complete assembling an FPV drone at his workstation');

  const moneyBeforePav = CS.State.data.money;
  CS.NPC.startKolobokSideJob('pavilion');
  for (let i = 0; i < 600; i++) {
    CS.NPC.update(0.1);
    if (CS.State.data.kolobokPavilionJobs >= 1) break;
  }
  assert.equal(CS.State.data.kolobokPavilionJobs, 1, 'Kolobok should complete Pavilion mechanic shift');
  assert.ok(CS.State.data.money >= moneyBeforePav + 1200, 'Kolobok Pavilion job must pay +1200 UAH');

  // 4. Blackout Electrician runs to flip breakers & shouts about ACs, then restores when power returns
  CS.Orders.triggerBlackout();
  assert.equal(CS.State.data.electrician.mode, 'BLACKOUT_RUN');
  assert.ok(CS.State.data.electrician.speech.includes('КОНДИЦИОНЕРЫ'));
  for (let i = 0; i < 500; i++) {
    CS.NPC.update(0.1);
    if (CS.State.data.electrician.breakerStates.breaker_main === 'GEN' &&
        CS.State.data.electrician.breakerStates.breaker_optics === 'GEN' &&
        CS.State.data.electrician.breakerStates.breaker_pavilion === 'GEN') break;
  }
  assert.equal(CS.State.data.electrician.breakerStates.breaker_main, 'GEN');
  assert.equal(CS.State.data.electrician.breakerStates.breaker_pavilion, 'GEN');

  CS.Orders.restorePower();
  assert.equal(CS.State.data.electrician.mode, 'POWER_RESTORE');
  assert.ok(CS.State.data.electrician.speech.includes('СВЕТ ДАЛИ'));
  for (let i = 0; i < 500; i++) {
    CS.NPC.update(0.1);
    if (CS.State.data.electrician.breakerStates.breaker_main === 'GRID' &&
        CS.State.data.electrician.breakerStates.breaker_optics === 'GRID' &&
        CS.State.data.electrician.breakerStates.breaker_pavilion === 'GRID') break;
  }
  assert.equal(CS.State.data.electrician.breakerStates.breaker_main, 'GRID');
  assert.equal(CS.State.data.electrician.breakerStates.breaker_pavilion, 'GRID');

  // 5. Night shift: Lesha automatically walks to locker_bed and chills with movies & beer (no manual play needed)
  CS.State.data.timeMin = CS.DAY_END_MIN;
  CS.Orders.update(0.05);
  assert.equal(CS.State.data.isNightShift, true);
  assert.equal(CS.State.data.nightAutoWatch, true);
  const lesha = CS.State.getCrewById('lesha');
  for (let i = 0; i < 200; i++) {
    CS.NPC.update(0.1);
    if (lesha.isNightChilling) break;
  }
  assert.equal(lesha.isNightChilling, true, 'Lesha must lie down on the locker room bed to watch movies with beer');
  assert.equal(lesha.aiState, 'NIGHT_CHILL');
});

test('I18n supports Ukrainian (uk) and English (en), persists language in settings, and translates menu & game strings', () => {
  const root = path.resolve(process.cwd(), 'cinema-rental-sim', 'js');
  const storage = createMemoryStorage();
  const sandbox: Record<string, unknown> = {
    window: {} as Record<string, unknown>,
    localStorage: storage,
    document: {
      documentElement: { lang: 'uk' },
      title: 'MOVIE SOLUTIONS RENTAL — Симулятор складу кінотехніки',
      getElementById: () => null,
      querySelectorAll: () => [],
      createElement: () => ({}),
    },
    performance: { now: () => 0 },
    console,
    Math,
    Date,
    setTimeout,
    clearTimeout,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  };
  (sandbox.window as Record<string, unknown>).CinemaSim = {};
  (sandbox.window as Record<string, unknown>).location = { search: '' };
  const ctx = vm.createContext(sandbox);
  for (const file of ['constants.js', 'i18n.js', 'state.js', 'menu.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), ctx, { filename: file });
  }
  const CS = (sandbox.window as { CinemaSim: any }).CinemaSim;

  assert.equal(CS.I18n.getLang(), 'uk');
  assert.equal(CS.State.getSettings().language, 'uk');
  assert.equal(CS.I18n.t('Новая игра'), 'Нова гра');
  assert.equal(CS.I18n.t('Настройки'), 'Налаштування');
  assert.equal(CS.I18n.t('День 3 (Вс)'), 'День 3 (Нд)');
  assert.equal(CS.I18n.t('ОТКЛЮЧАЙТЕ КОНДИЦИОНЕРЫ! МЫ НА ГЕНЕРАТОРЕ!'), 'ВИМИКАЙТЕ КОНДИЦІОНЕРИ! МИ НА ГЕНЕРАТОРІ!');

  CS.State.saveSettings({ language: 'en' });
  assert.equal(CS.I18n.getLang(), 'en');
  assert.equal(CS.State.getSettings().language, 'en');
  assert.equal(CS.I18n.t('Новая игра'), 'New Game');
  assert.equal(CS.I18n.t('Настройки'), 'Settings');
  assert.equal(CS.I18n.t('День 3 (Вс)'), 'Day 3 (Sun)');
  assert.equal(CS.I18n.t('ОТКЛЮЧАЙТЕ КОНДИЦИОНЕРЫ! МЫ НА ГЕНЕРАТОРЕ!'), 'TURN OFF THE AC UNITS! WE ARE ON GENERATOR POWER!');

  const enItems = CS.Menu.getMenuItems('TITLE', false, null);
  assert.equal(enItems[0].label, 'New Game');
  assert.equal(enItems.find((i: any) => i.id === 'settings').label, 'Settings');

  CS.State.saveSettings({ language: 'uk' });
  const ukItems = CS.Menu.getMenuItems('TITLE', false, null);
  assert.equal(ukItems[0].label, 'Нова гра');
  assert.equal(ukItems.find((i: any) => i.id === 'settings').label, 'Налаштування');
});

test('Misha (Перевозчик) picks up Kuzmenko order equipment from Krasnozhon sales_rack, pays money, and clears kuzmenkoOrder even after path clear', () => {
  const root = path.resolve(process.cwd(), 'cinema-rental-sim', 'js');
  const storage = createMemoryStorage();
  const sandbox: Record<string, unknown> = {
    window: {} as Record<string, unknown>,
    localStorage: storage,
    document: { getElementById: () => null, querySelectorAll: () => [], createElement: () => ({}) },
    performance: { now: () => 0 },
    console, Math, Date, setTimeout, clearTimeout,
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
  };
  (sandbox.window as Record<string, unknown>).CinemaSim = {};
  (sandbox.window as Record<string, unknown>).location = { search: '' };
  const ctx = vm.createContext(sandbox);
  const loadJs = (name: string) => {
    vm.runInContext(fs.readFileSync(path.join(root, name), 'utf8'), ctx, { filename: name });
  };
  loadJs('constants.js');
  const CS = (sandbox.window as { CinemaSim: any }).CinemaSim;
  CS.Audio = new Proxy({ isEnabled: () => true }, {
    get(target, prop) { return prop in target ? (target as any)[prop] : () => {}; },
  });
  CS.UI = new Proxy({}, { get: () => () => {} });
  CS.FX = new Proxy({}, { get: () => () => {} });
  loadJs('map.js');
  loadJs('state.js');
  loadJs('orders.js');
  loadJs('npc.js');
  CS.Map.init();
  CS.State.startNewGameInSlot('slot_1', 'full');
  const s = CS.State.data;

  // Pick a real piece of equipment and place it onto Krasnozhon's sales_rack
  const eq = s.equipment.find((e: any) => e.catalogId === 'cam_fx6' || e.category === 'CAMERA') || s.equipment[0];
  assert.ok(eq, 'Should have equipment on warehouse');
  eq.status = CS.STATUS.FOR_SALE;
  eq.stationId = 'sales_rack';
  eq.prepped = true;
  eq.defects = [];
  eq.hiddenDefects = [];
  eq.inspectedReturn = true;

  // Active Kuzmenko order matching this item
  s.kuzmenkoOrder = {
    catalogId: eq.catalogId,
    name: eq.name,
    shortName: eq.shortName,
    salePrice: 123456,
    timeLeft: 180,
    totalTime: 180,
  };

  const moneyBefore = s.money;
  assert.equal(s.salesBuyer.name, 'Миша (Перевозчик)');
  assert.equal(CS.NPC.dispatchMishaSalesPickup(true), true);

  // Advance until Misha arrives, clear his path mid-walk (simulating save/load), and verify he recovers and completes pickup!
  let clearedMidWalk = false;
  let pickedUp = false;
  for (let i = 0; i < 400; i++) {
    CS.NPC.update(0.1);
    if (!clearedMidWalk && s.salesBuyer.aiState === 'ARRIVING' && s.salesBuyer.path.length > 2) {
      s.salesBuyer.path = [];
      clearedMidWalk = true;
    }
    if (!CS.State.getEquipmentById(eq.id) && s.kuzmenkoOrder === null) {
      pickedUp = true;
      break;
    }
  }

  assert.equal(clearedMidWalk, true, 'Misha should have entered ARRIVING state with a path');
  assert.equal(pickedUp, true, 'Misha (Перевозчик) must pick up the item from sales_rack and complete kuzmenkoOrder');
  assert.ok(s.money > moneyBefore, 'Completing Kuzmenko sales_rack pickup must credit money');
  assert.equal(s.salesBuyer.aiState, 'LEAVING', 'Misha should leave carrying the equipment after pickup');
  assert.equal(s.salesBuyer.carryingSpriteId, eq.catalogId, 'Misha should visibly carry the picked-up equipment');

  // Verify non-functional robot-like indoor warehouse clutter props are removed from renderer.js
  const rendererSrc = fs.readFileSync(path.resolve(process.cwd(), 'cinema-rental-sim', 'js', 'renderer.js'), 'utf8');
  assert.equal(rendererSrc.includes('decor_pelican_stack'), false, 'Non-functional decor_pelican_stack should be removed');
  assert.equal(rendererSrc.includes('decor_water_cooler'), false, 'Non-functional decor_water_cooler should be removed');
  assert.equal(rendererSrc.includes('decor_cable_spool'), false, 'Non-functional decor_cable_spool should be removed');
  assert.equal(rendererSrc.includes('decor_gaffer_rack'), false, 'Non-functional decor_gaffer_rack should be removed');
});

test('Krasnozhon desk label, complete Washer removal, Pavilion-only 1AC Clip mode, and expanded Staff Upgrades', () => {
  const root = path.resolve(process.cwd(), 'cinema-rental-sim', 'js');

  // 1. Krasnozhon desk label omits "(КУЗЬМЕНКО)"
  const rendererSrc = fs.readFileSync(path.join(root, 'renderer.js'), 'utf8');
  assert.equal(rendererSrc.includes('КРАСНОЖОН (КУЗЬМЕНКО)'), false, 'Krasnozhon desk must not mention Kuzmenko');
  assert.ok(rendererSrc.includes("'КРАСНОЖОН'"), 'Krasnozhon desk label should be simply КРАСНОЖОН');

  // 2. Washer (Мойщик / CS.Career) is completely removed
  assert.equal(fs.existsSync(path.join(root, 'career.js')), false, 'career.js must be deleted');
  const htmlSrc = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  assert.equal(htmlSrc.includes('career.js'), false, 'index.html must not load career.js');
  assert.equal(htmlSrc.includes('panel-career'), false, 'index.html must not contain #panel-career');
  for (const fname of ['ui.js', 'player.js', 'renderer.js', 'npc.js', 'orders.js', 'menu.js']) {
    const src = fs.readFileSync(path.join(root, fname), 'utf8');
    assert.equal(src.includes('CS.Career'), false, `${fname} must not reference CS.Career`);
  }

  // 3. Load sandbox with mode1ac.js to verify Pavilion-only restriction and Staff Upgrades
  const storage = createMemoryStorage();
  const sandbox: Record<string, unknown> = {
    window: {} as Record<string, unknown>,
    localStorage: storage,
    document: { getElementById: () => null, querySelectorAll: () => [], createElement: () => ({}) },
    performance: { now: () => 0 },
    console, Math, Date, setTimeout, clearTimeout,
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
  };
  (sandbox.window as Record<string, unknown>).CinemaSim = {};
  (sandbox.window as Record<string, unknown>).location = { search: '' };
  const ctx = vm.createContext(sandbox);
  const loadJs = (name: string) => {
    vm.runInContext(fs.readFileSync(path.join(root, name), 'utf8'), ctx, { filename: name });
  };
  loadJs('constants.js');
  const CS = (sandbox.window as { CinemaSim: any }).CinemaSim;
  CS.Audio = new Proxy({ isEnabled: () => true }, {
    get(target, prop) { return prop in target ? (target as any)[prop] : () => {}; },
  });
  let lastToast = '';
  CS.UI = new Proxy({ toast: (msg: string) => { lastToast = msg; } }, {
    get(target, prop) { return prop in target ? (target as any)[prop] : () => {}; },
  });
  CS.FX = new Proxy({}, { get: () => () => {} });
  loadJs('map.js');
  loadJs('state.js');
  loadJs('orders.js');
  loadJs('mode1ac.js');
  CS.Map.init();
  CS.State.startNewGameInSlot('slot_1', 'full');

  // 3a. Outside Pavilion (central logistics hub tx=35, ty=16) -> 1AC Clip mode MUST NOT activate
  const actor = CS.State.getActiveActor();
  actor.x = 35 * CS.TILE_SIZE;
  actor.y = 16 * CS.TILE_SIZE;
  assert.equal(CS.Mode1AC.isInPavilion(actor), false);
  assert.equal(CS.Mode1AC.enter(), false, '1AC Clip mode must refuse activation outside the Pavilion');
  assert.equal(CS.Mode1AC.isActive(), false);
  assert.ok(lastToast.includes('Павильоне'), 'Refusal toast should guide player to the Pavilion');

  // 3b. Inside Pavilion (tx=14, ty=29) -> 1AC Clip mode activates cleanly
  actor.x = 14 * CS.TILE_SIZE;
  actor.y = 29 * CS.TILE_SIZE;
  assert.equal(CS.Mode1AC.isInPavilion(actor), true);
  assert.equal(CS.Mode1AC.enter(), true, '1AC Clip mode must activate when inside the Pavilion');
  assert.equal(CS.Mode1AC.isActive(), true);
  CS.Mode1AC.exit(false);
  assert.equal(CS.Mode1AC.isActive(), false);

  // 4. Expanded Staff Upgrades: Lv. 5 + Personal Specializations + 6 Team Training Programs
  CS.State.data.money = 1000000;
  assert.equal(CS.State.getCrewMaxLevel(), 5);

  // Lv. 1 cannot pick specialization yet
  assert.equal(CS.State.setCrewSpec('anton', 'express').ok, false);

  // Upgrade Anton from Lv.1 to Lv.5
  for (let targetLv = 2; targetLv <= 5; targetLv++) {
    const res = CS.State.upgradeCrew('anton');
    assert.equal(res.ok, true, `Should upgrade Anton to Lv.${targetLv}`);
    assert.equal(res.level, targetLv);
  }
  assert.equal(CS.State.getCrewUpgradeLevel('anton'), 5);
  assert.equal(CS.State.upgradeCrew('anton').ok, false, 'Cannot upgrade beyond Lv.5');

  // Switch Anton specialization from 'vip_tips' to 'express' and verify speed boost
  assert.equal(CS.State.setCrewSpec('anton', 'vip_tips').ok, true);
  const spdWithVipTips = CS.State.getCrewSpeedMult('anton');
  assert.equal(CS.State.setCrewSpec('anton', 'express').ok, true);
  assert.equal(CS.State.getCrewSpec('anton'), 'express');
  assert.ok(CS.State.getCrewSpeedMult('anton') > spdWithVipTips, 'Express specialization must boost Anton speed');

  // Hire a warehouse worker so daily payroll is non-zero, then test team-wide training programs
  CS.State.hireStaff('PICKER');
  const spdBeforeTraining = CS.State.getCrewSpeedMult('kolobok');
  const workBeforeTraining = CS.State.getCrewWorkMult('kolobok');
  const payrollBefore = CS.State.getDailyPayroll();
  assert.ok(payrollBefore > 0, 'Payroll should be positive with hired staff');

  assert.equal(CS.State.upgradeStaffTraining('staff_boots').ok, true);
  assert.equal(CS.State.upgradeStaffTraining('staff_tools').ok, true);
  assert.equal(CS.State.upgradeStaffTraining('staff_morale').ok, true);

  assert.ok(CS.State.getCrewSpeedMult('kolobok') > spdBeforeTraining, 'staff_boots must boost movement speed team-wide');
  assert.ok(CS.State.getCrewWorkMult('kolobok') > workBeforeTraining, 'staff_tools must boost work speed team-wide');
  assert.ok(CS.State.getDailyPayroll() < payrollBefore, 'staff_morale must reduce daily payroll');
});





