import { RigorousControls } from "../../../rigorous-controls";
import { getCubeHhhStaticState } from "../../../next-cached-segments";

export default async function CubeHhhStaticPage() {
  const s = await getCubeHhhStaticState();
  return (
    <div id="cube-hhh-static" style={{ padding: 12 }}>
      <RigorousControls suite="cube-hhh-static" />
      <div>
        HHH Static (3600s) Seq: <span id="cube-hhh-static-seq">{s.cubeHhhStaticSeq}</span>
      </div>
    </div>
  );
}
