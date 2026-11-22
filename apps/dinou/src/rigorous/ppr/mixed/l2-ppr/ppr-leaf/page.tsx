import { Suspense } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "../../../../../shared/lib/rigorous-state";
import { sleep } from "../../../../../shared/lib/data";

async function PprMixedLeafDynamicHole() {
  const ctx = getContext();
  const rawMode = ctx?.req?.query?.mode;
  const mode = typeof rawMode === "string" && rawMode ? rawMode : "default";
  await sleep(20);
  const s = getRigorousState();
  return (
    <div id="ppr-mixed-leaf-hole">
      Leaf PPR Hole Seq: <strong id="ppr-mixed-leaf-hole-seq">{s.pprMixedLeafHoleSeq}</strong> | Mode:{" "}
      <span id="ppr-mixed-leaf-hole-mode">{mode}</span>
    </div>
  );
}

export default function PprMixedPprLeafPage() {
  const s = getRigorousState();
  return (
    <div id="ppr-mixed-ppr-leaf">
      <h3>Mixed-PPR Leaf Page (ppr=true under L2 ppr=true under L1 ppr=false)</h3>
      <p>
        Leaf Shell Seq: <span id="ppr-mixed-leaf-shell-seq">{s.pprMixedLeafShellSeq}</span>
      </p>
      <Suspense fallback={<div id="ppr-mixed-fallback-leaf-hole">Loading mixed leaf hole...</div>}>
        <PprMixedLeafDynamicHole />
      </Suspense>
    </div>
  );
}
