import { Suspense, type ReactNode } from "react";
import { getCubeHsTtlBL2State } from "../../../../next-cached-segments";

async function CubeHsTtlBL2Seq() {
  const s = await getCubeHsTtlBL2State();
  return <span id="cube-hsttl-b-l2-seq">{s.cubeHsTtlB_L2Seq}</span>;
}

export default function CubeHsTtlBL2Layout({ children }: { children: ReactNode }) {
  return (
    <div id="cube-hsttl-b-l2" style={{ border: "1px dashed #d84315", padding: 10, marginTop: 8 }}>
      <div>
        <strong>HS-TTL Branch B L2 (1s) Seq:</strong>{" "}
        <Suspense fallback={null}>
          <CubeHsTtlBL2Seq />
        </Suspense>
      </div>
      <div id="cube-hsttl-b-l2-outlet">{children}</div>
    </div>
  );
}
