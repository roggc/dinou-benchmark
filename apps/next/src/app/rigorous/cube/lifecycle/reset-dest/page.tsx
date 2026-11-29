import { getCubeLcResetPageState, getCubeLcResetSlotState } from "../../../next-cached-segments";

async function LcResetSlotContent() {
  const s = await getCubeLcResetSlotState();
  return (
    <div id="cube-lc-reset-slot-box">
      LC Reset Slot Seq: <span id="cube-lc-reset-slot-seq">{s.cubeLcResetSlotSeq}</span>
    </div>
  );
}

export default async function CubeLifecycleResetDestPage() {
  const s = await getCubeLcResetPageState();
  return (
    <div id="cube-lc-reset-page">
      <div>
        LC Reset Page Seq: <span id="cube-lc-reset-page-seq">{s.cubeLcResetPageSeq}</span>
      </div>
      <LcResetSlotContent />
    </div>
  );
}
