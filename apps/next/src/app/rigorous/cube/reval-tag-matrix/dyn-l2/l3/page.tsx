import { Suspense } from "react";
import { connection } from "next/server";
import { sleep } from "@/shared/lib/data";
import { RigorousHoleErrorBoundary } from "@/shared/components/rigorous-ui";
import {
  getCubeTmHoleSlotState,
  getCubeTmPageShellState,
  getCubeTmPageSlotState,
  getCubeTmPartialAState,
  getCubeTmPartialBState,
} from "../../../../next-cached-segments";

async function TmPageSlot() {
  const s = await getCubeTmPageSlotState();
  return (
    <div id="cube-tm-page-slot-box">
      TM Page Slot: <span id="cube-tm-page-slot-seq">{s.cubeTmPageSlotSeq}</span>
    </div>
  );
}

async function TmHoleSlot() {
  const s = await getCubeTmHoleSlotState();
  return (
    <div id="cube-tm-hole-slot-box">
      TM Hole Slot: <span id="cube-tm-hole-slot-seq">{s.cubeTmPageHoleSlotSeq}</span>
    </div>
  );
}

async function TmPprHole() {
  await connection();
  await sleep(15);
  return (
    <div id="cube-tm-hole">
      <TmHoleSlot />
    </div>
  );
}

async function TmPartialA() {
  const s = await getCubeTmPartialAState();
  return (
    <div id="cube-tm-partial-a-box">
      TM Partial A: <span id="cube-tm-partial-a-seq">{s.cubeTmPartialASeq}</span>
    </div>
  );
}

async function TmPartialB() {
  const s = await getCubeTmPartialBState();
  return (
    <div id="cube-tm-partial-b-box">
      TM Partial B: <span id="cube-tm-partial-b-seq">{s.cubeTmPartialBSeq}</span>
    </div>
  );
}

export default async function CubeRevalTagMatrixPage() {
  const s = await getCubeTmPageShellState();
  return (
    <div id="cube-tm-page" style={{ marginTop: 8 }}>
      <div>
        TM Page Shell: <span id="cube-tm-page-shell-seq">{s.cubeTmPageShellSeq}</span>
      </div>
      <TmPageSlot />
      <Suspense fallback={<div>Loading TM PPR hole...</div>}>
        <TmPprHole />
      </Suspense>
      <TmPartialA />
      <RigorousHoleErrorBoundary id="cube-tm-partial-b-err">
        <Suspense fallback={null}>
          <TmPartialB />
        </Suspense>
      </RigorousHoleErrorBoundary>
    </div>
  );
}
