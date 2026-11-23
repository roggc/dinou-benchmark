import { Suspense } from "react";
import { getContext, noDynamic } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../rigorous-controls";

async function PprStampedeStaticShell() {
  noDynamic();
  const s = getRigorousState();
  s.cubePprStampedeExecCount = (Number(s.cubePprStampedeExecCount) || 0) + 1;
  if (s.cubePprStampedeDelayMs > 0) {
    await sleep(s.cubePprStampedeDelayMs);
  }
  return <span id="cube-ppr-stampede-shell-seq">{s.cubePprStampedeShellSeq}</span>;
}

async function PprStampedeDynamicHole() {
  const ctx = getContext();
  void ctx?.req?.headers?.["user-agent"];
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ppr-stampede-hole">
      Stampede Hole Seq: <span id="cube-ppr-stampede-hole-seq">{s.cubePprStampedeHoleSeq}</span>
    </div>
  );
}

export default function CubePprStampedePage() {
  return (
    <div id="cube-ppr-stampede-page" style={{ padding: 12 }}>
      <RigorousControls suite="cube-ppr-stampede" />
      <div>
        PPR Stampede Shell (1s TTL) Seq:{" "}
        <Suspense fallback={<span id="cube-ppr-stampede-shell-seq">...</span>}>
          <PprStampedeStaticShell />
        </Suspense>
      </div>
      <Suspense fallback={<div id="cube-ppr-stampede-fallback">Loading stampede hole...</div>}>
        <PprStampedeDynamicHole />
      </Suspense>
    </div>
  );
}
