import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../rigorous-controls";

export default function CubeTtlCasL1Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <section id="cube-ttl-cas-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-83-ttl-cascade" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          TTL Cascade L1 (1s): <span id="cube-ttl-cas-l1-seq">{s.cubeTtlCasL1Seq}</span>
        </div>
        {children}
      </div>
    </section>
  );
}
