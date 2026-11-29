import type { ReactNode } from "react";
import Link from "next/link";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import { getCubePaL1ShellState } from "../../next-cached-segments";

export default async function CubeParallelAsymL1Layout({
  children,
  sidebar,
}: {
  children: ReactNode;
  sidebar?: ReactNode;
}) {
  const s = await getCubePaL1ShellState();
  return (
    <div id="cube-pa-l1" style={{ border: "2px solid #4527a0", padding: 12 }}>
      <RigorousControls suite="cube-parallel-asym" />
      <div>
        PA L1 PPR Shell (3600s) Seq: <span id="cube-pa-l1-shell-seq">{s.cubePaL1ShellSeq}</span>
        <RigorousClientProbe id="cube-pa-l1-client" label="PA L1 Client" />
      </div>
      <div id="cube-pa-sidebar-container">{sidebar}</div>
      <nav style={{ display: "flex", gap: 10, margin: "8px 0" }}>
        <Link id="nav-pa-main" href="/rigorous/cube/parallel-asym/dyn-l2">
          PA Main
        </Link>
        <Link id="nav-pa-tab-b" href="/rigorous/cube/parallel-asym/tab-b">
          PA Tab B
        </Link>
      </nav>
      <div id="cube-pa-l1-outlet">{children}</div>
    </div>
  );
}
