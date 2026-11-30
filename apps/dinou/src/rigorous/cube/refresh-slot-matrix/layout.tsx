import type { ReactNode } from "react";
import { Link } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../rigorous-controls";

function RsmL1SharedTagSlot() {
  const s = getRigorousState();
  return (
    <div id="cube-rsm-l1-shared-box">
      RSM L1 Shared Tag Slot:{" "}
      <span id="cube-rsm-l1-shared-seq">{s.cubeRsmL1SharedTagSeq}</span>
    </div>
  );
}

function RsmTtl1Slot() {
  const s = getRigorousState();
  return (
    <div id="cube-rsm-ttl1-box">
      RSM TTL1 Slot: <span id="cube-rsm-ttl1-seq">{s.cubeRsmTtl1Seq}</span>
    </div>
  );
}

export default function CubeRefreshSlotMatrixLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <section id="cube-rsm-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-82-refresh-slot-matrix" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          RSM L1 Shell: <span id="cube-rsm-l1-shell-seq">{s.cubeRsmL1ShellSeq}</span>
        </div>
        <nav style={{ display: "flex", gap: 12, marginTop: 6 }}>
          <Link id="link-rsm-a" href="/rigorous/cube/refresh-slot-matrix/page-a">
            Page A
          </Link>
          <Link id="link-rsm-b" href="/rigorous/cube/refresh-slot-matrix/page-b">
            Page B
          </Link>
        </nav>
        <DinouCacheSlot
          id="cube-rsm-l1-shared-tag"
          tags={["rsm-shared"]}
          revalidate={3600}
        >
          <RsmL1SharedTagSlot />
        </DinouCacheSlot>
        <DinouCacheSlot
          id="cube-rsm-ttl1"
          tags={["rsm-ttl1-tag"]}
          revalidate={1}
        >
          <RsmTtl1Slot />
        </DinouCacheSlot>
        <div id="cube-rsm-l1-outlet">{children}</div>
      </div>
    </section>
  );
}
