import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../../rigorous-controls";
import { getCubeHhhPprShellState } from "../../../next-cached-segments";

async function HhhPprHole() {
  await connection();
  await sleep(10);
  const s = getRigorousState();
  s.cubeHhhPprHoleExecCount = (s.cubeHhhPprHoleExecCount || 0) + 1;
  return (
    <div id="cube-hhh-ppr-hole" data-tag="ppr">
      HHH PPR Hole Seq: <span id="cube-hhh-ppr-hole-seq">{s.cubeHhhPprHoleSeq}</span> | Execs:{" "}
      <span id="cube-hhh-ppr-hole-execs">{s.cubeHhhPprHoleExecCount}</span>
    </div>
  );
}

export default async function CubeHhhPprPurePage() {
  const s = await getCubeHhhPprShellState();
  return (
    <div id="cube-hhh-ppr" style={{ padding: 12 }}>
      <RigorousControls suite="cube-hhh-ppr" />
      <div>
        HHH PPR Static Shell (3600s) Seq:{" "}
        <span id="cube-hhh-ppr-shell-seq">{s.cubeHhhPprShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading HHH PPR hole...</div>}>
        <HhhPprHole />
      </Suspense>
    </div>
  );
}
