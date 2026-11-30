import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import layoutStyles from "../layout.module.css";

export default function CubeMetaCssDynL2Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <>
      <meta name="x-cube-l2-dyn" content={`dyn-v${s.cubeMcDynL2Seq}`} />
      <div id="cube-mc-l2-dyn" className={layoutStyles.l2Dyn}>
        <div>
          MC Dynamic L2 (revalidate=0) Seq:{" "}
          <span id="cube-mc-l2-dyn-seq">{s.cubeMcDynL2Seq}</span>
        </div>
        <div id="cube-mc-l2-outlet" style={{ marginTop: 8 }}>
          {children}
        </div>
      </div>
    </>
  );
}
