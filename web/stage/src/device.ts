/**
 * Device faces (UI design note, section 9 & 10): simulates the cue set on a
 * small screen (the default ball's upright eyes plus state glyphs) and on LEDs
 * (color and rhythm), for browser review and automated tests in `web/stage`.
 *
 * Colors, spacing, radii, and font families come from `@nl/tokens` (generated
 * from `design/tokens.json`). A character pack accent is validated for WCAG
 * contrast against the screen background and OKLCH hue distance (>= 30 deg)
 * from the reserved microphone hue, falling back to the default character
 * accent when either check fails. Expressions affect the small screen wherever
 * the state's own glyph leaves room for eyes; `sleeping`, `device`, `pairing`,
 * and `error` take precedence over expressions. LEDs ignore expressions and
 * treat gestures as a defined no-op.
 */

import { STATES, type Expression, type Gesture } from "@nl/avatar-skill/format";
import { themes, tokens } from "@nl/tokens";
import { contrastRatio, hexToRgb, hueDistance, rgbToOklch } from "@nl/tokens/color";
import { browserTimers, type Timers } from "./avatar";

/** All harness states plus device-only pairing (UI design note, section 9). */
export const DEVICE_STATES = [...STATES, "pairing"] as const;
export type DeviceState = (typeof DEVICE_STATES)[number];

/** Which hardware surface(s) to render. */
export type DeviceSurface = "screen" | "leds" | "both";

/** Built-in locales for default accessible names (product rule 10). */
export type DeviceLocale = "en" | "zh-CN";

/** Named LED rhythms from section 9's table. */
export type LedPattern =
  | "breathe"
  | "steady"
  | "pulse"
  | "audio"
  | "wave"
  | "off"
  | "slow-blink"
  | "fast-blink"
  | "error-blink";

/** Resolved LED specification for a given device state. */
export interface LedSpec {
  color: string;
  pattern: LedPattern;
}

/** Context passed to host-provided accessible label formatters. */
export interface DeviceFaceLabelContext {
  state: DeviceState;
  pairingCode: string;
  errorCode: string;
}

/** Optional host-provided accessible labels (renderer stays framework-free). */
export interface DeviceFaceLabels {
  screen?: (ctx: DeviceFaceLabelContext) => string;
  leds?: (ctx: DeviceFaceLabelContext) => string;
}

/** Colors read from `@nl/tokens` (generated from `design/tokens.json`). */
export const DEVICE_COLORS = {
  accent: tokens.character.body,
  eye: tokens.character.eye,
  blush: tokens.character.blush,
  mic: tokens.character.mic,
  error: themes.sea.light.color.danger.fill,
  screenBg: themes.sea.dark.color.surface.app,
  bezel: themes.sea.dark.color.surface.raised,
  ledSocketBg: themes.sea.dark.color.surface.sunken,
  ledSocketBorder: themes.sea.dark.color.line.strong,
} as const;

/** Minimum WCAG contrast ratio for an accent against the small screen background. */
export const MIN_ACCENT_CONTRAST = 3;
/** Minimum OKLCH hue distance (degrees) from the reserved microphone hue. */
export const MIN_MIC_HUE_DISTANCE = 30;
/** Default eight-character enrollment code (docs/design/0002-gateway-trust-and-admin.md). */
export const DEFAULT_PAIRING_CODE = "K7M9P4R2";
/** Duration (ms) a one-shot gesture stays visible on the small screen. */
export const GESTURE_DURATION_MS = 450;

export interface DeviceFaceOptions {
  /** Which surface(s) to draw. Defaults to `"both"`. */
  surface?: DeviceSurface;
  /** Initial state. Defaults to `"idle"`. */
  state?: DeviceState;
  /** Initial expression, or null for neutral. */
  expression?: Expression | null;
  /** Character pack accent color (hex); validated with fallback to default accent. */
  accent?: string;
  /** Initial audio level in [0, 1] for `"speaking"`. */
  audioLevel?: number;
  /** Eight-character pairing code shown in `"pairing"`. */
  pairingCode?: string;
  /** Short error code shown in `"error"`. */
  errorCode?: string;
  /** Number of LEDs in the simulated ring/strip. Defaults to 8. */
  ledCount?: number;
  /** Disables blinking and periodic animation timers; states remain distinct statically. */
  reducedMotion?: boolean;
  /** Locale for built-in accessible labels when `labels` is not supplied. Defaults to `"en"`. */
  locale?: DeviceLocale;
  /** Host-provided accessible label formatters for screen and LEDs. */
  labels?: DeviceFaceLabels;
  /** Injectable timers for deterministic tests. */
  timers?: Timers;
  /** Injectable RNG in [0, 1) for idle blink intervals. */
  random?: () => number;
}

export interface DeviceFaceView {
  setState(state: DeviceState): void;
  setExpression(expression: Expression | null): void;
  /** Plays a gesture once on the small screen and returns to the current state; no-op on LEDs. */
  playGesture(gesture: Gesture): void;
  setAudioLevel(level: number): void;
  setPairingCode(code: string): void;
  setErrorCode(code: string): void;
  setAccent(color: string): void;
  setReducedMotion(reduced: boolean): void;
  destroy(): void;
}

/** Idle blink interval bounds (ms) and blink hold duration (ms). */
export const BLINK_MIN_MS = 2200;
export const BLINK_MAX_MS = 5200;
export const BLINK_HOLD_MS = 140;

const SVG_NS = "http://www.w3.org/2000/svg";
const MIC_HUE = rgbToOklch(hexToRgb(DEVICE_COLORS.mic)).h;

const STATE_LABELS: Record<DeviceLocale, Record<DeviceState, string>> = {
  en: {
    idle: "idle",
    listening: "listening",
    thinking: "thinking",
    working: "working",
    speaking: "speaking",
    question: "question",
    device: "waiting for device",
    sleeping: "sleeping",
    offline: "offline",
    error: "error",
    pairing: "pairing",
  },
  "zh-CN": {
    idle: "空闲",
    listening: "聆听中",
    thinking: "思考中",
    working: "处理中",
    speaking: "说话中",
    question: "提问中",
    device: "等待设备",
    sleeping: "休眠中",
    offline: "离线",
    error: "出错",
    pairing: "配对中",
  },
};

function defaultScreenLabel(locale: DeviceLocale, ctx: DeviceFaceLabelContext): string {
  const stateText = STATE_LABELS[locale][ctx.state];
  if (locale === "zh-CN") {
    if (ctx.state === "pairing") return `设备小屏：${stateText}，配对码 ${ctx.pairingCode}`;
    if (ctx.state === "error") return `设备小屏：${stateText}，错误码 ${ctx.errorCode}`;
    return `设备小屏：${stateText}`;
  }
  if (ctx.state === "pairing") return `Device small screen: ${stateText}, pairing code ${ctx.pairingCode}`;
  if (ctx.state === "error") return `Device small screen: ${stateText}, error code ${ctx.errorCode}`;
  return `Device small screen: ${stateText}`;
}

function defaultLedsLabel(locale: DeviceLocale, ctx: DeviceFaceLabelContext): string {
  const stateText = STATE_LABELS[locale][ctx.state];
  if (locale === "zh-CN") {
    if (ctx.state === "pairing") return `设备指示灯：${stateText}，配对码 ${ctx.pairingCode}`;
    if (ctx.state === "error") return `设备指示灯：${stateText}，错误码 ${ctx.errorCode}`;
    return `设备指示灯：${stateText}`;
  }
  if (ctx.state === "pairing") return `Device LEDs: ${stateText}, pairing code ${ctx.pairingCode}`;
  if (ctx.state === "error") return `Device LEDs: ${stateText}, error code ${ctx.errorCode}`;
  return `Device LEDs: ${stateText}`;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/** Validates an 8-character alphanumeric pairing code, falling back to `DEFAULT_PAIRING_CODE`. */
export function resolvePairingCode(code: string | undefined): string {
  if (!code) return DEFAULT_PAIRING_CODE;
  const normalized = code.trim().toUpperCase();
  return /^[A-Z0-9]{8}$/.test(normalized) ? normalized : DEFAULT_PAIRING_CODE;
}

/**
 * Validates a candidate accent color: must be a 6-digit hex color with
 * sufficient contrast against both `screenBg` and the LED bezel/socket, and at
 * least `MIN_MIC_HUE_DISTANCE` degrees from the reserved microphone hue in
 * OKLCH. Falls back to the default character accent otherwise.
 */
export function resolveDeviceAccent(
  candidate: string | undefined,
  screenBg: string = DEVICE_COLORS.screenBg,
): string {
  if (!candidate) return DEVICE_COLORS.accent;
  const trimmed = candidate.trim();
  let rgb;
  try {
    rgb = hexToRgb(trimmed);
  } catch {
    return DEVICE_COLORS.accent;
  }
  if (contrastRatio(rgb, hexToRgb(screenBg)) < MIN_ACCENT_CONTRAST) return DEVICE_COLORS.accent;
  if (contrastRatio(rgb, hexToRgb(DEVICE_COLORS.bezel)) < MIN_ACCENT_CONTRAST) return DEVICE_COLORS.accent;
  const oklch = rgbToOklch(rgb);
  if (hueDistance(oklch.h, MIC_HUE) < MIN_MIC_HUE_DISTANCE) return DEVICE_COLORS.accent;
  return trimmed.toLowerCase();
}

/** Whether an LED pattern animates over time and needs periodic repainting. */
export function isAnimatedLedPattern(pattern: LedPattern): boolean {
  return pattern !== "off" && pattern !== "steady" && pattern !== "audio";
}

/** Maps a device state to its LED color and rhythm (section 9). */
export function ledSpecFor(state: DeviceState, accent?: string): LedSpec {
  const safeAccent = resolveDeviceAccent(accent);
  switch (state) {
    case "idle":
      return { color: safeAccent, pattern: "breathe" };
    case "listening":
      return { color: DEVICE_COLORS.mic, pattern: "steady" };
    case "thinking":
    case "working":
      return { color: safeAccent, pattern: "pulse" };
    case "speaking":
      return { color: safeAccent, pattern: "audio" };
    case "question":
      return { color: safeAccent, pattern: "wave" };
    case "sleeping":
    case "device":
      return { color: safeAccent, pattern: "off" };
    case "offline":
      return { color: safeAccent, pattern: "slow-blink" };
    case "pairing":
      return { color: safeAccent, pattern: "fast-blink" };
    case "error":
      return { color: DEVICE_COLORS.error, pattern: "error-blink" };
  }
}

/**
 * Deterministic LED brightness in [0, 1] for a given pattern, timestamp, and
 * optional LED index (used by `"wave"`). Useful both for live ticks and tests.
 */
export function sampleLedBrightness(
  pattern: LedPattern,
  tMs: number,
  audioLevel = 0,
  ledIndex = 0,
  ledCount = 8,
): number {
  const t = Math.max(0, tMs);
  switch (pattern) {
    case "off":
      return 0.16;
    case "steady":
      return 1;
    case "audio":
      return 0.24 + 0.76 * clamp01(audioLevel);
    case "breathe": {
      const phase = (t % 4000) / 4000;
      return 0.24 + 0.46 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
    }
    case "pulse": {
      const phase = (t % 1800) / 1800;
      return 0.32 + 0.68 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
    }
    case "wave": {
      const count = Math.max(1, ledCount);
      const phase = ((t % 2400) / 2400 + ledIndex / count) % 1;
      return 0.22 + 0.78 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
    }
    case "slow-blink": {
      const cycle = t % 2400;
      return cycle < 600 ? 0.55 : 0.18;
    }
    case "fast-blink": {
      const cycle = t % 400;
      return cycle < 200 ? 1 : 0.18;
    }
    case "error-blink": {
      const cycle = t % 700;
      return cycle < 350 ? 1 : 0.18;
    }
  }
}

/**
 * Static LED brightness in [0, 1] for `reducedMotion` mode so every state
 * remains distinguishable without motion.
 */
export function sampleReducedLedBrightness(
  pattern: LedPattern,
  audioLevel = 0,
  ledIndex = 0,
  ledCount = 8,
): number {
  const count = Math.max(1, ledCount);
  switch (pattern) {
    case "off":
      return 0.04;
    case "steady":
      return 1;
    case "audio": {
      // Center-weighted symmetric bar so speaking never collides with uniform idle/pulse at any audioLevel.
      const center = (count - 1) / 2;
      const dist = center === 0 ? 0 : Math.abs(ledIndex - center) / center;
      const level = clamp01(audioLevel);
      return Number(Math.max(0.18, Math.min(1, 0.22 + (0.28 + 0.5 * level) * (1 - 0.65 * dist))).toFixed(2));
    }
    case "breathe":
      return 0.3;
    case "pulse":
      return 0.68;
    case "wave": {
      const ratio = count === 1 ? 0.5 : ledIndex / (count - 1);
      return Number((0.25 + 0.7 * ratio).toFixed(2));
    }
    case "slow-blink":
      return ledIndex % 2 === 0 ? 0.4 : 0.08;
    case "fast-blink":
      return ledIndex % 2 === 0 ? 1 : 0.12;
    case "error-blink":
      return ledIndex === 0 || ledIndex === count - 1 ? 1 : 0.35;
  }
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** Draws one pair of eyes for an expression (section 9: one eye shape per expression). */
function appendExpressionEyes(group: SVGGElement, expression: Expression, color: string): void {
  const eyes = svgEl("g", { "data-eyes": expression });
  const stroke = { fill: "none", stroke: color, "stroke-width": 4, "stroke-linecap": "round", "stroke-linejoin": "round" };
  switch (expression) {
    case "happy":
      eyes.append(
        svgEl("path", { ...stroke, d: "M34 44 Q42 32 50 44" }),
        svgEl("path", { ...stroke, d: "M78 44 Q86 32 94 44" }),
      );
      break;
    case "excited":
      eyes.append(
        svgEl("path", { ...stroke, "stroke-width": 4.5, d: "M32 45 L42 32 L52 45" }),
        svgEl("path", { ...stroke, "stroke-width": 4.5, d: "M76 45 L86 32 L96 45" }),
      );
      break;
    case "sad":
      eyes.append(
        svgEl("path", { ...stroke, d: "M34 38 Q42 46 50 42" }),
        svgEl("path", { ...stroke, d: "M78 42 Q86 46 94 38" }),
      );
      break;
    case "worried":
      eyes.append(
        svgEl("rect", { x: 37, y: 34, width: 10, height: 18, rx: 5, fill: color }),
        svgEl("rect", { x: 81, y: 34, width: 10, height: 18, rx: 5, fill: color }),
        svgEl("path", { ...stroke, "stroke-width": 3, d: "M34 30 L48 26" }),
        svgEl("path", { ...stroke, "stroke-width": 3, d: "M94 30 L80 26" }),
      );
      break;
    case "surprised":
      eyes.append(
        svgEl("ellipse", { cx: 42, cy: 40, rx: 7, ry: 12, fill: color }),
        svgEl("ellipse", { cx: 86, cy: 40, rx: 7, ry: 12, fill: color }),
      );
      break;
    case "shy":
      eyes.append(
        svgEl("path", { ...stroke, d: "M35 42 Q42 36 49 42" }),
        svgEl("path", { ...stroke, d: "M79 42 Q86 36 93 42" }),
        svgEl("circle", { cx: 30, cy: 52, r: 4, fill: DEVICE_COLORS.blush, opacity: 0.85 }),
        svgEl("circle", { cx: 98, cy: 52, r: 4, fill: DEVICE_COLORS.blush, opacity: 0.85 }),
      );
      break;
    case "pouting":
      eyes.append(
        svgEl("rect", { x: 37, y: 35, width: 10, height: 15, rx: 4, fill: color }),
        svgEl("rect", { x: 81, y: 35, width: 10, height: 15, rx: 4, fill: color }),
        svgEl("path", { ...stroke, "stroke-width": 3, d: "M34 29 L50 34" }),
        svgEl("path", { ...stroke, "stroke-width": 3, d: "M94 29 L78 34" }),
      );
      break;
    case "neutral":
    default:
      eyes.append(
        svgEl("rect", { x: 37, y: 28, width: 10, height: 24, rx: 5, fill: color }),
        svgEl("rect", { x: 81, y: 28, width: 10, height: 24, rx: 5, fill: color }),
      );
  }
  group.append(eyes);
}

/**
 * Mounts the simulated device face(s) into `container`.
 */
export function mountDeviceFace(container: HTMLElement, options: DeviceFaceOptions = {}): DeviceFaceView {
  const surface: DeviceSurface = options.surface ?? "both";
  const timers = options.timers ?? browserTimers;
  const random = options.random ?? Math.random;
  const locale: DeviceLocale = options.locale ?? "en";
  const labels = options.labels;
  const ledCount = Math.max(1, Math.min(24, Math.floor(options.ledCount ?? 8)));

  let reducedMotion = options.reducedMotion ?? false;
  let state: DeviceState = options.state ?? "idle";
  let expression: Expression | null = options.expression ?? null;
  let accent = resolveDeviceAccent(options.accent);
  let audioLevel = clamp01(options.audioLevel ?? 0.45);
  let pairingCode = resolvePairingCode(options.pairingCode);
  let errorCode = options.errorCode ?? "E01";
  let blinking = false;
  let activeGesture: Gesture | null = null;
  let elapsedMs = 0;
  let destroyed = false;

  let blinkTimer: number | null = null;
  let blinkReleaseTimer: number | null = null;
  let gestureTimer: number | null = null;
  let tickTimer: number | null = null;

  const root = document.createElement("div");
  root.className = "nl-device-face";
  root.style.display = "flex";
  root.style.alignItems = "center";
  root.style.justifyContent = "center";
  root.style.gap = `${tokens.space["6"]}px`;
  root.style.width = "100%";
  root.style.height = "100%";
  root.style.boxSizing = "border-box";
  root.style.padding = `${tokens.space["4"]}px`;

  let screenSvg: SVGSVGElement | null = null;
  if (surface === "screen" || surface === "both") {
    const bezel = document.createElement("div");
    bezel.className = "nl-device-screen";
    bezel.style.width = `${tokens.space["16"] * 2 + tokens.space["8"]}px`;
    bezel.style.height = `${tokens.space["16"] + tokens.space["10"]}px`;
    bezel.style.borderRadius = `${tokens.radius.xl}px`;
    bezel.style.backgroundColor = DEVICE_COLORS.bezel;
    bezel.style.padding = `${tokens.space["2"]}px`;
    bezel.style.boxSizing = "border-box";
    bezel.style.display = "flex";
    bezel.style.alignItems = "center";
    bezel.style.justifyContent = "center";
    screenSvg = svgEl("svg", { viewBox: "0 0 128 80", width: "100%", height: "100%", role: "img" });
    bezel.append(screenSvg);
    root.append(bezel);
  }

  let ledDots: HTMLSpanElement[] = [];
  let ledStrip: HTMLDivElement | null = null;
  if (surface === "leds" || surface === "both") {
    ledStrip = document.createElement("div");
    ledStrip.className = "nl-device-leds";
    ledStrip.setAttribute("role", "img");
    ledStrip.style.display = "flex";
    ledStrip.style.alignItems = "center";
    ledStrip.style.gap = `${tokens.space["2"]}px`;
    ledStrip.style.padding = `${tokens.space["3"]}px ${tokens.space["4"]}px`;
    ledStrip.style.borderRadius = `${tokens.radius.full}px`;
    ledStrip.style.backgroundColor = DEVICE_COLORS.bezel;
    ledDots = Array.from({ length: ledCount }, () => {
      const socket = document.createElement("span");
      socket.className = "nl-device-led-socket";
      socket.style.width = `${tokens.space["3"]}px`;
      socket.style.height = `${tokens.space["3"]}px`;
      socket.style.borderRadius = `${tokens.radius.full}px`;
      socket.style.display = "inline-flex";
      socket.style.boxSizing = "border-box";
      socket.style.backgroundColor = DEVICE_COLORS.ledSocketBg;
      socket.style.border = `${tokens.border.width.hairline}px solid ${DEVICE_COLORS.ledSocketBorder}`;
      const dot = document.createElement("span");
      dot.className = "nl-device-led";
      dot.style.width = "100%";
      dot.style.height = "100%";
      dot.style.borderRadius = `${tokens.radius.full}px`;
      dot.style.display = "block";
      socket.append(dot);
      ledStrip!.append(socket);
      return dot;
    });
    root.append(ledStrip);
  }

  container.append(root);

  const clearBlinkTimers = () => {
    if (blinkTimer !== null) {
      timers.clearTimeout(blinkTimer);
      blinkTimer = null;
    }
    if (blinkReleaseTimer !== null) {
      timers.clearTimeout(blinkReleaseTimer);
      blinkReleaseTimer = null;
    }
    blinking = false;
  };

  const clearGestureTimer = () => {
    if (gestureTimer !== null) {
      timers.clearTimeout(gestureTimer);
      gestureTimer = null;
    }
    activeGesture = null;
  };

  const clearTickTimer = () => {
    if (tickTimer !== null) {
      timers.clearTimeout(tickTimer);
      tickTimer = null;
    }
  };

  const scheduleBlink = () => {
    clearBlinkTimers();
    if (destroyed || reducedMotion || !screenSvg || state !== "idle") return;
    const wait = Math.round(BLINK_MIN_MS + clamp01(random()) * (BLINK_MAX_MS - BLINK_MIN_MS));
    blinkTimer = timers.setTimeout(() => {
      if (destroyed || state !== "idle") return;
      blinking = true;
      renderScreen();
      blinkReleaseTimer = timers.setTimeout(() => {
        if (destroyed) return;
        blinking = false;
        renderScreen();
        scheduleBlink();
      }, BLINK_HOLD_MS);
    }, wait);
  };

  const syncAriaLabels = () => {
    const ctx: DeviceFaceLabelContext = { state, pairingCode, errorCode };
    if (screenSvg) {
      const label = labels?.screen ? labels.screen(ctx) : defaultScreenLabel(locale, ctx);
      screenSvg.setAttribute("aria-label", label);
    }
    if (ledStrip) {
      const label = labels?.leds ? labels.leds(ctx) : defaultLedsLabel(locale, ctx);
      ledStrip.setAttribute("aria-label", label);
    }
  };

  const renderScreen = () => {
    if (!screenSvg) return;
    screenSvg.replaceChildren();
    screenSvg.append(svgEl("rect", { x: 0, y: 0, width: 128, height: 80, rx: 10, fill: DEVICE_COLORS.screenBg }));

    const faceAttrs: Record<string, string | number> = { class: "nl-device-face-layer" };
    if (activeGesture) {
      faceAttrs["data-gesture"] = activeGesture;
      switch (activeGesture) {
        case "nod":
          faceAttrs.transform = "translate(0 4)";
          break;
        case "shake":
          faceAttrs.transform = "translate(-5 0)";
          break;
        case "tilt":
          faceAttrs.transform = "rotate(10 64 40)";
          break;
        case "bounce":
          faceAttrs.transform = "translate(0 -5)";
          break;
        case "wave":
          break;
      }
    }
    const face = svgEl("g", faceAttrs);
    const eyeColor = DEVICE_COLORS.eye;

    switch (state) {
      case "idle": {
        if (blinking) {
          face.append(
            svgEl("rect", { x: 35, y: 39, width: 14, height: 3, rx: 1.5, fill: eyeColor, "data-glyph": "blink" }),
            svgEl("rect", { x: 79, y: 39, width: 14, height: 3, rx: 1.5, fill: eyeColor }),
          );
        } else {
          appendExpressionEyes(face, expression ?? "neutral", eyeColor);
        }
        break;
      }
      case "listening": {
        face.append(
          svgEl("rect", {
            x: 4,
            y: 4,
            width: 120,
            height: 72,
            rx: 8,
            fill: "none",
            stroke: DEVICE_COLORS.mic,
            "stroke-width": 3,
            "data-glyph": "mic-ring",
          }),
        );
        appendExpressionEyes(face, expression ?? "neutral", eyeColor);
        break;
      }
      case "thinking":
      case "working": {
        const shifted = svgEl("g", { transform: "translate(0 -6)" });
        appendExpressionEyes(shifted, expression ?? "neutral", eyeColor);
        face.append(
          shifted,
          svgEl("circle", { cx: 52, cy: 62, r: 3, fill: accent, "data-glyph": "dots" }),
          svgEl("circle", { cx: 64, cy: 62, r: 3, fill: accent }),
          svgEl("circle", { cx: 76, cy: 62, r: 3, fill: accent }),
        );
        break;
      }
      case "speaking": {
        appendExpressionEyes(face, expression ?? "neutral", eyeColor);
        const mouthW = Math.round(14 + 28 * audioLevel);
        const mouthH = Math.round(4 + 8 * audioLevel);
        face.append(
          svgEl("rect", {
            x: Math.round(64 - mouthW / 2),
            y: Math.round(62 - mouthH / 2),
            width: mouthW,
            height: mouthH,
            rx: Math.round(mouthH / 2),
            fill: accent,
            "data-glyph": "mouth-bar",
          }),
        );
        break;
      }
      case "question": {
        const tilted = svgEl("g", { transform: "rotate(-7 64 40)" });
        if (expression && expression !== "neutral") {
          appendExpressionEyes(tilted, expression, eyeColor);
        } else {
          const defaultEyes = svgEl("g", { "data-eyes": "neutral" });
          defaultEyes.append(
            svgEl("rect", { x: 35, y: 28, width: 10, height: 22, rx: 5, fill: eyeColor }),
            svgEl("rect", { x: 75, y: 36, width: 12, height: 7, rx: 3.5, fill: eyeColor }),
          );
          tilted.append(defaultEyes);
        }
        const q = svgEl("text", {
          x: 106,
          y: 44,
          fill: accent,
          "font-size": 24,
          "font-weight": "700",
          "text-anchor": "middle",
          "data-glyph": "question",
        });
        q.textContent = "?";
        face.append(tilted, q);
        break;
      }
      case "sleeping":
      case "device": {
        face.append(
          svgEl("rect", { x: 35, y: 40, width: 14, height: 3, rx: 1.5, fill: eyeColor, opacity: 0.7, "data-glyph": "closed-eyes" }),
          svgEl("rect", { x: 79, y: 40, width: 14, height: 3, rx: 1.5, fill: eyeColor, opacity: 0.7 }),
        );
        break;
      }
      case "offline": {
        const dimmed = svgEl("g", { opacity: 0.35, transform: "translate(0 -4)" });
        appendExpressionEyes(dimmed, expression ?? "neutral", eyeColor);
        face.append(
          dimmed,
          svgEl("line", { x1: 54, y1: 66, x2: 74, y2: 56, stroke: eyeColor, "stroke-width": 2.5, opacity: 0.65, "data-glyph": "offline" }),
          svgEl("circle", { cx: 64, cy: 61, r: 7, fill: "none", stroke: eyeColor, "stroke-width": 2, opacity: 0.65 }),
        );
        break;
      }
      case "pairing": {
        const codeEl = svgEl("text", {
          x: 64,
          y: 47,
          fill: eyeColor,
          "font-family": tokens.font.family.mono,
          "font-size": 16,
          "font-weight": "700",
          "text-anchor": "middle",
          "data-glyph": "pairing-code",
        });
        codeEl.textContent = pairingCode;
        face.append(codeEl);
        break;
      }
      case "error": {
        const cross = { stroke: DEVICE_COLORS.error, "stroke-width": 4, "stroke-linecap": "round" };
        face.append(
          svgEl("line", { ...cross, x1: 35, y1: 24, x2: 49, y2: 38, "data-glyph": "error-eyes" }),
          svgEl("line", { ...cross, x1: 49, y1: 24, x2: 35, y2: 38 }),
          svgEl("line", { ...cross, x1: 79, y1: 24, x2: 93, y2: 38 }),
          svgEl("line", { ...cross, x1: 93, y1: 24, x2: 79, y2: 38 }),
        );
        const errEl = svgEl("text", {
          x: 64,
          y: 64,
          fill: DEVICE_COLORS.error,
          "font-family": tokens.font.family.mono,
          "font-size": 15,
          "font-weight": "700",
          "text-anchor": "middle",
          "data-glyph": "error-code",
        });
        errEl.textContent = errorCode;
        face.append(errEl);
        break;
      }
    }

    if (activeGesture === "wave") {
      face.append(
        svgEl("path", {
          d: "M104 22 Q112 14 118 22",
          fill: "none",
          stroke: accent,
          "stroke-width": 3,
          "stroke-linecap": "round",
          "data-glyph": "gesture-wave",
        }),
      );
    }

    screenSvg.append(face);
    root.dataset.blink = blinking ? "true" : "false";
    if (activeGesture) root.dataset.gesture = activeGesture;
    else delete root.dataset.gesture;
  };

  const renderLeds = () => {
    const spec = ledSpecFor(state, accent);
    root.dataset.ledPattern = spec.pattern;
    root.dataset.ledColor = spec.color;
    if (!ledDots.length) return;
    ledDots.forEach((dot, i) => {
      const b = reducedMotion
        ? sampleReducedLedBrightness(spec.pattern, audioLevel, i, ledDots.length)
        : sampleLedBrightness(spec.pattern, elapsedMs, audioLevel, i, ledDots.length);
      dot.style.backgroundColor = spec.color;
      dot.style.opacity = b.toFixed(2);
      dot.style.boxShadow = b >= 0.25 ? `0 0 ${Math.round(3 + b * 7)}px ${spec.color}` : "none";
      dot.dataset.brightness = b.toFixed(2);
    });
  };

  const syncMeta = () => {
    root.dataset.state = state;
    root.dataset.expression = expression ?? "neutral";
    root.dataset.surface = surface;
    root.dataset.reducedMotion = reducedMotion ? "true" : "false";
    syncAriaLabels();
  };

  const syncLedTick = () => {
    clearTickTimer();
    const spec = ledSpecFor(state, accent);
    if (destroyed || reducedMotion || !ledDots.length || !isAnimatedLedPattern(spec.pattern)) return;
    const step = () => {
      if (destroyed) return;
      elapsedMs += 100;
      renderLeds();
      tickTimer = timers.setTimeout(step, 100);
    };
    tickTimer = timers.setTimeout(step, 100);
  };

  syncMeta();
  renderScreen();
  renderLeds();
  scheduleBlink();
  syncLedTick();

  return {
    setState(next) {
      if (destroyed || next === state) return;
      state = next;
      syncMeta();
      scheduleBlink();
      renderScreen();
      renderLeds();
      syncLedTick();
    },
    setExpression(next) {
      if (destroyed) return;
      expression = next;
      syncMeta();
      renderScreen();
      // Expressions do not affect LEDs (section 9).
    },
    playGesture(gesture) {
      if (destroyed || reducedMotion || !screenSvg) return;
      // On LEDs, gestures are a defined no-op.
      clearGestureTimer();
      activeGesture = gesture;
      renderScreen();
      gestureTimer = timers.setTimeout(() => {
        if (destroyed) return;
        activeGesture = null;
        gestureTimer = null;
        renderScreen();
      }, GESTURE_DURATION_MS);
    },
    setAudioLevel(level) {
      if (destroyed) return;
      audioLevel = clamp01(level);
      if (state === "speaking") {
        renderScreen();
        renderLeds();
      }
    },
    setPairingCode(code) {
      if (destroyed) return;
      pairingCode = resolvePairingCode(code);
      syncAriaLabels();
      if (state === "pairing") renderScreen();
    },
    setErrorCode(code) {
      if (destroyed) return;
      errorCode = code;
      syncAriaLabels();
      if (state === "error") renderScreen();
    },
    setAccent(color) {
      if (destroyed) return;
      accent = resolveDeviceAccent(color);
      renderScreen();
      renderLeds();
    },
    setReducedMotion(reduced) {
      if (destroyed || reducedMotion === reduced) return;
      reducedMotion = reduced;
      syncMeta();
      scheduleBlink();
      renderScreen();
      renderLeds();
      syncLedTick();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearBlinkTimers();
      clearGestureTimer();
      clearTickTimer();
      root.remove();
    },
  };
}
