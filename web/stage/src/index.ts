/**
 * Public API of the stage renderer, which draws avatar packs (the format of
 * skills/nl-avatar/references/format.md) for the desktop app's windows and,
 * through a webview, for the mobile app: the light rendition (images), the
 * Live2D rendition (with a Live2D runtime loaded at run time), the code
 * rendition (a page of the pack's own, run sandboxed), and the simulated
 * device face (`?mode=device` in the standalone page) for small screens and
 * LEDs.
 */

export type { AvatarView, Expression, Gesture, Pointer, State, Timers } from "./avatar";
export { CODE_READY_MS, mountCode, type CodeOptions } from "./code";
export {
  BLINK_HOLD_MS,
  BLINK_MAX_MS,
  BLINK_MIN_MS,
  DEFAULT_PAIRING_CODE,
  DEVICE_COLORS,
  DEVICE_STATES,
  GESTURE_DURATION_MS,
  MIN_ACCENT_CONTRAST,
  MIN_MIC_HUE_DISTANCE,
  isAnimatedLedPattern,
  ledSpecFor,
  mountDeviceFace,
  resolveDeviceAccent,
  sampleLedBrightness,
  sampleReducedLedBrightness,
  type DeviceFaceLabelContext,
  type DeviceFaceLabels,
  type DeviceFaceOptions,
  type DeviceFaceView,
  type DeviceLocale,
  type DeviceState,
  type DeviceSurface,
  type LedPattern,
  type LedSpec,
} from "./device";
export { IMAGE_ONCE_MS, mountLight, placeFrame, type LightOptions } from "./light";
export { fitProjection, gestureOffsets, mountLive2D, type Live2DOptions } from "./live2d";
