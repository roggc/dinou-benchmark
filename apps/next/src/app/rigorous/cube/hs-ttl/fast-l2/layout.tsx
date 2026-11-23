import type { ReactNode } from "react";
import { RigorousControls } from "../../../rigorous-controls";
import { getCubeHsTtlBL1State } from "../../../next-cached-segments";

export default async function CubeHsTtlBL1Layout({ children }: { children: ReactNode }) {
  const s = await getCubeHsTtlBL1State();
  return (
    <div id="cube-hsttl-b-l1" style={{ border: "2px solid #2e7d32", padding: 12 }}>
      <RigorousControls suite="cube-hs-ttl-b" />
      <div>
        <strong>HS-TTL Branch B L1 (3600s) Seq:</strong>{" "}
        <span id="cube-hsttl-b-l1-seq">{s.cubeHsTtlB_L1Seq}</span>
      </div>
      <div id="cube-hsttl-b-l1-outlet">{children}</div>
    </div>
  );
}
