// Runs before every vitest file: each test starts with empty browser storage (combo edits kept on the device must not
// leak from one test into the next).
import { afterEach } from "vitest";
import { configure } from "@testing-library/react";
import { comboListFlight } from "./lib/comboListMemory";

// Full runs load the machine (jsdom + many files in parallel): the 1s default made findBy* time out on slow first renders.
configure({ asyncUtilTimeout: 6000 });

afterEach(() => {
  comboListFlight.current = null;
  try { window.localStorage.clear(); window.sessionStorage.clear(); } catch { /* no storage in this environment */ }
});
