import type { ReactNode } from "react";
import { getCubeHsTtlAL2State } from "../../../../next-cached-segments";

export default async function CubeHsTtlAL2Layout({ children }: { children: ReactNode }) {
  const s = await getCubeHsTtlAL2State();
  return (
    <div id="cube-hsttl-a-l2" style={{ border: "1px solid #2e7d32", padding: 10, marginTop: 8 }}>
      <div>
        <strong>HS-TTL Branch A L2 (3600s) Seq:</strong>{" "}
        <span id="cube-hsttl-a-l2-seq">{s.cubeHsTtlA_L2Seq}</span>
      </div>
      <div id="cube-hsttl-a-l2-outlet">{children}</div>
    </div>
  );
}
