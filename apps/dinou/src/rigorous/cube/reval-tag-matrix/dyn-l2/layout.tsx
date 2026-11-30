import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

function TmL2Slot() {
  const s = getRigorousState();
  return (
    <div id="cube-tm-l2-slot-box">
      TM Dyn L2 Slot: <span id="cube-tm-l2-slot-seq">{s.cubeTmDynL2SlotSeq}</span>
    </div>
  );
}

export default function CubeRevalTagMatrixDynL2Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-tm-l2" style={{ border: "1px solid #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        TM Dyn L2 Host: <span id="cube-tm-l2-host-seq">{s.cubeTmDynL2HostSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-tm-l2-slot"
        tags={["cube-tm-shared-all", "cube-tm-l2-only"]}
        revalidate={3600}
      >
        <TmL2Slot />
      </DinouCacheSlot>
      {children}
    </div>
  );
}
