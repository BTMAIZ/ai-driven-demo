/**
 * 送信回数の制限（固定時間枠ではなく、直近の一定時間の回数で数える）。
 * メモリ上で数えるため、サーバーが1台で動く前提（App Service B1）。再起動で数え直しになる。
 */
export type RateLimitRule = {
  /** 数える時間の長さ（ミリ秒） */
  windowMs: number;
  /** その時間内に許す回数 */
  max: number;
};

export type RateLimiter = {
  /** 1回分を数える。許可されたら true（数える）、上限なら false（数えない） */
  tryConsume(key: string, now?: number): boolean;
};

export function createRateLimiter(rule: RateLimitRule): RateLimiter {
  const hits = new Map<string, number[]>();
  return {
    tryConsume(key, now = Date.now()) {
      const from = now - rule.windowMs;
      const recent = (hits.get(key) ?? []).filter((t) => t > from);
      if (recent.length >= rule.max) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.set(key, recent);
      // 古いキーを掃除して、メモリが増え続けないようにする
      if (hits.size > 10_000) {
        for (const [k, v] of hits) {
          if (v.every((t) => t <= from)) hits.delete(k);
        }
      }
      return true;
    },
  };
}

/**
 * リクエストの接続元。X-Forwarded-For の末尾（App Service のフロントエンドが追記した値）を使う。
 * 先頭は利用者が自由に書けるため使わない。ポート番号は除く。
 */
export function clientKey(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "";
  if (!forwarded) return "unknown";
  // IPv4 の「a.b.c.d:port」だけポートを外す（IPv6 はそのまま）
  const m = forwarded.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  return m ? m[1] : forwarded;
}
