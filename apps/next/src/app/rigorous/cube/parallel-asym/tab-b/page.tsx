import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubePaPageBShellState } from "../../../next-cached-segments";

async function PaPageBHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-pa-page-b-hole">
      PA Page B Hole Seq: <span id="cube-pa-page-b-hole-seq">{s.cubePaPageBHoleSeq}</span>
    </div>
  );
}

export default async function CubeParallelAsymPageB() {
  const s = await getCubePaPageBShellState();
  return (
    <div id="cube-pa-page-b">
      <div>
        PA Page B PPR Shell (3600s) Seq:{" "}
        <span id="cube-pa-page-b-shell-seq">{s.cubePaPageBShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading PA Page B hole...</div>}>
        <PaPageBHole />
      </Suspense>
    </div>
  );
}
