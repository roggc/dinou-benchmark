import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";

async function Z91SlotBody({ boom }: { boom: boolean }) {
  await sleep(5);
  const s = getRigorousState();
  if (boom || s.z91TriggerErr) {
    throw new Error("SECRET_DB_PASSWORD_LEAK_Z91_SLOT");
  }
  return <div id="z91-slot-ok">slot-ok</div>;
}

export default function Z91ErrSlotPage() {
  const ctx = getContext();
  const boom = ctx?.req?.query?.boom === "1";
  return (
    <div id="z91-slot-page">
      <RigorousHoleErrorBoundary id="z91-slot-boundary">
        <Suspense fallback={<div>Loading slot...</div>}>
          <DinouCacheSlot id="z91-err-slot" revalidate={0}>
            <Z91SlotBody boom={boom} />
          </DinouCacheSlot>
        </Suspense>
      </RigorousHoleErrorBoundary>
    </div>
  );
}
