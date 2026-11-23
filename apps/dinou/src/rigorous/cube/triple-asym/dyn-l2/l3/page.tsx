import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function TaPageShellSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-ta-page-shell-slot-box">
      TA Page Shell Slot (3600s) Seq:{" "}
      <span id="cube-ta-page-shell-slot-seq">{s.cubeTaPageShellSlotSeq}</span>
    </div>
  );
}

function TaPageHoleSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-ta-page-hole-slot-box">
      TA Page Hole Slot (3600s) Seq:{" "}
      <span id="cube-ta-page-hole-slot-seq">{s.cubeTaPageHoleSlotSeq}</span>
    </div>
  );
}

async function TaPageHole() {
  const ctx = getContext();
  void ctx?.req?.headers?.["user-agent"];
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ta-page-hole">
      <div>
        TA Page Hole Host Seq:{" "}
        <span id="cube-ta-page-hole-host-seq">{s.cubeTaPageHoleHostSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-ta-page-hole-slot"
        tags={["cube-ta-page-hole-slot-tag"]}
        revalidate={3600}
      >
        <TaPageHoleSlotContent />
      </DinouCacheSlot>
    </div>
  );
}

export default function CubeTripleAsymPage() {
  const s = getRigorousState();
  return (
    <div id="cube-ta-page">
      <div>
        TA Page PPR Shell (3600s) Seq:{" "}
        <span id="cube-ta-page-shell-seq">{s.cubeTaPageShellSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-ta-page-shell-slot"
        tags={["cube-ta-page-shell-slot-tag"]}
        revalidate={3600}
      >
        <TaPageShellSlotContent />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading TA page hole...</div>}>
        <TaPageHole />
      </Suspense>
    </div>
  );
}
