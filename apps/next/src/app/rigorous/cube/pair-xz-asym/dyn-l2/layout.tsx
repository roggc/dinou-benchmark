import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function CubeXzDynL2Seq() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-xz-dyn-l2-seq">{s.cubeXzDynL2Seq}</span>;
}

export default function CubePairXzDynL2Layout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-xz-dyn-l2" style={{ border: "1px dashed #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        XZ Dyn L2 (revalidate=0) Seq:{" "}
        <Suspense fallback={<span id="cube-xz-dyn-l2-seq">...</span>}>
          <CubeXzDynL2Seq />
        </Suspense>
      </div>
      <div id="cube-xz-dyn-l2-outlet">{children}</div>
    </div>
  );
}
