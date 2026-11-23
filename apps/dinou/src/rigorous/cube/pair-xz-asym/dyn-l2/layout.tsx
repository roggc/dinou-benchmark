import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubePairXzDynL2Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-xz-dyn-l2" style={{ border: "1px dashed #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        XZ Dyn L2 (revalidate=0) Seq: <span id="cube-xz-dyn-l2-seq">{s.cubeXzDynL2Seq}</span>
      </div>
      <div id="cube-xz-dyn-l2-outlet">{children}</div>
    </div>
  );
}
