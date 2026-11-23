import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../rigorous-controls";

function SharedGlobalSlotContentB() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-shared-global-box" style={{ border: "1px solid #0277bd", padding: 8 }}>
      Shared Global Slot Seq:{" "}
      <span id="cube-cs-shared-global-seq">{s.cubeCsSharedGlobalSlotSeq}</span>
    </div>
  );
}

export default function CubeCsSharedRouteBPage() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-shared-route-b" style={{ padding: 12 }}>
      <RigorousControls suite="cube-cs-shared-b" />
      <div>
        Route B Host (3600s) Seq:{" "}
        <span id="cube-cs-shared-b-host-seq">{s.cubeCsSharedRouteBHostSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-shared-global-slot"
        tags={["cube-shared-global-tag"]}
        revalidate={3600}
      >
        <SharedGlobalSlotContentB />
      </DinouCacheSlot>
    </div>
  );
}
