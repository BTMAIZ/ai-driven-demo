// GitHub の repository_dispatch を送る共通処理。
//
// GitHub への認証は専用 GitHub App。秘密鍵は Key Vault に置き、アプリ設定の Key Vault 参照で受け取る。
// 発行するトークンは、対象リポジトリだけ・contents: write だけ（repository_dispatch に必要な権限）・1時間で失効。
//
// アプリ設定：
//   GITHUB_APP_CLIENT_ID    専用 GitHub App の Client ID
//   GITHUB_APP_PRIVATE_KEY  @Microsoft.KeyVault(...) で Key Vault の秘密鍵を参照
//   GITHUB_REPOSITORY       owner/repo
import { createSign } from "node:crypto";

const GITHUB_API = "https://api.github.com";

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
    // ステータスだけを返す（本文は記録しない）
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

/** repository_dispatch を送る。失敗したら例外 */
export async function dispatch(eventType, clientPayload) {
  const repository = process.env.GITHUB_REPOSITORY;
  if (!repository) {
    throw new Error("GITHUB_REPOSITORY が設定されていません");
  }
  const token = await createInstallationToken(repository);
  await github(`/repos/${repository}/dispatches`, token, {
    method: "POST",
    body: JSON.stringify({ event_type: eventType, client_payload: clientPayload }),
  });
}
