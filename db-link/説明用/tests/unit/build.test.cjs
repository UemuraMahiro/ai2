const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { root } = require('./load-cjs.cjs');

const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
function run(scenario) {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'db-link-build-unit-'));
  try {
    const output = execFileSync(powershell, ['-NoProfile', '-NonInteractive', '-File',
      path.join(__dirname, 'build-driver.ps1'), '-Source', path.join(root, 'scripts', 'build.ps1'),
      '-Fixture', fixture, '-Scenario', scenario], { encoding: 'utf8', timeout: 15000, windowsHide: true });
    const lines = output.trim().split(/\r?\n/);
    const record = lines.find(line => line.startsWith('UNIT_RESULT:'));
    assert.ok(record, output);
    return { ...JSON.parse(record.slice('UNIT_RESULT:'.length)), fixture };
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
}
const sequence = ['go:version', 'node:version', 'npm:version', 'sync:preflight',
  'npm:typecheck', 'npm:build', 'sync:copy', 'go:vet .'];

test('ENV-B01 explicit tools, ordering, offline Go settings and success notification', () => {
  const result = run('normal');
  assert.equal(result.error, null);
  assert.deepEqual(result.trace.slice(0, -1), sequence);
  assert.match(result.trace.at(-1), /^go:build -trimpath -o .+\\build\\db-link.exe \.$/);
  assert.match(result.output.at(-1), /^Built: .+\\build\\db-link.exe$/);
  assert.deepEqual(result.selections, [path.join(result.fixture, 'explicit-node', 'node.exe')]);
  assert.equal(result.locationAfter, result.locationBefore);
  for (const [key, value] of Object.entries({
    GOTOOLCHAIN: 'local', GOPROXY: 'off', GOSUMDB: 'off', GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0',
  })) assert.equal(result.environment[key], value, key);
  assert.ok(result.environment.PATH.startsWith(path.join(result.fixture, 'explicit-node') + ';'));
});

test('ENV-B02 omitted tools select only the dedicated toolchain', () => {
  const result = run('default-tools');
  assert.equal(result.error, null);
  const toolchains = path.join(process.env.LOCALAPPDATA, 'db-link-development', 'toolchains');
  assert.deepEqual(result.selections, [path.join(toolchains, 'go1.27.1', 'go', 'bin', 'go.exe'),
    path.join(toolchains, 'node-v20.13.1-win-x64', 'node.exe')]);
  assert.deepEqual(result.trace.slice(0, -1), sequence);
});

test('ENV-B03 missing executables or npm stop before invoking tools', () => {
  for (const [scenario, message] of [
    ['missing-go', /Go executable not found/], ['missing-node', /Node executable not found/],
    ['missing-npm', /npm CLI not found/],
  ]) {
    const result = run(scenario);
    assert.match(result.error, message, scenario);
    assert.deepEqual(result.trace, [], scenario);
    assert.deepEqual(result.output, []);
  }
});

test('ENV-B04 wrong versions and nonzero version commands cannot enter preflight', () => {
  for (const [tool, count, message] of [
    ['go', 1, /Go 1.27 is required/], ['node', 2, /Node.js 20.13.1 is required/],
    ['npm', 3, /npm 10.5.2 is required/],
  ]) {
    for (const scenario of [`wrong-${tool}`, `${tool}-exit`]) {
      const result = run(scenario);
      assert.match(result.error, message, scenario);
      assert.deepEqual(result.trace, sequence.slice(0, count), scenario);
      assert.deepEqual(result.output, []);
    }
  }
});

test('ENV-B05 every pipeline failure stops all downstream stages and Built notification', () => {
  for (const [scenario, count, message] of [
    ['preflight-fail', 4, /preflight denied/], ['typecheck-fail', 5, /TypeScript check failed/],
    ['frontend-fail', 6, /Frontend build failed/], ['sync-fail', 7, /sync denied/],
    ['vet-fail', 8, /Go vet failed/], ['go-build-fail', 9, /Go build failed/],
  ]) {
    const result = run(scenario);
    assert.match(result.error, message, scenario);
    assert.deepEqual(result.trace.slice(0, 8), sequence.slice(0, count), scenario);
    assert.equal(result.trace.length, count, scenario);
    assert.equal(result.output.some(line => line.startsWith('Built:')), false, scenario);
    assert.equal(result.locationAfter, result.locationBefore, scenario);
  }
});
