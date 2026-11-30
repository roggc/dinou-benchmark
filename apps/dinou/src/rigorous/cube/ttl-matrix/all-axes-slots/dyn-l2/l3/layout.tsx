import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

function TtlAllL3Slot() {
  const s = getRigorousState();
  return (
    <div id="cube-ttl-all-l3-slot-box">
      All-Axes L3 Slot (1s): <span id="cube-ttl-all-l3-slot-seq">{s.cubeTtlAllL3SlotSeq}</span>
    </div>
  );
}

export default function CubeTtlAllL3Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-ttl-all-l3" style={{ border: "1px solid #2e7d32", padding: 8, marginTop: 6 }}>
      <div>
        All-Axes L3 Shell (3600s):{" "}
        <span id="cube-ttl-all-l3-shell-seq">{s.cubeTtlAllL3ShellSeq}</span>
      </div>
      <DinouCacheSlot id="cube-ttl-all-l3-slot" tags={["cube-ttl-all-l3-slot-tag"]} revalidate={1}>
        <TtlAllL3Slot />
      </DinouCacheSlot>
      {children}
    </div>
  );
}
