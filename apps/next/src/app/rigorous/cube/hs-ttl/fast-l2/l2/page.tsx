import { getCubeHsTtlBPageState } from "../../../../next-cached-segments";

export default async function CubeHsTtlBPage() {
  const s = await getCubeHsTtlBPageState();
  return (
    <div id="cube-hsttl-b-page">
      <h3>HS-TTL Branch B Page (3600s)</h3>
      <p>
        Branch B Page Seq: <span id="cube-hsttl-b-page-seq">{s.cubeHsTtlB_PageSeq}</span>
      </p>
    </div>
  );
}
