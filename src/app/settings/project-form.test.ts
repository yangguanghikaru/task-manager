import { describe, expect, it } from "vitest";
import { buildProjectPayload } from "./project-form";

describe("buildProjectPayload", () => {
  it("F1: 業務で PL 名あり", () => {
    expect(
      buildProjectPayload({
        name: "サンプル案件B",
        category: "WORK",
        phase: "MAINTENANCE",
        plName: "サンプル2",
      }),
    ).toEqual({
      name: "サンプル案件B",
      category: "WORK",
      phase: "MAINTENANCE",
      plName: "サンプル2",
    });
  });

  it("F2: 業務で PL 名が空", () => {
    expect(
      buildProjectPayload({
        name: "サンプル案件B",
        category: "WORK",
        phase: "INITIAL_BUILD",
        plName: "",
      }),
    ).toEqual({
      name: "サンプル案件B",
      category: "WORK",
      phase: "INITIAL_BUILD",
    });
  });

  it("F3: 個人はフェーズと PL 名を送らない", () => {
    expect(
      buildProjectPayload({
        name: "大学",
        category: "PERSONAL",
        phase: "MAINTENANCE",
        plName: "サンプル2",
      }),
    ).toEqual({ name: "大学", category: "PERSONAL" });
  });
});
