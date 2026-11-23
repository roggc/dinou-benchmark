import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeHsAltDynPage() {
  const s = getRigorousState();
  return (
    <div id="cube-hsalt-dyn-page">
      <h3>HS-Alt Dynamic Page (S → D → S → D)</h3>
      <p>
        Dynamic Page Seq: <span id="cube-hsalt-dyn-page-seq">{s.cubeHsAltDynPageSeq}</span>
      </p>
    </div>
  );
}
