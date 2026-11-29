import { getCubeLcPageShellState, getCubeLcPageSlotState } from "../../../next-cached-segments";

async function LcPageSlotContent() {
  const s = await getCubeLcPageSlotState();
  return (
    <div id="cube-lc-page-slot-box">
      LC Page Slot Seq: <span id="cube-lc-page-slot-seq">{s.cubeLcPageSlotSeq}</span>
    </div>
  );
}

export default async function CubeLifecyclePage() {
  const s = await getCubeLcPageShellState();
  return (
    <div id="cube-lc-page">
      <div>
        LC Page Shell Seq: <span id="cube-lc-page-shell-seq">{s.cubeLcPageShellSeq}</span>
      </div>
      <LcPageSlotContent />
    </div>
  );
}
