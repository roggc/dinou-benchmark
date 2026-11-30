import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeHhhAsymDynL2Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-hhh-asym-l2">
      <div>
        HHH Asym Dyn L2 (revalidate=0) Seq:{" "}
        <span id="cube-hhh-asym-l2-seq">{s.cubeHhhAsymL2Seq}</span>
      </div>
      <div>{children}</div>
    </div>
  );
}
