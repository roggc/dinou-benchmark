import type { ReactNode } from "react";
import Link from "next/link";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeStagL1ShellState } from "../../next-cached-segments";

export default async function CubeStaggeredPprLayout({ children }: { children: ReactNode }) {
  const s = await getCubeStagL1ShellState();
  return (
    <section id="cube-stag-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-72-staggered-ppr" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          Staggered L1 Shell Seq:{" "}
          <span id="cube-stag-l1-shell-seq">{s.cubeStagL1ShellSeq}</span>
        </div>
        <RigorousClientProbe id="stag-l1" label="Staggered L1" />
        <nav style={{ display: "flex", gap: 12, marginTop: 8, flexWrap: "wrap" }}>
          <Link id="link-stag-away" href="/rigorous/cube/staggered-ppr/hub">
            Go Hub
          </Link>
          <Link id="link-stag-back" href="/rigorous/cube/staggered-ppr">
            Staggered Root
          </Link>
          <Link id="link-stag-abort" href="/rigorous/cube/staggered-ppr?stream=abort" prefetch={false}>
            Stream (Abort Test)
          </Link>
          <Link id="link-stag-slot" href="/rigorous/cube/staggered-ppr?stream=slot" prefetch={false}>
            Stream (Slot Test)
          </Link>
        </nav>
        <div id="cube-stag-l1-outlet">{children}</div>
      </div>
    </section>
  );
}
