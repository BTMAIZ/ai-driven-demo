// Azure Monitor のアラート（共通アラートスキーマ）を受け取り、
// GitHub の repository_dispatch（event_type: azure-alert）として送る。
//
// GitHub への認証は専用 GitHub App。秘密鍵は Key Vault に置き、アプリ設定の Key Vault 参照で受け取る。
// 発行するトークンは、対象リポジトリだけ・contents: write だけ（repository_dispatch に必要な権限）・1時間で失効。
//
// アプリ設定：
//   GITHUB_APP_CLIENT_ID    専用 GitHub App の Client ID
//   GITHUB_APP_PRIVATE_KEY  @Microsoft.KeyVault(...) で Key Vault の秘密鍵を参照
//   GITHUB_REPOSITORY       owner/repo
import { app } from "@azure/functions";
import { createSign } from "node:crypto";

const GITHUB_API = "https://api.github.com";
const PORTAL_ALERTS_URL =
  "https://portal.azure.com/#view/Microsoft_Azure_Monitoring_Alerts/AlertsManagement.ReactView";

function base64url(input) {
  return Buffer.from(input).toString("base64url");
}

function createAppJwt(clientId, privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({ iat: now - 60, exp: now + 9 * 60, iss: clientId }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  return `${header}.${payload}.${signer.sign(privateKey).toString("base64url")}`;
}

async function github(path, token, init = {}) {
  const res = await fetch(`${GITHUB_API}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "alert-relay",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  if (!res.ok) {
    // レスポンス本文にトークンは含まれないが、念のためステータスだけを返す
    throw new Error(`GitHub API ${init.method ?? "GET"} ${path} -> ${res.status}`);
  }
  return res.status === 204 ? null : res.json();
}

async function createInstallationToken(repository) {
  const clientId = process.env.GITHUB_APP_CLIENT_ID;
  const privateKey = process.env.GITHUB_APP_PRIVATE_KEY;
  if (!clientId || !privateKey) {
    throw new Error("GITHUB_APP_CLIENT_ID / GITHUB_APP_PRIVATE_KEY が設定されていません");
  }
  const jwt = createAppJwt(clientId, privateKey);
  const installation = await github(`/repos/${repository}/installation`, jwt);
  const repoName = repository.split("/")[1];
  const result = await github(`/app/installations/${installation.id}/access_tokens`, jwt, {
    method: "POST",
    body: JSON.stringify({
      repositories: [repoName],
      permissions: { contents: "write" },
    }),
  });
  return result.token;
}

// GitHub に送る内容。公開リポジトリの issue になるため、ID や個人情報は含めない
export function toDispatchPayload(alert) {
  const e = alert?.data?.essentials;
  if (!e) return null;
  const target = (e.alertTargetIDs ?? [])[0] ?? "";
  const parts = target.split("/");
  return {
    alert_rule: String(e.alertRule ?? ""),
    description: String(e.description ?? ""),
    severity: String(e.severity ?? ""),
    monitor_condition: String(e.monitorCondition ?? ""),
    fired_at: String(e.firedDateTime ?? ""),
    target_resource: parts.length ? parts[parts.length - 1] : "",
    target_resource_type: parts.length >= 3 ? `${parts[parts.length - 3]}/${parts[parts.length - 2]}` : "",
    signal_type: String(e.signalType ?? ""),
    portal_url: PORTAL_ALERTS_URL,
  };
}

app.http("alertRelay", {
  methods: ["POST"],
  authLevel: "function",
  handler: async (request, context) => {
    let alert;
    try {
      alert = await request.json();
    } catch {
      return { status: 400, body: "invalid json" };
    }
    if (alert?.schemaId !== "azureMonitorCommonAlertSchema") {
      return { status: 400, body: "common alert schema only" };
    }
    const payload = toDispatchPayload(alert);
    if (!payload) {
      return { status: 400, body: "no essentials" };
    }
    // 解決（Resolved）の通知は送らない
    if (payload.monitor_condition !== "Fired") {
      context.log(`skip: ${payload.alert_rule} ${payload.monitor_condition}`);
      return { status: 200, body: "skipped" };
    }
    const repository = process.env.GITHUB_REPOSITORY;
    if (!repository) {
      return { status: 500, body: "GITHUB_REPOSITORY が設定されていません" };
    }
    try {
      const token = await createInstallationToken(repository);
      await github(`/repos/${repository}/dispatches`, token, {
        method: "POST",
        body: JSON.stringify({ event_type: "azure-alert", client_payload: payload }),
      });
      context.log(`dispatched: ${payload.alert_rule} ${payload.fired_at}`);
      return { status: 202, body: "dispatched" };
    } catch (err) {
      context.error(`dispatch failed: ${err instanceof Error ? err.message : String(err)}`);
      return { status: 502, body: "dispatch failed" };
    }
  },
});
