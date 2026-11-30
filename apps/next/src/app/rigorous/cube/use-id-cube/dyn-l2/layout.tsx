import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { UseIdProbe } from "@/shared/components/rigorous-ui";
import { getCubeUidL2SlotState } from "../../../next-cached-segments";

async function UidL2Slot() {
  const s = await getCubeUidL2SlotState();
  return <UseIdProbe owner="l2-slot" seq={s.cubeUidL2SlotSeq} />;
}

async function UidDynL2Inner({ children }: { children: ReactNode }) {
  await connection();
  const s = getRigorousState();
  return (
    <div id="cube-uid-l2" style={{ border: "1px solid #ef6c00", padding: 10, marginTop: 8 }}>
      <UseIdProbe owner="l2-host" seq={s.cubeUidL2HostSeq} />
      <UidL2Slot />
      <div id="cube-uid-l2-outlet">{children}</div>
    </div>
  );
}

export default function CubeUseIdDynL2Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<div>Loading UID Dyn L2...</div>}>
      <UidDynL2Inner>{children}</UidDynL2Inner>
    </Suspense>
  );
}
