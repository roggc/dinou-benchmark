import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../rigorous-controls";
import { getCubePprStampedeShellState } from "../../next-cached-segments";

async function PprStampedeDynamicHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ppr-stampede-hole">
      Stampede Hole Seq: <span id="cube-ppr-stampede-hole-seq">{s.cubePprStampedeHoleSeq}</span>
    </div>
  );
}

async function PprStampedeShellInner() {
  const s = await getCubePprStampedeShellState();
  return (
    <div id="cube-ppr-stampede-page" style={{ padding: 12 }}>
      <RigorousControls suite="cube-ppr-stampede" />
      <div>
        PPR Stampede Shell (1s TTL) Seq:{" "}
        <span id="cube-ppr-stampede-shell-seq">{s.cubePprStampedeShellSeq}</span>
      </div>
      <Suspense fallback={<div id="cube-ppr-stampede-fallback">Loading stampede hole...</div>}>
        <PprStampedeDynamicHole />
      </Suspense>
    </div>
  );
}

export default function CubePprStampedePage() {
  return (
    <Suspense fallback={null}>
      <PprStampedeShellInner />
    </Suspense>
  );
}
