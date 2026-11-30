import { getCubeRcStaticBState } from "../../../next-cached-segments";

export default async function CubeRcStaticBPage() {
  const s = await getCubeRcStaticBState();
  return (
    <div id="cube-rc-static-b" style={{ border: "1px solid #16a34a", padding: 10 }}>
      <h3>Router Coherence Static B</h3>
      <div>
        RC Static B (3600s) Seq: <span id="cube-rc-static-b-seq">{s.cubeRcStaticBSeq}</span>
      </div>
    </div>
  );
}
