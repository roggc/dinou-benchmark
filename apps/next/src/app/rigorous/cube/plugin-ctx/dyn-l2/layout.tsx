import { Suspense, type ReactNode } from "react";
import { headers } from "next/headers";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function readProxyTenant(): Promise<{ tenant: string; trace: string }> {
  const h = await headers();
  return {
    tenant: h.get("x-cube-plugin-tenant") ?? "none",
    trace: h.get("x-cube-trace-id") ?? "none",
  };
}

async function PlugDynL2SlotContent() {
  const { tenant, trace } = await readProxyTenant();
  const s = getRigorousState();
  return (
    <div id="cube-plug-l2-slot-box">
      Plug L2 DynSlot Seq: <span id="cube-plug-l2-slot-seq">{s.cubePlugDynL2SlotSeq}</span> |
      Tenant: <span id="cube-plug-l2-slot-tenant">{tenant}</span> | Trace:{" "}
      <span id="cube-plug-l2-slot-trace">{trace}</span>
    </div>
  );
}

async function PlugDynL2Inner({ children }: { children: ReactNode }) {
  const { tenant, trace } = await readProxyTenant();
  const s = getRigorousState();
  return (
    <div id="cube-plug-dyn-l2" style={{ border: "1px solid #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        Plug Dyn L2 Host Seq: <span id="cube-plug-l2-host-seq">{s.cubePlugDynL2HostSeq}</span> |
        Tenant: <span id="cube-plug-l2-host-tenant">{tenant}</span> | Trace:{" "}
        <span id="cube-plug-l2-host-trace">{trace}</span>
      </div>
      <PlugDynL2SlotContent />
      <div id="cube-plug-l2-outlet">{children}</div>
    </div>
  );
}

export default function CubePluginCtxDynL2Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div>Loading Dyn L2...</div>}>
      <PlugDynL2Inner>{children}</PlugDynL2Inner>
    </Suspense>
  );
}
