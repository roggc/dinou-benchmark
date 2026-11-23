import type { ReactNode } from "react";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeXyL1HostState, getCubeXyL1SlotState } from "../../next-cached-segments";

async function XyL1SlotContent() {
  const s = await getCubeXyL1SlotState();
  return (
    <div id="cube-xy-l1-slot-box">
      XY L1 Slot (3600s) Seq: <span id="cube-xy-l1-slot-seq">{s.cubeXyL1SlotSeq}</span>
    </div>
  );
}

export default async function CubePairXyL1Layout({ children }: { children: ReactNode }) {
  const s = await getCubeXyL1HostState();
  return (
    <div id="cube-xy-l1" style={{ border: "2px solid #283593", padding: 12 }}>
      <RigorousControls suite="cube-pair-xy" />
      <div>
        XY L1 Host (3600s) Seq: <span id="cube-xy-l1-host-seq">{s.cubeXyL1HostSeq}</span>
      </div>
      <XyL1SlotContent />
      <div id="cube-xy-l1-outlet">{children}</div>
    </div>
  );
}
