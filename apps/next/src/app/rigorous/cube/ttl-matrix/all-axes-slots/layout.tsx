import { Suspense, type ReactNode } from "react";
import { RigorousControls } from "../../../rigorous-controls";
import {
  getCubeTtlAllL1ShellState,
  getCubeTtlAllL1SlotState,
} from "../../../next-cached-segments";

async function TtlAllL1Slot() {
  const s = await getCubeTtlAllL1SlotState();
  return (
    <div id="cube-ttl-all-l1-slot-box">
      All-Axes L1 Slot (1s): <span id="cube-ttl-all-l1-slot-seq">{s.cubeTtlAllL1SlotSeq}</span>
    </div>
  );
}

export default async function CubeTtlAllL1Layout({ children }: { children: ReactNode }) {
  const s = await getCubeTtlAllL1ShellState();
  return (
    <section id="cube-ttl-all-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-83-ttl-all-axes" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          All-Axes L1 Shell (3600s):{" "}
          <span id="cube-ttl-all-l1-shell-seq">{s.cubeTtlAllL1ShellSeq}</span>
        </div>
        <Suspense fallback={<div id="cube-ttl-all-l1-slot-box">Loading L1 slot...</div>}>
          <TtlAllL1Slot />
        </Suspense>
        {children}
      </div>
    </section>
  );
}
