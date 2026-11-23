import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { sleep } from "@/shared/lib/data";
import { getCubeTaL3ShellState, getCubeTaL3SlotState } from "../../../../next-cached-segments";

async function TaL3SlotContent() {
  const s = await getCubeTaL3SlotState();
  return (
    <div id="cube-ta-l3-slot-box">
      TA L3 Slot (3600s) Seq: <span id="cube-ta-l3-slot-seq">{s.cubeTaL3SlotSeq}</span>
    </div>
  );
}

async function TaL3Hole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ta-l3-hole">
      TA L3 Hole Seq: <span id="cube-ta-l3-hole-seq">{s.cubeTaL3HoleSeq}</span>
    </div>
  );
}

export default async function CubeTripleAsymL3Layout({ children }: { children: ReactNode }) {
  const s = await getCubeTaL3ShellState();
  return (
    <div id="cube-ta-l3" style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}>
      <div>
        TA L3 PPR Shell (3600s) Seq: <span id="cube-ta-l3-shell-seq">{s.cubeTaL3ShellSeq}</span>
        <RigorousClientProbe id="cube-ta-l3-client" label="TA L3 Client" />
      </div>
      <TaL3SlotContent />
      <Suspense fallback={<div>Loading TA L3 hole...</div>}>
        <TaL3Hole />
      </Suspense>
      <div id="cube-ta-l3-outlet">{children}</div>
    </div>
  );
}
