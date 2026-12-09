#!/usr/bin/env node
// 要件とテストの対応表を出す
//
// 使い方: node scripts/req-trace.mjs [--missing]
//   --missing  テストのない受け入れ条件だけを出す
//
// - 要件書（docs/requirements/REQ-xxx_*.md、REQ-000 は除く）の受け入れ条件（| AC-n | … | 種別 |）を読み、
//   テスト（src/**/*.test.ts(x)）の名前に書かれた「REQ-xxx AC-n」と突き合わせて、Markdown の表にして標準出力に出す
// - 1つのテスト名に複数の AC を書いてもよい（例：REQ-002 AC-3・AC-4: …）
// - 手元で確かめるためのもの。結果は issue・PR・Actions のサマリーなど公開される場所に貼らない
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const onlyMissing = process.argv.includes("--missing");

// ---------- 要件書の受け入れ条件 ----------
const reqDir = join(root, "docs", "requirements");
const requirements = [];
for (const file of readdirSync(reqDir).sort()) {
  const m = file.match(/^(REQ-\d+)_(.+)\.md$/);
  if (!m || m[1] === "REQ-000") continue;
  const text = readFileSync(join(reqDir, file), "utf8");
  const title = (text.match(/^#\s*(.+)$/m)?.[1] ?? m[1]).trim();
  const status = text.match(/^\|\s*ステータス\s*\|\s*([^|]+?)\s*\|/m)?.[1] ?? "不明";
  const acs = [];
  for (const line of text.split(/\r?\n/)) {
    const row = line.match(/^\|\s*(AC-\d+)\s*\|(.*)\|\s*$/);
    if (!row) continue;
    const cells = row[2].split("|").map((c) => c.trim());
    acs.push({ id: row[1], kind: cells[cells.length - 1] ?? "", then: cells[cells.length - 2] ?? "" });
  }
  requirements.push({ id: m[1], title, status, acs });
}

// ---------- テスト名 ----------
function listTests(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "node_modules") out.push(...listTests(p));
    } else if (/\.test\.tsx?$/.test(entry.name)) {
      out.push(p);
    }
  }
  return out;
}

const tested = new Map(); // "REQ-002 AC-1" → [ "src/lib/x.test.ts:12" ]
for (const file of listTests(join(root, "src"))) {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const m of line.matchAll(/(REQ-\d+)((?:[\s,、・/]*AC-\d+)+)/g)) {
      for (const ac of m[2].match(/AC-\d+/g)) {
        const key = `${m[1]} ${ac}`;
        const where = `${relative(root, file).replaceAll("\\", "/")}:${i + 1}`;
        tested.set(key, [...(tested.get(key) ?? []), where]);
      }
    }
  });
}

// ---------- 出力 ----------
const lines = ["# 要件とテストの対応表", ""];
const summary = ["| 要件 | ステータス | AC | テストあり | テストなし |", "|---|---|---|---|---|"];
const detail = [];
for (const req of requirements) {
  const withTest = req.acs.filter((ac) => tested.has(`${req.id} ${ac.id}`));
  summary.push(`| ${req.title} | ${req.status} | ${req.acs.length} | ${withTest.length} | ${req.acs.length - withTest.length} |`);
  const rows = req.acs
    .filter((ac) => !onlyMissing || !tested.has(`${req.id} ${ac.id}`))
    .map((ac) => {
      const where = tested.get(`${req.id} ${ac.id}`);
      return `| ${ac.id} | ${ac.kind} | ${where ? "✅ " + where.join("<br>") : "—"} |`;
    });
  if (rows.length === 0) continue;
  detail.push(`## ${req.title}`, "", "| AC | 種別 | テスト |", "|---|---|---|", ...rows, "");
}
// 要件書にない REQ／AC を指しているテスト
const known = new Set(requirements.flatMap((r) => r.acs.map((ac) => `${r.id} ${ac.id}`)));
const unknown = [...tested.keys()].filter((k) => !known.has(k));

lines.push(...summary, "", ...detail);
if (unknown.length > 0) {
  lines.push("## 要件書にない AC を指しているテスト", "", ...unknown.map((k) => `- ${k}：${tested.get(k).join(", ")}`), "");
}
process.stdout.write(lines.join("\n"));
