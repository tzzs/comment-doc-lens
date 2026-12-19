const { execFileSync } = require('node:child_process');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const { basename, extname, join, posix } = require('node:path');

const root = process.cwd();

const MATRIX_PATH = 'docs/language-support.md';
const EVIDENCE_PATH = 'docs/language-service-evidence.md';
const REGISTRY_OUTPUT = 'out/src/languages/languageRegistry.js';

const FIXTURE_ROOTS = ['test files', 'test-fixtures', 'test/integration/fixtures'];
const LANGUAGE_SERVICE_FIXTURE_ROOT = 'test-fixtures/language-service';

function loadRegistry() {
  if (!existsSync(join(root, REGISTRY_OUTPUT))) {
    try {
      execFileSync('npx', ['tsc', '-p', '.'], { cwd: root, stdio: 'inherit' });
    } catch {
      return undefined;
    }
  }

  // eslint-disable-next-line global-require
  return require(join(root, REGISTRY_OUTPUT));
}

function readIfExists(path) {
  const absolute = join(root, path);
  return existsSync(absolute) ? readFileSync(absolute, 'utf8') : '';
}

function sectionOf(content, heading) {
  const start = content.indexOf(heading);
  if (start === -1) {
    return '';
  }
  const rest = content.slice(start + heading.length);
  const next = rest.search(/\n## /);
  return next === -1 ? rest : rest.slice(0, next);
}

function tableRows(content) {
  return content
    .split('\n')
    .filter((line) => line.trim().startsWith('|'))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()));
}

/** Reads the "当前支持" matrix into languageId -> support level. */
function readSupportMatrix(content) {
  const rows = tableRows(sectionOf(content, '## 当前支持'));
  const matrix = new Map();

  for (const cells of rows) {
    if (cells.length < 3) {
      continue;
    }
    const languageId = /^`([a-z]+)`$/.exec(cells[1]);
    const level = /^`(stable|experimental|planned)`$/.exec(cells[2]);
    if (languageId && level) {
      matrix.set(languageId[1], { level: level[1], row: cells.join(' | ') });
    }
  }

  return matrix;
}

/**
 * Reads the evidence document into languageId -> capture record.
 * The language id is derived from the fixture root recorded in the fixture map,
 * so no language name is hard-coded here.
 */
function readEvidenceCaptures(content) {
  const captures = new Map();

  for (const cells of tableRows(sectionOf(content, '## Fixture Map'))) {
    if (cells.length < 2) {
      continue;
    }
    const fixtureRoot = /`([^`]+)`/.exec(cells[1]);
    if (fixtureRoot) {
      captures.set(basename(fixtureRoot[1]), { languageName: cells[0], fixtureRoot: fixtureRoot[1] });
    }
  }

  const sections = content.split(/^## /m).slice(1);
  for (const section of sections) {
    const heading = section.slice(0, section.indexOf('\n')).trim();
    if (!heading.endsWith(' Evidence')) {
      continue;
    }
    const name = heading.replace(/ Evidence$/, '');
    const status = /Current status:\s*(.+)/.exec(section);
    if (!status) {
      continue;
    }
    for (const [languageId, capture] of captures) {
      if (capture.languageName === name) {
        captures.set(languageId, { ...capture, status: status[1].trim() });
      }
    }
  }

  return captures;
}

function collectFixtureFiles(fixtureRoots = FIXTURE_ROOTS) {
  const files = [];

  const walk = (directory) => {
    if (!existsSync(join(root, directory))) {
      return;
    }
    for (const entry of readdirSync(join(root, directory), { withFileTypes: true })) {
      const child = `${directory}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(child);
      } else {
        files.push(child);
      }
    }
  };

  for (const fixtureRoot of fixtureRoots) {
    walk(fixtureRoot);
  }

  return files;
}

function collectTestSources() {
  const sources = [];
  const testDir = join(root, 'test');
  if (!existsSync(testDir)) {
    return sources;
  }
  for (const entry of readdirSync(testDir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('.test.ts')) {
      sources.push({ name: entry.name, content: readFileSync(join(testDir, entry.name), 'utf8') });
    }
  }
  return sources;
}

function findCapture(captures, adapter) {
  for (const languageId of adapter.languageIds) {
    if (captures.has(languageId)) {
      return captures.get(languageId);
    }
  }
  return undefined;
}

/**
 * @param {object} input
 * @param {{defaultLanguageAdapters: readonly object[]}} input.registry
 * @param {Map<string, {name: string}>} input.exportNames adapter value -> exported symbol name
 * @param {object} input.packageJson
 * @param {Map<string, {level: string}>} input.matrix
 * @param {Map<string, {status?: string, fixtureRoot: string}>} input.captures
 * @param {string[]} input.fixtureFiles
 * @param {{name: string, content: string}[]} input.testSources
 * @returns {string[]} failure messages
 */
function findLanguageSupportFailures(input) {
  const {
    registry,
    exportNames,
    packageJson,
    matrix,
    captures,
    fixtureFiles,
    testSources
  } = input;
  const failures = [];

  const activationEvents = packageJson.activationEvents ?? [];
  const defaultLanguages = packageJson.contributes?.configuration?.properties?.['commentDocLens.languages']?.default ?? [];

  for (const adapter of registry.defaultLanguageAdapters) {
    const exportName = exportNames.get(adapter) ?? adapter.displayName;

    for (const languageId of adapter.languageIds) {
      if (!activationEvents.includes(`onLanguage:${languageId}`)) {
        failures.push(`package.json activationEvents must include onLanguage:${languageId} for the ${adapter.displayName} adapter.`);
      }
      if (!defaultLanguages.includes(languageId)) {
        failures.push(`package.json commentDocLens.languages default must include ${languageId} for the ${adapter.displayName} adapter.`);
      }
      const entry = matrix.get(languageId);
      if (!entry) {
        failures.push(`${MATRIX_PATH} has no row for ${languageId} (${adapter.displayName}).`);
      } else if (entry.level !== adapter.supportLevel) {
        failures.push(`${MATRIX_PATH} lists ${languageId} as ${entry.level} but the adapter declares ${adapter.supportLevel}.`);
      }
    }

    const hasFixture = fixtureFiles.some(
      (file) => adapter.sourceFileExtensions.includes(extname(file).replace('.', ''))
    );
    if (!hasFixture) {
      failures.push(`No fixture file with extension ${adapter.sourceFileExtensions.join('/')} exists for the ${adapter.displayName} adapter.`);
    }

    const coveredByTest = testSources.some((source) => source.content.includes(exportName));
    if (!coveredByTest) {
      failures.push(`No unit test references ${exportName}; the ${adapter.displayName} adapter must have test coverage.`);
    }

    if (adapter.supportLevel === 'experimental') {
      const capture = findCapture(captures, adapter);
      if (!capture) {
        failures.push(`The ${adapter.displayName} adapter is experimental but has no entry in ${EVIDENCE_PATH}.`);
      } else if (!capture.status) {
        failures.push(`The ${adapter.displayName} adapter is experimental but ${EVIDENCE_PATH} records no capture status for it.`);
      }

      if (capture) {
        const fixtureRoot = posix.join(LANGUAGE_SERVICE_FIXTURE_ROOT, posix.basename(capture.fixtureRoot));
        const fixtureExists = fixtureFiles.some(
          (file) => file.startsWith(`${fixtureRoot}/`)
            && adapter.sourceFileExtensions.includes(extname(file).replace('.', ''))
        );
        if (!fixtureExists) {
          failures.push(`The ${adapter.displayName} adapter is experimental but ${fixtureRoot} holds no ${adapter.sourceFileExtensions.join('/')} source file.`);
        }
      }
    }
  }

  // Promotion gate: a language whose capture is still pending may not be stable.
  for (const [languageId, capture] of captures) {
    if (!capture.status || !/pending/i.test(capture.status)) {
      continue;
    }
    const adapter = registry.defaultLanguageAdapters.find((candidate) => candidate.languageIds.includes(languageId));
    if (adapter && adapter.supportLevel === 'stable') {
      failures.push(`${languageId} is marked stable but ${EVIDENCE_PATH} still records a pending capture: ${capture.status}`);
    }
  }

  return failures;
}

function main() {
  const registry = loadRegistry();
  if (!registry) {
    console.error('Language support check failed:');
    console.error(`- Cannot build the language registry: run "npm run compile" first (${REGISTRY_OUTPUT}).`);
    process.exit(1);
  }

  const exportNames = new Map();
  for (const [name, value] of Object.entries(registry)) {
    if (name.endsWith('LanguageAdapter') && value && typeof value === 'object') {
      exportNames.set(value, name);
    }
  }

  const failures = findLanguageSupportFailures({
    registry,
    exportNames,
    packageJson: JSON.parse(readIfExists('package.json')),
    matrix: readSupportMatrix(readIfExists(MATRIX_PATH)),
    captures: readEvidenceCaptures(readIfExists(EVIDENCE_PATH)),
    fixtureFiles: collectFixtureFiles(),
    testSources: collectTestSources()
  });

  if (failures.length > 0) {
    console.error('Language support check failed:');
    for (const failure of failures) {
      console.error(`- ${failure}`);
    }
    process.exit(1);
  }

  console.log('Language support check passed.');
}

if (require.main === module) {
  main();
}

module.exports = {
  findLanguageSupportFailures,
  readEvidenceCaptures,
  readSupportMatrix
};
