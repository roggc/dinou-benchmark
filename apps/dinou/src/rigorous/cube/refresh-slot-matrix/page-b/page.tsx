import { DinouCacheSlot } from "dinou/server";
import { getRigorousState } from "@/shared/lib/rigorous-state";

function RsmSharedCartSlotB() {
  const s = getRigorousState();
  return (
    <div id="cube-rsm-cart-box">
      RSM Shared Cart: <span id="cube-rsm-cart-seq">{s.cubeRsmSharedCartSeq}</span>
    </div>
  );
}

export default function CubeRefreshSlotMatrixPageB() {
  const s = getRigorousState();
  return (
    <div id="cube-rsm-page-b" style={{ marginTop: 8 }}>
      <div>
        RSM Page B Shell: <span id="cube-rsm-pageb-shell-seq">{s.cubeRsmPageBShellSeq}</span>
      </div>
      <DinouCacheSlot id="cube-rsm-shared-cart" tags={["rsm-cart-tag"]} revalidate={3600}>
        <RsmSharedCartSlotB />
      </DinouCacheSlot>
    </div>
  );
}
