import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

function TmL3Slot() {
  const s = getRigorousState();
  return (
    <div id="cube-tm-l3-slot-box">
      TM L3 Slot: <span id="cube-tm-l3-slot-seq">{s.cubeTmL3SlotSeq}</span>
    </div>
  );
}

export default function CubeRevalTagMatrixL3Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-tm-l3" style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}>
      <div>
        TM L3 Shell: <span id="cube-tm-l3-shell-seq">{s.cubeTmL3ShellSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-tm-l3-slot"
        tags={["cube-tm-shared-all", "cube-tm-l3-only"]}
        revalidate={3600}
      >
        <TmL3Slot />
      </DinouCacheSlot>
      {children}
    </div>
  );
}
