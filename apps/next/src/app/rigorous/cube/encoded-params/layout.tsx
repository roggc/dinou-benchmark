import type { ReactNode } from "react";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeEncL1ShellState } from "../../next-cached-segments";
import { EncBridge } from "./enc-bridge";

export default async function CubeEncodedParamsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const s = await getCubeEncL1ShellState();
  return (
    <section
      id="cube-enc-l1-layout"
      style={{ border: "2px solid #0891b2", padding: 14, borderRadius: 8 }}
    >
      <RigorousControls suite="cube-encoded-params" />
      <EncBridge />
      <div>
        Enc L1 Static PPR Shell (3600s) Seq:{" "}
        <span id="cube-enc-l1-shell-seq">{s.cubeEncL1ShellSeq}</span>
      </div>
      <RigorousClientProbe id="cube-enc-l1-probe" label="Enc L1 Probe" />
      <div id="cube-enc-l1-outlet" style={{ marginTop: 10 }}>
        {children}
      </div>
    </section>
  );
}
