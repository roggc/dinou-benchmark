import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeParallelAsymTabBL2Layout({
  children,
  panel,
}: {
  children: ReactNode;
  panel?: ReactNode;
}) {
  const s = getRigorousState();
  return (
    <div id="cube-pa-dyn-l2" style={{ border: "1px dashed #00695c", padding: 10, marginTop: 8 }}>
      <div>
        PA Dyn L2 Tab-B (revalidate=0) Seq: <span id="cube-pa-dyn-l2-seq">{s.cubePaDynL2Seq}</span>
      </div>
      <div id="cube-pa-panel-container">{panel}</div>
      <div id="cube-pa-dyn-l2-outlet">{children}</div>
    </div>
  );
}
