import { describe, expect, it } from "vitest";
import { COMBO_STEPS, PICTURE_MAX_BYTES, furthestStep, pictureFileProblem, stepLabelMode, stepProblems, type StepInput } from "@/lib/combos";

const ok: StepInput = {
  name: "Cafe starter", headline: "", tagline: "", badgeText: "", itemCount: 2,
  percentOff: 10, largestPercent: 20, startsAt: "", endsAt: "",
};

describe("combo steps", () => {
  it("has the five steps in order", () => {
    expect(COMBO_STEPS.map((s) => s.id)).toEqual(["basics", "products", "offer", "look", "check"]);
  });

  it("basics needs a name and keeps banner words within their limits", () => {
    expect(stepProblems("basics", ok)).toEqual([]);
    expect(stepProblems("basics", { ...ok, name: "  " })).toHaveLength(1);
    expect(stepProblems("basics", { ...ok, headline: "x".repeat(60) })).toEqual([]);
    expect(stepProblems("basics", { ...ok, headline: "x".repeat(61) })).toHaveLength(1);
    expect(stepProblems("basics", { ...ok, tagline: "x".repeat(141) })).toHaveLength(1);
    expect(stepProblems("basics", { ...ok, badgeText: "x".repeat(25) })).toHaveLength(1);
  });

  it("products needs at least two", () => {
    expect(stepProblems("products", { ...ok, itemCount: 1 })).toHaveLength(1);
    expect(stepProblems("products", ok)).toEqual([]);
  });

  it("offer needs a percent above 0, within the limit, and an end after the start", () => {
    expect(stepProblems("offer", { ...ok, percentOff: "" })).toHaveLength(1);
    expect(stepProblems("offer", { ...ok, percentOff: 0 })).toHaveLength(1);
    expect(stepProblems("offer", { ...ok, percentOff: 25 })[0]).toContain("20%");
    expect(stepProblems("offer", { ...ok, percentOff: 25, largestPercent: null })).toEqual([]);
    expect(stepProblems("offer", { ...ok, startsAt: "2026-12-10T10:00", endsAt: "2026-12-09T10:00" })).toHaveLength(1);
    expect(stepProblems("offer", { ...ok, startsAt: "2026-12-10T10:00", endsAt: "2026-12-11T10:00" })).toEqual([]);
  });

  it("look and check have no required fields", () => {
    expect(stepProblems("look", { ...ok, name: "" })).toEqual([]);
    expect(stepProblems("check", { ...ok, name: "" })).toEqual([]);
  });

  it("a new combo cannot move past the first step with something missing", () => {
    expect(furthestStep({ ...ok, name: "" })).toBe(0);
    expect(furthestStep({ ...ok, itemCount: 0 })).toBe(1);
    expect(furthestStep({ ...ok, percentOff: "" })).toBe(2);
    expect(furthestStep(ok)).toBe(COMBO_STEPS.length - 1);
  });
});

describe("picture upload checks", () => {
  it("takes png, jpeg and webp up to 8 MB", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp"]) expect(pictureFileProblem({ type, size: 1000 })).toBeNull();
    expect(pictureFileProblem({ type: "image/png", size: PICTURE_MAX_BYTES })).toBeNull();
  });
  it("refuses other types, too large and empty files", () => {
    expect(pictureFileProblem({ type: "image/gif", size: 1000 })).toMatch(/PNG/);
    expect(pictureFileProblem({ type: "application/pdf", size: 1000 })).not.toBeNull();
    expect(pictureFileProblem({ type: "image/png", size: PICTURE_MAX_BYTES + 1 })).toMatch(/8 MB/);
    expect(pictureFileProblem({ type: "image/jpeg", size: 0 })).toMatch(/empty/);
  });
});

describe("step bar fits its width", () => {
  it("whole names when wide, short names in the middle, numbers when narrow", () => {
    expect(stepLabelMode(1200, 5)).toBe("full");
    expect(stepLabelMode(700, 5)).toBe("short");
    expect(stepLabelMode(380, 5)).toBe("numbers");
  });
  it("not measured yet: whole names", () => {
    expect(stepLabelMode(0, 5)).toBe("full");
  });
  it("every step has a short name no longer than its whole name", () => {
    for (const s of COMBO_STEPS) expect(s.short.length).toBeLessThanOrEqual(s.label.length);
  });
  it("button words longer than 24 stop the first step", () => {
    expect(stepProblems("basics", { ...ok, buttonText: "x".repeat(24) })).toEqual([]);
    expect(stepProblems("basics", { ...ok, buttonText: "x".repeat(25) })).toHaveLength(1);
  });
});
