// @vitest-environment jsdom
import { EXPRESSIONS } from "@nl/avatar-skill/format";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BLINK_HOLD_MS,
  BLINK_MIN_MS,
  DEVICE_COLORS,
  DEVICE_STATES,
  ledSpecFor,
  mountDeviceFace,
  sampleLedBrightness,
} from "./device";

let container: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.append(container);
});

afterEach(() => {
  container.remove();
  vi.useRealTimers();
});

describe("ledSpecFor and sampleLedBrightness", () => {
  it("maps every device state to the color and rhythm in UI design section 9", () => {
    const accent = "#22a06b";
    expect(ledSpecFor("idle", accent)).toEqual({ color: accent, pattern: "breathe" });
    expect(ledSpecFor("listening", accent)).toEqual({ color: DEVICE_COLORS.mic, pattern: "steady" });
    expect(ledSpecFor("thinking", accent)).toEqual({ color: accent, pattern: "pulse" });
    expect(ledSpecFor("working", accent)).toEqual({ color: accent, pattern: "pulse" });
    expect(ledSpecFor("speaking", accent)).toEqual({ color: accent, pattern: "audio" });
    expect(ledSpecFor("approval", accent)).toEqual({ color: accent, pattern: "double-blink" });
    expect(ledSpecFor("question", accent)).toEqual({ color: accent, pattern: "wave" });
    expect(ledSpecFor("sleeping", accent)).toEqual({ color: accent, pattern: "off" });
    expect(ledSpecFor("device", accent)).toEqual({ color: accent, pattern: "off" });
    expect(ledSpecFor("offline", accent)).toEqual({ color: accent, pattern: "slow-blink" });
    expect(ledSpecFor("pairing", accent)).toEqual({ color: accent, pattern: "fast-blink" });
    expect(ledSpecFor("error", accent)).toEqual({ color: DEVICE_COLORS.error, pattern: "error-blink" });
  });

  it("produces expected LED brightness curves for audio, double-blink, and wave", () => {
    expect(sampleLedBrightness("steady", 0)).toBe(1);
    expect(sampleLedBrightness("off", 500)).toBeLessThan(0.1);
    expect(sampleLedBrightness("audio", 0, 1)).toBeCloseTo(1, 5);
    expect(sampleLedBrightness("audio", 0, 0)).toBeLessThan(0.25);
    expect(sampleLedBrightness("double-blink", 50)).toBe(1);
    expect(sampleLedBrightness("double-blink", 240)).toBeLessThan(0.2);
    expect(sampleLedBrightness("double-blink", 380)).toBe(1);
    expect(sampleLedBrightness("wave", 0, 0, 0, 8)).not.toBe(sampleLedBrightness("wave", 0, 0, 4, 8));
  });
});

describe("mountDeviceFace", () => {
  it("renders every device state on both small screen and LEDs", () => {
    const view = mountDeviceFace(container, { reducedMotion: true });
    const root = container.querySelector<HTMLElement>(".nl-device-face")!;
    for (const st of DEVICE_STATES) {
      view.setState(st);
      expect(root.dataset.state).toBe(st);
      expect(root.querySelector(".nl-device-screen svg")).not.toBeNull();
      expect(root.querySelectorAll(".nl-device-led").length).toBe(8);
    }
    view.destroy();
  });

  it("shows distinct state glyphs for listening, working, approval, question, offline, pairing, and error", () => {
    const view = mountDeviceFace(container, { reducedMotion: true, pairingCode: "731-204", errorCode: "E42" });
    const glyph = (name: string) => container.querySelector(`[data-glyph="${name}"]`);

    view.setState("listening");
    expect(glyph("mic-ring")?.getAttribute("stroke")).toBe(DEVICE_COLORS.mic);

    view.setState("working");
    expect(glyph("dots")).not.toBeNull();

    view.setState("approval");
    expect(glyph("exclamation")).not.toBeNull();

    view.setState("question");
    expect(glyph("question")?.textContent).toBe("?");

    view.setState("offline");
    expect(glyph("offline")).not.toBeNull();

    view.setState("pairing");
    expect(glyph("pairing-code")?.textContent).toBe("731-204");
    view.setPairingCode("999-111");
    expect(glyph("pairing-code")?.textContent).toBe("999-111");

    view.setState("error");
    expect(glyph("error-eyes")).not.toBeNull();
    expect(glyph("error-code")?.textContent).toBe("E42");
    view.setErrorCode("E99");
    expect(glyph("error-code")?.textContent).toBe("E99");

    view.destroy();
  });

  it("scales the speaking mouth bar and LED brightness with audioLevel", () => {
    const view = mountDeviceFace(container, { state: "speaking", audioLevel: 0, reducedMotion: true });
    const mouthWidth = () => Number(container.querySelector('[data-glyph="mouth-bar"]')?.getAttribute("width"));
    const ledBrightness = () => Number(container.querySelector<HTMLElement>(".nl-device-led")?.dataset.brightness);

    const quietW = mouthWidth();
    const quietB = ledBrightness();
    view.setAudioLevel(1);
    expect(mouthWidth()).toBeGreaterThan(quietW);
    expect(ledBrightness()).toBeGreaterThan(quietB);
    view.destroy();
  });

  it("changes eye shapes for every expression without changing LED state", () => {
    const view = mountDeviceFace(container, { state: "idle", reducedMotion: true });
    const root = container.querySelector<HTMLElement>(".nl-device-face")!;
    const beforePattern = root.dataset.ledPattern;
    const beforeColor = root.dataset.ledColor;

    const snapshots = new Set<string>();
    for (const exp of EXPRESSIONS) {
      view.setExpression(exp);
      expect(root.dataset.expression).toBe(exp);
      expect(root.dataset.ledPattern).toBe(beforePattern);
      expect(root.dataset.ledColor).toBe(beforeColor);
      snapshots.add(container.querySelector(".nl-device-face-layer")!.innerHTML);
    }
    expect(snapshots.size).toBe(EXPRESSIONS.length);
    view.destroy();
  });

  it("blinks at random intervals while idle and cleans up on destroy", () => {
    const view = mountDeviceFace(container, { state: "idle", random: () => 0 });
    const root = container.querySelector<HTMLElement>(".nl-device-face")!;
    expect(root.dataset.blink).toBe("false");

    vi.advanceTimersByTime(BLINK_MIN_MS);
    expect(root.dataset.blink).toBe("true");

    vi.advanceTimersByTime(BLINK_HOLD_MS);
    expect(root.dataset.blink).toBe("false");

    view.destroy();
    expect(container.querySelector(".nl-device-face")).toBeNull();
    vi.advanceTimersByTime(10000);
  });

  it("supports screen-only and leds-only surfaces", () => {
    const sView = mountDeviceFace(container, { surface: "screen", reducedMotion: true });
    expect(container.querySelector(".nl-device-screen")).not.toBeNull();
    expect(container.querySelector(".nl-device-leds")).toBeNull();
    sView.destroy();

    const lView = mountDeviceFace(container, { surface: "leds", reducedMotion: true });
    expect(container.querySelector(".nl-device-screen")).toBeNull();
    expect(container.querySelector(".nl-device-leds")).not.toBeNull();
    lView.destroy();
  });
});
