import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { getErCachedViewer } from "../shared-rc-cache";

function readTenant() {
  const ctx = getContext();
  const qTenant = typeof ctx?.req?.query?.tenant === "string" ? ctx.req.query.tenant : "";
  const hTenant = typeof ctx?.req?.headers?.["x-er-tenant"] === "string" ? ctx.req.headers["x-er-tenant"] : "";
  return qTenant || hTenant || "default";
}

async function ErRcHole1() {
  const viewer = await getErCachedViewer(readTenant());
  return (
    <div id="cube-er-rc-hole1">
      Hole 1 tenant=<span id="cube-er-rc-hole1-tenant">{viewer.tenant}</span> | callId=
      <span id="cube-er-rc-hole1-call">{viewer.callId}</span>
    </div>
  );
}

async function ErRcHole2() {
  const viewer = await getErCachedViewer(readTenant());
  return (
    <div id="cube-er-rc-hole2">
      Hole 2 tenant=<span id="cube-er-rc-hole2-tenant">{viewer.tenant}</span> | callId=
      <span id="cube-er-rc-hole2-call">{viewer.callId}</span>
    </div>
  );
}

async function ErRcSlotInner() {
  const s = getRigorousState();
  return (
    <div id="cube-er-rc-slot-box">
      ER RC Slot Seq: <span id="cube-er-rc-slot-seq">{s.cubeErPermSlotSeq}</span>
    </div>
  );
}

export default function CubeErReactCachePage() {
  const s = getRigorousState();
  return (
    <div id="cube-er-rc-page" style={{ border: "1px solid #059669", padding: 10 }}>
      <div>
        ER RC Static Shell (3600s) Seq:{" "}
        <span id="cube-er-rc-shell-seq">{s.cubeErPageShellSeq}</span>
      </div>
      <DinouCacheSlot id="cube-er-rc-slot" tags={["er-rc-slot-tag"]} revalidate={3600}>
        <ErRcSlotInner />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading RC Hole 1...</div>}>
        <ErRcHole1 />
      </Suspense>
      <Suspense fallback={<div>Loading RC Hole 2...</div>}>
        <ErRcHole2 />
      </Suspense>
    </div>
  );
}
