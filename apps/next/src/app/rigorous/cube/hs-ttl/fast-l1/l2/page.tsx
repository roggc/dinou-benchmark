import { getCubeHsTtlAPageState } from "../../../../next-cached-segments";

export default async function CubeHsTtlAPage() {
  const s = await getCubeHsTtlAPageState();
  return (
    <div id="cube-hsttl-a-page">
      <h3>HS-TTL Branch A Page (3600s)</h3>
      <p>
        Branch A Page Seq: <span id="cube-hsttl-a-page-seq">{s.cubeHsTtlA_PageSeq}</span>
      </p>
    </div>
  );
}
