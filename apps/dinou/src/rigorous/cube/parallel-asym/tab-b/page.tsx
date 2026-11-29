import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function PaPageBHole() {
  const ctx = getContext();
  void ctx?.req?.headers?.["user-agent"];
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-pa-page-b-hole">
      PA Page B Hole Seq: <span id="cube-pa-page-b-hole-seq">{s.cubePaPageBHoleSeq}</span>
    </div>
  );
}

export default function CubeParallelAsymPageB() {
  const s = getRigorousState();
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
