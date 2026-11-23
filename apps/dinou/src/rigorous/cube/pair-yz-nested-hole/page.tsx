import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../rigorous-controls";

function YzHoleInnerContent() {
  const s = getRigorousState();
  return (
    <div id="cube-yz-hole-inner" style={{ border: "1px dotted #1565c0", padding: 6, marginTop: 4 }}>
      YZ Hole Inner Slot (3600s) Seq:{" "}
      <span id="cube-yz-hole-inner-seq">{s.cubeYzHoleInnerSeq}</span>
    </div>
  );
}

function YzHoleInnerTtlContent() {
  const s = getRigorousState();
  return (
    <div id="cube-yz-hole-inner-ttl" style={{ border: "1px dotted #d84315", padding: 6, marginTop: 4 }}>
      YZ Hole Inner TTL Slot (1s) Seq:{" "}
      <span id="cube-yz-hole-inner-ttl-seq">{s.cubeYzHoleInnerTtlSeq}</span>
    </div>
  );
}

function YzHoleOuterContent() {
  const s = getRigorousState();
  return (
    <div id="cube-yz-hole-outer" style={{ border: "1px dashed #6a1b9a", padding: 8, marginTop: 6 }}>
      YZ Hole Outer Slot (3600s) Seq:{" "}
      <span id="cube-yz-hole-outer-seq">{s.cubeYzHoleOuterSeq}</span>
      <DinouCacheSlot id="cube-yz-hole-inner" tags={["cube-yz-hole-inner-tag"]} revalidate={3600}>
        <YzHoleInnerContent />
      </DinouCacheSlot>
      <DinouCacheSlot
        id="cube-yz-hole-inner-ttl"
        tags={["cube-yz-hole-inner-ttl-tag"]}
        revalidate={1}
      >
        <YzHoleInnerTtlContent />
      </DinouCacheSlot>
    </div>
  );
}

async function CubeYzDynamicHole() {
  const ctx = getContext();
  void ctx?.req?.headers?.["user-agent"];
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-yz-hole">
      <div>
        YZ Dynamic Hole Host Seq: <span id="cube-yz-hole-host-seq">{s.cubeYzHoleHostSeq}</span>
      </div>
      <DinouCacheSlot id="cube-yz-hole-outer" tags={["cube-yz-hole-outer-tag"]} revalidate={3600}>
        <YzHoleOuterContent />
      </DinouCacheSlot>
    </div>
  );
}

export default function CubePairYzNestedHolePage() {
  const s = getRigorousState();
  return (
    <div id="cube-yz-page" style={{ padding: 12 }}>
      <RigorousControls suite="cube-pair-yz" />
      <div>
        YZ Page PPR Shell (3600s) Seq: <span id="cube-yz-shell-seq">{s.cubeYzShellSeq}</span>
      </div>
      <Suspense fallback={<div id="cube-yz-fallback">Loading YZ nested hole...</div>}>
        <CubeYzDynamicHole />
      </Suspense>
    </div>
  );
}
