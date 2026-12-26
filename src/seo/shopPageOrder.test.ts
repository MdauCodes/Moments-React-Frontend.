import { test } from "node:test";
import assert from "node:assert/strict";
import { compareShopPageProducts } from "./landingPages.js";

const p = (name: string, stockStatus?: string | null) => ({ name, stockStatus });
const order = (list: ReturnType<typeof p>[]) =>
  [...list].sort(compareShopPageProducts).map((x) => x.name);

test("sold out products go last, whatever their name", () => {
  assert.deepEqual(
    order([p("Alpha", "OUT_OF_STOCK"), p("Charlie", "IN_STOCK"), p("Bravo", "OUT_OF_STOCK")]),
    ["Charlie", "Alpha", "Bravo"],
  );
});

test("low stock, made to order and unknown stock count as buyable, in name order", () => {
  assert.deepEqual(
    order([
      p("Delta", "IN_STOCK"),
      p("Charlie"),
      p("Bravo", "MADE_TO_ORDER"),
      p("Alpha", "LOW_STOCK"),
    ]),
    ["Alpha", "Bravo", "Charlie", "Delta"],
  );
});
