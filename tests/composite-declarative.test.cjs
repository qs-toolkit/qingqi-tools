const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { checkCollection } = require('../tools/composite.cjs');
const base = path.resolve(__dirname, '../collections/composite');
const currentIndex = JSON.parse(fs.readFileSync(path.join(base, 'index.json'), 'utf8'));
const entry = currentIndex.packs.find(p => p.id === 'quietstart.splash-skip');
const source = JSON.parse(fs.readFileSync(path.join(base, entry.releases[0].url), 'utf8'));
function fixture(t, edit) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'quietstart-collection-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const envelope = structuredClone(source), pack = structuredClone(entry);
  edit?.(envelope, pack);
  const text = JSON.stringify(envelope);
  pack.releases[0].sha256 = crypto.createHash('sha256').update(text).digest('hex');
  const file = path.join(folder, pack.releases[0].url);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text);
  fs.writeFileSync(path.join(folder, 'index.json'), JSON.stringify({ schema: 2, packs: [pack] }));
  return folder;
}
test('signed declarative package is admitted without placeholder JavaScript', t => {
  assert.equal(source.files.some(f => f.path.endsWith('.mjs')), false);
  assert.equal(checkCollection(fixture(t)).packages, 1);
  assert.equal(checkCollection(base).packages, currentIndex.packs.length);
});
test('splash V9 retains the V8 signer and recognizes motion-based landing prompts', () => {
  const previous = JSON.parse(fs.readFileSync(path.join(base, 'packs/quietstart.splash-ad/7.json'), 'utf8'));
  const field = (envelope, name) => JSON.parse(envelope.files.find(row => row.path === name).text);
  const priorSigner = field(previous, 'signature.json'), nextSigner = field(source, 'signature.json');
  assert.notEqual(priorSigner.publicKey, nextSigner.publicKey);
  const v8 = JSON.parse(fs.readFileSync(path.join(base, 'packs/quietstart.splash-skip/8.json'), 'utf8'));
  assert.equal(nextSigner.publicKey, field(v8, 'signature.json').publicKey);
  assert.deepEqual(field(source, 'manifest.json'), { ...field(v8, 'manifest.json'), version: 9 });
  const evidence = field(source, 'rules.json').steps[0].need.evidence;
  const motion = text => evidence.shake.some(pattern => new RegExp(pattern).test(text));
  for (const action of ['前倾', '后倾', '倾斜', '翻转']) {
    assert.ok(motion(action + '手机跳转至天猫'));
    assert.ok(motion('手机' + action + '，查看详情'));
    assert.ok(!motion(action + '手机'));
    assert.ok(!motion(action + '手机打开手电筒'));
  }
  assert.ok(evidence.jump.some(pattern => new RegExp(pattern).test('跳转至天猫')));
  const rules = field(source, 'rules.json'), manifest = field(source, 'manifest.json');
  assert.equal(manifest.entries.rules, 'rules.json');
  assert.equal(manifest.publisher.keyId, nextSigner.keyId);
  assert.deepEqual(manifest.requires, field(previous, 'manifest.json').requires);
  assert.equal(rules.when.windowMs, 6000);
  assert.equal(rules.executionPolicy.verifyAfterInput, false);
  assert.equal(rules.executionPolicy.idleBudget.legacyImport, undefined);
  assert.ok(rules.steps.some(step => step.need?.evidence?.text?.includes('互动广告')));
  for (const name of ['index.json', 'index-legacy.json']) {
    const index = JSON.parse(fs.readFileSync(path.join(base, name), 'utf8'));
    assert.equal(index.packs.some(row => row.id === 'quietstart.splash-ad'), false);
    assert.deepEqual(index.packs.filter(row => row.id === entry.id), [entry]);
  }
});
test('changed rule bytes fail even when outer collection digest is updated', t => {
  const folder = fixture(t, envelope => { envelope.files.find(f => f.path === 'rules.json').text += ' '; });
  assert.throws(() => checkCollection(folder), /signed-payload-digest-mismatch/);
});
test('declarative carrier rejects undeclared script payloads and entry points', t => {
  const extra = fixture(t, envelope => { envelope.files.push({ path: 'main.mjs', text: 'export function onEvent(){}' }); });
  assert.throws(() => checkCollection(extra), /unexpected-payload-set/);
  const entry = fixture(t, envelope => {
    const row = envelope.files.find(f => f.path === 'manifest.json'), manifest = JSON.parse(row.text);
    manifest.entries.script = 'main.mjs'; row.text = JSON.stringify(manifest);
  });
  assert.throws(() => checkCollection(entry), /invalid-declarative-entries/);
});

function verifyPressMutations(t, edits, reason) {
  const pack = structuredClone(currentIndex.packs.find(row => row.id === 'quietstart.wechat-assist'));
  const release = pack.releases[0];
  pack.releases = [release];
  const signed = fs.readFileSync(path.join(base, release.url), 'utf8');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'quietstart-policy-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  release.url = 'packs/' + pack.id + '/' + release.version + '.json';
  const target = path.join(folder, release.url);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const write = text => {
    release.sha256 = crypto.createHash('sha256').update(text).digest('hex');
    fs.writeFileSync(target, text);
    fs.writeFileSync(path.join(folder, 'index.json'), JSON.stringify({ schema: 2, packs: [pack] }));
  };
  write(signed);
  assert.equal(checkCollection(folder).packages, 1);
  for (const edit of edits) {
    const envelope = JSON.parse(signed);
    const row = envelope.files.find(file => file.path === 'manifest.json');
    const manifest = JSON.parse(row.text);
    edit(manifest);
    row.text = JSON.stringify(manifest);
    write(JSON.stringify(envelope));
    assert.throws(() => checkCollection(folder), reason);
  }
}

test('declared selector-policy script has a real signed payload and a compatible host floor', t => {
  verifyPressMutations(t, [
    manifest => { manifest.minAppVersionCode = 129530; },
    manifest => { manifest.requires.features = manifest.requires.features.filter(feature => feature !== 'rules.policy-script.v1'); },
  ], /invalid-declarative-policy/);
});

test('single press primitive declares its compatible engine feature and floor', t => {
  verifyPressMutations(t, [
    manifest => { manifest.minAppVersionCode = 129534; },
    manifest => { manifest.requires.features = manifest.requires.features.filter(feature => feature !== 'rules.long-press-duration.v1'); },
  ], /invalid-declarative-press/);
});
