import type { ReactNode } from "react";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeTmL1ShellState, getCubeTmL1SlotState } from "../../next-cached-segments";

async function TmL1Slot() {
  const s = await getCubeTmL1SlotState();
  return (
    <div id="cube-tm-l1-slot-box">
      TM L1 Slot: <span id="cube-tm-l1-slot-seq">{s.cubeTmL1SlotSeq}</span>
    </div>
  );
}

export default async function CubeRevalTagMatrixL1Layout({ children }: { children: ReactNode }) {
  const s = await getCubeTmL1ShellState();
  return (
    <section id="cube-tm-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-80-reval-tag-matrix" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          TM L1 Shell: <span id="cube-tm-l1-shell-seq">{s.cubeTmL1ShellSeq}</span>
        </div>
        <TmL1Slot />
        {children}
      </div>
    </section>
  );
}
