import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

async function CubeXzTtlPageHole() {
  const ctx = getContext();
  void ctx?.req?.headers?.["user-agent"];
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-xzttl-page-hole">
      XZ-TTL Page Hole Seq: <span id="cube-xzttl-page-hole-seq">{s.cubeXzTtlPageHoleSeq}</span>
    </div>
  );
}

export default function CubePairXzTtlPage() {
  const s = getRigorousState();
  return (
    <div id="cube-xzttl-page">
      <div>
        XZ-TTL Page PPR Shell (3600s) Seq:{" "}
        <span id="cube-xzttl-page-shell-seq">{s.cubeXzTtlPageShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading page hole...</div>}>
        <CubeXzTtlPageHole />
      </Suspense>
    </div>
  );
}
