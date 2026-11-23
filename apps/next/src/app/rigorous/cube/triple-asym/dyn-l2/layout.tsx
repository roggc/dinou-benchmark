import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { getCubeTaDynL2SlotState } from "../../../next-cached-segments";

async function TaDynL2HostSeq() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-ta-dyn-l2-host-seq">{s.cubeTaDynL2HostSeq}</span>;
}

async function TaDynL2SlotContent() {
  const s = await getCubeTaDynL2SlotState();
  return (
    <div id="cube-ta-dyn-l2-slot-box">
      TA Dyn L2 Slot (3600s) Seq: <span id="cube-ta-dyn-l2-slot-seq">{s.cubeTaDynL2SlotSeq}</span>
    </div>
  );
}

export default function CubeTripleAsymDynL2Layout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-ta-dyn-l2" style={{ border: "1px dashed #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        TA Dyn L2 Host (revalidate=0) Seq:{" "}
        <Suspense fallback={<span id="cube-ta-dyn-l2-host-seq">...</span>}>
          <TaDynL2HostSeq />
        </Suspense>
        <RigorousClientProbe id="cube-ta-dyn-l2-client" label="TA Dyn L2 Client" />
      </div>
      <TaDynL2SlotContent />
      <div id="cube-ta-dyn-l2-outlet">{children}</div>
    </div>
  );
}
