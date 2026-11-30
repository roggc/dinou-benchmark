import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { RigorousControls } from "../../rigorous-controls";
import {
  getCubeRsmL1SharedTagState,
  getCubeRsmL1ShellState,
  getCubeRsmTtl1State,
} from "../../next-cached-segments";

async function RsmL1SharedTagSlot() {
  const s = await getCubeRsmL1SharedTagState();
  return (
    <div id="cube-rsm-l1-shared-box">
      RSM L1 Shared Tag Slot:{" "}
      <span id="cube-rsm-l1-shared-seq">{s.cubeRsmL1SharedTagSeq}</span>
    </div>
  );
}

async function RsmTtl1Slot() {
  const s = await getCubeRsmTtl1State();
  return (
    <div id="cube-rsm-ttl1-box">
      RSM TTL1 Slot: <span id="cube-rsm-ttl1-seq">{s.cubeRsmTtl1Seq}</span>
    </div>
  );
}

export default async function CubeRefreshSlotMatrixLayout({ children }: { children: ReactNode }) {
  const s = await getCubeRsmL1ShellState();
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
        <RsmL1SharedTagSlot />
        <Suspense fallback={<div id="cube-rsm-ttl1-box">Loading TTL1...</div>}>
          <RsmTtl1Slot />
        </Suspense>
        <div id="cube-rsm-l1-outlet">{children}</div>
      </div>
    </section>
  );
}
