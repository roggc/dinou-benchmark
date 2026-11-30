import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeGrpAlphaShellState, getCubeGrpAlphaSlotState } from "../../../next-cached-segments";
import { QueryParamSpan } from "../../query-param-span";

async function AlphaSlotContent() {
  const s = await getCubeGrpAlphaSlotState();
  return (
    <div id="cube-grp-alpha-slot-box">
      Alpha Slot Seq: <span id="cube-grp-alpha-slot-seq">{s.cubeGrpAlphaSlotSeq}</span>
    </div>
  );
}

async function AlphaHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-grp-alpha-hole">
      Alpha Hole Seq: <span id="cube-grp-alpha-hole-seq">{s.cubeGrpAlphaHoleSeq}</span> | v:{" "}
      <QueryParamSpan id="cube-grp-alpha-hole-v" name="v" fallback="0" />
    </div>
  );
}

export default async function CubeGroupAlphaLayout({ children }: { children: ReactNode }) {
  const s = await getCubeGrpAlphaShellState();
  return (
    <div
      id="cube-grp-alpha"
      data-group="alpha"
      style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}
    >
      <div>
        Group Alpha Shell Seq: <span id="cube-grp-alpha-shell-seq">{s.cubeGrpAlphaShellSeq}</span>
      </div>
      <AlphaSlotContent />
      <Suspense fallback={<div>Loading alpha hole...</div>}>
        <AlphaHole />
      </Suspense>
      <div id="cube-grp-alpha-outlet">{children}</div>
    </div>
  );
}
