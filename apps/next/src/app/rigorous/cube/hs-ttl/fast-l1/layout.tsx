import { Suspense, type ReactNode } from "react";
import { RigorousControls } from "../../../rigorous-controls";
import { getCubeHsTtlAL1State } from "../../../next-cached-segments";

async function CubeHsTtlAL1Seq() {
  const s = await getCubeHsTtlAL1State();
  return <span id="cube-hsttl-a-l1-seq">{s.cubeHsTtlA_L1Seq}</span>;
}

export default function CubeHsTtlAL1Layout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-hsttl-a-l1" style={{ border: "2px solid #d84315", padding: 12 }}>
      <RigorousControls suite="cube-hs-ttl-a" />
      <div>
        <strong>HS-TTL Branch A L1 (1s) Seq:</strong>{" "}
        <Suspense fallback={null}>
          <CubeHsTtlAL1Seq />
        </Suspense>
      </div>
      <div id="cube-hsttl-a-l1-outlet">{children}</div>
    </div>
  );
}
