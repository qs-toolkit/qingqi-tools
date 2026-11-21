const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { checkCollection } = require('../tools/composite.cjs');
const base = path.resolve(__dirname, '../collections/composite/v1');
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
  assert.equal(checkCollection(path.join(base, 'latest')).packages, currentIndex.packs.length);
});
test('splash V8 replaces the old listing in every composite index under a new signer', () => {
  const previous = JSON.parse(fs.readFileSync(path.join(base, 'packs/quietstart.splash-ad/7.json'), 'utf8'));
  const field = (envelope, name) => JSON.parse(envelope.files.find(row => row.path === name).text);
  const priorSigner = field(previous, 'signature.json'), nextSigner = field(source, 'signature.json');
  assert.notEqual(priorSigner.publicKey, nextSigner.publicKey);
  const rules = field(source, 'rules.json'), manifest = field(source, 'manifest.json');
  assert.equal(manifest.entries.rules, 'rules.json');
  assert.equal(manifest.publisher.keyId, nextSigner.keyId);
  assert.deepEqual(manifest.requires, field(previous, 'manifest.json').requires);
  assert.equal(rules.when.windowMs, 6000);
  assert.equal(rules.executionPolicy.verifyAfterInput, false);
  assert.equal(rules.executionPolicy.idleBudget.legacyImport, undefined);
  assert.ok(rules.steps.some(step => step.need?.evidence?.text?.includes('互动广告')));
  for (const [directory, names] of [
    [path.join(base, '..'), ['index.json']],
    [base, ['index.json', 'index-130047.json']],
    [path.join(base, 'latest'), ['index.json', 'index-130047.json']]
  ]) {
    for (const name of names) {
      const index = JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8'));
      assert.equal(index.packs.some(row => row.id === 'quietstart.splash-ad'), false);
      assert.deepEqual(index.packs.filter(row => row.id === entry.id), [entry]);
    }
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(directory, entry.releases[0].url), 'utf8')), source);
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

test('declared selector-policy script has a real signed payload and a compatible host floor', t => {
 const pack=currentIndex.packs.find(p=>p.id==='quietstart.wechat-assist'), file=path.join(base,pack.releases[0].url);
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'quietstart-policy-'));t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
 fs.mkdirSync(path.dirname(path.join(folder,pack.releases[0].url)),{recursive:true});fs.copyFileSync(file,path.join(folder,pack.releases[0].url));fs.writeFileSync(path.join(folder,'index.json'),JSON.stringify({schema:2,packs:[pack]}));assert.equal(checkCollection(folder).packages,1);
 for(const change of [m=>m.minAppVersionCode=129530,m=>m.requires.features=m.requires.features.filter(f=>f!=='rules.policy-script.v1')]){
  const e=JSON.parse(fs.readFileSync(file)),m=e.files.find(f=>f.path==='manifest.json');const d=JSON.parse(m.text);change(d);m.text=JSON.stringify(d);const text=JSON.stringify(e);fs.writeFileSync(path.join(folder,pack.releases[0].url),text);pack.releases[0].sha256=crypto.createHash('sha256').update(text).digest('hex');fs.writeFileSync(path.join(folder,'index.json'),JSON.stringify({schema:2,packs:[pack]}));assert.throws(()=>checkCollection(folder),/invalid-declarative-policy/);
 }
});

test('single press primitive declares its compatible engine feature and floor',t=>{
 const pack=currentIndex.packs.find(p=>p.id==='quietstart.wechat-assist'),file=path.join(base,pack.releases[0].url);
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'quietstart-press-'));t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));fs.mkdirSync(path.dirname(path.join(folder,pack.releases[0].url)),{recursive:true});
 for(const change of [m=>m.minAppVersionCode=129534,m=>m.requires.features=m.requires.features.filter(f=>f!=='rules.long-press-duration.v1')]){
 const e=JSON.parse(fs.readFileSync(file)),m=e.files.find(f=>f.path==='manifest.json'),d=JSON.parse(m.text);change(d);m.text=JSON.stringify(d);const text=JSON.stringify(e);fs.writeFileSync(path.join(folder,pack.releases[0].url),text);pack.releases[0].sha256=crypto.createHash('sha256').update(text).digest('hex');fs.writeFileSync(path.join(folder,'index.json'),JSON.stringify({schema:2,packs:[pack]}));assert.throws(()=>checkCollection(folder),/invalid-declarative-press/);
 }
});
