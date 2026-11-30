import { Suspense, type ReactNode } from "react";
import {
  getCubeTtlAllL3ShellState,
  getCubeTtlAllL3SlotState,
} from "../../../../../next-cached-segments";

async function TtlAllL3Slot() {
  const s = await getCubeTtlAllL3SlotState();
  return (
    <div id="cube-ttl-all-l3-slot-box">
      All-Axes L3 Slot (1s): <span id="cube-ttl-all-l3-slot-seq">{s.cubeTtlAllL3SlotSeq}</span>
    </div>
  );
}

export default async function CubeTtlAllL3Layout({ children }: { children: ReactNode }) {
  const s = await getCubeTtlAllL3ShellState();
  return (
    <div id="cube-ttl-all-l3" style={{ border: "1px solid #2e7d32", padding: 8, marginTop: 6 }}>
      <div>
        All-Axes L3 Shell (3600s):{" "}
        <span id="cube-ttl-all-l3-shell-seq">{s.cubeTtlAllL3ShellSeq}</span>
      </div>
      <Suspense fallback={<div id="cube-ttl-all-l3-slot-box">Loading L3 slot...</div>}>
        <TtlAllL3Slot />
      </Suspense>
      {children}
    </div>
  );
}
