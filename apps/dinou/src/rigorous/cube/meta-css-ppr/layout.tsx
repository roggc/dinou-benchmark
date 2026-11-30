import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import layoutStyles from "./layout.module.css";
import slotStyles from "./slot.module.css";

async function McL1SlotInner() {
  const s = getRigorousState();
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

export default function CubeMetaCssPprLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="stylesheet" href="/global.css" />
        <link rel="stylesheet" href="/styles.css" />
      </head>
      <body>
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
          <DinouCacheSlot id="cube-mc-l1-slot" tags={["mc-l1-slot"]} revalidate={3600}>
            <McL1SlotInner />
          </DinouCacheSlot>
          <RigorousClientProbe id="cube-mc-l1-probe" label="MC L1 Probe" />
          <div id="cube-mc-l1-outlet">{children}</div>
        </section>
      </body>
    </html>
  );
}
