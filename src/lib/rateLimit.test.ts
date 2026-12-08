import { describe, expect, it } from "vitest";
import { clientKey, createRateLimiter } from "./rateLimit";

describe("送信回数の制限（REQ-004）", () => {
  it("REQ-004 AC-7: 同じ接続元から1分間に3回までは送信でき、4回目は送信できない", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 3 });
    const t0 = Date.UTC(2026, 11, 10, 9, 0, 0);
    expect(limiter.tryConsume("203.0.113.1", t0)).toBe(true);
    expect(limiter.tryConsume("203.0.113.1", t0 + 1_000)).toBe(true);
    expect(limiter.tryConsume("203.0.113.1", t0 + 2_000)).toBe(true);
    expect(limiter.tryConsume("203.0.113.1", t0 + 3_000)).toBe(false);
  });

  it("REQ-004 AC-7: 別の接続元は別に数える", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 3 });
    const t0 = Date.UTC(2026, 11, 10, 9, 0, 0);
    for (let i = 0; i < 3; i++) limiter.tryConsume("203.0.113.1", t0 + i);
    expect(limiter.tryConsume("203.0.113.2", t0 + 10)).toBe(true);
  });

  it("REQ-004 AC-9: 最初の送信から1分たてば、また送信できる", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 3 });
    const t0 = Date.UTC(2026, 11, 10, 9, 0, 0);
    for (let i = 0; i < 3; i++) limiter.tryConsume("203.0.113.1", t0 + i * 1_000);
    expect(limiter.tryConsume("203.0.113.1", t0 + 59_999)).toBe(false);
    expect(limiter.tryConsume("203.0.113.1", t0 + 60_000)).toBe(true);
  });

  it("REQ-004 AC-8: 全体で1時間に20回までは送信でき、21回目は送信できない", () => {
    const limiter = createRateLimiter({ windowMs: 3_600_000, max: 20 });
    const t0 = Date.UTC(2026, 11, 10, 9, 0, 0);
    for (let i = 0; i < 20; i++) {
      expect(limiter.tryConsume("all", t0 + i * 60_000)).toBe(true);
    }
    expect(limiter.tryConsume("all", t0 + 20 * 60_000)).toBe(false);
  });

  it("REQ-004 AC-7: 接続元は X-Forwarded-For の末尾（利用者が先頭に書いた値では判定しない。ポート番号は除く）", () => {
    expect(clientKey(new Headers({ "x-forwarded-for": "198.51.100.7, 203.0.113.1:52311" }))).toBe("203.0.113.1");
    expect(clientKey(new Headers({ "x-forwarded-for": "203.0.113.1:52311" }))).toBe("203.0.113.1");
    expect(clientKey(new Headers({ "x-forwarded-for": "2001:db8::1" }))).toBe("2001:db8::1");
    expect(clientKey(new Headers())).toBe("unknown");
  });
});
