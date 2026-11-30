import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import {
  getCubeErMultiPageShellState,
  getCubeErMultiSlotAState,
  getCubeErMultiSlotBState,
  getCubeErPermSlotState,
} from "../../../next-cached-segments";

async function ErSlotAInner() {
  const s = await getCubeErMultiSlotAState();
  return (
    <div id="cube-er-slot-a-box">
      ER Multi Slot A (3600s, shared tag) Seq:{" "}
      <span id="cube-er-slot-a-seq">{s.cubeErMultiSlotASeq}</span>
    </div>
  );
}

async function ErSlotBInner() {
  const s = await getCubeErMultiSlotBState();
  return (
    <div id="cube-er-slot-b-box">
      ER Multi Slot B (1s, shared tag) Seq:{" "}
      <span id="cube-er-slot-b-seq">{s.cubeErMultiSlotBSeq}</span>
    </div>
  );
}

async function ErPermSlotInner() {
  const s = await getCubeErPermSlotState();
  return (
    <div id="cube-er-perm-slot-box">
      ER Permanent Slot (revalidate=false) Seq:{" "}
      <span id="cube-er-perm-slot-seq">{s.cubeErPermSlotSeq}</span>
    </div>
  );
}

async function ErFracSlotInner() {
  await connection();
  const s = getRigorousState();
  return (
    <div id="cube-er-frac-slot-box">
      ER Fractional Slot (revalidate=0.5) Seq:{" "}
      <span id="cube-er-frac-slot-seq">{s.cubeErFracSlotSeq}</span>
    </div>
  );
}

async function ErNegSlotInner() {
  await connection();
  const s = getRigorousState();
  return (
    <div id="cube-er-neg-slot-box">
      ER Negative Slot (revalidate=-1) Seq:{" "}
      <span id="cube-er-neg-slot-seq">{s.cubeErNegSlotSeq}</span>
    </div>
  );
}

export default async function CubeEdgeRacesMultiSlotsPage() {
  const s = await getCubeErMultiPageShellState();
  return (
    <div id="cube-er-multi-page" style={{ border: "1px solid #0284c7", padding: 10 }}>
      <div>
        ER Multi Page Shell (3600s) Seq:{" "}
        <span id="cube-er-page-shell-seq">{s.cubeErPageShellSeq}</span>
      </div>
      <ErSlotAInner />
      <Suspense fallback={<div>Loading Slot B...</div>}>
        <ErSlotBInner />
      </Suspense>
      <ErPermSlotInner />
      <Suspense fallback={<div>Loading Frac Slot...</div>}>
        <ErFracSlotInner />
      </Suspense>
      <Suspense fallback={<div>Loading Neg Slot...</div>}>
        <ErNegSlotInner />
      </Suspense>
    </div>
  );
}
