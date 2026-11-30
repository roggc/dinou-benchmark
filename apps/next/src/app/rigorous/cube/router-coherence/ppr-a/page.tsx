import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeRcPprAShellState } from "../../../next-cached-segments";

async function RcPprAHole() {
  await connection();
  await sleep(10);
  const s = getRigorousState();
  return (
    <div id="cube-rc-ppr-a-hole" data-ua="ua-ok">
      RC PPR A Live Hole Seq:{" "}
      <span id="cube-rc-ppr-a-hole-seq">{s.cubeRcPprAHoleSeq}</span>
    </div>
  );
}

export default async function CubeRcPprAPage() {
  const s = await getCubeRcPprAShellState();
  return (
    <div id="cube-rc-ppr-a" style={{ border: "1px solid #0284c7", padding: 10 }}>
      <h3>Router Coherence PPR A</h3>
      <div>
        RC PPR A Static Shell (3600s) Seq:{" "}
        <span id="cube-rc-ppr-a-shell-seq">{s.cubeRcPprAShellSeq}</span>
      </div>
      <Suspense fallback={<div id="cube-rc-ppr-a-fallback">Loading PPR A hole...</div>}>
        <RcPprAHole />
      </Suspense>
    </div>
  );
}
