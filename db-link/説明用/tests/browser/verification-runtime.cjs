const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { createHash } = require('node:crypto');
const execute = promisify(execFile);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function environmentEvidence() {
  const files = ['limited-check.cjs', 'verification-runtime.cjs', 'failure-check.cjs', 'probe.cjs', 'package-lock.json'];
  return { node: process.version, os: { platform: process.platform, arch: process.arch, release: os.release() },
    scripts: files.map(file => ({ file,
      sha256: createHash('sha256').update(fs.readFileSync(path.join(__dirname, file))).digest('hex') })) };
}

async function deadline(work, ms, description) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(work),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${description}: timeout after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function waitUntil(check, ms, description) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() >= end) throw new Error(`${description}: timeout after ${ms}ms`);
    await delay(25);
  }
}

function assetTasks() {
  const pending = [];
  let failure;
  return {
    add(work) {
      pending.push(deadline(work, 10000, 'Asset verification').then(
        () => ({ error: null }),
        error => ({ error }),
      ));
    },
    async drain() {
      const outcomes = await Promise.all(pending);
      const errors = outcomes.filter(item => item.error !== null).map(item => item.error);
      if (errors.length) {
        failure ??= new AggregateError(errors, 'Asset verification failed');
        throw failure;
      }
    },
  };
}

async function fetchBody(url, format, ms = 10000) {
  assert.ok(format === 'json' || format === 'text');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`HTTP body timeout after ${ms}ms: ${url}`)), ms);
  try {
    const response = await fetch(url, { signal: controller.signal, redirect: 'error' });
    assert.equal(response.status, 200, url);
    return await response[format]();
  } finally {
    clearTimeout(timer);
  }
}

async function availablePort(port) {
  const socket = net.createServer();
  await new Promise((resolve, reject) => {
    socket.once('error', reject);
    socket.listen(port, '127.0.0.1', resolve);
  });
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
}

function alive(server) {
  assert.ok(Number.isInteger(server.pid) && server.pid > 0, 'Owned server has no PID');
  assert.equal(server.exitCode, null, 'Owned server exited');
  assert.equal(server.signalCode, null, 'Owned server was terminated');
}

async function verifyOwner(server, port) {
  alive(server);
  assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
  const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const { stdout } = await execute(powershell, ['-NoProfile', '-NonInteractive', '-Command',
    `$ErrorActionPreference='Stop'; $rows=@(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object { $_.LocalPort -eq ${port} } | Select-Object LocalAddress,OwningProcess); ConvertTo-Json -InputObject $rows -Compress`,
  ], { timeout: 10000, windowsHide: true });
  alive(server);
  const listeners = JSON.parse(stdout.replace(/^\uFEFF/, '').trim());
  assert.ok(Array.isArray(listeners), 'Listener query did not return an array');
  assert.equal(listeners.length, 1, 'Expected exactly one owned listener');
  assert.equal(listeners[0].LocalAddress, '127.0.0.1', 'Unexpected listener address');
  assert.equal(listeners[0].OwningProcess, server.pid, 'Listener PID is not the owned child');
  return { port, pid: server.pid, address: listeners[0].LocalAddress, checkedAt: new Date().toISOString() };
}

async function withOwnedServer(options, evidence, work) {
  await availablePort(options.port);
  const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'db-link-limited-'));
  evidence.storage = isolated;
  let server;
  evidence.server = { stdout: '', stderr: '', ownership: [] };
  let spawnError;
  let launchFailed = false;
  const failures = [];
  const own = async () => {
    if (spawnError) throw spawnError;
    const ownership = await verifyOwner(server, options.port);
    evidence.server.ownership.push(ownership);
  };
  try {
    server = spawn(options.exe, options.args ?? [], {
      env: { ...process.env, LOCALAPPDATA: isolated }, windowsHide: true,
    });
    evidence.server.pid = server.pid;
    server.on('error', error => {
      spawnError = error;
      if (!Number.isInteger(server.pid) || server.pid <= 0) launchFailed = true;
    });
    server.stdout.on('data', data => { evidence.server.stdout += data; });
    server.stderr.on('data', data => { evidence.server.stderr += data; });
    await waitUntil(() => {
      if (spawnError) throw spawnError;
      return Number.isInteger(server.pid) && server.pid > 0;
    }, 10000, 'Owned server launch');
    await waitUntil(() => {
      if (spawnError) throw spawnError;
      alive(server);
      return evidence.server.stdout.includes(options.readyText);
    }, 10000, 'Owned server bind notification');
    await own();
    await work(own);
    await own();
  } catch (error) {
    failures.push(error);
  } finally {
    try {
      if (server && !launchFailed && server.exitCode === null && server.signalCode === null) {
        assert.ok(Number.isInteger(server.pid) && server.pid > 0, 'Owned server cleanup has no confirmed PID');
        if (!server.kill()) throw new Error('Failed to terminate owned child');
        await waitUntil(() => server.exitCode !== null || server.signalCode !== null,
          10000, 'Owned server cleanup');
      }
      evidence.server.stopped = !server || launchFailed || server.exitCode !== null || server.signalCode !== null;
      assert.equal(evidence.server.stopped, true, 'Owned server cleanup unconfirmed');
      fs.rmSync(isolated, { recursive: true });
      evidence.storageRemoved = !fs.existsSync(isolated);
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length) throw new AggregateError(failures, failures.map(error => error.message).join('; '));
}

function describeError(error) {
  return { name: error.name, message: error.message, stack: error.stack,
    errors: error instanceof AggregateError ? error.errors.map(describeError) : undefined };
}

module.exports = { assetTasks, fetchBody, availablePort, verifyOwner, withOwnedServer, describeError, environmentEvidence };
