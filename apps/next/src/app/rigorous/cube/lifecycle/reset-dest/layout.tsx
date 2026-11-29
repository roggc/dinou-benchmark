import type { ReactNode } from "react";
import Link from "next/link";
import { RigorousControls } from "../../../rigorous-controls";
import { getCubeLcResetLayoutState } from "../../../next-cached-segments";

export default async function CubeLifecycleResetDestLayout({ children }: { children: ReactNode }) {
  const s = await getCubeLcResetLayoutState();
  return (
    <div id="cube-lc-reset-layout" style={{ border: "2px solid #c62828", padding: 12 }}>
      <RigorousControls suite="cube-lc-reset" />
      <div>
        LC Reset Layout Seq:{" "}
        <span id="cube-lc-reset-layout-seq">{s.cubeLcResetLayoutSeq}</span>
      </div>
      <Link id="nav-lc-reset-back" href="/rigorous/cube/lifecycle">
        Back to LC Main
      </Link>
      <div id="cube-lc-reset-outlet">{children}</div>
    </div>
  );
}
