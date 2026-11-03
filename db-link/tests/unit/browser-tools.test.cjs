const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { root, clock } = require('./load-cjs.cjs');

async function probe(options = {}) {
  const calls = { launches: [], closed: [], logs: [], errors: [], pages: [] };
  const process = { version: options.node ?? 'v20.13.1', exitCode: undefined };
  const requirePlaywright = {
    chromium: {
      async launch(settings) {
        calls.launches.push(settings);
        const channel = settings.channel;
        if (options.launchFails === channel) throw new Error('unit launch denied');
        let connected = true;
        return {
          version: () => options.wrongVersion === channel ? '0.0.0.0' :
            channel === 'chrome' ? '156.0.8078.48' : '156.0.4314.42',
          async newPage() {
            calls.pages.push(channel);
            if (options.pageFails === channel) throw new Error('unit page denied');
            return { async evaluate(fn) { return options.wrongEvaluation === channel ? 0 : fn(); } };
          },
          async close() {
            calls.closed.push(channel);
            if (options.closeFails === channel) throw new Error('unit close denied');
            connected = false;
          },
          isConnected: () => connected,
        };
      },
    },
  };
  const dependency = name => {
    if (name === 'node:assert/strict') return assert;
    if (name === '@playwright/test') return requirePlaywright;
    if (name === '@playwright/test/package.json') return { version: options.tool ?? '1.64.1' };
    throw new Error(`Unexpected dependency: ${name}`);
  };
  dependency.resolve = () => 'C:\\unit-only\\node_modules\\@playwright\\test\\index.js';
  const vm = require('node:vm');
  const context = vm.createContext({ process, console: {
    log: value => calls.logs.push(JSON.parse(value)), error: error => calls.errors.push(error),
  } });
  const filename = path.join(root, 'tests', 'browser', 'probe.cjs');
  vm.runInContext(`(function(require) {${fs.readFileSync(filename, 'utf8')}\n})`,
    context, { filename })(dependency);
  await clock().flush();
  return { calls, process };
}

test('ENV-P01 probe covers both channels with exact runtime versions, 42 evaluation, headless and closure', async () => {
  const result = await probe();
  assert.equal(result.process.exitCode, undefined);
  assert.deepEqual(result.calls.launches.map(item => ({ ...item })), [
    { channel: 'chrome', headless: true, timeout: 15000 },
    { channel: 'msedge', headless: true, timeout: 15000 },
  ]);
  assert.deepEqual(result.calls.pages, ['chrome', 'msedge']);
  assert.deepEqual(result.calls.closed, ['chrome', 'msedge']);
  for (const log of result.calls.logs.filter(item => item.pageCreated)) assert.equal(log.javascriptResult, 42);
  assert.equal(result.calls.logs[0].formal, false);
  assert.equal(result.calls.errors.length, 0);
});

test('ENV-P02 Node/tool mismatch blocks launch without substituting another runtime', async () => {
  for (const options of [{ node: 'v24.21.0' }, { tool: '1.15.0' }]) {
    const result = await probe(options);
    assert.equal(result.process.exitCode, 1);
    assert.equal(result.calls.launches.length, 0);
    assert.equal(result.calls.errors.length, 1);
  }
});

test('ENV-P03 either channel launch/page/version/evaluation/close failure fails the probe', async () => {
  for (const channel of ['chrome', 'msedge']) {
    for (const kind of ['launchFails', 'pageFails', 'wrongVersion', 'wrongEvaluation', 'closeFails']) {
      const result = await probe({ [kind]: channel });
      assert.equal(result.process.exitCode, 1, `${kind}:${channel}`);
      assert.equal(result.calls.errors.length, 1);
      assert.equal(result.calls.launches.length, channel === 'chrome' ? 1 : 2);
      if (kind !== 'launchFails') assert.ok(result.calls.closed.includes(channel));
      assert.equal(result.calls.logs.some(item => item.channel === channel && item.closed), kind !== 'closeFails' && kind !== 'launchFails');
    }
  }
});

async function limited(options = {}) {
  const calls = { writes: [], owned: 0, launch: 0 };
  const process = { version: options.node ?? 'v20.13.1', exitCode: undefined };
  const time = clock();
  const realRequire = name => {
    if (name === '@playwright/test/package.json') return { version: options.tool ?? '1.64.1' };
    throw new Error(`Unexpected dependency ${name}`);
  };
  const dependencies = {
    'node:assert/strict': assert,
    'node:fs': {
      readdirSync: () => ['index-unit.js', 'index-unit.css'],
      readFileSync(file) {
        if (options.assetMismatch && file.includes(`${path.sep}dist${path.sep}`)) return Buffer.from('different');
        return Buffer.from(path.basename(file));
      },
      writeFileSync(file, content, settings) {
        calls.writes.push({ file, result: JSON.parse(content), flag: settings.flag });
      },
    },
    'node:path': path,
    'node:crypto': { createHash },
    '@playwright/test': { chromium: { launch: async () => {
      calls.launch++;
      throw new Error('unit browser launch denied');
    } }, expect() { assert.fail('No page work in these boundary tests'); } },
    './verification-runtime.cjs': {
      environmentEvidence: () => ({ marker: 'unit environment' }),
      describeError: error => ({ message: error.message }),
      assetTasks() { assert.fail('Launch must precede asset tasks'); },
      async fetchBody() { return { items: Array.from({ length: 60 }, (_, index) => ({ index })) }; },
      async withOwnedServer(settings, evidence, work) {
        calls.owned++;
        assert.equal(settings.port, 8765);
        assert.match(settings.exe, /build\\db-link.exe$/);
        if (options.occupied) throw new Error('unit occupied port');
        await work(async () => {});
      },
    },
  };
  // Preserve require.resolve and package metadata without loading real browsers.
  const vm = require('node:vm');
  const filename = path.join(root, 'tests', 'browser', 'limited-check.cjs');
  const dependency = name => Object.hasOwn(dependencies, name) ? dependencies[name] : realRequire(name);
  dependency.resolve = () => 'C:\\unit-only\\node_modules\\@playwright\\test\\index.js';
  vm.runInContext(`(function(require, __dirname) {${fs.readFileSync(filename, 'utf8')}\n})`,
    vm.createContext({ ...time.globals, process, console: { log() {} }, Buffer, URL }),
    { filename })(dependency, path.dirname(filename));
  await time.flush();
  assert.equal(calls.writes.length, 1);
  return { calls, process, evidence: calls.writes[0].result };
}

test('ENV-P04 limited runner rejects invalid versions/assets before owned server startup and records failure', async () => {
  for (const options of [{ node: 'v24.21.0' }, { tool: '1.15.0' }, { assetMismatch: true }]) {
    const state = await limited(options);
    assert.equal(state.process.exitCode, 1);
    assert.equal(state.calls.owned, 0);
    assert.equal(state.evidence.status, 'failed');
    assert.equal(state.evidence.errors.length, 1);
    assert.equal(state.evidence.formal, false);
    assert.equal(state.evidence.officialStable, 'unverified');
    assert.equal(state.calls.writes[0].flag, 'wx');
    assert.match(state.calls.writes[0].file, /implementation-20261029-ir02-04-\d+\.json$/);
  }
});

test('ENV-P05 occupied port or launch failure propagates through the runner into exclusive evidence', async () => {
  for (const occupied of [true, false]) {
    const state = await limited({ occupied });
    assert.equal(state.process.exitCode, 1);
    assert.equal(state.calls.owned, 1);
    assert.equal(state.calls.launch, occupied ? 0 : 1);
    assert.equal(state.evidence.status, 'failed');
    assert.match(state.evidence.errors[0].message, occupied ? /occupied port/ : /launch denied/);
    assert.equal(state.evidence.checks.length, 0);
  }
});

test('ENV-C01 dependency declarations, isolated lock and npm acquisition settings retain approved values', () => {
  const read = relative => JSON.parse(fs.readFileSync(path.join(root, relative), 'utf8'));
  const frontend = read('frontend\\package.json');
  assert.deepEqual(frontend.engines, { node: '20.13.1', npm: '10.5.2' });
  assert.deepEqual(frontend.devDependencies, { typescript: '5.9.3', vite: '6.4.1' });
  assert.equal(frontend.packageManager, 'npm@10.5.2');
  assert.equal(frontend.overrides, undefined);
  const frontendLock = read('frontend\\package-lock.json');
  for (const name of ['typescript', 'vite']) {
    assert.equal(frontendLock.packages[`node_modules/${name}`].version, frontend.devDependencies[name]);
  }
  const browser = read('tests\\browser\\package.json');
  const lock = read('tests\\browser\\package-lock.json');
  assert.deepEqual(browser.engines, frontend.engines);
  assert.equal(browser.packageManager, 'npm@10.5.2');
  assert.deepEqual(browser.devDependencies, { '@playwright/test': '1.64.1' });
  assert.deepEqual(Object.keys(lock.packages).sort(),
    ['', 'node_modules/@playwright/test', 'node_modules/playwright', 'node_modules/playwright-core'].sort());
  for (const name of ['@playwright/test', 'playwright', 'playwright-core']) {
    const dependency = lock.packages[`node_modules/${name}`];
    assert.equal(dependency.version, '1.64.1');
    assert.equal(dependency.engines.node, '>=20');
    assert.ok(dependency.resolved.startsWith(`https://registry.npmjs.org/${name}/-/`));
    assert.match(dependency.integrity, /^sha512-[A-Za-z0-9+/]+={0,2}$/);
  }
  assert.deepEqual(lock.packages[''].engines, browser.engines);
  assert.equal(lock.packages['node_modules/@playwright/test'].dependencies.playwright, '1.64.1');
  assert.equal(lock.packages['node_modules/playwright'].dependencies['playwright-core'], '1.64.1');
  const npmrc = Object.fromEntries(fs.readFileSync(path.join(root, 'tests', 'browser', '.npmrc'), 'utf8')
    .trim().split(/\r?\n/).map(line => {
      const split = line.indexOf('=');
      return [line.slice(0, split), line.slice(split + 1)];
    }));
  assert.deepEqual(npmrc, { registry: 'https://registry.npmjs.org/', proxy: 'null', 'https-proxy': 'null',
    cache: './.npm-cache', 'engine-strict': 'true', audit: 'false', fund: 'false', 'ignore-scripts': 'true',
    'fetch-retries': '0', 'fetch-timeout': '30000' });
});
