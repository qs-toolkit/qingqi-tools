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
const scriptURL = 'data:text/javascript;base64,' + Buffer.from(files['main.mjs'] + '\n//# sourceURL=star-assistant-release.mjs').toString('base64');
const flowers = ['黄色向日葵', '彩色向日葵', '白色初心蕊'];
const points = [[.28, .87], [.43, .87], [.57, .87]];
const defaults = Object.fromEntries(JSON.parse(files['config.json']).fields.map(field => [field.key, field.default]));
const spec = { cropNames: flowers, homeGrid: [.59, .55, .10, .022, -.10, .022], homeAnchorPoint: [.14, .12], rows: 6, columns: 4, idleCheckMs: 60_000 };

for (const [label, planting, order, visible, expected] of [
  ['oldest unfinished flower', 'old-first', '', 3, 0],
  ['newest unfinished flower', 'new-first', '', 3, 2],
  ['confirmed order flower before preference', 'new-first', flowers[1], 3, 1],
  ['only unlocked flower with zero in inventory', 'new-first', '', 1, 0]
]) {
  test('published Star Assistant drags the seed for the ' + label, async () => {
    const { createGardenActor } = await import(scriptURL);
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
    worker.current = 0;
    worker.ledger.observe(0, 'empty', '', 0, now);
    worker.groundFit = { origin: [.59, .55], scale: [1, 1] };
    worker.calibrate = () => true;
    worker.prepareHomeTool = async () => true;
    worker.homeSweepAnchor = () => 0;
    const { GardenFrame } = runtime.load('worker/GardenAssistantWorker');
    const frame = Object.assign(new GardenFrame(), { at: now, lines: [] });
    worker.flowerSlots = () => flowers.slice(0, visible).map((crop, i) => ({
      crop, point: points[i], dragPoint: points[i], liftPoint: [points[i][0], .75],
      owned: 0, labelled: true, pixels: Array(75).fill(i * 40)
    }));
    const drags = [];
    worker.dragAcross = async (_driver, _frame, _bundle, route) => { drags.push(route); return true; };
    assert.equal(await worker.plantSelected({ injectMultiPointerAction() {} }, frame, '/pack', bundle, spec, () => true, true), 'plant');
    assert.equal(drags.length, 1);
    assert.deepEqual(drags[0][0], points[expected]);
  });
}
