import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import {
  getCubeTaPageShellState,
  getCubeTaPageShellSlotState,
  getCubeTaPageHoleSlotState,
} from "../../../../next-cached-segments";

async function TaPageShellSlotContent() {
  const s = await getCubeTaPageShellSlotState();
  return (
    <div id="cube-ta-page-shell-slot-box">
      TA Page Shell Slot (3600s) Seq:{" "}
      <span id="cube-ta-page-shell-slot-seq">{s.cubeTaPageShellSlotSeq}</span>
    </div>
  );
}

async function TaPageHoleSlotContent() {
  const s = await getCubeTaPageHoleSlotState();
  return (
    <div id="cube-ta-page-hole-slot-box">
      TA Page Hole Slot (3600s) Seq:{" "}
      <span id="cube-ta-page-hole-slot-seq">{s.cubeTaPageHoleSlotSeq}</span>
    </div>
  );
}

async function TaPageHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ta-page-hole">
      <div>
        TA Page Hole Host Seq:{" "}
        <span id="cube-ta-page-hole-host-seq">{s.cubeTaPageHoleHostSeq}</span>
      </div>
      <TaPageHoleSlotContent />
    </div>
  );
}

export default async function CubeTripleAsymPage() {
  const s = await getCubeTaPageShellState();
  return (
    <div id="cube-ta-page">
      <div>
        TA Page PPR Shell (3600s) Seq:{" "}
        <span id="cube-ta-page-shell-seq">{s.cubeTaPageShellSeq}</span>
      </div>
      <TaPageShellSlotContent />
      <Suspense fallback={<div>Loading TA page hole...</div>}>
        <TaPageHole />
      </Suspense>
    </div>
  );
}
