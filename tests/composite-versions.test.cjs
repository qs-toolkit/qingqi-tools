const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { checkCollection } = require('../tools/composite.cjs');

const base = path.resolve(__dirname, '../collections/composite');
const readIndex = name => JSON.parse(fs.readFileSync(path.join(base, name), 'utf8'));

function selectVersion(index, id, host) {
  const pack = index.packs.find(row => row.id === id);
  return Math.max(...pack.releases.filter(release => release.minAppVersionCode <= host &&
    (release.maxAppVersionCode === undefined || release.maxAppVersionCode >= host)).map(release => release.version));
}

test('modern subscriptions use one signed catalog and preserve compatible package releases', () => {
  assert.equal(fs.existsSync(path.join(base, 'v1')), false);
  assert.equal(checkCollection(base).packages, 14);
  const index = readIndex('index.json');
  assert.equal(selectVersion(index, 'quietstart.harmony-star-assistant', 130047), 13);
  assert.equal(selectVersion(index, 'quietstart.music-free-member-install', 130046), 6);
  assert.equal(selectVersion(index, 'quietstart.music-free-member-install', 130047), 8);
  assert.equal(selectVersion(index, 'quietstart.taobao-taojinbi-earn', 130049), 7);
  assert.equal(selectVersion(index, 'quietstart.taobao-taojinbi-earn', 130050), 12);
});

test('historical release addresses and their original signatures stay readable', () => {
  const archive = readIndex('index-legacy.json');
  const current = readIndex('index.json');
  assert.equal(checkCollection(base, 'index-legacy.json').releases, 125);
  const oldMusic = archive.packs.find(row => row.id === 'quietstart.music-free-member-install').releases.find(row => row.version === 8);
  const newMusic = current.packs.find(row => row.id === 'quietstart.music-free-member-install').releases.find(row => row.version === 8);
  assert.notEqual(newMusic.sha256, oldMusic.sha256);
  assert.equal(newMusic.url, 'packs/quietstart.music-free-member-install/8-' + newMusic.sha256 + '.json');
});
