import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import {
  getCubeMcPageSlotState,
  getCubeMcRouteAShellState,
} from "../../../../next-cached-segments";
import routeAStyles from "./route-a.module.css";
import slotStyles from "../../slot.module.css";

async function McPageSlotInner() {
  const s = await getCubeMcPageSlotState();
  const seq = s.cubeMcRouteAPageSlotSeq;
  const cls = seq % 2 === 0 ? slotStyles.pageSlotEven : slotStyles.pageSlotOdd;
  return (
    <>
      <meta name="x-cube-page-slot" content={`page-slot-v${seq}`} />
      <div
        id="cube-mc-page-slot-box"
        className={cls}
        data-parity={seq % 2 === 0 ? "even" : "odd"}
      >
        MC Page Slot Seq: <span id="cube-mc-page-slot-seq">{seq}</span>
      </div>
    </>
  );
}

async function McRouteAHole() {
  await connection();
  await sleep(10);
  const s = getRigorousState();
  return (
    <>
      <meta name="x-cube-hole" content={`hole-a-v${s.cubeMcRouteAHoleSeq}`} />
      <div id="cube-mc-route-a-hole" className={routeAStyles.routeAHole}>
        <div>
          MC Route A PPR Hole (a-live) Seq:{" "}
          <span id="cube-mc-route-a-hole-seq">{s.cubeMcRouteAHoleSeq}</span>
        </div>
        <McPageSlotInner />
      </div>
    </>
  );
}

export default async function CubeMetaCssRouteAPage() {
  const s = await getCubeMcRouteAShellState();
  const seq = s.cubeMcRouteAShellSeq;
  return (
    <>
      <title>{`Cube Route A v${seq}`}</title>
      <meta name="description" content={`Desc A v${seq}`} />
      <link rel="canonical" href="https://example.test/rigorous/cube/meta-css-ppr/route-a" />
      <div id="cube-mc-route-a-shell" className={routeAStyles.routeAShell}>
        <h3>Meta+CSS PPR Route A</h3>
        <div>
          MC Route A Static PPR Shell (3600s) Seq:{" "}
          <span id="cube-mc-route-a-shell-seq">{seq}</span>
        </div>
        <Suspense fallback={<div id="cube-mc-route-a-fallback">Loading Route A hole...</div>}>
          <McRouteAHole />
        </Suspense>
      </div>
    </>
  );
}
