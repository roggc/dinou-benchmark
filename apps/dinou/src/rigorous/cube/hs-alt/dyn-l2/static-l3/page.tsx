import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeHsAltStaticPage() {
  const s = getRigorousState();
  return (
    <div id="cube-hsalt-static-page">
      <h3>HS-Alt Static Page (S → D → S → S)</h3>
      <p>
        Static Page Seq: <span id="cube-hsalt-static-page-seq">{s.cubeHsAltStaticPageSeq}</span>
      </p>
    </div>
  );
}
