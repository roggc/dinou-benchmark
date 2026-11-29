import { Suspense } from "react";
import { cookies } from "next/headers";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubePaSidebarSlotState } from "../../../next-cached-segments";

async function PaSidebarSlotContent() {
  const s = await getCubePaSidebarSlotState();
  return (
    <div id="cube-pa-sidebar-slot-box">
      PA @sidebar Slot (3600s) Seq:{" "}
      <span id="cube-pa-sidebar-slot-seq">{s.cubePaSidebarSlotSeq}</span>
    </div>
  );
}

async function PaSidebarDynamicHole() {
  const cookieStore = await cookies();
  const rawUser = cookieStore.get("pa_user")?.value;
  const user = rawUser && rawUser.length > 0 ? rawUser : "pa-guest";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-pa-sidebar-hole">
      PA @sidebar Hole Seq: <span id="cube-pa-sidebar-hole-seq">{s.cubePaSidebarHoleSeq}</span> |
      User: <span id="cube-pa-sidebar-hole-user">{user}</span>
    </div>
  );
}

export default function CubePaSidebarDefault() {
  return (
    <div id="cube-pa-sidebar" style={{ border: "1px dashed #6a1b9a", padding: 8, marginTop: 6 }}>
      <PaSidebarSlotContent />
      <Suspense fallback={<div>Loading PA @sidebar hole...</div>}>
        <PaSidebarDynamicHole />
      </Suspense>
    </div>
  );
}
