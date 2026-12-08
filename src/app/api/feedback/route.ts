import { clientKey, createRateLimiter, type RateLimiter } from "@/lib/rateLimit";

const MAX_LENGTH = 2000;

// 送信回数の制限（REQ-004）。メモリ上で数える（サーバー1台の前提）
const g = globalThis as unknown as {
  __feedbackLimiters?: { perClient: RateLimiter; global: RateLimiter };
};
const limiters = (g.__feedbackLimiters ??= {
  perClient: createRateLimiter({ windowMs: 60_000, max: 3 }),
  global: createRateLimiter({ windowMs: 3_600_000, max: 20 }),
});

/**
 * 画面の「フィードバック」から呼ばれる（REQ-004）。
 * 送信先の設定があれば、Azure Functions（azure/alert-relay の feedbackRelay）に送り、GitHub の issue になる（WF1-2）。
 *   FEEDBACK_RELAY_URL : 送信先の URL（App Service のアプリ設定で管理）
 *   FEEDBACK_RELAY_KEY : 送信先の関数キー（App Service のアプリ設定で管理。コードに書かない）
 * 設定がなければ、サーバーのログに記録するだけ。
 */
export async function POST(request: Request) {
  let body: { message?: unknown; page?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "リクエストの形式が正しくありません" }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (message.length === 0 || message.length > MAX_LENGTH) {
    return Response.json(
      { error: `フィードバックは1〜${MAX_LENGTH}文字で入力してください` },
      { status: 400 },
    );
  }
  const page = typeof body.page === "string" ? body.page.slice(0, 200) : "";

  // 接続元ごとの回数 → 全体の回数の順に確認する
  if (!limiters.perClient.tryConsume(clientKey(request.headers)) || !limiters.global.tryConsume("all")) {
    return Response.json(
      { error: "送信が多すぎます。しばらくしてからもう一度お試しください" },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  const url = process.env.FEEDBACK_RELAY_URL;
  const key = process.env.FEEDBACK_RELAY_KEY;
  if (!url || !key) {
    console.info("[feedback] 送信先が未設定のため、ログ出力のみ行いました", { page, length: message.length });
    return Response.json({ status: "accepted", forwarded: false }, { status: 202 });
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-functions-key": key },
      body: JSON.stringify({ message, page, submittedAt: new Date().toISOString() }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    console.error("[feedback] 送信先に接続できませんでした", err instanceof Error ? err.name : String(err));
    return Response.json({ error: "送信に失敗しました。時間をおいて再度お試しください" }, { status: 502 });
  }
  if (!res.ok) {
    console.error("[feedback] 送信に失敗しました", res.status);
    return Response.json({ error: "送信に失敗しました。時間をおいて再度お試しください" }, { status: 502 });
  }
  return Response.json({ status: "accepted", forwarded: true }, { status: 202 });
}
