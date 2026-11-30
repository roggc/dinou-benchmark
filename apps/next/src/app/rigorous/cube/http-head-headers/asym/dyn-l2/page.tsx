import { getCubeHhhAsymPageState } from "../../../../next-cached-segments";

export default async function CubeHhhAsymPage() {
  const s = await getCubeHhhAsymPageState();
  return (
    <div id="cube-hhh-asym-page">
      HHH Asym Page (3600s) Seq: <span id="cube-hhh-asym-page-seq">{s.cubeHhhAsymPageSeq}</span>
    </div>
  );
}
