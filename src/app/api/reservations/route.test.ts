import { beforeEach, describe, expect, it, vi } from "vitest";

function post(body: unknown) {
  return new Request("http://localhost/api/reservations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function loadRoute() {
  // 予約データをテストごとに作り直す
  delete (globalThis as { __reservations?: unknown }).__reservations;
  vi.resetModules();
  return import("./route");
}

const period = { startDate: "2026-12-10", endDate: "2026-12-11" };

describe("POST /api/reservations（REQ-002）", () => {
  beforeEach(() => {
    delete (globalThis as { __reservations?: unknown }).__reservations;
  });

  it("REQ-002 AC-2: モバイルモニターの予約が HTTP 201 になり、メッセージにカテゴリ名が入る", async () => {
    const { POST } = await loadRoute();
    const res = await POST(post({ equipmentId: "monitor-01", userName: "山田 太郎", ...period }));
    expect(res.status).toBe(201);
    expect((await res.json()).message).toBe("モバイルモニター（ディスプレイ）を予約しました");
  });

  it("REQ-002 AC-1: ノートPCの予約が「ノートPC（14インチ）（PC）を予約しました」", async () => {
    const { POST } = await loadRoute();
    const res = await POST(post({ equipmentId: "laptop-01", userName: "山田 太郎", ...period }));
    expect(res.status).toBe(201);
    expect((await res.json()).message).toBe("ノートPC（14インチ）（PC）を予約しました");
  });
});
