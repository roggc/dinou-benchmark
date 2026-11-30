import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../rigorous-controls";

export default function CubeHhhAsymL1Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <section id="cube-hhh-asym-l1" style={{ padding: 12 }}>
      <RigorousControls suite="cube-hhh-asym" />
      <div>
        HHH Asym L1 (3600s) Seq: <span id="cube-hhh-asym-l1-seq">{s.cubeHhhAsymL1Seq}</span>
      </div>
      <div>{children}</div>
    </section>
  );
}
