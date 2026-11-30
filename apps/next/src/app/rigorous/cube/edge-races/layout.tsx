import type { ReactNode } from "react";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeErL1ShellState } from "../../next-cached-segments";

export default async function CubeEdgeRacesLayout({ children }: { children: ReactNode }) {
  const s = await getCubeErL1ShellState();
  return (
    <section
      id="cube-er-l1-layout"
      style={{ border: "2px solid #059669", padding: 14, borderRadius: 8 }}
    >
      <RigorousControls
        suite="cube-edge-races"
        links={[
          ["/rigorous/cube/edge-races/multi-slots", "ER Multi Slots"],
          ["/rigorous/cube/edge-races/react-cache", "ER React Cache"],
          ["/rigorous/cube/edge-races/missing-leaf", "ER NotFound Slot"],
          ["/rigorous/cube/edge-races/trigger-err", "ER Trigger Error"],
        ]}
      />
      <div>
        ER L1 Static PPR Shell (3600s) Seq:{" "}
        <span id="cube-er-l1-shell-seq">{s.cubeErL1ShellSeq}</span>
      </div>
      <div id="cube-er-l1-outlet" style={{ marginTop: 10 }}>
        {children}
      </div>
    </section>
  );
}
