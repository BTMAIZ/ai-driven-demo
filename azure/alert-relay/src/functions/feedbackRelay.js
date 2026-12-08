// アプリのフィードバック（/api/feedback から転送）を受け取り、
// GitHub の repository_dispatch（event_type: feedback）として送る（WF1-2 が issue にする）。
//
// - 呼べるのは関数キーを持つ呼び出し元（App Service のアプリ設定にだけ置く）
// - 本文は前後の空白を除いて1〜2000文字、送信元画面は200文字まで
// - 全体の送信回数を制限する（1時間に30回まで。インスタンスごとのメモリで数えるため目安）
import { app } from "@azure/functions";
import { dispatch } from "../lib/github.js";

const MAX_MESSAGE = 2000;
const MAX_PAGE = 200;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_PER_WINDOW = 30;
const hits = [];

function allow(now = Date.now()) {
  while (hits.length && hits[0] <= now - WINDOW_MS) hits.shift();
  if (hits.length >= MAX_PER_WINDOW) return false;
  hits.push(now);
  return true;
}

// 制御文字（改行・タブ以外）を除く
function clean(text) {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

app.http("feedbackRelay", {
  methods: ["POST"],
  authLevel: "function",
  handler: async (request, context) => {
    let body;
    try {
      body = await request.json();
    } catch {
      return { status: 400, body: "invalid json" };
    }
    const message = typeof body?.message === "string" ? clean(body.message).trim() : "";
    if (message.length === 0 || message.length > MAX_MESSAGE) {
      return { status: 400, body: "invalid message" };
    }
    const page = typeof body?.page === "string" ? clean(body.page).slice(0, MAX_PAGE) : "";
    if (!allow()) {
      context.warn("feedback rate limited");
      return { status: 429, body: "too many requests" };
    }
    try {
      await dispatch("feedback", {
        message,
        page,
        submitted_at: new Date().toISOString(),
      });
      context.log(`dispatched feedback: length=${message.length} page=${page}`);
      return { status: 202, body: "dispatched" };
    } catch (err) {
      context.error(`dispatch failed: ${err instanceof Error ? err.message : String(err)}`);
      return { status: 502, body: "dispatch failed" };
    }
  },
});
