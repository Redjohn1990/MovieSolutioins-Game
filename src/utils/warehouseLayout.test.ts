import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadWarehouseSandbox() {
  const root = path.resolve(process.cwd(), 'cinema-rental-sim', 'js');
  const sandbox: Record<string, unknown> = {
    window: {} as Record<string, unknown>,
    console,
    Math,
    Date,
    setTimeout,
    clearTimeout,
  };
  (sandbox.window as Record<string, unknown>).CinemaSim = {};
  const ctx = vm.createContext(sandbox);

  const constantsSrc = fs.readFileSync(path.join(root, 'constants.js'), 'utf8');
  const mapSrc = fs.readFileSync(path.join(root, 'map.js'), 'utf8');
  vm.runInContext(constantsSrc, ctx, { filename: 'constants.js' });
  vm.runInContext(mapSrc, ctx, { filename: 'map.js' });

  const CS = (sandbox.window as { CinemaSim: any }).CinemaSim;

  // Enable ALL upgrades, ALL 10 crew upgrades at Lv 5, and ALL extra warehouses for worst-case collision testing
  const allCrewUpgrades: Record<string, number> = {};
  for (const c of CS.CREW_ROSTER) allCrewUpgrades[c.id] = 5;

  CS.State = {
    data: {
      startMode: 'full',
      upgrades: {
        warehouse_expansion: true,
        fast_chargers: true,
        printer_3d: true,
        auto_gen: true,
        patriot_robot: true,
        solar_roof: true,
        vip_lounge: true,
        patriot_brand_sign: true,
        crew_coffee: true,
      },
      unlockedWarehouses: { wh4: true, wh5: true, wh6: true },
      crewUpgrades: allCrewUpgrades,
    },
    getCrewUpgradeLevel: (id: string) => allCrewUpgrades[id] || 1,
    isStationTypeLockedByScratch: () => false,
  };

  if (typeof CS.Map.init === 'function') CS.Map.init();
  CS.Map.rebuildSolid();
  return CS;
}

test('Warehouse dimensions are redesigned ergonomic 72x44 Hub-and-Spoke', () => {
  const CS = loadWarehouseSandbox();
  assert.equal(CS.MAP_W, 72);
  assert.equal(CS.MAP_H, 44);
  assert.equal(CS.Map.W, 72);
  assert.equal(CS.Map.H, 44);
});

test('Zero solid station overlaps and zero stations placed inside structural walls (with all upgrades + 10 gadgets visible)', () => {
  const CS = loadWarehouseSandbox();
  const occupied = new Map<string, string>();
  const FLOOR = CS.FLOOR;

  for (const st of CS.Map.stations) {
    assert.ok(CS.Map.isStationVisible(st, CS.State.data.upgrades), `Station ${st.id} should be visible when all upgrades unlocked`);
    for (let sy = st.ty; sy < st.ty + st.th; sy++) {
      for (let sx = st.tx; sx < st.tx + st.tw; sx++) {
        assert.ok(sx >= 1 && sx < CS.Map.W - 1 && sy >= 2 && sy < CS.Map.H - 1, `Station ${st.id} tile (${sx},${sy}) out of interior bounds`);
        const fl = CS.Map.tiles[sy][sx];
        assert.notEqual(fl, FLOOR.WALL_TOP, `Station ${st.id} overlaps WALL_TOP at (${sx},${sy})`);
        if (st.id !== 'upgrade_patriot_brand_sign') {
          assert.notEqual(fl, FLOOR.WALL_MID, `Station ${st.id} overlaps WALL_MID at (${sx},${sy})`);
        }
        if (st.solid) {
          const key = `${sx},${sy}`;
          assert.equal(occupied.has(key), false, `Solid overlap at (${sx},${sy}) between ${occupied.get(key)} and ${st.id}`);
          occupied.set(key, st.id);
        }
      }
    }
  }
});

test('Every station interact tile is walkable and BFS-reachable from central logistics hub (35,16)', () => {
  const CS = loadWarehouseSandbox();
  const startTx = 35;
  const startTy = 16;
  assert.equal(CS.Map.solid[startTy][startTx], false, 'Central hub spawn (35,16) must be walkable');

  // BFS across walkable tiles
  const visited = new Set<string>();
  const queue: Array<[number, number]> = [[startTx, startTy]];
  visited.add(`${startTx},${startTy}`);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (queue.length > 0) {
    const [cx, cy] = queue.shift()!;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || nx >= CS.Map.W || ny < 0 || ny >= CS.Map.H) continue;
      const key = `${nx},${ny}`;
      if (visited.has(key) || CS.Map.solid[ny][nx]) continue;
      visited.add(key);
      queue.push([nx, ny]);
    }
  }

  for (const st of CS.Map.stations) {
    assert.equal(
      CS.Map.solid[st.interactTy][st.interactTx],
      false,
      `Station ${st.id} interact tile (${st.interactTx},${st.interactTy}) is blocked!`
    );
    assert.ok(
      visited.has(`${st.interactTx},${st.interactTy}`),
      `Station ${st.id} interact tile (${st.interactTx},${st.interactTy}) is unreachable from central hub!`
    );
  }
});

test('All crew spawns and celebrity spawns are in-bounds and walkable', () => {
  const CS = loadWarehouseSandbox();
  for (const c of CS.CREW_ROSTER) {
    assert.ok(c.spawnTx >= 1 && c.spawnTx < CS.Map.W - 1, `Crew ${c.id} spawnTx out of bounds`);
    assert.ok(c.spawnTy >= 2 && c.spawnTy < CS.Map.H - 1, `Crew ${c.id} spawnTy out of bounds`);
    assert.equal(CS.Map.solid[c.spawnTy][c.spawnTx], false, `Crew ${c.id} spawns inside solid tile (${c.spawnTx},${c.spawnTy})`);
  }
  for (const cel of CS.CELEBRITIES) {
    assert.equal(CS.Map.solid[cel.ty][cel.tx], false, `Celebrity ${cel.id} spawns inside solid tile (${cel.tx},${cel.ty})`);
  }
});

test('Ergonomic U-Flow walk distances beat sprawling layout thresholds', () => {
  const CS = loadWarehouseSandbox();
  const dist = (idA: string, idB: string) => {
    const a = CS.Map.getStation(idA);
    const b = CS.Map.getStation(idB);
    assert.ok(a && b, `Missing station ${idA} or ${idB}`);
    const p = CS.Map.findPath(a.interactTx, a.interactTy, b.interactTx, b.interactTy);
    assert.ok(p.length > 0, `No path between ${idA} and ${idB}`);
    return p.length;
  };

  const lensToOptics = dist('rack_lenses_2', 'service_optics');
  const returnToPrep = dist('dock_return_1', 'prep_4');
  const prepToDispatch = dist('prep_5', 'dock_dispatch');
  const proDropToElectronics = dist('pro_drop', 'service_electronics');

  assert.ok(lensToOptics <= 12, `Lens->Optics too far: ${lensToOptics} tiles`);
  assert.ok(returnToPrep <= 20, `Return->Prep too far: ${returnToPrep} tiles`);
  assert.ok(prepToDispatch <= 14, `Prep->Dispatch too far: ${prepToDispatch} tiles`);
  assert.ok(proDropToElectronics <= 16, `ProDrop->Electronics too far: ${proDropToElectronics} tiles`);
});

test('Staff upgrade tiers (Lv 1-5), team training programs, hero specs, and all 10 interactive Crew Gadgets have complete valid definitions', () => {
  const CS = loadWarehouseSandbox();
  assert.equal(CS.CREW_UPGRADE_TIERS.length, 5);
  for (let i = 0; i < CS.CREW_UPGRADE_TIERS.length; i++) {
    const curr = CS.CREW_UPGRADE_TIERS[i];
    assert.ok(typeof curr.title === 'string' && curr.title.length > 0, `Tier ${curr.level} missing title`);
    assert.ok(typeof curr.name === 'string' && curr.name.length > 0, `Tier ${curr.level} missing name`);
    assert.ok(typeof curr.visualDesc === 'string' && curr.visualDesc.length > 0, `Tier ${curr.level} missing visualDesc`);
    if (i > 0) {
      const prev = CS.CREW_UPGRADE_TIERS[i - 1];
      assert.ok(curr.cost > prev.cost, `Tier ${curr.level} cost should increase`);
      assert.ok(curr.speedMult > prev.speedMult, `Tier ${curr.level} speedMult should increase`);
      assert.ok(curr.workMult > prev.workMult, `Tier ${curr.level} workMult should increase`);
    }
  }

  for (const c of CS.CREW_ROSTER) {
    const gDef = CS.CREW_GADGETS[c.id];
    assert.ok(gDef, `Missing CREW_GADGETS entry for crew ${c.id}`);
    assert.ok(typeof gDef.icon === 'string' && gDef.icon.length > 0, `Gadget ${c.id} missing icon`);
    assert.ok(typeof gDef.name === 'string' && gDef.name.length > 0, `Gadget ${c.id} missing name`);
    assert.ok(typeof gDef.shortName === 'string' && gDef.shortName.length > 0, `Gadget ${c.id} missing shortName`);
    assert.ok(typeof gDef.actionLabel === 'string' && gDef.actionLabel.length > 0, `Gadget ${c.id} missing actionLabel`);
    assert.ok(typeof gDef.effectDesc === 'string' && gDef.effectDesc.length > 0, `Gadget ${c.id} missing effectDesc`);
    assert.ok(typeof gDef.visualNote === 'string' && gDef.visualNote.length > 0, `Gadget ${c.id} missing visualNote`);
    assert.ok(typeof gDef.cooldown === 'number' && gDef.cooldown > 0, `Gadget ${c.id} invalid cooldown`);
    const st = CS.Map.getStation(gDef.stationId);
    assert.ok(st, `Missing map station ${gDef.stationId} for crew ${c.id}`);
    assert.equal(st.type, 'CREW_GADGET');
    assert.equal(st.crewId, c.id);
    const specs = CS.CREW_SPECIALIZATIONS[c.id];
    assert.ok(Array.isArray(specs) && specs.length === 2, `Crew ${c.id} must have 2 specializations`);
  }
  assert.ok(Array.isArray(CS.STAFF_TRAINING_UPGRADES) && CS.STAFF_TRAINING_UPGRADES.length === 6, 'Should define 6 team training upgrades');
  for (const upg of CS.STAFF_TRAINING_UPGRADES) {
    assert.equal(upg.costs.length, 3, `Training ${upg.id} must have 3 cost tiers`);
    assert.equal(upg.values.length, 3, `Training ${upg.id} must have 3 value tiers`);
  }
});
