import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeHsTtlAPage() {
  const s = getRigorousState();
  return (
    <div id="cube-hsttl-a-page">
      <h3>HS-TTL Branch A Page (3600s)</h3>
      <p>
        Branch A Page Seq: <span id="cube-hsttl-a-page-seq">{s.cubeHsTtlA_PageSeq}</span>
      </p>
    </div>
  );
}
