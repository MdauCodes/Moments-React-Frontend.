// Runs before every vitest file: each test starts with empty browser storage (combo edits kept on the device must not
// leak from one test into the next).
import { afterEach } from "vitest";

afterEach(() => {
  try { window.localStorage.clear(); window.sessionStorage.clear(); } catch { /* no storage in this environment */ }
});
