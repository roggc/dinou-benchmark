import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../rigorous-controls";

function TmL1Slot() {
  const s = getRigorousState();
  return (
    <div id="cube-tm-l1-slot-box">
      TM L1 Slot: <span id="cube-tm-l1-slot-seq">{s.cubeTmL1SlotSeq}</span>
    </div>
  );
}

export default function CubeRevalTagMatrixL1Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <section id="cube-tm-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-80-reval-tag-matrix" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          TM L1 Shell: <span id="cube-tm-l1-shell-seq">{s.cubeTmL1ShellSeq}</span>
        </div>
        <DinouCacheSlot
          id="cube-tm-l1-slot"
          tags={["cube-tm-shared-all", "cube-tm-l1-only"]}
          revalidate={3600}
        >
          <TmL1Slot />
        </DinouCacheSlot>
        {children}
      </div>
    </section>
  );
}
