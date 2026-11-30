import type { ReactNode } from "react";
import Link from "next/link";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeErrL1ShellState, getCubeErrL1SlotState } from "../../next-cached-segments";

async function ErrL1Slot() {
  const s = await getCubeErrL1SlotState();
  return (
    <div id="cube-err-l1-slot-box">
      Err L1 Slot Seq: <span id="cube-err-l1-slot-seq">{s.cubeErrL1SlotSeq}</span>
    </div>
  );
}

export default async function CubeErrorLayout({ children }: { children: ReactNode }) {
  const s = await getCubeErrL1ShellState();
  return (
    <section id="cube-err-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-77-error-cube" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          Err L1 Shell Seq: <span id="cube-err-l1-shell-seq">{s.cubeErrL1ShellSeq}</span>
        </div>
        <RigorousClientProbe id="err-l1" label="Err L1" />
        <ErrL1Slot />
        <nav style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
          <Link id="link-err-healthy" href="/rigorous/cube/error-cube/healthy">
            Healthy
          </Link>
          <Link id="link-err-throw-page" href="/rigorous/cube/error-cube/throw-page" prefetch={false}>
            Throw Page
          </Link>
          <Link id="link-err-throw-hole" href="/rigorous/cube/error-cube/throw-hole" prefetch={false}>
            Throw Hole
          </Link>
          <Link id="link-err-throw-l2" href="/rigorous/cube/error-cube/throw-l2/sub" prefetch={false}>
            Throw L2
          </Link>
        </nav>
        <div id="cube-err-l1-outlet">{children}</div>
      </div>
    </section>
  );
}
