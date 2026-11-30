import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeRcSubPage() {
  const s = getRigorousState();
  return (
    <div id="cube-rc-sub-page" style={{ border: "1px solid #7c3aed", padding: 8 }}>
      RC Sub Page (3600s) Seq: <span id="cube-rc-sub-page-seq">{s.cubeRcSubPageSeq}</span>
    </div>
  );
}
