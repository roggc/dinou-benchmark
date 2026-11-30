import { Suspense, type ReactNode } from "react";
import { getContext, Link } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";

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

function PlugL1DynSlotContent() {
  const s = getRigorousState();
  const { tenant, trace } = readPluginTenant();
  return (
    <div id="cube-plug-l1-slot-box">
      Plug L1 DynSlot Seq: <span id="cube-plug-l1-slot-seq">{s.cubePlugL1SlotSeq}</span> | Tenant:{" "}
      <span id="cube-plug-l1-slot-tenant">{tenant}</span> | Trace:{" "}
      <span id="cube-plug-l1-slot-trace">{trace}</span>
    </div>
  );
}

async function PlugL1DynSlotHost() {
  const ctx = getContext();
  void ctx?.req?.headers;
  return (
    <DinouCacheSlot
      id="cube-plug-l1-dyn-slot"
      tags={["cube-plug-l1-dyn-slot-tag"]}
      revalidate={0}
    >
      <PlugL1DynSlotContent />
    </DinouCacheSlot>
  );
}

async function PlugL1PprHole() {
  const ctx = getContext();
  void ctx?.req?.headers;
  await sleep(15);
  const s = getRigorousState();
  const { tenant, trace } = readPluginTenant();
  return (
    <div id="cube-plug-l1-hole">
      Plug L1 Hole Seq: <span id="cube-plug-l1-hole-seq">{s.cubePlugL1HoleSeq}</span> | Tenant:{" "}
      <span id="cube-plug-l1-hole-tenant">{tenant}</span> | Trace:{" "}
      <span id="cube-plug-l1-hole-trace">{trace}</span>
    </div>
  );
}

export default function CubePluginCtxL1Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  const shellTenant = readPluginTenant().tenant;
  return (
    <section id="cube-plug-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-70-plugin-ctx" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          Plug L1 Shell Seq: <span id="cube-plug-l1-shell-seq">{s.cubePlugL1ShellSeq}</span> | Shell
          Tenant: <span id="cube-plug-l1-shell-tenant">{shellTenant}</span>
        </div>
        <RigorousClientProbe id="plug-l1" label="Plugin Ctx L1" />
        <nav style={{ display: "flex", gap: 12, marginTop: 8 }}>
          <Link id="link-plug-hub" href="/rigorous/cube/plugin-ctx">
            Hub
          </Link>
          <Link id="link-plug-dyn-l2" href="/rigorous/cube/plugin-ctx/dyn-l2">
            Asym Dyn L2
          </Link>
        </nav>
        <Suspense fallback={<div>Loading L1 dyn slot...</div>}>
          <PlugL1DynSlotHost />
        </Suspense>
        <Suspense fallback={<div>Loading L1 plugin hole...</div>}>
          <PlugL1PprHole />
        </Suspense>
        <div id="cube-plug-l1-outlet">{children}</div>
      </div>
    </section>
  );
}
