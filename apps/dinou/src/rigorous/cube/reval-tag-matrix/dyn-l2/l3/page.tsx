import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function TmPageSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-tm-page-slot-box">
      TM Page Slot: <span id="cube-tm-page-slot-seq">{s.cubeTmPageSlotSeq}</span>
    </div>
  );
}

function TmHoleSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-tm-hole-slot-box">
      TM Hole Slot: <span id="cube-tm-hole-slot-seq">{s.cubeTmPageHoleSlotSeq}</span>
    </div>
  );
}

async function TmPprHole() {
  const ctx = getContext();
  void ctx?.req?.query;
  await sleep(15);
  return (
    <div id="cube-tm-hole">
      <DinouCacheSlot
        id="cube-tm-hole-slot"
        tags={["cube-tm-shared-all", "cube-tm-hole-only"]}
        revalidate={3600}
      >
        <TmHoleSlot />
      </DinouCacheSlot>
    </div>
  );
}

function TmPartialA() {
  const s = getRigorousState();
  return (
    <div id="cube-tm-partial-a-box">
      TM Partial A: <span id="cube-tm-partial-a-seq">{s.cubeTmPartialASeq}</span>
    </div>
  );
}

function TmPartialB() {
  const s = getRigorousState();
  if (s.cubeTmPartialBThrow) {
    throw new Error("TM_PARTIAL_B_BOOM");
  }
  return (
    <div id="cube-tm-partial-b-box">
      TM Partial B: <span id="cube-tm-partial-b-seq">{s.cubeTmPartialBSeq}</span>
    </div>
  );
}

export default function CubeRevalTagMatrixPage() {
  const s = getRigorousState();
  return (
    <div id="cube-tm-page" style={{ marginTop: 8 }}>
      <div>
        TM Page Shell: <span id="cube-tm-page-shell-seq">{s.cubeTmPageShellSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-tm-page-slot"
        tags={["cube-tm-shared-all", "cube-tm-page-only"]}
        revalidate={3600}
      >
        <TmPageSlot />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading TM PPR hole...</div>}>
        <TmPprHole />
      </Suspense>
      <DinouCacheSlot
        id="cube-tm-partial-a"
        tags={["cube-tm-partial-fail"]}
        revalidate={3600}
      >
        <TmPartialA />
      </DinouCacheSlot>
      <DinouCacheSlot
        id="cube-tm-partial-b"
        tags={["cube-tm-partial-fail"]}
        revalidate={3600}
      >
        <TmPartialB />
      </DinouCacheSlot>
    </div>
  );
}
