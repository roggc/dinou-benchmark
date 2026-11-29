import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

function LcResetSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-lc-reset-slot-box">
      LC Reset Slot Seq: <span id="cube-lc-reset-slot-seq">{s.cubeLcResetSlotSeq}</span>
    </div>
  );
}

export default function CubeLifecycleResetDestPage() {
  const s = getRigorousState();
  return (
    <div id="cube-lc-reset-page">
      <div>
        LC Reset Page Seq: <span id="cube-lc-reset-page-seq">{s.cubeLcResetPageSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-lc-reset-slot"
        tags={["cube-lc-reset-slot-tag"]}
        revalidate={3600}
      >
        <LcResetSlotContent />
      </DinouCacheSlot>
    </div>
  );
}
