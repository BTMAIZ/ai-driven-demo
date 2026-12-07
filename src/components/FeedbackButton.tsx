"use client";

import { useState } from "react";

export default function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, page: window.location.pathname }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setState("done");
      setMessage("");
    } catch {
      setState("error");
    }
  }

  function close() {
    setOpen(false);
    setState("idle");
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 rounded-full bg-neutral-900 px-5 py-3 text-sm font-medium text-white shadow-lg hover:bg-neutral-700 dark:bg-neutral-100 dark:text-neutral-900"
      >
        フィードバック
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="feedback-title"
          className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 p-4"
          onClick={close}
        >
          <form
            onSubmit={send}
            onClick={(e) => e.stopPropagation()}
            className="grid w-full max-w-md gap-3 rounded-lg bg-white p-5 dark:bg-neutral-900"
          >
            <h2 id="feedback-title" className="text-lg font-semibold">
              ご意見・不具合の報告
            </h2>
            {state === "done" ? (
              <p className="text-sm">送信しました。ありがとうございます。</p>
            ) : (
              <>
                <textarea
                  required
                  maxLength={2000}
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="例：予約ボタンを押すとエラーになります"
                  className="rounded border border-neutral-300 p-2 text-sm dark:border-neutral-700 dark:bg-neutral-950"
                />
                <p className="text-xs text-neutral-500">
                  個人情報やパスワードは書かないでください。
                </p>
                {state === "error" && (
                  <p className="text-sm text-red-600">送信に失敗しました。もう一度お試しください。</p>
                )}
              </>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={close} className="rounded px-3 py-1.5 text-sm">
                閉じる
              </button>
              {state !== "done" && (
                <button
                  type="submit"
                  disabled={state === "sending"}
                  className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                >
                  {state === "sending" ? "送信中…" : "送信"}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </>
  );
}
