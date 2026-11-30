import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function RsmSharedCartSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-rsm-cart-box">
      RSM Shared Cart: <span id="cube-rsm-cart-seq">{s.cubeRsmSharedCartSeq}</span>
    </div>
  );
}

function RsmPageSharedTagSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-rsm-page-shared-box">
      RSM Page Shared Tag Slot:{" "}
      <span id="cube-rsm-page-shared-seq">{s.cubeRsmPageSharedTagSeq}</span>
    </div>
  );
}

function RsmInnerSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-rsm-inner-box">
      RSM Inner: <span id="cube-rsm-inner-seq">{s.cubeRsmInnerSeq}</span>
    </div>
  );
}

function RsmOuterSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-rsm-outer-box" style={{ border: "1px dashed #2e7d32", padding: 6, marginTop: 6 }}>
      <div>
        RSM Outer: <span id="cube-rsm-outer-seq">{s.cubeRsmOuterSeq}</span>
      </div>
      <DinouCacheSlot id="cube-rsm-inner" tags={["rsm-inner-tag"]} revalidate={3600}>
        <RsmInnerSlot />
      </DinouCacheSlot>
    </div>
  );
}

function RsmNoCacheSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-rsm-nocache-box">
      RSM NoCache (0s): <span id="cube-rsm-nocache-seq">{s.cubeRsmNoCacheSeq}</span>
    </div>
  );
}

async function RsmPprHole() {
  const ctx = getContext();
  void ctx?.req?.query;
  await sleep(15);
  return (
    <div id="cube-rsm-hole">
      <DinouCacheSlot id="cube-rsm-nocache" tags={["rsm-nocache-tag"]} revalidate={0}>
        <RsmNoCacheSlot />
      </DinouCacheSlot>
    </div>
  );
}

export default function CubeRefreshSlotMatrixPageA() {
  const s = getRigorousState();
  return (
    <div id="cube-rsm-page-a" style={{ marginTop: 8 }}>
      <div>
        RSM Page A Shell: <span id="cube-rsm-pagea-shell-seq">{s.cubeRsmPageAShellSeq}</span>
      </div>
      <DinouCacheSlot id="cube-rsm-shared-cart" tags={["rsm-cart-tag"]} revalidate={3600}>
        <RsmSharedCartSlot />
      </DinouCacheSlot>
      <DinouCacheSlot id="cube-rsm-page-shared-tag" tags={["rsm-shared"]} revalidate={3600}>
        <RsmPageSharedTagSlot />
      </DinouCacheSlot>
      <DinouCacheSlot id="cube-rsm-outer" tags={["rsm-outer-tag"]} revalidate={3600}>
        <RsmOuterSlot />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading RSM hole...</div>}>
        <RsmPprHole />
      </Suspense>
    </div>
  );
}
