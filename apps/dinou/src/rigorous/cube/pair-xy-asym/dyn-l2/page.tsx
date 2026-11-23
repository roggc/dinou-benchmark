import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

function XyPageSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-xy-page-slot-box">
      XY Page Slot (3600s) Seq: <span id="cube-xy-page-slot-seq">{s.cubeXyPageSlotSeq}</span>
    </div>
  );
}

export default function CubePairXyPage() {
  const s = getRigorousState();
  return (
    <div id="cube-xy-page">
      <div>
        XY Static Page Host (3600s) Seq:{" "}
        <span id="cube-xy-page-host-seq">{s.cubeXyPageHostSeq}</span>
      </div>
      <DinouCacheSlot id="cube-xy-page-slot" tags={["cube-xy-page-slot-tag"]} revalidate={3600}>
        <XyPageSlotContent />
      </DinouCacheSlot>
    </div>
  );
}
