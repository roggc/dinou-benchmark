import {
  getCubeRsmPageBShellState,
  getCubeRsmSharedCartState,
} from "../../../next-cached-segments";

async function RsmSharedCartSlotB() {
  const s = await getCubeRsmSharedCartState();
  return (
    <div id="cube-rsm-cart-box">
      RSM Shared Cart: <span id="cube-rsm-cart-seq">{s.cubeRsmSharedCartSeq}</span>
    </div>
  );
}

export default async function CubeRefreshSlotMatrixPageB() {
  const s = await getCubeRsmPageBShellState();
  return (
    <div id="cube-rsm-page-b" style={{ marginTop: 8 }}>
      <div>
        RSM Page B Shell: <span id="cube-rsm-pageb-shell-seq">{s.cubeRsmPageBShellSeq}</span>
      </div>
      <RsmSharedCartSlotB />
    </div>
  );
}
