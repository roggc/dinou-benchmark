import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { QueryParamSpan } from "../../query-param-span";

async function QpAsymL2Inner({ children }: { children: ReactNode }) {
  await connection();
  const s = getRigorousState();
  return (
    <div id="cube-qp-asym-l2" style={{ border: "1px solid #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        QP Asym Dyn L2 Seq: <span id="cube-qp-asym-l2-seq">{s.cubeQpAsymL2Seq}</span> | tab:{" "}
        <Suspense fallback={<span>...</span>}>
          <QueryParamSpan id="cube-qp-asym-l2-tab" name="tab" fallback="default" />
        </Suspense>
      </div>
      <div id="cube-qp-asym-l2-outlet">{children}</div>
    </div>
  );
}

export default function CubeQueryPprAsymL2Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div>Loading Asym Dyn L2...</div>}>
      <QpAsymL2Inner>{children}</QpAsymL2Inner>
    </Suspense>
  );
}
