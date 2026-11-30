import { getCubeErrHealthyState } from "../../../next-cached-segments";

export default async function CubeErrorHealthyPage() {
  const s = await getCubeErrHealthyState();
  return (
    <div id="cube-err-healthy" style={{ marginTop: 8 }}>
      Healthy Page Seq: <span id="cube-err-healthy-seq">{s.cubeErrHealthySeq}</span>
    </div>
  );
}
