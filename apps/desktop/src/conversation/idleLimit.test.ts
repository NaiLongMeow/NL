import { describe, expect, it } from "vitest";
import { en } from "../i18n/messages";
import { formatSpan } from "./format";
import {
  AUTO_FALLBACK,
  DEFAULT_ARCHIVE_THRESHOLD,
  DEFAULT_CACHE_LIFETIME,
  DEFAULT_CONTEXT_LENGTH,
  DEFAULT_IDLE_LIMIT,
  MIN_ARCHIVE_THRESHOLD,
  clampArchiveThreshold,
  formatTokens,
  parseArchiveThreshold,
  parseCacheLifetime,
  parseContextLength,
  parseIdleLimit,
  resolveIdleLimit,
} from "./idleLimit";

describe("the idle limit", () => {
  it("is Auto by default", () => {
    expect(DEFAULT_IDLE_LIMIT).toBe("auto");
  });

  it("resolves Auto to 5 minutes before the prompt cache expires when the unmarked tail is above the threshold", () => {
    expect(resolveIdleLimit("auto", 60)).toBe(55);
    expect(resolveIdleLimit("auto", 24 * 60)).toBe(24 * 60 - 5);
    expect(resolveIdleLimit("auto", 60, { unmarkedTailTokens: 200_000, archiveThreshold: 128_000 })).toBe(55);
  });

  it("lets the cache expire (3 days) when the unmarked tail is at or below the archiving threshold", () => {
    expect(resolveIdleLimit("auto", 60, { unmarkedTailTokens: 128_000, archiveThreshold: 128_000 })).toBe(AUTO_FALLBACK);
    expect(resolveIdleLimit("auto", 60, { unmarkedTailTokens: 48_000, archiveThreshold: 128_000 })).toBe(AUTO_FALLBACK);
    // Floor of 32K prevents archiving very short tails early even if a lower threshold is passed.
    expect(resolveIdleLimit("auto", 60, { unmarkedTailTokens: MIN_ARCHIVE_THRESHOLD, archiveThreshold: 10_000 })).toBe(
      AUTO_FALLBACK,
    );
    expect(resolveIdleLimit("auto", 60, { unmarkedTailTokens: MIN_ARCHIVE_THRESHOLD + 1, archiveThreshold: 10_000 })).toBe(55);
  });

  it("resolves Auto to 3 days when the cache lasts only 5 minutes, as Claude's does by default", () => {
    expect(resolveIdleLimit("auto", 5)).toBe(3 * 24 * 60);
    expect(resolveIdleLimit("auto", 3)).toBe(AUTO_FALLBACK);
  });

  it("keeps a chosen number of minutes whatever the cache", () => {
    expect(resolveIdleLimit(30, 5)).toBe(30);
    expect(resolveIdleLimit(7 * 24 * 60, 60)).toBe(7 * 24 * 60);
  });

  it("reads back what was stored, and anything else as the default", () => {
    expect(parseIdleLimit("auto")).toBe("auto");
    expect(parseIdleLimit("1440")).toBe(1440);
    expect(parseIdleLimit("45")).toBe("auto");
    expect(parseIdleLimit("nonsense")).toBe("auto");
    expect(parseIdleLimit(null)).toBe("auto");
  });

  it("parses and clamps context length, archiving threshold, and cache lifetime", () => {
    expect(DEFAULT_CONTEXT_LENGTH).toBe(1_000_000);
    expect(DEFAULT_ARCHIVE_THRESHOLD).toBe(128_000);
    expect(DEFAULT_CACHE_LIFETIME).toBe(3 * 24 * 60);

    expect(parseContextLength("512000")).toBe(512_000);
    expect(parseContextLength("999")).toBe(DEFAULT_CONTEXT_LENGTH);

    expect(parseArchiveThreshold("64000", 512_000)).toBe(64_000);
    expect(parseArchiveThreshold("512000", 256_000)).toBe(256_000);
    expect(clampArchiveThreshold(10_000, 256_000)).toBe(MIN_ARCHIVE_THRESHOLD);
    expect(clampArchiveThreshold(512_000, 128_000)).toBe(128_000);

    expect(parseCacheLifetime(String(24 * 60))).toBe(24 * 60);
    expect(parseCacheLifetime("bogus")).toBe(DEFAULT_CACHE_LIFETIME);

    expect(formatTokens(32_000)).toBe("32K");
    expect(formatTokens(128_000)).toBe("128K");
    expect(formatTokens(1_000_000)).toBe("1M");
  });

  it("shows spans in minutes, hours, or days", () => {
    expect(formatSpan(26, en)).toBe("26 min");
    expect(formatSpan(60, en)).toBe("1 hour");
    expect(formatSpan(24 * 60, en)).toBe("24 hours");
    expect(formatSpan(3 * 24 * 60, en)).toBe("3 days");
    expect(formatSpan(24 * 60 + 24 * 60, en)).toBe("2 days");
  });
});
