import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function TtlAllDynL2Seq() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-ttl-all-dyn-l2-seq">{s.cubeTtlAllDynL2Seq}</span>;
}

export default function CubeTtlAllDynL2Layout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-ttl-all-dyn-l2" style={{ border: "1px solid #ef6c00", padding: 8, marginTop: 6 }}>
      <div>
        All-Axes Dyn L2 (0s):{" "}
        <Suspense fallback={<span id="cube-ttl-all-dyn-l2-seq">...</span>}>
          <TtlAllDynL2Seq />
        </Suspense>
      </div>
      {children}
    </div>
  );
}
