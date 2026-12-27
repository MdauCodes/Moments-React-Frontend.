import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../styles.css", import.meta.url), "utf8").replace(/\s+/g, " ");

// A staff list is a table on wide screens and cards on phones. .admin-card-list sets display, so a
// plain display: none lost to it and every payment and order was listed twice on wide screens.
test("the phone cards of a staff list stay hidden on wide screens", () => {
  assert.match(css, /\.admin-show-mobile \{ display: none !important; \}/);
});

test("on phones the cards show, as a spaced list, and the table does not", () => {
  const phone = css.slice(css.indexOf(".admin-show-mobile { display: none !important; }"));
  assert.match(phone, /@media \(max-width: 640px\) \{[^@]*\.admin-show-mobile\.admin-card-list \{ display: grid !important; \}/);
  assert.match(phone, /\.admin-hide-on-mobile-table \{ display: none !important; \}/);
});
