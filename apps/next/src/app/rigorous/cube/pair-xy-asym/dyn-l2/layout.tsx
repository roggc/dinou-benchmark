import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { getCubeXyDynL2SlotState } from "../../../next-cached-segments";

async function XyDynL2HostSeq() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-xy-dyn-l2-host-seq">{s.cubeXyDynL2HostSeq}</span>;
}

async function XyDynL2SlotContent() {
  const s = await getCubeXyDynL2SlotState();
  return (
    <div id="cube-xy-dyn-l2-slot-box">
      XY Dyn L2 Slot (3600s inside Dyn L2) Seq:{" "}
      <span id="cube-xy-dyn-l2-slot-seq">{s.cubeXyDynL2SlotSeq}</span>
    </div>
  );
}

export default function CubePairXyDynL2Layout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-xy-dyn-l2" style={{ border: "1px dashed #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        XY Dyn L2 Host (revalidate=0) Seq:{" "}
        <Suspense fallback={<span id="cube-xy-dyn-l2-host-seq">...</span>}>
          <XyDynL2HostSeq />
        </Suspense>
        <RigorousClientProbe id="cube-xy-dyn-l2-client" label="XY Dyn L2 Client" />
      </div>
      <XyDynL2SlotContent />
      <div id="cube-xy-dyn-l2-outlet">{children}</div>
    </div>
  );
}
