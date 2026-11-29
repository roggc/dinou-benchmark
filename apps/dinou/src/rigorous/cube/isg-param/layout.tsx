import { Suspense, type ReactNode } from "react";
import { getContext, Link } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../rigorous-controls";

function IsgL1SlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-isg-l1-slot-box">
      ISG L1 Slot (3600s) Seq: <span id="cube-isg-l1-slot-seq">{s.cubeIsgL1SlotSeq}</span>
    </div>
  );
}

async function IsgL1DynamicHole() {
  const ctx = getContext();
  void ctx?.req?.headers?.["user-agent"];
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-isg-l1-hole">
      ISG L1 Hole Seq: <span id="cube-isg-l1-hole-seq">{s.cubeIsgL1HoleSeq}</span>
    </div>
  );
}

export default function CubeIsgParamL1Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-isg-l1" style={{ border: "2px solid #0277bd", padding: 12 }}>
      <RigorousControls suite="cube-isg-param" />
      <div>
        ISG L1 PPR Shell (3600s) Seq: <span id="cube-isg-l1-shell-seq">{s.cubeIsgL1ShellSeq}</span>
        <RigorousClientProbe id="cube-isg-l1-client" label="ISG L1 Client" />
      </div>
      <DinouCacheSlot id="cube-isg-l1-slot" tags={["cube-isg-l1-slot-tag"]} revalidate={3600}>
        <IsgL1SlotContent />
      </DinouCacheSlot>
      <Suspense fallback={<div>Loading ISG L1 hole...</div>}>
        <IsgL1DynamicHole />
      </Suspense>
      <nav style={{ display: "flex", gap: 10, margin: "8px 0" }}>
        <Link id="nav-isg-alpha" href="/rigorous/cube/isg-param/alpha">
          ISG Alpha
        </Link>
        <Link id="nav-isg-beta" href="/rigorous/cube/isg-param/beta">
          ISG Beta
        </Link>
      </nav>
      <div id="cube-isg-l1-outlet">{children}</div>
    </div>
  );
}
