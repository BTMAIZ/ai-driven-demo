import { describe, expect, it } from "vitest";
import { CATEGORY_LABELS, EQUIPMENT, categoryLabel } from "./equipment";

describe("categoryLabel（REQ-002 / BR-004）", () => {
  it("REQ-002 AC-2: 全カテゴリにカテゴリ名があり、display は「ディスプレイ」", () => {
    expect(Object.keys(CATEGORY_LABELS).sort()).toEqual(["accessory", "av", "display", "pc"]);
    expect(categoryLabel("pc")).toBe("PC");
    expect(categoryLabel("av")).toBe("映像・音響");
    expect(categoryLabel("accessory")).toBe("周辺機器");
    expect(categoryLabel("display")).toBe("ディスプレイ");
  });
  it("REQ-002 AC-2: EQUIPMENT の6品目すべてで categoryLabel が空でない文字列を返す", () => {
    expect(EQUIPMENT).toHaveLength(6);
    for (const item of EQUIPMENT) {
      expect(categoryLabel(item.category).length).toBeGreaterThan(0);
    }
  });
});
