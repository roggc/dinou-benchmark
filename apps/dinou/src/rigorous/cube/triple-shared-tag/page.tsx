import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function StPageHole() {
  const ctx = getContext();
  void ctx?.req?.headers?.["user-agent"];
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-st-page-hole">
      Shared-Tag Page Hole Seq: <span id="cube-st-page-hole-seq">{s.cubeStPageHoleSeq}</span>
    </div>
  );
}

export default function CubeTripleSharedTagPage() {
  const s = getRigorousState();
  return (
    <div id="cube-st-page">
      <div>
        Shared-Tag Page PPR Shell (3600s) Seq:{" "}
        <span id="cube-st-page-shell-seq">{s.cubeStPageShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading shared-tag page hole...</div>}>
        <StPageHole />
      </Suspense>
    </div>
  );
}
