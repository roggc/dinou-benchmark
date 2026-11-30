import { Suspense, type ReactNode } from "react";
import { getContext, Link } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { UseIdProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";

function UidL1InnerSlot() {
  const s = getRigorousState();
  return <UseIdProbe owner="l1-inner" seq={s.cubeUidL1InnerSeq} />;
}

function UidL1OuterSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-uid-l1-slot-box" style={{ border: "1px dashed #2e7d32", padding: 6, marginTop: 4 }}>
      <UseIdProbe owner="l1-slot" seq={s.cubeUidL1SlotSeq} />
      <DinouCacheSlot id="cube-uid-l1-inner" tags={["cube-uid-l1-inner-tag"]} revalidate={3600}>
        <UidL1InnerSlot />
      </DinouCacheSlot>
    </div>
  );
}

async function UidL1Hole() {
  const ctx = getContext();
  void ctx?.req?.query;
  await sleep(15);
  const s = getRigorousState();
  return <UseIdProbe owner="l1-hole" seq={s.cubeUidL1HoleSeq} />;
}

export default function CubeUseIdLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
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
        <DinouCacheSlot id="cube-uid-l1-slot" tags={["cube-uid-l1-slot-tag"]} revalidate={3600}>
          <UidL1OuterSlot />
        </DinouCacheSlot>
        <Suspense fallback={<div>Loading L1 uid hole...</div>}>
          <UidL1Hole />
        </Suspense>
        <div id="cube-uid-l1-outlet">{children}</div>
      </div>
    </section>
  );
}
