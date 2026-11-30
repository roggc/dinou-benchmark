import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { getCubeTmL2SlotState } from "../../../next-cached-segments";

async function TmL2HostSeq() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-tm-l2-host-seq">{s.cubeTmDynL2HostSeq}</span>;
}

async function TmL2Slot() {
  const s = await getCubeTmL2SlotState();
  return (
    <div id="cube-tm-l2-slot-box">
      TM Dyn L2 Slot: <span id="cube-tm-l2-slot-seq">{s.cubeTmDynL2SlotSeq}</span>
    </div>
  );
}

export default function CubeRevalTagMatrixDynL2Layout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-tm-l2" style={{ border: "1px solid #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        TM Dyn L2 Host:{" "}
        <Suspense fallback={<span id="cube-tm-l2-host-seq">...</span>}>
          <TmL2HostSeq />
        </Suspense>
      </div>
      <TmL2Slot />
      {children}
    </div>
  );
}
