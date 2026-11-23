import { RigorousControls } from "../../../rigorous-controls";
import {
  getCubeCsSharedGlobalSlotState,
  getCubeCsSharedRouteBHostState,
} from "../../../next-cached-segments";

async function SharedGlobalSlotB() {
  const s = await getCubeCsSharedGlobalSlotState();
  return (
    <div id="cube-cs-shared-global-box" style={{ border: "1px solid #0277bd", padding: 8 }}>
      Shared Global Slot Seq:{" "}
      <span id="cube-cs-shared-global-seq">{s.cubeCsSharedGlobalSlotSeq}</span>
    </div>
  );
}

export default async function CubeCsSharedRouteBPage() {
  const s = await getCubeCsSharedRouteBHostState();
  return (
    <div id="cube-cs-shared-route-b" style={{ padding: 12 }}>
      <RigorousControls suite="cube-cs-shared-b" />
      <div>
        Route B Host (3600s) Seq:{" "}
        <span id="cube-cs-shared-b-host-seq">{s.cubeCsSharedRouteBHostSeq}</span>
      </div>
      <SharedGlobalSlotB />
    </div>
  );
}
