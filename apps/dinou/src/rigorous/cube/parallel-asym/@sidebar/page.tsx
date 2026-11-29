import { Suspense } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";

function PaSidebarSlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-pa-sidebar-slot-box">
      PA @sidebar Slot (3600s) Seq:{" "}
      <span id="cube-pa-sidebar-slot-seq">{s.cubePaSidebarSlotSeq}</span>
    </div>
  );
}

async function PaSidebarDynamicHole() {
  const ctx = getContext();
  const rawUser = ctx?.req?.cookies?.pa_user;
  const user = typeof rawUser === "string" && rawUser ? rawUser : "pa-guest";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-pa-sidebar-hole">
      PA @sidebar Hole Seq: <span id="cube-pa-sidebar-hole-seq">{s.cubePaSidebarHoleSeq}</span> |
      User: <span id="cube-pa-sidebar-hole-user">{user}</span>
    </div>
  );
}

export default function CubePaSidebarPage() {
  return (
    <div id="cube-pa-sidebar" style={{ border: "1px dashed #6a1b9a", padding: 8, marginTop: 6 }}>
      <DinouCacheSlot
        id="cube-pa-sidebar-slot"
        tags={["cube-pa-sidebar-slot-tag"]}
        revalidate={3600}
      >
        <PaSidebarSlotContent />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading PA @sidebar hole...</div>}>
        <PaSidebarDynamicHole />
      </Suspense>
    </div>
  );
}
