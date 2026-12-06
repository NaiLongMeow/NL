import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, loadPrefs, parsePrefs, savePrefs } from "./prefs";

describe("the settings kept together", () => {
  it("take their defaults when nothing or something damaged is stored", () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs("not json")).toEqual(DEFAULT_PREFS);
    expect(parsePrefs(JSON.stringify({ defaultView: "sideways", quietHours: { on: true, from: "25:00" } }))).toEqual({
      ...DEFAULT_PREFS,
      quietHours: { ...DEFAULT_PREFS.quietHours, on: true },
    });
  });

  it("read back what was saved", () => {
    const store = new Map<string, string>();
    const storage = { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => void store.set(key, value) };
    const prefs = { ...DEFAULT_PREFS, defaultView: "chat" as const, breaks: "60" as const, quietHours: { on: true, from: "22:30", to: "07:00" } };
    savePrefs(prefs, storage);
    expect(loadPrefs(storage)).toEqual(prefs);
  });

  it("clamps a stored archiving threshold to the stored context length", () => {
    const parsed = parsePrefs(
      JSON.stringify({ contextLength: 256_000, archiveThreshold: 512_000, cacheLifetimeMinutes: 24 * 60 }),
    );
    expect(parsed.contextLength).toBe(256_000);
    expect(parsed.archiveThreshold).toBe(256_000);
    expect(parsed.cacheLifetimeMinutes).toBe(24 * 60);
  });
});
