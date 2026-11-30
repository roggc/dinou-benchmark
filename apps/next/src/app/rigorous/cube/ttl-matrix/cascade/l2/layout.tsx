import { Suspense, type ReactNode } from "react";
import { getCubeTtlCasL2State } from "../../../../next-cached-segments";

async function TtlCasL2Seq() {
  const s = await getCubeTtlCasL2State();
  return <span id="cube-ttl-cas-l2-seq">{s.cubeTtlCasL2Seq}</span>;
}

export default function CubeTtlCasL2Layout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-ttl-cas-l2" style={{ border: "1px solid #ef6c00", padding: 8, marginTop: 6 }}>
      <div>
        TTL Cascade L2 (1s):{" "}
        <Suspense fallback={<span id="cube-ttl-cas-l2-seq">...</span>}>
          <TtlCasL2Seq />
        </Suspense>
      </div>
      {children}
    </div>
  );
}
