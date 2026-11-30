import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { UseIdProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import {
  getCubeUidL1InnerState,
  getCubeUidL1ShellState,
  getCubeUidL1SlotState,
} from "../../next-cached-segments";

async function UidL1InnerSlot() {
  const s = await getCubeUidL1InnerState();
  return <UseIdProbe owner="l1-inner" seq={s.cubeUidL1InnerSeq} />;
}

async function UidL1OuterSlot() {
  const s = await getCubeUidL1SlotState();
  return (
    <div id="cube-uid-l1-slot-box" style={{ border: "1px dashed #2e7d32", padding: 6, marginTop: 4 }}>
      <UseIdProbe owner="l1-slot" seq={s.cubeUidL1SlotSeq} />
      <UidL1InnerSlot />
    </div>
  );
}

async function UidL1Hole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return <UseIdProbe owner="l1-hole" seq={s.cubeUidL1HoleSeq} />;
}

export default async function CubeUseIdLayout({ children }: { children: ReactNode }) {
  const s = await getCubeUidL1ShellState();
  return (
    <section id="cube-uid-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-76-use-id" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <UseIdProbe owner="l1-shell" seq={s.cubeUidL1ShellSeq} />
        <nav style={{ display: "flex", gap: 12, marginTop: 6 }}>
          <Link id="link-uid-hub" href="/rigorous/cube/use-id-cube">
            UID Hub
          </Link>
          <Link id="link-uid-route" href="/rigorous/cube/use-id-cube/dyn-l2">
            UID 3D Route
          </Link>
        </nav>
        <UidL1OuterSlot />
        <Suspense fallback={<div>Loading L1 uid hole...</div>}>
          <UidL1Hole />
        </Suspense>
        <div id="cube-uid-l1-outlet">{children}</div>
      </div>
    </section>
  );
}
