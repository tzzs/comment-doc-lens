import { resolve } from 'node:path';
import { runTests } from '@vscode/test-electron';

async function main(): Promise<void> {
  const extensionDevelopmentPath = resolve(__dirname, '../../..');
  const extensionTestsPath = resolve(__dirname, './suite/index');
  const fixtureWorkspacePath = resolve(extensionDevelopmentPath, 'test/integration/fixtures/workspace');

  await runTests({
    vscodeExecutablePath: process.env.VSCODE_EXECUTABLE_PATH,
    extensionDevelopmentPath,
    extensionTestsPath,
    launchArgs: [
      fixtureWorkspacePath,
      '--disable-gpu',
      '--disable-workspace-trust',
      '--skip-welcome',
      '--skip-release-notes'
    ]
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
