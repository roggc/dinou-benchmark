import { Suspense, type ReactNode } from "react";
import { getContext } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { sleep } from "@/shared/lib/data";

function TaL3SlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-ta-l3-slot-box">
      TA L3 Slot (3600s) Seq: <span id="cube-ta-l3-slot-seq">{s.cubeTaL3SlotSeq}</span>
    </div>
  );
}

async function TaL3Hole() {
  const ctx = getContext();
  void ctx?.req?.headers?.["user-agent"];
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-ta-l3-hole">
      TA L3 Hole Seq: <span id="cube-ta-l3-hole-seq">{s.cubeTaL3HoleSeq}</span>
    </div>
  );
}

export default function CubeTripleAsymL3Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-ta-l3" style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}>
      <div>
        TA L3 PPR Shell (3600s) Seq: <span id="cube-ta-l3-shell-seq">{s.cubeTaL3ShellSeq}</span>
        <RigorousClientProbe id="cube-ta-l3-client" label="TA L3 Client" />
      </div>
      <DinouCacheSlot id="cube-ta-l3-slot" tags={["cube-ta-l3-slot-tag"]} revalidate={3600}>
        <TaL3SlotContent />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading TA L3 hole...</div>}>
        <TaL3Hole />
      </Suspense>
      <div id="cube-ta-l3-outlet">{children}</div>
    </div>
  );
}
