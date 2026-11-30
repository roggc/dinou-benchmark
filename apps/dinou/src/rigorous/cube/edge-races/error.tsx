import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function ErErrSlotInner() {
  const s = getRigorousState();
  return (
    <div id="cube-er-err-slot-box">
      ER Error Slot Seq: <span id="cube-er-err-slot-seq">{s.cubeErErrSlotSeq}</span>
    </div>
  );
}

export default function CubeEdgeRacesError({ error }: { error?: Error }) {
  return (
    <div id="cube-er-err-view" style={{ border: "2px solid #b91c1c", padding: 10 }}>
      <h3>Error Boundary — Edge Races</h3>
      <div id="cube-er-err-msg">{error?.message ?? "Unknown error"}</div>
      <DinouCacheSlot id="cube-er-err-slot" tags={["er-err-slot-tag"]} revalidate={3600}>
        <ErErrSlotInner />
      </DinouCacheSlot>
    </div>
  );
}
