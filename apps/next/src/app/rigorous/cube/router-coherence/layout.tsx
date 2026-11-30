import type { ReactNode } from "react";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeRcL1ShellState } from "../../next-cached-segments";
import { RcBridge } from "./rc-bridge";

export default async function CubeRouterCoherenceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const s = await getCubeRcL1ShellState();
  return (
    <section
      id="cube-rc-l1-layout"
      style={{ border: "2px solid #0ea5e9", padding: 14, borderRadius: 8 }}
    >
      <RigorousControls suite="cube-router-coherence" />
      <RcBridge />
      <div>
        RC L1 Static PPR Shell (3600s) Seq:{" "}
        <span id="cube-rc-l1-shell-seq">{s.cubeRcL1ShellSeq}</span>
      </div>
      <RigorousClientProbe id="cube-rc-l1-probe" label="RC L1 Probe" />
      <div id="cube-rc-l1-outlet" style={{ marginTop: 10 }}>
        {children}
      </div>
    </section>
  );
}
