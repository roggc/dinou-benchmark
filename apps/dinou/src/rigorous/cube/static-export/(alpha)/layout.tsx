import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

function SeAlphaSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-se-alpha-slot-box">
      Alpha Export Slot: <span id="cube-se-alpha-slot-seq">{s.cubeSeAlphaSlotSeq}</span>
    </div>
  );
}

export default function CubeStaticExportAlphaLayout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-se-alpha" data-se-group="alpha" style={{ border: "1px solid #2e7d32", padding: 8, marginTop: 8 }}>
      <div>Static Export Group Alpha Layout</div>
      <DinouCacheSlot id="cube-se-alpha-slot" tags={["cube-se-alpha-slot-tag"]} revalidate={3600}>
        <SeAlphaSlot />
      </DinouCacheSlot>
      {children}
    </div>
  );
}
