// Azure Monitor のアラート（共通アラートスキーマ）を受け取り、
// GitHub の repository_dispatch（event_type: azure-alert）として送る（WF1-1a が issue にする）。
import { app } from "@azure/functions";
import { dispatch } from "../lib/github.js";

const PORTAL_ALERTS_URL =
  "https://portal.azure.com/#view/Microsoft_Azure_Monitoring_Alerts/AlertsManagement.ReactView";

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
    try {
      await dispatch("azure-alert", payload);
      context.log(`dispatched: ${payload.alert_rule} ${payload.fired_at}`);
      return { status: 202, body: "dispatched" };
    } catch (err) {
      context.error(`dispatch failed: ${err instanceof Error ? err.message : String(err)}`);
      return { status: 502, body: "dispatch failed" };
    }
  },
});
