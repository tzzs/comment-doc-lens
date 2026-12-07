const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const root = process.cwd();

/**
 * Agent-map files are the text an agent loads automatically. They must route a
 * reader to the source of truth instead of restating it: package.json owns the
 * command inventory, the source tree owns the architecture, and the repo checks
 * own the naming rules.
 */
const AGENT_MAP_FILES = ['AGENTS.md', 'CLAUDE.md', 'docs/README.md'];

const BYTE_BUDGETS = {
  'AGENTS.md': 1400,
  'CLAUDE.md': 1400,
  'docs/README.md': 3200
};

const FORBIDDEN_PATTERNS = [
  { pattern: /\bnpm (?:run|test|install)\b/, reason: 'the command inventory lives in package.json' },
  { pattern: /comment-doc-lens/, reason: 'the package identity is enforced by scripts/check-harness-docs.js' },
  { pattern: /commentDocLens\./, reason: 'the command and setting id convention is enforced by scripts/check-harness-docs.js' },
  { pattern: /\b[\w./-]+\.ts\b/, reason: 'source files are read directly instead of being listed in agent instructions' }
];

/** @param {{path: string, content: string}[]} files */
function findAgentTextFailures(files) {
  const failures = [];

  for (const file of AGENT_MAP_FILES) {
    const entry = files.find((candidate) => candidate.path === file);
    // Existence is owned by scripts/check-harness-docs.js; this check only
    // bounds the text of the map files that are present.
    if (!entry) {
      continue;
    }

    const size = Buffer.byteLength(entry.content, 'utf8');
    const budget = BYTE_BUDGETS[file];
    if (size > budget) {
      failures.push(`${file} is ${size} bytes, over the ${budget} byte budget for agent-facing text.`);
    }

    for (const { pattern, reason } of FORBIDDEN_PATTERNS) {
      const match = pattern.exec(entry.content);
      if (match) {
        failures.push(`${file} restates information that a check already owns: "${match[0]}" (${reason}).`);
      }
    }
  }

  return failures;
}

function main() {
  const files = AGENT_MAP_FILES.map((path) => ({
    path,
    content: existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : ''
  }));

  const failures = findAgentTextFailures(files);

  if (failures.length > 0) {
    console.error('Agent text check failed:');
    for (const failure of failures) {
      console.error(`- ${failure}`);
    }
    process.exit(1);
  }

  console.log('Agent text check passed.');
}

if (require.main === module) {
  main();
}

module.exports = { AGENT_MAP_FILES, BYTE_BUDGETS, FORBIDDEN_PATTERNS, findAgentTextFailures };
