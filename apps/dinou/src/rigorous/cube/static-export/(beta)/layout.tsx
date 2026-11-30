import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

function SeBetaSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-se-beta-slot-box">
      Beta Export Slot: <span id="cube-se-beta-slot-seq">{s.cubeSeBetaSlotSeq}</span>
    </div>
  );
}

export default function CubeStaticExportBetaLayout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-se-beta" data-se-group="beta" style={{ border: "1px solid #ef6c00", padding: 8, marginTop: 8 }}>
      <div>Static Export Group Beta Layout</div>
      <DinouCacheSlot id="cube-se-beta-slot" tags={["cube-se-beta-slot-tag"]} revalidate={3600}>
        <SeBetaSlot />
      </DinouCacheSlot>
      {children}
    </div>
  );
}
