import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../rigorous-controls";

async function HhhDynSeq() {
  await connection();
  const s = getRigorousState();
  return <span id="cube-hhh-dyn-seq">{s.cubeHhhDynSeq}</span>;
}

export default function CubeHhhDynamicVaryPage() {
  return (
    <div id="cube-hhh-dyn" style={{ padding: 12 }}>
      <RigorousControls suite="cube-hhh-dyn" />
      <div>
        HHH Dynamic Vary (revalidate=0) Seq:{" "}
        <Suspense fallback={<span id="cube-hhh-dyn-seq">...</span>}>
          <HhhDynSeq />
        </Suspense>
      </div>
    </div>
  );
}
