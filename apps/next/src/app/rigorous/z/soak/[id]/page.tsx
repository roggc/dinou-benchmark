import { connection } from "next/server";
import { getZ97SoakSlotState } from "../../../next-cached-segments";
import { Z97SoakClient } from "./soak-client";

export const instant = false;

export default async function Z97SoakPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const resolved = await params;
  const id = String(resolved?.id || "0");
  const num = Number.parseInt(id, 10);
  const nextId = Number.isFinite(num) ? String(num + 1) : "1";
  const slot = await getZ97SoakSlotState(id);

  return (
    <div id="z97-soak-page" style={{ padding: 16 }}>
      <div id="z97-soak-id">{`SOAK:${id}`}</div>
      <div id="z97-soak-slot">{`SLOT:${slot.id}`}</div>
      <Z97SoakClient nextId={nextId} />
    </div>
  );
}
