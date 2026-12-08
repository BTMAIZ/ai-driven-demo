import { useAzureMonitor as startAzureMonitor } from "@azure/monitor-opentelemetry";
import { SpanStatusCode, trace } from "@opentelemetry/api";

startAzureMonitor({
  azureMonitorExporterOptions: {
    connectionString: process.env.APPLICATIONINSIGHTS_CONNECTION_STRING,
  },
});

const tracer = trace.getTracer("equipment-reservation");

export function recordRequestError(
  err: unknown,
  path: string,
  routePath: string,
) {
  const error = err instanceof Error ? err : new Error(String(err));
  const span = trace.getActiveSpan();
  if (span) {
    // リクエストのスパンには Next.js が例外を記録済み。重複して記録しないよう、状態だけ設定する
    span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
    return;
  }
  // リクエストのスパンが取れないときは、例外用のスパンを作って記録する
  tracer.startActiveSpan("request error", (s) => {
    s.setAttribute("url.path", path);
    s.setAttribute("next.route", routePath);
    s.recordException(error);
    s.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
    s.end();
  });
}
