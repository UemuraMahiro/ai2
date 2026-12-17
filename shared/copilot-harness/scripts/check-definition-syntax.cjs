'use strict';

const fs = require('node:fs');
const path = require('node:path');

function checkDefinitionSyntax(root) {
  let version;
  try {
    version = require('yaml/package.json').version;
  } catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    throw new Error('Required YAML parser 2.8.3 is not installed.');
  }
  if (version !== '2.8.3') {
    throw new Error('Required YAML parser 2.8.3 is not installed; refusing another version.');
  }
  const YAML = require('yaml');
  const templates = path.join(root, 'templates');
  const files = [];
  for (const relative of ['agents', path.join('claude', 'agents')]) {
    const directory = path.join(templates, relative);
    const agents = fs.readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md'));
    if (agents.length === 0) throw new Error(`No agent definitions: ${relative}`);
    files.push(...agents.map((entry) => path.join(directory, entry.name)));
  }
  for (const relative of ['skills', path.join('claude', 'skills')]) {
    const directory = path.join(templates, relative);
    const skills = fs.readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory());
    if (skills.length === 0) throw new Error(`No skill definitions: ${relative}`);
    files.push(...skills.map((entry) => path.join(directory, entry.name, 'SKILL.md')));
  }
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const match = /^(?:\uFEFF)?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
    if (!match) throw new Error(`Missing frontmatter: ${path.relative(root, file)}`);
    const document = YAML.parseDocument(match[1], { uniqueKeys: true });
    if (document.errors.length > 0) {
      const error = document.errors[0];
      throw new Error(`Invalid YAML: ${path.relative(root, file)} (${error.code})`);
    }
    if (!YAML.isMap(document.contents)) {
      throw new Error(`YAML frontmatter must be a mapping: ${path.relative(root, file)}`);
    }
  }
  for (const relative of [path.join('copilot', 'settings.json'), path.join('claude', 'settings.json')]) {
    const file = path.join(templates, relative);
    try {
      JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      throw new Error(`Invalid or unreadable JSON: ${path.relative(root, file)}`, { cause: error });
    }
  }
  return files.length;
}

if (require.main === module) {
  try {
    const count = checkDefinitionSyntax(path.resolve(__dirname, '..'));
    console.log(`Syntax checked: ${count} YAML frontmatters and 2 JSON settings files.`);
    console.log('Markdown body semantics and effective host behavior were not checked.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { checkDefinitionSyntax };
