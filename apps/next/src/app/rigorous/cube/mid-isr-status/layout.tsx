import type { ReactNode } from "react";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import {
  getCubeMisL1ShellState,
  getCubeMisL1SlotState,
} from "../../next-cached-segments";

async function MisL1SlotInner() {
  const s = await getCubeMisL1SlotState();
  return (
    <div id="cube-mis-l1-slot-body">
      MIS L1 Slot Seq: <span id="cube-mis-l1-slot-seq">{s.cubeMisL1SlotSeq}</span>
    </div>
  );
}

export default async function CubeMidIsrStatusLayout({
  children,
}: {
  children: ReactNode;
}) {
  const s = await getCubeMisL1ShellState();
  return (
    <section
      id="cube-mis-l1-layout"
      style={{ border: "2px solid #0284c7", padding: 14, borderRadius: 8 }}
    >
      <RigorousControls
        suite="cube-mid-isr-status"
        links={[
          ["/rigorous/cube/mid-isr-status/to-not-found/promo-2026", "MIS NotFound"],
          ["/rigorous/cube/mid-isr-status/to-not-found-ttl/flash-sale", "MIS NotFound TTL"],
          ["/rigorous/cube/mid-isr-status/to-gone-410", "MIS Gone 410"],
          ["/rigorous/cube/mid-isr-status/to-redirect", "MIS Redirect"],
          ["/rigorous/cube/mid-isr-status/target", "MIS Target"],
        ]}
      />
      <div>
        MIS L1 Static PPR Shell (3600s) Seq:{" "}
        <span id="cube-mis-l1-shell-seq">{s.cubeMisL1ShellSeq}</span>
      </div>
      <MisL1SlotInner />
      <RigorousClientProbe id="cube-mis-l1-probe" label="MIS L1 Probe" />
      <div id="cube-mis-l1-outlet" style={{ marginTop: 10 }}>
        {children}
      </div>
    </section>
  );
}
