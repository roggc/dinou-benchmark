import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";

export const instant = false;

async function Z91SlotBody({ boom }: { boom: boolean }) {
  const s = getRigorousState();
  if (boom || s.z91TriggerErr) {
    throw new Error("SECRET_DB_PASSWORD_LEAK_Z91_SLOT");
  }
  return <div id="z91-slot-ok">slot-ok</div>;
}

export default async function Z91ErrSlotPage({
  searchParams,
}: {
  searchParams: Promise<{ boom?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const boom = sp?.boom === "1";
  return (
    <div id="z91-slot-page">
      <RigorousHoleErrorBoundary id="z91-slot-boundary">
        <Suspense fallback={<div>Loading slot...</div>}>
          <Z91SlotBody boom={boom} />
        </Suspense>
      </RigorousHoleErrorBoundary>
    </div>
  );
}
