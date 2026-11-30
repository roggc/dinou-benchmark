import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import {
  getCubeRsmInnerState,
  getCubeRsmOuterState,
  getCubeRsmPageAShellState,
  getCubeRsmPageSharedTagState,
  getCubeRsmSharedCartState,
} from "../../../next-cached-segments";

async function RsmSharedCartSlot() {
  const s = await getCubeRsmSharedCartState();
  return (
    <div id="cube-rsm-cart-box">
      RSM Shared Cart: <span id="cube-rsm-cart-seq">{s.cubeRsmSharedCartSeq}</span>
    </div>
  );
}

async function RsmPageSharedTagSlot() {
  const s = await getCubeRsmPageSharedTagState();
  return (
    <div id="cube-rsm-page-shared-box">
      RSM Page Shared Tag Slot:{" "}
      <span id="cube-rsm-page-shared-seq">{s.cubeRsmPageSharedTagSeq}</span>
    </div>
  );
}

async function RsmInnerSlot() {
  const s = await getCubeRsmInnerState();
  return (
    <div id="cube-rsm-inner-box">
      RSM Inner: <span id="cube-rsm-inner-seq">{s.cubeRsmInnerSeq}</span>
    </div>
  );
}

async function RsmOuterSlot() {
  const s = await getCubeRsmOuterState();
  return (
    <div id="cube-rsm-outer-box" style={{ border: "1px dashed #2e7d32", padding: 6, marginTop: 6 }}>
      <div>
        RSM Outer: <span id="cube-rsm-outer-seq">{s.cubeRsmOuterSeq}</span>
      </div>
      <RsmInnerSlot />
    </div>
  );
}

async function RsmPprHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-rsm-hole">
      <div id="cube-rsm-nocache-box">
        RSM NoCache (0s): <span id="cube-rsm-nocache-seq">{s.cubeRsmNoCacheSeq}</span>
      </div>
    </div>
  );
}

export default async function CubeRefreshSlotMatrixPageA() {
  const s = await getCubeRsmPageAShellState();
  return (
    <div id="cube-rsm-page-a" style={{ marginTop: 8 }}>
      <div>
        RSM Page A Shell: <span id="cube-rsm-pagea-shell-seq">{s.cubeRsmPageAShellSeq}</span>
      </div>
      <RsmSharedCartSlot />
      <RsmPageSharedTagSlot />
      <RsmOuterSlot />
      <Suspense fallback={<div>Loading RSM hole...</div>}>
        <RsmPprHole />
      </Suspense>
    </div>
  );
}
