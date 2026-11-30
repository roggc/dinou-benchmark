import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function RcDynCInner() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-rc-dyn-c-seq">{s.cubeRcDynCSeq}</span>;
}

export default function CubeRcDynCPage() {
  return (
    <div id="cube-rc-dyn-c" style={{ border: "1px solid #d97706", padding: 10 }}>
      <h3>Router Coherence Dynamic C</h3>
      <div>
        RC Dyn C (revalidate=0) Seq:{" "}
        <Suspense fallback={<span id="cube-rc-dyn-c-seq">...</span>}>
          <RcDynCInner />
        </Suspense>
      </div>
    </div>
  );
}
