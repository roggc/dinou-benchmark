import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function PaDynL2Seq() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-pa-dyn-l2-seq">{s.cubePaDynL2Seq}</span>;
}

export default function CubeParallelAsymDynL2Layout({
  children,
  panel,
}: {
  children: ReactNode;
  panel?: ReactNode;
}) {
  return (
    <div id="cube-pa-dyn-l2" style={{ border: "1px dashed #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        PA Dyn L2 (revalidate=0) Seq:{" "}
        <Suspense fallback={<span id="cube-pa-dyn-l2-seq">...</span>}>
          <PaDynL2Seq />
        </Suspense>
      </div>
      <div id="cube-pa-panel-container">{panel}</div>
      <div id="cube-pa-dyn-l2-outlet">{children}</div>
    </div>
  );
}
