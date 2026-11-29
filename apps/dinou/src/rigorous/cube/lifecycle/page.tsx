import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

function LcPageSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-lc-page-slot-box">
      LC Page Slot Seq: <span id="cube-lc-page-slot-seq">{s.cubeLcPageSlotSeq}</span>
    </div>
  );
}

export default function CubeLifecyclePage() {
  const s = getRigorousState();
  return (
    <div id="cube-lc-page">
      <div>
        LC Page Shell Seq: <span id="cube-lc-page-shell-seq">{s.cubeLcPageShellSeq}</span>
      </div>
      <DinouCacheSlot id="cube-lc-page-slot" tags={["cube-lc-page-slot-tag"]} revalidate={3600}>
        <LcPageSlotContent />
      </DinouCacheSlot>
    </div>
  );
}
