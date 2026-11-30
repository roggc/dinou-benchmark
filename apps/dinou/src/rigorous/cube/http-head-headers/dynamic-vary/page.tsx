import { getContext } from "dinou";
import { getRigorousState } from "@/shared/lib/rigorous-state";
import { RigorousControls } from "../../../rigorous-controls";

export default function CubeHhhDynamicVaryPage() {
  const ctx = getContext();
  ctx?.res?.setHeader?.("X-Cube-Page-Dyn", "page-dyn-ok");
  ctx?.res?.setHeader?.("Vary", "Accept-Language");
  const s = getRigorousState();
  return (
    <div id="cube-hhh-dyn" style={{ padding: 12 }}>
      <RigorousControls suite="cube-hhh-dyn" />
      <div>
        HHH Dynamic Vary (revalidate=0) Seq: <span id="cube-hhh-dyn-seq">{s.cubeHhhDynSeq}</span>
      </div>
    </div>
  );
}
