import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";

function TaDynL2SlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-ta-dyn-l2-slot-box">
      TA Dyn L2 Slot (3600s) Seq: <span id="cube-ta-dyn-l2-slot-seq">{s.cubeTaDynL2SlotSeq}</span>
    </div>
  );
}

export default function CubeTripleAsymDynL2Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-ta-dyn-l2" style={{ border: "1px dashed #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        TA Dyn L2 Host (revalidate=0) Seq:{" "}
        <span id="cube-ta-dyn-l2-host-seq">{s.cubeTaDynL2HostSeq}</span>
        <RigorousClientProbe id="cube-ta-dyn-l2-client" label="TA Dyn L2 Client" />
      </div>
      <DinouCacheSlot id="cube-ta-dyn-l2-slot" tags={["cube-ta-dyn-l2-slot-tag"]} revalidate={3600}>
        <TaDynL2SlotContent />
      </DinouCacheSlot>
      <div id="cube-ta-dyn-l2-outlet">{children}</div>
    </div>
  );
}
