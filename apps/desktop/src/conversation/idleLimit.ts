/**
 * How long an idle session waits before it archives itself (UI design note,
 * section 4.11; design note 0003, sections 4.6 and 4.7), as the user sets it
 * in Settings > Sessions.
 *
 * *(user, 2026-12-05 and 2026-12-06)* Archiving summarizes the session (S5),
 * and the summary is a fork that reuses the session's whole prompt, so it hits
 * the provider's prompt cache while the cache still holds that prompt. Auto
 * archives 5 minutes before the cache expires only when the session's unmarked
 * tail is above the archiving threshold (128K by default, at least 32K, at most
 * the context length). A session with a short unmarked tail lets its cache
 * expire and archives after 3 days as a plain tidy-up.
 */

/** A choice of idle time: Auto, or a number of minutes. */
export type IdleLimit = "auto" | number;

const HOUR = 60;
const DAY = 24 * HOUR;

/** The choices offered in Settings, in order. */
export const IDLE_LIMITS: readonly IdleLimit[] = ["auto", 10, 30, HOUR, 2 * HOUR, DAY, 3 * DAY, 7 * DAY];

export const DEFAULT_IDLE_LIMIT: IdleLimit = "auto";

/** How long before the cache expires Auto archives, in minutes. */
export const AUTO_MARGIN = 5;

/** What Auto waits when the tail is short or the cache is too short, in minutes (3 days). */
export const AUTO_FALLBACK = 3 * DAY;

/** Context length choices in tokens (0003, section 4.7). */
export const CONTEXT_LENGTHS = [128_000, 256_000, 512_000, 1_000_000] as const;
export const DEFAULT_CONTEXT_LENGTH = 1_000_000;

/** Minimum and default archiving threshold in tokens (0003, section 4.6). */
export const MIN_ARCHIVE_THRESHOLD = 32_000;
export const DEFAULT_ARCHIVE_THRESHOLD = 128_000;
export const ARCHIVE_THRESHOLDS = [32_000, 64_000, 128_000, 256_000, 512_000, 1_000_000] as const;

/** Cache lifetime choices in minutes (0003, section 4.7); 3 days by default. */
export const CACHE_LIFETIMES = [HOUR, 6 * HOUR, DAY, 3 * DAY, 7 * DAY] as const;
export const DEFAULT_CACHE_LIFETIME = 3 * DAY;

export interface AutoArchiveOptions {
  /** Tokens in the session's unmarked tail (since the last mark, compact, or start). */
  unmarkedTailTokens?: number;
  /** Archiving threshold in tokens; clamped to at least `MIN_ARCHIVE_THRESHOLD`. */
  archiveThreshold?: number;
}

export interface AutoArchiveConfig {
  /** User-configured cache lifetime in minutes (0003, section 4.7). */
  cacheLifetimeMinutes?: number;
  /** User-configured archiving threshold in tokens (0003, section 4.6). */
  archiveThreshold?: number;
}

/** Clamps an archiving threshold to `[MIN_ARCHIVE_THRESHOLD, contextLength]`. */
export function clampArchiveThreshold(threshold: number, contextLength: number = DEFAULT_CONTEXT_LENGTH): number {
  const ceiling = Math.max(MIN_ARCHIVE_THRESHOLD, Number.isFinite(contextLength) ? contextLength : DEFAULT_CONTEXT_LENGTH);
  const value = Number.isFinite(threshold) ? threshold : DEFAULT_ARCHIVE_THRESHOLD;
  return Math.max(MIN_ARCHIVE_THRESHOLD, Math.min(ceiling, value));
}

/**
 * The idle time in minutes that `limit` means for a session whose prompt cache
 * lasts `cacheMinutes`.
 *
 * When `limit` is `"auto"`:
 * - If `unmarkedTailTokens` is provided and at or below `archiveThreshold`,
 *   Auto lets the cache expire and waits `AUTO_FALLBACK` (3 days).
 * - Otherwise, Auto archives `AUTO_MARGIN` (5) minutes before `cacheMinutes`
 *   expires (or `AUTO_FALLBACK` when the cache is too short).
 */
export function resolveIdleLimit(limit: IdleLimit, cacheMinutes: number, options?: AutoArchiveOptions): number {
  if (limit !== "auto") return limit;
  const threshold = Math.max(MIN_ARCHIVE_THRESHOLD, options?.archiveThreshold ?? DEFAULT_ARCHIVE_THRESHOLD);
  if (options?.unmarkedTailTokens !== undefined && options.unmarkedTailTokens <= threshold) {
    return AUTO_FALLBACK;
  }
  return cacheMinutes > AUTO_MARGIN ? cacheMinutes - AUTO_MARGIN : AUTO_FALLBACK;
}

/** Reads a stored idle-limit choice; anything that is not one of the choices is the default. */
export function parseIdleLimit(value: string | null | undefined): IdleLimit {
  if (value === "auto") return "auto";
  const minutes = Number(value);
  return IDLE_LIMITS.includes(minutes) ? minutes : DEFAULT_IDLE_LIMIT;
}

/** Reads a stored context length; anything outside `CONTEXT_LENGTHS` is the default. */
export function parseContextLength(value: unknown): number {
  const tokens = Number(value);
  return (CONTEXT_LENGTHS as readonly number[]).includes(tokens) ? tokens : DEFAULT_CONTEXT_LENGTH;
}

/** Reads a stored archiving threshold, clamped to `[MIN_ARCHIVE_THRESHOLD, contextLength]`. */
export function parseArchiveThreshold(value: unknown, contextLength: number = DEFAULT_CONTEXT_LENGTH): number {
  const tokens = Number(value);
  if (!(ARCHIVE_THRESHOLDS as readonly number[]).includes(tokens)) {
    return clampArchiveThreshold(DEFAULT_ARCHIVE_THRESHOLD, contextLength);
  }
  return clampArchiveThreshold(tokens, contextLength);
}

/** Reads a stored cache lifetime in minutes; anything outside `CACHE_LIFETIMES` is the default. */
export function parseCacheLifetime(value: unknown): number {
  const minutes = Number(value);
  return (CACHE_LIFETIMES as readonly number[]).includes(minutes) ? minutes : DEFAULT_CACHE_LIFETIME;
}

/** Formats a token count such as `128_000` as `"128K"` or `1_000_000` as `"1M"`. */
export function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000 && tokens % 1_000_000 === 0) return `${tokens / 1_000_000}M`;
  return `${Math.round(tokens / 1_000)}K`;
}
