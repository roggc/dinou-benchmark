import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../rigorous-controls";

export default function CubeHhhStaticPage() {
  const s = getRigorousState();
  return (
    <div id="cube-hhh-static" style={{ padding: 12 }}>
      <RigorousControls suite="cube-hhh-static" />
      <div>
        HHH Static (3600s) Seq: <span id="cube-hhh-static-seq">{s.cubeHhhStaticSeq}</span>
      </div>
    </div>
  );
}
