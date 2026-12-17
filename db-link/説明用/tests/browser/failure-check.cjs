const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');
const { spawnSync } = require('node:child_process');
const { assetTasks, fetchBody, availablePort, verifyOwner, withOwnedServer, describeError, environmentEvidence } =
  require('./verification-runtime.cjs');

async function unusedPort() {
  const listener = net.createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  return port;
}

if (process.argv[2] === '--fixture') {
  const port = Number(process.argv[3]);
  const mode = process.argv[4];
  if (mode === 'exit') {
    process.exitCode = 7;
  } else {
    const listener = http.createServer((request, response) => {
      if (mode === 'headers-stall') return;
      response.writeHead(200, { 'Content-Type': 'application/json' });
      if (mode === 'body-stall') {
        response.write('{"items":');
        return;
      }
      response.end('{"items":[]}');
    });
    listener.listen(port, '127.0.0.1', () => {
      if (mode !== 'no-ready') console.log('READY');
    });
  }
} else if (process.argv[2] === '--asset-child') {
  const tasks = assetTasks();
  tasks.add(() => { throw new Error('immediate asset assertion'); });
  setTimeout(async () => {
    try {
      await tasks.drain();
      process.exitCode = 3;
    } catch (error) {
      assert.match(error.errors[0].message, /immediate asset assertion/);
      console.log('captured without unhandled rejection');
    }
  }, 50);
} else {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

async function main() {
  const evidence = { date: new Date().toISOString(), formal: false, environment: environmentEvidence(), cases: [], errors: [] };
  const log = path.resolve(__dirname, '..', '..', 'docs', 'tests', 'unit',
    `implementation-20261029-ir02-04-failure-${Date.now()}.json`);
  async function check(id, mode, action, expectedError, launch = {}) {
    const port = await unusedPort();
    const run = {};
    let caught;
    try {
      await withOwnedServer({ exe: process.execPath, args: [__filename, '--fixture', String(port), mode],
        port, readyText: 'READY\n', ...launch }, run, own => action(port, own));
    } catch (error) {
      caught = error;
    }
    if (expectedError) {
      assert.ok(caught, `${id}: expected failure`);
      assert.match(caught.message, expectedError);
    } else if (caught) {
      throw caught;
    }
    assert.equal(run.server.stopped, true);
    assert.equal(run.storageRemoved, true);
    assert.equal(fs.existsSync(run.storage), false);
    if (mode === 'spawn-failure') {
      assert.equal(run.server.pid, undefined);
      assert.equal(run.server.ownership.length, 0);
      assert.equal(caught.errors[0].code, 'ENOENT');
      assert.equal(caught.errors.length, 1, 'Launch failure must not trigger a kill failure');
    }
    await availablePort(port);
    evidence.cases.push({ id, status: 'pass', run, detected: caught && describeError(caught) });
  }
  try {
    const child = spawnSync(process.execPath, [__filename, '--asset-child'], { encoding: 'utf8', timeout: 5000 });
    assert.equal(child.status, 0, child.stderr);
    assert.match(child.stdout, /captured without unhandled rejection/);
    evidence.cases.push({ id: 'IR02-immediate-rejection-delayed-drain', status: 'pass', stdout: child.stdout });
    await check('IR02-asset-error-cleanup', 'normal', async () => {
      const tasks = assetTasks();
      tasks.add(() => assert.equal(503, 200, 'asset HTTP status'));
      tasks.add(() => { throw new Error('asset hash mismatch'); });
      tasks.add(() => Promise.reject(new Error('asset body read failure')));
      await new Promise(resolve => setTimeout(resolve, 50));
      await tasks.drain();
    }, /Asset verification failed/);
    for (const mode of ['headers-stall', 'body-stall']) {
      await check(`IR03-${mode}`, mode, async port => {
        const started = Date.now();
        await assert.rejects(fetchBody(`http://127.0.0.1:${port}`, 'json', 150),
          error => /timeout|abort/i.test(error.message));
        const elapsed = Date.now() - started;
        assert.ok(elapsed >= 100 && elapsed < 3000, `timeout elapsed ${elapsed}`);
        throw new Error(`expected timeout detected in ${elapsed}ms`);
      }, /expected timeout detected/);
    }
    await check('IR04-wrong-listener-pid', 'normal', async port => {
      await verifyOwner({ pid: process.pid, exitCode: null, signalCode: null }, port);
    }, /Listener PID is not the owned child/);
    await check('IR04-early-child-exit', 'exit', async () => {
      throw new Error('must not reach HTTP work');
    }, /Owned server exited/);
    await check('ENV-R10-native-spawn-failure', 'spawn-failure', () => {
      assert.fail('Failed spawn must not reach work');
    }, /ENOENT/, { exe: path.join(__dirname, `missing-exe-${Date.now()}.exe`) });
    await check('ENV-R10-synchronous-spawn-error', 'invalid-launch', () => {
      assert.fail('Invalid launch must not reach work');
    }, /file.*string/i, { exe: null });
    await check('ENV-R10-started-without-ready', 'no-ready', () => {
      assert.fail('Missing bind notification must not reach work');
    }, /Owned server bind notification: timeout after 10000ms/);
    await check('IR04-occupied-port-preserved', 'normal', async (port, own) => {
      await assert.rejects(availablePort(port), { code: 'EADDRINUSE' });
      const blocked = {};
      await assert.rejects(withOwnedServer({ exe: process.execPath, port, readyText: 'READY\n' }, blocked,
        async () => { throw new Error('must not run'); }), { code: 'EADDRINUSE' });
      assert.equal(blocked.server, undefined);
      await own();
      assert.deepEqual(await fetchBody(`http://127.0.0.1:${port}`, 'json'), { items: [] });
    });
    await check('normal-response-and-owner-cleanup', 'normal', async (port, own) => {
      assert.deepEqual(await fetchBody(`http://127.0.0.1:${port}`, 'json'), { items: [] });
      await own();
    });
    evidence.status = 'pass';
  } catch (error) {
    evidence.status = 'failed';
    evidence.errors.push(describeError(error));
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(log, JSON.stringify(evidence, null, 2), { flag: 'wx' });
    console.log(JSON.stringify({ status: evidence.status, cases: evidence.cases.length, log, errors: evidence.errors }));
  }
}
