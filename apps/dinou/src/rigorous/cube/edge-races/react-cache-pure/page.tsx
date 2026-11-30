import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { getErCachedViewer } from "../shared-rc-cache";

function readTenant() {
  const ctx = getContext();
  const qTenant = typeof ctx?.req?.query?.tenant === "string" ? ctx.req.query.tenant : "";
  const hTenant = typeof ctx?.req?.headers?.["x-er-tenant"] === "string" ? ctx.req.headers["x-er-tenant"] : "";
  return qTenant || hTenant || "default";
}

async function ErRcPureHole1() {
  const viewer = await getErCachedViewer(readTenant());
  return (
    <div id="cube-er-rc-pure-hole1">
      Pure Hole 1 tenant=<span id="cube-er-rc-pure-hole1-tenant">{viewer.tenant}</span> | callId=
      <span id="cube-er-rc-pure-hole1-call">{viewer.callId}</span>
    </div>
  );
}

async function ErRcPureHole2() {
  const viewer = await getErCachedViewer(readTenant());
  return (
    <div id="cube-er-rc-pure-hole2">
      Pure Hole 2 tenant=<span id="cube-er-rc-pure-hole2-tenant">{viewer.tenant}</span> | callId=
      <span id="cube-er-rc-pure-hole2-call">{viewer.callId}</span>
    </div>
  );
}

export default function CubeErReactCachePurePage() {
  const s = getRigorousState();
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
