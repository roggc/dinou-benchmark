import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { UseIdProbe } from "@/shared/components/rigorous-ui";
import { getCubeUidPageShellState, getCubeUidPageSlotState } from "../../../next-cached-segments";

async function UidPageSlot() {
  const s = await getCubeUidPageSlotState();
  return <UseIdProbe owner="page-slot" seq={s.cubeUidPageSlotSeq} />;
}

async function UidPageStaggeredHole() {
  await connection();
  await sleep(60);
  const s = getRigorousState();
  return <UseIdProbe owner="page-hole" seq={s.cubeUidPageHoleSeq} />;
}

export default async function CubeUseIdPage() {
  const s = await getCubeUidPageShellState();
  return (
    <div id="cube-uid-page" style={{ marginTop: 8 }}>
      <UseIdProbe owner="page-shell" seq={s.cubeUidPageShellSeq} />
      <UidPageSlot />
      <Suspense fallback={<div>Loading staggered page uid hole...</div>}>
        <UidPageStaggeredHole />
      </Suspense>
    </div>
  );
}
