import type { Metadata } from "next";
import type { ReactNode } from "react";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import {
  getCubeMcL1ShellState,
  getCubeMcL1SlotState,
} from "../../next-cached-segments";
import layoutStyles from "./layout.module.css";
import slotStyles from "./slot.module.css";

export const metadata: Metadata = {
  title: null,
  description: null,
};

async function McL1SlotInner() {
  const s = await getCubeMcL1SlotState();
  const seq = s.cubeMcL1SlotSeq;
  const cls = seq % 2 === 0 ? slotStyles.slotEven : slotStyles.slotOdd;
  return (
    <>
      <meta name="x-cube-slot" content={`slot-v${seq}`} />
      <div id="cube-mc-l1-slot-box" className={cls} data-parity={seq % 2 === 0 ? "even" : "odd"}>
        MC L1 Slot Seq: <span id="cube-mc-l1-slot-seq">{seq}</span>
      </div>
    </>
  );
}

export default async function CubeMetaCssPprLayout({
  children,
}: {
  children: ReactNode;
}) {
  const s = await getCubeMcL1ShellState();
  return (
    <>
      <meta name="x-cube-l1" content={`l1-meta-v${s.cubeMcL1ShellSeq}`} />
      <section id="cube-mc-l1-shell" className={layoutStyles.l1Shell}>
        <RigorousControls
          suite="cube-meta-css-ppr"
          links={[
            ["/rigorous/cube/meta-css-ppr/dyn-l2/route-a", "MC Route A"],
            ["/rigorous/cube/meta-css-ppr/dyn-l2/route-b", "MC Route B"],
          ]}
        />
        <div>
          MC L1 Static PPR Shell (3600s) Seq:{" "}
          <span id="cube-mc-l1-shell-seq">{s.cubeMcL1ShellSeq}</span>
        </div>
        <McL1SlotInner />
        <RigorousClientProbe id="cube-mc-l1-probe" label="MC L1 Probe" />
        <div id="cube-mc-l1-outlet">{children}</div>
      </section>
    </>
  );
}
