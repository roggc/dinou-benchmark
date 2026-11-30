import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeTtlCasL3Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-ttl-cas-l3" style={{ border: "1px solid #2e7d32", padding: 8, marginTop: 6 }}>
      <div>
        TTL Cascade L3 (3600s): <span id="cube-ttl-cas-l3-seq">{s.cubeTtlCasL3Seq}</span>
      </div>
      {children}
    </div>
  );
}
