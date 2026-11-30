import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeTtlCasL2Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-ttl-cas-l2" style={{ border: "1px solid #ef6c00", padding: 8, marginTop: 6 }}>
      <div>
        TTL Cascade L2 (1s): <span id="cube-ttl-cas-l2-seq">{s.cubeTtlCasL2Seq}</span>
      </div>
      {children}
    </div>
  );
}
