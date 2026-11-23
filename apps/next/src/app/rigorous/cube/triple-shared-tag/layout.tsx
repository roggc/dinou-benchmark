import type { ReactNode } from "react";
import { RigorousControls } from "../../rigorous-controls";
import {
  getCubeStL1ShellState,
  getCubeStSharedSlotState,
  getCubeStUnrelatedSlotState,
} from "../../next-cached-segments";

async function StSharedSlotContent() {
  const s = await getCubeStSharedSlotState();
  return (
    <div id="cube-st-shared-slot-box">
      Shared-Tag Slot Seq: <span id="cube-st-shared-slot-seq">{s.cubeStSharedSlotSeq}</span>
    </div>
  );
}

async function StUnrelatedSlotContent() {
  const s = await getCubeStUnrelatedSlotState();
  return (
    <div id="cube-st-unrelated-slot-box">
      Unrelated Frozen Slot Seq:{" "}
      <span id="cube-st-unrelated-slot-seq">{s.cubeStUnrelatedSlotSeq}</span>
    </div>
  );
}

export default async function CubeTripleSharedTagLayout({ children }: { children: ReactNode }) {
  const s = await getCubeStL1ShellState();
  return (
    <div id="cube-st-l1" style={{ border: "2px solid #004d40", padding: 12 }}>
      <RigorousControls suite="cube-triple-shared-tag" />
      <div>
        Shared-Tag L1 PPR Shell (3600s) Seq:{" "}
        <span id="cube-st-l1-shell-seq">{s.cubeStL1ShellSeq}</span>
      </div>
      <StSharedSlotContent />
      <StUnrelatedSlotContent />
      <div id="cube-st-l1-outlet">{children}</div>
    </div>
  );
}
