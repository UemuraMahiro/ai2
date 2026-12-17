'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { checkDefinitionSyntax } = require('./check-definition-syntax.cjs');

function fixture(run) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'uem-syntax-test-'));
  try {
    for (const relative of [
      'templates\\agents\\one.agent.md',
      'templates\\claude\\agents\\one.md',
      'templates\\skills\\one\\SKILL.md',
      'templates\\claude\\skills\\one\\SKILL.md',
    ]) {
      const file = path.join(root, relative);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, '---\nname: one\ndescription: valid\n---\nbody\n');
    }
    for (const relative of ['templates\\copilot\\settings.json', 'templates\\claude\\settings.json']) {
      const file = path.join(root, relative);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, '{}');
    }
    run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('accepts valid YAML and JSON', () => fixture((root) => {
  assert.equal(checkDefinitionSyntax(root), 4);
}));

test('rejects invalid YAML anywhere in frontmatter', () => fixture((root) => {
  fs.writeFileSync(path.join(root, 'templates\\agents\\one.agent.md'), '---\nname: one\nextra: [broken\n---\n');
  assert.throws(() => checkDefinitionSyntax(root), /Invalid YAML/);
}));

test('rejects duplicate YAML keys', () => fixture((root) => {
  fs.writeFileSync(path.join(root, 'templates\\skills\\one\\SKILL.md'), '---\nname: one\nname: other\n---\n');
  assert.throws(() => checkDefinitionSyntax(root), /Invalid YAML/);
}));

test('rejects invalid JSON settings', () => fixture((root) => {
  fs.writeFileSync(path.join(root, 'templates\\claude\\settings.json'), '{"permissions":');
  assert.throws(() => checkDefinitionSyntax(root), /Invalid or unreadable JSON/);
}));
