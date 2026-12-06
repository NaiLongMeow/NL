/**
 * The settings of Settings that have no home of their own yet (UI design
 * note, section 5, screen 9), kept together on this device.
 *
 * Some already act: the default view, quiet hours (app/quiet.ts). The rest
 * are kept and shown so that the screen is complete, and gain their behavior
 * in the stage that builds it: the language the character replies in and
 * what a message sent during a turn does (Stage 3), memory tips (Stage 4),
 * proactive contact and break reminders (Stage 5 and compliance), and the
 * microphone and voice replies (the voice track).
 */

import {
  DEFAULT_ARCHIVE_THRESHOLD,
  DEFAULT_CACHE_LIFETIME,
  DEFAULT_CONTEXT_LENGTH,
  parseArchiveThreshold,
  parseCacheLifetime,
  parseContextLength,
} from "../conversation/idleLimit";
import type { View } from "../conversation/model";
import type { Locale } from "../i18n/messages";

export interface QuietHours {
  on: boolean;
  /** "HH:MM", local time; `to` before `from` runs past midnight. */
  from: string;
  to: string;
}

export interface MorePrefs {
  /** The language the character replies in: the interface's, or one of its own. */
  replyLanguage: "interface" | Locale;
  /** The view a session opens in (note, section 4.1). */
  defaultView: View;
  /** Whether chat view shows a tip when the character remembers something. */
  memoryTips: boolean;
  /** A message sent while the character works: it cuts in at the next step, or waits for the turn to end (note, section 4.8). */
  whileWorking: "cut-in" | "wait";
  quietHours: QuietHours;
  /** How often the character may reach out on its own. */
  proactive: "off" | "few" | "more";
  microphone: string;
  voiceReplies: boolean;
  /** Minutes between break reminders, or off. */
  breaks: "off" | "60" | "120";
  /** Maximum session context length in tokens (0003, section 4.7). */
  contextLength: number;
  /** Unmarked tail length in tokens above which Auto archives before cache expiry (0003, section 4.6). */
  archiveThreshold: number;
  /** User-configured prompt cache lifetime in minutes (0003, section 4.7). */
  cacheLifetimeMinutes: number;
}

export const PREFS_KEY = "nl.settings";

export const DEFAULT_PREFS: MorePrefs = {
  replyLanguage: "interface",
  defaultView: "full",
  memoryTips: true,
  whileWorking: "cut-in",
  quietHours: { on: false, from: "23:00", to: "08:00" },
  proactive: "few",
  microphone: "default",
  voiceReplies: true,
  breaks: "off",
  contextLength: DEFAULT_CONTEXT_LENGTH,
  archiveThreshold: DEFAULT_ARCHIVE_THRESHOLD,
  cacheLifetimeMinutes: DEFAULT_CACHE_LIFETIME,
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** The settings from their stored form; anything unknown or damaged takes its default. */
export function parsePrefs(raw: string | null | undefined): MorePrefs {
  let value: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(raw ?? "null");
    if (parsed && typeof parsed === "object") value = parsed as Record<string, unknown>;
  } catch {
    // A damaged value is the same as none.
  }
  const pick = <T extends string>(field: unknown, options: readonly T[], fallback: T): T =>
    options.includes(field as T) ? (field as T) : fallback;
  const flag = (field: unknown, fallback: boolean) => (typeof field === "boolean" ? field : fallback);
  const hours = (value.quietHours ?? {}) as Record<string, unknown>;
  const time = (field: unknown, fallback: string) => (typeof field === "string" && TIME.test(field) ? field : fallback);
  const defaults = DEFAULT_PREFS;
  const contextLength = parseContextLength(value.contextLength);
  return {
    replyLanguage: pick(value.replyLanguage, ["interface", "en", "zh-CN"] as const, defaults.replyLanguage),
    defaultView: pick(value.defaultView, ["full", "chat"] as const, defaults.defaultView),
    memoryTips: flag(value.memoryTips, defaults.memoryTips),
    whileWorking: pick(value.whileWorking, ["cut-in", "wait"] as const, defaults.whileWorking),
    quietHours: {
      on: flag(hours.on, defaults.quietHours.on),
      from: time(hours.from, defaults.quietHours.from),
      to: time(hours.to, defaults.quietHours.to),
    },
    proactive: pick(value.proactive, ["off", "few", "more"] as const, defaults.proactive),
    microphone: typeof value.microphone === "string" && value.microphone ? value.microphone : defaults.microphone,
    voiceReplies: flag(value.voiceReplies, defaults.voiceReplies),
    breaks: pick(value.breaks, ["off", "60", "120"] as const, defaults.breaks),
    contextLength,
    archiveThreshold: parseArchiveThreshold(value.archiveThreshold, contextLength),
    cacheLifetimeMinutes: parseCacheLifetime(value.cacheLifetimeMinutes),
  };
}

export function loadPrefs(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): MorePrefs {
  return parsePrefs(storage?.getItem(PREFS_KEY));
}

export function savePrefs(prefs: MorePrefs, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage) {
  storage?.setItem(PREFS_KEY, JSON.stringify(prefs));
}
