const { existsSync, readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');

const root = process.cwd();

const SRC_DIR = 'src';
const VSCODE_SEAM_DIR = 'src/vscode';
const EXTENSION_ENTRY = 'src/extension.ts';

const FORBIDDEN_IN_SOURCE = [
  { pattern: /\bfetch\s*\(/, reason: 'the extension must not send data over the network' },
  { pattern: /from ['"]node:https?['"]/, reason: 'the extension must not send data over the network' },
  { pattern: /require\(['"]node:https?['"]\)/, reason: 'the extension must not send data over the network' },
  { pattern: /\bXMLHttpRequest\b/, reason: 'the extension must not send data over the network' },
  { pattern: /\bWebSocket\b/, reason: 'the extension must not send data over the network' },
  { pattern: /\baxios\b/, reason: 'the extension must not send data over the network' },
  { pattern: /openai|anthropic|claude-3|gemini/i, reason: 'the extension must not call an LLM' },
  { pattern: /\bchild_process\b/, reason: 'the extension must not spawn processes' },
  { pattern: /(?<![.\w])(?:exec|execSync|execFile|execFileSync|spawn|spawnSync)\s*\(/, reason: 'the extension must not spawn processes' },
  { pattern: /\b(?:writeFile|writeFileSync|appendFile|appendFileSync|createWriteStream)\b/, reason: 'the extension must not rewrite files' },
  { pattern: /\bapplyEdit\s*\(/, reason: 'the extension must not rewrite source' }
];

function listSourceFiles(directory = SRC_DIR) {
  const files = [];
  const absolute = join(root, directory);
  if (!existsSync(absolute)) {
    return files;
  }
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const child = `${directory}/${entry.name}`;
    if (entry.isDirectory()) {
      files.push(...listSourceFiles(child));
    } else if (entry.name.endsWith('.ts')) {
      files.push(child);
    }
  }
  return files;
}

function importsVscode(content) {
  return /\b(?:from|import)\s+(['"])vscode\1/.test(content) ||
    /\b(?:require|import)\s*\(\s*(['"])vscode\1\s*\)/.test(content);
}

/** @param {{path: string, content: string}[]} sources */
function findVscodeSeamFailures(sources) {
  const failures = [];
  for (const { path, content } of sources) {
    if (!importsVscode(content)) {
      continue;
    }
    const inSeam = path === EXTENSION_ENTRY || path.startsWith(`${VSCODE_SEAM_DIR}/`);
    if (!inSeam) {
      failures.push(`${path} imports vscode; only ${EXTENSION_ENTRY} and ${VSCODE_SEAM_DIR}/ may touch the editor API.`);
    }
  }
  return failures;
}

/** @param {{path: string, content: string}[]} sources */
function findReadOnlyBoundaryFailures(sources) {
  const failures = [];
  for (const { path, content } of sources) {
    for (const { pattern, reason } of FORBIDDEN_IN_SOURCE) {
      const match = pattern.exec(content);
      if (match) {
        failures.push(`${path} uses "${match[0]}": ${reason}.`);
      }
    }
  }
  return failures;
}

/** @param {string} extensionSource */
function findDisplayFirstFailures(extensionSource) {
  const failures = [];
  const lines = extensionSource.split('\n');
  const guardIndex = lines.findIndex((line) => line.includes('enableHintInteractions'));

  if (guardIndex === -1) {
    return [`${EXTENSION_ENTRY} no longer gates hint interactions on the enableHintInteractions setting.`];
  }
  if (!/if\s*\(/.test(lines[guardIndex])) {
    failures.push(`${EXTENSION_ENTRY}:${guardIndex + 1} must guard hint interactions with an early return.`);
  }
  for (let index = 0; index < guardIndex; index += 1) {
    if (/\.(?:tooltip|location)\s*=/.test(lines[index])) {
      failures.push(`${EXTENSION_ENTRY}:${index + 1} attaches tooltip or location before the enableHintInteractions guard.`);
    }
  }
  return failures;
}

/** @param {{path: string, content: string}[]} tests */
function findTestConventionFailures(tests) {
  const failures = [];
  for (const { path, content } of tests) {
    if (!/from ['"]node:test['"]/.test(content)) {
      failures.push(`${path} must use the node:test runner.`);
    }
    if (!/from ['"]node:assert\/strict['"]/.test(content)) {
      failures.push(`${path} must use node:assert/strict.`);
    }
    if (importsVscode(content)) {
      failures.push(`${path} must not import vscode; unit tests mock the injected interfaces instead.`);
    }
  }
  return failures;
}

function readSources(paths) {
  return paths.map((path) => ({ path, content: readFileSync(join(root, path), 'utf8') }));
}

function listTestFiles() {
  const testDir = join(root, 'test');
  if (!existsSync(testDir)) {
    return [];
  }
  return readdirSync(testDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.test.ts'))
    .map((entry) => `test/${entry.name}`);
}

function main() {
  const sourcePaths = listSourceFiles();
  const failures = [
    ...findVscodeSeamFailures(readSources(sourcePaths)),
    ...findReadOnlyBoundaryFailures(readSources(sourcePaths)),
    ...findDisplayFirstFailures(readFileSync(join(root, EXTENSION_ENTRY), 'utf8')),
    ...findTestConventionFailures(readSources(listTestFiles()))
  ];

  if (failures.length > 0) {
    console.error('Read-only boundary check failed:');
    for (const failure of failures) {
      console.error(`- ${failure}`);
    }
    process.exit(1);
  }

  console.log('Read-only boundary check passed.');
}

if (require.main === module) {
  main();
}

module.exports = {
  findDisplayFirstFailures,
  findReadOnlyBoundaryFailures,
  findTestConventionFailures,
  findVscodeSeamFailures
};
