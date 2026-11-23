import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeHsImpStaticPage() {
  const s = getRigorousState();
  return (
    <div id="cube-hsimp-page">
      <h3>HS-Implicit Static Page (3600s under Implicit Cookie L2)</h3>
      <p>
        Static Page Seq: <span id="cube-hsimp-page-seq">{s.cubeHsImpStaticPageSeq}</span>
      </p>
    </div>
  );
}
