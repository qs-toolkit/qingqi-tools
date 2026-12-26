'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const collection = path.resolve(__dirname, '../collections/composite');
const id = 'quietstart.harmony-star-assistant';
const index = JSON.parse(fs.readFileSync(path.join(collection, 'index.json'), 'utf8'));
const latest = index.packs.find(pack => pack.id === id).releases[0];
const release = JSON.parse(fs.readFileSync(path.join(collection, latest.url), 'utf8'));
const files = Object.fromEntries(release.files.map(file => [file.path, file.text]));
const bundle = JSON.parse(files['manifest.json']).targets.bundles[0];
const scriptURL = 'data:text/javascript;base64,' + Buffer.from(files['main.mjs'] + '\nexport const spec = s.garden;\n//# sourceURL=star-assistant-release.mjs').toString('base64');
const flowers = ['黄色向日葵', '彩色向日葵', '白色初心蕊'];
const points = [[.28, .87], [.43, .87], [.57, .87]];
const defaults = Object.fromEntries(JSON.parse(files['config.json']).fields.map(field => [field.key, field.default]));


for (const [label, planting, order, visible, expected] of [
  ['oldest unfinished flower', 'old-first', '', 3, 0],
  ['newest unfinished flower', 'new-first', '', 3, 2],
  ['confirmed order flower before preference', 'new-first', flowers[1], 3, 1],
  ['only unlocked flower with zero in inventory', 'new-first', '', 1, 0]
]) {
  test('published Star Assistant drags the seed for the ' + label, async () => {
    const { createGardenActor, spec } = await import(scriptURL);
    const settings = { values: { ...defaults, activityMode: 'plant-only', planting } };
    const now = Date.now();
    const actor = createGardenActor({ actor: { async call({ operation }) {
      if (operation === 'context.read') return { config: settings, presentation: {}, foreground: {} };
      if (operation === 'settings.read') return settings;
      if (operation === 'input.sequence') return { nextSequence: 0 };
      return undefined;
    } } });
    const { worker, runtime } = actor;
    await actor.ports.refresh();
    worker.key = id;
    worker.readControls('/pack', spec);
    assert.equal(worker.preferences.planting, planting);
    worker.ledger.flowerNames = flowers.slice(0, visible);
    worker.ledger.flowerCatalogAt = now;
    worker.startupCatalogPending = false;
    worker.startupMasteryPending = false;
    worker.masteryObservedCrops = flowers.slice(0, visible);
    worker.ledger.flowerNames.forEach(crop => worker.ledger.rememberMastery(crop, 0, 90, now, '1阶'));
    worker.orderFlower = order;
    const cells = new Map(Array.from({ length: 24 }, (_, id) => {
      const center = worker.plot(spec, id);
      worker.ledger.observe(id, 'empty', '', 0, now);
      return [id, { point: center, center, surface: 'soil' }];
    }));
    worker.homeDragGrid = () => cells;
    const { GardenFrame } = runtime.load('worker/GardenAssistantWorker');
    const frame = Object.assign(new GardenFrame(), {
      at: now, sampledAt: now, width: 900, height: 1800, lines: [],
      box: { left: 0, top: 0, right: 900, bottom: 1800 }, selectedPlot: () => 23
    });
    worker.flowerSlots = () => flowers.slice(0, visible).map((crop, i) => ({
      crop, point: points[i], dragPoint: points[i], liftPoint: [points[i][0], .75],
      owned: 0, labelled: true, pixels: Array(75).fill(i * 40)
    }));
    const drags = [];
    worker.dragAcross = async (_driver, _frame, _bundle, route) => { drags.push(route); return true; };
    assert.equal(await worker.directHome({ injectMultiPointerAction() {} }, frame, '/pack', bundle, spec, () => true), 'plant');
    assert.equal(drags.length, 1);
    assert.deepEqual(drags[0][0], points[expected]);
  });
}
