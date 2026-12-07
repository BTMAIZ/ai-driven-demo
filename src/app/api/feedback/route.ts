const MAX_LENGTH = 2000;

/**
 * 画面の「フィードバック」から呼ばれる。
 * GitHub への連携（repository_dispatch → WF1-2）は、サーバーの環境変数が設定されているときだけ行う。
 *   FEEDBACK_GITHUB_TOKEN : repository_dispatch を送れるトークン（Secrets/アプリ設定で管理。コードに書かない）
 *   FEEDBACK_GITHUB_REPO  : 例 BTMAIZ/ai-driven-demo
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

  const token = process.env.FEEDBACK_GITHUB_TOKEN;
  const repo = process.env.FEEDBACK_GITHUB_REPO;
  if (!token || !repo) {
    console.info("[feedback] GitHub連携が未設定のため、ログ出力のみ行いました", { page, length: message.length });
    return Response.json({ status: "accepted", forwarded: false }, { status: 202 });
  }

  const res = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({
      event_type: "user-feedback",
      client_payload: { message, page, submittedAt: new Date().toISOString() },
    }),
  });
  if (!res.ok) {
    console.error("[feedback] GitHubへの送信に失敗しました", res.status);
    return Response.json({ error: "送信に失敗しました。時間をおいて再度お試しください" }, { status: 502 });
  }
  return Response.json({ status: "accepted", forwarded: true }, { status: 202 });
}
