import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";

function XyDynL2SlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-xy-dyn-l2-slot-box">
      XY Dyn L2 Slot (3600s inside Dyn L2) Seq:{" "}
      <span id="cube-xy-dyn-l2-slot-seq">{s.cubeXyDynL2SlotSeq}</span>
    </div>
  );
}

export default function CubePairXyDynL2Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-xy-dyn-l2" style={{ border: "1px dashed #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        XY Dyn L2 Host (revalidate=0) Seq:{" "}
        <span id="cube-xy-dyn-l2-host-seq">{s.cubeXyDynL2HostSeq}</span>
        <RigorousClientProbe id="cube-xy-dyn-l2-client" label="XY Dyn L2 Client" />
      </div>
      <DinouCacheSlot id="cube-xy-dyn-l2-slot" tags={["cube-xy-dyn-l2-slot-tag"]} revalidate={3600}>
        <XyDynL2SlotContent />
      </DinouCacheSlot>
      <div id="cube-xy-dyn-l2-outlet">{children}</div>
    </div>
  );
}
