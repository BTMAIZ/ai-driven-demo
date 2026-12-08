import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function post(body: unknown, ip = "203.0.113.1") {
  return new Request("http://localhost/api/feedback", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

async function loadRoute() {
  // 回数の数え直しのため、モジュールと数え方の状態を毎回作り直す
  delete (globalThis as { __feedbackLimiters?: unknown }).__feedbackLimiters;
  vi.resetModules();
  return import("./route");
}

describe("POST /api/feedback（REQ-004）", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubEnv("FEEDBACK_RELAY_URL", "https://relay.example.test/api/feedbackRelay");
    vi.stubEnv("FEEDBACK_RELAY_KEY", "test-key");
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("REQ-004 AC-1: 送信先の設定があれば送信先に送り、HTTP 202", async () => {
    const { POST } = await loadRoute();
    const res = await POST(post({ message: "予約ボタンを押すとエラーになります", page: "/" }));
    expect(res.status).toBe(202);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    expect((init as RequestInit).headers).toMatchObject({ "x-functions-key": "test-key" });
  });

  it("REQ-004 AC-2: 送信先の設定がなければ送らずに HTTP 202", async () => {
    vi.stubEnv("FEEDBACK_RELAY_URL", "");
    const { POST } = await loadRoute();
    const res = await POST(post({ message: "テスト" }));
    expect(res.status).toBe(202);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("REQ-004 AC-6: 送信先への送信に失敗したら HTTP 502", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 500 }));
    const { POST } = await loadRoute();
    const res = await POST(post({ message: "テスト" }));
    expect(res.status).toBe(502);
  });

  it("REQ-004 AC-7: 同じ接続元の4回目は HTTP 429 で、送信先には送らない。別の接続元は送信できる", async () => {
    const { POST } = await loadRoute();
    for (let i = 0; i < 3; i++) {
      expect((await POST(post({ message: `テスト${i}` }))).status).toBe(202);
    }
    const res = await POST(post({ message: "テスト4" }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: "送信が多すぎます。しばらくしてからもう一度お試しください" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect((await POST(post({ message: "別の人" }, "203.0.113.2"))).status).toBe(202);
  });

  it("REQ-004 AC-8: 全体で1時間に20回を超えたら HTTP 429", async () => {
    const { POST } = await loadRoute();
    for (let i = 0; i < 20; i++) {
      expect((await POST(post({ message: "テスト" }, `198.51.100.${i}`))).status).toBe(202);
    }
    expect((await POST(post({ message: "テスト" }, "198.51.100.200"))).status).toBe(429);
  });
});
