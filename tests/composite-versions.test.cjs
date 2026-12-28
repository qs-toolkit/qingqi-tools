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
  assert.equal(checkCollection(base).packages, 16);
  const index = readIndex('index.json');
  assert.equal(selectVersion(index, 'quietstart.screenshot-frame', 130046), 1);
  assert.equal(selectVersion(index, 'quietstart.harmony-star-assistant', 130047), 73);
  assert.equal(selectVersion(index, 'quietstart.music-free-member-install', 130046), 6);
  assert.equal(selectVersion(index, 'quietstart.music-free-member-install', 130047), 8);
  assert.equal(selectVersion(index, 'quietstart.taobao-taojinbi-earn', 130049), 7);
  assert.equal(selectVersion(index, 'quietstart.taobao-taojinbi-earn', 130050), 20);
  assert.equal(selectVersion(index, 'quietstart.movie-free-member-install', 1320053), 5);
  assert.equal(selectVersion(index, 'quietstart.movie-free-member-install', 1320054), 12);
  assert.equal(selectVersion(index, 'quietstart.qishui-membership-rewards', 129247), 6);
  assert.equal(selectVersion(index, 'quietstart.wechat-assist', 1320154), 2);
  assert.equal(selectVersion(index, 'quietstart.wechat-assist', 1320155), 3);
  assert.equal(selectVersion(index, 'quietstart.wechat-assist', 1330001), 3);
  assert.equal(selectVersion(index, 'quietstart.wechat-assist', 1340155), 3);
  assert.equal(selectVersion(index, 'quietstart.wechat-assist', 1340156), 4);
  assert.equal(selectVersion(index, 'quietstart.wechat-assist', 1350001), 4);
});

test('publisher rotation keeps the previous signed releases reproducible', () => {
  const catalog = readIndex('index.json');
  const releases = new Map([
    ['quietstart.harmony-star-assistant', [73, 13]],
    ['quietstart.movie-free-member-install', [12, 5]],
    ['quietstart.qishui-membership-rewards', [6, 5]],
    ['quietstart.taobao-taojinbi-earn', [20, 12]]
  ]);
  const fingerprints = new Set();
  const publicKey = release => {
    const envelope = JSON.parse(fs.readFileSync(path.join(base, release.url), 'utf8'));
    return JSON.parse(envelope.files.find(file => file.path === 'signature.json').text).publicKey;
  };
  for (const [id, [current, previous]] of releases) {
    const pack = catalog.packs.find(row => row.id === id);
    const newKey = publicKey(pack.releases.find(row => row.version === current));
    const previousKey = publicKey(pack.releases.find(row => row.version === previous));
    assert.notEqual(newKey, previousKey, id);
    fingerprints.add(newKey);
  }
  assert.equal(fingerprints.size, 1);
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
