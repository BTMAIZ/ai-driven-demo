"use client";

import { useCallback, useEffect, useState } from "react";
import type { Equipment } from "@/lib/equipment";
import type { Reservation } from "@/lib/reservations";

type Notice = { kind: "success" | "error"; text: string } | null;

function today(): string {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export default function ReservationBoard({ equipment }: { equipment: Equipment[] }) {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [selectedId, setSelectedId] = useState<string>(equipment[0]?.id ?? "");
  const [userName, setUserName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/reservations", { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { reservations: Reservation[] };
      setReservations(data.reservations);
    }
  }, []);

  useEffect(() => {
    // 日付の初期値はブラウザの現在日で決める（サーバーでの事前描画時には決めない）
    /* eslint-disable react-hooks/set-state-in-effect */
    setStartDate((v) => v || today());
    setEndDate((v) => v || today());
    /* eslint-enable react-hooks/set-state-in-effect */
    void load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ equipmentId: selectedId, userName, startDate, endDate }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setNotice({ kind: "success", text: data.message ?? "予約しました" });
        await load();
      } else if (res.status >= 500) {
        setNotice({ kind: "error", text: "システムエラーが発生しました。管理者に連絡してください。" });
      } else {
        setNotice({ kind: "error", text: data.error ?? "予約できませんでした" });
      }
    } catch {
      setNotice({ kind: "error", text: "システムエラーが発生しました。管理者に連絡してください。" });
    } finally {
      setSubmitting(false);
    }
  }

  async function cancel(id: string) {
    await fetch(`/api/reservations?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await load();
  }

  const nameOf = (id: string) => equipment.find((e) => e.id === id)?.name ?? id;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <section>
        <h2 className="mb-3 text-lg font-semibold">備品一覧</h2>
        <ul className="grid gap-3 sm:grid-cols-2">
          {equipment.map((item) => {
            const active = item.id === selectedId;
            const booked = reservations.filter((r) => r.equipmentId === item.id).length;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full rounded-lg border p-4 text-left transition ${
                    active
                      ? "border-blue-600 bg-blue-50 dark:bg-blue-950"
                      : "border-neutral-300 hover:border-neutral-500 dark:border-neutral-700"
                  }`}
                >
                  <div className="font-medium">{item.name}</div>
                  <div className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                    {item.description}
                  </div>
                  <div className="mt-2 text-xs text-neutral-500">予約 {booked} 件</div>
                </button>
              </li>
            );
          })}
        </ul>

        <h2 className="mb-3 mt-8 text-lg font-semibold">予約状況</h2>
        {reservations.length === 0 ? (
          <p className="text-sm text-neutral-500">まだ予約はありません。</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-300 text-left dark:border-neutral-700">
                <th className="py-2">備品</th>
                <th>期間</th>
                <th>予約者</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {reservations.map((r) => (
                <tr key={r.id} className="border-b border-neutral-200 dark:border-neutral-800">
                  <td className="py-2">{nameOf(r.equipmentId)}</td>
                  <td>
                    {r.startDate} 〜 {r.endDate}
                  </td>
                  <td>{r.userName}</td>
                  <td className="text-right">
                    <button
                      type="button"
                      onClick={() => cancel(r.id)}
                      className="text-xs text-red-600 hover:underline"
                    >
                      取消
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">予約する</h2>
        <form
          onSubmit={submit}
          className="grid gap-4 rounded-lg border border-neutral-300 p-4 dark:border-neutral-700"
        >
          <div>
            <div className="text-sm text-neutral-500">選択中の備品</div>
            <div className="font-medium">{nameOf(selectedId)}</div>
          </div>
          <label className="grid gap-1 text-sm">
            氏名
            <input
              required
              maxLength={50}
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              className="rounded border border-neutral-300 px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-900"
              placeholder="山田 太郎"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-sm">
              開始日
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="rounded border border-neutral-300 px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-900"
              />
            </label>
            <label className="grid gap-1 text-sm">
              終了日
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="rounded border border-neutral-300 px-2 py-1.5 dark:border-neutral-700 dark:bg-neutral-900"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={submitting || !selectedId}
            className="rounded bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? "送信中…" : "予約する"}
          </button>
          {notice && (
            <p
              role="status"
              className={`rounded px-3 py-2 text-sm ${
                notice.kind === "success"
                  ? "bg-green-50 text-green-800 dark:bg-green-950 dark:text-green-200"
                  : "bg-red-50 text-red-800 dark:bg-red-950 dark:text-red-200"
              }`}
            >
              {notice.text}
            </p>
          )}
        </form>
      </section>
    </div>
  );
}
