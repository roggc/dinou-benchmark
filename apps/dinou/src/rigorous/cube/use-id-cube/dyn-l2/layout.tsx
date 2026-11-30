import type { ReactNode } from "react";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { UseIdProbe } from "@/shared/components/rigorous-ui";

function UidL2Slot() {
  const s = getRigorousState();
  return <UseIdProbe owner="l2-slot" seq={s.cubeUidL2SlotSeq} />;
}

export default function CubeUseIdDynL2Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-uid-l2" style={{ border: "1px solid #ef6c00", padding: 10, marginTop: 8 }}>
      <UseIdProbe owner="l2-host" seq={s.cubeUidL2HostSeq} />
      <DinouCacheSlot id="cube-uid-l2-slot" tags={["cube-uid-l2-slot-tag"]} revalidate={3600}>
        <UidL2Slot />
      </DinouCacheSlot>
      <div id="cube-uid-l2-outlet">{children}</div>
    </div>
  );
}
