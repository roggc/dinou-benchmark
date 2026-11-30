import type { ReactNode } from "react";
import Link from "next/link";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeCaOuterShellState } from "../../next-cached-segments";

export default async function CubeCatchallOuterLayout({ children }: { children: ReactNode }) {
  const s = await getCubeCaOuterShellState();
  return (
    <section id="cube-ca-outer" style={{ padding: 12 }}>
      <RigorousControls suite="cube-67-catchall-isg" />
      <div style={{ border: "1px solid #1565c0", padding: 10 }}>
        <div>
          Catch-All Outer L1 Shell Seq:{" "}
          <span id="cube-ca-outer-shell-seq">{s.cubeCaOuterShellSeq}</span>
        </div>
        <RigorousClientProbe id="ca-outer" label="Catchall Outer L1" />
        <nav style={{ display: "flex", gap: 12, marginTop: 8 }}>
          <Link id="link-ca-root" href="/rigorous/cube/catchall-isg">
            Root (0 seg)
          </Link>
          <Link id="link-ca-docs" href="/rigorous/cube/catchall-isg/docs">
            Docs (1 seg)
          </Link>
          <Link id="link-ca-v2" href="/rigorous/cube/catchall-isg/docs/v2">
            Docs v2 (2 segs)
          </Link>
        </nav>
        <div id="cube-ca-outer-outlet">{children}</div>
      </div>
    </section>
  );
}
