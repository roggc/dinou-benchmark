import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function LandedHole() {
  const ctx = getContext();
  void ctx?.req?.query;
  await sleep(15);
  const s = getRigorousState();
  return <span id="cube-guards-landed-hole-seq">{s.cubeGuardsLandedHoleSeq}</span>;
}

export default function CubeGuardsLandedPage() {
  const s = getRigorousState();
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
