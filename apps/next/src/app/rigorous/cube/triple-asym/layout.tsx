import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeTaL1ShellState, getCubeTaL1SlotState } from "../../next-cached-segments";

async function TaL1SlotContent() {
  const s = await getCubeTaL1SlotState();
  return (
    <div id="cube-ta-l1-slot-box">
      TA L1 Slot (3600s) Seq: <span id="cube-ta-l1-slot-seq">{s.cubeTaL1SlotSeq}</span>
    </div>
  );
}

async function TaL1Hole() {
  const cookieStore = await cookies();
  const rawUser = cookieStore.get("ta_user")?.value;
  const user = rawUser && rawUser.length > 0 ? rawUser : "ta-guest";
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ta-l1-hole">
      TA L1 Hole Seq: <span id="cube-ta-l1-hole-seq">{s.cubeTaL1HoleSeq}</span> | User:{" "}
      <span id="cube-ta-l1-hole-user">{user}</span>
    </div>
  );
}

export default async function CubeTripleAsymL1Layout({ children }: { children: ReactNode }) {
  const s = await getCubeTaL1ShellState();
  return (
    <div id="cube-ta-l1" style={{ border: "2px solid #b71c1c", padding: 12 }}>
      <RigorousControls suite="cube-triple-asym" />
      <div>
        TA L1 PPR Shell (3600s) Seq: <span id="cube-ta-l1-shell-seq">{s.cubeTaL1ShellSeq}</span>
        <RigorousClientProbe id="cube-ta-l1-client" label="TA L1 Client" />
      </div>
      <TaL1SlotContent />
      <Suspense fallback={<div>Loading TA L1 hole...</div>}>
        <TaL1Hole />
      </Suspense>
      <div id="cube-ta-l1-outlet">{children}</div>
    </div>
  );
}
