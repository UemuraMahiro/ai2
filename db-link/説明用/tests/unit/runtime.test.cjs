const assert = require('node:assert/strict');
const { test } = require('node:test');
const { EventEmitter } = require('node:events');
const { promisify } = require('node:util');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { loadCjs, clock } = require('./load-cjs.cjs');

function setup(options = {}) {
  const time = clock();
  const calls = { spawn: [], queries: [], killed: 0, removed: [], closed: 0, fetch: [] };
  const isolated = 'C:\\unit-only\\db-link-limited-unique';
  let exists = true;
  const child = new EventEmitter();
  Object.assign(child, { pid: 4321, exitCode: null, signalCode: null,
    stdout: new EventEmitter(), stderr: new EventEmitter(),
    kill() {
      calls.killed++;
      if (options.killFails || child.pid === undefined) return false;
      if (!options.killStalls) child.signalCode = 'SIGTERM';
      return true;
    },
  });
  const execFile = () => assert.fail('promisify custom entry expected');
  execFile[promisify.custom] = async (...args) => {
    calls.queries.push(args);
    if (options.queryError) throw options.queryError;
    if (options.exitDuringQuery) child.exitCode = 1;
    return { stdout: options.queryOutput ?? JSON.stringify([
      { LocalAddress: '127.0.0.1', OwningProcess: 4321 },
    ]) };
  };
  const api = loadCjs('tests\\browser\\verification-runtime.cjs', {
    'node:assert/strict': assert,
    'node:fs': {
      mkdtempSync(prefix) { assert.match(prefix, /db-link-limited-$/); return isolated; },
      rmSync(directory, settings) {
        assert.equal(directory, isolated);
        assert.equal(settings.recursive, true);
        calls.removed.push(directory);
        if (options.removeFails) throw new Error('unit removal denied');
        exists = false;
      },
      existsSync: () => exists,
      readFileSync: file => Buffer.from(path.basename(file)),
    },
    'node:os': { tmpdir: () => 'C:\\unit-only', release: () => 'unit-os' },
    'node:path': path,
    'node:child_process': {
      execFile,
      spawn(...args) {
        calls.spawn.push(args);
        if (options.syncSpawnError) throw options.syncSpawnError;
        if (options.spawnError) {
          child.pid = undefined;
          time.globals.setTimeout(() => child.emit('error', options.spawnError), options.spawnErrorDelay ?? 0);
        } else if (options.earlyExit) {
          child.exitCode = 7;
        } else if (!options.noReady) {
          time.globals.setTimeout(() => {
            child.stdout.emit('data', Buffer.from('REA'));
            child.stdout.emit('data', Buffer.from('DY\n'));
          }, 0);
        }
        return child;
      },
    },
    'node:net': {
      createServer() {
        const socket = new EventEmitter();
        socket.listen = (port, host, resolve) => {
          assert.equal(port, 8765);
          assert.equal(host, '127.0.0.1');
          if (options.occupied) socket.emit('error', Object.assign(new Error('unit occupied'), { code: 'EADDRINUSE' }));
          else resolve();
        };
        socket.close = callback => { calls.closed++; callback(options.closeError); };
        return socket;
      },
    },
    'node:util': { promisify },
    'node:crypto': { createHash },
  }, {
    ...time.globals,
    process: { env: { SystemRoot: 'C:\\Windows', LOCALAPPDATA: 'C:\\user-data' },
      version: 'v20.13.1', platform: 'win32', arch: 'x64' },
    fetch: async (...args) => {
      calls.fetch.push(args);
      if (options.fetch) return options.fetch(...args);
      return { status: 200, json: async () => ({ items: [7] }), text: async () => 'unit response' };
    },
  });
  const serverOptions = { exe: 'C:\\unit-only\\app.exe', port: 8765, readyText: 'READY\n' };
  return { api, time, child, calls, isolated, serverOptions };
}
const messages = error => [error.message, ...(error.errors ?? []).flatMap(messages)].join('\n');

test('ENV-R01 asset success, immediate rejection and body rejection are collected without unhandled rejection', async () => {
  const state = setup();
  const tasks = state.api.assetTasks();
  tasks.add(() => 42);
  tasks.add(() => { throw new Error('hash mismatch'); });
  tasks.add(() => Promise.reject(new Error('body failed')));
  await state.time.flush();
  await assert.rejects(tasks.drain(), error => {
    assert.deepEqual(error.errors.map(item => item.message), ['hash mismatch', 'body failed']);
    return true;
  });
  const good = state.api.assetTasks();
  good.add(() => 42);
  await good.drain();
  assert.equal(state.time.pending, 0);
});

test('ENV-R02 asset task does not time out at 9999ms, fails at 10000ms and clears timers', async () => {
  const state = setup();
  const tasks = state.api.assetTasks();
  tasks.add(() => new Promise(() => {}));
  let settled = false;
  const outcome = tasks.drain().then(() => assert.fail('must time out'), error => {
    settled = true;
    assert.match(messages(error), /Asset verification: timeout after 10000ms/);
  });
  await state.time.advance(9999);
  assert.equal(settled, false);
  await state.time.advance(1);
  await outcome;
  assert.equal(state.time.pending, 0);
});

test('ENV-R03 HTTP success reads requested format, rejects status/redirect and always clears timeout', async () => {
  const good = setup();
  assert.deepEqual(await good.api.fetchBody('http://127.0.0.1:8765/api/resources', 'json'), { items: [7] });
  assert.equal(await good.api.fetchBody('http://127.0.0.1:8765/', 'text'), 'unit response');
  assert.equal(good.calls.fetch[0][1].redirect, 'error');
  assert.equal(good.time.pending, 0);
  let read = false;
  const bad = setup({ fetch: async () => ({ status: 500, json() { read = true; } }) });
  await assert.rejects(bad.api.fetchBody('http://127.0.0.1:8765/', 'json'), { name: 'AssertionError' });
  assert.equal(read, false);
  assert.equal(bad.time.pending, 0);
  const redirect = setup({ fetch: async (_, settings) => {
    assert.equal(settings.redirect, 'error');
    throw new Error('redirect disallowed');
  } });
  await assert.rejects(redirect.api.fetchBody('http://127.0.0.1:8765/', 'text'), /redirect disallowed/);
  assert.equal(redirect.time.pending, 0);
});

test('ENV-R04 HTTP default deadline aborts both pending headers and pending body at exactly 10000ms', async () => {
  for (const phase of ['headers', 'body']) {
    let signal;
    const state = setup({ fetch: async (_, settings) => {
      signal = settings.signal;
      const stalled = () => new Promise((resolve, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      if (phase === 'headers') return stalled();
      return { status: 200, json: stalled };
    } });
    const outcome = assert.rejects(state.api.fetchBody('http://127.0.0.1:8765/', 'json'),
      /HTTP body timeout after 10000ms/);
    await state.time.advance(9999);
    assert.equal(signal.aborted, false, phase);
    await state.time.advance(1);
    await outcome;
    assert.equal(signal.aborted, true, phase);
    assert.equal(state.time.pending, 0);
  }
});

test('ENV-R05 malformed body and network failures propagate; unsupported format is rejected before fetching', async () => {
  for (const phase of ['network', 'json']) {
    const expected = new Error(`unit ${phase} error`);
    const state = setup({ fetch: async () => {
      if (phase === 'network') throw expected;
      return { status: 200, json: async () => { throw expected; } };
    } });
    await assert.rejects(state.api.fetchBody('http://127.0.0.1:8765/', 'json'), error => error === expected);
    assert.equal(state.time.pending, 0);
  }
  const state = setup();
  await assert.rejects(state.api.fetchBody('http://127.0.0.1:8765/', 'xml'), { name: 'AssertionError' });
  assert.equal(state.calls.fetch.length, 0);
});

test('ENV-R06 ownership requires one IPv4 listener with exact PID and finite PowerShell query', async () => {
  const state = setup();
  const owner = await state.api.verifyOwner(state.child, 8765);
  assert.equal(owner.pid, 4321);
  assert.equal(owner.port, 8765);
  assert.equal(owner.address, '127.0.0.1');
  assert.equal(state.calls.queries[0][0], 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
  assert.equal(state.calls.queries[0][2].timeout, 10000);
  assert.equal(state.calls.queries[0][2].windowsHide, true);
  assert.match(state.calls.queries[0][1].at(-1), /Get-NetTCPConnection.*LocalPort -eq 8765/);
  for (const output of ['[]', '{}', 'invalid JSON',
    '[{"LocalAddress":"127.0.0.1","OwningProcess":999}]',
    '[{"LocalAddress":"0.0.0.0","OwningProcess":4321}]',
    '[{"LocalAddress":"127.0.0.1","OwningProcess":4321},{"LocalAddress":"::1","OwningProcess":4321}]']) {
    const invalid = setup({ queryOutput: output });
    await assert.rejects(invalid.api.verifyOwner(invalid.child, 8765));
  }
});

test('ENV-R07 invalid PID/port, exited child and failed ownership query block confirmation', async () => {
  const query = setup({ queryError: new Error('unit query timeout') });
  await assert.rejects(query.api.verifyOwner(query.child, 8765), /unit query timeout/);
  const exited = setup({ exitDuringQuery: true });
  await assert.rejects(exited.api.verifyOwner(exited.child, 8765), /Owned server exited/);
  for (const port of [0, 65536, 1.5, '8765; exit']) {
    const state = setup();
    await assert.rejects(state.api.verifyOwner(state.child, port), { name: 'AssertionError' });
    assert.equal(state.calls.queries.length, 0);
  }
  for (const patch of [{ pid: undefined }, { exitCode: 1 }, { signalCode: 'SIGTERM' }]) {
    const state = setup();
    Object.assign(state.child, patch);
    await assert.rejects(state.api.verifyOwner(state.child, 8765), { name: 'AssertionError' });
    assert.equal(state.calls.queries.length, 0);
  }
});

test('ENV-R08 owned server isolates storage, records output, confirms ownership and cleans only its child', async () => {
  const state = setup();
  const record = {};
  let work = 0;
  const outcome = state.api.withOwnedServer(state.serverOptions, record, async own => {
    work++;
    state.child.stderr.emit('data', Buffer.from('diagnostic'));
    await own();
  });
  await state.time.advance(0);
  assert.equal(record.server.stdout, 'READY\n');
  assert.equal(work, 0, 'Readiness is observed by the next 25ms poll');
  assert.equal(state.calls.killed, 0);
  await state.time.advance(25);
  await outcome;
  assert.equal(work, 1);
  assert.equal(state.calls.spawn[0][2].env.LOCALAPPDATA, state.isolated);
  assert.equal(state.calls.spawn[0][2].windowsHide, true);
  assert.equal(record.server.pid, 4321);
  assert.equal(record.server.stdout, 'READY\n');
  assert.equal(record.server.stderr, 'diagnostic');
  assert.equal(record.server.ownership.length, 3);
  assert.equal(record.server.stopped, true);
  assert.equal(record.storageRemoved, true);
  assert.deepEqual(state.calls.removed, [state.isolated]);
  assert.equal(state.calls.killed, 1);
  assert.equal(state.time.pending, 0);
});

test('ENV-R09 occupied port and failed preflight close prevent child startup', async () => {
  for (const options of [{ occupied: true }, { closeError: new Error('close failed') }]) {
    const state = setup(options);
    await assert.rejects(state.api.withOwnedServer(state.serverOptions, {}, () => assert.fail('must not run')),
      /unit occupied|close failed/);
    assert.equal(state.calls.spawn.length, 0);
    assert.equal(state.calls.killed, 0);
    assert.deepEqual(state.calls.removed, []);
  }
});

test('ENV-R10 spawn failure, early child exit and missing readiness stop and clean up without HTTP work', async () => {
  const syncError = Object.assign(new TypeError('unit invalid spawn arguments'), { code: 'ERR_INVALID_ARG_TYPE' });
  const spawnError = Object.assign(new Error('unit spawn denied'), { code: 'ENOENT' });
  for (const scenario of [
    { name: 'synchronous spawn exception', options: { syncSpawnError: syncError }, original: syncError, killed: 0 },
    { name: 'asynchronous spawn failure', options: { spawnError, spawnErrorDelay: 50 }, original: spawnError, killed: 0 },
    { name: 'early child exit', options: { earlyExit: true }, killed: 0 },
    { name: 'missing readiness', options: { noReady: true },
      message: 'Owned server bind notification: timeout after 10000ms', killed: 1 },
  ]) {
    const { options } = scenario;
    const state = setup(options);
    const record = {};
    let work = 0;
    let settled = false;
    const outcome = assert.rejects(state.api.withOwnedServer(state.serverOptions, record,
      () => { work++; }), error => {
      assert.equal(error.name, 'AggregateError', scenario.name);
      assert.equal(error.errors.length, 1, scenario.name);
      if (scenario.original) {
        assert.equal(error.errors[0], scenario.original, scenario.name);
        assert.equal(error.errors[0].code, scenario.original.code, scenario.name);
        assert.equal(error.message, scenario.original.message, scenario.name);
      } else if (options.earlyExit) {
        assert.equal(error.errors[0].name, 'AssertionError', scenario.name);
        assert.match(error.errors[0].message, /^Owned server exited(?:\r?\n|$)/, scenario.name);
        assert.equal(error.errors[0].actual, 7, scenario.name);
        assert.equal(error.errors[0].expected, null, scenario.name);
        assert.equal(error.message, error.errors[0].message, scenario.name);
      } else {
        assert.equal(error.errors[0].message, scenario.message, scenario.name);
        assert.equal(error.message, scenario.message, scenario.name);
      }
      return true;
    }).then(() => { settled = true; });
    await state.time.advance(0);
    if (options.spawnError) {
      assert.equal(state.child.pid, undefined);
      assert.equal(record.server.pid, undefined);
      assert.equal(settled, false);
      assert.equal(work, 0);
      assert.equal(state.calls.queries.length, 0);
      assert.equal(state.calls.killed, 0);
      assert.deepEqual(state.calls.removed, []);
      await state.time.advance(25);
      assert.equal(settled, false, 'Do not decide launch failure before the asynchronous error notification');
      assert.equal(state.calls.killed, 0);
      assert.deepEqual(state.calls.removed, []);
      await state.time.advance(25);
    } else if (options.noReady) {
      await state.time.advance(9999);
      assert.equal(settled, false);
      assert.equal(work, 0);
      assert.equal(state.calls.killed, 0);
      assert.deepEqual(state.calls.removed, []);
      await state.time.advance(1);
    }
    await outcome;
    assert.equal(settled, true, scenario.name);
    assert.equal(work, 0, scenario.name);
    assert.equal(state.calls.spawn.length, 1, scenario.name);
    assert.equal(state.calls.spawn[0][2].env.LOCALAPPDATA, state.isolated, scenario.name);
    assert.equal(state.calls.queries.length, 0, scenario.name);
    assert.equal(record.server.ownership.length, 0, scenario.name);
    assert.equal(state.calls.killed, scenario.killed, scenario.name);
    assert.equal(record.server.stopped, true);
    assert.equal(record.storageRemoved, true);
    assert.equal(record.storage, state.isolated);
    assert.deepEqual(state.calls.removed, [state.isolated], scenario.name);
    assert.equal(state.time.pending, 0);
  }
});

test('ENV-R11 wrong listener and failed work propagate original error while ensuring cleanup', async () => {
  for (const wrongOwner of [true, false]) {
    const state = setup(wrongOwner ? { queryOutput: '[{"LocalAddress":"127.0.0.1","OwningProcess":999}]' } : {});
    const record = {};
    let called = false;
    const outcome = assert.rejects(state.api.withOwnedServer(state.serverOptions, record, () => {
      called = true;
      throw new Error('unit work failed');
    }), error => new RegExp(wrongOwner ? 'Listener PID is not' : 'unit work failed').test(messages(error)));
    await state.time.advance(25);
    await outcome;
    assert.equal(called, !wrongOwner);
    assert.equal(record.server.stopped, true);
    assert.equal(record.storageRemoved, true);
    assert.equal(state.calls.killed, 1);
    assert.equal(state.time.pending, 0);
  }
});

test('ENV-R12 cleanup failure remains visible alongside work error; unconfirmed stop preserves storage', async () => {
  for (const options of [{ killFails: true }, { killStalls: true }, { removeFails: true }]) {
    const state = setup(options);
    const record = {};
    let settled = false;
    const outcome = assert.rejects(state.api.withOwnedServer(state.serverOptions, record,
      () => { throw new Error('original work failure'); }), error => {
      const details = messages(error);
      assert.match(details, /original work failure/);
      assert.match(details, /Failed to terminate|cleanup: timeout|unit removal denied/);
      return true;
    }).then(() => { settled = true; });
    await state.time.advance(25);
    assert.equal(state.calls.killed, 1);
    if (options.killStalls) {
      assert.equal(settled, false);
      await state.time.advance(9999);
      assert.equal(settled, false, 'Cleanup must remain pending at 9999ms after kill');
      assert.deepEqual(state.calls.removed, []);
      await state.time.advance(1);
      assert.equal(settled, true, 'Cleanup must reject at 10000ms after kill');
    }
    await outcome;
    if (!options.removeFails) assert.deepEqual(state.calls.removed, []);
    assert.notEqual(record.storageRemoved, true);
    assert.equal(state.time.pending, 0);
  }
});

test('ENV-R13 error serialization retains nested failures and environment evidence covers source hashes', () => {
  const state = setup();
  const description = state.api.describeError(new AggregateError([new Error('inner')], 'outer'));
  assert.equal(description.name, 'AggregateError');
  assert.equal(description.message, 'outer');
  assert.equal(description.errors[0].message, 'inner');
  const evidence = state.api.environmentEvidence();
  assert.equal(evidence.node, 'v20.13.1');
  assert.deepEqual({ ...evidence.os }, { platform: 'win32', arch: 'x64', release: 'unit-os' });
  assert.equal(evidence.scripts.length, 5);
  assert.deepEqual(Array.from(evidence.scripts, entry => entry.file),
    ['limited-check.cjs', 'verification-runtime.cjs', 'failure-check.cjs', 'probe.cjs', 'package-lock.json']);
  for (const entry of evidence.scripts) {
    assert.equal(entry.sha256, createHash('sha256').update(entry.file).digest('hex'));
  }
});
