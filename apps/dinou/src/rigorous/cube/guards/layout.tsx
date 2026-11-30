import { Suspense, type ReactNode } from "react";
import { getContext, Link } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";

function GuardsL1Slot() {
  const s = getRigorousState();
  return (
    <div id="cube-guards-l1-slot-box">
      Guards L1 Slot Seq: <span id="cube-guards-l1-slot-seq">{s.cubeGuardsL1SlotSeq}</span>
    </div>
  );
}

async function GuardsL1Hole() {
  const ctx = getContext();
  void ctx?.req?.query;
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-guards-l1-hole">
      Guards L1 Hole Seq: <span id="cube-guards-l1-hole-seq">{s.cubeGuardsL1HoleSeq}</span>
    </div>
  );
}

export default function CubeGuardsLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <section id="cube-guards-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-75-guards" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          Guards L1 Shell Seq: <span id="cube-guards-l1-shell-seq">{s.cubeGuardsL1ShellSeq}</span>
        </div>
        <RigorousClientProbe id="guards-l1" label="Guards L1" />
        <DinouCacheSlot
          id="cube-guards-l1-slot"
          tags={["cube-guards-l1-slot-tag"]}
          revalidate={3600}
        >
          <GuardsL1Slot />
        </DinouCacheSlot>
        <Suspense fallback={<div>Loading guards L1 hole...</div>}>
          <GuardsL1Hole />
        </Suspense>
        <nav style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
          <Link id="link-guards-allowed" href="/rigorous/cube/guards/item/allowed-1">
            Allowed Item
          </Link>
          <Link id="link-guards-forbidden" href="/rigorous/cube/guards/item/forbidden">
            Forbidden Item
          </Link>
          <Link id="link-guards-bounce" href="/rigorous/cube/guards/item/bounce">
            Bounce Redirect
          </Link>
          <Link id="link-guards-known" href="/rigorous/cube/guards/strict/known">
            Strict Known
          </Link>
          <Link id="link-guards-unknown" href="/rigorous/cube/guards/strict/unknown-id">
            Strict Unknown
          </Link>
        </nav>
        <div id="cube-guards-l1-outlet">{children}</div>
      </div>
    </section>
  );
}
