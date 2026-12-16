import * as vscode from 'vscode';
import { readCommentDocLensConfig, toResolverOptions } from '../../../src/config';
import { CommentDocLensInlayHintProvider } from '../../../src/extension';
import { createLanguageRegistry, defaultLanguageAdapters } from '../../../src/languages/languageRegistry';
import { DocumentationResolver } from '../../../src/documentationResolver';
import { VscodeDocumentationLookup } from '../../../src/vscode/documentationLookup';
import { DiagnosticsSession } from '../../../src/vscode/diagnostics';

export function createProvider() {
  const diagnostics = new DiagnosticsSession({ appendLine() {} });
  const config = readCommentDocLensConfig(vscode.workspace.getConfiguration('commentDocLens'));
  const resolver = new DocumentationResolver(new VscodeDocumentationLookup(diagnostics), toResolverOptions(config));
  const provider = new CommentDocLensInlayHintProvider(
    resolver, createLanguageRegistry(defaultLanguageAdapters), diagnostics,
    config
  );
  return { provider, resolver };
}
