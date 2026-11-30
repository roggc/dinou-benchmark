import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function ErNfSlotInner() {
  const s = getRigorousState();
  return (
    <div id="cube-er-nf-slot-box">
      ER 404 Slot Seq: <span id="cube-er-nf-slot-seq">{s.cubeErNfSlotSeq}</span>
    </div>
  );
}

export default function CubeEdgeRacesNotFound() {
  return (
    <div id="cube-er-404-view" style={{ border: "2px solid #dc2626", padding: 10 }}>
      <h3>404 — Edge Races Not Found</h3>
      <DinouCacheSlot id="cube-er-nf-slot" tags={["er-nf-slot-tag"]} revalidate={3600}>
        <ErNfSlotInner />
      </DinouCacheSlot>
    </div>
  );
}
