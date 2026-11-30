import { Suspense, type ReactNode } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function AlphaSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-grp-alpha-slot-box">
      Alpha Slot Seq: <span id="cube-grp-alpha-slot-seq">{s.cubeGrpAlphaSlotSeq}</span>
    </div>
  );
}

async function AlphaHole() {
  const ctx = getContext();
  const rawV = ctx?.req?.query?.v;
  const v = typeof rawV === "string" && rawV ? rawV : "0";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-grp-alpha-hole">
      Alpha Hole Seq: <span id="cube-grp-alpha-hole-seq">{s.cubeGrpAlphaHoleSeq}</span> | v:{" "}
      <span id="cube-grp-alpha-hole-v">{v}</span>
    </div>
  );
}

export default function CubeGroupAlphaLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div
      id="cube-grp-alpha"
      data-group="alpha"
      style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}
    >
      <div>
        Group Alpha Shell Seq: <span id="cube-grp-alpha-shell-seq">{s.cubeGrpAlphaShellSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-grp-alpha-slot"
        tags={["cube-grp-alpha-slot-tag"]}
        revalidate={3600}
      >
        <AlphaSlotContent />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading alpha hole...</div>}>
        <AlphaHole />
      </Suspense>
      <div id="cube-grp-alpha-outlet">{children}</div>
    </div>
  );
}
