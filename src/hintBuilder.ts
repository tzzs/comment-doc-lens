import { mapWithConcurrency, withTimeout } from './async';
import { getLineText, scanCandidateSymbols, type LineRange, type RangeLines, type SymbolCandidate } from './candidateScanner';
import {
  classifyCandidate,
  prioritizeCandidates,
  groupPrioritizedHints,
  type PrioritizedHint
} from './candidatePriority';
import type { CommentDocLensConfig } from './config';
import { hasMinimumWordCount } from './documentationFormatter';
import type { LocationLike, ResolvedDocumentation } from './documentationResolver';
import { summarizeDocumentation, truncateSummary } from './hintSummary';
import type { LanguageAdapter } from './languages/languageAdapter';
import { createLanguageRegistry, defaultLanguageAdapters } from './languages/languageRegistry';

export interface CommentHint {
  line: number;
  character: number;
  label: string;
  tooltip: string;
  location?: LocationLike;
  candidate?: SymbolCandidate;
  /** Includes candidates folded into the overflow label. */
  candidates?: SymbolCandidate[];
  labelParts?: { visible: string[]; overflow: string };
}

export interface CommentHintResolver {
  resolveSummary?(
    candidate: SymbolCandidate,
    documentUri: string,
    documentVersion: number
  ): Promise<ResolvedDocumentation | undefined>;
  resolve(
    candidate: SymbolCandidate,
    documentUri: string,
    documentVersion: number
  ): Promise<ResolvedDocumentation | undefined>;
}

export interface BuildCommentHintsInput {
  lines: RangeLines;
  range: LineRange;
  languageId: string;
  documentUri: string;
  documentVersion: number;
  config: CommentDocLensConfig;
  languageAdapter?: LanguageAdapter;
  resolver: CommentHintResolver;
  onTimeout?: () => void;
  includeCandidateData?: boolean;
  isCancellationRequested?: () => boolean;
}

export interface CandidateSelectionInput {
  lines: RangeLines;
  range: LineRange;
  languageId: string;
  config: CommentDocLensConfig;
  languageAdapter: LanguageAdapter;
  isCancellationRequested?: () => boolean;
}

/**
 * Scans and filters candidates exactly like the hint pipeline does (adapter
 * declaration/noise filters plus property-tail classification), without
 * resolving documentation. Shared by hint building and hidden-hint diagnosis.
 */
export function selectResolvableCandidates(input: CandidateSelectionInput): SymbolCandidate[] {
  const candidates = scanCandidateSymbols(
    input.lines,
    input.range,
    input.languageId,
    getCandidateScanLimit(input.config.maxHintsPerRequest),
    input.config.maxLineLength
  );
  // The scanner advances past each identifier, so each position is already unique.
  return candidates.filter((candidate) => shouldResolveCandidate(candidate, input));
}

const MAX_CONCURRENT_RESOLVES = 4;
const CANDIDATE_SCAN_MULTIPLIER = 3;
const MIN_EXTRA_SCAN_CANDIDATES = 10;
const GROUPED_HINT_SEPARATOR = ' | ';
const DEFAULT_LANGUAGE_REGISTRY = createLanguageRegistry(defaultLanguageAdapters);

export async function buildCommentHints(input: BuildCommentHintsInput): Promise<CommentHint[]> {
  if (input.isCancellationRequested?.() || !isLanguageEnabled(input.config, input.languageId)) {
    return [];
  }

  const languageAdapter = input.languageAdapter ?? DEFAULT_LANGUAGE_REGISTRY.getAdapter(input.languageId);
  if (!languageAdapter) {
    return [];
  }

  const filteredCandidates = selectResolvableCandidates({
    lines: input.lines,
    range: input.range,
    languageId: input.languageId,
    config: input.config,
    languageAdapter,
    isCancellationRequested: input.isCancellationRequested
  });
  const candidatesToResolve = prioritizeCandidates(filteredCandidates, input.lines, input.range)
    .slice(0, input.config.maxHintsPerRequest);
  const onTimeout = () => {
    input.onTimeout?.();
    return undefined;
  };
  const resolvedByCandidate = await mapWithConcurrency(
    candidatesToResolve,
    MAX_CONCURRENT_RESOLVES,
    (candidate) => resolveCandidate(candidate, input, languageAdapter, onTimeout)
  );
  if (input.isCancellationRequested?.()) return [];
  const minimumWords = Math.max(input.config.minimumDocumentationWords ?? 1,
    languageAdapter.documentationQuality?.minimumWords ?? 1);
  const hints: PrioritizedHint[] = [];
  const prefix = input.config.hintPrefix ?? '// ';

  for (const resolved of resolvedByCandidate) {
    if (!resolved) {
      continue;
    }

    const { candidate, documentation } = resolved;
    if (candidate.word.length < input.config.minIdentifierLength && !documentation.location) {
      continue;
    }

    const summary = summarizeDocumentation(documentation.fullText, {
      maxCharacters: input.config.maxHintLength,
      maxLines: input.config.maxHintLines
    });
    if (!hasMinimumWordCount(summary, minimumWords)) {
      continue;
    }

    const hint: PrioritizedHint = {
      line: candidate.line,
      character: getLineEndCharacter(input.lines, input.range, candidate.line),
      label: prefix + summary,
      tooltip: documentation.fullText,
      candidate
    };
    if (documentation.location) {
      hint.location = documentation.location;
    }

    hints.push(hint);
  }

  const groups = groupPrioritizedHints(hints, input.config.maxHintsPerLine, input.config.dedupeLineHints);
  return groups.map((group) => {
    const hint = group.length === 1 ? group[0] : formatGroup(group, prefix, input.config.maxHintLength, minimumWords);
    if (input.includeCandidateData) return hint;
    const { candidate, candidates, labelParts, ...publicHint } = hint;
    return publicHint;
  });
}

export function isLanguageEnabled(config: CommentDocLensConfig, languageId: string): boolean {
  return config.enabled && config.languages.includes(languageId) && config.languageOverrides?.[languageId]?.enabled !== false;
}

function getLineEndCharacter(lines: RangeLines, range: LineRange, lineNumber: number): number {
  return getLineText(lines, range, lineNumber).length;
}

function getCandidateScanLimit(maxHintsPerRequest: number): number {
  return Math.max(
    maxHintsPerRequest * CANDIDATE_SCAN_MULTIPLIER,
    maxHintsPerRequest + MIN_EXTRA_SCAN_CANDIDATES
  );
}

async function resolveCandidate(
  candidate: SymbolCandidate,
  input: BuildCommentHintsInput,
  languageAdapter: LanguageAdapter,
  onTimeout: () => undefined
): Promise<{ candidate: SymbolCandidate; documentation: ResolvedDocumentation } | undefined> {
  if (input.isCancellationRequested?.()) {
    return undefined;
  }

  const documentation = await withTimeout(
    (input.resolver.resolveSummary ?? input.resolver.resolve)(candidate, input.documentUri, input.documentVersion),
    getResolveTimeoutMs(input, languageAdapter),
    onTimeout
  );
  if (!documentation || input.isCancellationRequested?.()) {
    return undefined;
  }

  return { candidate, documentation };
}

function getResolveTimeoutMs(input: BuildCommentHintsInput, languageAdapter: LanguageAdapter): number {
  return Math.max(input.config.resolveTimeoutMs, languageAdapter.resolveTimeoutMs ?? 0);
}

function shouldResolveCandidate(candidate: SymbolCandidate, input: CandidateSelectionInput): boolean {
  if (input.isCancellationRequested?.()) {
    return false;
  }

  const line = getLineText(input.lines, input.range, candidate.line);
  if (
    input.languageAdapter.isDeclarationCandidate?.(candidate, line, input.languageId) ||
    input.languageAdapter.isNoisyCandidate?.(candidate, line, input.languageId)
  ) {
    return false;
  }

  if (!input.config.preferPropertyTail) {
    return true;
  }

  return classifyCandidate(candidate, line) !== 'receiverOrNamespace';
}

function formatGroup(hints: PrioritizedHint[], prefix: string, budget: number, minimumWords: number): CommentHint {
  const first = hints[0];
  const labelParts = fitGroup(hints, prefix, budget, minimumWords);
  if (!labelParts) return first;
  return {
    line: first.line,
    character: first.character,
    label: labelParts.visible.join('') + labelParts.overflow,
    labelParts,
    tooltip: hints.map((hint) => `${hint.candidate.word}:\n${hint.tooltip}`).join('\n\n'),
    candidate: first.candidate,
    candidates: hints.map((hint) => hint.candidate)
  };
}

// Share the line budget. Short descriptions give unused space to longer ones.
// Keep names whole, folding lower-priority symbols when a description would be unreadable.
function fitGroup(
  hints: PrioritizedHint[], prefix: string, budget: number, minimumWords: number
): CommentHint['labelParts'] {
  const summaries = hints.map((hint) => hint.label.slice(prefix.length));
  const names = hints.map((hint) => hint.candidate.word + ': ');
  let minimum = 0;
  let count = 0;
  for (let i = 0; i < hints.length; i++) {
    minimum += (i ? GROUPED_HINT_SEPARATOR.length : 0) + names[i].length + Math.min(10, summaries[i].length);
    const remaining = hints.length - i - 1;
    if (minimum + (remaining ? ` +${remaining}`.length : 0) > budget) break;
    count++;
  }

  function foldToFirst() {
    const overflow = ` +${hints.length - 1}`;
    const summary = truncateSummary(summaries[0], budget - overflow.length);
    if (!hasMinimumWordCount(summary, minimumWords)) return undefined;
    return { visible: [prefix + summary], overflow };
  }

  if (!count) return foldToFirst();
  const suffix = count < hints.length ? ` +${hints.length - count}` : '';

  let available = budget - suffix.length - (count - 1) * GROUPED_HINT_SEPARATOR.length;
  const indices = Array.from({ length: count }, (_, i) => i);
  for (const i of indices) available -= names[i].length;
  const parts = new Array<string>(count);
  indices.sort((a, b) => summaries[a].length - summaries[b].length);
  for (const [rank, i] of indices.entries()) {
    const share = Math.floor(available / (count - rank));
    const summary = truncateSummary(summaries[i], share);
    if (!hasMinimumWordCount(summary, minimumWords)) return foldToFirst();
    available -= summary.length;
    parts[i] = (i === 0 ? prefix : GROUPED_HINT_SEPARATOR) + names[i] + summary;
  }
  return { visible: parts, overflow: suffix };
}
