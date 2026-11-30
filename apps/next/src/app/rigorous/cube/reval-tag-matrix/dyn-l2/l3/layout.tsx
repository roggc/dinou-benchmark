import type { ReactNode } from "react";
import { getCubeTmL3ShellState, getCubeTmL3SlotState } from "../../../../next-cached-segments";

async function TmL3Slot() {
  const s = await getCubeTmL3SlotState();
  return (
    <div id="cube-tm-l3-slot-box">
      TM L3 Slot: <span id="cube-tm-l3-slot-seq">{s.cubeTmL3SlotSeq}</span>
    </div>
  );
}

export default async function CubeRevalTagMatrixL3Layout({ children }: { children: ReactNode }) {
  const s = await getCubeTmL3ShellState();
  return (
    <div id="cube-tm-l3" style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}>
      <div>
        TM L3 Shell: <span id="cube-tm-l3-shell-seq">{s.cubeTmL3ShellSeq}</span>
      </div>
      <TmL3Slot />
      {children}
    </div>
  );
}
