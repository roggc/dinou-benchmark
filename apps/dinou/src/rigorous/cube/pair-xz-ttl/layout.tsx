import { Suspense, type ReactNode } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../rigorous-controls";

async function CubeXzTtlL1Hole() {
  const ctx = getContext();
  void ctx?.req?.headers?.["user-agent"];
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-xzttl-l1-hole">
      XZ-TTL L1 Hole Seq: <span id="cube-xzttl-l1-hole-seq">{s.cubeXzTtlL1HoleSeq}</span>
    </div>
  );
}

export default function CubePairXzTtlL1Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-xzttl-l1" style={{ border: "2px solid #d84315", padding: 12 }}>
      <RigorousControls suite="cube-pair-xz-ttl" />
      <div>
        XZ-TTL L1 PPR Shell (1s) Seq:{" "}
        <span id="cube-xzttl-l1-shell-seq">{s.cubeXzTtlL1ShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading L1 hole...</div>}>
        <CubeXzTtlL1Hole />
      </Suspense>
      <div id="cube-xzttl-l1-outlet">{children}</div>
    </div>
  );
}
