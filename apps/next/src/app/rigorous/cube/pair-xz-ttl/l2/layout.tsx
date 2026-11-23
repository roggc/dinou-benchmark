import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { sleep } from "@/shared/lib/data";
import { getCubeXzTtlL2ShellState } from "../../../next-cached-segments";

async function CubeXzTtlL2Hole() {
  await connection();
  await sleep(15);
  const s = getRigorousState();
  return (
    <div id="cube-xzttl-l2-hole">
      XZ-TTL L2 Hole Seq: <span id="cube-xzttl-l2-hole-seq">{s.cubeXzTtlL2HoleSeq}</span>
    </div>
  );
}

export default async function CubePairXzTtlL2Layout({ children }: { children: ReactNode }) {
  const s = await getCubeXzTtlL2ShellState();
  return (
    <div id="cube-xzttl-l2" style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}>
      <div>
        XZ-TTL L2 PPR Shell (3600s) Seq:{" "}
        <span id="cube-xzttl-l2-shell-seq">{s.cubeXzTtlL2ShellSeq}</span>
      </div>
      <Suspense fallback={<div>Loading L2 hole...</div>}>
        <CubeXzTtlL2Hole />
      </Suspense>
      <div id="cube-xzttl-l2-outlet">{children}</div>
    </div>
  );
}
