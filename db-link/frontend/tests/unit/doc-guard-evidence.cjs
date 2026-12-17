'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const featureDocs = Object.freeze([
  'common', 'f1-orders', 'f2-resources', 'f3-order-submission',
  'f4-resource-detail', 'f5-dashboard', 'f6-activity-history', 'f7-settings',
]);
const docsPrefix = 'docs/tests/unit/';
const stateCutoff = 'run-20261030-1550-inventory-state.json';
const guardTest = 'frontend/tests/unit/doc-consistency.test.cjs';
const evidenceTest = 'frontend/tests/unit/doc-guard-evidence.test.cjs';
const runner = 'frontend/tests/unit/doc-guard-run.cjs';
const helper = 'frontend/tests/unit/doc-guard-evidence.cjs';
const immutableInputs = Object.freeze([
  `${docsPrefix}legacy-formal-results-20261030.json`,
  `${docsPrefix}run-20261029-145455-environment-state.json`,
  `${docsPrefix}run-20261029-153030-runtime-1793255430138-state.json`,
  `${docsPrefix}run-20261030-0832-business-1793316907920-state.json`,
]);
const requiredInputs = Object.freeze([
  ...featureDocs.flatMap(name => [`${docsPrefix}${name}.md`, `${docsPrefix}${name}.csv`]),
  `${docsPrefix}all-items.csv`, `${docsPrefix}guide.md`, `${docsPrefix}handoff.md`,
  ...immutableInputs,
]);
const guardIds = Object.freeze(Array.from({ length: 9 }, (_, i) => `UT-DC-${String(i + 1).padStart(3, '0')}`));
const evidenceIds = Object.freeze(Array.from({ length: 6 }, (_, i) => `UT-DE-${String(i + 1).padStart(3, '0')}`));
const schema1Ids = Object.freeze([...guardIds.slice(0, 9), ...evidenceIds.slice(0, 6)]);
const expectedIds = Object.freeze([...guardIds, ...evidenceIds]);
const digestPattern = /^[0-9a-f]{64}$/i;

function assertRelative(file) {
  assert.equal(typeof file, 'string', '記録するパスは文字列');
  assert.ok(file && !file.includes('\\') && !path.posix.isAbsolute(file) && !path.win32.isAbsolute(file) &&
    !/^[a-z]:/i.test(file), `相対パスが不正: ${file}`);
  assert.ok(file.split('/').every(part => part && part !== '.' && part !== '..'), `相対パスが不正: ${file}`);
}

function hashFile(root, file) {
  assertRelative(file);
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(root, ...file.split('/')))).digest('hex');
}

function currentStateFiles(root) {
  return fs.readdirSync(path.join(root, 'docs', 'tests', 'unit'))
    .filter(name => /^run-.*-state\.json$/.test(name) && name > stateCutoff)
    .sort()
    .map(name => `${docsPrefix}${name}`);
}

function latestFormalEntries(records) {
  const latest = new Map();
  for (const { file, state } of records) {
    if (state.formal !== true) continue;
    const finished = Date.parse(state.finished);
    assert.ok(Number.isFinite(finished) && Array.isArray(state.cases), `${file}: 正式状態の終了時刻・ケース`);
    for (const entry of state.cases) {
      assert.equal(typeof entry.id, 'string', `${file}: ケースID`);
      const previous = latest.get(entry.id);
      if (!previous || finished >= previous.finished) {
        latest.set(entry.id, { entry, finished, state });
      }
    }
  }
  return latest;
}

function additionalInputs(records) {
  const inputs = new Set();
  for (const { entry, state } of latestFormalEntries(records).values()) {
    assert.ok(Array.isArray(entry.dependencies), `${entry.id}: 依存ファイル`);
    const legacyGuard = entry.testFile === guardTest && state.guardInputs === undefined;
    for (const file of [entry.testFile, ...entry.dependencies.map(dependency => dependency.file)]) {
      if (!stableDependency(file) || legacyGuard) inputs.add(file);
    }
  }
  return [...inputs].sort();
}

function latestFormalSources(records) {
  const files = new Set();
  for (const { entry } of latestFormalEntries(records).values()) {
    assert.ok(Array.isArray(entry.dependencies), `${entry.id}: 依存ファイル`);
    if (entry.testFile === guardTest || entry.testFile === evidenceTest) continue;
    for (const file of [entry.testFile, ...entry.dependencies.map(dependency => dependency.file)]) {
      if (stableDependency(file)) files.add(file);
    }
  }
  return [...files].sort();
}

function captureInputs(root) {
  const stateFiles = currentStateFiles(root);
  const records = stateFiles.map(file => ({
    file,
    state: JSON.parse(fs.readFileSync(path.join(root, ...file.split('/')), 'utf8').replace(/^\uFEFF/, '')),
  }));
  const additionalFiles = additionalInputs(records);
  const files = [...new Set([...requiredInputs, ...stateFiles, ...additionalFiles])].sort()
    .map(file => ({ file, sha256: hashFile(root, file) }));
  return { version: 1, caseIds: [...expectedIds].sort(), stateFiles, additionalFiles, files };
}

function stableDependency(file) {
  assertRelative(file);
  if (file.startsWith(docsPrefix)) return immutableInputs.includes(file);
  return !/\.(?:md|csv)$/i.test(file);
}

function legacyRecordedSource(file, baseline) {
  assert.ok(['environment', 'runtime', 'business'].includes(baseline), `旧基準の種類: ${baseline}`);
  const target = baseline === 'business'
    ? (/^backend\/[^/]+\.go$/.test(file) && !file.endsWith('_test.go')) || file.startsWith('frontend/src/')
    : !file.endsWith('.test.cjs');
  return target && stableDependency(file);
}

function dependenciesFor(id, testFile, latest, legacy) {
  const files = [runner, helper];
  if (id === 'UT-DC-006') files.push(evidenceTest, ...latest, ...legacy);
  if (id === 'UT-DC-008') files.push(immutableInputs[0]);
  if (id === 'UT-DC-009') files.push(...legacy);
  const dependencies = [...new Set(files)].filter(file => file !== testFile).sort();
  for (const file of dependencies) assert.ok(stableDependency(file), `${id}: 可変資料をコード依存にしない: ${file}`);
  return dependencies;
}

function changedSince(run, readHash) {
  assert.equal(typeof readHash, 'function', '依存ファイルのハッシュ読取');
  return [{ file: run.testFile, sha256: run.testSha256 }, ...(run.dependencies ?? [])]
    .filter(entry => readHash(entry.file).toLowerCase() !== entry.sha256.toLowerCase())
    .map(entry => entry.file);
}

function validateGuardInputs(state, name, loadInputState) {
  const inputs = state.guardInputs;
  assert.ok(inputs && inputs.version === 1, `${name}: guardInputs.version`);
  assert.ok(Array.isArray(inputs.files), `${name}: guardInputs.files`);
  assert.ok(Array.isArray(inputs.stateFiles), `${name}: guardInputs.stateFiles`);
  assert.ok(Array.isArray(inputs.caseIds), `${name}: guardInputs.caseIds`);
  assert.ok(Array.isArray(inputs.additionalFiles), `${name}: guardInputs.additionalFiles`);
  assert.equal(typeof loadInputState, 'function', `${name}: 状態ファイルの読取`);
  const files = new Map();
  for (const entry of inputs.files) {
    assertRelative(entry.file);
    assert.match(entry.sha256, digestPattern, `${name}: 入力ハッシュ ${entry.file}`);
    assert.ok(!files.has(entry.file), `${name}: 入力が重複 ${entry.file}`);
    files.set(entry.file, entry.sha256);
  }
  for (const file of requiredInputs) assert.ok(files.has(file), `${name}: 入力の記録がない ${file}`);
  const states = inputs.stateFiles;
  assert.deepEqual(states, [...new Set(states)].sort(), `${name}: 状態ファイル一覧の重複・順序`);
  for (const file of states) {
    assertRelative(file);
    const base = path.posix.basename(file);
    assert.ok(file.startsWith(docsPrefix) && /^run-.*-state\.json$/.test(base) && base > stateCutoff,
      `${name}: 状態ファイル名 ${file}`);
    assert.ok(files.has(file), `${name}: 状態ファイルのハッシュがない ${file}`);
  }
  const recordedStates = [...files.keys()].filter(file => {
    const base = path.posix.basename(file);
    return file.startsWith(docsPrefix) && /^run-.*-state\.json$/.test(base) && base > stateCutoff;
  }).sort();
  assert.deepEqual(recordedStates, states, `${name}: 状態ファイル一覧と入力ハッシュ`);
  const ownFile = `${docsPrefix}${path.posix.basename(name)}`;
  assert.ok(!files.has(ownFile), `${name}: 保存前に存在しない自身の状態ファイルを入力にしない`);
  const records = states.map(file => {
    const loaded = loadInputState(file);
    assert.equal(loaded.sha256, files.get(file), `${name}: 入力状態ファイルのハッシュ ${file}`);
    return { file, state: loaded.state };
  });
  assert.deepEqual(inputs.additionalFiles, additionalInputs(records), `${name}: 追加入力の一覧`);
  for (const file of inputs.additionalFiles) assert.ok(files.has(file), `${name}: 追加入力のハッシュがない ${file}`);

  assert.deepEqual(inputs.caseIds, [...new Set(inputs.caseIds)].sort(), `${name}: 対象ケースIDの重複・順序`);
  for (const id of inputs.caseIds) assert.match(id, /^UT-(DC|DE)-\d{3}$/, `${name}: 対象ケースID`);
  for (const id of schema1Ids) assert.ok(inputs.caseIds.includes(id), `${name}: 基本ケースIDがない ${id}`);
  const cases = state.cases.filter(entry => /^UT-(DC|DE)-\d{3}$/.test(entry.id));
  assert.deepEqual(cases.map(entry => entry.id).sort(), inputs.caseIds, `${name}: 対象ケースID`);
  for (const entry of cases) {
    assert.equal(entry.testFile, entry.id.startsWith('UT-DC-') ? guardTest : evidenceTest, `${name}: ${entry.id} のテスト`);
    assert.ok(Array.isArray(entry.dependencies), `${name}: ${entry.id} の依存`);
    const dependencies = entry.dependencies.map(dep => dep.file);
    assert.ok(dependencies.includes(runner) && dependencies.includes(helper), `${name}: ${entry.id} の実行・記録コード`);
    for (const file of dependencies) {
      assert.ok(stableDependency(file), `${name}: ${entry.id} の可変資料をコード依存にしない: ${file}`);
    }
  }
}

function compareInputs(expected, actual, excludeFile) {
  const before = new Map(expected.files.map(entry => [entry.file, entry.sha256]));
  const after = new Map(actual.files.map(entry => [entry.file, entry.sha256]));
  if (excludeFile) {
    before.delete(excludeFile);
    after.delete(excludeFile);
  }
  const changes = [];
  for (const file of [...new Set([...before.keys(), ...after.keys()])].sort()) {
    if (!before.has(file)) changes.push(`追加: ${file}`);
    else if (!after.has(file)) changes.push(`消失: ${file}`);
    else if (before.get(file) !== after.get(file)) changes.push(`変更: ${file}`);
  }
  return changes;
}

function parseTap(tap, ids = expectedIds) {
  assert.equal(new Set(ids).size, ids.length, '予定ケースIDの重複');
  const results = new Map();
  for (const [, status, id, suffix] of tap.matchAll(/^(not ok|ok)\s+\d+\s+-\s+(UT-(?:DC|DE)-\d{3})(?=\s|$)([^\r\n]*)/gm)) {
    assert.ok(!results.has(id), `TAPのID重複: ${id}`);
    assert.ok(!/#\s*(SKIP|TODO)/i.test(suffix), `TAPのskip/todo: ${id}`);
    results.set(id, status === 'ok' ? 'pass' : 'fail');
  }
  assert.deepEqual([...results.keys()].sort(), [...ids].sort(), 'TAPと予定ケースID');
  const summary = {};
  for (const [, key, value] of tap.matchAll(/^#\s+(tests|pass|fail|cancelled|skipped|todo)\s+(\d+)\s*$/gm)) {
    assert.equal(summary[key], undefined, `TAP集計の重複: ${key}`);
    summary[key] = Number(value);
  }
  for (const key of ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo']) {
    assert.equal(typeof summary[key], 'number', `TAP集計がない: ${key}`);
  }
  assert.equal(summary.tests, ids.length, 'TAPの件数');
  assert.equal(summary.pass, [...results.values()].filter(result => result === 'pass').length, 'TAPの成功件数');
  assert.equal(summary.fail, [...results.values()].filter(result => result === 'fail').length, 'TAPの失敗件数');
  assert.equal(summary.pass + summary.fail, summary.tests, 'TAPの完了件数');
  assert.equal(summary.cancelled + summary.skipped + summary.todo, 0, 'TAPの中断・skip・todo');
  return { results, summary };
}

function validateConfirmation(state) {
  assert.equal(state.formal, false, '同期後確認は限定実行');
  assert.equal(state.summary.exitCode, 0, '同期後確認の終了コード');
  assert.equal(state.summary.tests, expectedIds.length, '同期後確認の件数');
  assert.equal(state.summary.pass, expectedIds.length, '同期後確認の成功件数');
  assert.equal(state.summary.fail + state.summary.cancelled + state.summary.skipped + state.summary.todo, 0,
    '同期後確認の失敗・中断・skip・todo');
  const cases = state.cases.filter(entry => expectedIds.includes(entry.id));
  assert.deepEqual(cases.map(entry => entry.id).sort(), [...expectedIds].sort(), '同期後確認のケースID');
  assert.ok(cases.every(entry => entry.result === 'pass'), '同期後確認のケース別結果');
}

module.exports = {
  featureDocs, docsPrefix, stateCutoff, guardTest, evidenceTest, runner, helper,
  immutableInputs, requiredInputs, guardIds, evidenceIds, expectedIds,
  hashFile, currentStateFiles, additionalInputs, latestFormalSources, captureInputs,
  stableDependency, legacyRecordedSource, dependenciesFor, changedSince, validateGuardInputs,
  compareInputs, parseTap, validateConfirmation,
};
