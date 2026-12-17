const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

// 既存のTypeScript依存で実ソースを読み、テスト用ビルド成果物や追加依存を作らない。
// stubsはCSS等TypeScript以外のimport指定子を、指定したモジュール値へ置き換える（未指定時は従来どおり）。
function loadSource(entry, globals = {}, stubs = {}) {
  const root = path.resolve(__dirname, '..', '..', 'src');
  const context = vm.createContext({
    URLSearchParams, AbortController, setTimeout, clearTimeout, ...globals,
  });
  const cache = new Map();
  function load(filename) {
    const resolved = path.resolve(filename);
    if (cache.has(resolved)) return cache.get(resolved).exports;
    const source = fs.readFileSync(resolved, 'utf8');
    const output = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      fileName: resolved,
      reportDiagnostics: true,
    });
    const errors = (output.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error);
    if (errors.length) {
      throw new Error(errors.map(d => ts.flattenDiagnosticMessageText(d.messageText, '\n')).join('\n'));
    }
    const module = { exports: {} };
    cache.set(resolved, module);
    const localRequire = specifier => {
      if (Object.hasOwn(stubs, specifier)) return stubs[specifier];
      if (!specifier.startsWith('.')) throw new Error(`Unexpected source dependency: ${specifier}`);
      return load(path.resolve(path.dirname(resolved), `${specifier}.ts`));
    };
    const wrapper = vm.runInContext(
      `(function(require, module, exports) {${output.outputText}\n})`, context, { filename: resolved },
    );
    wrapper(localRequire, module, module.exports);
    return module.exports;
  }
  return load(path.join(root, entry));
}

module.exports = { loadSource };
