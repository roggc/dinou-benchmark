import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubePaPageAShellState } from "../../../next-cached-segments";

async function PaPageAHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-pa-page-a-hole">
      PA Page A Hole Seq: <span id="cube-pa-page-a-hole-seq">{s.cubePaPageAHoleSeq}</span>
    </div>
  );
}

export default async function CubeParallelAsymPageA() {
  const s = await getCubePaPageAShellState();
  return (
    <div id="cube-pa-page-a">
      <div>
        PA Page A PPR Shell (3600s) Seq:{" "}
        <span id="cube-pa-page-a-shell-seq">{s.cubePaPageAShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading PA Page A hole...</div>}>
        <PaPageAHole />
      </Suspense>
    </div>
  );
}
