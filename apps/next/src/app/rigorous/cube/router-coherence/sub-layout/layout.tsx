import type { ReactNode } from "react";
import { getCubeRcSubL2State } from "../../../next-cached-segments";

export default async function CubeRcSubLayout({ children }: { children: ReactNode }) {
  const s = await getCubeRcSubL2State();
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
