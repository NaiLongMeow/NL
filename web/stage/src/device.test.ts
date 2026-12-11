// @vitest-environment jsdom
import { EXPRESSIONS, GESTURES } from "@nl/avatar-skill/format";
import { themes, tokens } from "@nl/tokens";
import { describe, expect, it } from "vitest";
import type { Timers } from "./avatar";
import {
  BLINK_HOLD_MS,
  BLINK_MIN_MS,
  DEFAULT_PAIRING_CODE,
  DEVICE_STATES,
  GESTURE_DURATION_MS,
  ledSpecFor,
  mountDeviceFace,
  resolveDeviceAccent,
  sampleLedBrightness,
  sampleReducedLedBrightness,
  type DeviceState,
} from "./device";
import { parseDeviceParams } from "./main";

class FakeClock {
  now = 0;
  private nextId = 1;
  private tasks = new Map<number, { at: number; fn: () => void }>();

  timers: Timers = {
    setTimeout: (fn, ms) => {
      const id = this.nextId++;
      this.tasks.set(id, { at: this.now + ms, fn });
      return id;
    },
    clearTimeout: (id) => {
      this.tasks.delete(id);
    },
  };

  get pendingCount(): number {
    return this.tasks.size;
  }

  advance(ms: number): void {
    const target = this.now + ms;
    while (true) {
      let earliestId: number | null = null;
      let earliestAt = Infinity;
      for (const [id, task] of this.tasks) {
        if (task.at <= target && task.at < earliestAt) {
          earliestAt = task.at;
          earliestId = id;
        }
      }
      if (earliestId === null) break;
      const task = this.tasks.get(earliestId)!;
      this.tasks.delete(earliestId);
      this.now = task.at;
      task.fn();
    }
    this.now = target;
  }
}

describe("device face renderer", () => {
  it("excludes removed approval state and reads default colors from @nl/tokens", () => {
    expect((DEVICE_STATES as readonly string[]).includes("approval")).toBe(false);
    expect(DEVICE_STATES).toContain("question");
    expect(DEVICE_STATES).toContain("pairing");

    expect(ledSpecFor("idle")).toEqual({ color: tokens.character.body, pattern: "breathe" });
    expect(ledSpecFor("listening")).toEqual({ color: tokens.character.mic, pattern: "steady" });
    expect(ledSpecFor("error")).toEqual({ color: themes.sea.light.color.danger.fill, pattern: "error-blink" });
    expect(ledSpecFor("question")).toEqual({ color: tokens.character.body, pattern: "wave" });
  });

  it("validates accent color for hex format, contrast, and 30 deg distance from mic hue", () => {
    // Accepted: high-contrast green well away from mic orange.
    expect(resolveDeviceAccent("#22C55E")).toBe("#22c55e");

    // Rejected: reserved mic orange and hues within 30 deg of it.
    expect(resolveDeviceAccent(tokens.character.mic)).toBe(tokens.character.body);
    expect(resolveDeviceAccent("#ff7a00")).toBe(tokens.character.body);

    // Rejected: low contrast against dark screen background.
    expect(resolveDeviceAccent(themes.sea.dark.color.surface.app)).toBe(tokens.character.body);
    expect(resolveDeviceAccent("#1c222b")).toBe(tokens.character.body);

    // Rejected: non-hex or CSS injection strings.
    expect(resolveDeviceAccent("transparent")).toBe(tokens.character.body);
    expect(resolveDeviceAccent("red")).toBe(tokens.character.body);
    expect(resolveDeviceAccent("#fff")).toBe(tokens.character.body);
    expect(resolveDeviceAccent("url(https://example.com)")).toBe(tokens.character.body);

    // Enforced in both mountDeviceFace and setAccent, using backgroundColor.
    const host = document.createElement("div");
    const view = mountDeviceFace(host, { state: "working", accent: tokens.character.mic, reducedMotion: true });
    const dot = host.querySelector<HTMLSpanElement>(".nl-device-led")!;
    expect(host.querySelector<HTMLElement>(".nl-device-face")!.dataset.ledColor).toBe(tokens.character.body);
    expect(dot.style.backgroundColor).toBeTruthy();

    view.setAccent("#22c55e");
    expect(host.querySelector<HTMLElement>(".nl-device-face")!.dataset.ledColor).toBe("#22c55e");

    view.setAccent("transparent");
    expect(host.querySelector<HTMLElement>(".nl-device-face")!.dataset.ledColor).toBe(tokens.character.body);
    view.destroy();
  });

  it("draws state-specific SVG glyphs, 8-char pairing code, and audio-reactive mouth width", () => {
    const host = document.createElement("div");
    const view = mountDeviceFace(host, { surface: "screen", state: "idle", reducedMotion: true });

    const cases: Array<[DeviceState, string]> = [
      ["listening", "mic-ring"],
      ["thinking", "dots"],
      ["working", "dots"],
      ["speaking", "mouth-bar"],
      ["question", "question"],
      ["sleeping", "closed-eyes"],
      ["device", "closed-eyes"],
      ["offline", "offline"],
      ["pairing", "pairing-code"],
      ["error", "error-code"],
    ];

    for (const [state, glyph] of cases) {
      view.setState(state);
      expect(host.querySelector(`[data-glyph="${glyph}"]`)).not.toBeNull();
    }

    // Pairing shows the full 8-character code, updates via setPairingCode, and falls back on invalid codes.
    view.setState("pairing");
    expect(DEFAULT_PAIRING_CODE).toHaveLength(8);
    expect(host.querySelector('[data-glyph="pairing-code"]')?.textContent).toBe(DEFAULT_PAIRING_CODE);
    view.setPairingCode("M4N8Q2W6");
    expect(host.querySelector('[data-glyph="pairing-code"]')?.textContent).toBe("M4N8Q2W6");
    view.setPairingCode("X");
    expect(host.querySelector('[data-glyph="pairing-code"]')?.textContent).toBe(DEFAULT_PAIRING_CODE);
    view.setPairingCode("");
    expect(host.querySelector('[data-glyph="pairing-code"]')?.textContent).toBe(DEFAULT_PAIRING_CODE);

    // Speaking mouth bar grows with audioLevel.
    view.setState("speaking");
    view.setAudioLevel(0);
    const quietWidth = Number(host.querySelector('[data-glyph="mouth-bar"]')?.getAttribute("width"));
    view.setAudioLevel(1);
    const loudWidth = Number(host.querySelector('[data-glyph="mouth-bar"]')?.getAttribute("width"));
    expect(loudWidth).toBeGreaterThan(quietWidth);

    view.destroy();
  });

  it("renders expressions in working/listening/offline and gives pairing/error/sleeping precedence", () => {
    const host = document.createElement("div");
    const view = mountDeviceFace(host, { surface: "screen", state: "working", reducedMotion: true });

    const workingShapes = new Set<string>();
    for (const exp of EXPRESSIONS) {
      view.setExpression(exp);
      const eyes = host.querySelector(`[data-eyes="${exp}"]`);
      expect(eyes).not.toBeNull();
      workingShapes.add(eyes!.innerHTML);
    }
    expect(workingShapes.size).toBe(EXPRESSIONS.length);

    // Expressions also show in listening and offline.
    view.setState("listening");
    view.setExpression("happy");
    expect(host.querySelector('[data-eyes="happy"]')).not.toBeNull();
    expect(host.querySelector('[data-glyph="mic-ring"]')).not.toBeNull();

    view.setState("offline");
    expect(host.querySelector('[data-eyes="happy"]')).not.toBeNull();
    expect(host.querySelector('[data-glyph="offline"]')).not.toBeNull();

    // Pairing, error, and sleeping take precedence over expressions.
    for (const overrideState of ["pairing", "error", "sleeping"] as const) {
      view.setState(overrideState);
      expect(host.querySelector("[data-eyes]")).toBeNull();
    }

    view.destroy();
  });

  it("animates LED opacity over time for every animated pattern and keeps reduced-motion states distinct", () => {
    const animatedStates: DeviceState[] = ["idle", "working", "question", "offline", "pairing", "error"];
    for (const state of animatedStates) {
      const clock = new FakeClock();
      const host = document.createElement("div");
      const view = mountDeviceFace(host, { surface: "leds", state, timers: clock.timers });
      const seen = new Set<string>();
      for (let i = 0; i < 12; i++) {
        seen.add(host.querySelector<HTMLSpanElement>(".nl-device-led")!.style.opacity);
        clock.advance(100);
      }
      expect(seen.size).toBeGreaterThan(1);
      view.destroy();
    }

    // Reduced motion: every state has a distinct static visual signature across speaking audio levels too.
    for (const audio of [0, 0.146, 0.45, 0.61, 1]) {
      const signatures = new Set<string>();
      const distinctStates: DeviceState[] = ["idle", "listening", "working", "speaking", "question", "sleeping", "offline", "pairing", "error"];
      for (const state of distinctStates) {
        const spec = ledSpecFor(state);
        const vec = Array.from({ length: 8 }, (_, i) => sampleReducedLedBrightness(spec.pattern, audio, i, 8).toFixed(2)).join(",");
        signatures.add(`${spec.color}:${vec}`);
      }
      expect(signatures.size).toBe(distinctStates.length);
    }
  });

  it("plays gestures once on the small screen and treats them as a no-op on LEDs", () => {
    const clock = new FakeClock();
    const screenHost = document.createElement("div");
    const screenView = mountDeviceFace(screenHost, { surface: "screen", state: "working", timers: clock.timers });

    for (const gesture of GESTURES) {
      screenView.playGesture(gesture);
      expect(screenHost.querySelector(`[data-gesture="${gesture}"]`)).not.toBeNull();
      if (gesture === "wave") {
        expect(screenHost.querySelector('[data-glyph="gesture-wave"]')).not.toBeNull();
      }
      clock.advance(GESTURE_DURATION_MS);
      expect(screenHost.querySelector("[data-gesture]")).toBeNull();
    }
    screenView.destroy();

    // Reduced motion: playGesture is a no-op and schedules no timer.
    const reducedClock = new FakeClock();
    const reducedHost = document.createElement("div");
    const reducedView = mountDeviceFace(reducedHost, { surface: "screen", state: "working", reducedMotion: true, timers: reducedClock.timers });
    reducedView.playGesture("nod");
    expect(reducedClock.pendingCount).toBe(0);
    expect(reducedHost.querySelector("[data-gesture]")).toBeNull();
    reducedView.destroy();

    // LEDs: defined no-op, schedules no timer and does not alter LED brightness.
    const ledClock = new FakeClock();
    const ledHost = document.createElement("div");
    const ledView = mountDeviceFace(ledHost, { surface: "leds", state: "listening", timers: ledClock.timers });
    expect(ledClock.pendingCount).toBe(0);
    const before = ledHost.querySelector<HTMLSpanElement>(".nl-device-led")!.style.opacity;
    ledView.playGesture("wave");
    expect(ledClock.pendingCount).toBe(0);
    expect(ledHost.querySelector<HTMLSpanElement>(".nl-device-led")!.style.opacity).toBe(before);
    ledView.destroy();
  });

  it("provides localizable accessible names that include state and pairing/error codes", () => {
    const host = document.createElement("div");
    const view = mountDeviceFace(host, { locale: "zh-CN", state: "pairing", pairingCode: "A2B3C4D5", reducedMotion: true });
    const svg = host.querySelector("svg")!;
    const leds = host.querySelector(".nl-device-leds")!;
    expect(svg.getAttribute("aria-label")).toContain("配对中");
    expect(svg.getAttribute("aria-label")).toContain("A2B3C4D5");
    expect(leds.getAttribute("aria-label")).toContain("A2B3C4D5");

    view.setState("error");
    view.setErrorCode("E42");
    expect(svg.getAttribute("aria-label")).toContain("E42");
    view.destroy();

    const customHost = document.createElement("div");
    const customView = mountDeviceFace(customHost, {
      state: "working",
      reducedMotion: true,
      labels: {
        screen: ({ state }) => `custom-screen:${state}`,
        leds: ({ state }) => `custom-leds:${state}`,
      },
    });
    expect(customHost.querySelector("svg")!.getAttribute("aria-label")).toBe("custom-screen:working");
    expect(customHost.querySelector(".nl-device-leds")!.getAttribute("aria-label")).toBe("custom-leds:working");
    customView.destroy();
  });

  it("avoids idle timers for LED-only or static states and stops all timers on destroy()", () => {
    // LED-only in steady/off/audio schedules no timers at all (no blink, no tick).
    const ledClock = new FakeClock();
    const ledHost = document.createElement("div");
    const ledView = mountDeviceFace(ledHost, { surface: "leds", state: "listening", timers: ledClock.timers });
    expect(ledClock.pendingCount).toBe(0);
    ledView.setState("sleeping");
    expect(ledClock.pendingCount).toBe(0);
    ledView.setState("speaking");
    expect(ledClock.pendingCount).toBe(0);
    ledView.destroy();

    // Screen blink runs in idle, is not reset by redundant setState("idle"), and stops completely after destroy().
    const clock = new FakeClock();
    const host = document.createElement("div");
    const view = mountDeviceFace(host, {
      surface: "both",
      state: "idle",
      timers: clock.timers,
      random: () => 0,
    });
    expect(clock.pendingCount).toBe(2); // blink + LED tick
    clock.advance(1000);
    view.setState("idle");
    clock.advance(BLINK_MIN_MS - 1000);
    expect(host.querySelector('[data-glyph="blink"]')).not.toBeNull();
    clock.advance(BLINK_HOLD_MS);
    expect(host.querySelector('[data-glyph="blink"]')).toBeNull();

    view.destroy();
    expect(clock.pendingCount).toBe(0);
    expect(host.children.length).toBe(0);
    clock.advance(10_000);
    expect(clock.pendingCount).toBe(0);
  });

  it("parses ?mode=device URL parameters cleanly including absent audio and invalid values", () => {
    const empty = parseDeviceParams(new URLSearchParams("mode=device"));
    expect(empty.state).toBe("idle");
    expect(empty.surface).toBe("both");
    expect(empty.expression).toBeNull();
    expect(empty.audioLevel).toBeUndefined();
    expect(empty.reducedMotion).toBe(false);

    const invalid = parseDeviceParams(new URLSearchParams("mode=device&state=bogus&surface=invalid&expression=nope&audio=nan"), true);
    expect(invalid.state).toBe("idle");
    expect(invalid.surface).toBe("both");
    expect(invalid.expression).toBeNull();
    expect(invalid.audioLevel).toBeUndefined();
    expect(invalid.reducedMotion).toBe(true);

    const valid = parseDeviceParams(
      new URLSearchParams("mode=device&state=speaking&surface=screen&expression=happy&audio=0.8&code=K7M9P4R2&error=E09&accent=%2322c55e&locale=zh-CN"),
    );
    expect(valid).toMatchObject({
      state: "speaking",
      surface: "screen",
      expression: "happy",
      audioLevel: 0.8,
      pairingCode: "K7M9P4R2",
      errorCode: "E09",
      accent: "#22c55e",
      locale: "zh-CN",
    });

    // Sanity check pure sampler helper.
    expect(sampleLedBrightness("steady", 0)).toBe(1);
    expect(sampleLedBrightness("off", 0)).toBeLessThan(0.2);
  });
});
