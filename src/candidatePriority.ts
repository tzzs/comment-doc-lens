import { getLineText, type LineRange, type RangeLines, type SymbolCandidate } from './candidateScanner';
import { nextNonWhitespaceCharacter } from './languages/shared';
import type { CommentHint } from './hintBuilder';

export interface PrioritizedHint extends CommentHint {
  candidate: SymbolCandidate;
}

export const CANDIDATE_PRIORITY = {
  callTarget: 80,
  enumOrConstantMember: 75,
  propertyTail: 60,
  typeReference: 40,
  neutralReference: 20,
  receiverOrNamespace: 0
} as const;

export type CandidateRole = keyof typeof CANDIDATE_PRIORITY;

export function prioritizeCandidates(
  candidates: readonly SymbolCandidate[],
  lines: RangeLines,
  range?: LineRange
): SymbolCandidate[] {
  return candidates
    .map((candidate, index) => ({
      candidate,
      index,
      score: getCandidatePriorityScore(candidate, getLineText(lines, range, candidate.line))
    }))
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map((item) => item.candidate);
}

/** Resolution preserves priority order, so each line can take its first distinct matches. */
export function groupPrioritizedHints(
  hints: readonly PrioritizedHint[],
  maxPerLine = Infinity,
  dedupe = true
): PrioritizedHint[][] {
  const byLine = new Map<number, PrioritizedHint[]>();
  for (const hint of hints) {
    const group = byLine.get(hint.line);
    if (!group) {
      byLine.set(hint.line, [hint]);
      continue;
    }
    const duplicate = dedupe ? group.find((other) => other.label === hint.label) : undefined;
    if (duplicate) {
      if (!duplicate.location && hint.location) duplicate.location = hint.location;
    } else if (group.length < maxPerLine) {
      group.push(hint);
    }
  }
  return [...byLine.values()].sort((a, b) => a[0].line - b[0].line);
}

export function classifyCandidate(candidate: SymbolCandidate, line: string): CandidateRole {
  if (isReceiverOrNamespace(candidate, line)) {
    return 'receiverOrNamespace';
  }

  if (isCallTarget(candidate, line)) {
    return 'callTarget';
  }

  if (isMemberTail(candidate, line)) {
    return looksEnumOrConstantLike(candidate.word)
      ? 'enumOrConstantMember'
      : 'propertyTail';
  }

  if (isTypeReference(candidate, line)) {
    return 'typeReference';
  }

  return 'neutralReference';
}

export function getCandidatePriorityScore(candidate: SymbolCandidate, line: string): number {
  return CANDIDATE_PRIORITY[classifyCandidate(candidate, line)];
}

function isCallTarget(candidate: SymbolCandidate, line: string): boolean {
  return nextNonWhitespaceCharacter(line, candidate.endCharacter) === '(';
}

function isMemberTail(candidate: SymbolCandidate, line: string): boolean {
  const before = line.slice(0, candidate.startCharacter).trimEnd();
  return before.endsWith('.') || before.endsWith('?.') || before.endsWith('::');
}

function isReceiverOrNamespace(candidate: SymbolCandidate, line: string): boolean {
  const after = line.slice(candidate.endCharacter).trimStart();
  return after.startsWith('.') || after.startsWith('?.') || after.startsWith('::');
}

function isTypeReference(candidate: SymbolCandidate, line: string): boolean {
  const before = line.slice(0, candidate.startCharacter).trimEnd();
  return /(?::|(?:\bas|\bnew|\bextends|\bimplements|\binstanceof))\s*$/.test(before);
}

function looksEnumOrConstantLike(word: string): boolean {
  return /^[A-Z][A-Za-z0-9_]*$/.test(word) || /^[A-Z0-9_]+$/.test(word);
}
