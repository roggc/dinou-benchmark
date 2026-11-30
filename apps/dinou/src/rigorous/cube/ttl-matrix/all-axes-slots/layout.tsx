import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../rigorous-controls";

function TtlAllL1Slot() {
  const s = getRigorousState();
  return (
    <div id="cube-ttl-all-l1-slot-box">
      All-Axes L1 Slot (1s): <span id="cube-ttl-all-l1-slot-seq">{s.cubeTtlAllL1SlotSeq}</span>
    </div>
  );
}

export default function CubeTtlAllL1Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <section id="cube-ttl-all-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-83-ttl-all-axes" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          All-Axes L1 Shell (3600s):{" "}
          <span id="cube-ttl-all-l1-shell-seq">{s.cubeTtlAllL1ShellSeq}</span>
        </div>
        <DinouCacheSlot id="cube-ttl-all-l1-slot" tags={["cube-ttl-all-l1-slot-tag"]} revalidate={1}>
          <TtlAllL1Slot />
        </DinouCacheSlot>
        {children}
      </div>
    </section>
  );
}
