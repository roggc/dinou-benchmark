import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../rigorous-controls";

export default function CubeHsImpL1Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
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
