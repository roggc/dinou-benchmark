import { getCubeHsImpStaticPageState } from "../../../next-cached-segments";

export default async function CubeHsImpStaticPage() {
  const s = await getCubeHsImpStaticPageState();
  return (
    <div id="cube-hsimp-page">
      <h3>HS-Implicit Static Page (3600s under Implicit Cookie L2)</h3>
      <p>
        Static Page Seq: <span id="cube-hsimp-page-seq">{s.cubeHsImpStaticPageSeq}</span>
      </p>
    </div>
  );
}
