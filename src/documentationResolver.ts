import type { SymbolCandidate } from './candidateScanner';
import { buildDocumentationText, hasMinimumWordCount } from './documentationFormatter';
import type { LanguageAdapter } from './languages/languageAdapter';

export interface LocationLike {
  uri: string;
  line: number;
  character: number;
}

export interface LocationRange {
  startLine: number;
  startCharacter: number;
  endLine: number;
  endCharacter: number;
}

export type DocumentationSource = 'hover' | 'source-comment' | 'fallback';

export interface HoverDocumentation {
  lines: string[];
  range?: LocationRange;
}

/**
 * Resolved documentation keeps the complete text plus provenance metadata.
 * Summarization for display is a presentation-layer concern (`hintSummary`),
 * so the resolver never truncates `fullText`.
 */
export interface ResolvedDocumentation {
  fullText: string;
  source: DocumentationSource;
  location?: LocationLike;
  range?: LocationRange;
}

export interface DocumentationLookup {
  getHoverDocumentation(candidate: SymbolCandidate, documentUri: string): Promise<HoverDocumentation>;
  getDefinitionLocation(
    candidate: SymbolCandidate,
    documentUri: string,
    languageAdapter?: LanguageAdapter
  ): Promise<LocationLike | undefined>;
  getHoverDocumentationAtLocation(location: LocationLike): Promise<HoverDocumentation>;
  getDefinitionSourceComments(
    location: LocationLike,
    candidate: SymbolCandidate,
    languageAdapter?: LanguageAdapter
  ): Promise<string[]>;
  hasTrailingCommentAt?(location: LocationLike, languageAdapter?: LanguageAdapter): Promise<boolean>;
}

export interface DocumentationResolverOptions {
  maxCacheEntries?: number;
  minimumDocumentationWords?: number;
}

interface CacheEntry {
  documentUri: string;
  definitionUri?: string;
  promise: Promise<ResolvedDocumentation | undefined>;
  summaryOnly: boolean;
  details?: { promise: CacheEntry['promise']; expiresAt: number };
  expiresAt: number;
}

// A missing provider during project startup must not hide documentation indefinitely.
export const MISS_TTL_MS = 2000;
const PENDING_TTL_MS = 10000;

export class DocumentationResolver {
  private readonly cache = new Map<string, CacheEntry>();
  private options: DocumentationResolverOptions;

  constructor(
    private readonly lookup: DocumentationLookup,
    options: DocumentationResolverOptions
  ) {
    this.options = options;
  }

  clearCache(): void {
    this.cache.clear();
  }

  invalidateDocument(documentUri: string): void {
    for (const [key, entry] of this.cache) {
      // A pending lookup, miss or hover-only result has no known dependency.
      if (!entry.definitionUri || entry.documentUri === documentUri || entry.definitionUri === documentUri) {
        this.cache.delete(key);
      }
    }
  }

  updateOptions(options: DocumentationResolverOptions): void {
    this.options = options;
    this.clearCache();
  }

  resolve(
    candidate: SymbolCandidate,
    documentUri = '',
    documentVersion = 0,
    languageAdapter?: LanguageAdapter
  ): Promise<ResolvedDocumentation | undefined> {
    return this.lookupCached(candidate, documentUri, documentVersion, languageAdapter, false);
  }

  resolveSummary(
    candidate: SymbolCandidate,
    documentUri = '',
    documentVersion = 0,
    languageAdapter?: LanguageAdapter
  ): Promise<ResolvedDocumentation | undefined> {
    // Source adapters must validate declaration provenance even for summaries (#44).
    return this.lookupCached(candidate, documentUri, documentVersion, languageAdapter, !languageAdapter?.sourceComment);
  }

  private lookupCached(
    candidate: SymbolCandidate,
    documentUri: string,
    version: number,
    adapter: LanguageAdapter | undefined,
    summaryOnly: boolean
  ): Promise<ResolvedDocumentation | undefined> {
    const key = [documentUri, adapter?.languageIds[0], version, candidate.line,
      candidate.startCharacter, candidate.endCharacter, candidate.word].join(':');
    const existing = this.cache.get(key);
    const now = Date.now();
    if (existing && now < existing.expiresAt) {
      this.cache.delete(key);
      this.cache.set(key, existing);
      if (!summaryOnly && existing.summaryOnly) {
        return this.loadDetails(existing, candidate, adapter, now);
      }
      return existing.promise;
    }

    const promise = this.lookupDocumentation(candidate, documentUri, adapter, summaryOnly);
    const entry: CacheEntry = { documentUri, promise, summaryOnly, expiresAt: now + PENDING_TTL_MS };
    entry.promise = this.track(key, entry, promise);
    this.cache.set(key, entry);
    if (this.options.maxCacheEntries && this.cache.size > this.options.maxCacheEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    return entry.promise;
  }

  // Keep the hover usable while a definition request is pending, even if it stalls.
  private loadDetails(
    entry: CacheEntry,
    candidate: SymbolCandidate,
    adapter: LanguageAdapter | undefined,
    now: number
  ): CacheEntry['promise'] {
    if (entry.details && now < entry.details.expiresAt) return entry.details.promise;
    const promise = entry.promise.then(async (result) => {
      if (!result || result.location) return result;
      const location = await this.lookup.getDefinitionLocation(candidate, entry.documentUri, adapter);
      if (location && entry.details?.promise === promise) {
        entry.definitionUri = location.uri;
        entry.details.expiresAt = Infinity;
      }
      return location ? { ...result, location } : result;
    });
    entry.details = { promise, expiresAt: now + PENDING_TTL_MS };
    promise.catch(() => {
      if (entry.details?.promise === promise) entry.details = undefined;
    });
    return promise;
  }

  private async track(key: string, entry: CacheEntry, promise: CacheEntry['promise']): Promise<ResolvedDocumentation | undefined> {
    try {
      const result = await promise;
      // Mutate only this entry. An edit or refresh may have evicted it during the lookup.
      entry.definitionUri = result?.location?.uri;
      entry.expiresAt = result ? Infinity : Date.now() + MISS_TTL_MS;
      return result;
    } catch (error) {
      if (this.cache.get(key) === entry) this.cache.delete(key);
      throw error;
    }
  }

  private async lookupDocumentation(
    candidate: SymbolCandidate,
    documentUri: string,
    adapter: LanguageAdapter | undefined,
    summaryOnly: boolean
  ): Promise<ResolvedDocumentation | undefined> {
    if (summaryOnly) {
      const reference = await this.lookup.getHoverDocumentation(candidate, documentUri);
      const fullText = this.toUsableText(reference.lines, adapter);
      if (fullText) return { fullText, source: 'hover', range: reference.range };

      const location = await this.lookup.getDefinitionLocation(candidate, documentUri, adapter);
      if (!location) return undefined;
      // Reference already failed and there is no source-comment strategy.
      return this.definitionHover(location, adapter);
    }

    const location = await this.lookup.getDefinitionLocation(candidate, documentUri, adapter);
    return location && documentUri && location.uri === documentUri
      ? this.resolveLocalDeclaration(location, candidate, documentUri, adapter)
      : this.resolveExternalSymbol(candidate, documentUri, location, adapter);
  }

  private async resolveLocalDeclaration(
    location: LocationLike,
    candidate: SymbolCandidate,
    documentUri: string,
    languageAdapter?: LanguageAdapter
  ): Promise<ResolvedDocumentation | undefined> {
    const sourceComments = await this.lookup.getDefinitionSourceComments(location, candidate, languageAdapter);
    const sourceText = this.toUsableText(sourceComments, languageAdapter);
    if (sourceText) {
      return { fullText: sourceText, source: 'source-comment', location };
    }

    // No leading source documentation: hover content could originate from a
    // same-line trailing comment on the declaration, which is never valid
    // declaration documentation.
    if (await this.hasTrailingComment(location, languageAdapter)) {
      return undefined;
    }

    const reference = await this.lookup.getHoverDocumentation(candidate, documentUri);
    const referenceText = this.toUsableText(reference.lines, languageAdapter);
    if (referenceText) {
      return { fullText: referenceText, source: 'hover', location, range: reference.range };
    }

    return this.definitionHover(location, languageAdapter);
  }

  private async definitionHover(
    location: LocationLike,
    languageAdapter?: LanguageAdapter
  ): Promise<ResolvedDocumentation | undefined> {
    const definition = await this.lookup.getHoverDocumentationAtLocation(location);
    const definitionText = this.toUsableText(definition.lines, languageAdapter);
    return definitionText
      ? { fullText: definitionText, source: 'fallback', location, range: definition.range }
      : undefined;
  }

  private async resolveExternalSymbol(
    candidate: SymbolCandidate,
    documentUri: string,
    location: LocationLike | undefined,
    languageAdapter?: LanguageAdapter
  ): Promise<ResolvedDocumentation | undefined> {
    const reference = await this.lookup.getHoverDocumentation(candidate, documentUri);
    const referenceText = this.toUsableText(reference.lines, languageAdapter);
    if (referenceText) {
      if (!location) {
        return { fullText: referenceText, source: 'hover', range: reference.range };
      }

      const sourceComments = await this.lookup.getDefinitionSourceComments(location, candidate, languageAdapter);
      const sourceText = this.toUsableText(sourceComments, languageAdapter);
      return sourceText
        ? { fullText: sourceText, source: 'source-comment', location }
        : { fullText: referenceText, source: 'hover', location, range: reference.range };
    }

    if (!location) {
      return undefined;
    }

    const fallback = await this.definitionHover(location, languageAdapter);
    if (fallback) return fallback;

    const sourceComments = await this.lookup.getDefinitionSourceComments(location, candidate, languageAdapter);
    const sourceText = this.toUsableText(sourceComments, languageAdapter);
    return sourceText
      ? { fullText: sourceText, source: 'source-comment', location }
      : undefined;
  }

  private async hasTrailingComment(
    location: LocationLike,
    languageAdapter?: LanguageAdapter
  ): Promise<boolean> {
    if (!languageAdapter?.sourceComment) {
      return false;
    }
    return (await this.lookup.hasTrailingCommentAt?.(location, languageAdapter)) ?? false;
  }

  private toUsableText(lines: readonly string[], languageAdapter?: LanguageAdapter): string | undefined {
    const text = buildDocumentationText(lines);
    return this.isAcceptableDocumentation(text, languageAdapter) ? text : undefined;
  }

  private isAcceptableDocumentation(text: string | undefined, languageAdapter?: LanguageAdapter): boolean {
    return text !== undefined && hasMinimumWordCount(text, this.getMinimumDocumentationWords(languageAdapter));
  }

  private getMinimumDocumentationWords(languageAdapter?: LanguageAdapter): number {
    return Math.max(
      this.options.minimumDocumentationWords ?? 1,
      languageAdapter?.documentationQuality?.minimumWords ?? 1
    );
  }
}
