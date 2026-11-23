import { getCubeStSiblingPageState } from "../../../next-cached-segments";

export default async function CubeTripleSharedTagSiblingPage() {
  const s = await getCubeStSiblingPageState();
  return (
    <div id="cube-st-sibling-page">
      Unrelated Sibling Static Page Seq:{" "}
      <span id="cube-st-sibling-page-seq">{s.cubeStSiblingPageSeq}</span>
    </div>
  );
}
