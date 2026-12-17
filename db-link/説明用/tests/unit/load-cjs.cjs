const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..', '..');

function loadCjs(relative, dependencies, globals = {}) {
  const filename = path.join(root, relative);
  const module = { exports: {} };
  const context = vm.createContext({
    URL, AbortController, AggregateError, Buffer, console,
    setTimeout, clearTimeout, ...globals,
  });
  const wrapper = vm.runInContext(`(function(require, module, exports, __dirname) {
${fs.readFileSync(filename, 'utf8')}
})`, context, { filename });
  wrapper(name => {
    if (!Object.hasOwn(dependencies, name)) throw new Error(`Unexpected dependency: ${name}`);
    return dependencies[name];
  }, module, module.exports, path.dirname(filename));
  return module.exports;
}

function clock() {
  let now = 0;
  let serial = 0;
  const timers = new Map();
  class ClockDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  }
  const globals = {
    Date: ClockDate,
    setTimeout(fn, ms) {
      const id = ++serial;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
  };
  async function flush() {
    for (let i = 0; i < 40; i++) await Promise.resolve();
  }
  async function advance(ms) {
    const end = now + ms;
    await flush();
    while (true) {
      const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      now = next[1].at;
      timers.delete(next[0]);
      next[1].fn();
      await flush();
    }
    now = end;
    await flush();
  }
  return { globals, advance, flush, get pending() { return timers.size; } };
}

module.exports = { root, loadCjs, clock };
