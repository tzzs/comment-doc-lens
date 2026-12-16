import assert from 'node:assert/strict';
import * as vscode from 'vscode';
import { createProvider } from './provider';

export async function benchmark(path: string): Promise<void> {
  const document = await vscode.workspace.openTextDocument(path);
  await vscode.window.showTextDocument(document);
  const range = new vscode.Range(0, 0, document.lineCount - 1, 0);
  const token = new vscode.CancellationTokenSource();
  const { provider, resolver } = createProvider();
  const provide = () => provider.provideInlayHints(document, range, token.token);
  const command = () => vscode.commands.executeCommand<vscode.InlayHint[]>(
    'vscode.executeInlayHintProvider', document.uri, range
  );

  // Warm up the TS server before measuring extension cache misses and hits separately.
  await vscode.commands.executeCommand('vscode.executeHoverProvider', document.uri, new vscode.Position(34, 23));
  let hints = await provide();
  for (let attempt = 0; attempt < 10 && hints.length < 8; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    resolver.clearCache();
    provider.refresh();
    hints = await provide();
  }
  assert.ok(hints.length >= 8, 'Expected the TypeScript language service to return documentation');
  console.log('VS Code', vscode.version, 'order.ts', hints.length, 'hints');
  await measure('provider cold', 15, async () => {
    resolver.clearCache();
    provider.refresh();
    return provide();
  });
  await measure('provider warm', 500, provide);
  await command();
  await measure('editor command warm', 50, command);
  token.dispose();
  provider.dispose();
}

async function measure(name: string, count: number, request: () => Thenable<vscode.InlayHint[]>): Promise<void> {
  const times = [];
  let expected: string[] | undefined;
  for (let i = 0; i < count; i++) {
    const start = performance.now();
    const result = await request();
    times.push(performance.now() - start);
    assert.ok(result.length >= 8);
    const labels = result.map((hint) => typeof hint.label === 'string' ? hint.label : hint.label.map((p) => p.value).join(''));
    expected ??= labels;
    assert.deepEqual(labels, expected);
  }
  times.sort((a, b) => a - b);
  console.log(name, 'n', count, 'median ms', times[Math.floor(count / 2)], 'p95 ms', times[Math.ceil(count * 0.95) - 1]);
}
