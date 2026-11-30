import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { UseIdProbe } from "@/shared/components/rigorous-ui";

function UidPageSlot() {
  const s = getRigorousState();
  return <UseIdProbe owner="page-slot" seq={s.cubeUidPageSlotSeq} />;
}

async function UidPageStaggeredHole() {
  const ctx = getContext();
  void ctx?.req?.query;
  await sleep(60);
  const s = getRigorousState();
  return <UseIdProbe owner="page-hole" seq={s.cubeUidPageHoleSeq} />;
}

export default function CubeUseIdPage() {
  const s = getRigorousState();
  return (
    <div id="cube-uid-page" style={{ marginTop: 8 }}>
      <UseIdProbe owner="page-shell" seq={s.cubeUidPageShellSeq} />
      <DinouCacheSlot id="cube-uid-page-slot" tags={["cube-uid-page-slot-tag"]} revalidate={3600}>
        <UidPageSlot />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading staggered page uid hole...</div>}>
        <UidPageStaggeredHole />
      </Suspense>
    </div>
  );
}
