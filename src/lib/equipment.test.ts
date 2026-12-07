import { describe, expect, it } from "vitest";
import { EQUIPMENT, categoryLabel, type CategoryId } from "./equipment";

describe("categoryLabel", () => {
  it("すべての備品でカテゴリ名を返す", () => {
    for (const item of EQUIPMENT) {
      expect(categoryLabel(item.category)).not.toBe("");
    }
  });
  it("display は「ディスプレイ」を返す", () => {
    expect(categoryLabel("display")).toBe("ディスプレイ");
  });
  it("未登録のカテゴリでは例外にならずIDを返す", () => {
    expect(categoryLabel("unknown" as CategoryId)).toBe("unknown");
  });
});
