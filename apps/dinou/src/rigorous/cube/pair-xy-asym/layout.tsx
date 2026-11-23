import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../rigorous-controls";

function XyL1SlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-xy-l1-slot-box">
      XY L1 Slot (3600s) Seq: <span id="cube-xy-l1-slot-seq">{s.cubeXyL1SlotSeq}</span>
    </div>
  );
}

export default function CubePairXyL1Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-xy-l1" style={{ border: "2px solid #283593", padding: 12 }}>
      <RigorousControls suite="cube-pair-xy" />
      <div>
        XY L1 Host (3600s) Seq: <span id="cube-xy-l1-host-seq">{s.cubeXyL1HostSeq}</span>
      </div>
      <DinouCacheSlot id="cube-xy-l1-slot" tags={["cube-xy-l1-slot-tag"]} revalidate={3600}>
        <XyL1SlotContent />
      </DinouCacheSlot>
      <div id="cube-xy-l1-outlet">{children}</div>
    </div>
  );
}
