import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function HhhAsymDynL2Seq() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-hhh-asym-l2-seq">{s.cubeHhhAsymL2Seq}</span>;
}

export default function CubeHhhAsymDynL2Layout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-hhh-asym-l2">
      <div>
        HHH Asym Dyn L2 (revalidate=0) Seq:{" "}
        <Suspense fallback={<span id="cube-hhh-asym-l2-seq">...</span>}>
          <HhhAsymDynL2Seq />
        </Suspense>
      </div>
      <div>{children}</div>
    </div>
  );
}
