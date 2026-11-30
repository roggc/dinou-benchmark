import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeGuardsLandedShellState } from "../../../next-cached-segments";

async function LandedHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return <span id="cube-guards-landed-hole-seq">{s.cubeGuardsLandedHoleSeq}</span>;
}

export default async function CubeGuardsLandedPage() {
  const s = await getCubeGuardsLandedShellState();
  return (
    <div id="cube-guards-landed" style={{ marginTop: 8 }}>
      Landed Redirect Target! Shell Seq:{" "}
      <span id="cube-guards-landed-shell-seq">{s.cubeGuardsLandedShellSeq}</span> | Hole Seq:{" "}
      <Suspense fallback={<span>loading...</span>}>
        <LandedHole />
      </Suspense>
    </div>
  );
}
