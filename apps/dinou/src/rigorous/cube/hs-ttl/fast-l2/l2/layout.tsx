import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeHsTtlBL2Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-hsttl-b-l2" style={{ border: "1px dashed #d84315", padding: 10, marginTop: 8 }}>
      <div>
        <strong>HS-TTL Branch B L2 (1s) Seq:</strong>{" "}
        <span id="cube-hsttl-b-l2-seq">{s.cubeHsTtlB_L2Seq}</span>
      </div>
      <div id="cube-hsttl-b-l2-outlet">{children}</div>
    </div>
  );
}
