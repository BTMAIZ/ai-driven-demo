import { connection } from "next/server";
import { categoryLabel, findEquipment } from "@/lib/equipment";
import {
  cancelReservation,
  createReservation,
  listReservations,
  type ReservationInput,
} from "@/lib/reservations";

export async function GET() {
  await connection();
  return Response.json({ reservations: listReservations() });
}

export async function POST(request: Request) {
  let body: Partial<ReservationInput>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "リクエストの形式が正しくありません" }, { status: 400 });
  }

  const result = createReservation({
    equipmentId: String(body.equipmentId ?? ""),
    userName: String(body.userName ?? ""),
    startDate: String(body.startDate ?? ""),
    endDate: String(body.endDate ?? ""),
  });
  if (!result.ok) {
    return Response.json({ error: result.error }, { status: 400 });
  }

  const item = findEquipment(result.reservation.equipmentId)!;
  return Response.json(
    {
      reservation: result.reservation,
      message: `${item.name}（${categoryLabel(item.category)}）を予約しました`,
    },
    { status: 201 },
  );
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    return Response.json({ error: "id を指定してください" }, { status: 400 });
  }
  if (!cancelReservation(id)) {
    return Response.json({ error: "予約が見つかりません" }, { status: 404 });
  }
  return new Response(null, { status: 204 });
}
