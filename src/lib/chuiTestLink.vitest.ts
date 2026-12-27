import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

const testPage = vi.hoisted(() => vi.fn());
vi.mock("@/services/chuiApi", () => ({ chuiApi: { testPage } }));

import { useChuiTestAvailable } from "@/lib/useChuiTestAvailable";

describe("locker test link", () => {
  it("stays hidden on an error and where the page is not available", async () => {
    testPage.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce({ available: false });
    for (const calls of [1, 2]) {
      const { result, unmount } = renderHook(() => useChuiTestAvailable(true));
      await waitFor(() => expect(testPage).toHaveBeenCalledTimes(calls));
      await Promise.resolve();
      expect(result.current).toBe(false);
      unmount();
    }
  });
});
