import type { ReactNode } from "react";
import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeQueryPprAsymL2Layout({ children }: { children: ReactNode }) {
  const ctx = getContext();
  const rawTab = ctx?.req?.query?.tab;
  const tab = typeof rawTab === "string" && rawTab ? rawTab : "default";
  const s = getRigorousState();
  return (
    <div id="cube-qp-asym-l2" style={{ border: "1px solid #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        QP Asym Dyn L2 Seq: <span id="cube-qp-asym-l2-seq">{s.cubeQpAsymL2Seq}</span> | tab:{" "}
        <span id="cube-qp-asym-l2-tab">{tab}</span>
      </div>
      <div id="cube-qp-asym-l2-outlet">{children}</div>
    </div>
  );
}
