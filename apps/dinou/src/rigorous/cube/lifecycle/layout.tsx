import type { ReactNode } from "react";
import { Link } from "dinou";
import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";

function LcL1SlotContent() {
  const s = getRigorousState();
  return (
    <div id="cube-lc-l1-slot-box">
      LC L1 Slot Seq: <span id="cube-lc-l1-slot-seq">{s.cubeLcL1SlotSeq}</span>
    </div>
  );
}

export default function CubeLifecycleL1Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-lc-l1" style={{ border: "2px solid #00695c", padding: 12 }}>
      <RigorousControls suite="cube-lifecycle" />
      <div>
        LC L1 Shell Seq: <span id="cube-lc-l1-shell-seq">{s.cubeLcL1ShellSeq}</span>
        <RigorousClientProbe id="cube-lc-l1-client" label="LC L1 Client" />
      </div>
      <DinouCacheSlot id="cube-lc-l1-slot" tags={["cube-lc-l1-slot-tag"]} revalidate={3600}>
        <LcL1SlotContent />
      </DinouCacheSlot>
      <nav style={{ display: "flex", gap: 10, margin: "8px 0" }}>
        <Link id="nav-lc-main" href="/rigorous/cube/lifecycle">
          LC Main
        </Link>
        <Link id="nav-lc-nolayout" href="/rigorous/cube/lifecycle/no-layout-dest">
          LC No-Layout
        </Link>
        <Link id="nav-lc-reset" href="/rigorous/cube/lifecycle/reset-dest">
          LC Reset-Layout
        </Link>
      </nav>
      <div id="cube-lc-l1-outlet">{children}</div>
    </div>
  );
}
