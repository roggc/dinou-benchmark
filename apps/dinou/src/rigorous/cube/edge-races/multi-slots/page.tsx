import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

async function ErSlotAInner() {
  const s = getRigorousState();
  return (
    <div id="cube-er-slot-a-box">
      ER Multi Slot A (3600s, shared tag) Seq:{" "}
      <span id="cube-er-slot-a-seq">{s.cubeErMultiSlotASeq}</span>
    </div>
  );
}

async function ErSlotBInner() {
  const s = getRigorousState();
  return (
    <div id="cube-er-slot-b-box">
      ER Multi Slot B (1s, shared tag) Seq:{" "}
      <span id="cube-er-slot-b-seq">{s.cubeErMultiSlotBSeq}</span>
    </div>
  );
}

async function ErPermSlotInner() {
  const s = getRigorousState();
  return (
    <div id="cube-er-perm-slot-box">
      ER Permanent Slot (revalidate=false) Seq:{" "}
      <span id="cube-er-perm-slot-seq">{s.cubeErPermSlotSeq}</span>
    </div>
  );
}

async function ErFracSlotInner() {
  const s = getRigorousState();
  return (
    <div id="cube-er-frac-slot-box">
      ER Fractional Slot (revalidate=0.5) Seq:{" "}
      <span id="cube-er-frac-slot-seq">{s.cubeErFracSlotSeq}</span>
    </div>
  );
}

async function ErNegSlotInner() {
  const s = getRigorousState();
  return (
    <div id="cube-er-neg-slot-box">
      ER Negative Slot (revalidate=-1) Seq:{" "}
      <span id="cube-er-neg-slot-seq">{s.cubeErNegSlotSeq}</span>
    </div>
  );
}

export default function CubeEdgeRacesMultiSlotsPage() {
  const s = getRigorousState();
  return (
    <div id="cube-er-multi-page" style={{ border: "1px solid #0284c7", padding: 10 }}>
      <div>
        ER Multi Page Shell (3600s) Seq:{" "}
        <span id="cube-er-page-shell-seq">{s.cubeErPageShellSeq}</span>
      </div>
      <DinouCacheSlot
        id="cube-er-slot-a"
        tags={["er-multi-shared", "er-slot-a-only"]}
        revalidate={3600}
      >
        <ErSlotAInner />
      </DinouCacheSlot>
      <DinouCacheSlot
        id="cube-er-slot-b"
        tags={["er-multi-shared", "er-slot-b-only"]}
        revalidate={1}
      >
        <ErSlotBInner />
      </DinouCacheSlot>
      <DinouCacheSlot
        id="cube-er-perm-slot"
        tags={["er-perm-tag"]}
        revalidate={false}
      >
        <ErPermSlotInner />
      </DinouCacheSlot>
      <DinouCacheSlot id="cube-er-frac-slot" revalidate={0.5}>
        <ErFracSlotInner />
      </DinouCacheSlot>
      <DinouCacheSlot id="cube-er-neg-slot" revalidate={-1}>
        <ErNegSlotInner />
      </DinouCacheSlot>
    </div>
  );
}
