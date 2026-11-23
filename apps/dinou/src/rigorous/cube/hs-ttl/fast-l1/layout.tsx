import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../rigorous-controls";

export default function CubeHsTtlAL1Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-hsttl-a-l1" style={{ border: "2px solid #d84315", padding: 12 }}>
      <RigorousControls suite="cube-hs-ttl-a" />
      <div>
        <strong>HS-TTL Branch A L1 (1s) Seq:</strong>{" "}
        <span id="cube-hsttl-a-l1-seq">{s.cubeHsTtlA_L1Seq}</span>
      </div>
      <div id="cube-hsttl-a-l1-outlet">{children}</div>
    </div>
  );
}
