import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeHsSdpStaticPage() {
  const s = getRigorousState();
  return (
    <div id="cube-hssdp-static-page">
      <h3>SDP Static Page (S → S → S)</h3>
      <p>
        Static Page Seq: <span id="cube-hssdp-static-page-seq">{s.cubeHsSdpStaticPageSeq}</span>
      </p>
    </div>
  );
}
