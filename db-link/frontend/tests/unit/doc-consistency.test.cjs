const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { featureDocs, guardTest, changedSince, validateGuardInputs } = require('./doc-guard-evidence.cjs');

// 単体試験資料の結果同期漏れ（再実行後の未反映・MD/CSV不一致・旧ログの流用）を機械的に検知する。
// 資料とテストファイルだけを読み、通信・外部依存・実行時刻に依存しない。
const projectRoot = path.resolve(__dirname, '..', '..', '..');
const docsDir = path.join(projectRoot, 'docs', 'tests', 'unit');
const idPattern = /^(UT-[A-Z]{2}-\d{3}|ENV-[A-Z]\d{2})$/;
const results = new Set(['成功', '失敗', '未実行']);
const pendingMarker = '【現行未実行】';
// この状態ファイルより後の実行記録は、役割・正式/限定・版・開始終了時刻・ケース別ハッシュを必須とする。
const legacyStateCutoff = 'run-20261030-1550-inventory-state.json';
// 基準以前の旧形式状態ファイルは項目IDごとの結果を機械的に引けない。旧正式実行の結果は凍結リストと試験ID・試験日・試験結果が
// 完全一致する項目行だけに認める（日付だけで判定すると、正式実行なしで同日付の成功へ書き換えた行を見逃すため）。
const legacyFile = 'legacy-formal-results-20261030.json';
// 凍結リストの追記・書換えを検知するための件数とダイジェスト（「ID|試験日|試験結果」を改行で連結したSHA-256）。
const legacyCount = 457;
const legacyDigest = '359b2c5ccd3c32b10020fb673daea277e4e59bc3451e82828d3e5afe275353a3';
// 凍結リストの行が根拠とする旧形式の正式状態ファイルと、実行前に記録したファイルハッシュの読み方。
// 記録ハッシュを現行に合わせる書換えを検知するため、状態ファイル自体のSHA-256も固定する。
const legacyBaselines = [
  {
    name: 'run-20261029-145455-environment-state.json',
    sha256: '3e413889afcf2766aef2be45e918d835615f8b8b829103a1eabb7a93d1b16950',
    ids: state => state.caseIds,
    hashes: state => state.hashesBefore,
  },
  {
    name: 'run-20261029-153030-runtime-1793255430138-state.json',
    sha256: 'b29a84c9f5bbfe22c344df3248ec7b9b87239be0317681f3a8a1a81b2516662a',
    ids: state => state.expectedCaseIds,
    hashes: state => state.hashesBefore,
  },
  {
    // 業務の旧正式実行はケース別の記録がないため、凍結リストの業務項目（UT-）すべてを対象とする。
    name: 'run-20261030-0832-business-1793316907920-state.json',
    sha256: 'f4aece3b38f894370f3945eb714a13ba1f38132516a17a96802fa392a351c48e',
    ids: () => null,
    hashes: state => state.before,
  },
];

function read(file) {
  return fs.readFileSync(path.join(docsDir, file), 'utf8').replace(/^\uFEFF/, '');
}

function cells(line) {
  return line.trim().slice(1, -1).split('|').map(cell => cell.trim());
}

function parseMarkdown(name) {
  const items = [];
  const additions = [];
  for (const [index, line] of read(`${name}.md`).split(/\r?\n/).entries()) {
    if (!line.startsWith('|')) continue;
    const row = cells(line);
    if (!idPattern.test(row[0])) continue;
    const where = `${name}.md:${index + 1}`;
    if (row.length === 11) {
      items.push({ id: row[0], kind: row[1], date: row[7], result: row[8], note: row[10], line, where });
    } else if (row.length === 4) {
      const match = /—\s*(成功|失敗|未実行)\s*$/.exec(row[3]);
      assert.ok(match, `${where}: 追加ケース行の対応テスト列は「— 成功/失敗/未実行」で終える`);
      additions.push({ id: row[0], result: match[1], where });
    } else {
      assert.fail(`${where}: ケース行は11列（項目表）か4列（追加ケース表）のどちらかにする（${row.length}列）`);
    }
  }
  return { items, additions };
}

function parseCsv(file) {
  const text = read(file);
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(field); field = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += char;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter(r => r.length > 1 || r[0] !== '');
  assert.equal(header.length, 11, `${file}: 見出しは11列`);
  return body.map((r, index) => {
    assert.equal(r.length, 11, `${file}: データ${index + 1}行目は11列`);
    return { id: r[0], kind: r[1], date: r[7], result: r[8] };
  });
}

const markdown = Object.fromEntries(featureDocs.map(name => [name, parseMarkdown(name)]));
const allItems = featureDocs.flatMap(name => markdown[name].items);
const allAdditions = featureDocs.flatMap(name => markdown[name].additions);
const resultById = new Map([...allItems, ...allAdditions].map(row => [row.id, row]));

function expandIds(text) {
  const ids = [];
  for (const match of text.matchAll(/(UT-[A-Z]{2})-(\d{3})(?:〜(\d{3}))?/g)) {
    const from = Number(match[2]);
    const to = match[3] ? Number(match[3]) : from;
    for (let n = from; n <= to; n++) ids.push(`${match[1]}-${String(n).padStart(3, '0')}`);
  }
  return ids;
}

function sha256(relative) {
  const file = path.join(projectRoot, relative);
  assert.ok(fs.existsSync(file), `状態ファイルの testFile/dependencies が存在しない: ${relative}`);
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function jstDate(iso) {
  return new Date(Date.parse(iso) + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function currentStates() {
  return fs.readdirSync(docsDir)
    .filter(name => /^run-.*-state\.json$/.test(name) && name > legacyStateCutoff)
    .sort()
    .map(name => ({ name, state: JSON.parse(read(name)) }));
}

function latestRuns(formal) {
  const latest = new Map();
  for (const { name, state } of currentStates()) {
    if (state.formal !== formal) continue;
    for (const entry of state.cases) {
      const previous = latest.get(entry.id);
      if (!previous || Date.parse(state.finished) >= Date.parse(previous.finished)) {
        latest.set(entry.id, { ...entry, name, started: state.started, finished: state.finished });
      }
    }
  }
  return latest;
}

test('UT-DC-001 機能別Markdownの項目行と同名CSVで、ID順序・区分・試験日・試験結果が一致する', () => {
  for (const name of featureDocs) {
    const md = markdown[name].items;
    const csv = parseCsv(`${name}.csv`);
    assert.deepEqual(csv.map(row => row.id), md.map(row => row.id), `${name}: MDとCSVのID列（順序込み）`);
    for (const [index, row] of md.entries()) {
      assert.deepEqual([csv[index].kind, csv[index].date, csv[index].result], [row.kind, row.date, row.result],
        `${row.where} ${row.id}: CSVの区分・試験日・試験結果`);
    }
  }
});

test('UT-DC-002 全件CSVは機能別CSVの和集合と件数・ID・試験日・試験結果が一致し、IDが重複しない', () => {
  const all = parseCsv('all-items.csv');
  const ids = all.map(row => row.id);
  assert.equal(new Set(ids).size, ids.length, 'all-items.csv のID重複');
  assert.equal(all.length, allItems.length, '全件CSVと機能別項目行の件数');
  const byId = new Map(all.map(row => [row.id, row]));
  for (const row of allItems) {
    const merged = byId.get(row.id);
    assert.ok(merged, `${row.where} ${row.id}: 全件CSVにない`);
    assert.deepEqual([merged.date, merged.result], [row.date, row.result], `${row.id}: 全件CSVの試験日・試験結果`);
  }
});

test('UT-DC-003 試験結果は成功/失敗/未実行のみで、実行済みは試験日あり・未実行は試験日「—」、ケースIDは全資料で一意', () => {
  const seen = new Map();
  for (const row of [...allItems, ...allAdditions]) {
    assert.ok(!seen.has(row.id), `${row.where} ${row.id}: ${seen.get(row.id)} と重複`);
    seen.set(row.id, row.where);
  }
  for (const row of allItems) {
    assert.ok(results.has(row.result), `${row.where} ${row.id}: 試験結果「${row.result}」`);
    if (row.result === '未実行') assert.equal(row.date, '—', `${row.where} ${row.id}: 未実行の試験日`);
    else assert.match(row.date, /^\d{4}-\d{2}-\d{2}$/, `${row.where} ${row.id}: 実行済みの試験日`);
  }
});

test('UT-DC-004 引継ぎの435項目マッピング表のPASS行は、現行の項目行も成功であり、現行未実行の印がある行は未実行である', () => {
  const lines = read('handoff.md').split(/\r?\n/);
  const anchor = lines.findIndex(line => line.includes('<a id="business-435-item-crosswalk"></a>'));
  assert.notEqual(anchor, -1, 'handoff.md の435項目マッピング節');
  const heading = lines.findIndex((line, index) => index > anchor && /^#{2,4} /.test(line));
  const end = lines.findIndex((line, index) => index > heading && /^#{2,4} /.test(line));
  let checked = 0;
  for (const line of lines.slice(heading + 1, end === -1 ? undefined : end)) {
    if (!line.startsWith('|') || !/pass/i.test(line)) continue;
    const ids = expandIds(cells(line)[0]);
    assert.ok(ids.length, `マッピング行からIDを読めない: ${line}`);
    const expected = line.includes(pendingMarker) ? '未実行' : '成功';
    for (const id of ids) {
      const row = resultById.get(id);
      assert.ok(row, `マッピング表の ${id} が項目資料にない`);
      assert.equal(row.result, expected, `${id}: マッピング表（${expected === '成功' ? 'PASS' : pendingMarker}）と ${row.where} の結果`);
      checked++;
    }
  }
  assert.ok(checked > 0, 'マッピング表のPASS行を1件以上照合する');
});

test('UT-DC-005 基準以後の実行状態ファイルは役割・正式/限定・版・開始終了時刻・ケース別のテストハッシュを持つ', () => {
  for (const { name, state } of currentStates()) {
    assert.equal(state.schemaVersion, 2, `${name}: schemaVersion`);
    assert.equal(state.role, '単体試験者', `${name}: role`);
    assert.equal(typeof state.formal, 'boolean', `${name}: formal（正式=true／限定=false）`);
    assert.ok(Number.isFinite(Date.parse(state.started)) && Number.isFinite(Date.parse(state.finished)) &&
      Date.parse(state.finished) >= Date.parse(state.started), `${name}: started/finished`);
    assert.ok(state.runtime && (state.runtime.go || state.runtime.node), `${name}: runtime.go/node`);
    assert.ok(Array.isArray(state.cases) && state.cases.length > 0, `${name}: cases`);
    for (const entry of state.cases) {
      assert.ok(idPattern.test(entry.id), `${name}: case id ${entry.id}`);
      assert.ok(entry.result === 'pass' || entry.result === 'fail', `${name} ${entry.id}: result`);
      assert.equal(typeof entry.testFile, 'string', `${name} ${entry.id}: testFile`);
      assert.match(entry.testSha256, /^[0-9a-fA-F]{64}$/, `${name} ${entry.id}: testSha256`);
      // 共通ヘルパー・対象ソースの変更でも旧結果を古いと判定できるよう、依存ファイルのハッシュを必須とする。
      assert.ok(Array.isArray(entry.dependencies) && entry.dependencies.length > 0,
        `${name} ${entry.id}: dependencies（共通ヘルパー・対象ソースの file/sha256）`);
      for (const dependency of entry.dependencies) {
        assert.equal(typeof dependency.file, 'string', `${name} ${entry.id}: dependencies.file`);
        assert.notEqual(dependency.file, entry.testFile, `${name} ${entry.id}: dependencies に testFile を重複させない`);
        assert.match(dependency.sha256, /^[0-9a-fA-F]{64}$/, `${name} ${entry.id}: dependencies.sha256`);
      }
    }
    if (state.guardInputs !== undefined ||
        state.cases.some(entry => entry.testFile === guardTest && entry.testSha256.toLowerCase() === sha256(guardTest))) {
      validateGuardInputs(state, name, file => ({
        sha256: sha256(file),
        state: JSON.parse(fs.readFileSync(path.join(projectRoot, file), 'utf8').replace(/^\uFEFF/, '')),
      }));
    }
  }
});

test('UT-DC-006 正式実行の最新結果が資料へ同期され、テスト・依存ファイル変更後の旧結果を成功として残さない', () => {
  for (const [id, run] of latestRuns(true)) {
    const row = resultById.get(id);
    assert.ok(row, `${run.name}: ${id} が項目資料にない`);
    const changed = changedSince(run, sha256);
    if (changed.length) {
      assert.equal(row.result, '未実行', `${row.where} ${id}: ${run.name} 以後に ${changed.join(', ')} が変更されたため再実行待ち`);
      continue;
    }
    assert.equal(row.result, run.result === 'pass' ? '成功' : '失敗', `${row.where} ${id}: ${run.name} の結果を同期する`);
    if (row.date !== undefined) assert.equal(row.date, jstDate(run.started), `${row.where} ${id}: 試験日（JST）`);
  }
});

test('UT-DC-007 表示assertマトリクスと変異回帰リストが参照するケースIDは資料に存在する', () => {
  const guide = read('guide.md').split(/\r?\n/);
  for (const anchor of ['display-assert-matrix', 'mutation-regression']) {
    const start = guide.findIndex(line => line.includes(`<a id="${anchor}"></a>`));
    assert.notEqual(start, -1, `guide.md の ${anchor} 節`);
    const heading = guide.findIndex((line, index) => index > start && /^## /.test(line));
    const end = guide.findIndex((line, index) => index > heading && /^## /.test(line));
    const rows = guide.slice(start, end === -1 ? undefined : end)
      .filter(line => line.startsWith('|') && !/^\|\s*-/.test(line)).slice(1);
    assert.ok(rows.length > 0, `${anchor} 節の表`);
    for (const line of rows) {
      const ids = expandIds(line);
      assert.ok(ids.length || line.includes('未対応'), `${anchor}: ケースIDか「未対応（理由）」を記載する: ${line}`);
      for (const id of ids) assert.ok(resultById.has(id), `${anchor}: ${id} が項目資料にない`);
    }
  }
});

function legacyResults() {
  const frozen = JSON.parse(read(legacyFile));
  assert.ok(Array.isArray(frozen.items), `${legacyFile}: items`);
  const digest = crypto.createHash('sha256')
    .update(frozen.items.map(entry => [entry.id, entry.date, entry.result].join('|')).join('\n')).digest('hex');
  assert.equal(frozen.items.length, legacyCount, `${legacyFile}: 凍結リストの件数を変えない`);
  assert.equal(digest, legacyDigest, `${legacyFile}: 凍結リストを追記・書換えしない（新しい結果はv2の正式状態ファイルで記録する）`);
  return new Map(frozen.items.map(entry => [entry.id, entry]));
}

test('UT-DC-008 成功/失敗の項目行・追加ケース行は最新の正式実行の状態ファイル（凍結リストと完全一致する項目行は旧正式実行）に対応し、限定実行だけを根拠にしない', () => {
  const legacy = legacyResults();
  const additionIds = new Set(allAdditions.map(row => row.id));
  for (const id of legacy.keys()) {
    assert.ok(resultById.has(id) && !additionIds.has(id), `${legacyFile}: ${id} は既存の項目行（追加ケース行以外）にする`);
  }
  const formal = latestRuns(true);
  const limited = latestRuns(false);
  let checked = 0;
  for (const row of [...allItems, ...allAdditions]) {
    if (row.result === '未実行') continue;
    checked++;
    if (formal.has(row.id)) continue;
    const frozen = legacy.get(row.id);
    const isLegacy = row.date !== undefined && frozen !== undefined &&
      frozen.date === row.date && frozen.result === row.result;
    const note = limited.has(row.id) ? `（${limited.get(row.id).name} は限定実行のため根拠にしない）` : '';
    assert.ok(isLegacy, `${row.where} ${row.id}: 「${row.result}」に対応する正式実行の状態ファイルがない${note}`);
  }
  assert.ok(checked > 0, '実行済みの資料行を1件以上照合する');
});

function projectRelative(file) {
  return path.relative(projectRoot, path.resolve(projectRoot, file)).split(path.sep).join('/');
}

// 項目行の対応テスト。業務項目は備考のテストへのリンク、環境項目は備考の「xxx.test.cjs:ENV-…」から特定する。
function legacyTestFiles(row) {
  const files = row.id.startsWith('ENV-')
    ? [...row.note.matchAll(/([\w-]+\.test\.cjs)/g)].map(match => `tests/unit/${match[1]}`)
    : [...row.line.matchAll(/\]\(((?:\.\.\/)+[^)#\s]+?(?:_test\.go|\.test\.cjs))(?:#[^)]*)?\)/g)]
      .map(match => path.posix.normalize(path.posix.join('docs/tests/unit', match[1])));
  return [...new Set(files)];
}

// テスト本体、テストがrequireする共通ヘルパー、旧実行が記録した対象ソース（backendは非テストの.go、frontendはsrc、環境はテスト以外の記録ファイル）。
function legacyDependencies(testFiles, recorded) {
  const files = new Set(testFiles);
  for (const testFile of testFiles) {
    if (testFile.endsWith('.cjs')) {
      const source = path.join(projectRoot, testFile);
      assert.ok(fs.existsSync(source), `対応テストが存在しない: ${testFile}`);
      for (const match of fs.readFileSync(source, 'utf8').matchAll(/require\('\.\/([^']+)'\)/g)) {
        files.add(path.posix.join(path.posix.dirname(testFile), match[1]));
      }
    }
    for (const file of recorded.keys()) {
      if (testFile.startsWith('backend/') && /^backend\/[^/]+\.go$/.test(file) && !file.endsWith('_test.go')) files.add(file);
      if (testFile.startsWith('frontend/tests/') && file.startsWith('frontend/src/')) files.add(file);
      if (testFile.startsWith('tests/unit/') && !file.endsWith('.test.cjs')) files.add(file);
    }
  }
  return [...files];
}

test('UT-DC-009 凍結リストで成功とする項目行は、旧正式実行の記録時から対応テスト・共通ヘルパー・対象ソースが変わっていない（変更後は未実行）', () => {
  const legacy = legacyResults();
  const formal = latestRuns(true);
  const baselines = legacyBaselines.map(baseline => {
    assert.equal(sha256(`docs/tests/unit/${baseline.name}`), baseline.sha256, `${baseline.name}: 旧正式実行の状態ファイルを書き換えない`);
    const state = JSON.parse(read(baseline.name));
    const ids = baseline.ids(state);
    const entries = baseline.hashes(state);
    assert.ok(Array.isArray(entries) && entries.length > 0, `${baseline.name}: 実行前のファイルハッシュ記録`);
    return {
      name: baseline.name,
      finished: Date.parse(state.finished),
      ids: ids ? new Set(ids) : null,
      recorded: new Map(entries.map(entry => [projectRelative(entry.file ?? entry.Path), (entry.sha256 ?? entry.Hash).toLowerCase()])),
    };
  });
  let checked = 0;
  for (const row of allItems) {
    const frozen = legacy.get(row.id);
    if (formal.has(row.id) || !frozen || row.date !== frozen.date || row.result !== frozen.result) continue;
    const baseline = baselines
      .filter(candidate => (candidate.ids ? candidate.ids.has(row.id) : row.id.startsWith('UT-')))
      .sort((a, b) => b.finished - a.finished)[0];
    assert.ok(baseline, `${row.where} ${row.id}: 根拠となる旧正式実行の状態ファイルがない`);
    const testFiles = legacyTestFiles(row);
    assert.ok(testFiles.length > 0, `${row.where} ${row.id}: 備考から対応テストファイルを特定できない`);
    const changed = legacyDependencies(testFiles, baseline.recorded)
      .filter(file => !baseline.recorded.has(file) || baseline.recorded.get(file) !== sha256(file).toLowerCase())
      .map(file => (baseline.recorded.has(file) ? file : `${file}（ハッシュ記録なし）`));
    assert.deepEqual(changed, [],
      `${row.where} ${row.id}: ${baseline.name} 以後に変更されたため、旧正式実行の「${row.result}」を流用せず「—／未実行」にして再実行する`);
    checked++;
  }
  assert.ok(checked > 0, '凍結リストに基づく項目行を1件以上照合する');
});
