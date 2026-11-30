import type { ReactNode } from "react";
import { Link } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";

function ErrL1Slot() {
  const s = getRigorousState();
  return (
    <div id="cube-err-l1-slot-box">
      Err L1 Slot Seq: <span id="cube-err-l1-slot-seq">{s.cubeErrL1SlotSeq}</span>
    </div>
  );
}

export default function CubeErrorLayout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <section id="cube-err-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-77-error-cube" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          Err L1 Shell Seq: <span id="cube-err-l1-shell-seq">{s.cubeErrL1ShellSeq}</span>
        </div>
        <RigorousClientProbe id="err-l1" label="Err L1" />
        <DinouCacheSlot id="cube-err-l1-slot" tags={["cube-err-l1-slot-tag"]} revalidate={3600}>
          <ErrL1Slot />
        </DinouCacheSlot>
        <nav style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
          <Link id="link-err-healthy" href="/rigorous/cube/error-cube/healthy">
            Healthy
          </Link>
          <Link id="link-err-throw-page" href="/rigorous/cube/error-cube/throw-page" fresh>
            Throw Page
          </Link>
          <Link id="link-err-throw-hole" href="/rigorous/cube/error-cube/throw-hole" fresh>
            Throw Hole
          </Link>
          <Link id="link-err-throw-l2" href="/rigorous/cube/error-cube/throw-l2/sub" fresh>
            Throw L2
          </Link>
        </nav>
        <div id="cube-err-l1-outlet">{children}</div>
      </div>
    </section>
  );
}
