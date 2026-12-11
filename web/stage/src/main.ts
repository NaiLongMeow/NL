/**
 * Standalone stage page, for the mobile app's webview later and for trying
 * a pack or device face in a browser now.
 *
 * Pack mode shows the pack whose folder URL is in `pack`, in the `mode` asked
 * for (`light`, the default, or `live2d`, which also needs `runtime`, the URL
 * of a Live2D runtime folder), in the `state` given (`idle` by default).
 *
 * Device mode (`?mode=device`) renders the simulated small screen and LEDs
 * without a pack, accepting `surface` (`screen` | `leds` | `both`), `state`,
 * `expression`, `audio` (0..1), `code`, `error`, `accent` (hex), and `locale`
 * (`en` | `zh-CN`). For example, with `pnpm dev`:
 *
 *   /?pack=/@fs/C:/packs/mochi/&mode=light&state=working
 *   /?mode=device&surface=both&state=working&expression=happy
 */

import { checkManifest, EXPRESSIONS, STATES, type Expression, type State } from "@nl/avatar-skill/format";
import {
  DEVICE_STATES,
  mountDeviceFace,
  mountLight,
  mountLive2D,
  type DeviceFaceOptions,
  type DeviceLocale,
  type DeviceState,
  type DeviceSurface,
} from "./index";

/** Parses `?mode=device` query parameters into options for `mountDeviceFace`. */
export function parseDeviceParams(
  params: URLSearchParams,
  reducedMotion = false,
): DeviceFaceOptions {
  const rawState = params.get("state") ?? "idle";
  const state = (DEVICE_STATES as readonly string[]).includes(rawState) ? (rawState as DeviceState) : "idle";
  const rawExp = params.get("expression");
  const expression = rawExp && (EXPRESSIONS as readonly string[]).includes(rawExp) ? (rawExp as Expression) : null;
  const rawSurface = params.get("surface");
  const surface: DeviceSurface =
    rawSurface === "screen" || rawSurface === "leds" || rawSurface === "both" ? rawSurface : "both";
  const rawAudio = params.get("audio");
  const parsedAudio = rawAudio !== null && rawAudio.trim() !== "" ? Number(rawAudio) : Number.NaN;
  const rawLocale = params.get("locale");
  const locale: DeviceLocale | undefined = rawLocale === "zh-CN" || rawLocale === "en" ? rawLocale : undefined;
  return {
    surface,
    state,
    expression,
    accent: params.get("accent") ?? undefined,
    audioLevel: Number.isFinite(parsedAudio) ? parsedAudio : undefined,
    pairingCode: params.get("code") ?? undefined,
    errorCode: params.get("error") ?? undefined,
    locale,
    reducedMotion,
  };
}

async function show(container: HTMLElement, params: URLSearchParams) {
  if (params.get("mode") === "device") {
    const media = typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    const view = mountDeviceFace(container, parseDeviceParams(params, media?.matches ?? false));
    if (media && typeof media.addEventListener === "function") {
      media.addEventListener("change", (event) => view.setReducedMotion(event.matches));
    }
    return;
  }
  const pack = params.get("pack");
  if (!pack) return;
  const base = pack.endsWith("/") ? pack : `${pack}/`;
  const url = (path: string) => base + path.split("/").map(encodeURIComponent).join("/");
  const manifest = await (await fetch(url("avatar.json"))).json();
  // The page has no file list, so file references are not checked here; the rest is.
  const { issues } = checkManifest(manifest, { has: () => true } as unknown as ReadonlySet<string>);
  for (const issue of issues) console.warn(`${issue.at}: ${issue.message}`);
  const state = (STATES as readonly string[]).includes(params.get("state") ?? "") ? (params.get("state") as State) : "idle";
  if (params.get("mode") === "live2d" && manifest.live2d) {
    const runtime = params.get("runtime") ?? "";
    const runtimeBase = runtime.endsWith("/") ? runtime : `${runtime}/`;
    const view = await mountLive2D(container, { rendition: manifest.live2d, url, runtimeUrl: (path) => runtimeBase + path });
    view.setState(state);
  } else if (manifest.light) {
    mountLight(container, { rendition: manifest.light, url }).setState(state);
  }
}

const stage = document.querySelector<HTMLElement>("#stage");
if (stage) void show(stage, new URLSearchParams(location.search)).catch((error) => console.error(error));
