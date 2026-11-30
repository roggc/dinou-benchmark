import { Suspense, type ReactNode } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function BetaSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-grp-beta-slot-box">
      Beta Slot Seq: <span id="cube-grp-beta-slot-seq">{s.cubeGrpBetaSlotSeq}</span>
    </div>
  );
}

async function BetaHole() {
  const ctx = getContext();
  const rawV = ctx?.req?.query?.v;
  const v = typeof rawV === "string" && rawV ? rawV : "0";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-grp-beta-hole">
      Beta Hole Seq: <span id="cube-grp-beta-hole-seq">{s.cubeGrpBetaHoleSeq}</span> | v:{" "}
      <span id="cube-grp-beta-hole-v">{v}</span>
    </div>
  );
}

export default function CubeGroupBetaLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div
      id="cube-grp-beta"
      data-group="beta"
      style={{ border: "1px solid #ef6c00", padding: 10, marginTop: 8 }}
    >
      <div>
        Group Beta Shell Seq: <span id="cube-grp-beta-shell-seq">{s.cubeGrpBetaShellSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-grp-beta-slot"
        tags={["cube-grp-beta-slot-tag"]}
        revalidate={3600}
      >
        <BetaSlotContent />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading beta hole...</div>}>
        <BetaHole />
      </Suspense>
      <div id="cube-grp-beta-outlet">{children}</div>
    </div>
  );
}
