import { describe, expect, it, vi } from "vitest";

const fetchMock = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock("@/config/api", () => ({ apiFetch: (...a: unknown[]) => fetchMock.fn(...a) }));

import { comboApi } from "@/services/comboApi";

const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body }) as unknown as Response;

describe("combo api errors for customers", () => {
  it("never shows a status number for a 500, even with no body", async () => {
    fetchMock.fn.mockResolvedValue(reply(500, null));
    await expect(comboApi.list()).rejects.toMatchObject({ message: "Something went wrong on our side. Please try again.", status: 500 });
  });
  it("hides the store's own words on a 5xx", async () => {
    fetchMock.fn.mockResolvedValue(reply(503, { message: "NullPointerException at x" }));
    await expect(comboApi.list()).rejects.toMatchObject({ message: "Something went wrong on our side. Please try again.", status: 503 });
  });
  it("keeps the store's message for a 4xx", async () => {
    fetchMock.fn.mockResolvedValue(reply(409, { message: "Someone changed this combo.", code: "X" }));
    await expect(comboApi.list()).rejects.toMatchObject({ message: "Someone changed this combo.", status: 409, code: "X" });
  });
  it("says the same when there is no answer at all", async () => {
    fetchMock.fn.mockRejectedValue(new Error("network"));
    await expect(comboApi.list()).rejects.toMatchObject({ message: "We could not reach the store. Check your connection and try again.", status: 0 });
  });
});
