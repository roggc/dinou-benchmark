import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../rigorous-controls";

function SharedGlobalSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-shared-global-box" style={{ border: "1px solid #0277bd", padding: 8 }}>
      Shared Global Slot Seq:{" "}
      <span id="cube-cs-shared-global-seq">{s.cubeCsSharedGlobalSlotSeq}</span>
    </div>
  );
}

export default function CubeCsSharedRouteAPage() {
  const s = getRigorousState();
  return (
    <div id="cube-cs-shared-route-a" style={{ padding: 12 }}>
      <RigorousControls suite="cube-cs-shared-a" />
      <div>
        Route A Host (3600s) Seq:{" "}
        <span id="cube-cs-shared-a-host-seq">{s.cubeCsSharedRouteAHostSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-shared-global-slot"
        tags={["cube-shared-global-tag"]}
        revalidate={3600}
      >
        <SharedGlobalSlotContent />
      </DinouCacheSlot>
    </div>
  );
}
