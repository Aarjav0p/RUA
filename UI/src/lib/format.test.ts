import { describe, expect, it } from "vitest";

import { formatDelta, formatMetricValue } from "./format";

describe("formatMetricValue", () => {
  it("formats compact thousands", () => {
    expect(formatMetricValue(12400)).toBe("12.4k");
  });

  it("keeps small integers exact", () => {
    expect(formatMetricValue(3)).toBe("3");
  });

  it("keeps decimal values exact", () => {
    expect(formatMetricValue(0.82)).toBe("0.82");
  });
});

describe("formatDelta", () => {
  it("adds a positive sign", () => {
    expect(formatDelta(12.5)).toBe("+12.5%");
  });

  it("retains a negative sign", () => {
    expect(formatDelta(-4.2)).toBe("-4.2%");
  });
});
