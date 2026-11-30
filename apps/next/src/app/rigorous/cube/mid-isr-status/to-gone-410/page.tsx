import { Suspense } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeMisGone410State } from "../../../next-cached-segments";

async function MisGone410Hole() {
  await connection();
  await sleep(10);
  const s = getRigorousState();
  return (
    <div id="cube-mis-410-hole">
      MIS 410 PPR Hole tag=active | seq=
      <span id="cube-mis-410-hole-seq">{s.cubeMisGone410Seq}</span>
    </div>
  );
}

export default async function CubeMidIsrToGone410Page() {
  const s = await getCubeMisGone410State();
  if (s.cubeMisTriggerGone410) {
    // Next.js App Router Server Components have no res.status(410) primitive.
    return (
      <div id="cube-mis-410-body" style={{ border: "2px solid #9333ea", padding: 12 }}>
        <h3>410 Gone — Product Permanently Retired</h3>
        <p>
          Retired Seq: <span id="cube-mis-410-seq">{s.cubeMisGone410Seq}</span>
        </p>
      </div>
    );
  }
  return (
    <div id="cube-mis-410-ok" style={{ border: "1px solid #16a34a", padding: 10 }}>
      <h3>Mid-ISR To-Gone-410 Active</h3>
      <div>
        MIS 410 Shell (3600s) Seq: <span id="cube-mis-410-seq">{s.cubeMisGone410Seq}</span>
      </div>
      <Suspense fallback={<div>Loading 410 hole...</div>}>
        <MisGone410Hole />
      </Suspense>
    </div>
  );
}
