import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";

export default function CubeHsAltStaticL3Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-hsalt-l3" style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}>
      <div>
        <strong>HS-Alt L3 (Static 3600s) Seq:</strong>{" "}
        <span id="cube-hsalt-l3-seq">{s.cubeHsAltL3Seq}</span>
        <RigorousClientProbe id="cube-hsalt-l3-client" label="HS-Alt Static L3 Client" />
      </div>
      <div id="cube-hsalt-l3-outlet">{children}</div>
    </div>
  );
}
