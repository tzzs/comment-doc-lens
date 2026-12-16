import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import * as vscode from 'vscode';
import { readCommentDocLensConfig } from '../../../src/config';
import { createProvider } from './provider';

const FIXTURE_ROOT = resolve(__dirname, '../../../../test/integration/fixtures/workspace');

interface HintSnapshot {
  label: string;
  line: number;
  character: number;
  lineEndCharacter: number;
  hasTopLevelTooltip: boolean;
  labelPartCount: number;
  labelTooltipCount: number;
  labelLocationCount: number;
}

export async function run(): Promise<void> {
  await activateCommentDocLens();
  if (process.env.COMMENT_DOC_LENS_BENCHMARK) {
    const { benchmark } = await import('./benchmark');
    await benchmark(resolve(FIXTURE_ROOT, 'order.ts'));
    return;
  }

  await runTest('TypeScript reference shows definition documentation', async () => {
    const expected = [
      'Paid order status.', 'Refunded enum member.', 'Formats the order status label.',
      'Order presenter class.', 'Returns the display label.', 'Shared order metadata.',
      'Object helper for status labels.', 'Formats through the object helper.'
    ];
    const hints = await getHintsForFixture('order.ts', undefined, expected);
    for (const label of expected) assertHintIncludes(hints, label);
  });

  await runTest('JavaScript JSDoc shows definition documentation', async () => {
    const hints = await getHintsForFixture('order.js');
    assertHintIncludes(hints, 'Refunded order status.');
  });

  await runTest('TSX references show useful documentation without tag noise', async () => {
    const hints = await getHintsForFixture('view.tsx');
    assertHintIncludes(hints, 'Ready status shown in the badge.');
    assertNoHintIncludes(hints, 'StatusBadge component.');
  });

  await runTest('inlay hints are positioned at source line ends', async () => {
    const hints = await getHintsForFixture('order.ts');
    assert.ok(hints.length > 0, 'Expected TypeScript fixture to produce hints.');
    assert.ok(
      hints.every((hint) => hint.character === hint.lineEndCharacter),
      `Expected all hints to be at line end: ${JSON.stringify(hints)}`
    );
  });

  await runTest('custom hint prefix is applied through VS Code configuration', async () => {
    const config = vscode.workspace.getConfiguration('commentDocLens');
    await config.update('hintPrefix', 'doc: ', vscode.ConfigurationTarget.Global);
    try {
      await vscode.commands.executeCommand('commentDocLens.refresh');
      const hints = await getHintsForFixture('order.js');
      assert.ok(
        hints.some((hint) => hint.label.startsWith('doc: ')),
        `Expected custom prefix in ${JSON.stringify(hints)}`
      );
    } finally {
      await config.update('hintPrefix', undefined, vscode.ConfigurationTarget.Global);
      await vscode.commands.executeCommand('commentDocLens.refresh');
    }
  });

  await runTest('inlay hints are display-only without hover or jump actions', async () => {
    const hints = await getHintsForFixture('order.ts');
    assert.ok(hints.length > 0, 'Expected TypeScript fixture to produce hints.');
    assert.ok(
      hints.every((hint) => !hint.hasTopLevelTooltip && hint.labelTooltipCount === 0 && hint.labelLocationCount === 0),
      `Expected inlay hints to stay display-only: ${JSON.stringify(hints)}`
    );
  });

  await runTest('inlay hint interactions are opt-in', async () => {
    const config = vscode.workspace.getConfiguration('commentDocLens');
    await config.update('enableHintInteractions', true, vscode.ConfigurationTarget.Global);
    const { provider } = createProvider();
    const token = new vscode.CancellationTokenSource();
    try {
      const hints = await getHintsForFixture('paired.ts');
      const group = hints.find((hint) => hint.label.includes('formatState:'));
      assert.equal(group?.labelPartCount, 2);
      assert.equal(group.labelTooltipCount, 0);
      assert.equal(group.labelLocationCount, 0);

      // executeInlayHintProvider only collects initial hints. Exercise the editor's
      // separate resolve callback with the actual TS hover and definition providers.
      const document = await vscode.workspace.openTextDocument(resolve(FIXTURE_ROOT, 'paired.ts'));
      const range = document.lineAt(group.line).range;
      const [hint] = await provider.provideInlayHints(document, range, token.token);
      const resolved = await provider.resolveInlayHint(hint, token.token);
      assert.ok(Array.isArray(resolved.label));
      assert.deepEqual(resolved.label.map((part) => part.tooltip), ['Formats the state for the order list.', 'Paid in full.']);
      assert.deepEqual(resolved.label.map((part) => part.location?.range.start.line), [1, 6]);
      // A compact line still exposes the folded candidate's docs without a misleading jump.
      const settings = readCommentDocLensConfig(vscode.workspace.getConfiguration('commentDocLens'));
      provider.refresh({ ...settings, maxHintLength: 20 });
      const [compact] = await provider.provideInlayHints(document, range, token.token);
      const details = await provider.resolveInlayHint(compact, token.token);
      assert.ok(Array.isArray(details.label));
      assert.equal(details.label[1].value, ' +1');
      assert.equal(details.label[1].tooltip, 'Paid:\nPaid in full.');
      assert.equal(details.label[1].location, undefined);
      token.cancel();
      assert.deepEqual(await provider.provideInlayHints(document, range, token.token), []);
    } finally {
      token.dispose();
      provider.dispose();
      await config.update('enableHintInteractions', undefined, vscode.ConfigurationTarget.Global);
      await vscode.commands.executeCommand('commentDocLens.refresh');
    }
  });

  await runTest('display cache isolates ranges, cancellation and refresh', async () => {
    const { provider, resolver } = createProvider();
    const token = new vscode.CancellationTokenSource();
    try {
      const document = await vscode.workspace.openTextDocument(resolve(FIXTURE_ROOT, 'paired.ts'));
      const range = document.lineAt(8).range;
      const request = () => provider.provideInlayHints(document, range, token.token);
      const first = await request();
      assert.equal(first.length, 1);
      first.length = 0;
      const [cached] = await request();
      assert.match(labelToString(cached), /Paid in full/);
      assert.deepEqual(await provider.provideInlayHints(document, document.lineAt(0).range, token.token), []);
      resolver.clearCache();
      const settings = readCommentDocLensConfig(vscode.workspace.getConfiguration('commentDocLens'));
      provider.refresh({ ...settings, hintPrefix: 'doc ' });
      assert.match(labelToString((await request())[0]), /^doc /);
      token.cancel();
      assert.deepEqual(await request(), []);
    } finally {
      token.dispose();
      provider.dispose();
    }
  });

  await runTest('Go documentation shows from local source fallback', async () => {
    if (!existsSync(resolve(FIXTURE_ROOT, 'order.go'))) {
      console.log('Skipping Go integration test: fixture file is not available.');
      return;
    }

    const hints = await getHintsForFixture('order.go', 'go');
    assertHintIncludes(hints, 'Paid order status in Go.');
    assertHintIncludes(hints, 'Refunded order status in Go.');
    assertHintIncludes(hints, 'FormatOrderStatus formats an order status in Go.');
    assertHintIncludes(hints, 'DisplayLabel returns the display label in Go.');
  });
}

async function activateCommentDocLens(): Promise<void> {
  const extension = vscode.extensions.getExtension('tanzz.comment-doc-lens');
  assert.ok(extension, 'Expected tanzz.comment-doc-lens to be available in the extension host.');
  await extension.activate();
}

async function runTest(name: string, testBody: () => Promise<void>): Promise<void> {
  try {
    await testBody();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}`);
    throw error;
  }
}

async function getHintsForFixture(
  fileName: string, languageId?: string, expected: string[] = []
): Promise<HintSnapshot[]> {
  let document = await vscode.workspace.openTextDocument(resolve(FIXTURE_ROOT, fileName));
  if (languageId && document.languageId !== languageId) {
    document = await vscode.languages.setTextDocumentLanguage(document, languageId);
  }
  await vscode.window.showTextDocument(document);

  const range = new vscode.Range(
    0,
    0,
    document.lineCount - 1,
    document.lineAt(document.lineCount - 1).text.length
  );

  return retry(async () => {
    const result = await vscode.commands.executeCommand<vscode.InlayHint[]>(
      'vscode.executeInlayHintProvider',
      document.uri,
      range
    );
    return (result ?? []).map((hint) => ({
      label: labelToString(hint),
      line: hint.position.line,
      character: hint.position.character,
      lineEndCharacter: document.lineAt(hint.position.line).text.length,
      hasTopLevelTooltip: Boolean(hint.tooltip),
      labelPartCount: Array.isArray(hint.label) ? hint.label.length : 0,
      labelTooltipCount: Array.isArray(hint.label)
        ? hint.label.filter((part) => Boolean(part.tooltip)).length
        : 0,
      labelLocationCount: Array.isArray(hint.label)
        ? hint.label.filter((part) => Boolean(part.location)).length
        : 0
    }));
  }, expected);
}

async function retry(operation: () => Promise<HintSnapshot[]>, expected: string[]): Promise<HintSnapshot[]> {
  let hints: HintSnapshot[] = [];
  for (let attempt = 0; attempt < 20; attempt++) {
    hints = await operation();
    if (hints.length && expected.every((label) => hints.some((hint) => hint.label.includes(label)))) break;
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 250));
  }
  return hints;
}

function labelToString(hint: vscode.InlayHint): string {
  if (typeof hint.label === 'string') {
    return hint.label;
  }

  return hint.label.map((part) => part.value).join('');
}

function assertHintIncludes(hints: readonly HintSnapshot[], expected: string): void {
  assert.ok(
    hints.some((hint) => hint.label.includes(expected)),
    `Expected one of ${JSON.stringify(hints)} to include ${JSON.stringify(expected)}`
  );
}

function assertNoHintIncludes(hints: readonly HintSnapshot[], unexpected: string): void {
  assert.ok(
    hints.every((hint) => !hint.label.includes(unexpected)),
    `Expected none of ${JSON.stringify(hints)} to include ${JSON.stringify(unexpected)}`
  );
}
