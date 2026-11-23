import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeHsSdpDynExplicitPage() {
  const s = getRigorousState();
  return (
    <div id="cube-hssdp-dyn-explicit-page">
      <h3>SDP Dynamic Explicit Page (revalidate=0)</h3>
      <p>
        Dyn Explicit Seq: <span id="cube-hssdp-dyn-explicit-seq">{s.cubeHsSdpDynExplicitSeq}</span>
      </p>
    </div>
  );
}
