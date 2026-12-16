import * as vscode from 'vscode';
import type { SymbolCandidate } from './candidateScanner';
import {
  readCommentDocLensConfig,
  toDiagnosticsSettingsSnapshot,
  toResolverOptions,
  type CommentDocLensConfig
} from './config';
import { mapWithConcurrency, withTimeout } from './async';
import {
  DocumentationResolver,
  MISS_TTL_MS,
  type LocationLike
} from './documentationResolver';
import { buildCommentHints, isLanguageEnabled, selectResolvableCandidates } from './hintBuilder';
import { formatLanguageHealthStatus, LanguageHealthService } from './languageHealth';
import type { LanguageAdapter } from './languages/languageAdapter';
import { resolveProbePosition } from './languages/probe';
import { createLanguageRegistry, defaultLanguageAdapters } from './languages/languageRegistry';
import { VscodeDocumentationLookup } from './vscode/documentationLookup';
import { DiagnosticsSession, type WorkspaceLanguageDiagnosis } from './vscode/diagnostics';
import { VscodeLanguageHealthProbe } from './vscode/languageHealthProbe';

const WORKSPACE_DIAGNOSIS_FILE_LIMIT = 40;
const WORKSPACE_DIAGNOSIS_EXCLUDE = '**/{node_modules,.git,out}/**';
const DOCUMENT_CHANGE_REFRESH_DELAY_MS = 120;
const MAX_INTERACTION_RESOLVES = 4;

export function activate(context: vscode.ExtensionContext): void {
  const outputChannel = vscode.window.createOutputChannel('Comment Doc Lens');
  const diagnostics = new DiagnosticsSession(outputChannel);
  const lookup = new VscodeDocumentationLookup(diagnostics);
  let config = readVscodeConfig();
  const resolver = new DocumentationResolver(
    lookup,
    toResolverOptions(config)
  );
  const languageRegistry = createLanguageRegistry(defaultLanguageAdapters);
  const hintProvider = new CommentDocLensInlayHintProvider(
    resolver,
    languageRegistry,
    diagnostics,
    config
  );
  const languageHealth = new LanguageHealthService(new VscodeLanguageHealthProbe(diagnostics));

  const selector = languageRegistry.getLanguageIds().map((language) => ({ language, scheme: 'file' }));
  context.subscriptions.push(vscode.languages.registerInlayHintsProvider(selector, hintProvider));
  context.subscriptions.push(outputChannel);

  context.subscriptions.push(
    vscode.commands.registerCommand('commentDocLens.refresh', () => {
      resolver.clearCache();
      languageHealth.clearCache();
      hintProvider.refresh();
      diagnostics.record('info', 'Refreshed hints and cleared caches.');
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('commentDocLens.toggle', async () => {
      const config = vscode.workspace.getConfiguration('commentDocLens');
      const enabled = config.get<boolean>('enabled', true);
      await config.update('enabled', !enabled, vscode.ConfigurationTarget.Global);
      diagnostics.record('info', `Toggled Comment Doc Lens ${enabled ? 'off' : 'on'}.`);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('commentDocLens.showLanguageStatus', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        await vscode.window.showInformationMessage('Comment Doc Lens: open a file to inspect language status.');
        return;
      }

      const languageAdapter = languageRegistry.getAdapter(editor.document.languageId);
      if (!languageAdapter) {
        await vscode.window.showInformationMessage(`Comment Doc Lens: ${editor.document.languageId} is not supported.`);
        diagnostics.record('warn', 'Language status requested for unsupported language.', {
          languageId: editor.document.languageId
        });
        return;
      }

      const status = await languageHealth.evaluate({
        languageId: editor.document.languageId,
        adapter: languageAdapter,
        documentUri: editor.document.uri.toString(),
        position: {
          line: editor.selection.active.line,
          character: editor.selection.active.character
        }
      });

      const message = formatLanguageHealthStatus(status);
      diagnostics.latest('languageStatus', status);
      diagnostics.record('info', 'Language status evaluated.', {
        languageId: status.languageId,
        state: status.state,
        supportLevel: status.supportLevel,
        documentationSource: status.documentationSource,
        checkedCapabilities: status.checkedCapabilities,
        recommendedExtensions: status.recommendedExtensions
      });
      await vscode.window.showInformationMessage(`Comment Doc Lens Language Status: ${message}`);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('commentDocLens.diagnoseWorkspace', async () => {
      const diagnoses = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Comment Doc Lens: diagnosing workspace languages',
          cancellable: true
        },
        (progress, token) => diagnoseWorkspace(languageRegistry, languageHealth, diagnostics, progress, token)
      );
      diagnostics.recordWorkspaceDiagnosis(diagnoses);
      await vscode.window.showInformationMessage(`Comment Doc Lens: diagnosed ${diagnoses.length} workspace files.`);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('commentDocLens.copyDiagnosticsForIssue', async () => {
      const report = diagnostics.renderIssueReport({
        extensionVersion: context.extension.packageJSON.version,
        vscodeVersion: vscode.version,
        workspaceName: vscode.workspace.name,
        activeDocument: vscode.window.activeTextEditor?.document.uri.toString(),
        activeLanguageId: vscode.window.activeTextEditor?.document.languageId,
        settings: toDiagnosticsSettingsSnapshot(config)
      });
      await vscode.env.clipboard.writeText(report);
      diagnostics.record('info', 'Copied diagnostics report for issue.');
      await vscode.window.showInformationMessage('Comment Doc Lens: diagnostics copied to clipboard.');
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('commentDocLens.explainHiddenHint', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        await vscode.window.showInformationMessage('Comment Doc Lens: open a file to explain hidden hints.');
        return;
      }

      const languageAdapter = languageRegistry.getAdapter(editor.document.languageId);
      const line = editor.selection.active.line;
      const text = editor.document.lineAt(line).text;
      const candidateCount = languageAdapter
        ? selectResolvableCandidates({
            lines: [text],
            range: { startLine: line, endLineInclusive: line },
            languageId: editor.document.languageId,
            config,
            languageAdapter
          }).length
        : 0;
      const explanation = diagnostics.explainHiddenHint({
        enabled: config.enabled,
        languageId: editor.document.languageId,
        configuredLanguages: config.languages,
        languageOverrideEnabled: config.languageOverrides?.[editor.document.languageId]?.enabled,
        candidateCount,
        lineTooLong: text.length > (config.maxLineLength ?? Number.POSITIVE_INFINITY)
      });
      await vscode.window.showInformationMessage(`Comment Doc Lens: ${explanation}`);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('commentDocLens.openSampleGallery', async () => {
      const galleryUri = vscode.Uri.joinPath(context.extensionUri, 'docs', 'sample-gallery.md');
      const document = await vscode.workspace.openTextDocument(galleryUri);
      await vscode.window.showTextDocument(document, { preview: true });
      diagnostics.record('info', 'Opened sample gallery.', {
        uri: galleryUri.toString()
      });
    })
  );

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('commentDocLens')) {
        config = readVscodeConfig();
        resolver.updateOptions(toResolverOptions(config));
        languageHealth.clearCache();
        hintProvider.refresh(config);
      }
    })
  );

  let documentChangeRefreshTimer: ReturnType<typeof setTimeout> | undefined;
  context.subscriptions.push(
    hintProvider,
    vscode.workspace.onDidCloseTextDocument((document) => {
      if (document.uri.scheme === 'file' && languageRegistry.getAdapter(document.languageId)) {
        resolver.invalidateDocument(document.uri.toString());
        hintProvider.close(document);
      }
    }),
    vscode.workspace.onDidChangeTextDocument((event) => {
      if (!config.enabled || event.contentChanges.length === 0 || event.document.uri.scheme !== 'file' ||
          !languageRegistry.getAdapter(event.document.languageId)) {
        return;
      }

      resolver.invalidateDocument(event.document.uri.toString());
      hintProvider.invalidate();
      if (documentChangeRefreshTimer) {
        clearTimeout(documentChangeRefreshTimer);
      }
      documentChangeRefreshTimer = setTimeout(() => {
        documentChangeRefreshTimer = undefined;
        hintProvider.notifyChange();
      }, DOCUMENT_CHANGE_REFRESH_DELAY_MS);
    }),
    new vscode.Disposable(() => {
      if (documentChangeRefreshTimer) {
        clearTimeout(documentChangeRefreshTimer);
      }
    })
  );
}

export function deactivate(): void {}

interface DisplayCache {
  version: number;
  start: number;
  end: number;
  expiresAt: number;
  hints: vscode.InlayHint[];
}

export class CommentDocLensInlayHintProvider implements vscode.InlayHintsProvider {
  private readonly emitter = new vscode.EventEmitter<void>();
  private readonly resolveData = new WeakMap<vscode.InlayHint, InlayHintResolveData>();
  private readonly startedLanguages = new Set<string>();
  private startupRetry?: ReturnType<typeof setTimeout>;
  private displayCache = new WeakMap<vscode.TextDocument, DisplayCache>();
  readonly onDidChangeInlayHints = this.emitter.event;

  constructor(
    private readonly resolver: DocumentationResolver,
    private readonly languageRegistry: ReturnType<typeof createLanguageRegistry>,
    private readonly diagnostics: DiagnosticsSession,
    private config: CommentDocLensConfig
  ) {}

  close(document: vscode.TextDocument): void {
    this.displayCache.delete(document);
  }

  invalidate(): void {
    this.displayCache = new WeakMap();
  }

  notifyChange(): void {
    this.emitter.fire();
  }

  refresh(config = this.config): void {
    this.config = config;
    this.invalidate();
    this.notifyChange();
  }

  // The first requests may race language-service registration or project indexing.
  // Revisit misses once per language after the short negative cache has expired.
  private retryStartup(languageId: string, incomplete: boolean): void {
    if (this.startedLanguages.has(languageId)) return;
    this.startedLanguages.add(languageId);
    if (!incomplete) return;
    if (this.startupRetry) clearTimeout(this.startupRetry);
    this.startupRetry = setTimeout(() => {
      this.startupRetry = undefined;
      if (this.config.enabled) this.notifyChange();
    }, MISS_TTL_MS + 50);
  }

  dispose(): void {
    if (this.startupRetry) clearTimeout(this.startupRetry);
    this.invalidate();
    this.emitter.dispose();
  }

  async provideInlayHints(
    document: vscode.TextDocument,
    range: vscode.Range,
    token: vscode.CancellationToken
  ): Promise<vscode.InlayHint[]> {
    const config = this.config;
    if (token.isCancellationRequested || !isLanguageEnabled(config, document.languageId)) return [];
    const cache = this.displayCache;
    const documentVersion = document.version;
    const start = range.start.line;
    const end = range.end.line;
    const cached = cache.get(document);
    if (cached && cached.version === documentVersion && cached.start === start &&
        cached.end === end && cached.expiresAt > Date.now()) {
      return cached.hints.slice();
    }

    const languageAdapter = this.languageRegistry.getAdapter(document.languageId);
    if (!languageAdapter) return [];
    const documentUri = document.uri.toString();
    const obsolete = () => token.isCancellationRequested || document.isClosed ||
      document.version !== documentVersion || cache !== this.displayCache;
    let timedOut = false;
    let missing = false;
    let requested = false;
    // Read only lines the scanner reaches and reuse them for ranking and positioning.
    const lines: string[] = [];
    const hints = await buildCommentHints({
      lines: (line) => lines[line - start] ??= document.lineAt(line).text,
      range: { startLine: start, endLineInclusive: end },
      languageId: document.languageId,
      documentUri,
      documentVersion,
      config,
      languageAdapter,
      includeCandidateData: true,
      isCancellationRequested: obsolete,
      onTimeout: () => { timedOut = true; },
      resolver: {
        resolve: async (candidate) => {
          requested = true;
          const summary = await this.resolver.resolveSummary(candidate, documentUri, documentVersion, languageAdapter);
          if (!summary) missing = true;
          return summary;
        }
      }
    });

    if (obsolete()) return [];
    if (requested) this.retryStartup(document.languageId, timedOut || missing);
    const result = hints.map((hint) => {
      const position = new vscode.Position(hint.line, hint.character);
      const inlayHint = new vscode.InlayHint(position, hint.label, vscode.InlayHintKind.Parameter);
      inlayHint.paddingLeft = true;
      if (config.enableHintInteractions && hint.candidate) {
        const labels = hint.labelParts?.visible ?? [hint.label];
        inlayHint.label = labels.map((value) => new vscode.InlayHintLabelPart(value));
        if (hint.labelParts?.overflow) inlayHint.label.push(new vscode.InlayHintLabelPart(hint.labelParts.overflow));
        this.resolveData.set(inlayHint, {
          candidates: hint.candidates ?? [hint.candidate],
          visibleCount: labels.length,
          documentUri, documentVersion, languageId: document.languageId, cache
        });
      }
      return inlayHint;
    });

    // Only display-only hints remain immutable after delivery. Never pin a timed-out response.
    if (!config.enableHintInteractions && !timedOut && result.length) {
      cache.set(document, {
        version: documentVersion, start, end,
        expiresAt: Date.now() + MISS_TTL_MS,
        hints: result.slice()
      });
    }
    return result;
  }

  async resolveInlayHint(inlayHint: vscode.InlayHint, token: vscode.CancellationToken): Promise<vscode.InlayHint> {
    if (!this.config.enableHintInteractions || token.isCancellationRequested) return inlayHint;
    const data = this.resolveData.get(inlayHint);
    if (!data || data.cache !== this.displayCache || typeof inlayHint.label === 'string') return inlayHint;
    const adapter = this.languageRegistry.getAdapter(data.languageId);
    if (!adapter) return inlayHint;

    const timeout = Math.max(this.config.resolveTimeoutMs, adapter.resolveTimeoutMs ?? 0);
    const resolved = await mapWithConcurrency(data.candidates, MAX_INTERACTION_RESOLVES, async (candidate) => {
      if (token.isCancellationRequested || data.cache !== this.displayCache) return undefined;
      return withTimeout(this.resolver.resolve(candidate, data.documentUri, data.documentVersion, adapter), timeout);
    });
    if (token.isCancellationRequested || data.cache !== this.displayCache) return inlayHint;

    const overflow: string[] = [];
    for (const [index, documentation] of resolved.entries()) {
      if (!documentation) continue;
      if (index >= data.visibleCount) {
        overflow.push(`${data.candidates[index].word}:\n${documentation.fullText}`);
        continue;
      }
      const part = inlayHint.label[index];
      part.tooltip = documentation.fullText;
      if (documentation.location) part.location = toVscodeLocation(documentation.location);
    }
    if (overflow.length) inlayHint.label[data.visibleCount].tooltip = overflow.join('\n\n');
    this.diagnostics.record('info', 'Resolved inlay hint details lazily.', {
      languageId: data.languageId,
      candidateCount: data.candidates.length,
      hasLocation: resolved.some((item) => item?.location)
    });
    return inlayHint;
  }
}

interface InlayHintResolveData {
  candidates: SymbolCandidate[];
  visibleCount: number;
  documentUri: string;
  documentVersion: number;
  languageId: string;
  cache: WeakMap<vscode.TextDocument, DisplayCache>;
}

function toVscodeLocation(location: LocationLike): vscode.Location {
  return new vscode.Location(
    vscode.Uri.parse(location.uri),
    new vscode.Position(location.line, location.character)
  );
}

async function diagnoseWorkspace(
  languageRegistry: ReturnType<typeof createLanguageRegistry>,
  languageHealth: LanguageHealthService,
  diagnostics: DiagnosticsSession,
  progress?: vscode.Progress<{ message?: string; increment?: number }>,
  token?: vscode.CancellationToken
): Promise<WorkspaceLanguageDiagnosis[]> {
  const files = await vscode.workspace.findFiles(
    languageRegistry.getSourceFileGlobs()[0],
    WORKSPACE_DIAGNOSIS_EXCLUDE,
    WORKSPACE_DIAGNOSIS_FILE_LIMIT,
    token
  );
  const diagnoses: WorkspaceLanguageDiagnosis[] = [];

  for (const [index, uri] of files.entries()) {
    if (token?.isCancellationRequested) {
      break;
    }

    progress?.report({
      message: vscode.workspace.asRelativePath(uri),
      increment: 100 / Math.max(1, files.length)
    });

    let document: vscode.TextDocument;
    try {
      document = await vscode.workspace.openTextDocument(uri);
    } catch (error) {
      diagnostics.record('warn', 'Could not open document during workspace diagnosis.', {
        uri: uri.toString(),
        error: error instanceof Error ? error.message : String(error)
      });
      continue;
    }

    const adapter = languageRegistry.getAdapter(document.languageId);
    if (!adapter) {
      continue;
    }

    const status = await languageHealth.evaluate({
      languageId: document.languageId,
      adapter,
      documentUri: document.uri.toString(),
      position: resolveProbePosition(document, adapter)
    });
    diagnoses.push({
      uri: document.uri.toString(),
      languageId: document.languageId,
      status
    });
  }

  return diagnoses;
}

function readVscodeConfig(): CommentDocLensConfig {
  return readCommentDocLensConfig(vscode.workspace.getConfiguration('commentDocLens'));
}
