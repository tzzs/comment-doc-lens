const ALLOWED_TYPES = ['feat', 'fix', 'refactor', 'perf', 'docs', 'test', 'build', 'ci', 'chore', 'revert'];

const TITLE_PATTERN = /^([a-z]+)(?:\(([a-z0-9][a-z0-9._/-]*)\))?(!)?: (\S.*)$/;
const AGENT_PREFIX_PATTERN = /^\[[^\]]+\]/;

/**
 * Validates a commit subject or pull request title against the repository's
 * Conventional Commits rules.
 *
 * @param {string} title
 * @returns {string[]} failure messages; empty when the title is valid
 */
function validateTitle(title) {
  const failures = [];

  if (typeof title !== 'string' || title.trim().length === 0) {
    return ['title is empty'];
  }

  const candidate = title.trim();

  if (AGENT_PREFIX_PATTERN.test(candidate)) {
    failures.push(`title must not start with a bracketed agent prefix: ${candidate}`);
  }

  const match = TITLE_PATTERN.exec(candidate);
  if (!match) {
    failures.push(`title must match type(scope): description, got: ${candidate}`);
    return failures;
  }

  const [, type, scope, breaking, description] = match;

  if (!ALLOWED_TYPES.includes(type)) {
    failures.push(`type must be one of ${ALLOWED_TYPES.join(', ')}, got: ${type}`);
  }

  if (scope !== undefined && scope !== scope.toLowerCase()) {
    failures.push(`scope must be lowercase, got: ${scope}`);
  }

  if (type === 'revert' && scope !== undefined) {
    failures.push('revert commits must use the form "revert: description"');
  }

  if (breaking === '!' && type === 'revert') {
    failures.push('revert commits must not use the breaking-change marker');
  }

  return failures;
}

function main(argv) {
  const titles = argv.slice(2);

  if (titles.length === 0) {
    console.error('Usage: node scripts/check-conventional-commit.js "<title>" ["<title>" ...]');
    process.exit(2);
  }

  let failed = false;
  for (const title of titles) {
    const failures = validateTitle(title);
    if (failures.length > 0) {
      failed = true;
      console.error(`Invalid commit or pull request title: ${title}`);
      for (const failure of failures) {
        console.error(`- ${failure}`);
      }
    }
  }

  if (failed) {
    process.exit(1);
  }

  console.log(`Conventional commit title check passed for ${titles.length} title(s).`);
}

if (require.main === module) {
  main(process.argv);
}

module.exports = { ALLOWED_TYPES, validateTitle };
