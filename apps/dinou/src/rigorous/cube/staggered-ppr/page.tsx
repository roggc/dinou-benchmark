import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function StagShellSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-stag-shell-slot-box">
      Stag Shell Slot Seq:{" "}
      <span id="cube-stag-shell-slot-seq">{s.cubeStagShellSlotSeq}</span>
    </div>
  );
}

function StagSlowInnerSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-stag-slow-slot-box">
      Stag Slow Inner Slot Seq:{" "}
      <span id="cube-stag-slow-slot-seq">{s.cubeStagSlowSlotSeq}</span>
    </div>
  );
}

async function StagFastHoleA() {
  const ctx = getContext();
  const rawStream = ctx?.req?.query?.stream;
  const tag = typeof rawStream === "string" && rawStream ? rawStream : "base";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="stag-hole-a" style={{ marginTop: 6 }}>
      Fast Hole A Seq: <span id="cube-stag-fast-seq">{s.cubeStagFastHoleSeq}</span> | stream:{" "}
      <span id="cube-stag-fast-stream">{tag}</span>
    </div>
  );
}

async function StagSlowHoleB() {
  const ctx = getContext();
  const rawStream = ctx?.req?.query?.stream;
  const tag = typeof rawStream === "string" && rawStream ? rawStream : "base";
  const delay = Math.max(50, getRigorousState().cubeStagSlowDelayMs || 450);
  await sleep(delay);
  const s = getRigorousState();
  return (
    <div id="stag-hole-b" style={{ marginTop: 6, border: "1px dashed #6a1b9a", padding: 6 }}>
      <div>
        Slow Hole B Seq: <span id="cube-stag-slow-seq">{s.cubeStagSlowHoleSeq}</span> | stream:{" "}
        <span id="cube-stag-slow-stream">{tag}</span>
      </div>
      <DinouCacheSlot
        id="cube-stag-slow-slot"
        tags={["cube-stag-slow-slot-tag"]}
        revalidate={3600}
      >
        <StagSlowInnerSlotContent />
      </DinouCacheSlot>
    </div>
  );
}

export default function CubeStaggeredPprPage() {
  const s = getRigorousState();
  return (
    <div id="cube-stag-page" style={{ marginTop: 8 }}>
      <div>
        Staggered Page Shell Seq:{" "}
        <span id="cube-stag-page-shell-seq">{s.cubeStagPageShellSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-stag-shell-slot"
        tags={["cube-stag-shell-slot-tag"]}
        revalidate={3600}
      >
        <StagShellSlotContent />
      </DinouCacheSlot>
      <Suspense fallback={<div id="stag-hole-a-fb">Loading Fast Hole A...</div>}>
        <StagFastHoleA />
      </Suspense>
      <Suspense fallback={<div id="stag-hole-b-fb">Loading Slow Hole B...</div>}>
        <StagSlowHoleB />
      </Suspense>
    </div>
  );
}
