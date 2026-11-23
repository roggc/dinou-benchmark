import type { ReactNode } from "react";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";

export default function CubeHsAltDynL2Layout({ children }: { children: ReactNode }) {
  const s = getRigorousState();
  return (
    <div id="cube-hsalt-l2" style={{ border: "1px dashed #ef6c00", padding: 10, marginTop: 8 }}>
      <div>
        <strong>HS-Alt L2 (Dynamic revalidate=0) Seq:</strong>{" "}
        <span id="cube-hsalt-l2-seq">{s.cubeHsAltL2Seq}</span>
        <RigorousClientProbe id="cube-hsalt-l2-client" label="HS-Alt Dyn L2 Client" />
      </div>
      <div id="cube-hsalt-l2-outlet">{children}</div>
    </div>
  );
}
