import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeRcSubLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-rc-sub-l2" style={{ border: "2px solid #9333ea", padding: 10 }}>
      <div>
        RC Sub L2 Layout (3600s) Seq: <span id="cube-rc-sub-l2-seq">{s.cubeRcSubL2Seq}</span>
      </div>
      <div id="cube-rc-sub-l2-outlet" style={{ marginTop: 8 }}>
        {children}
      </div>
    </div>
  );
}
