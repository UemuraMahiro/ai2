'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const {
  guardTest, evidenceTest, runner, helper, immutableInputs, requiredInputs,
  guardIds, expectedIds, additionalInputs, latestFormalSources, captureInputs,
  stableDependency, legacyRecordedSource, dependenciesFor, changedSince, validateGuardInputs,
  compareInputs, parseTap, validateConfirmation,
} = require('./doc-guard-evidence.cjs');

const hash = 'a'.repeat(64);
const otherHash = 'b'.repeat(64);
const previousState = 'docs/tests/unit/run-20261104-1416-example-state.json';
const ownState = 'run-20261104-1422-example-state.json';

function fixture() {
  const files = [...requiredInputs, previousState].sort().map(file => ({ file, sha256: hash }));
  return {
    formal: false,
    guardInputs: {
      version: 1, caseIds: [...expectedIds].sort(), stateFiles: [previousState], additionalFiles: [], files,
    },
    cases: expectedIds.map(id => ({
      id,
      result: 'pass',
      testFile: guardIds.includes(id) ? guardTest : evidenceTest,
      testSha256: hash,
      dependencies: [{ file: runner, sha256: hash }, { file: helper, sha256: hash }],
    })),
    summary: { tests: expectedIds.length, pass: expectedIds.length, fail: 0, cancelled: 0, skipped: 0, todo: 0, exitCode: 0 },
  };
}

function copy(value) {
  return JSON.parse(JSON.stringify(value));
}

function loadPreviousState() {
  return { sha256: hash, state: { formal: false } };
}

test('UT-DE-001 入力資料・状態一覧の完全性とハッシュ形式を確認する', () => {
  const state = fixture();
  assert.doesNotThrow(() => validateGuardInputs(state, ownState, loadPreviousState));
  const missing = copy(state);
  missing.guardInputs.files = missing.guardInputs.files.filter(entry => entry.file !== 'docs/tests/unit/common.md');
  assert.throws(() => validateGuardInputs(missing, ownState, loadPreviousState), /入力の記録がない/);
  const duplicate = copy(state);
  duplicate.guardInputs.files.push(duplicate.guardInputs.files[0]);
  assert.throws(() => validateGuardInputs(duplicate, ownState, loadPreviousState), /入力が重複/);
  const badHash = copy(state);
  badHash.guardInputs.files[0].sha256 = 'invalid';
  assert.throws(() => validateGuardInputs(badHash, ownState, loadPreviousState), /入力ハッシュ/);
  const omittedState = copy(state);
  omittedState.guardInputs.stateFiles = [];
  assert.throws(() => validateGuardInputs(omittedState, ownState, loadPreviousState), /状態ファイル一覧と入力ハッシュ/);
  const noPriorState = copy(omittedState);
  noPriorState.guardInputs.files = noPriorState.guardInputs.files.filter(entry => entry.file !== previousState);
  assert.doesNotThrow(() => validateGuardInputs(noPriorState, ownState, loadPreviousState));
  assert.throws(() => validateGuardInputs(state, ownState, () => ({
    sha256: otherHash, state: { formal: false },
  })), /入力状態ファイルのハッシュ/);
  const missingCase = copy(state);
  missingCase.guardInputs.caseIds = missingCase.guardInputs.caseIds.filter(id => id !== 'UT-DE-006');
  assert.throws(() => validateGuardInputs(missingCase, ownState, loadPreviousState), /基本ケースIDがない/);
  const dynamicFile = 'frontend/tests/unit/README.md';
  const withDynamicInput = copy(state);
  withDynamicInput.guardInputs.additionalFiles = [dynamicFile];
  withDynamicInput.guardInputs.files.push({ file: dynamicFile, sha256: hash });
  const loadDynamic = () => ({
    sha256: hash,
    state: {
      formal: true,
      finished: '2026-11-04T05:16:00.000Z',
      cases: [{ id: 'UT-ZZ-001', testFile: 'backend/unit_seed_test.go', dependencies: [{ file: dynamicFile }] }],
    },
  });
  assert.doesNotThrow(() => validateGuardInputs(withDynamicInput, ownState, loadDynamic));
  const omittedDynamic = copy(withDynamicInput);
  omittedDynamic.guardInputs.additionalFiles = [];
  assert.throws(() => validateGuardInputs(omittedDynamic, ownState, loadDynamic), /追加入力の一覧/);
  const missingDynamicHash = copy(withDynamicInput);
  missingDynamicHash.guardInputs.files = missingDynamicHash.guardInputs.files.filter(entry => entry.file !== dynamicFile);
  assert.throws(() => validateGuardInputs(missingDynamicHash, ownState, loadDynamic), /追加入力のハッシュがない/);
});

test('UT-DE-002 可変資料と固定基準・実行コードの依存を区別する', () => {
  assert.equal(stableDependency('docs/tests/unit/common.md'), false);
  assert.equal(stableDependency(previousState), false);
  assert.equal(stableDependency('frontend/tests/unit/README.md'), false);
  assert.equal(stableDependency(immutableInputs[0]), true);
  assert.equal(stableDependency('frontend/src/model.ts'), true);
  assert.equal(legacyRecordedSource('backend/seed.go', 'business'), true);
  assert.equal(legacyRecordedSource('backend/unit_seed_test.go', 'business'), false);
  assert.equal(legacyRecordedSource('frontend/src/model.ts', 'business'), true);
  assert.equal(legacyRecordedSource('frontend/tests/unit/README.md', 'business'), false);
  assert.equal(legacyRecordedSource('frontend/node_modules/typescript/package.json', 'business'), false);
  assert.equal(legacyRecordedSource('frontend/package.json', 'environment'), true);
  const dependencies = dependenciesFor('UT-DC-006', guardTest, ['frontend/src/model.ts'], ['backend/seed.go']);
  for (const file of [runner, helper, evidenceTest, 'frontend/src/model.ts', 'backend/seed.go']) {
    assert.ok(dependencies.includes(file), `UT-DC-006のコード依存: ${file}`);
  }
  assert.throws(() => dependenciesFor('UT-DC-006', guardTest, ['docs/tests/unit/common.md'], []),
    /可変資料をコード依存にしない/);
  const document = 'docs/tests/unit/common.md';
  const run = {
    testFile: guardTest,
    testSha256: hash,
    dependencies: dependencies.map(file => ({ file, sha256: hash })),
  };
  const hashes = new Map([guardTest, ...dependencies, document].map(file => [file, hash]));
  const readHash = file => {
    assert.ok(hashes.has(file), `想定外の依存: ${file}`);
    return hashes.get(file);
  };
  assert.deepEqual(changedSince(run, readHash), []);
  hashes.set(document, otherHash);
  assert.deepEqual(changedSince(run, readHash), []);
  assert.deepEqual(compareInputs({ files: [{ file: document, sha256: hash }] },
    { files: [{ file: document, sha256: otherHash }] }), [`変更: ${document}`]);
  const oldRun = copy(run);
  oldRun.dependencies.push({ file: document, sha256: hash });
  assert.deepEqual(changedSince(oldRun, readHash), [document]);
  hashes.set(helper, otherHash);
  hashes.set('frontend/src/model.ts', otherHash);
  assert.deepEqual(changedSince(run, readHash).sort(), [helper, 'frontend/src/model.ts'].sort());
  const mutable = fixture();
  mutable.cases[0].dependencies.push({ file: 'docs/tests/unit/common.md', sha256: hash });
  assert.throws(() => validateGuardInputs(mutable, ownState, loadPreviousState), /可変資料をコード依存にしない/);
  const missingRunner = fixture();
  missingRunner.cases[0].dependencies = [{ file: helper, sha256: hash }];
  assert.throws(() => validateGuardInputs(missingRunner, ownState, loadPreviousState), /実行・記録コード/);
});

test('UT-DE-003 実ファイルの入力ハッシュ・変更・状態追加と自身の状態ファイル除外を確認する', t => {
  const expected = { files: [{ file: 'docs/tests/unit/common.md', sha256: hash }, { file: previousState, sha256: hash }] };
  assert.deepEqual(compareInputs(expected, copy(expected)), []);
  const changed = copy(expected);
  changed.files[0].sha256 = otherHash;
  assert.deepEqual(compareInputs(expected, changed), ['変更: docs/tests/unit/common.md']);
  const missing = { files: [expected.files[1]] };
  assert.deepEqual(compareInputs(expected, missing), ['消失: docs/tests/unit/common.md']);
  const withOwn = copy(expected);
  withOwn.files.push({ file: `docs/tests/unit/${ownState}`, sha256: hash });
  assert.deepEqual(compareInputs(expected, withOwn, `docs/tests/unit/${ownState}`), []);
  assert.deepEqual(compareInputs(expected, withOwn), [`追加: docs/tests/unit/${ownState}`]);

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'db-link-evidence-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (file, contents) => {
    const absolute = path.join(root, ...file.split('/'));
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, contents);
  };
  for (const file of requiredInputs) write(file, 'fixture');
  const readme = 'frontend/tests/unit/README.md';
  write(readme, 'abc');
  write(guardTest, 'guard');
  write(previousState, JSON.stringify({
    formal: true,
    finished: '2026-11-04T05:16:00.000Z',
    cases: [{ id: 'UT-DC-009', testFile: guardTest, dependencies: [{ file: readme }] }],
  }));
  const captured = captureInputs(root);
  assert.deepEqual(captured.stateFiles, [previousState]);
  assert.ok(captured.additionalFiles.includes(readme));
  assert.equal(captured.files.find(entry => entry.file === readme).sha256,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  write(readme, 'def');
  const changedCapture = captureInputs(root);
  assert.deepEqual(compareInputs(captured, changedCapture), [`変更: ${readme}`]);
  const laterState = `docs/tests/unit/${ownState}`;
  write(laterState, JSON.stringify({ formal: false }));
  const addedCapture = captureInputs(root);
  assert.deepEqual(compareInputs(changedCapture, addedCapture), [`追加: ${laterState}`]);
  assert.deepEqual(compareInputs(changedCapture, addedCapture, laterState), []);
  fs.unlinkSync(path.join(root, ...laterState.split('/')));
  assert.deepEqual(compareInputs(addedCapture, captureInputs(root)), [`消失: ${laterState}`]);
});

test('UT-DE-004 TAPの全IDと成功・失敗・skip・件数を照合する', () => {
  const ids = ['UT-DC-001', 'UT-DE-001'];
  const tap = [
    'TAP version 13',
    'ok 1 - UT-DC-001 成功',
    'not ok 2 - UT-DE-001 失敗',
    '1..2',
    '# tests 2', '# pass 1', '# fail 1', '# cancelled 0', '# skipped 0', '# todo 0', '',
  ].join('\n');
  const parsed = parseTap(tap, ids);
  assert.deepEqual([...parsed.results], [['UT-DC-001', 'pass'], ['UT-DE-001', 'fail']]);
  assert.equal(parsed.summary.fail, 1);
  assert.throws(() => parseTap(tap.replace('UT-DE-001', 'UT-DC-001'), ids), /ID重複/);
  assert.throws(() => parseTap(tap.replace('UT-DC-001 成功', 'UT-DC-001 成功 # SKIP'), ids), /skip\/todo/);
  assert.throws(() => parseTap(tap.replace('UT-DC-001 成功', 'UT-DC-001 成功 # TODO'), ids), /skip\/todo/);
  assert.throws(() => parseTap(tap.replace('# tests 2', '# tests 3'), ids), /件数/);
  assert.throws(() => parseTap(tap.replace('not ok 2 - UT-DE-001 失敗\n', ''), ids), /予定ケースID/);
});

test('UT-DE-005 同期後確認は限定実行の全件成功だけを有効とする', () => {
  const state = fixture();
  assert.doesNotThrow(() => validateConfirmation(state));
  const formal = copy(state);
  formal.formal = true;
  assert.throws(() => validateConfirmation(formal), /限定実行/);
  const failed = copy(state);
  failed.cases[0].result = 'fail';
  assert.throws(() => validateConfirmation(failed), /ケース別結果/);
  const skipped = copy(state);
  skipped.summary.skipped = 1;
  assert.throws(() => validateConfirmation(skipped), /失敗・中断・skip・todo/);
  const nonzero = copy(state);
  nonzero.summary.exitCode = 1;
  assert.throws(() => validateConfirmation(nonzero), /終了コード/);
  const missing = copy(state);
  missing.cases.pop();
  assert.throws(() => validateConfirmation(missing), /ケースID/);
});

test('UT-DE-006 最新正式記録の入力と実際のコード依存を分け、旧ガードの過剰な依存を継承しない', () => {
  const readme = 'frontend/tests/unit/README.md';
  const packageFile = 'frontend/node_modules/typescript/package.json';
  const records = [{
    file: 'old-state.json',
    state: {
      formal: true,
      finished: '2026-11-01T00:00:00Z',
      cases: [
        { id: 'UT-ZZ-001', testFile: 'frontend/tests/unit/model.test.cjs', dependencies: [{ file: 'frontend/src/model.ts' }] },
        { id: 'UT-DC-009', testFile: guardTest, dependencies: [{ file: readme }, { file: packageFile }] },
      ],
    },
  }, {
    file: 'new-state.json',
    state: {
      formal: true,
      finished: '2026-11-02T00:00:00Z',
      cases: [{
        id: 'UT-ZZ-001', testFile: 'frontend/tests/unit/model.test.cjs',
        dependencies: [{ file: 'frontend/src/api.ts' }, { file: 'docs/tests/unit/common.md' }],
      }],
    },
  }, {
    file: 'limited-state.json',
    state: {
      formal: false,
      finished: '2026-11-03T00:00:00Z',
      cases: [{ id: 'UT-ZZ-001', testFile: 'frontend/tests/unit/model.test.cjs', dependencies: [] }],
    },
  }];
  assert.deepEqual(latestFormalSources(records), ['frontend/src/api.ts', 'frontend/tests/unit/model.test.cjs']);
  assert.deepEqual(additionalInputs(records), [
    'docs/tests/unit/common.md', packageFile, guardTest, readme,
  ].sort());

  const superseded = [...records, {
    file: 'replacement-state.json',
    state: {
      formal: true,
      finished: '2026-11-04T00:00:00Z',
      guardInputs: { version: 1 },
      cases: [{ id: 'UT-DC-009', testFile: guardTest, dependencies: [{ file: helper }] }],
    },
  }];
  assert.deepEqual(additionalInputs(superseded), ['docs/tests/unit/common.md']);
  assert.deepEqual(latestFormalSources(superseded), ['frontend/src/api.ts', 'frontend/tests/unit/model.test.cjs']);
  const invalid = copy(records);
  invalid[0].state.finished = 'invalid';
  assert.throws(() => additionalInputs(invalid), /終了時刻・ケース/);
});
