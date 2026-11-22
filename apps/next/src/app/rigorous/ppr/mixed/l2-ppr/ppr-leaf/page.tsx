import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getPprMixedLeafShellState } from "../../../../next-cached-segments";

async function PprMixedLeafDynamicHole({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const mode = typeof sp?.mode === "string" && sp.mode ? sp.mode : "default";
  await sleep(20);
  const s = getRigorousState();
  return (
    <div id="ppr-mixed-leaf-hole">
      Leaf PPR Hole Seq: <strong id="ppr-mixed-leaf-hole-seq">{s.pprMixedLeafHoleSeq}</strong> | Mode:{" "}
      <span id="ppr-mixed-leaf-hole-mode">{mode}</span>
    </div>
  );
}

export default async function PprMixedPprLeafPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const s = await getPprMixedLeafShellState();
  return (
    <div id="ppr-mixed-ppr-leaf">
      <h3>Mixed-PPR Leaf Page (ppr=true under L2 ppr=true under L1 ppr=false)</h3>
      <p>
        Leaf Shell Seq: <span id="ppr-mixed-leaf-shell-seq">{s.pprMixedLeafShellSeq}</span>
      </p>
      <Suspense fallback={<div id="ppr-mixed-fallback-leaf-hole">Loading mixed leaf hole...</div>}>
        <PprMixedLeafDynamicHole searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
