import assert from "node:assert/strict";
import { test } from "node:test";
import {
  bucketLabel, changeVsPrevious, costDraftBody, costDraftProblem, customPeriod, defaultBucket, filterStock,
  formatKesWhole, leftText, monthLabel, periodFor, periodTooLong, revenueCsv, revenueRows, revenueChartData,
  toCsv, trendCsv, saveFailureText, isLowOnStock, isOutOfStock, valuePerOrderText, weeksLeftText, missingCostSentence, type RevenueMonth, type StockItem,
} from "./salesAnalytics.ts";

const rm = (month: string, over: Partial<RevenueMonth> = {}): RevenueMonth => ({
  month, revenue: 1000, orders: 3, costOfGoods: 400, costOfGoodsComplete: true, missingCostProducts: [],
  costs: 100, costsEntered: true, left: 500, ...over,
});

test("period presets work from the Nairobi day, not UTC", () => {
  // 21:30 UTC on 30 Nov is 00:30 on 1 Dec in Nairobi.
  const now = Date.parse("2026-11-30T21:30:00Z");
  assert.deepEqual(periodFor("last30", now), { preset: "last30", from: "2026-11-02", to: "2026-12-01" });
  assert.equal(periodFor("last3m", now).from, "2026-10-01");
  assert.equal(periodFor("last12m", now).from, "2026-01-01");
  assert.deepEqual(periodFor("thisYear", now), { preset: "thisYear", from: "2026-01-01", to: "2026-12-01" });
});

test("custom dates are checked and put the right way round", () => {
  assert.deepEqual(customPeriod("2026-05-10", "2026-05-01"), { preset: "custom", from: "2026-05-01", to: "2026-05-10" });
  assert.equal(customPeriod("2026-02-30", "2026-03-01"), null);
  assert.equal(customPeriod("", "2026-03-01"), null);
  assert.equal(periodTooLong({ from: "2023-01-01", to: "2026-12-01" }), true);
  assert.equal(periodTooLong({ from: "2026-01-01", to: "2026-12-01" }), false);
});

test("default bucket grows with the period", () => {
  assert.equal(defaultBucket({ from: "2026-11-02", to: "2026-12-01" }), "day");
  assert.equal(defaultBucket({ from: "2026-10-20", to: "2026-12-01" }), "day");
  assert.equal(defaultBucket({ from: "2026-07-01", to: "2026-12-01" }), "week");
  assert.equal(defaultBucket({ from: "2026-01-01", to: "2026-12-01" }), "month");
});

test("labels for days, weeks and months", () => {
  assert.equal(bucketLabel("2026-12-05", "day"), "5 Dec");
  assert.equal(bucketLabel("2026-11-30", "week"), "Week of 30 Nov");
  assert.equal(bucketLabel("2026-12-01", "month"), "Dec 2026");
  assert.equal(monthLabel("2026-01"), "Jan 2026");
});

test("shillings are whole; value per order only with orders", () => {
  assert.equal(formatKesWhole(12345.6), "KES 12,346");
  assert.equal(formatKesWhole(0), "KES 0");
  assert.equal(valuePerOrderText(500, 2), "KES 500");
  assert.equal(valuePerOrderText(null, 0), "No orders yet");
  assert.equal(valuePerOrderText(0, 0), "No orders yet");
});

test("change against the period before", () => {
  assert.deepEqual(changeVsPrevious(150, 100), { direction: "up", percent: 50, text: "50% up on the period before" });
  assert.equal(changeVsPrevious(75, 100).text, "25% down on the period before");
  assert.equal(changeVsPrevious(100, 100).direction, "same");
  assert.equal(changeVsPrevious(100, 0).direction, "none");
  assert.equal(changeVsPrevious(null, 10).direction, "none");
});

test("csv quotes commas, quotes and line breaks", () => {
  assert.equal(toCsv(["a", "b"], [["x,y", 'say "hi"'], [1, null]]), 'a,b\r\n"x,y","say ""hi"""\r\n1,\r\n');
  const csv = trendCsv([{ start: "2026-12-01", value: 100, orders: 0, valuePerOrder: null }], "day");
  assert.equal(csv.split("\r\n")[1], "1 Dec,2026-12-01,100,0,");
});

test("a month with no costs entered says so and never shows zero or a left figure", () => {
  const m = rm("2026-12", { costsEntered: false, costs: 0, left: 600 });
  assert.equal(leftText(m), "No costs entered yet");
  const [row] = revenueRows([m]);
  assert.equal(row.costs, "No costs entered yet");
  assert.equal(row.left, "No costs entered yet");
  const [pt] = revenueChartData([m]);
  assert.equal(pt.costs, null);
  assert.equal(pt.left, null);
});

test("unknown cost of goods is not known, not zero", () => {
  const m = rm("2026-12", { costOfGoodsComplete: false, costOfGoods: 0, missingCostProducts: [{ productId: "p1", name: "Box", units: 4 }] });
  const [row] = revenueRows([m]);
  assert.equal(row.costOfGoods, "Not known");
  assert.equal(row.left, "Not known");
  assert.equal(revenueChartData([m])[0].costOfGoods, null);
  assert.equal(missingCostSentence(m, "2026-12"), "Cost price missing for 1 product sold this month");
  assert.equal(missingCostSentence({ ...m, month: "2026-10" }, "2026-12"), "Cost price missing for 1 product sold in Oct 2026");
  assert.equal(missingCostSentence(rm("2026-12"), "2026-12"), null);
});

test("running total restarts each year and turns unknown once a month is unknown", () => {
  const rows = revenueRows([
    rm("2026-02", { left: 100 }),
    rm("2026-01", { left: 50 }),
    rm("2026-03", { costsEntered: false }),
    rm("2026-04", { left: 10 }),
    rm("2027-01", { left: 7 }),
  ]);
  assert.deepEqual(rows.map((r) => r.month), ["2026-01", "2026-02", "2026-03", "2026-04", "2027-01"]);
  assert.deepEqual(rows.map((r) => r.runningLeft), ["KES 50", "KES 150", "Not known", "Not known", "KES 7"]);
});

test("revenue csv keeps the words, not zeros", () => {
  const csv = revenueCsv([rm("2026-12", { costsEntered: false })]);
  const line = csv.split("\r\n")[1];
  assert.equal(line, "2026-12,1000,400,No costs entered yet,No costs entered yet,Not known");
});

const stock = (name: string, stockCount: number, low: number | null, perWeek: number, weeksLeft: number | null): StockItem => ({
  productId: name, name, stockCount, lowStockThreshold: low, unitsSold30d: perWeek * 30 / 7, perWeek, weeksLeft,
});

test("stock filters and order: shortest time left first, not selling last", () => {
  const items = [
    stock("Idle", 50, 5, 0, null),
    stock("Plenty", 100, 5, 10, 10),
    stock("Gone", 0, 5, 4, 0),
    stock("Short", 4, 5, 8, 0.5),
  ];
  assert.deepEqual(filterStock(items, "all").map((i) => i.name), ["Gone", "Short", "Plenty", "Idle"]);
  assert.deepEqual(filterStock(items, "low").map((i) => i.name), ["Short"]);
  assert.deepEqual(filterStock(items, "out").map((i) => i.name), ["Gone"]);
  assert.equal(weeksLeftText(items[0]), "Not selling");
  assert.equal(weeksLeftText(items[1]), "10");
  assert.equal(weeksLeftText(items[3]), "0.5");
});

test("cost form checks", () => {
  const ok = { month: "2026-12", categoryId: "c1", amount: "1,500", note: " rent " };
  assert.equal(costDraftProblem(ok), null);
  assert.deepEqual(costDraftBody(ok), { month: "2026-12", categoryId: "c1", amount: 1500, note: "rent" });
  assert.match(costDraftProblem({ ...ok, amount: "0" })!, /above zero/);
  assert.match(costDraftProblem({ ...ok, amount: "" })!, /amount/);
  assert.match(costDraftProblem({ ...ok, categoryId: "" })!, /category/);
  assert.match(costDraftProblem({ ...ok, month: "" })!, /month/);
  assert.match(costDraftProblem({ ...ok, amount: "100000001" })!, /too large/);
  assert.match(costDraftProblem({ ...ok, note: "x".repeat(501) })!, /too long/);
});

test("csv cells that look like formulas are made plain text, numbers are left alone", () => {
  const csv = toCsv(["a"], [["=SUM(A1)"], ["+1"], ["-2"], ["@x"], [-5], ["ok"]]);
  assert.deepEqual(csv.split("\r\n").slice(1, 7), ["'=SUM(A1)", "'+1", "'-2", "'@x", "-5", "ok"]);
});

test("made to order products are neither low nor out, and the filters follow stockStatus", () => {
  const mto = { ...stock("Custom", 0, 5, 0, null), stockStatus: "MADE_TO_ORDER" };
  assert.equal(weeksLeftText(mto), "Made to order");
  assert.equal(isOutOfStock(mto), false);
  assert.equal(isLowOnStock(mto), false);
  assert.equal(isOutOfStock({ ...stock("A", 3, 5, 1, 3), stockStatus: "OUT_OF_STOCK" }), true);
  assert.equal(isLowOnStock({ ...stock("B", 30, 5, 1, 30), stockStatus: "LOW_STOCK" }), true);
  assert.equal(isLowOnStock({ ...stock("C", 3, 5, 1, 3), stockStatus: "IN_STOCK" }), false);
});

test("a refused save shows the store words, a network failure shows the connection words", () => {
  assert.match(saveFailureText(400, "Amount has too many decimals"), /too many decimals/);
  assert.match(saveFailureText(undefined, undefined), /connection/);
  assert.match(saveFailureText(500, "boom"), /connection/);
});
