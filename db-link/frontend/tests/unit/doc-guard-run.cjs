'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const {
  featureDocs, docsPrefix, guardTest, evidenceTest, runner, helper,
  immutableInputs, expectedIds, guardIds, hashFile, captureInputs,
  stableDependency, legacyRecordedSource, latestFormalSources, dependenciesFor,
  validateGuardInputs, compareInputs, parseTap, validateConfirmation,
} = require('./doc-guard-evidence.cjs');

const root = path.resolve(__dirname, '..', '..', '..');
const frontend = path.join(root, 'frontend');
const docs = path.join(root, 'docs', 'tests', 'unit');

function projectRelative(file) {
  const relative = path.relative(root, path.resolve(root, file)).split(path.sep).join('/');
  assert.ok(relative && !relative.startsWith('../') && !path.isAbsolute(relative), `プロジェクト外のパス: ${file}`);
  return relative;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(path.join(root, ...file.split('/')), 'utf8').replace(/^\uFEFF/, ''));
}

function loadInputState(file) {
  return { sha256: hashFile(root, file), state: readJson(file) };
}

function legacySources() {
  const files = new Set(immutableInputs);
  const missingCandidates = new Set();
  const kinds = ['environment', 'runtime', 'business'];
  for (const [index, baseline] of immutableInputs.slice(1).entries()) {
    const state = readJson(baseline);
    const entries = kinds[index] === 'business' ? state.before : state.hashesBefore;
    assert.ok(Array.isArray(entries) && entries.length > 0, `${baseline}: 実行前のファイルハッシュ記録`);
    for (const entry of entries) {
      const source = entry.file ?? entry.Path;
      assert.equal(typeof source, 'string', `${baseline}: 記録ファイル`);
      const file = projectRelative(source);
      if (legacyRecordedSource(file, kinds[index])) files.add(file);
    }
  }
  for (const name of featureDocs) {
    const text = fs.readFileSync(path.join(docs, `${name}.md`), 'utf8');
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith('|')) continue;
      const cells = line.trim().slice(1, -1).split('|').map(cell => cell.trim());
      if (cells.length !== 11 || !/^(UT-[A-Z]{2}-\d{3}|ENV-[A-Z]\d{2})$/.test(cells[0])) continue;
      if (cells[0].startsWith('ENV-')) {
        for (const match of cells[10].matchAll(/([\w-]+\.test\.cjs)/g)) files.add(`tests/unit/${match[1]}`);
      } else {
        for (const match of line.matchAll(/\]\(((?:\.\.\/)+[^)#\s]+?(?:_test\.go|\.test\.cjs))(?:#[^)]*)?\)/g)) {
          files.add(projectRelative(path.resolve(docs, match[1])));
        }
      }
    }
  }
  for (const file of [...files]) {
    const absolute = path.join(root, ...file.split('/'));
    if (!fs.existsSync(absolute)) {
      missingCandidates.add(file);
      files.delete(file);
      continue;
    }
    if (!file.endsWith('.cjs')) continue;
    const text = fs.readFileSync(absolute, 'utf8');
    for (const match of text.matchAll(/require\('\.\/([^']+)'\)/g)) {
      const candidate = projectRelative(path.resolve(root, path.dirname(file), match[1]));
      if (fs.existsSync(path.join(root, ...candidate.split('/')))) files.add(candidate);
      else missingCandidates.add(candidate);
    }
  }
  return { files: [...files].filter(stableDependency), missingCandidates: [...missingCandidates].sort() };
}

function testFileFor(id) {
  return guardIds.includes(id) ? guardTest : evidenceTest;
}

function assertEnvironment() {
  assert.equal(process.version, 'v20.13.1', '指定のNode.jsを使用する');
  const npmPath = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const npm = execFileSync(process.execPath, [npmPath, '--version'], { encoding: 'utf8' }).trim();
  assert.equal(npm, '10.5.2', '指定のnpmを使用する');
  return npm;
}

function run(formal) {
  const npm = assertEnvironment();
  const inputs = captureInputs(root);
  const latest = latestFormalSources(inputs.stateFiles.map(file => ({ file, state: readJson(file) })));
  const legacy = legacySources();
  assert.deepEqual(legacy.missingCandidates, [], '旧基準または項目行の対応ファイルが存在しない');
  const dependencies = new Map(expectedIds.map(id => [id, dependenciesFor(id, testFileFor(id), latest, legacy.files)]));
  const sources = [...new Set([guardTest, evidenceTest, ...[...dependencies.values()].flat()])].sort();
  const before = new Map(sources.map(file => [file, hashFile(root, file)]));
  const now = new Date();
  const two = number => String(number).padStart(2, '0');
  const stamp = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`;
  const prefix = `run-${stamp}-doc-guard-${formal ? 'formal' : 'verify'}-${now.getTime()}`;
  const tapName = `${prefix}.tap`;
  const stateName = `${prefix}-state.json`;
  const tapPath = path.join(docs, tapName);
  const fd = fs.openSync(tapPath, 'wx');
  console.log(`TAP: ${tapPath}`);
  const started = new Date();
  let execution;
  try {
    execution = spawnSync(process.execPath, [
      '--test', '--test-reporter=tap',
      path.join('tests', 'unit', 'doc-consistency.test.cjs'),
      path.join('tests', 'unit', 'doc-guard-evidence.test.cjs'),
    ], { cwd: frontend, stdio: ['ignore', fd, fd] });
  } finally {
    fs.closeSync(fd);
  }
  const finished = new Date();
  if (execution.error) throw execution.error;
  assert.ok(execution.status !== null && !execution.signal, `試験プロセスが中断: ${execution.signal}`);
  const parsed = parseTap(fs.readFileSync(tapPath, 'utf8'));
  assert.equal(execution.status === 0, parsed.summary.fail === 0, '試験終了コードとTAPの失敗件数');
  const inputChanges = compareInputs(inputs, captureInputs(root));
  const sourceChanges = sources.filter(file => hashFile(root, file) !== before.get(file));
  assert.deepEqual(inputChanges, [], '実行中に検査入力が変更されたため正式記録を作成しない');
  assert.deepEqual(sourceChanges, [], '実行中にテスト・依存コードが変更されたため正式記録を作成しない');
  const state = {
    schemaVersion: 2,
    role: '単体試験者',
    formal,
    started: started.toISOString(),
    finished: finished.toISOString(),
    runtime: { node: process.version, npm },
    commands: [
      `frontend: node tests\\unit\\doc-guard-run.cjs ${formal ? '--formal' : '--verify'}`,
      'frontend: node --test --test-reporter=tap tests\\unit\\doc-consistency.test.cjs tests\\unit\\doc-guard-evidence.test.cjs',
    ],
    cases: expectedIds.map(id => ({
      id,
      result: parsed.results.get(id),
      testFile: testFileFor(id),
      testSha256: before.get(testFileFor(id)),
      dependencies: dependencies.get(id).map(file => ({ file, sha256: before.get(file) })),
    })),
    guardInputs: inputs,
    logs: [tapName],
    changedFiles: sourceChanges,
    missingLegacyCandidates: legacy.missingCandidates,
    summary: { ...parsed.summary, exitCode: execution.status },
  };
  validateGuardInputs(state, stateName, loadInputState);
  fs.writeFileSync(path.join(docs, stateName), `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  console.log(`状態: ${path.join(docs, stateName)}`);
  console.log(`結果: ${JSON.stringify(state.summary)}`);
  process.exitCode = execution.status;
}

function inspect(argument) {
  assert.ok(argument, '確認する限定状態ファイルを指定する');
  const absolute = path.resolve(process.cwd(), argument);
  assert.equal(path.dirname(absolute).toLowerCase(), docs.toLowerCase(), '単体試験資料内の状態ファイルを指定する');
  const name = path.basename(absolute);
  assert.match(name, /^run-.*-state\.json$/, '状態ファイル名');
  const state = readJson(`${docsPrefix}${name}`);
  assert.equal(state.schemaVersion, 2, '状態ファイルの版');
  assert.equal(state.role, '単体試験者', '試験担当');
  validateGuardInputs(state, name, loadInputState);
  validateConfirmation(state);
  const changes = compareInputs(state.guardInputs, captureInputs(root), `${docsPrefix}${name}`);
  assert.deepEqual(changes, [], '同期後確認の入力が変更されたため再確認が必要');
  for (const entry of state.cases) {
    for (const dependency of [{ file: entry.testFile, sha256: entry.testSha256 }, ...entry.dependencies]) {
      assert.equal(hashFile(root, dependency.file), dependency.sha256, `同期後確認のコード変更: ${dependency.file}`);
    }
  }
  assert.ok(Array.isArray(state.logs) && state.logs.length === 1, '同期後確認のTAPログ');
  assert.equal(path.basename(state.logs[0]), state.logs[0], 'TAPログ名');
  const parsed = parseTap(fs.readFileSync(path.join(docs, state.logs[0]), 'utf8'));
  for (const entry of state.cases) assert.equal(parsed.results.get(entry.id), entry.result, `${entry.id}: TAPと状態`);
  assert.deepEqual(parsed.summary, {
    tests: state.summary.tests, pass: state.summary.pass, fail: state.summary.fail,
    cancelled: state.summary.cancelled, skipped: state.summary.skipped, todo: state.summary.todo,
  }, 'TAPと状態の集計');
  console.log('同期後確認の入力・コード・全ケース・TAPは記録時と一致しています。');
}

if (process.argv[2] === '--formal' && process.argv.length === 3) run(true);
else if (process.argv[2] === '--verify' && process.argv.length === 3) run(false);
else if (process.argv[2] === '--inspect' && process.argv.length === 4) inspect(process.argv[3]);
else throw new Error('使用方法: node tests\\unit\\doc-guard-run.cjs --formal | --verify | --inspect <限定状態ファイル>');
