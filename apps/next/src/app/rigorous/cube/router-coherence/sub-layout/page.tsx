import { getCubeRcSubPageState } from "../../../next-cached-segments";

export default async function CubeRcSubPage() {
  const s = await getCubeRcSubPageState();
  return (
    <div id="cube-rc-sub-page" style={{ border: "1px solid #7c3aed", padding: 8 }}>
      RC Sub Page (3600s) Seq: <span id="cube-rc-sub-page-seq">{s.cubeRcSubPageSeq}</span>
    </div>
  );
}
