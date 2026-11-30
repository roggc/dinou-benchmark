import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeTtlAllDynL2Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-ttl-all-dyn-l2" style={{ border: "1px solid #ef6c00", padding: 8, marginTop: 6 }}>
      <div>
        All-Axes Dyn L2 (0s): <span id="cube-ttl-all-dyn-l2-seq">{s.cubeTtlAllDynL2Seq}</span>
      </div>
      {children}
    </div>
  );
}
