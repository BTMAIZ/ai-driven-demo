import { connection } from "next/server";

// 死活監視用（App Service のヘルスチェックが呼ぶ）
export async function GET() {
  await connection();
  return Response.json({ status: "ok" });
}
