import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeXzTtlL1ShellState } from "../../next-cached-segments";

async function CubeXzTtlL1ShellSeq() {
  const s = await getCubeXzTtlL1ShellState();
  return <span id="cube-xzttl-l1-shell-seq">{s.cubeXzTtlL1ShellSeq}</span>;
}

async function CubeXzTtlL1Hole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-xzttl-l1-hole">
      XZ-TTL L1 Hole Seq: <span id="cube-xzttl-l1-hole-seq">{s.cubeXzTtlL1HoleSeq}</span>
    </div>
  );
}

export default function CubePairXzTtlL1Layout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-xzttl-l1" style={{ border: "2px solid #d84315", padding: 12 }}>
      <RigorousControls suite="cube-pair-xz-ttl" />
      <div>
        XZ-TTL L1 PPR Shell (1s) Seq:{" "}
        <Suspense fallback={<span id="cube-xzttl-l1-shell-seq">...</span>}>
          <CubeXzTtlL1ShellSeq />
        </Suspense>
      </div>
      <Suspense fallback={<div>Loading L1 hole...</div>}>
        <CubeXzTtlL1Hole />
      </Suspense>
      <div id="cube-xzttl-l1-outlet">{children}</div>
    </div>
  );
}
