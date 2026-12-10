import { findEquipment } from "./equipment";

export type Reservation = {
  id: string;
  equipmentId: string;
  userName: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD（この日まで利用）
  createdAt: string;
};

export type ReservationInput = {
  equipmentId: string;
  userName: string;
  startDate: string;
  endDate: string;
};

export type ValidationResult =
  | { ok: true }
  | { ok: false; error: string };

/** 予約期間の上限（日数）。開始日・終了日を含めて数える（BR-008） */
export const MAX_RESERVATION_DAYS = 7;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** 開始日・終了日を含む日数（BR-001）。両方とも有効な日付であること */
export function countDays(startDate: string, endDate: string): number {
  const toUtc = (v: string) => {
    const [y, m, d] = v.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return (toUtc(endDate) - toUtc(startDate)) / 86400000 + 1;
}

/** 期間が1日でも重なっていれば true（終了日を含む） */
export function overlaps(
  a: { startDate: string; endDate: string },
  b: { startDate: string; endDate: string },
): boolean {
  return a.startDate < b.endDate && b.startDate < a.endDate;
}

export function validateReservation(
  input: ReservationInput,
  existing: Reservation[],
): ValidationResult {
  if (!findEquipment(input.equipmentId)) {
    return { ok: false, error: "指定された備品が見つかりません" };
  }
  const userName = input.userName.trim();
  if (userName.length === 0 || userName.length > 50) {
    return { ok: false, error: "氏名は1〜50文字で入力してください" };
  }
  if (!isValidDate(input.startDate) || !isValidDate(input.endDate)) {
    return { ok: false, error: "日付の形式が正しくありません" };
  }
  if (input.startDate > input.endDate) {
    return { ok: false, error: "終了日は開始日以降にしてください" };
  }
  // 上限は新しい登録だけに適用する。既存の予約の日数は見ない（AC-20）
  // ［未決：Q-006］複数の誤りがあるときの確認の順番は未決。この位置は仮置き
  if (countDays(input.startDate, input.endDate) > MAX_RESERVATION_DAYS) {
    return { ok: false, error: "予約期間は7日以内にしてください" };
  }
  const conflict = existing.find(
    (r) => r.equipmentId === input.equipmentId && overlaps(r, input),
  );
  if (conflict) {
    return {
      ok: false,
      error: `この期間はすでに予約があります（${conflict.startDate}〜${conflict.endDate}）`,
    };
  }
  return { ok: true };
}

// インメモリ保存（サーバー再起動で消える）
const globalStore = globalThis as unknown as { __reservations?: Reservation[] };

function store(): Reservation[] {
  if (!globalStore.__reservations) globalStore.__reservations = [];
  return globalStore.__reservations;
}

export function listReservations(): Reservation[] {
  return [...store()].sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function createReservation(
  input: ReservationInput,
): { ok: true; reservation: Reservation } | { ok: false; error: string } {
  const result = validateReservation(input, store());
  if (!result.ok) return result;

  const reservation: Reservation = {
    id: crypto.randomUUID(),
    equipmentId: input.equipmentId,
    userName: input.userName.trim(),
    startDate: input.startDate,
    endDate: input.endDate,
    createdAt: new Date().toISOString(),
  };
  store().push(reservation);
  return { ok: true, reservation };
}

export function cancelReservation(id: string): boolean {
  const list = store();
  const index = list.findIndex((r) => r.id === id);
  if (index === -1) return false;
  list.splice(index, 1);
  return true;
}
