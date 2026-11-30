import { Suspense } from "react";
import { headers } from "next/headers";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubePlugPageShellState } from "../../../next-cached-segments";

async function PlugPagePprHole() {
  const h = await headers();
  const tenant = h.get("x-cube-plugin-tenant") ?? "none";
  const trace = h.get("x-cube-trace-id") ?? "none";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-plug-page-hole">
      Plug Page Hole Seq: <span id="cube-plug-page-hole-seq">{s.cubePlugPageHoleSeq}</span> |
      Tenant: <span id="cube-plug-page-hole-tenant">{tenant}</span> | Trace:{" "}
      <span id="cube-plug-page-hole-trace">{trace}</span>
    </div>
  );
}

export default async function CubePluginCtxPage() {
  const s = await getCubePlugPageShellState();
  return (
    <div id="cube-plug-page" style={{ marginTop: 8 }}>
      <div>
        Plug Page Shell Seq: <span id="cube-plug-page-shell-seq">{s.cubePlugPageShellSeq}</span> |
        Shell Tenant: <span id="cube-plug-page-shell-tenant">none</span>
      </div>
      <Suspense fallback={<div>Loading Page plugin hole...</div>}>
        <PlugPagePprHole />
      </Suspense>
    </div>
  );
}
