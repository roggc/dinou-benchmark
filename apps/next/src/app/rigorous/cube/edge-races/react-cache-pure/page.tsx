import { Suspense } from "react";
import { headers } from "next/headers";
import { getCubeErRcPureShellState } from "../../../next-cached-segments";
import { getErCachedViewer } from "../shared-rc-cache";

async function readTenant() {
  const h = await headers();
  return h.get("x-er-tenant") || "default";
}

async function ErRcPureHole1() {
  const viewer = await getErCachedViewer(await readTenant());
  return (
    <div id="cube-er-rc-pure-hole1">
      Pure Hole 1 tenant=<span id="cube-er-rc-pure-hole1-tenant">{viewer.tenant}</span> | callId=
      <span id="cube-er-rc-pure-hole1-call">{viewer.callId}</span>
    </div>
  );
}

async function ErRcPureHole2() {
  const viewer = await getErCachedViewer(await readTenant());
  return (
    <div id="cube-er-rc-pure-hole2">
      Pure Hole 2 tenant=<span id="cube-er-rc-pure-hole2-tenant">{viewer.tenant}</span> | callId=
      <span id="cube-er-rc-pure-hole2-call">{viewer.callId}</span>
    </div>
  );
}

export default async function CubeErReactCachePurePage() {
  const s = await getCubeErRcPureShellState();
  return (
    <div id="cube-er-rc-pure-page" style={{ border: "1px solid #0284c7", padding: 10 }}>
      <div>
        ER RC Pure PPR Shell (3600s) Seq:{" "}
        <span id="cube-er-rc-pure-shell-seq">{s.cubeErPageShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading Pure RC Hole 1...</div>}>
        <ErRcPureHole1 />
      </Suspense>
      <Suspense fallback={<div>Loading Pure RC Hole 2...</div>}>
        <ErRcPureHole2 />
      </Suspense>
    </div>
  );
}
