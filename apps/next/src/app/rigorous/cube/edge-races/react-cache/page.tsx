import { Suspense } from "react";
import { headers } from "next/headers";
import {
  getCubeErRcShellState,
  getCubeErRcSlotState,
} from "../../../next-cached-segments";
import { getErCachedViewer } from "../shared-rc-cache";

async function readTenant() {
  const h = await headers();
  return h.get("x-er-tenant") || "default";
}

async function ErRcHole1() {
  const viewer = await getErCachedViewer(await readTenant());
  return (
    <div id="cube-er-rc-hole1">
      Hole 1 tenant=<span id="cube-er-rc-hole1-tenant">{viewer.tenant}</span> | callId=
      <span id="cube-er-rc-hole1-call">{viewer.callId}</span>
    </div>
  );
}

async function ErRcHole2() {
  const viewer = await getErCachedViewer(await readTenant());
  return (
    <div id="cube-er-rc-hole2">
      Hole 2 tenant=<span id="cube-er-rc-hole2-tenant">{viewer.tenant}</span> | callId=
      <span id="cube-er-rc-hole2-call">{viewer.callId}</span>
    </div>
  );
}

async function ErRcSlotInner() {
  const s = await getCubeErRcSlotState();
  return (
    <div id="cube-er-rc-slot-box">
      ER RC Slot Seq: <span id="cube-er-rc-slot-seq">{s.cubeErPermSlotSeq}</span>
    </div>
  );
}

export default async function CubeErReactCachePage() {
  const s = await getCubeErRcShellState();
  return (
    <div id="cube-er-rc-page" style={{ border: "1px solid #059669", padding: 10 }}>
      <div>
        ER RC Static Shell (3600s) Seq:{" "}
        <span id="cube-er-rc-shell-seq">{s.cubeErPageShellSeq}</span>
      </div>
      <ErRcSlotInner />
      <Suspense fallback={<div>Loading RC Hole 1...</div>}>
        <ErRcHole1 />
      </Suspense>
      <Suspense fallback={<div>Loading RC Hole 2...</div>}>
        <ErRcHole2 />
      </Suspense>
    </div>
  );
}
