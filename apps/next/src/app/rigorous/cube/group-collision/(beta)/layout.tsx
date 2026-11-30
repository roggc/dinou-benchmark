import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeGrpBetaShellState, getCubeGrpBetaSlotState } from "../../../next-cached-segments";
import { QueryParamSpan } from "../../query-param-span";

async function BetaSlotContent() {
  const s = await getCubeGrpBetaSlotState();
  return (
    <div id="cube-grp-beta-slot-box">
      Beta Slot Seq: <span id="cube-grp-beta-slot-seq">{s.cubeGrpBetaSlotSeq}</span>
    </div>
  );
}

async function BetaHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-grp-beta-hole">
      Beta Hole Seq: <span id="cube-grp-beta-hole-seq">{s.cubeGrpBetaHoleSeq}</span> | v:{" "}
      <QueryParamSpan id="cube-grp-beta-hole-v" name="v" fallback="0" />
    </div>
  );
}

export default async function CubeGroupBetaLayout({ children }: { children: ReactNode }) {
  const s = await getCubeGrpBetaShellState();
  return (
    <div
      id="cube-grp-beta"
      data-group="beta"
      style={{ border: "1px solid #ef6c00", padding: 10, marginTop: 8 }}
    >
      <div>
        Group Beta Shell Seq: <span id="cube-grp-beta-shell-seq">{s.cubeGrpBetaShellSeq}</span>
      </div>
      <BetaSlotContent />
      <Suspense fallback={<div>Loading beta hole...</div>}>
        <BetaHole />
      </Suspense>
      <div id="cube-grp-beta-outlet">{children}</div>
    </div>
  );
}
