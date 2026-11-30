import type { ReactNode } from "react";
import { RigorousControls } from "../../../rigorous-controls";
import { getCubeHhhAsymL1State } from "../../../next-cached-segments";

export default async function CubeHhhAsymL1Layout({ children }: { children: ReactNode }) {
  const s = await getCubeHhhAsymL1State();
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
