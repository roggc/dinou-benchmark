import { getCubeXyPageHostState, getCubeXyPageSlotState } from "../../../next-cached-segments";

async function XyPageSlotContent() {
  const s = await getCubeXyPageSlotState();
  return (
    <div id="cube-xy-page-slot-box">
      XY Page Slot (3600s) Seq: <span id="cube-xy-page-slot-seq">{s.cubeXyPageSlotSeq}</span>
    </div>
  );
}

export default async function CubePairXyPage() {
  const s = await getCubeXyPageHostState();
  return (
    <div id="cube-xy-page">
      <div>
        XY Static Page Host (3600s) Seq:{" "}
        <span id="cube-xy-page-host-seq">{s.cubeXyPageHostSeq}</span>
      </div>
      <XyPageSlotContent />
    </div>
  );
}
