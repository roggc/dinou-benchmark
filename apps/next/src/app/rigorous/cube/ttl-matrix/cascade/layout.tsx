import { Suspense, type ReactNode } from "react";
import { RigorousControls } from "../../../rigorous-controls";
import { getCubeTtlCasL1State } from "../../../next-cached-segments";

async function TtlCasL1Seq() {
  const s = await getCubeTtlCasL1State();
  return <span id="cube-ttl-cas-l1-seq">{s.cubeTtlCasL1Seq}</span>;
}

export default function CubeTtlCasL1Layout({ children }: { children: ReactNode }) {
  return (
    <section id="cube-ttl-cas-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-83-ttl-cascade" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          TTL Cascade L1 (1s):{" "}
          <Suspense fallback={<span id="cube-ttl-cas-l1-seq">...</span>}>
            <TtlCasL1Seq />
          </Suspense>
        </div>
        {children}
      </div>
    </section>
  );
}
