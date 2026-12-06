/**
 * Test setup for the desktop windows' components (vite.config.ts,
 * test.setupFiles).
 */

import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Testing Library unmounts after each test only when the test runner has
// global hooks; Vitest's are imported, so register the cleanup here.
afterEach(cleanup);

// A test may set process.env.TZ to see what a user in another time zone
// would; Node then moves dates and Intl to that zone. Each test starts in
// the zone the run began in, which is set back rather than unset: taking TZ
// out of the environment leaves Node in the zone it was last given.
const startZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
afterEach(() => {
  process.env.TZ = startZone;
});

// jsdom has no ResizeObserver, which Radix uses to measure triggers and
// switches. Nothing in these tests depends on sizes, so a stub will do.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
