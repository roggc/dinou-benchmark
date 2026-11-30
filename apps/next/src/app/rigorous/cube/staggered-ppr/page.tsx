import { Suspense } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import {
  getCubeStagPageShellState,
  getCubeStagShellSlotState,
  getCubeStagSlowSlotState,
} from "../../next-cached-segments";

async function StagShellSlotContent() {
  const s = await getCubeStagShellSlotState();
  return (
    <div id="cube-stag-shell-slot-box">
      Stag Shell Slot Seq:{" "}
      <span id="cube-stag-shell-slot-seq">{s.cubeStagShellSlotSeq}</span>
    </div>
  );
}

async function StagSlowInnerSlotContent() {
  const s = await getCubeStagSlowSlotState();
  return (
    <div id="cube-stag-slow-slot-box">
      Stag Slow Inner Slot Seq:{" "}
      <span id="cube-stag-slow-slot-seq">{s.cubeStagSlowSlotSeq}</span>
    </div>
  );
}

async function StagFastHoleA({
  searchParams,
}: {
  searchParams: Promise<{ stream?: string }>;
}) {
  const sp = await searchParams;
  const tag = typeof sp.stream === "string" && sp.stream ? sp.stream : "base";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="stag-hole-a" style={{ marginTop: 6 }}>
      Fast Hole A Seq: <span id="cube-stag-fast-seq">{s.cubeStagFastHoleSeq}</span> | stream:{" "}
      <span id="cube-stag-fast-stream">{tag}</span>
    </div>
  );
}

async function StagSlowHoleB({
  searchParams,
}: {
  searchParams: Promise<{ stream?: string }>;
}) {
  const sp = await searchParams;
  const tag = typeof sp.stream === "string" && sp.stream ? sp.stream : "base";
  const delay = Math.max(50, getRigorousState().cubeStagSlowDelayMs || 450);
  await sleep(delay);
  const s = getRigorousState();
  return (
    <div id="stag-hole-b" style={{ marginTop: 6, border: "1px dashed #6a1b9a", padding: 6 }}>
      <div>
        Slow Hole B Seq: <span id="cube-stag-slow-seq">{s.cubeStagSlowHoleSeq}</span> | stream:{" "}
        <span id="cube-stag-slow-stream">{tag}</span>
      </div>
      <StagSlowInnerSlotContent />
    </div>
  );
}

export default async function CubeStaggeredPprPage({
  searchParams,
}: {
  searchParams: Promise<{ stream?: string }>;
}) {
  const s = await getCubeStagPageShellState();
  return (
    <div id="cube-stag-page" style={{ marginTop: 8 }}>
      <div>
        Staggered Page Shell Seq:{" "}
        <span id="cube-stag-page-shell-seq">{s.cubeStagPageShellSeq}</span>
      </div>
      <StagShellSlotContent />
      <Suspense fallback={<div id="stag-hole-a-fb">Loading Fast Hole A...</div>}>
        <StagFastHoleA searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<div id="stag-hole-b-fb">Loading Slow Hole B...</div>}>
        <StagSlowHoleB searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
