import assert from 'node:assert/strict';
import test from 'node:test';

const { ALLOWED_TYPES, validateTitle } = require('../../scripts/check-conventional-commit.js') as {
  ALLOWED_TYPES: string[];
  validateTitle: (title: string) => string[];
};

const { findAgentTextFailures, BYTE_BUDGETS } = require('../../scripts/check-agent-text.js') as {
  findAgentTextFailures: (files: { path: string; content: string }[]) => string[];
  BYTE_BUDGETS: Record<string, number>;
};

const { findLanguageSupportFailures } = require('../../scripts/check-language-support.js') as {
  findLanguageSupportFailures: (input: unknown) => string[];
};

const {
  findDisplayFirstFailures,
  findReadOnlyBoundaryFailures,
  findTestConventionFailures,
  findVscodeSeamFailures
} = require('../../scripts/check-read-only-boundary.js') as {
  findDisplayFirstFailures: (source: string) => string[];
  findReadOnlyBoundaryFailures: (sources: { path: string; content: string }[]) => string[];
  findTestConventionFailures: (tests: { path: string; content: string }[]) => string[];
  findVscodeSeamFailures: (sources: { path: string; content: string }[]) => string[];
};

/**
 * Built at runtime so this test file does not itself look like it imports the
 * editor API to scripts/check-read-only-boundary.js.
 */
function vscodeImportLine(): string {
  return ["import * as vscode from '", 'vscode', "';"].join('');
}

function adapter(overrides: Record<string, unknown> = {}) {  return {
    languageIds: ['go'],
    displayName: 'Go',
    supportLevel: 'stable',
    documentationSource: 'language-service-with-source-fallback',
    sourceFileExtensions: ['go'],
    ...overrides
  };
}

function languageInput(overrides: Record<string, unknown> = {}) {
  const goAdapter = adapter();
  return {
    registry: { defaultLanguageAdapters: [goAdapter] },
    exportNames: new Map([[goAdapter, 'goLanguageAdapter']]),
    packageJson: {
      activationEvents: ['onLanguage:go'],
      contributes: { configuration: { properties: { 'commentDocLens.languages': { default: ['go'] } } } }
    },
    matrix: new Map([['go', { level: 'stable' }]]),
    captures: new Map(),
    fixtureFiles: ['test files/go.go'],
    testSources: [{ name: 'languageAdapters.test.ts', content: 'goLanguageAdapter' }],
    ...overrides
  };
}

test('commit title validator accepts every allowed conventional type', () => {
  for (const type of ALLOWED_TYPES.filter((allowed) => allowed !== 'revert')) {
    assert.deepEqual(validateTitle(`${type}(scope): do something`), [], type);
  }
  assert.deepEqual(validateTitle('feat: add a setting'), []);
  assert.deepEqual(validateTitle('feat(config)!: drop the old setting'), []);
  assert.deepEqual(validateTitle('revert: undo the ranking change'), []);
  assert.deepEqual(validateTitle('chore(main): release comment-doc-lens 0.7.0'), []);
});

test('commit title validator rejects titles the prose rules used to describe', () => {
  assert.notDeepEqual(validateTitle('Feature: add a setting'), []);
  assert.notDeepEqual(validateTitle('feat(Scope): add a setting'), []);
  assert.notDeepEqual(validateTitle('[codex] feat: add a setting'), []);
  assert.notDeepEqual(validateTitle('feat(config):'), []);
  assert.notDeepEqual(validateTitle('revert(scope): undo'), []);
  assert.notDeepEqual(validateTitle(''), []);
});

test('agent text check rejects oversized, duplicated, and source-listing maps', () => {
  const oversized = 'x'.repeat(BYTE_BUDGETS['AGENTS.md'] + 1);
  const files = [
    { path: 'AGENTS.md', content: `${oversized}\nnpm run test\n` },
    { path: 'CLAUDE.md', content: 'Package identity is comment-doc-lens and ids use commentDocLens.toggle.\n' },
    { path: 'docs/README.md', content: 'See src/hintBuilder.ts for the pipeline.\n' }
  ];

  const failures = findAgentTextFailures(files);
  assert.equal(failures.some((failure) => failure.includes('over the')), true);
  assert.equal(failures.some((failure) => failure.includes('command inventory')), true);
  assert.equal(failures.some((failure) => failure.includes('package identity')), true);
  assert.equal(failures.some((failure) => failure.includes('setting id convention')), true);
  assert.equal(failures.some((failure) => failure.includes('source files are read directly')), true);
});

test('agent text check accepts a map that only routes to the docs', () => {
  const files = [
    { path: 'AGENTS.md', content: 'Read [the docs index](docs/README.md).\n' },
    { path: 'CLAUDE.md', content: 'Read [AGENTS.md](AGENTS.md).\n' },
    { path: 'docs/README.md', content: '| [Matrix](language-support.md) | Support levels |\n' }
  ];

  assert.deepEqual(findAgentTextFailures(files), []);
});

test('language support check accepts an adapter that is backed by fixture, test, and matrix', () => {
  assert.deepEqual(findLanguageSupportFailures(languageInput()), []);
});

test('language support check rejects every missing promotion prerequisite', () => {
  const cases: Array<[string, Record<string, unknown>, string]> = [
    ['activation event', { packageJson: { activationEvents: [], contributes: { configuration: { properties: { 'commentDocLens.languages': { default: ['go'] } } } } } }, 'activationEvents'],
    ['default language', { packageJson: { activationEvents: ['onLanguage:go'], contributes: { configuration: { properties: { 'commentDocLens.languages': { default: [] } } } } } }, 'languages default'],
    ['matrix level', { matrix: new Map([['go', { level: 'experimental' }]]) }, 'lists go as experimental'],
    ['missing matrix row', { matrix: new Map() }, 'has no row for go'],
    ['fixture', { fixtureFiles: [] }, 'No fixture file'],
    ['test coverage', { testSources: [{ name: 'other.test.ts', content: 'nothing' }] }, 'must have test coverage']
  ];

  for (const [label, overrides, expected] of cases) {
    const failures = findLanguageSupportFailures(languageInput(overrides));
    assert.equal(
      failures.some((failure) => failure.includes(expected)),
      true,
      `${label}: ${JSON.stringify(failures)}`
    );
  }
});

test('language support check refuses to promote a language whose capture is pending', () => {
  const failures = findLanguageSupportFailures(languageInput({
    captures: new Map([['go', { languageName: 'Go', fixtureRoot: 'test-fixtures/language-service/go', status: 'pending real language-service capture' }]])
  }));

  assert.equal(failures.some((failure) => failure.includes('still records a pending capture')), true);
});

test('language support check requires experimental adapters to record a capture and fixture', () => {
  const experimental = adapter({ supportLevel: 'experimental' });
  const withoutCapture = findLanguageSupportFailures(languageInput({
    registry: { defaultLanguageAdapters: [experimental] },
    exportNames: new Map([[experimental, 'goLanguageAdapter']]),
    matrix: new Map([['go', { level: 'experimental' }]])
  }));
  assert.equal(withoutCapture.some((failure) => failure.includes('has no entry')), true);

  const withCaptureButNoFixture = findLanguageSupportFailures(languageInput({
    registry: { defaultLanguageAdapters: [experimental] },
    exportNames: new Map([[experimental, 'goLanguageAdapter']]),
    matrix: new Map([['go', { level: 'experimental' }]]),
    captures: new Map([['go', { languageName: 'Go', fixtureRoot: 'test-fixtures/language-service/go', status: 'pending' }]])
  }));
  assert.equal(withCaptureButNoFixture.some((failure) => failure.includes('holds no go source file')), true);
});

test('language support check accepts portable named fixture paths for experimental adapters', () => {
  const experimental = adapter({ supportLevel: 'experimental' });
  const result = findLanguageSupportFailures(languageInput({
    registry: { defaultLanguageAdapters: [experimental] },
    exportNames: new Map([[experimental, 'goLanguageAdapter']]),
    matrix: new Map([['go', { level: 'experimental' }]]),
    captures: new Map([['go', { languageName: 'Go', fixtureRoot: 'test-fixtures/language-service/go', status: 'pending' }]]),
    fixtureFiles: ['test-fixtures/language-service/go/order.go']
  }));
  assert.deepEqual(result, []);
});


test('read-only boundary check rejects network, LLM, process, and rewrite calls', () => {
  const sources = [
    { path: 'src/a.ts', content: 'const response = await fetch(url);' },
    { path: 'src/b.ts', content: "import { request } from 'node:https';" },
    { path: 'src/c.ts', content: 'const client = new OpenAI();' },
    { path: 'src/d.ts', content: "import { exec } from 'node:child_process';" },
    { path: 'src/e.ts', content: 'await fs.writeFile(path, source);' },
    { path: 'src/f.ts', content: 'await vscode.workspace.applyEdit(edit);' }
  ];

  const failures = findReadOnlyBoundaryFailures(sources);
  for (const path of ['src/a.ts', 'src/b.ts', 'src/c.ts', 'src/d.ts', 'src/e.ts', 'src/f.ts']) {
    assert.equal(failures.some((failure) => failure.startsWith(path)), true, path);
  }
});

test('read-only boundary check does not flag RegExp.exec', () => {
  assert.deepEqual(
    findReadOnlyBoundaryFailures([{ path: 'src/a.ts', content: 'const match = pattern.exec(line);' }]),
    []
  );
});

test('vscode seam check keeps the editor API inside the seam', () => {
  const failures = findVscodeSeamFailures([
    { path: 'src/extension.ts', content: vscodeImportLine() },
    { path: 'src/vscode/hover.ts', content: vscodeImportLine() },
    { path: 'src/hintBuilder.ts', content: vscodeImportLine() }
  ]);

  assert.equal(failures.length, 1);
  assert.match(failures[0], /src\/hintBuilder\.ts/);
});

test('VS Code boundary also recognizes side-effect and spaced literal imports', () => {
  const statements = [
    ['import ', "'vscode';"].join(''),
    ['import ( ', '"vscode" );'].join(''),
    ['require (', "'vscode' );"].join('')
  ];
  for (const content of statements) {
    assert.equal(findVscodeSeamFailures([{ path: 'src/hintBuilder.ts', content }]).length, 1);
    assert.equal(findVscodeSeamFailures([{ path: 'src/vscode/hover.ts', content }]).length, 0);
    const testImports = "import test from 'node:test';\nimport assert from 'node:assert/strict';\n";
    assert.equal(findTestConventionFailures([{ path: 'test/example.test.ts', content: testImports + content }]).length, 1);
  }
  assert.deepEqual(findVscodeSeamFailures([{ path: 'src/a.ts', content: "import('vscode-like')" }]), []);
});


test('display-first check requires the interactions guard before tooltip and location', () => {
  assert.deepEqual(
    findDisplayFirstFailures([
      'async resolveInlayHint() {',
      '  if (!config.enableHintInteractions) { return inlayHint; }',
      '  labelPart.tooltip = docs;',
      '  labelPart.location = location;',
      '}'
    ].join('\n')),
    []
  );

  assert.equal(findDisplayFirstFailures('labelPart.tooltip = docs;').length, 1);
  assert.equal(
    findDisplayFirstFailures([
      'labelPart.tooltip = docs;',
      'if (!config.enableHintInteractions) { return inlayHint; }'
    ].join('\n')).length,
    1
  );
});

test('test convention check requires node:test and forbids the editor API', () => {
  const failures = findTestConventionFailures([
    { path: 'test/a.test.ts', content: "import test from 'node:test';" },
    { path: 'test/b.test.ts', content: `import assert from 'node:assert/strict';\n${vscodeImportLine()}` }
  ]);

  assert.equal(failures.some((failure) => failure.includes('node:assert/strict')), true);
  assert.equal(failures.some((failure) => failure.includes('must not import vscode')), true);
  assert.deepEqual(
    findTestConventionFailures([
      { path: 'test/ok.test.ts', content: "import test from 'node:test';\nimport assert from 'node:assert/strict';" }
    ]),
    []
  );
});
