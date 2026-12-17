const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { root } = require('./load-cjs.cjs');

const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const sha = bytes => createHash('sha256').update(bytes).digest('hex').toUpperCase();
function fixture(work) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'db-link-assets-unit-'));
  const write = (relative, value) => {
    const file = path.join(directory, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  };
  const source = { 'index.html': '<script src="/assets/index-new.js"></script>',
    'assets\\index-new.js': 'new javascript', 'assets\\index-new.css': 'new stylesheet' };
  const old = { 'index.html': 'old html', 'assets\\index-old.js': 'old javascript',
    'assets\\index-old.css': 'old stylesheet' };
  function manifest(files = old) {
    return { version: 1, files: Object.entries(files).map(([relative, content]) =>
      ({ path: relative, sha256: sha(content) })) };
  }
  const saveManifest = data => write('backend\\web-assets-manifest.json', JSON.stringify(data));
  for (const [file, value] of Object.entries(source)) write(path.join('frontend', 'dist', file), value);
  for (const [file, value] of Object.entries(old)) write(path.join('backend', 'web', file), value);
  write('backend\\web\\.gitkeep', '');
  write('backend\\business-sentinel.go', 'do not alter');
  write('frontend\\src\\sentinel.ts', 'do not alter');
  write('other-project\\sentinel.txt', 'do not alter');
  saveManifest(manifest());
  function snapshot() {
    const files = {};
    function walk(current) {
      for (const item of fs.readdirSync(current, { withFileTypes: true })) {
        const file = path.join(current, item.name);
        if (item.isDirectory()) walk(file);
        else files[path.relative(directory, file)] = fs.readFileSync(file).toString('base64');
      }
    }
    walk(directory);
    return files;
  }
  function run(fault = '', validate = false) {
    const args = ['-NoProfile', '-NonInteractive', '-File', path.join(__dirname, 'assets-driver.ps1'),
      '-Source', path.join(root, 'scripts', 'sync-web-assets.ps1'), '-Fixture', directory];
    if (fault) args.push('-Fault', fault);
    if (validate) args.push('-ValidateOnly');
    const stdout = execFileSync(powershell, args, { encoding: 'utf8', timeout: 15000, windowsHide: true });
    const record = stdout.trim().split(/\r?\n/).find(line => line.startsWith('UNIT_RESULT:'));
    assert.ok(record, stdout);
    return JSON.parse(record.slice('UNIT_RESULT:'.length));
  }
  try { return work({ directory, write, source, old, manifest, saveManifest, snapshot, run }); }
  finally { fs.rmSync(directory, { recursive: true, force: true }); }
}
function refused(state, expected, fault = '', validate = false) {
  const before = state.snapshot();
  const result = state.run(fault, validate);
  assert.match(result.error, expected);
  assert.deepEqual(state.snapshot(), before, 'Rejected input must not modify any fixture file');
  assert.equal(result.output.some(line => line.startsWith('Assets synchronized:')), false);
  return result;
}

test('ENV-A01 registered old assets are replaced exactly; unrelated files and marker survive', () => fixture(state => {
  const before = state.snapshot();
  const result = state.run();
  assert.equal(result.error, null);
  assert.match(result.output.at(-1), /Assets synchronized: 3 files/);
  const manifest = JSON.parse(fs.readFileSync(path.join(state.directory, 'backend', 'web-assets-manifest.json'), 'utf8'));
  assert.equal(manifest.version, 1);
  assert.equal(manifest.files.length, 3);
  for (const entry of manifest.files) {
    assert.ok(Object.hasOwn(state.source, entry.path), entry.path);
    assert.equal(entry.sha256, sha(state.source[entry.path]));
    assert.equal(fs.readFileSync(path.join(state.directory, 'backend', 'web', entry.path), 'utf8'),
      state.source[entry.path]);
  }
  const after = state.snapshot();
  assert.deepEqual(Object.keys(after).filter(name => name.startsWith('backend\\web\\')).sort(),
    ['backend\\web\\.gitkeep', ...Object.keys(state.source).map(name => `backend\\web\\${name}`)].sort());
  assert.equal(Object.keys(after).some(name => /index-old\.(js|css)$/.test(name)), false);
  for (const [file, bytes] of Object.entries(before)) {
    if (!file.startsWith('backend\\web')) assert.equal(after[file], bytes, file);
  }
  assert.equal(after['backend\\web\\.gitkeep'], '');
  assert.equal(Object.keys(after).some(name => /\.(tmp|backup)$/.test(name)), false);
}));

test('ENV-A02 preflight is read-only and empty destination can establish first manifest', () => {
  fixture(state => {
    fs.rmSync(path.join(state.directory, 'frontend', 'dist'), { recursive: true });
    const before = state.snapshot();
    assert.equal(state.run('', true).error, null);
    assert.deepEqual(state.snapshot(), before);
  });
  fixture(state => {
    for (const relative of Object.keys(state.old)) fs.unlinkSync(path.join(state.directory, 'backend', 'web', relative));
    fs.unlinkSync(path.join(state.directory, 'backend', 'web-assets-manifest.json'));
    assert.equal(state.run().error, null);
    assert.equal(JSON.parse(fs.readFileSync(path.join(state.directory, 'backend', 'web-assets-manifest.json'))).files.length, 3);
  });
});

test('ENV-A03 missing baseline, unregistered, missing and hand-edited generated assets stop unchanged', () => {
  for (const variant of ['no-manifest', 'extra', 'missing', 'edited']) fixture(state => {
    if (variant === 'no-manifest') fs.unlinkSync(path.join(state.directory, 'backend', 'web-assets-manifest.json'));
    if (variant === 'extra') state.write('backend\\web\\assets\\index-unregistered.js', 'unregistered');
    if (variant === 'missing') fs.unlinkSync(path.join(state.directory, 'backend', 'web\\assets\\index-old.css'));
    if (variant === 'edited') state.write('backend\\web\\assets\\index-old.js', 'hand edited');
    refused(state, /manifest missing|differs from manifest|manually modified/);
  });
});

test('ENV-A04 malformed manifest schemas, paths, hashes and duplicates stop unchanged', () => {
  const variants = [
    () => '{',
    () => ({ version: 2, files: [] }),
    () => ({ version: 1, files: {} }),
    state => ({ version: 1, files: [state.manifest().files[0], state.manifest().files[0]] }),
    state => ({ version: 1, files: [{ ...state.manifest().files[0], path: '..\\outside.txt' }] }),
    state => ({ version: 1, files: [{ ...state.manifest().files[0], sha256: 'x'.repeat(64) }] }),
  ];
  for (const make of variants) fixture(state => {
    const data = make(state);
    if (typeof data === 'string') state.write('backend\\web-assets-manifest.json', data);
    else state.saveManifest(data);
    if (typeof data === 'string') {
      const result = refused(state, /\S/);
      assert.match(result.errorId, /(?:^|,)Microsoft\.PowerShell\.Commands\.ConvertFromJsonCommand$/);
      assert.equal(result.error.includes('\uFFFD'), false, 'PowerShell error must remain valid UTF-8');
    } else {
      refused(state, /Invalid asset manifest schema|Invalid or duplicate asset manifest entry/);
    }
  });
});

test('ENV-A05 unknown, nested and linked paths stop without touching source or destination', () => {
  for (const relative of ['backend\\web\\notes.txt', 'backend\\web\\.gitkeep',
    'frontend\\dist\\assets\\notes.js', 'frontend\\dist\\assets\\nested\\index-x.js']) fixture(state => {
    state.write(relative, 'unrecognized');
    refused(state, /Unrecognized|Nested or linked/);
  });
  for (const [fault, expected] of [
    ['linked-path', /^Linked asset path is not allowed:/],
    ['linked-asset', /^Nested or linked asset is not allowed:/],
  ]) fixture(state => refused(state, expected, fault));
});

test('ENV-A06 missing index, JS or CSS rejects incomplete frontend output unchanged', () => {
  for (const relative of Object.keys({ 'index.html': '', 'assets\\index-new.js': '', 'assets\\index-new.css': '' })) {
    fixture(state => {
      fs.unlinkSync(path.join(state.directory, 'frontend', 'dist', relative));
      refused(state, /Frontend output must include/);
    });
  }
  for (const missing of ['js', 'css']) fixture(state => {
    const remaining = missing === 'js' ? 'css' : 'js';
    fs.unlinkSync(path.join(state.directory, 'frontend', 'dist', 'assets', `index-new.${missing}`));
    state.write(`frontend\\dist\\assets\\index-extra.${remaining}`, `extra ${remaining}`);
    const files = Object.keys(state.snapshot()).filter(file => file.startsWith('frontend\\dist\\'));
    assert.equal(files.length, 3);
    assert.equal(files.includes('frontend\\dist\\index.html'), true);
    assert.equal(files.filter(file => file.endsWith(`.${remaining}`)).length, 2);
    assert.equal(files.some(file => file.endsWith(`.${missing}`)), false);
    refused(state, /^Frontend output must include both generated JS and CSS\.$/);
  });
  fixture(state => {
    fs.rmSync(path.join(state.directory, 'frontend', 'dist'), { recursive: true });
    refused(state, /Asset directory is missing/);
  });
});

test('ENV-A07 read or copy error propagates without false synchronization success', () => {
  for (const fault of ['read', 'copy']) fixture(state => refused(state, /unit .* denied/, fault));
});

test('ENV-A08 post-copy hash mismatch fails and does not commit a new manifest', () => fixture(state => {
  const previous = fs.readFileSync(path.join(state.directory, 'backend', 'web-assets-manifest.json'), 'utf8');
  const result = state.run('post-copy-hash');
  assert.match(result.error, /Asset content mismatch/);
  assert.equal(result.output.some(line => line.startsWith('Assets synchronized:')), false);
  assert.equal(fs.readFileSync(path.join(state.directory, 'backend', 'web-assets-manifest.json'), 'utf8'), previous);
}));
