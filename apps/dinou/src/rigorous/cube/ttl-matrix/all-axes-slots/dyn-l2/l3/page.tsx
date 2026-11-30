import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function TtlAllPageShellSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-ttl-all-page-slot-box">
      All-Axes Page Shell Slot (1s):{" "}
      <span id="cube-ttl-all-page-slot-seq">{s.cubeTtlAllPageShellSlotSeq}</span>
    </div>
  );
}

function TtlAllPageHoleSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-ttl-all-hole-slot-box">
      All-Axes Page Hole Slot (1s):{" "}
      <span id="cube-ttl-all-hole-slot-seq">{s.cubeTtlAllPageHoleSlotSeq}</span>
    </div>
  );
}

async function TtlAllPprHole() {
  const ctx = getContext();
  void ctx?.req?.query;
  await sleep(15);
  return (
    <div id="cube-ttl-all-hole">
      <DinouCacheSlot
        id="cube-ttl-all-hole-slot"
        tags={["cube-ttl-all-hole-slot-tag"]}
        revalidate={1}
      >
        <TtlAllPageHoleSlot />
      </DinouCacheSlot>
    </div>
  );
}

export default function CubeTtlAllAxesPage() {
  const s = getRigorousState();
  return (
    <div id="cube-ttl-all-page" style={{ marginTop: 6 }}>
      <div>
        All-Axes Page Shell (3600s):{" "}
        <span id="cube-ttl-all-page-shell-seq">{s.cubeTtlAllPageShellSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-ttl-all-page-slot"
        tags={["cube-ttl-all-page-slot-tag"]}
        revalidate={1}
      >
        <TtlAllPageShellSlot />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading all-axes hole...</div>}>
        <TtlAllPprHole />
      </Suspense>
    </div>
  );
}
