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

describe("overlaps（REQ-002 / BR-002）", () => {
  it("REQ-002 AC-6: 期間の一部が重なれば重なりとみなす", () => {
    expect(overlaps({ startDate: "2026-12-01", endDate: "2026-12-05" }, { startDate: "2026-12-03", endDate: "2026-12-06" })).toBe(true);
  });
  it("REQ-002 AC-10: 期間が離れていれば重ならない", () => {
    expect(overlaps({ startDate: "2026-12-01", endDate: "2026-12-04" }, { startDate: "2026-12-05", endDate: "2026-12-06" })).toBe(false);
  });
});

describe("validateReservation（REQ-002）", () => {
  it("REQ-002 AC-1: 正しい入力は受け付ける", () => {
    expect(validateReservation(base, [])).toEqual({ ok: true });
  });
  it("REQ-002 AC-15: 存在しない備品はエラー", () => {
    expect(validateReservation({ ...base, equipmentId: "unknown" }, []).ok).toBe(false);
  });
  it("REQ-002 AC-11: 氏名が空白だけならエラー", () => {
    expect(validateReservation({ ...base, userName: "   " }, []).ok).toBe(false);
  });
  it("REQ-002 AC-5: 終了日が開始日より前ならエラー", () => {
    expect(validateReservation({ ...base, startDate: "2026-12-12", endDate: "2026-12-10" }, []).ok).toBe(false);
  });
  it("REQ-002 AC-14: 存在しない日付はエラー", () => {
    expect(validateReservation({ ...base, endDate: "2026-02-30" }, []).ok).toBe(false);
  });
  it("REQ-002 AC-6: 同じ備品で期間が重なる予約があればエラー", () => {
    expect(validateReservation(base, existing).ok).toBe(false);
  });
  it("REQ-002 AC-3: 別の備品なら期間が重なってもよい", () => {
    expect(validateReservation({ ...base, equipmentId: "projector-01" }, existing)).toEqual({ ok: true });
  });
});
