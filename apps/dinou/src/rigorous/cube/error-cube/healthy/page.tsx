import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeErrorHealthyPage() {
  const s = getRigorousState();
  return (
    <div id="cube-err-healthy" style={{ marginTop: 8 }}>
      Healthy Page Seq: <span id="cube-err-healthy-seq">{s.cubeErrHealthySeq}</span>
    </div>
  );
}
