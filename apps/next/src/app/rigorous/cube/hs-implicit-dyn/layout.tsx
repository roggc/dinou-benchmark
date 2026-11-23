import type { ReactNode } from "react";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeHsImpL1State } from "../../next-cached-segments";

export default async function CubeHsImpL1Layout({ children }: { children: ReactNode }) {
  const s = await getCubeHsImpL1State();
  return (
    <div id="cube-hsimp-l1" style={{ border: "2px solid #4527a0", padding: 12 }}>
      <RigorousControls suite="cube-hs-imp" />
      <div>
        <strong>HS-Implicit L1 (Static 3600s) Seq:</strong>{" "}
        <span id="cube-hsimp-l1-seq">{s.cubeHsImpL1Seq}</span>
      </div>
      <div id="cube-hsimp-l1-outlet">{children}</div>
    </div>
  );
}
