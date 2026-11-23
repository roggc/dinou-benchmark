import { getCubeHsSdpStaticPageState } from "../../../next-cached-segments";

export default async function CubeHsSdpStaticPage() {
  const s = await getCubeHsSdpStaticPageState();
  return (
    <div id="cube-hssdp-static-page">
      <h3>SDP Static Page (S → S → S)</h3>
      <p>
        Static Page Seq: <span id="cube-hssdp-static-page-seq">{s.cubeHsSdpStaticPageSeq}</span>
      </p>
    </div>
  );
}
