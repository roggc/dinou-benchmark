import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeHhhAsymPage() {
  const s = getRigorousState();
  return (
    <div id="cube-hhh-asym-page">
      HHH Asym Page (3600s) Seq: <span id="cube-hhh-asym-page-seq">{s.cubeHhhAsymPageSeq}</span>
    </div>
  );
}
