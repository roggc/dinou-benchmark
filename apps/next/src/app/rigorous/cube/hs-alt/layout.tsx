import type { ReactNode } from "react";
import Link from "next/link";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { RigorousControls } from "../../rigorous-controls";
import { getCubeHsAltL1State } from "../../next-cached-segments";

export default async function CubeHsAltL1Layout({ children }: { children: ReactNode }) {
  const s = await getCubeHsAltL1State();
  return (
    <div id="cube-hsalt-l1" style={{ border: "2px solid #1565c0", padding: 12 }}>
      <RigorousControls suite="cube-hs-alt" />
      <div>
        <strong>HS-Alt L1 (Static 3600s) Seq:</strong>{" "}
        <span id="cube-hsalt-l1-seq">{s.cubeHsAltL1Seq}</span>
        <RigorousClientProbe id="cube-hsalt-l1-client" label="HS-Alt L1 Client" />
      </div>
      <nav style={{ display: "flex", gap: 10, margin: "8px 0" }}>
        <Link id="nav-hsalt-static" href="/rigorous/cube/hs-alt/dyn-l2/static-l3">
          S→D→S→S
        </Link>
        <Link id="nav-hsalt-dyn" href="/rigorous/cube/hs-alt/dyn-l2/static-l3/dyn-page">
          S→D→S→D
        </Link>
      </nav>
      <div id="cube-hsalt-l1-outlet">{children}</div>
    </div>
  );
}
