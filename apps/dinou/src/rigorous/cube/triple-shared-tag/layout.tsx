import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../rigorous-controls";

function StSharedSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-st-shared-slot-box">
      Shared-Tag Slot Seq: <span id="cube-st-shared-slot-seq">{s.cubeStSharedSlotSeq}</span>
    </div>
  );
}

function StUnrelatedSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-st-unrelated-slot-box">
      Unrelated Frozen Slot Seq:{" "}
      <span id="cube-st-unrelated-slot-seq">{s.cubeStUnrelatedSlotSeq}</span>
    </div>
  );
}

export default function CubeTripleSharedTagLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-st-l1" style={{ border: "2px solid #004d40", padding: 12 }}>
      <RigorousControls suite="cube-triple-shared-tag" />
      <div>
        Shared-Tag L1 PPR Shell (3600s) Seq:{" "}
        <span id="cube-st-l1-shell-seq">{s.cubeStL1ShellSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-st-slot"
        tags={["cube-shared-all", "cube-st-slot-only"]}
        revalidate={3600}
      >
        <StSharedSlotContent />
      </DinouCacheSlot>
      <DinouCacheSlot
        id="cube-st-unrelated-slot"
        tags={["cube-st-unrelated"]}
        revalidate={3600}
      >
        <StUnrelatedSlotContent />
      </DinouCacheSlot>
      <div id="cube-st-l1-outlet">{children}</div>
    </div>
  );
}
