import { describe, expect, it } from "vitest";

import { sparklinePath } from "@modules/catalog/domain/sparkline";

describe("sparklinePath", () => {
  it("draws nothing when there is no line to draw", () => {
    expect(sparklinePath([], 100, 20)).toBeNull();
    expect(sparklinePath([42], 100, 20)).toBeNull();
  });

  it("puts the lowest price on the floor and the highest on the ceiling", () => {
    // SVG's y grows downward, so the high price is the one at y=0.
    expect(sparklinePath([1, 2], 100, 20)).toBe("M0,20 L100,0");
  });

  it("spreads the points evenly across the width", () => {
    expect(sparklinePath([1, 2, 3], 100, 20)).toBe("M0,20 L50,10 L100,0");
  });

  it("centres a flat series instead of dividing by zero", () => {
    expect(sparklinePath([5, 5, 5], 100, 20)).toBe("M0,10 L50,10 L100,10");
  });

  it("scales a real-shaped series into the box", () => {
    const path = sparklinePath([10, 30, 20], 60, 30);

    expect(path).toBe("M0,30 L30,0 L60,15");
  });

  it("thins a week of hourly prices, keeping both ends", () => {
    const week = Array.from({ length: 168 }, (_, hour) => hour);
    const path = sparklinePath(week, 120, 32) ?? "";

    expect(path.split(" ").length).toBeLessThanOrEqual(32);
    expect(path.startsWith("M0,32 ")).toBe(true);
    expect(path.endsWith(" L120,0")).toBe(true);
  });

  it("keeps a one-hour spike wherever it falls", () => {
    for (let hour = 0; hour < 168; hour++) {
      const week = Array.from({ length: 168 }, (_, at) =>
        at === hour ? 9 : 1,
      );
      const x = Number(((hour * 120) / 167).toFixed(1));

      expect(sparklinePath(week, 120, 32)).toContain(`${x},0`);
    }
  });
});
