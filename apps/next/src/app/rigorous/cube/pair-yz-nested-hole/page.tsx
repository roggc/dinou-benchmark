import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../rigorous-controls";
import {
  getCubeYzShellState,
  getCubeYzHoleOuterState,
  getCubeYzHoleInnerState,
  getCubeYzHoleInnerTtlState,
} from "../../next-cached-segments";

async function YzHoleInnerContent() {
  const s = await getCubeYzHoleInnerState();
  return (
    <div id="cube-yz-hole-inner" style={{ border: "1px dotted #1565c0", padding: 6, marginTop: 4 }}>
      YZ Hole Inner Slot (3600s) Seq:{" "}
      <span id="cube-yz-hole-inner-seq">{s.cubeYzHoleInnerSeq}</span>
    </div>
  );
}

async function YzHoleInnerTtlContent() {
  const s = await getCubeYzHoleInnerTtlState();
  return (
    <div id="cube-yz-hole-inner-ttl" style={{ border: "1px dotted #d84315", padding: 6, marginTop: 4 }}>
      YZ Hole Inner TTL Slot (1s) Seq:{" "}
      <span id="cube-yz-hole-inner-ttl-seq">{s.cubeYzHoleInnerTtlSeq}</span>
    </div>
  );
}

async function YzHoleOuterContent() {
  const s = await getCubeYzHoleOuterState();
  return (
    <div id="cube-yz-hole-outer" style={{ border: "1px dashed #6a1b9a", padding: 8, marginTop: 6 }}>
      YZ Hole Outer Slot (3600s) Seq:{" "}
      <span id="cube-yz-hole-outer-seq">{s.cubeYzHoleOuterSeq}</span>
      <YzHoleInnerContent />
      <Suspense fallback={<div>Loading inner TTL...</div>}>
        <YzHoleInnerTtlContent />
      </Suspense>
    </div>
  );
}

async function CubeYzDynamicHole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-yz-hole">
      <div>
        YZ Dynamic Hole Host Seq: <span id="cube-yz-hole-host-seq">{s.cubeYzHoleHostSeq}</span>
      </div>
      <YzHoleOuterContent />
    </div>
  );
}

export default async function CubePairYzNestedHolePage() {
  const s = await getCubeYzShellState();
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
