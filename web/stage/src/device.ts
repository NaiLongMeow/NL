/**
 * Device faces (UI design note, section 9): simulates the cue set on a small
 * screen (the default ball's upright eyes plus state glyphs) and on LEDs
 * (color and rhythm), for browser review and golden tests in `web/stage`.
 *
 * Colors default to the character tokens in design/tokens.json (`#1a8aff`
 * accent, `#ffffff` eyes, `#ff971e` reserved microphone hue, `#c22630` error
 * red) and may be overridden by a character pack's accent. Expressions affect
 * the small screen's eye shape only; LEDs ignore expressions.
 */

import { STATES, type Expression } from "@nl/avatar-skill/format";
import { browserTimers, type Timers } from "./avatar";

/** All harness states plus device-only pairing (UI design note, section 9). */
export const DEVICE_STATES = [...STATES, "pairing"] as const;
export type DeviceState = (typeof DEVICE_STATES)[number];

/** Which hardware surface(s) to render. */
export type DeviceSurface = "screen" | "leds" | "both";

/** Named LED rhythms from section 9's table. */
export type LedPattern =
  | "breathe"
  | "steady"
  | "pulse"
  | "audio"
  | "double-blink"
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

/** Default colors matching design/tokens.json (`character.*` and `palette.red.53`). */
export const DEVICE_COLORS = {
  accent: "#1a8aff",
  eye: "#ffffff",
  mic: "#ff971e",
  error: "#c22630",
  screenBg: "#0d1117",
  bezel: "#1c222b",
} as const;

export interface DeviceFaceOptions {
  /** Which surface(s) to draw. Defaults to `"both"`. */
  surface?: DeviceSurface;
  /** Initial state. Defaults to `"idle"`. */
  state?: DeviceState;
  /** Initial expression, or null for neutral. */
  expression?: Expression | null;
  /** Character pack accent color (used for LEDs and screen accents). */
  accent?: string;
  /** Initial audio level in [0, 1] for `"speaking"`. */
  audioLevel?: number;
  /** Short pairing code shown in `"pairing"`. */
  pairingCode?: string;
  /** Short error code shown in `"error"`. */
  errorCode?: string;
  /** Number of LEDs in the simulated ring/strip. Defaults to 8. */
  ledCount?: number;
  /** Disables blinking and periodic animation timers. */
  reducedMotion?: boolean;
  /** Injectable timers for deterministic tests. */
  timers?: Timers;
  /** Injectable RNG in [0, 1) for idle blink intervals. */
  random?: () => number;
}

export interface DeviceFaceView {
  setState(state: DeviceState): void;
  setExpression(expression: Expression | null): void;
  setAudioLevel(level: number): void;
  setPairingCode(code: string): void;
  setErrorCode(code: string): void;
  setAccent(color: string): void;
  destroy(): void;
}

/** Idle blink interval bounds (ms) and blink hold duration (ms). */
export const BLINK_MIN_MS = 2200;
export const BLINK_MAX_MS = 5200;
export const BLINK_HOLD_MS = 140;

const SVG_NS = "http://www.w3.org/2000/svg";

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/** Maps a device state to its LED color and rhythm (section 9). */
export function ledSpecFor(state: DeviceState, accent: string = DEVICE_COLORS.accent): LedSpec {
  switch (state) {
    case "idle":
      return { color: accent, pattern: "breathe" };
    case "listening":
      return { color: DEVICE_COLORS.mic, pattern: "steady" };
    case "thinking":
    case "working":
      return { color: accent, pattern: "pulse" };
    case "speaking":
      return { color: accent, pattern: "audio" };
    case "approval":
      return { color: accent, pattern: "double-blink" };
    case "question":
      return { color: accent, pattern: "wave" };
    case "sleeping":
    case "device":
      return { color: accent, pattern: "off" };
    case "offline":
      return { color: accent, pattern: "slow-blink" };
    case "pairing":
      return { color: accent, pattern: "fast-blink" };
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
      return 0.04;
    case "steady":
      return 1;
    case "audio":
      return 0.18 + 0.82 * clamp01(audioLevel);
    case "breathe": {
      const phase = (t % 4000) / 4000;
      return 0.1 + 0.35 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
    }
    case "pulse": {
      const phase = (t % 1800) / 1800;
      return 0.2 + 0.8 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
    }
    case "double-blink": {
      const cycle = t % 1600;
      return (cycle < 160 || (cycle >= 320 && cycle < 480)) ? 1 : 0.12;
    }
    case "wave": {
      const count = Math.max(1, ledCount);
      const phase = ((t % 2400) / 2400 + ledIndex / count) % 1;
      return 0.15 + 0.85 * (0.5 - 0.5 * Math.cos(phase * Math.PI * 2));
    }
    case "slow-blink": {
      const cycle = t % 2400;
      return cycle < 600 ? 0.35 : 0.06;
    }
    case "fast-blink": {
      const cycle = t % 400;
      return cycle < 200 ? 1 : 0.1;
    }
    case "error-blink": {
      const cycle = t % 700;
      return cycle < 350 ? 1 : 0.08;
    }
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
  const stroke = { fill: "none", stroke: color, "stroke-width": 4, "stroke-linecap": "round", "stroke-linejoin": "round" };
  switch (expression) {
    case "happy":
      group.append(
        svgEl("path", { ...stroke, d: "M34 44 Q42 32 50 44" }),
        svgEl("path", { ...stroke, d: "M78 44 Q86 32 94 44" }),
      );
      return;
    case "excited":
      group.append(
        svgEl("path", { ...stroke, "stroke-width": 4.5, d: "M32 45 L42 32 L52 45" }),
        svgEl("path", { ...stroke, "stroke-width": 4.5, d: "M76 45 L86 32 L96 45" }),
      );
      return;
    case "sad":
      group.append(
        svgEl("path", { ...stroke, d: "M34 38 Q42 46 50 42" }),
        svgEl("path", { ...stroke, d: "M78 42 Q86 46 94 38" }),
      );
      return;
    case "worried":
      group.append(
        svgEl("rect", { x: 37, y: 34, width: 10, height: 18, rx: 5, fill: color }),
        svgEl("rect", { x: 81, y: 34, width: 10, height: 18, rx: 5, fill: color }),
        svgEl("path", { ...stroke, "stroke-width": 3, d: "M34 30 L48 26" }),
        svgEl("path", { ...stroke, "stroke-width": 3, d: "M94 30 L80 26" }),
      );
      return;
    case "surprised":
      group.append(
        svgEl("ellipse", { cx: 42, cy: 40, rx: 7, ry: 12, fill: color }),
        svgEl("ellipse", { cx: 86, cy: 40, rx: 7, ry: 12, fill: color }),
      );
      return;
    case "shy":
      group.append(
        svgEl("path", { ...stroke, d: "M35 42 Q42 36 49 42" }),
        svgEl("path", { ...stroke, d: "M79 42 Q86 36 93 42" }),
        svgEl("circle", { cx: 30, cy: 52, r: 4, fill: "#ff8cc6", opacity: 0.85 }),
        svgEl("circle", { cx: 98, cy: 52, r: 4, fill: "#ff8cc6", opacity: 0.85 }),
      );
      return;
    case "pouting":
      group.append(
        svgEl("rect", { x: 37, y: 35, width: 10, height: 15, rx: 4, fill: color }),
        svgEl("rect", { x: 81, y: 35, width: 10, height: 15, rx: 4, fill: color }),
        svgEl("path", { ...stroke, "stroke-width": 3, d: "M34 29 L50 34" }),
        svgEl("path", { ...stroke, "stroke-width": 3, d: "M94 29 L78 34" }),
      );
      return;
    case "neutral":
    default:
      group.append(
        svgEl("rect", { x: 37, y: 28, width: 10, height: 24, rx: 5, fill: color }),
        svgEl("rect", { x: 81, y: 28, width: 10, height: 24, rx: 5, fill: color }),
      );
  }
}

/**
 * Mounts the simulated device face(s) into `container`.
 */
export function mountDeviceFace(container: HTMLElement, options: DeviceFaceOptions = {}): DeviceFaceView {
  const surface: DeviceSurface = options.surface ?? "both";
  const timers = options.timers ?? browserTimers;
  const random = options.random ?? Math.random;
  const reducedMotion = options.reducedMotion ?? false;
  const ledCount = Math.max(1, Math.min(24, Math.floor(options.ledCount ?? 8)));

  let state: DeviceState = options.state ?? "idle";
  let expression: Expression | null = options.expression ?? null;
  let accent = options.accent ?? DEVICE_COLORS.accent;
  let audioLevel = clamp01(options.audioLevel ?? 0.45);
  let pairingCode = options.pairingCode ?? "482-917";
  let errorCode = options.errorCode ?? "E01";
  let blinking = false;
  let elapsedMs = 0;
  let destroyed = false;

  let blinkTimer: number | null = null;
  let blinkReleaseTimer: number | null = null;
  let tickTimer: number | null = null;

  const root = document.createElement("div");
  root.className = "nl-device-face";
  root.style.cssText =
    "display:flex;align-items:center;justify-content:center;gap:24px;width:100%;height:100%;box-sizing:border-box;padding:16px";

  let screenSvg: SVGSVGElement | null = null;
  if (surface === "screen" || surface === "both") {
    const bezel = document.createElement("div");
    bezel.className = "nl-device-screen";
    bezel.style.cssText =
      `width:160px;height:104px;border-radius:18px;background:${DEVICE_COLORS.bezel};` +
      "padding:8px;box-sizing:border-box;display:flex;align-items:center;justify-content:center";
    screenSvg = svgEl("svg", { viewBox: "0 0 128 80", width: "100%", height: "100%", role: "img", "aria-label": "Device small screen" });
    bezel.append(screenSvg);
    root.append(bezel);
  }

  let ledDots: HTMLSpanElement[] = [];
  let ledStrip: HTMLDivElement | null = null;
  if (surface === "leds" || surface === "both") {
    ledStrip = document.createElement("div");
    ledStrip.className = "nl-device-leds";
    ledStrip.setAttribute("role", "img");
    ledStrip.setAttribute("aria-label", "Device LEDs");
    ledStrip.style.cssText =
      `display:flex;align-items:center;gap:8px;padding:12px 16px;border-radius:999px;background:${DEVICE_COLORS.bezel}`;
    ledDots = Array.from({ length: ledCount }, () => {
      const dot = document.createElement("span");
      dot.className = "nl-device-led";
      dot.style.cssText = "width:12px;height:12px;border-radius:50%;display:inline-block";
      ledStrip!.append(dot);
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

  const scheduleBlink = () => {
    clearBlinkTimers();
    if (destroyed || reducedMotion || state !== "idle") return;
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

  const renderScreen = () => {
    if (!screenSvg) return;
    screenSvg.replaceChildren();
    screenSvg.append(svgEl("rect", { x: 0, y: 0, width: 128, height: 80, rx: 10, fill: DEVICE_COLORS.screenBg }));

    const face = svgEl("g", { class: "nl-device-face-layer" });
    const eyeColor = DEVICE_COLORS.eye;

    switch (state) {
      case "idle": {
        if (blinking) {
          face.append(
            svgEl("rect", { x: 35, y: 39, width: 14, height: 3, rx: 1.5, fill: eyeColor }),
            svgEl("rect", { x: 79, y: 39, width: 14, height: 3, rx: 1.5, fill: eyeColor }),
          );
        } else {
          appendExpressionEyes(face, expression ?? "neutral", eyeColor);
        }
        break;
      }
      case "listening": {
        face.append(
          svgEl("rect", { x: 4, y: 4, width: 120, height: 72, rx: 8, fill: "none", stroke: DEVICE_COLORS.mic, "stroke-width": 3, "data-glyph": "mic-ring" }),
          svgEl("ellipse", { cx: 42, cy: 40, rx: 7, ry: 14, fill: eyeColor }),
          svgEl("ellipse", { cx: 86, cy: 40, rx: 7, ry: 14, fill: eyeColor }),
        );
        break;
      }
      case "thinking":
      case "working": {
        face.append(
          svgEl("rect", { x: 43, y: 26, width: 9, height: 20, rx: 4.5, fill: eyeColor }),
          svgEl("rect", { x: 87, y: 26, width: 9, height: 20, rx: 4.5, fill: eyeColor }),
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
      case "approval": {
        face.append(
          svgEl("ellipse", { cx: 40, cy: 32, rx: 7, ry: 12, fill: eyeColor }),
          svgEl("ellipse", { cx: 80, cy: 32, rx: 7, ry: 12, fill: eyeColor }),
          svgEl("rect", { x: 104, y: 20, width: 5, height: 18, rx: 2.5, fill: accent, "data-glyph": "exclamation" }),
          svgEl("circle", { cx: 106.5, cy: 45, r: 3, fill: accent }),
        );
        break;
      }
      case "question": {
        const tilted = svgEl("g", { transform: "rotate(-7 64 40)" });
        tilted.append(
          svgEl("rect", { x: 35, y: 28, width: 10, height: 22, rx: 5, fill: eyeColor }),
          svgEl("rect", { x: 75, y: 36, width: 12, height: 7, rx: 3.5, fill: eyeColor }),
        );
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
          svgEl("rect", { x: 35, y: 40, width: 14, height: 3, rx: 1.5, fill: eyeColor, opacity: 0.7 }),
          svgEl("rect", { x: 79, y: 40, width: 14, height: 3, rx: 1.5, fill: eyeColor, opacity: 0.7 }),
        );
        break;
      }
      case "offline": {
        face.append(
          svgEl("rect", { x: 37, y: 28, width: 10, height: 20, rx: 5, fill: eyeColor, opacity: 0.35 }),
          svgEl("rect", { x: 81, y: 28, width: 10, height: 20, rx: 5, fill: eyeColor, opacity: 0.35 }),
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
          "font-family": "ui-monospace, monospace",
          "font-size": 20,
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
          "font-family": "ui-monospace, monospace",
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

    screenSvg.append(face);
    root.dataset.blink = blinking ? "true" : "false";
  };

  const renderLeds = () => {
    const spec = ledSpecFor(state, accent);
    root.dataset.ledPattern = spec.pattern;
    root.dataset.ledColor = spec.color;
    if (!ledDots.length) return;
    const t = reducedMotion ? 0 : elapsedMs;
    ledDots.forEach((dot, i) => {
      const b = reducedMotion && spec.pattern !== "off" && spec.pattern !== "audio"
        ? (spec.pattern === "steady" ? 1 : 0.55)
        : sampleLedBrightness(spec.pattern, t, audioLevel, i, ledDots.length);
      dot.style.background = spec.color;
      dot.style.opacity = b.toFixed(2);
      dot.dataset.brightness = b.toFixed(2);
    });
  };

  const syncMeta = () => {
    root.dataset.state = state;
    root.dataset.expression = expression ?? "neutral";
    root.dataset.surface = surface;
  };

  const startTick = () => {
    if (destroyed || reducedMotion || !ledDots.length) return;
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
  startTick();

  return {
    setState(next) {
      if (destroyed) return;
      state = next;
      syncMeta();
      scheduleBlink();
      renderScreen();
      renderLeds();
    },
    setExpression(next) {
      if (destroyed) return;
      expression = next;
      syncMeta();
      renderScreen();
      // Expressions do not affect LEDs (section 9).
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
      pairingCode = code;
      if (state === "pairing") renderScreen();
    },
    setErrorCode(code) {
      if (destroyed) return;
      errorCode = code;
      if (state === "error") renderScreen();
    },
    setAccent(color) {
      if (destroyed) return;
      accent = color;
      renderScreen();
      renderLeds();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      clearBlinkTimers();
      if (tickTimer !== null) {
        timers.clearTimeout(tickTimer);
        tickTimer = null;
      }
      root.remove();
    },
  };
}
