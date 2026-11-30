import { getRigorousState } from "@/shared/lib/rigorous-state";

export default function CubeErTriggerErrPage() {
  const s = getRigorousState();
  if (s.cubeErTriggerErr) {
    throw new Error("ER error slot test");
  }
  return <div id="cube-er-trigger-ok">ER Trigger Error Healthy</div>;
}
