/**
 * Presentation-layer summarization for inlay hints.
 *
 * `summarizeDocumentation` turns the full documentation (produced by the
 * resolver, never truncated) into a compact single-line summary that fits the
 * hint display policy. It never mutates or truncates the full documentation.
 */

export interface HintDisplayPolicy {
  maxCharacters: number;
  maxLines: number;
}

export const ELLIPSIS = '…';

/**
 * Summarizes full documentation for an inlay hint.
 *
 * Strategy:
 *  1. Normalize.
 *  2. Take the first paragraph (best single source of truth for most docs).
 *  3. If it fits, use it verbatim.
 *  4. Otherwise truncate at a sentence boundary.
 *  5. As a last resort truncate at a safe whitespace boundary.
 *  6. Whenever truncated, append an ellipsis so readers know more exists.
 */
export function summarizeDocumentation(fullText: string, policy: HintDisplayPolicy): string {
  const maxLines = Math.max(1, policy.maxLines);
  const paragraph = firstParagraph(fullText, maxLines)
    .replace(/!?\[([^\[\]]+)\]\([^()\s]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1');
  if (paragraph.length <= policy.maxCharacters) {
    return paragraph;
  }

  return truncateSummary(paragraph, policy.maxCharacters);
}

let segmenter: Intl.Segmenter | undefined;

/** Inspect only the visible prefix. A period inside a name, version or URL is not a sentence. */
export function truncateSummary(text: string, maxCharacters: number): string {
  if (text.length <= maxCharacters) return text;
  const budget = Math.floor(maxCharacters) - ELLIPSIS.length;
  if (budget <= 0) return ELLIPSIS;
  let sentence = 0;
  let space = 0;
  let inCode = false;
  for (let i = 0; i <= budget; i++) {
    const ch = text[i];
    if (ch === '`') inCode = !inCode;
    if (inCode) continue;
    if (/\s/.test(ch)) space = i;
    if (i < budget && (/[。！？…]/.test(ch) || (/[.!?]/.test(ch) && /\s/.test(text[i + 1])))) {
      sentence = i + 1;
    }
  }

  let end = sentence || space;
  if (!end) {
    segmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    end = segmenter.segment(text).containing(budget)?.index ?? budget;
  }
  const prefix = text.slice(0, end).trimEnd();
  return prefix.endsWith(ELLIPSIS) ? prefix : prefix + ELLIPSIS;
}

function firstParagraph(text: string, maxLines: number): string {
  const lines = text.split(/\r?\n/, maxLines).map((line) => line.trim());
  const selected: string[] = [];
  for (const line of lines) {
    if (line.length === 0) {
      break;
    }
    if (isSectionBreak(line)) {
      break;
    }
    selected.push(line);
    if (selected.length >= maxLines) {
      break;
    }
  }

  if (selected.length === 0) {
    const fallback = text.trimStart().split(/\r?\n/, 1)[0]?.trim();
    if (fallback) {
      selected.push(fallback);
    }
  }

  return selected.join(' ');
}

function isSectionBreak(line: string): boolean {
  if (/^#{1,6}\s/.test(line)) {
    return true;
  }
  if (/^(?:[-*+]|\d+[.)])\s+/.test(line)) {
    return true;
  }
  if (/^[@\\`]/.test(line)) {
    return true;
  }
  return /^[\s|*_—–-]*-[-—–_*|\s]+$/.test(line);
}
