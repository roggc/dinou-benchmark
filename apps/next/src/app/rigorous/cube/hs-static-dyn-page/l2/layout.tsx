import type { ReactNode } from "react";
import { RigorousClientProbe } from "@/shared/components/rigorous-ui";
import { getCubeHsSdpL2State } from "../../../next-cached-segments";

export default async function CubeHsSdpL2Layout({ children }: { children: ReactNode }) {
  const s = await getCubeHsSdpL2State();
  return (
    <div id="cube-hssdp-l2" style={{ border: "1px solid #00695c", padding: 10, marginTop: 8 }}>
      <div>
        <strong>SDP L2 (Static 3600s) Seq:</strong>{" "}
        <span id="cube-hssdp-l2-seq">{s.cubeHsSdpL2Seq}</span>
        <RigorousClientProbe id="cube-hssdp-l2-client" label="SDP L2 Client" />
      </div>
      <div id="cube-hssdp-l2-outlet">{children}</div>
    </div>
  );
}
