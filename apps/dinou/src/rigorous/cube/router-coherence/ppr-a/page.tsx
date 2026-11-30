import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function RcPprAHole() {
  const ctx = getContext();
  const ua = ctx?.req?.headers?.["user-agent"] ? "ua-ok" : "ua-none";
  await sleep(10);
  const s = getRigorousState();
  return (
    <div id="cube-rc-ppr-a-hole" data-ua={ua}>
      RC PPR A Live Hole Seq:{" "}
      <span id="cube-rc-ppr-a-hole-seq">{s.cubeRcPprAHoleSeq}</span>
    </div>
  );
}

export default function CubeRcPprAPage() {
  const s = getRigorousState();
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
