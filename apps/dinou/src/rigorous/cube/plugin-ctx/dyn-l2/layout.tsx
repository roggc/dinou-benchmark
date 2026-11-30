import type { ReactNode } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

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

function PlugDynL2SlotContent() {
  const s = getRigorousState();
  const { tenant, trace } = readPluginTenant();
  return (
    <div id="cube-plug-l2-slot-box">
      Plug L2 DynSlot Seq: <span id="cube-plug-l2-slot-seq">{s.cubePlugDynL2SlotSeq}</span> |
      Tenant: <span id="cube-plug-l2-slot-tenant">{tenant}</span> | Trace:{" "}
      <span id="cube-plug-l2-slot-trace">{trace}</span>
    </div>
  );
}

export default function CubePluginCtxDynL2Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  const { tenant, trace } = readPluginTenant();
  return (
    <div id="cube-plug-dyn-l2" style={{ border: "1px solid #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        Plug Dyn L2 Host Seq: <span id="cube-plug-l2-host-seq">{s.cubePlugDynL2HostSeq}</span> |
        Tenant: <span id="cube-plug-l2-host-tenant">{tenant}</span> | Trace:{" "}
        <span id="cube-plug-l2-host-trace">{trace}</span>
      </div>
      <DinouCacheSlot
        id="cube-plug-l2-dyn-slot"
        tags={["cube-plug-l2-dyn-slot-tag"]}
        revalidate={0}
      >
        <PlugDynL2SlotContent />
      </DinouCacheSlot>
      <div id="cube-plug-l2-outlet">{children}</div>
    </div>
  );
}
