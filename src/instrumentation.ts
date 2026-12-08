import type { Instrumentation } from "next";

// サーバー起動時に1回だけ呼ばれる。Application Insights への送信を開始する
// （接続文字列は環境変数 APPLICATIONINSIGHTS_CONNECTION_STRING。未設定なら何もしない）
export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.APPLICATIONINSIGHTS_CONNECTION_STRING
  ) {
    await import("./instrumentation.node");
  }
}

// サーバー側で発生した例外を Application Insights の「例外」に記録する
export const onRequestError: Instrumentation.onRequestError = async (
  err,
  request,
  context,
) => {
  if (
    process.env.NEXT_RUNTIME !== "nodejs" ||
    !process.env.APPLICATIONINSIGHTS_CONNECTION_STRING
  ) {
    return;
  }
  const { recordRequestError } = await import("./instrumentation.node");
  recordRequestError(err, request.path, context.routePath);
};
