import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function readPluginTenant(): { tenant: string; trace: string } {
  const ctx = getContext() as unknown as {
    cubePluginTenant?: string;
    req?: { cubeTraceId?: string };
  } | null;
  return {
    tenant: ctx?.cubePluginTenant ?? "none",
    trace: ctx?.req?.cubeTraceId ?? "none",
  };
}

async function PlugPagePprHole() {
  const ctx = getContext();
  void ctx?.req?.headers;
  await sleep(15);
  const s = getRigorousState();
  const { tenant, trace } = readPluginTenant();
  return (
    <div id="cube-plug-page-hole">
      Plug Page Hole Seq: <span id="cube-plug-page-hole-seq">{s.cubePlugPageHoleSeq}</span> |
      Tenant: <span id="cube-plug-page-hole-tenant">{tenant}</span> | Trace:{" "}
      <span id="cube-plug-page-hole-trace">{trace}</span>
    </div>
  );
}

export default function CubePluginCtxPage() {
  const s = getRigorousState();
  const shellTenant = readPluginTenant().tenant;
  return (
    <div id="cube-plug-page" style={{ marginTop: 8 }}>
      <div>
        Plug Page Shell Seq: <span id="cube-plug-page-shell-seq">{s.cubePlugPageShellSeq}</span> |
        Shell Tenant: <span id="cube-plug-page-shell-tenant">{shellTenant}</span>
      </div>
      <Suspense fallback={<div>Loading Page plugin hole...</div>}>
        <PlugPagePprHole />
      </Suspense>
    </div>
  );
}
