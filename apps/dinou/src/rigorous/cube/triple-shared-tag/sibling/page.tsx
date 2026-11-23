import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeTripleSharedTagSiblingPage() {
  const s = getRigorousState();
  return (
    <div id="cube-st-sibling-page">
      Unrelated Sibling Static Page Seq:{" "}
      <span id="cube-st-sibling-page-seq">{s.cubeStSiblingPageSeq}</span>
    </div>
  );
}
