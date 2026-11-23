import { RigorousControls } from "../../../rigorous-controls";
import {
  getCubeCsSharedGlobalSlotState,
  getCubeCsSharedRouteAHostState,
} from "../../../next-cached-segments";

async function SharedGlobalSlot() {
  const s = await getCubeCsSharedGlobalSlotState();
  return (
    <div id="cube-cs-shared-global-box" style={{ border: "1px solid #0277bd", padding: 8 }}>
      Shared Global Slot Seq:{" "}
      <span id="cube-cs-shared-global-seq">{s.cubeCsSharedGlobalSlotSeq}</span>
    </div>
  );
}

export default async function CubeCsSharedRouteAPage() {
  const s = await getCubeCsSharedRouteAHostState();
  return (
    <div id="cube-cs-shared-route-a" style={{ padding: 12 }}>
      <RigorousControls suite="cube-cs-shared-a" />
      <div>
        Route A Host (3600s) Seq:{" "}
        <span id="cube-cs-shared-a-host-seq">{s.cubeCsSharedRouteAHostSeq}</span>
      </div>
      <SharedGlobalSlot />
    </div>
  );
}
