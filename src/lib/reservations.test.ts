import { describe, expect, it } from "vitest";
import { overlaps, validateReservation, type Reservation } from "./reservations";

const base = {
  equipmentId: "laptop-01",
  userName: "山田 太郎",
  startDate: "2026-12-10",
  endDate: "2026-12-12",
};

const existing: Reservation[] = [
  {
    id: "r1",
    equipmentId: "laptop-01",
    userName: "佐藤 花子",
    startDate: "2026-12-11",
    endDate: "2026-12-14",
    createdAt: "2026-12-01T00:00:00.000Z",
  },
];

describe("overlaps", () => {
  it("期間の一部が重なれば重なりとみなす", () => {
    expect(overlaps({ startDate: "2026-12-01", endDate: "2026-12-05" }, { startDate: "2026-12-03", endDate: "2026-12-06" })).toBe(true);
  });
  it("期間が離れていれば重ならない", () => {
    expect(overlaps({ startDate: "2026-12-01", endDate: "2026-12-04" }, { startDate: "2026-12-05", endDate: "2026-12-06" })).toBe(false);
  });
});

describe("overlaps（境界日）", () => {
  it("一方の終了日と他方の開始日が同じ日なら重なる", () => {
    expect(overlaps({ startDate: "2026-12-10", endDate: "2026-12-12" }, { startDate: "2026-12-12", endDate: "2026-12-14" })).toBe(true);
  });
  it("翌日から始まるなら重ならない", () => {
    expect(overlaps({ startDate: "2026-12-10", endDate: "2026-12-12" }, { startDate: "2026-12-13", endDate: "2026-12-14" })).toBe(false);
  });
});

describe("validateReservation", () => {
  it("正しい入力は受け付ける", () => {
    expect(validateReservation(base, [])).toEqual({ ok: true });
  });
  it("存在しない備品はエラー", () => {
    expect(validateReservation({ ...base, equipmentId: "unknown" }, []).ok).toBe(false);
  });
  it("氏名が空ならエラー", () => {
    expect(validateReservation({ ...base, userName: "   " }, []).ok).toBe(false);
  });
  it("終了日が開始日より前ならエラー", () => {
    expect(validateReservation({ ...base, startDate: "2026-12-12", endDate: "2026-12-10" }, []).ok).toBe(false);
  });
  it("存在しない日付はエラー", () => {
    expect(validateReservation({ ...base, endDate: "2026-02-30" }, []).ok).toBe(false);
  });
  it("同じ備品で期間が重なる予約があればエラー", () => {
    expect(validateReservation(base, existing).ok).toBe(false);
  });
  const issue17: Reservation[] = [
    { id: "r2", equipmentId: "laptop-01", userName: "佐藤 花子", startDate: "2026-12-10", endDate: "2026-12-12", createdAt: "2026-12-01T00:00:00.000Z" },
  ];
  it("前の人の返却日と同じ日から始まる予約はエラー", () => {
    expect(validateReservation({ ...base, startDate: "2026-12-12", endDate: "2026-12-14" }, issue17).ok).toBe(false);
  });
  it("重なりのエラーに既存予約の期間（開始日〜終了日）が含まれる", () => {
    const result = validateReservation({ ...base, startDate: "2026-12-12", endDate: "2026-12-14" }, issue17);
    expect(result).toEqual({
      ok: false,
      error: "この期間はすでに予約があります（2026-12-10〜2026-12-12）",
    });
  });
  it("返却日の翌日から始まる予約は受け付ける", () => {
    expect(validateReservation({ ...base, startDate: "2026-12-13", endDate: "2026-12-14" }, issue17)).toEqual({ ok: true });
  });
  it("既存期間内の同日のみの予約はエラー", () => {
    expect(validateReservation({ ...base, startDate: "2026-12-11", endDate: "2026-12-11" }, issue17).ok).toBe(false);
  });
  it("別の備品なら期間が重なってもよい", () => {
    expect(validateReservation({ ...base, equipmentId: "projector-01" }, existing)).toEqual({ ok: true });
  });
});
